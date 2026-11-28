import { useMemo, useState } from 'react';
import { Lock, Search, X } from 'lucide-react';
import {
  catalog,
  getItemEffect,
  getItemName,
  getItemSubName,
  matchesQuery,
  passiveById,
  primaryWeapons,
  secondaryWeapons,
  stratagemById,
  throwableWeapons,
  type ArmorItem,
  type BoosterItem,
  type StratagemItem,
  type WeaponItem,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { WarbondProfile } from '../types/loadout';
import { isItemUnlocked } from '../utils/storage';
import { ItemIcon } from './ItemIcon';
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
  respectGameRules: boolean;
  onSelect: (id: string | null) => void;
  onClose: () => void;
}

export function EquipmentPickerModal({
  target,
  lang,
  profile,
  equippedStratagemIds,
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
      return matchesQuery('armors', a, query);
    });
  }, [target.type, ownedOnly, profile, weightFilter, passiveFilter, query]);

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

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-lg border border-[#FFE800]/60 bg-[#13181F] shadow-2xl overflow-hidden"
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
                <div className="max-h-32 overflow-y-auto grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 bg-[#0B0E11] rounded border border-[#2A3442]">
                  <button
                    type="button"
                    onClick={() => setPassiveFilter('all')}
                    className={`px-2 py-1.5 rounded text-xs text-left cursor-pointer border ${
                      passiveFilter === 'all'
                        ? 'border-[#FFE800] bg-[#FFE800]/15 text-[#FFE800]'
                        : 'border-transparent text-gray-300 hover:bg-[#1B222C]'
                    }`}
                  >
                    {t.picker.allPassives}
                  </button>
                  {catalog.passives.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPassiveFilter(p.id)}
                      className={`px-2 py-1.5 rounded text-xs text-left flex items-center gap-1.5 cursor-pointer border ${
                        passiveFilter === p.id
                          ? 'border-[#FFE800] bg-[#FFE800]/15 text-[#FFE800]'
                          : 'border-transparent text-gray-300 hover:bg-[#1B222C]'
                      }`}
                    >
                      <ItemIcon
                        localIcon={p.localIcon}
                        remoteIcon={p.remoteIcon}
                        alt={p.name}
                        className="w-4 h-4 shrink-0"
                      />
                      <span className="truncate">{getItemName('passives', p, lang)}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Grid Results */}
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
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
                  onClick={() => {
                    onSelect(w.id);
                    onClose();
                  }}
                  className="text-left rounded-lg border border-[#2A3442] bg-[#0B0E11]/80 hover:border-[#FFE800] p-2.5 flex items-center gap-3 transition-colors cursor-pointer"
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
                    <div className="text-[11px] text-gray-500 mt-0.5 truncate">
                      {w.source.label}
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
                  className={`text-left rounded-lg border border-[#2A3442] border-l-4 ${accent} bg-[#0B0E11]/80 p-2.5 flex items-center gap-3 transition-colors ${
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
              return (
                <button
                  key={a.id}
                  type="button"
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
                    className="w-12 h-12 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-medium text-sm text-white truncate">
                        {getItemName('armors', a, lang)}
                      </span>
                      {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                    </div>
                    {passive && (
                      <div className="text-[11px] text-[#FFE800] truncate">
                        {getItemName('passives', passive, lang)}
                      </div>
                    )}
                    <div className="text-[11px] text-gray-400 font-mono-tech mt-0.5">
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
      </div>
    </div>
  );
}
