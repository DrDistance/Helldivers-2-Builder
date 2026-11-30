import { useMemo, useState, type ReactNode } from 'react';
import { Check, Flame, Lock, Radar, Search, X } from 'lucide-react';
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
import { isItemUnlocked, loadPickerOwnedOnly, savePickerOwnedOnly } from '../utils/storage';
import type { RadarScores } from '../data/catalog';
import { ItemIcon } from './ItemIcon';
import { RadarChart } from './RadarChart';
import { StratagemArrows } from './StratagemArrows';
import { FRONT_ICONS, Segmented, useBodyScrollLock, useEscape } from './ui';

type SidebarFront = CombatFront | 'avg';

function averageRadar(byFront: Record<CombatFront, RadarScores>): RadarScores {
  const fronts: CombatFront[] = ['terminids', 'automatons', 'illuminate'];
  const out = { ...byFront.terminids };
  for (const key of Object.keys(out) as Array<keyof RadarScores>) {
    out[key] = Math.round((fronts.reduce((s, f) => s + byFront[f][key], 0) / fronts.length) * 10) / 10;
  }
  return out;
}

function EquippedBadge({ children }: { children: ReactNode }) {
  return (
    <span className="absolute -top-2 right-2 z-10 inline-flex items-center gap-0.5 px-1.5 py-px rounded bg-hd-yellow text-hd-bg text-[11px] font-bold shadow">
      <Check className="w-3 h-3" />
      {children}
    </span>
  );
}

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
  const [ownedOnly, setOwnedOnlyState] = useState(() => loadPickerOwnedOnly());
  const setOwnedOnly = (v: boolean) => {
    setOwnedOnlyState(v);
    savePickerOwnedOnly(v);
  };
  useEscape(onClose);
  useBodyScrollLock();
  const [stratFilter, setStratFilter] = useState<string>('all');
  const [armorTab, setArmorTab] = useState<'browse' | 'passive'>('browse');
  const [weightFilter, setWeightFilter] = useState<string>('all');
  const [passiveFilter, setPassiveFilter] = useState<string>('all');
  const [hoveredPassiveId, setHoveredPassiveId] = useState<string | null>(null);
  const [inspectedId, setInspectedId] = useState<string | null>(currentSelectedId ?? null);
  const [sidebarFront, setSidebarFront] = useState<SidebarFront>(
    activeFront === 'terminids' || activeFront === 'automatons' || activeFront === 'illuminate'
      ? activeFront
      : 'avg'
  );
  const isEquipped = (id: string) => Boolean(currentSelectedId) && currentSelectedId === id;
  const lockedTitle = t.picker.lockedItem;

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
    ...['offensive_orbital', 'offensive_eagle', 'support_weapon', 'backpack', 'vehicle', 'defensive'].map((id) => ({
      id,
      label: t.picker.categories[id],
    })),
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

  const sidebarRadar =
    inspectedItem &&
    (sidebarFront === 'avg'
      ? averageRadar(inspectedItem.capabilities.radarByFront)
      : inspectedItem.capabilities.radarByFront[sidebarFront]);

  const cardBase =
    'relative text-left rounded-lg border bg-hd-bg/80 p-2.5 flex items-center gap-3 transition-colors';
  const cardState = (id: string, unlocked: boolean) =>
    `${isEquipped(id) ? 'border-hd-yellow ring-1 ring-hd-yellow/50' : inspectedItem?.id === id ? 'border-hd-yellow/40' : 'border-hd-border'} ${
      unlocked ? '' : 'opacity-75'
    }`;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-6"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="picker-title"
        className={`w-full ${hasRadarSidebar ? 'max-w-5xl' : 'max-w-4xl'} h-[92dvh] sm:h-auto sm:max-h-[88vh] flex flex-col rounded-t-xl sm:rounded-lg border border-hd-yellow/60 bg-hd-surface shadow-2xl overflow-hidden animate-reveal`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-hd-border bg-hd-bg flex items-center justify-between gap-3">
          <h2 id="picker-title" className="font-tactical font-bold text-base sm:text-lg text-hd-yellow">
            {slotTitle}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
              className="min-h-8 px-2.5 rounded border border-hd-border text-xs text-gray-300 hover:border-hd-danger hover:text-hd-danger cursor-pointer"
            >
              {t.common.clear}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="size-9 inline-flex items-center justify-center rounded text-gray-400 hover:text-white hover:bg-hd-surface-2 cursor-pointer"
              aria-label={t.common.close}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3 border-b border-hd-border space-y-2.5 bg-hd-surface">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t.common.searchPlaceholder}
                className="w-full h-10 pl-9 pr-3 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-sm text-white placeholder:text-gray-500"
              />
            </div>
            <label className="inline-flex items-center gap-2 h-10 px-3 rounded bg-hd-bg border border-hd-border text-xs text-gray-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={ownedOnly}
                onChange={(e) => setOwnedOnly(e.target.checked)}
                className="accent-hd-yellow w-4 h-4"
              />
              {t.common.ownedOnly}
            </label>
          </div>

          {target.type === 'stratagem' && (
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap">
              {stratCategories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={stratFilter === c.id}
                  onClick={() => setStratFilter(c.id)}
                  className={`shrink-0 min-h-8 px-2.5 rounded text-xs font-medium cursor-pointer border ${
                    stratFilter === c.id
                      ? 'bg-hd-yellow text-hd-bg border-hd-yellow'
                      : 'bg-hd-bg text-gray-300 border-hd-border hover:border-gray-500'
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
                <Segmented<'browse' | 'passive'>
                  value={armorTab}
                  onChange={setArmorTab}
                  options={[
                    { id: 'browse', label: t.picker.byArmorTab },
                    { id: 'passive', label: t.picker.byPassiveTab },
                  ]}
                />
                <div className="flex flex-wrap items-center gap-1 sm:ml-auto">
                  {[
                    { id: 'all', label: t.picker.weightAll },
                    { id: 'light', label: t.picker.weightLight },
                    { id: 'medium', label: t.picker.weightMedium },
                    { id: 'heavy', label: t.picker.weightHeavy },
                  ].map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      aria-pressed={weightFilter === w.id}
                      onClick={() => setWeightFilter(w.id)}
                      className={`min-h-8 px-2.5 rounded text-xs cursor-pointer border ${
                        weightFilter === w.id
                          ? 'bg-hd-yellow border-hd-yellow text-hd-bg font-semibold'
                          : 'bg-hd-bg border-hd-border text-gray-300'
                      }`}
                    >
                      {w.label}
                    </button>
                  ))}
                </div>
              </div>

              {armorTab === 'passive' && (
                <div className="space-y-2">
                  <div className="max-h-48 overflow-y-auto grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 p-1.5 bg-hd-bg rounded border border-hd-border">
                    <button
                      type="button"
                      onClick={() => setPassiveFilter('all')}
                      onMouseEnter={() => setHoveredPassiveId(null)}
                      className={`px-2.5 py-2 rounded text-xs text-left flex items-center justify-between cursor-pointer border ${
                        passiveFilter === 'all'
                          ? 'border-hd-yellow bg-hd-yellow/15 text-hd-yellow font-semibold'
                          : 'border-transparent text-gray-300 hover:bg-hd-surface-2'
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
                          aria-pressed={isSelected}
                          onClick={() => setPassiveFilter(isSelected ? 'all' : p.id)}
                          onMouseEnter={() => setHoveredPassiveId(p.id)}
                          onMouseLeave={() => setHoveredPassiveId(null)}
                          className={`px-2 py-1.5 rounded text-xs text-left flex items-center gap-2 cursor-pointer border transition-colors ${
                            isSelected
                              ? 'border-hd-yellow bg-hd-yellow/15 text-hd-yellow font-semibold'
                              : 'border-transparent text-gray-300 hover:bg-hd-surface-2 hover:border-hd-border'
                          }`}
                        >
                          <ItemIcon localIcon={p.localIcon} remoteIcon={p.remoteIcon} alt={p.name} className="w-7 h-7 shrink-0" />
                          <span className="truncate flex-1">{getItemName('passives', p, lang)}</span>
                          <span className="text-[11px] font-mono-tech text-gray-400 shrink-0">{count}</span>
                        </button>
                      );
                    })}
                  </div>

                  {inspectedPassive ? (
                    <div className="rounded border border-hd-yellow/40 bg-hd-bg p-2.5 flex items-start gap-3">
                      <div className="p-1.5 rounded bg-hd-yellow/10 border border-hd-yellow/30 shrink-0">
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
                            <span className="text-sm font-semibold text-hd-yellow">
                              {getItemName('passives', inspectedPassive, lang)}
                            </span>
                            {lang === 'zh' && <span className="text-xs text-gray-400">{inspectedPassive.name}</span>}
                          </div>
                          {passiveFilter !== 'all' && (
                            <button
                              type="button"
                              onClick={() => setPassiveFilter('all')}
                              className="inline-flex items-center gap-1 text-xs text-gray-400 hover:text-hd-yellow cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                              {t.picker.clearPassiveFilter}
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-gray-200 whitespace-pre-line mt-1 leading-relaxed">
                          {getItemEffect('passives', inspectedPassive, lang)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-gray-400 px-1">{t.picker.passivePreviewHint}</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Grid Results + Optional Single-Item 6D Radar Sidebar */}
        <div className="flex-1 min-h-0 flex flex-row overflow-hidden">
          <div className="flex-1 overflow-y-auto p-3 pt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 gap-y-3.5 content-start">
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
                    title={unlocked ? undefined : lockedTitle}
                    onMouseEnter={() => setInspectedId(w.id)}
                    onFocus={() => setInspectedId(w.id)}
                    onClick={() => {
                      onSelect(w.id);
                      onClose();
                    }}
                    className={`${cardBase} ${cardState(w.id, unlocked)} hover:border-hd-yellow cursor-pointer`}
                  >
                    <ItemIcon localIcon={w.localIcon} remoteIcon={w.remoteIcon} alt={w.name} className="w-16 h-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-sm text-white truncate">{getItemName('weapons', w, lang)}</span>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        {isEquipped(w.id) && <EquippedBadge>{t.common.equipped}</EquippedBadge>}
                      </div>
                      {sub && <div className="text-xs text-gray-400 truncate">{sub}</div>}
                      <div className="flex items-center gap-1.5 text-[11px] text-gray-400 mt-0.5 truncate">
                        <span className="px-1 rounded bg-hd-surface-2 text-gray-300">{penLabel(w.capabilities.maxPenetration)}</span>
                        {w.capabilities.chaos >= 5.0 && (
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            <Flame className="w-2.5 h-2.5" />
                            {w.capabilities.chaos.toFixed(1)}
                          </span>
                        )}
                        <span className="truncate text-gray-400">{w.source.label}</span>
                      </div>
                    </div>
                  </button>
                );
              })}

            {target.type === 'stratagem' &&
              filteredStratagems.map((s) => {
                const unlocked = isItemUnlocked(s.source, profile);
                const isDup = respectGameRules && otherStratagems.has(s.id);
                const isExoBlocked = respectGameRules && hasOtherExosuit && s.capabilities.isExosuit;
                const disabled = isDup || isExoBlocked;
                const sub = getItemSubName('stratagems', s, lang);
                const accent =
                  s.permitType === 'offensive'
                    ? 'border-l-hd-red'
                    : s.permitType === 'defensive'
                      ? 'border-l-hd-green'
                      : 'border-l-hd-blue';

                return (
                  <button
                    key={s.id}
                    type="button"
                    disabled={disabled}
                    onMouseEnter={() => setInspectedId(s.id)}
                    onFocus={() => setInspectedId(s.id)}
                    title={isDup ? t.picker.dupStratagem : isExoBlocked ? t.picker.dupExosuit : unlocked ? undefined : lockedTitle}
                    onClick={() => {
                      onSelect(s.id);
                      onClose();
                    }}
                    className={`${cardBase} border-l-4 ${accent} ${cardState(s.id, unlocked)} ${
                      disabled ? 'opacity-40 cursor-not-allowed' : 'hover:border-hd-yellow cursor-pointer'
                    }`}
                  >
                    <ItemIcon localIcon={s.localIcon} remoteIcon={s.remoteIcon} alt={s.name} className="w-12 h-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-sm text-white truncate">{getItemName('stratagems', s, lang)}</span>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        {isEquipped(s.id) && <EquippedBadge>{t.common.equipped}</EquippedBadge>}
                      </div>
                      {sub && <div className="text-xs text-gray-400 truncate">{sub}</div>}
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
                    className={`${cardBase} ${cardState(a.id, unlocked)} hover:border-hd-yellow cursor-pointer`}
                  >
                    <ItemIcon localIcon={a.localIcon} remoteIcon={a.remoteIcon} alt={a.name} className="w-14 h-14 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-sm text-white truncate">{getItemName('armors', a, lang)}</span>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        {isEquipped(a.id) && <EquippedBadge>{t.common.equipped}</EquippedBadge>}
                      </div>
                      {passive && (
                        <div className="mt-1 inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-hd-yellow/10 border border-hd-yellow/30 max-w-full">
                          <ItemIcon localIcon={passive.localIcon} remoteIcon={passive.remoteIcon} alt={passive.name} className="w-4 h-4 shrink-0" />
                          <span className="text-xs font-medium text-hd-yellow truncate">{getItemName('passives', passive, lang)}</span>
                        </div>
                      )}
                      <div className="text-xs text-gray-400 font-mono-tech mt-1">
                        {a.weight.toUpperCase()} | AR {a.armorRating} | SPD {a.speed}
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
                    className={`${cardBase} ${cardState(b.id, unlocked)} hover:border-hd-yellow cursor-pointer`}
                  >
                    <ItemIcon localIcon={b.localIcon} remoteIcon={b.remoteIcon} alt={b.name} className="w-12 h-12 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-medium text-sm text-white truncate">{getItemName('boosters', b, lang)}</span>
                        {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                        {isEquipped(b.id) && <EquippedBadge>{t.common.equipped}</EquippedBadge>}
                      </div>
                      <div className="text-xs text-gray-400 line-clamp-2 mt-0.5">{getItemEffect('boosters', b, lang)}</div>
                    </div>
                  </button>
                );
              })}

            {((target.type === 'primary' || target.type === 'secondary' || target.type === 'throwable') &&
              filteredWeapons.length === 0) ||
            (target.type === 'stratagem' && filteredStratagems.length === 0) ||
            (target.type === 'armor' && filteredArmors.length === 0) ||
            (target.type === 'booster' && filteredBoosters.length === 0) ? (
              <div className="col-span-full py-12 text-center text-sm text-gray-400">{t.picker.noResults}</div>
            ) : null}
          </div>

          {hasRadarSidebar && inspectedItem && sidebarRadar && (
            <aside className="hidden md:flex w-72 border-l border-hd-border bg-hd-bg/90 p-3.5 flex-col items-center gap-2.5 overflow-y-auto shrink-0">
              <div className="w-full flex items-center gap-1.5 text-xs font-tactical uppercase tracking-wider text-hd-yellow">
                <Radar className="w-3.5 h-3.5" />
                {t.analyzer.inspectSingleTitle}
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
                    {getItemName(target.type === 'stratagem' ? 'stratagems' : 'weapons', inspectedItem, lang)}
                  </div>
                  <div className="text-xs text-gray-400 truncate">{inspectedItem.name}</div>
                </div>
              </div>

              <div className="w-full grid grid-cols-2 gap-1">
                {(['avg', 'terminids', 'automatons', 'illuminate'] as const).map((f) => {
                  const Icon = f === 'avg' ? Radar : FRONT_ICONS[f];
                  return (
                    <button
                      key={f}
                      type="button"
                      aria-pressed={sidebarFront === f}
                      onClick={() => setSidebarFront(f)}
                      className={`inline-flex items-center justify-center gap-1 min-h-7 px-1.5 rounded text-xs font-medium cursor-pointer border ${
                        sidebarFront === f
                          ? 'bg-hd-yellow border-hd-yellow text-hd-bg'
                          : 'bg-hd-surface border-hd-border text-gray-300 hover:text-white'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      {t.picker.frontShort[f]}
                    </button>
                  );
                })}
              </div>

              <RadarChart
                radar={sidebarRadar}
                tier={getItemDisplayTier(sidebarRadar, inspectedItem.capabilities.chaos)}
                lang={lang}
                size={196}
                compact
              />

              {sidebarFront !== 'avg' && inspectedItem.capabilities.simBenchmarksByFront[sidebarFront].length > 0 && (
                <div className="w-full rounded bg-hd-surface border border-hd-border p-2 space-y-1">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
                    {t.analyzer.simBenchmarksTitle}
                  </div>
                  {inspectedItem.capabilities.simBenchmarksByFront[sidebarFront].map((bm, i) => (
                    <div key={i} className="flex items-center justify-between text-xs gap-1">
                      <span className="text-gray-300 truncate">
                        {lang === 'zh' ? bm.enemyZh : bm.enemyEn}
                        <span className="text-gray-400 ml-1">({lang === 'zh' ? bm.noteZh : bm.noteEn})</span>
                      </span>
                      <span className="font-mono-tech text-hd-yellow shrink-0">
                        {bm.shots !== null && bm.ttkS !== null ? `${bm.shots}${t.picker.shotsUnit} / ${bm.ttkS}s` : t.picker.noPen}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="w-full space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono-tech">
                  <span className="text-gray-400">{t.analyzer.itemChaosLabel}</span>
                  <span className="text-amber-300 font-bold">{inspectedItem.capabilities.chaos.toFixed(1)} / 10</span>
                </div>
                <div className="w-full h-1.5 bg-hd-surface rounded-full overflow-hidden">
                  <div
                    className="h-full bg-hd-orange"
                    style={{ width: `${Math.min(100, inspectedItem.capabilities.chaos * 10)}%` }}
                  />
                </div>
              </div>

              <div className="w-full flex flex-wrap gap-1.5 text-xs">
                <span className="px-2 py-0.5 rounded bg-hd-surface border border-hd-border text-gray-200">
                  {t.analyzer.penLabel}: {penLabel(inspectedItem.capabilities.maxPenetration)}
                </span>
                <span className="px-2 py-0.5 rounded bg-hd-surface border border-hd-border text-gray-200">
                  {t.analyzer.demoForceLabel}: {inspectedItem.capabilities.maxDemolition}
                </span>
                {inspectedItem.capabilities.hasExplosive20Demo && (
                  <span title={t.analyzer.demoBugHoleTip} className="px-2 py-0.5 rounded bg-hd-green/15 border border-hd-green/40 text-hd-green">
                    {t.analyzer.demoBugHole}
                  </span>
                )}
                {inspectedItem.capabilities.ap5ExplosiveDamage >= 500 && (
                  <span title={t.analyzer.demoIllumExpTip} className="px-2 py-0.5 rounded bg-hd-blue/15 border border-hd-blue/40 text-hd-blue">
                    {t.analyzer.demoIllumExp}
                  </span>
                )}
                {inspectedItem.capabilities.bypassesJammer && (
                  <span title={t.analyzer.demoJammerTip} className="px-2 py-0.5 rounded bg-hd-hazard/20 border border-hd-hazard/50 text-amber-200">
                    {t.analyzer.demoJammer}
                  </span>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
