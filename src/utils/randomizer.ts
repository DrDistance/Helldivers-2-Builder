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
import { analyzeLoadout, PRISON_STRATAGEM_IDS, PRISON_WEAPON_IDS } from './analyzer';
import { createAllUnlockedProfile, isItemUnlocked, type AnalyzerConfig } from './storage';

export type RandomizePreset = 'tactical' | 'classic' | 'poison';

function pickRandom<T>(arr: T[]): T | null {
  if (arr.length === 0) return null;
  return arr[Math.floor(Math.random() * arr.length)];
}

function pickWeighted<T>(arr: T[], weightFn: (item: T) => number): T | null {
  if (arr.length === 0) return null;
  const weights = arr.map((item) => Math.max(0, weightFn(item)));
  const total = weights.reduce((a, b) => a + b, 0);
  if (total <= 0) return pickRandom(arr);
  let r = Math.random() * total;
  for (let i = 0; i < arr.length; i++) {
    r -= weights[i];
    if (r <= 0) return arr[i];
  }
  return arr[arr.length - 1];
}

function rollClassicCandidate(
  current: Loadout,
  lockedSlots: Set<SlotKey>,
  profile: WarbondProfile,
  respectGameRules: boolean,
  balanceArmorByPassive: boolean,
  downweightPrison = false
): Loadout {
  const filterOwned = <T extends { source?: { type?: string; warbondId?: string | null } }>(
    list: T[]
  ): T[] => {
    const owned = list.filter((item) => isItemUnlocked(item.source, profile));
    return owned.length > 0 ? owned : list;
  };

  const pickWeapon = <T extends { id: string }>(arr: T[]): T | null =>
    downweightPrison
      ? pickWeighted(arr, (w) => (PRISON_WEAPON_IDS.has(w.id) ? 0.08 : 1.0))
      : pickRandom(arr);

  const primaryId = lockedSlots.has('primary')
    ? current.primaryId
    : pickWeapon(filterOwned(primaryWeapons))?.id ?? current.primaryId;

  const secondaryId = lockedSlots.has('secondary')
    ? current.secondaryId
    : pickWeapon(filterOwned(secondaryWeapons))?.id ?? current.secondaryId;

  const throwableId = lockedSlots.has('throwable')
    ? current.throwableId
    : pickWeapon(filterOwned(throwableWeapons))?.id ?? current.throwableId;

  let armorId = current.armorId;
  if (!lockedSlots.has('armor')) {
    const ownedArmors = filterOwned(catalog.armors);
    if (balanceArmorByPassive) {
      const passiveIds = Array.from(new Set(ownedArmors.map((a) => a.passiveId)));
      const chosenPassive = pickRandom(passiveIds);
      const matching = chosenPassive
        ? ownedArmors.filter((a) => a.passiveId === chosenPassive)
        : ownedArmors;
      armorId = pickRandom(matching)?.id ?? current.armorId;
    } else {
      armorId = pickRandom(ownedArmors)?.id ?? current.armorId;
    }
  }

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

    const pool = candidates.length > 0 ? candidates : ownedStrats;
    const picked = downweightPrison
      ? pickWeighted(pool, (s) => (PRISON_STRATAGEM_IDS.has(s.id) ? 0.08 : 1.0))
      : pickRandom(pool);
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

export function randomizeLoadout(
  current: Loadout,
  lockedSlots: Set<SlotKey>,
  profile: WarbondProfile = createAllUnlockedProfile(),
  respectGameRules = true,
  preset: RandomizePreset = 'tactical',
  analyzerConfig?: AnalyzerConfig
): Loadout {
  if (preset === 'classic') {
    return rollClassicCandidate(current, lockedSlots, profile, respectGameRules, false);
  }

  if (preset === 'tactical') {
    let bestCandidate = rollClassicCandidate(current, lockedSlots, profile, respectGameRules, true, true);
    let bestScore = -1;

    for (let attempt = 0; attempt < 40; attempt++) {
      const candidate =
        attempt === 0
          ? bestCandidate
          : rollClassicCandidate(current, lockedSlots, profile, respectGameRules, true, true);
      const strats = candidate.stratagemIds
        .map((id) => (id ? stratagemById.get(id) : undefined))
        .filter((s): s is NonNullable<typeof s> => Boolean(s));
      const supportCount = strats.filter((s) => s.kind === 'support_weapon').length;
      const backpackCount = strats.filter((s) => s.capabilities.usesBackpack).length;
      const analysis = analyzeLoadout(
        candidate.front === 'any' ? { ...candidate, front: 'terminids' } : candidate,
        analyzerConfig
      );

      let score = 0;
      if (supportCount <= 1) score += 2;
      if (backpackCount <= 1) score += 2;
      if (analysis.capabilities.hasAntiTank) score += 2;
      if (analysis.capabilities.hasDemolition) score += 2;

      if (score >= 8) return candidate;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = candidate;
      }
    }
    return bestCandidate;
  }

  // 'poison' preset: pick randomly among top 3 highest-toxicity/chaos candidates
  const scored: Array<{ candidate: Loadout; score: number }> = [];
  for (let attempt = 0; attempt < 25; attempt++) {
    const candidate = rollClassicCandidate(current, lockedSlots, profile, respectGameRules, false);
    const strats = candidate.stratagemIds
      .map((id) => (id ? stratagemById.get(id) : undefined))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    const supportCount = strats.filter((s) => s.kind === 'support_weapon').length;
    const backpackCount = strats.filter((s) => s.capabilities.usesBackpack).length;
    const analysis = analyzeLoadout(candidate, analyzerConfig);
    const score =
      Math.max(analysis.toxicityScore, analysis.chaosScore * 0.9) +
      (supportCount > 1 ? 15 : 0) +
      (backpackCount > 1 ? 10 : 0);
    scored.push({ candidate, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 3);
  return pickRandom(top)?.candidate ?? scored[0].candidate;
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
