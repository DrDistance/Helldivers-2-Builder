import { Lock } from 'lucide-react';
import {
  armorById,
  boosterById,
  getItemEffect,
  getItemName,
  passiveById,
  stratagemById,
  weaponById,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { Loadout, SlotKey } from '../types/loadout';
import { ItemIcon } from './ItemIcon';
import { StratagemArrows } from './StratagemArrows';

interface LoadoutCardCompactProps {
  loadout: Loadout;
  lang: Lang;
  unownedSlots?: SlotKey[];
  onReplaceUnowned?: (slot: SlotKey) => void;
}

export function LoadoutCardCompact({
  loadout,
  lang,
  unownedSlots = [],
  onReplaceUnowned,
}: LoadoutCardCompactProps) {
  const t = UI_TEXT[lang];
  const unownedSet = new Set(unownedSlots);

  const primary = loadout.primaryId ? weaponById.get(loadout.primaryId) : undefined;
  const secondary = loadout.secondaryId ? weaponById.get(loadout.secondaryId) : undefined;
  const throwable = loadout.throwableId ? weaponById.get(loadout.throwableId) : undefined;
  const armor = loadout.armorId ? armorById.get(loadout.armorId) : undefined;
  const passive = armor?.passiveId ? passiveById.get(armor.passiveId) : undefined;
  const booster = loadout.boosterId ? boosterById.get(loadout.boosterId) : undefined;

  const gearSlots: Array<{
    slot: SlotKey;
    label: string;
    name: string;
    localIcon?: string;
    remoteIcon?: string;
    sub?: string;
    subIcon?: string;
    subRemoteIcon?: string;
    subTitle?: string;
  }> = [
    {
      slot: 'primary',
      label: t.slots.primary,
      name: primary ? getItemName('weapons', primary, lang) : t.common.none,
      localIcon: primary?.localIcon,
      remoteIcon: primary?.remoteIcon,
    },
    {
      slot: 'secondary',
      label: t.slots.secondary,
      name: secondary ? getItemName('weapons', secondary, lang) : t.common.none,
      localIcon: secondary?.localIcon,
      remoteIcon: secondary?.remoteIcon,
    },
    {
      slot: 'throwable',
      label: t.slots.throwable,
      name: throwable ? getItemName('weapons', throwable, lang) : t.common.none,
      localIcon: throwable?.localIcon,
      remoteIcon: throwable?.remoteIcon,
    },
    {
      slot: 'armor',
      label: t.slots.armor,
      name: armor ? getItemName('armors', armor, lang) : t.common.none,
      localIcon: armor?.localIcon,
      remoteIcon: armor?.remoteIcon,
      sub: passive ? getItemName('passives', passive, lang) : undefined,
      subIcon: passive?.localIcon,
      subRemoteIcon: passive?.remoteIcon,
      subTitle: passive ? getItemEffect('passives', passive, lang) : undefined,
    },
    {
      slot: 'booster',
      label: t.slots.booster,
      name: booster ? getItemName('boosters', booster, lang) : t.common.none,
      localIcon: booster?.localIcon,
      remoteIcon: booster?.remoteIcon,
    },
  ];

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {gearSlots.map((g) => {
          const isUnowned = unownedSet.has(g.slot);
          return (
            <div
              key={g.slot}
              className={`rounded border p-2 flex flex-col items-center text-center gap-1 ${
                isUnowned
                  ? 'border-amber-500/70 bg-amber-950/20'
                  : 'border-hd-border bg-hd-bg/70'
              }`}
            >
              <span className="text-[11px] uppercase tracking-wider text-gray-400">
                {g.label}
              </span>
              <ItemIcon
                localIcon={g.localIcon}
                remoteIcon={g.remoteIcon}
                alt={g.name}
                className="w-14 h-10"
              />
              <span className="text-xs font-medium text-gray-100 line-clamp-1">
                {g.name}
              </span>
              {g.sub && (
                <span
                  title={g.subTitle}
                  className="inline-flex items-center gap-1 text-[11px] text-hd-yellow max-w-full"
                >
                  {g.subIcon && (
                    <ItemIcon
                      localIcon={g.subIcon}
                      remoteIcon={g.subRemoteIcon}
                      alt={g.sub}
                      className="w-3.5 h-3.5 shrink-0"
                    />
                  )}
                  <span className="truncate">{g.sub}</span>
                </span>
              )}
              {isUnowned && (
                <button
                  type="button"
                  onClick={() => onReplaceUnowned?.(g.slot)}
                  className="mt-0.5 px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 text-[11px] cursor-pointer"
                >
                  <Lock className="inline w-3 h-3 mr-0.5 -mt-px" />
                  {onReplaceUnowned ? t.poison.replaceUnowned : t.common.unowned}
                </button>
              )}
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {loadout.stratagemIds.map((id, idx) => {
          const st = id ? stratagemById.get(id) : undefined;
          const slot = `stratagem${idx}` as SlotKey;
          const isUnowned = unownedSet.has(slot);
          const borderAccent =
            st?.permitType === 'offensive'
              ? 'border-hd-red/50'
              : st?.permitType === 'defensive'
                ? 'border-hd-green/50'
                : 'border-hd-blue/50';

          return (
            <div
              key={slot}
              className={`rounded border p-2 flex items-center gap-2 ${
                isUnowned
                  ? 'border-amber-500/70 bg-amber-950/20'
                  : `${st ? borderAccent : 'border-hd-border'} bg-hd-bg/80`
              }`}
            >
              <ItemIcon
                localIcon={st?.localIcon}
                remoteIcon={st?.remoteIcon}
                alt={st ? getItemName('stratagems', st, lang) : t.common.none}
                className="w-10 h-10 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-medium text-gray-100 truncate">
                  {st ? getItemName('stratagems', st, lang) : t.common.none}
                </div>
                {st?.code && <StratagemArrows code={st.code} size={11} />}
                {isUnowned && (
                  <button
                    type="button"
                    onClick={() => onReplaceUnowned?.(slot)}
                    className="mt-1 px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 text-[11px] cursor-pointer block"
                  >
                    <Lock className="inline w-3 h-3 mr-0.5 -mt-px" />
                  {onReplaceUnowned ? t.poison.replaceUnowned : t.common.unowned}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
