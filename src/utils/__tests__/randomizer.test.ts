import { describe, expect, it } from 'vitest';
import { stratagemById } from '../../data/catalog';
import type { Loadout, SlotKey } from '../../types/loadout';
import { analyzeLoadout } from '../analyzer';
import { randomizeLoadout } from '../randomizer';
import { createAllUnlockedProfile } from '../storage';

const baseLoadout: Loadout = {
  id: 'rand-test',
  name: 'Test',
  front: 'any',
  tags: [],
  primaryId: 'ar-23-liberator',
  secondaryId: 'p-2-peacemaker',
  throwableId: 'g-12-high-explosive',
  armorId: 'b-01-tactical',
  stratagemIds: [null, null, null, null],
  boosterId: null,
  createdAt: 1,
  updatedAt: 1,
};

describe('randomizer', () => {
  const profile = createAllUnlockedProfile();

  it('tactical preset produces anti-tank, demolition, <=1 backpack, <=1 support weapon, and respects locks', () => {
    const locked = new Set<SlotKey>(['primary']);
    const rolled = randomizeLoadout(baseLoadout, locked, profile, true, 'tactical');
    expect(rolled.primaryId).toBe('ar-23-liberator');

    const strats = rolled.stratagemIds
      .map((id) => (id ? stratagemById.get(id) : undefined))
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
    expect(new Set(rolled.stratagemIds.filter(Boolean)).size).toBe(4);
    expect(strats.filter((s) => s.capabilities.usesBackpack).length).toBeLessThanOrEqual(1);
    expect(strats.filter((s) => s.kind === 'support_weapon').length).toBeLessThanOrEqual(1);

    const analysis = analyzeLoadout(rolled);
    expect(analysis.capabilities.hasAntiTank).toBe(true);
    expect(analysis.capabilities.hasDemolition).toBe(true);
  });

  it('classic preset preserves locked slots and obeys game rules', () => {
    const locked = new Set<SlotKey>(['armor', 'stratagem0']);
    const withStrat = {
      ...baseLoadout,
      stratagemIds: ['eagle-500kg-bomb', null, null, null],
    };
    const rolled = randomizeLoadout(withStrat, locked, profile, true, 'classic');
    expect(rolled.armorId).toBe('b-01-tactical');
    expect(rolled.stratagemIds[0]).toBe('eagle-500kg-bomb');
    expect(new Set(rolled.stratagemIds.filter(Boolean)).size).toBe(4);
  });

  it('poison preset produces higher average toxicity than tactical preset', () => {
    let tacticalSum = 0;
    let poisonSum = 0;
    for (let i = 0; i < 6; i++) {
      tacticalSum += analyzeLoadout(
        randomizeLoadout(baseLoadout, new Set(), profile, true, 'tactical')
      ).toxicityScore;
      poisonSum += analyzeLoadout(
        randomizeLoadout(baseLoadout, new Set(), profile, true, 'poison')
      ).toxicityScore;
    }
    expect(poisonSum / 6).toBeGreaterThan(tacticalSum / 6);
  });
});
