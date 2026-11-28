import type {
  DraftAssignment,
  DraftPlayer,
  DraftSettings,
  Loadout,
  PoisonPack,
} from '../types/loadout';
import { getUnownedSlots, rollAvailableBooster } from './randomizer';
import { createAllUnlockedProfile } from './storage';

export interface PoolEntry {
  poolEntryId: string;
  packId: string;
  author: string;
  loadout: Loadout;
}

export type DraftResult =
  | {
      ok: true;
      assignments: DraftAssignment[];
      fellBackToAllowSelf: boolean;
    }
  | {
      ok: false;
      error: 'INSUFFICIENT_POOL' | 'NO_PLAYERS';
    };

export function buildPoolEntries(
  packs: PoisonPack[],
  consumedEntryIds: string[],
  consumeFromPool: boolean
): PoolEntry[] {
  const consumed = new Set(consumedEntryIds);
  const entries: PoolEntry[] = [];
  for (const pack of packs) {
    pack.loadouts.forEach((loadout, idx) => {
      const poolEntryId = `${pack.id}::${loadout.id}::${idx}`;
      if (consumeFromPool && consumed.has(poolEntryId)) return;
      entries.push({
        poolEntryId,
        packId: pack.id,
        author: pack.author,
        loadout,
      });
    });
  }
  return entries;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function findBestAssignment(
  players: DraftPlayer[],
  entries: PoolEntry[],
  requireNoSelf: boolean,
  preferOwned: boolean
): PoolEntry[] | null {
  const n = players.length;
  const shuffled = shuffle(entries);

  const used = new Set<number>();
  const current: PoolEntry[] = new Array(n);
  let best: PoolEntry[] | null = null;
  let bestScore = Infinity;
  let attempts = 0;
  const MAX_ATTEMPTS = 600;

  function costFor(player: DraftPlayer, entry: PoolEntry): number {
    if (!preferOwned) return 0;
    const profile = player.warbondProfile || createAllUnlockedProfile();
    return getUnownedSlots(entry.loadout, profile).length;
  }

  function backtrack(idx: number, accScore: number): void {
    if (attempts >= MAX_ATTEMPTS) return;
    if (accScore >= bestScore) return;
    if (idx === n) {
      attempts++;
      bestScore = accScore;
      best = [...current];
      return;
    }
    const player = players[idx];
    const pName = player.name.trim().toLowerCase();

    for (let i = 0; i < shuffled.length; i++) {
      if (used.has(i)) continue;
      const entry = shuffled[i];
      if (requireNoSelf && entry.author.trim().toLowerCase() === pName) {
        continue;
      }
      const c = costFor(player, entry);
      if (accScore + c >= bestScore) continue;
      used.add(i);
      current[idx] = entry;
      backtrack(idx + 1, accScore + c);
      used.delete(i);
      if (bestScore === 0 && !preferOwned) return;
    }
  }

  backtrack(0, 0);
  return best;
}

export function runPoisonDraft(params: {
  players: DraftPlayer[];
  poolEntries: PoolEntry[];
  settings: DraftSettings;
}): DraftResult {
  const { players, poolEntries, settings } = params;
  if (players.length === 0) {
    return { ok: false, error: 'NO_PLAYERS' };
  }
  if (poolEntries.length < players.length) {
    return { ok: false, error: 'INSUFFICIENT_POOL' };
  }

  let fellBackToAllowSelf = false;
  let chosen: PoolEntry[] | null = null;

  if (!settings.allowSelf) {
    chosen = findBestAssignment(players, poolEntries, true, settings.preferOwned);
    if (!chosen) {
      fellBackToAllowSelf = true;
      chosen = findBestAssignment(players, poolEntries, false, settings.preferOwned);
    }
  } else {
    chosen = findBestAssignment(players, poolEntries, false, settings.preferOwned);
  }

  if (!chosen) {
    return { ok: false, error: 'INSUFFICIENT_POOL' };
  }

  const usedBoosters = new Set<string>();
  const assignments: DraftAssignment[] = chosen.map((entry, idx) => {
    const player = players[idx];
    const profile = player.warbondProfile || createAllUnlockedProfile();
    const clonedLoadout: Loadout = {
      ...entry.loadout,
      stratagemIds: [...entry.loadout.stratagemIds],
    };

    let boosterConflict = false;
    let boosterAutoReplaced = false;
    let originalBoosterId: string | null | undefined = undefined;

    if (clonedLoadout.boosterId) {
      if (usedBoosters.has(clonedLoadout.boosterId)) {
        boosterConflict = true;
        if (settings.deduplicateBoosters) {
          originalBoosterId = clonedLoadout.boosterId;
          const replacement = rollAvailableBooster(usedBoosters, profile);
          if (replacement) {
            clonedLoadout.boosterId = replacement;
            usedBoosters.add(replacement);
            boosterAutoReplaced = true;
          }
        }
      } else {
        usedBoosters.add(clonedLoadout.boosterId);
      }
    }

    const isBoomerang =
      entry.author.trim().toLowerCase() === player.name.trim().toLowerCase();

    return {
      playerId: player.id,
      playerName: player.name,
      loadout: clonedLoadout,
      sourcePackId: entry.packId,
      sourceLoadoutId: entry.loadout.id,
      poolEntryId: entry.poolEntryId,
      author: entry.author,
      isBoomerang,
      boosterConflict,
      boosterAutoReplaced,
      originalBoosterId,
      unownedSlots: getUnownedSlots(clonedLoadout, profile),
      revealStage: 1,
    };
  });

  return {
    ok: true,
    assignments,
    fellBackToAllowSelf,
  };
}
