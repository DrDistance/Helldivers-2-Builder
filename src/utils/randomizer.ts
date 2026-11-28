import {
  armorById,
  boosterById,
  catalog,
  primaryWeapons,
  secondaryWeapons,
  stratagemById,
  throwableWeapons,
  weaponById,
} from '../data/catalog';
import type { Loadout, SlotKey, WarbondProfile } from '../types/loadout';
import { createAllUnlockedProfile, isItemUnlocked } from './storage';

function pickRandom<T>(arr: T[]): T | null {
  if (arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

export function randomizeLoadout(
  current: Loadout,
  lockedSlots: Set<SlotKey>,
  profile: WarbondProfile = createAllUnlockedProfile(),
  respectGameRules = true
): Loadout {
  const filterOwned = <T extends { source?: { type?: string; warbondId?: string | null } }>(
    list: T[]
  ): T[] => {
    const owned = list.filter((item) => isItemUnlocked(item.source, profile));
    return owned.length > 0 ? owned : list;
  };

  const primaryId = lockedSlots.has('primary')
    ? current.primaryId
    : pickRandom(filterOwned(primaryWeapons))?.id ?? current.primaryId;

  const secondaryId = lockedSlots.has('secondary')
    ? current.secondaryId
    : pickRandom(filterOwned(secondaryWeapons))?.id ?? current.secondaryId;

  const throwableId = lockedSlots.has('throwable')
    ? current.throwableId
    : pickRandom(filterOwned(throwableWeapons))?.id ?? current.throwableId;

  const armorId = lockedSlots.has('armor')
    ? current.armorId
    : pickRandom(filterOwned(catalog.armors))?.id ?? current.armorId;

  const boosterId = lockedSlots.has('booster')
    ? current.boosterId
    : pickRandom(filterOwned(catalog.boosters))?.id ?? current.boosterId;

  const stratagemIds = [...current.stratagemIds];
  const ownedStrats = filterOwned(catalog.stratagems);

  for (let i = 0; i < 4; i++) {
    const key = `stratagem${i}` as SlotKey;
    if (lockedSlots.has(key)) continue;

    const usedIds = new Set(stratagemIds.filter((id, idx): id is string => Boolean(id) && idx !== i));
    const hasExosuit = stratagemIds.some(
      (id, idx) => idx !== i && id && stratagemById.get(id)?.capabilities.isExosuit
    );

    const candidates = respectGameRules
      ? ownedStrats.filter(
          (s) => !usedIds.has(s.id) && !(hasExosuit && s.capabilities.isExosuit)
        )
      : ownedStrats;

    const picked = pickRandom(candidates.length > 0 ? candidates : ownedStrats);
    stratagemIds[i] = picked?.id ?? stratagemIds[i];
  }

  return {
    ...current,
    primaryId,
    secondaryId,
    throwableId,
    armorId,
    boosterId,
    stratagemIds,
    updatedAt: Date.now(),
  };
}

export function rollSingleReplacementSlot(
  slot: SlotKey,
  current: Loadout,
  profile: WarbondProfile
): Loadout {
  const owned = <T extends { source?: { type?: string; warbondId?: string | null } }>(
    list: T[]
  ): T[] => {
    const res = list.filter((item) => isItemUnlocked(item.source, profile));
    return res.length > 0 ? res : list;
  };

  if (slot === 'primary') {
    return { ...current, primaryId: pickRandom(owned(primaryWeapons))?.id ?? current.primaryId };
  }
  if (slot === 'secondary') {
    return { ...current, secondaryId: pickRandom(owned(secondaryWeapons))?.id ?? current.secondaryId };
  }
  if (slot === 'throwable') {
    return { ...current, throwableId: pickRandom(owned(throwableWeapons))?.id ?? current.throwableId };
  }
  if (slot === 'armor') {
    return { ...current, armorId: pickRandom(owned(catalog.armors))?.id ?? current.armorId };
  }
  if (slot === 'booster') {
    return { ...current, boosterId: pickRandom(owned(catalog.boosters))?.id ?? current.boosterId };
  }

  const idx = Number(slot.replace('stratagem', ''));
  const nextStrats = [...current.stratagemIds];
  const usedIds = new Set(nextStrats.filter((id, i): id is string => Boolean(id) && i !== idx));
  const hasExosuit = nextStrats.some(
    (id, i) => i !== idx && id && stratagemById.get(id)?.capabilities.isExosuit
  );
  const candidates = owned(catalog.stratagems).filter(
    (s) => !usedIds.has(s.id) && !(hasExosuit && s.capabilities.isExosuit)
  );
  const picked = pickRandom(candidates.length > 0 ? candidates : owned(catalog.stratagems));
  if (picked) nextStrats[idx] = picked.id;
  return { ...current, stratagemIds: nextStrats };
}

export function rollAvailableBooster(
  usedBoosterIds: Set<string>,
  profile: WarbondProfile
): string | null {
  const candidates = catalog.boosters.filter(
    (b) => !usedBoosterIds.has(b.id) && isItemUnlocked(b.source, profile)
  );
  if (candidates.length > 0) return pickRandom(candidates)?.id ?? null;
  const fallback = catalog.boosters.filter((b) => !usedBoosterIds.has(b.id));
  return pickRandom(fallback)?.id ?? null;
}

export function getUnownedSlots(loadout: Loadout, profile: WarbondProfile): SlotKey[] {
  const unowned: SlotKey[] = [];
  const check = (
    slot: SlotKey,
    id: string | null,
    map: Map<string, { source?: { type?: string; warbondId?: string | null } }>
  ) => {
    if (!id) return;
    const item = map.get(id);
    if (item && !isItemUnlocked(item.source, profile)) {
      unowned.push(slot);
    }
  };
  check('primary', loadout.primaryId, weaponById);
  check('secondary', loadout.secondaryId, weaponById);
  check('throwable', loadout.throwableId, weaponById);
  check('armor', loadout.armorId, armorById);
  check('booster', loadout.boosterId, boosterById);
  loadout.stratagemIds.forEach((id, i) => {
    check(`stratagem${i}` as SlotKey, id, stratagemById);
  });
  return unowned;
}
