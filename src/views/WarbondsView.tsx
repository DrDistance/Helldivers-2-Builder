import { CheckSquare, Square } from 'lucide-react';
import { catalog, getItemName } from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { WarbondProfile } from '../types/loadout';
import { createAllUnlockedProfile, isItemUnlocked } from '../utils/storage';
import { ItemIcon } from '../components/ItemIcon';

interface WarbondsViewProps {
  profile: WarbondProfile;
  onChange: (next: WarbondProfile) => void;
  lang: Lang;
}

export function WarbondsView({ profile, onChange, lang }: WarbondsViewProps) {
  const t = UI_TEXT[lang];
  const ownedSet = new Set(profile.ownedWarbondIds);

  const unlockedWeapons = catalog.weapons.filter((w) => isItemUnlocked(w.source, profile)).length;
  const unlockedStrats = catalog.stratagems.filter((s) => isItemUnlocked(s.source, profile)).length;

  const toggleWarbond = (id: string) => {
    const next = ownedSet.has(id)
      ? profile.ownedWarbondIds.filter((x) => x !== id)
      : [...profile.ownedWarbondIds, id];
    onChange({ ...profile, ownedWarbondIds: next });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-tactical font-bold text-lg text-[#FFE800]">
              {t.warbonds.title}
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">{t.warbonds.subtitle}</p>
          </div>
          <div className="text-xs font-mono-tech text-[#38BDF8] bg-[#0B0E11] px-3 py-2 rounded border border-[#2A3442]">
            {lang === 'zh'
              ? `已解锁 ${profile.ownedWarbondIds.length}/${catalog.warbonds.length} 债券 · 武器 ${unlockedWeapons}/${catalog.weapons.length} · 战备 ${unlockedStrats}/${catalog.stratagems.length}`
              : `${profile.ownedWarbondIds.length}/${catalog.warbonds.length} Warbonds · ${unlockedWeapons}/${catalog.weapons.length} Weapons · ${unlockedStrats}/${catalog.stratagems.length} Stratagems`}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onChange(createAllUnlockedProfile())}
            className="px-3 py-1.5 rounded bg-[#FFE800] text-[#0B0E11] font-semibold text-xs cursor-pointer"
          >
            {t.warbonds.unlockAll}
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ownedWarbondIds: ['helldivers-mobilize'],
                includeSuperStore: false,
                includeSpecial: false,
              })
            }
            className="px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer"
          >
            {t.warbonds.freeOnly}
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({
                ownedWarbondIds: [],
                includeSuperStore: false,
                includeSpecial: false,
              })
            }
            className="px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-400 cursor-pointer"
          >
            {t.warbonds.clearAll}
          </button>
        </div>

        <div className="flex flex-wrap gap-4 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-gray-200 cursor-pointer">
            <input
              type="checkbox"
              checked={profile.includeSuperStore}
              onChange={(e) => onChange({ ...profile, includeSuperStore: e.target.checked })}
              className="accent-[#FFE800]"
            />
            {t.warbonds.superStore}
          </label>
          <label className="inline-flex items-center gap-2 text-xs text-gray-200 cursor-pointer">
            <input
              type="checkbox"
              checked={profile.includeSpecial}
              onChange={(e) => onChange({ ...profile, includeSpecial: e.target.checked })}
              className="accent-[#FFE800]"
            />
            {t.warbonds.specialItems}
          </label>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {catalog.warbonds.map((wb) => {
          const owned = ownedSet.has(wb.id);
          const typeLabel =
            wb.type === 'standard'
              ? t.warbonds.standard
              : wb.type === 'legendary'
                ? t.warbonds.legendary
                : t.warbonds.premium;

          return (
            <button
              key={wb.id}
              type="button"
              onClick={() => toggleWarbond(wb.id)}
              className={`text-left rounded-lg border overflow-hidden transition-all cursor-pointer ${
                owned
                  ? 'border-[#FFE800] bg-[#13181F]'
                  : 'border-[#2A3442] bg-[#0B0E11]/70 opacity-65 hover:opacity-100'
              }`}
            >
              <div className="relative h-28 bg-[#0B0E11]">
                <ItemIcon
                  localIcon={wb.localIcon}
                  remoteIcon={wb.remoteIcon}
                  alt={wb.name}
                  className="w-full h-full object-cover"
                />
                <div className="absolute top-2 right-2 p-1 rounded bg-black/70 text-[#FFE800]">
                  {owned ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4 text-gray-400" />}
                </div>
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/75 text-[10px] font-mono-tech text-gray-200">
                  {typeLabel}
                </span>
              </div>
              <div className="p-2.5">
                <div className="font-medium text-sm text-white truncate">
                  {getItemName('warbonds', wb, lang)}
                </div>
                {lang === 'zh' && (
                  <div className="text-[11px] text-gray-400 truncate">{wb.name}</div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
