import { useMemo, useState } from 'react';
import { Flame, Lock, Radar, Search, X } from 'lucide-react';
import {
  catalog,
  getItemEffect,
  getItemName,
  getItemSubName,
  matchesArmorQuery,
  matchesQuery,
  passiveById,
  primaryWeapons,
  secondaryWeapons,
  stratagemById,
  throwableWeapons,
  weaponById,
  type ArmorItem,
  type BoosterItem,
  type CombatFront,
  type StratagemItem,
  type WeaponItem,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { FrontTag, WarbondProfile } from '../types/loadout';
import { getItemDisplayTier } from '../utils/analyzer';
import { isItemUnlocked } from '../utils/storage';
import { ItemIcon } from './ItemIcon';
import { RadarChart } from './RadarChart';
import { StratagemArrows } from './StratagemArrows';

export type PickerTarget =
  | { type: 'primary' }
  | { type: 'secondary' }
  | { type: 'throwable' }
  | { type: 'armor' }
  | { type: 'booster' }
  | { type: 'stratagem'; slotIndex: number };

interface EquipmentPickerModalProps {
  target: PickerTarget;
  lang: Lang;
  profile: WarbondProfile;
  equippedStratagemIds: (string | null)[];
  activeFront?: FrontTag;
  currentSelectedId?: string | null;
  respectGameRules: boolean;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}

export function EquipmentPickerModal({
  target,
  lang,
  profile,
  equippedStratagemIds,
  activeFront = 'any',
  currentSelectedId,
  respectGameRules,
  onSelect,
  onClose,
}: EquipmentPickerModalProps) {
  const t = UI_TEXT[lang];
  const [query, setQuery] = useState('');
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [stratFilter, setStratFilter] = useState<string>('all');
  const [armorTab, setArmorTab] = useState<'browse' | 'passive'>('browse');
  const [weightFilter, setWeightFilter] = useState<string>('all');
  const [passiveFilter, setPassiveFilter] = useState<string>('all');
  const [hoveredPassiveId, setHoveredPassiveId] = useState<string | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(currentSelectedId ?? null);
  const [sidebarFront, setSidebarFront] = useState<CombatFront | null>(
    activeFront === 'terminids' || activeFront === 'automatons' || activeFront === 'illuminate'
      ? activeFront
      : null
  );

  const slotTitle =
    target.type === 'stratagem'
      ? `${t.picker.titlePrefix} ${t.slots.stratagem} #${target.slotIndex + 1}`
      : `${t.picker.titlePrefix} ${t.slots[target.type]}`;

  const otherStratagems = useMemo(() => {
    if (target.type !== 'stratagem') return new Set<string>();
    return new Set(
      equippedStratagemIds.filter(
        (id, idx): id is string => Boolean(id) && idx !== target.slotIndex
      )
    );
  }, [target, equippedStratagemIds]);

  const hasOtherExosuit = useMemo(() => {
    if (target.type !== 'stratagem') return false;
    return equippedStratagemIds.some(
      (id, idx) =>
        idx !== target.slotIndex && id && stratagemById.get(id)?.capabilities.isExosuit
    );
  }, [target, equippedStratagemIds]);

  const filteredWeapons: WeaponItem[] = useMemo(() => {
    if (target.type !== 'primary' && target.type !== 'secondary' && target.type !== 'throwable') {
      return [];
    }
    const list =
      target.type === 'primary'
        ? primaryWeapons
        : target.type === 'secondary'
          ? secondaryWeapons
          : throwableWeapons;
    return list.filter((w) => {
      if (ownedOnly && !isItemUnlocked(w.source, profile)) return false;
      return matchesQuery('weapons', w, query);
    });
  }, [target.type, ownedOnly, profile, query]);

  const filteredStratagems: StratagemItem[] = useMemo(() => {
    if (target.type !== 'stratagem') return [];
    return catalog.stratagems.filter((s) => {
      if (ownedOnly && !isItemUnlocked(s.source, profile)) return false;
      if (stratFilter !== 'all') {
        if (stratFilter === 'offensive_orbital' && !(s.permitType === 'offensive' && s.kind === 'orbital')) return false;
        if (stratFilter === 'offensive_eagle' && !(s.permitType === 'offensive' && s.kind === 'eagle')) return false;
        if (stratFilter === 'support_weapon' && s.kind !== 'support_weapon') return false;
        if (stratFilter === 'backpack' && s.kind !== 'backpack') return false;
        if (stratFilter === 'vehicle' && s.kind !== 'vehicle') return false;
        if (stratFilter === 'defensive' && s.permitType !== 'defensive') return false;
      }
      return matchesQuery('stratagems', s, query);
    });
  }, [target.type, ownedOnly, profile, stratFilter, query]);

  const filteredArmors: ArmorItem[] = useMemo(() => {
    if (target.type !== 'armor') return [];
    return catalog.armors.filter((a) => {
      if (ownedOnly && !isItemUnlocked(a.source, profile)) return false;
      if (weightFilter !== 'all' && a.weight !== weightFilter) return false;
      if (passiveFilter !== 'all' && a.passiveId !== passiveFilter) return false;
      return matchesArmorQuery(a, query);
    });
  }, [target.type, ownedOnly, profile, weightFilter, passiveFilter, query]);

  const armorCountByPassive = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of catalog.armors) {
      if (ownedOnly && !isItemUnlocked(a.source, profile)) continue;
      if (weightFilter !== 'all' && a.weight !== weightFilter) continue;
      counts.set(a.passiveId, (counts.get(a.passiveId) || 0) + 1);
    }
    return counts;
  }, [ownedOnly, profile, weightFilter]);

  const inspectedPassive = useMemo(() => {
    const id = hoveredPassiveId ?? (passiveFilter !== 'all' ? passiveFilter : null);
    return id ? passiveById.get(id) : undefined;
  }, [hoveredPassiveId, passiveFilter]);

  const filteredBoosters: BoosterItem[] = useMemo(() => {
    if (target.type !== 'booster') return [];
    return catalog.boosters.filter((b) => {
      if (ownedOnly && !isItemUnlocked(b.source, profile)) return false;
      return matchesQuery('boosters', b, query);
    });
  }, [target.type, ownedOnly, profile, query]);

  const stratCategories = [
    { id: 'all', label: t.common.all },
    { id: 'offensive_orbital', label: lang === 'zh' ? '轨道进攻' : 'Orbital' },
    { id: 'offensive_eagle', label: lang === 'zh' ? '飞鹰空袭' : 'Eagle' },
    { id: 'support_weapon', label: lang === 'zh' ? '支援武器' : 'Support' },
    { id: 'backpack', label: lang === 'zh' ? '背包' : 'Backpack' },
    { id: 'vehicle', label: lang === 'zh' ? '载具/机甲' : 'Vehicles' },
    { id: 'defensive', label: lang === 'zh' ? '防御/炮台' : 'Defensive' },
  ];

  const hasRadarSidebar =
    target.type === 'primary' ||
    target.type === 'secondary' ||
    target.type === 'throwable' ||
    target.type === 'stratagem';

  const inspectedItem = useMemo(() => {
    if (!hasRadarSidebar) return null;
    if (target.type === 'stratagem') {
      return (
        (inspectedId ? stratagemById.get(inspectedId) : undefined) ??
        filteredStratagems[0] ??
        null
      );
    }
    return (
      (inspectedId ? weaponById.get(inspectedId) : undefined) ??
      filteredWeapons[0] ??
      null
    );
  }, [hasRadarSidebar, target.type, inspectedId, filteredStratagems, filteredWeapons]);

  const penLabel = (pen: string) =>
    (t.analyzer.penNames as Record<string, string>)[pen] || pen;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className={`w-full ${hasRadarSidebar ? 'max-w-5xl' : 'max-w-4xl'} max-h-[88vh] flex flex-col rounded-lg border border-[#FFE800]/60 bg-[#13181F] shadow-2xl overflow-hidden`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[#2A3442] bg-[#0B0E11] flex items-center justify-between gap-3">
          <h2 className="font-tactical font-bold text-base sm:text-lg text-[#FFE800]">
            {slotTitle}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
              className="px-2.5 py-1 rounded border border-[#2A3442] text-xs text-gray-300 hover:border-red-400 hover:text-red-300 cursor-pointer"
            >
              {t.common.clear}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded text-gray-400 hover:text-white cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3 border-b border-[#2A3442] space-y-2.5 bg-[#13181F]">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.common.searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] focus:border-[#FFE800] outline-none text-sm text-white"
              />
            </div>
            <label className="inline-flex items-center gap-2 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={ownedOnly}
                onChange={(e) => setOwnedOnly(e.target.checked)}
                className="accent-[#FFE800]"
              />
              {t.common.ownedOnly}
            </label>
          </div>

          {target.type === 'stratagem' && (
            <div className="flex flex-wrap gap-1.5">
              {stratCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setStratFilter(c.id)}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer border ${
                    stratFilter === c.id
                      ? 'bg-[#FFE800] text-[#0B0E11] border-[#FFE800]'
                      : 'bg-[#0B0E11] text-gray-300 border-[#2A3442] hover:border-gray-500'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {target.type === 'armor' && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setArmorTab('browse')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer border ${
                    armorTab === 'browse'
                      ? 'bg-[#FFE800] text-[#0B0E11] border-[#FFE800]'
                      : 'bg-[#0B0E11] text-gray-300 border-[#2A3442]'
                  }`}
                >
                  {t.picker.byArmorTab}
                </button>
                <button
                  type="button"
                  onClick={() => setArmorTab('passive')}
                  className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer border ${
                    armorTab === 'passive'
                      ? 'bg-[#FFE800] text-[#0B0E11] border-[#FFE800]'
                      : 'bg-[#0B0E11] text-gray-300 border-[#2A3442]'
                  }`}
                >
                  {t.picker.byPassiveTab}
                </button>

                <div className="flex items-center gap-1 ml-auto">
                  {[
                    { id: 'all', label: t.picker.weightAll },
                    { id: 'light', label: t.picker.weightLight },
                    { id: 'medium', label: t.picker.weightMedium },
                    { id: 'heavy', label: t.picker.weightHeavy },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => setWeightFilter(w.id)}
                      className={`px-2 py-1 rounded text-xs cursor-pointer border ${
                        weightFilter === w.id
                          ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#38BDF8]'
                          : 'bg-[#0B0E11] border-[#2A3442] text-gray-400'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              {armorTab === 'passive' && (
                <div className="space-y-2">
                  <div className="max-h-48 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 p-1.5 bg-[#0B0E11] rounded border border-[#2A3442]">
                    <button
                      type="button"
                      onClick={() => setPassiveFilter('all')}
                      onMouseEnter={() => setHoveredPassiveId(null)}
                      className={`px-2.5 py-2 rounded text-xs text-left flex items-center justify-between cursor-pointer border ${
                        passiveFilter === 'all'
                          ? 'border-[#FFE800] bg-[#FFE800]/15 text-[#FFE800] font-semibold'
                          : 'border-transparent text-gray-300 hover:bg-[#1B222C]'
                      }`}
                    >
                      <span>{t.picker.allPassives}</span>
                    </button>
                    {catalog.passives.map((p) => {
                      const count = armorCountByPassive.get(p.id) || 0;
                      const isSelected = passiveFilter === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPassiveFilter(isSelected ? 'all' : p.id)}
                          onMouseEnter={() => setHoveredPassiveId(p.id)}
                          onMouseLeave={() => setHoveredPassiveId(null)}
                          className={`px-2 py-1.5 rounded text-xs text-left flex items-center gap-2 cursor-pointer border transition-colors ${
                            isSelected
                              ? 'border-[#FFE800] bg-[#FFE800]/15 text-[#FFE800] font-semibold'
                              : 'border-transparent text-gray-300 hover:bg-[#1B222C] hover:border-[#2A3442]'
                          }`}
                        >
                          <ItemIcon
                            localIcon={p.localIcon}
                            remoteIcon={p.remoteIcon}
                            alt={p.name}
                            className="w-7 h-7 shrink-0"
                          />
                          <span className="truncate flex-1">{getItemName('passives', p, lang)}</span>
                          <span className="text-[10px] font-mono-tech text-gray-400 shrink-0">
                            {count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {inspectedPassive ? (
                    <div className="rounded border border-[#FFE800]/40 bg-[#0B0E11] p-2.5 flex items-start gap-3">
                      <div className="p-1.5 rounded bg-[#FFE800]/10 border border-[#FFE800]/30 shrink-0">
                        <ItemIcon
                          localIcon={inspectedPassive.localIcon}
                          remoteIcon={inspectedPassive.remoteIcon}
                          alt={inspectedPassive.name}
                          className="w-9 h-9"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-[#FFE800]">
                              {getItemName('passives', inspectedPassive, lang)}
                            </span>
                            {lang === 'zh' && (
                              <span className="text-[11px] text-gray-400">
                                {inspectedPassive.name}
                              </span>
                            )}
                          </div>
                          {passiveFilter !== 'all' && (
                            <button
                              type="button"
                              onClick={() => setPassiveFilter('all')}
                              className="text-[11px] text-gray-400 hover:text-[#FFE800] cursor-pointer shrink-0"
                            >
                              ✕ {t.picker.clearPassiveFilter}
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-gray-200 whitespace-pre-line mt-1 leading-relaxed">
                          {getItemEffect('passives', inspectedPassive, lang)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-gray-400 px-1">
                      {t.picker.passivePreviewHint}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Grid Results + Optional Single-Item 6D Radar Sidebar */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 content-start">
          {target.type !== 'stratagem' &&
            target.type !== 'armor' &&
            target.type !== 'booster' &&
            filteredWeapons.map((w) => {
              const unlocked = isItemUnlocked(w.source, profile);
              const sub = getItemSubName('weapons', w, lang);
              return (
                <button
                  key={w.id}
                  type="button"
                  onMouseEnter={() => setInspectedId(w.id)}
                  onFocus={() => setInspectedId(w.id)}
                  onClick={() => {
                    onSelect(w.id);
                    onClose();
                  }}
                  className={`text-left rounded-lg border bg-[#0B0E11]/80 hover:border-[#FFE800] p-2.5 flex items-center gap-3 transition-colors cursor-pointer ${
                    inspectedItem?.id === w.id ? 'border-[#FFE800]/70' : 'border-[#2A3442]'
                  }`}
                >
                  <ItemIcon
                    localIcon={w.localIcon}
                    remoteIcon={w.remoteIcon}
                    alt={w.name}
                    className="w-16 h-12 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-sm text-white truncate">
                        {getItemName('weapons', w, lang)}
                      </span>
                      {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    {sub && <div className="text-[11px] text-gray-400 truncate">{sub}</div>}
                    <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mt-0.5 truncate">
                      <span className="px-1 rounded bg-[#1B222C] text-gray-300">
                        {penLabel(w.capabilities.maxPenetration)}
                      </span>
                      {w.capabilities.chaos >= 5.0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-300">
                          <Flame className="w-2.5 h-2.5" />
                          {w.capabilities.chaos.toFixed(1)}
                        </span>
                      )}
                      <span className="truncate text-gray-500">{w.source.label}</span>
                    </div>
                  </div>
                </button>
              );
            })}

          {target.type === 'stratagem' &&
            filteredStratagems.map((s) => {
              const unlocked = isItemUnlocked(s.source, profile);
              const isDup = respectGameRules && otherStratagems.has(s.id);
              const isExoBlocked =
                respectGameRules && hasOtherExosuit && s.capabilities.isExosuit;
              const disabled = isDup || isExoBlocked;
              const sub = getItemSubName('stratagems', s, lang);
              const accent =
                s.permitType === 'offensive'
                  ? 'border-l-[#E84A3C]'
                  : s.permitType === 'defensive'
                    ? 'border-l-[#3FB950]'
                    : 'border-l-[#38BDF8]';

              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={disabled}
                  onMouseEnter={() => setInspectedId(s.id)}
                  onFocus={() => setInspectedId(s.id)}
                  title={
                    isDup
                      ? t.picker.dupStratagem
                      : isExoBlocked
                        ? t.picker.dupExosuit
                        : undefined
                  }
                  onClick={() => {
                    onSelect(s.id);
                    onClose();
                  }}
                  className={`text-left rounded-lg border border-l-4 ${accent} bg-[#0B0E11]/80 p-2.5 flex items-center gap-3 transition-colors ${
                    inspectedItem?.id === s.id ? 'border-[#FFE800]/70' : 'border-[#2A3442]'
                  } ${
                    disabled
                      ? 'opacity-40 cursor-not-allowed'
                      : 'hover:border-[#FFE800] cursor-pointer'
                  }`}
                >
                  <ItemIcon
                    localIcon={s.localIcon}
                    remoteIcon={s.remoteIcon}
                    alt={s.name}
                    className="w-12 h-12 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-sm text-white truncate">
                        {getItemName('stratagems', s, lang)}
                      </span>
                      {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    {sub && <div className="text-[11px] text-gray-400 truncate">{sub}</div>}
                    <div className="mt-1">
                      <StratagemArrows code={s.code} size={11} />
                    </div>
                  </div>
                </button>
              );
            })}

          {target.type === 'armor' &&
            filteredArmors.map((a) => {
              const unlocked = isItemUnlocked(a.source, profile);
              const passive = passiveById.get(a.passiveId);
              const passiveEffect = passive ? getItemEffect('passives', passive, lang) : '';
              return (
                <button
                  key={a.id}
                  type="button"
                  title={passiveEffect || undefined}
                  onClick={() => {
                    onSelect(a.id);
                    onClose();
                  }}
                  className="text-left rounded-lg border border-[#2A3442] bg-[#0B0E11]/80 hover:border-[#FFE800] p-2.5 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <ItemIcon
                    localIcon={a.localIcon}
                    remoteIcon={a.remoteIcon}
                    alt={a.name}
                    className="w-14 h-14 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-sm text-white truncate">
                        {getItemName('armors', a, lang)}
                      </span>
                      {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    {passive && (
                      <div className="mt-1 inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-[#FFE800]/10 border border-[#FFE800]/30 max-w-full">
                        <ItemIcon
                          localIcon={passive.localIcon}
                          remoteIcon={passive.remoteIcon}
                          alt={passive.name}
                          className="w-4 h-4 shrink-0"
                        />
                        <span className="text-[11px] font-medium text-[#FFE800] truncate">
                          {getItemName('passives', passive, lang)}
                        </span>
                      </div>
                    )}
                    <div className="text-[11px] text-gray-400 font-mono-tech mt-1">
                      {a.weight.toUpperCase()} · AR {a.armorRating} · SPD {a.speed}
                    </div>
                  </div>
                </button>
              );
            })}

          {target.type === 'booster' &&
            filteredBoosters.map((b) => {
              const unlocked = isItemUnlocked(b.source, profile);
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    onSelect(b.id);
                    onClose();
                  }}
                  className="text-left rounded-lg border border-[#2A3442] bg-[#0B0E11]/80 hover:border-[#FFE800] p-2.5 flex items-center gap-3 transition-colors cursor-pointer"
                >
                  <ItemIcon
                    localIcon={b.localIcon}
                    remoteIcon={b.remoteIcon}
                    alt={b.name}
                    className="w-12 h-12 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-sm text-white truncate">
                        {getItemName('boosters', b, lang)}
                      </span>
                      {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-gray-400 line-clamp-2 mt-0.5">
                      {getItemEffect('boosters', b, lang)}
                    </div>
                  </div>
                </button>
              );
            })}

          {((target.type === 'primary' || target.type === 'secondary' || target.type === 'throwable') &&
            filteredWeapons.length === 0) ||
          (target.type === 'stratagem' && filteredStratagems.length === 0) ||
          (target.type === 'armor' && filteredArmors.length === 0) ||
          (target.type === 'booster' && filteredBoosters.length === 0) ? (
            <div className="col-span-full py-12 text-center text-sm text-gray-400">
              {t.picker.noResults}
            </div>
          ) : null}
          </div>

          {hasRadarSidebar && inspectedItem && (
            <div className="lg:w-72 border-t lg:border-t-0 lg:border-l border-[#2A3442] bg-[#0B0E11]/90 p-3.5 flex flex-col items-center gap-2.5 overflow-y-auto shrink-0">
              <div className="w-full flex items-center justify-between text-xs font-tactical uppercase tracking-wider text-[#FFE800]">
                <span className="inline-flex items-center gap-1.5">
                  <Radar className="w-3.5 h-3.5" />
                  {t.analyzer.inspectSingleTitle}
                </span>
              </div>

              <div className="w-full flex items-center gap-2.5">
                <ItemIcon
                  localIcon={inspectedItem.localIcon}
                  remoteIcon={inspectedItem.remoteIcon}
                  alt={inspectedItem.name}
                  className="w-11 h-11 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-white truncate">
                    {getItemName(
                      target.type === 'stratagem' ? 'stratagems' : 'weapons',
                      inspectedItem,
                      lang
                    )}
                  </div>
                  <div className="text-[11px] text-gray-400 truncate">
                    {inspectedItem.name}
                  </div>
                </div>
              </div>

              {/* 3-Front Switcher */}
              <div className="w-full grid grid-cols-3 gap-1">
                {(
                  [
                    { id: 'terminids', label: lang === 'zh' ? '🪲 虫族' : '🪲 Bugs' },
                    { id: 'automatons', label: lang === 'zh' ? '🤖 机器人' : '🤖 Bots' },
                    { id: 'illuminate', label: lang === 'zh' ? '🛸 光能' : '🛸 Illum' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSidebarFront(f.id)}
                    className={`px-1.5 py-1 rounded text-[11px] font-medium cursor-pointer border ${
                      sidebarFront === f.id
                        ? 'bg-[#FFE800]/20 border-[#FFE800] text-[#FFE800]'
                        : 'bg-[#13181F] border-[#2A3442] text-gray-400 hover:text-gray-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {sidebarFront ? (
                <>
                  <RadarChart
                    radar={inspectedItem.capabilities.radarByFront[sidebarFront]}
                    tier={getItemDisplayTier(
                      inspectedItem.capabilities.radarByFront[sidebarFront],
                      inspectedItem.capabilities.chaos
                    )}
                    lang={lang}
                    size={196}
                    compact
                  />

                  {inspectedItem.capabilities.simBenchmarksByFront[sidebarFront].length > 0 && (
                    <div className="w-full rounded bg-[#13181F] border border-[#2A3442] p-2 space-y-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                        {t.analyzer.simBenchmarksTitle}
                      </div>
                      {inspectedItem.capabilities.simBenchmarksByFront[sidebarFront].map((bm, i) => (
                        <div key={i} className="flex items-center justify-between text-[11px] gap-1">
                          <span className="text-gray-300 truncate">
                            {lang === 'zh' ? bm.enemyZh : bm.enemyEn}
                            <span className="text-gray-500 ml-1">
                              ({lang === 'zh' ? bm.noteZh : bm.noteEn})
                            </span>
                          </span>
                          <span className="font-mono-tech text-[#FFE800] shrink-0">
                            {bm.shots !== null && bm.ttkS !== null
                              ? `${bm.shots}${lang === 'zh' ? '发' : 'x'} / ${bm.ttkS}s`
                              : lang === 'zh'
                                ? '无效'
                                : 'N/A'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <div className="w-full rounded border border-dashed border-[#364254] bg-[#13181F]/60 p-4 text-center text-xs text-gray-400">
                  {t.analyzer.selectFrontForRadarTitle}
                </div>
              )}

              <div className="w-full space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono-tech">
                  <span className="text-gray-400">{t.analyzer.itemChaosLabel}</span>
                  <span className="text-amber-300 font-bold">
                    {inspectedItem.capabilities.chaos.toFixed(1)} / 10
                  </span>
                </div>
                <div className="w-full h-1.5 bg-[#13181F] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#FF7B00]"
                    style={{ width: `${Math.min(100, inspectedItem.capabilities.chaos * 10)}%` }}
                  />
                </div>
              </div>

              <div className="w-full flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded bg-[#13181F] border border-[#2A3442] text-gray-200">
                  {t.analyzer.penLabel}: {penLabel(inspectedItem.capabilities.maxPenetration)}
                </span>
                <span className="px-2 py-0.5 rounded bg-[#13181F] border border-[#2A3442] text-gray-200">
                  {t.analyzer.demoForceLabel}: {inspectedItem.capabilities.maxDemolition}
                </span>
                {inspectedItem.capabilities.hasExplosive20Demo && (
                  <span className="px-2 py-0.5 rounded bg-[#3FB950]/15 border border-[#3FB950]/40 text-[#3FB950]">
                    {t.analyzer.demoBugHole}
                  </span>
                )}
                {inspectedItem.capabilities.ap5ExplosiveDamage >= 500 && (
                  <span className="px-2 py-0.5 rounded bg-[#38BDF8]/15 border border-[#38BDF8]/40 text-[#38BDF8]">
                    {t.analyzer.demoIllumExp}
                  </span>
                )}
                {inspectedItem.capabilities.bypassesJammer && (
                  <span className="px-2 py-0.5 rounded bg-[#FF5533]/20 border border-[#FF5533]/50 text-amber-200">
                    {t.analyzer.demoJammer}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
