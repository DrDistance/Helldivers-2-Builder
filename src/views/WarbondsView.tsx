import { Check, RotateCcw } from 'lucide-react';
import { catalog, getItemName } from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { WarbondProfile } from '../types/loadout';
import { createAllUnlockedProfile, isItemUnlocked } from '../utils/storage';
import { ItemIcon } from '../components/ItemIcon';
import type { ToastFn } from '../components/Toast';
import { Button, Panel, Toggle } from '../components/ui';

interface WarbondsViewProps {
  profile: WarbondProfile;
  onChange: (next: WarbondProfile) => void;
  lang: Lang;
  onToast: ToastFn;
}

export function WarbondsView({ profile, onChange, lang, onToast }: WarbondsViewProps) {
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

  const replaceWithUndo = (next: WarbondProfile, message: string) => {
    const prev = profile;
    onChange(next);
    onToast(message, { tone: 'info', action: { label: t.common.undo, onClick: () => onChange(prev) } });
  };

  const stats = [
    { label: t.warbonds.statWarbonds, value: `${profile.ownedWarbondIds.length}/${catalog.warbonds.length}` },
    { label: t.warbonds.statWeapons, value: `${unlockedWeapons}/${catalog.weapons.length}` },
    { label: t.warbonds.statStrats, value: `${unlockedStrats}/${catalog.stratagems.length}` },
  ];

  return (
    <div className="space-y-4">
      <Panel bodyClassName="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <h2 className="font-tactical font-bold text-lg text-hd-yellow">{t.warbonds.title}</h2>
            <p className="text-xs text-gray-400 mt-0.5">{t.warbonds.subtitle}</p>
          </div>
          <div className="flex gap-2 shrink-0">
            {stats.map((s) => (
              <div key={s.label} className="rounded border border-hd-border bg-hd-bg px-3 py-1.5 text-center min-w-20">
                <div className="text-[11px] text-gray-400">{s.label}</div>
                <div className="font-mono-tech text-sm font-bold text-hd-blue">{s.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="sm" onClick={() => onChange(createAllUnlockedProfile())}>
            {t.warbonds.unlockAll}
          </Button>
          <Button
            size="sm"
            onClick={() =>
              replaceWithUndo(
                { ownedWarbondIds: ['helldivers-mobilize'], includeSuperStore: false, includeSpecial: false },
                t.warbonds.freeOnly
              )
            }
          >
            {t.warbonds.freeOnly}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            icon={RotateCcw}
            onClick={() =>
              replaceWithUndo(
                { ownedWarbondIds: [], includeSuperStore: false, includeSpecial: false },
                t.warbonds.clearedMsg
              )
            }
          >
            {t.warbonds.clearAll}
          </Button>
        </div>

        <div className="flex flex-wrap gap-x-5 gap-y-1">
          <Toggle checked={profile.includeSuperStore} onChange={(v) => onChange({ ...profile, includeSuperStore: v })}>
            {t.warbonds.superStore}
          </Toggle>
          <Toggle checked={profile.includeSpecial} onChange={(v) => onChange({ ...profile, includeSpecial: v })}>
            {t.warbonds.specialItems}
          </Toggle>
        </div>
      </Panel>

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
              role="checkbox"
              aria-checked={owned}
              onClick={() => toggleWarbond(wb.id)}
              className={`group text-left rounded-lg border overflow-hidden transition-all cursor-pointer ${
                owned
                  ? 'border-hd-yellow bg-hd-surface'
                  : 'border-hd-border bg-hd-bg/70 hover:border-gray-500'
              }`}
            >
              <div className="relative h-28 bg-hd-bg">
                <ItemIcon
                  localIcon={wb.localIcon}
                  remoteIcon={wb.remoteIcon}
                  alt={wb.name}
                  className={`w-full h-full object-cover transition-[filter,opacity] ${
                    owned ? '' : 'grayscale opacity-45 group-hover:opacity-70'
                  }`}
                />
                <div
                  className={`absolute top-0 right-0 hud-chamfer-sm flex items-center gap-1 pl-2.5 pr-2 py-1 text-[11px] font-bold ${
                    owned ? 'bg-hd-yellow text-hd-bg' : 'bg-black/80 text-gray-300 border border-white/10'
                  }`}
                >
                  {owned ? <Check className="w-3.5 h-3.5" /> : <span className="w-3 h-3 rounded-sm border border-gray-400" />}
                  {owned && t.warbonds.owned}
                </div>
                <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-black/80 text-[11px] font-mono-tech text-gray-200">
                  {typeLabel}
                </span>
              </div>
              <div className="p-2.5">
                <div className={`font-medium text-sm truncate ${owned ? 'text-white' : 'text-gray-300'}`}>
                  {getItemName('warbonds', wb, lang)}
                </div>
                {lang === 'zh' && <div className="text-xs text-gray-400 truncate">{wb.name}</div>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
