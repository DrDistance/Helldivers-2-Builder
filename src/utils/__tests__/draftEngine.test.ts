import { describe, expect, it } from 'vitest';
import { buildPoolEntries, runPoisonDraft } from '../draftEngine';
import type { DraftPlayer, Loadout, PoisonPack } from '../../types/loadout';

function makeLoadout(id: string, boosterId: string | null = 'hellpod-space-optimization'): Loadout {
  return {
    id,
    name: `Loadout ${id}`,
    front: 'any',
    tags: [],
    primaryId: 'ar-23-liberator',
    secondaryId: 'p-2-peacemaker',
    throwableId: 'g-12-high-explosive',
    armorId: 'b-01-tactical',
    stratagemIds: ['eagle-500kg-bomb', 'orbital-precision-strike', 'mg-43-machine-gun', 'b-1-supply-pack'],
    boosterId,
    createdAt: 1,
    updatedAt: 1,
  };
}

describe('draftEngine', () => {
  const packs: PoisonPack[] = [
    {
      id: 'pk-a',
      author: 'Alice',
      createdAt: 1,
      rawCode: 'x',
      loadouts: [makeLoadout('a1'), makeLoadout('a2')],
    },
    {
      id: 'pk-b',
      author: 'Bob',
      createdAt: 1,
      rawCode: 'y',
      loadouts: [makeLoadout('b1'), makeLoadout('b2')],
    },
  ];

  const players: DraftPlayer[] = [
    { id: 'p1', name: 'Alice' },
    { id: 'p2', name: 'Bob' },
  ];

  it('avoids self-draw in No-Self mode when solvable', () => {
    const pool = buildPoolEntries(packs, [], true);
    const res = runPoisonDraft({
      players,
      poolEntries: pool,
      settings: {
        allowSelf: false,
        consumeFromPool: true,
        preferOwned: false,
        deduplicateBoosters: true,
      },
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.fellBackToAllowSelf).toBe(false);
      expect(res.assignments.every((a) => !a.isBoomerang)).toBe(true);
    }
  });

  it('gracefully falls back when No-Self is impossible', () => {
    const singleAuthorPack: PoisonPack[] = [
      { id: 'pk-only', author: 'Alice', createdAt: 1, rawCode: 'z', loadouts: [makeLoadout('a1')] },
    ];
    const pool = buildPoolEntries(singleAuthorPack, [], true);
    const res = runPoisonDraft({
      players: [{ id: 'p1', name: 'Alice' }],
      poolEntries: pool,
      settings: {
        allowSelf: false,
        consumeFromPool: true,
        preferOwned: false,
        deduplicateBoosters: true,
      },
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.fellBackToAllowSelf).toBe(true);
      expect(res.assignments[0].isBoomerang).toBe(true);
    }
  });

  it('deduplicates boosters across squad', () => {
    const pool = buildPoolEntries(packs, [], true);
    const res = runPoisonDraft({
      players,
      poolEntries: pool,
      settings: {
        allowSelf: true,
        consumeFromPool: true,
        preferOwned: false,
        deduplicateBoosters: true,
      },
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      const boosters = res.assignments.map((a) => a.loadout.boosterId).filter(Boolean);
      expect(new Set(boosters).size).toBe(boosters.length);
    }
  });
});
