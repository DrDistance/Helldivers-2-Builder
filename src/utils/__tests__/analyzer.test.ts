import { describe, expect, it } from 'vitest';
import { analyzeLoadout } from '../analyzer';
import type { Loadout } from '../../types/loadout';

describe('analyzer', () => {
  it('detects backpack conflict, multiple exosuits, and anti-tank capability', () => {
    const loadout: Loadout = {
      id: 'test-1',
      name: 'Conflict Test',
      front: 'any',
      tags: [],
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'g-12-high-explosive',
      armorId: 'b-01-tactical',
      stratagemIds: [
        'gr-8-recoilless-rifle',
        'sh-32-shield-generator-pack',
        'exo-45-patriot-exosuit',
        'exo-49-emancipator-exosuit',
      ],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    };

    const res = analyzeLoadout(loadout);
    expect(res.capabilities.hasAntiTank).toBe(true);
    expect(res.warnings).toContain('backpack_conflict');
    expect(res.warnings).toContain('multiple_exosuits');
  });

  it('detects fire synergy with Inflammable armor', () => {
    const loadout: Loadout = {
      id: 'test-2',
      name: 'Fire Build',
      front: 'terminids',
      tags: [],
      primaryId: 'flam-66-torcher',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'g-10-incendiary',
      armorId: 'i-09-heatseeker',
      stratagemIds: ['eagle-500kg-bomb', 'orbital-napalm-barrage', 'flam-40-flamethrower', 'b-1-supply-pack'],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    };

    const res = analyzeLoadout(loadout);
    expect(res.synergies).toContain('fire_resistant');
  });
});
