import { describe, expect, it } from 'vitest';
import { createBlindBoxPresets, createStarterPresets } from '../../data/starterPresets';
import { analyzeLoadout } from '../analyzer';
import { getDefaultAnalyzerConfig } from '../storage';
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

  it('detects multiple support weapons', () => {
    const loadout: Loadout = {
      id: 'test-3',
      name: 'Support Conflict',
      front: 'any',
      tags: [],
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'g-12-high-explosive',
      armorId: 'b-01-tactical',
      stratagemIds: ['mg-43-machine-gun', 'apw-1-anti-materiel-rifle', 'eagle-500kg-bomb', 'b-1-supply-pack'],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    };

    const res = analyzeLoadout(loadout);
    expect(res.warnings).toContain('multiple_support_weapons');
  });

  it('enforces 3-front demolition rules (Terminids require 20+ explosive or 40 demo; Bots/Illuminate allow AP5+)', () => {
    const base: Loadout = {
      id: 'demo-front-test',
      name: 'Demo Front',
      front: 'terminids',
      tags: [],
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'g-23-stun',
      armorId: 'b-01-tactical',
      stratagemIds: ['rs-422-railgun', 'b-1-supply-pack', 'orbital-ems-strike', 'eagle-smoke-strike'],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    };

    const terminidRes = analyzeLoadout({ ...base, front: 'terminids' });
    const botRes = analyzeLoadout({ ...base, front: 'automatons' });
    const illumRes = analyzeLoadout({ ...base, front: 'illuminate' });
    expect(terminidRes.demolitionReport.hasBugHoleClosing).toBe(false);
    expect(terminidRes.capabilities.hasDemolition).toBe(false);
    expect(terminidRes.warnings).toContain('no_demolition');
    expect(botRes.capabilities.hasDemolition).toBe(true);
    expect(illumRes.capabilities.hasDemolition).toBe(true);
    expect(terminidRes.capabilities.elements).not.toContain('arc');
  });

  it('distinguishes Illuminate +150% explosive advantage (500kg yes, RR-only no) and Jammer bypass (Portable Hellbomb only)', () => {
    const rrLoadout: Loadout = {
      id: 'rr-illum',
      name: 'RR Illum',
      front: 'illuminate',
      tags: [],
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'g-23-stun',
      armorId: 'b-01-tactical',
      stratagemIds: ['gr-8-recoilless-rifle', 'a-g-16-gatling-sentry', 'orbital-gas-strike', 'eagle-smoke-strike'],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    };
    const rrRes = analyzeLoadout(rrLoadout);
    expect(rrRes.demolitionReport.hasIlluminateExplosiveAdv).toBe(false);
    expect(rrRes.synergies).not.toContain('illuminate_explosive_adv');

    const kgLoadout: Loadout = {
      ...rrLoadout,
      stratagemIds: ['eagle-500kg-bomb', 'b-1-supply-pack', 'orbital-gas-strike', 'a-g-16-gatling-sentry'],
    };
    const kgRes = analyzeLoadout(kgLoadout);
    expect(kgRes.demolitionReport.hasIlluminateExplosiveAdv).toBe(true);
    expect(kgRes.synergies).toContain('illuminate_explosive_adv');
    expect(kgRes.demolitionReport.hasJammerBypass).toBe(false);

    const hellbombRes = analyzeLoadout({
      ...kgLoadout,
      front: 'automatons',
      stratagemIds: ['b-100-portable-hellbomb', 'eagle-500kg-bomb', 'gr-8-recoilless-rifle', 'a-mls-4x-rocket-sentry'],
    });
    expect(hellbombRes.demolitionReport.hasJammerBypass).toBe(true);
    expect(hellbombRes.synergies).toContain('jammer_bypass');
  });

  it('grades chaos blind-box as luan, starter meta as shen/hang, and weak kit as lao', () => {
    const chaosPreset = createBlindBoxPresets()[0];
    const chaosRes = analyzeLoadout(chaosPreset);
    expect(chaosRes.chaosScore).toBeGreaterThanOrEqual(65);
    expect(chaosRes.tier).toBe('luan');

    const customCfg = { ...getDefaultAnalyzerConfig(), chaosStampThreshold: 101 };
    const fallbackRes = analyzeLoadout(chaosPreset, customCfg);
    expect(fallbackRes.tier).toBe(fallbackRes.combatTier);

    for (const preset of createStarterPresets()) {
      const res = analyzeLoadout(preset);
      expect(['shen', 'hang']).toContain(res.tier);
    }

    const prisonKit: Loadout = {
      id: 'prison-1',
      name: 'Pure Prison',
      front: 'terminids',
      tags: [],
      primaryId: 'r-2124-constitution',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'k-2-throwing-knife',
      armorId: 'b-01-tactical',
      stratagemIds: ['eagle-smoke-strike', 'orbital-smoke-strike', 'orbital-ems-strike', 'sh-20-ballistic-shield-backpack'],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    };
    const prisonRes = analyzeLoadout(prisonKit);
    expect(prisonRes.tier).toBe('lao');
  });
});
