import { describe, expect, it } from 'vitest';
import { createBlindBoxPresets, createStarterPresets } from '../../data/starterPresets';
import {
  applyLiveRatingOverrides,
  getCurrentRatingOverrides,
  stratagemById,
  weaponById,
} from '../../data/catalog';
import { analyzeLoadout } from '../analyzer';
import { randomizeLoadout } from '../randomizer';
import { createAllUnlockedProfile, getDefaultAnalyzerConfig } from '../storage';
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

  it('gates 6D radar and combat tier behind selecting a specific front (except chaos luan override)', () => {
    const anyFrontKit: Loadout = {
      id: 'any-front',
      name: 'Any Front',
      front: 'any',
      tags: [],
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'g-12-high-explosive',
      armorId: 'b-01-tactical',
      stratagemIds: ['eagle-500kg-bomb', 'orbital-precision-strike', 'mg-43-machine-gun', 'b-1-supply-pack'],
      boosterId: 'hellpod-space-optimization',
      createdAt: 1,
      updatedAt: 1,
    };
    const anyRes = analyzeLoadout(anyFrontKit);
    expect(anyRes.frontSelected).toBeNull();
    expect(anyRes.radar).toBeNull();
    expect(anyRes.tier).toBeNull();

    const bugRes = analyzeLoadout({ ...anyFrontKit, front: 'terminids' });
    expect(bugRes.frontSelected).toBe('terminids');
    expect(bugRes.radar).not.toBeNull();
    expect(bugRes.tier).not.toBeNull();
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
      expect(['shen', 'hang', 'zhong', 'yong']).toContain(res.tier);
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

  it('never grades Concussive Liberator + Re-Educator + Arc Thrower as shen or hang, and keeps classic random shen < 25%', () => {
    const userPrisonWith500: Loadout = {
      id: 'user-prison-500',
      name: 'User Prison + 500kg',
      front: 'terminids',
      tags: [],
      primaryId: 'ar-23c-liberator-concussive',
      secondaryId: 'p-35-re-educator',
      throwableId: 'g-12-high-explosive',
      armorId: 'b-01-tactical',
      stratagemIds: ['arc-3-arc-thrower', 'eagle-500kg-bomb', 'a-mg-43-machine-gun-sentry', 'b-1-supply-pack'],
      boosterId: 'hellpod-space-optimization',
      createdAt: 1,
      updatedAt: 1,
    };
    const res1 = analyzeLoadout(userPrisonWith500);
    expect(['yong', 'lao']).toContain(res1.tier);
    expect(res1.warnings).toContain('weak_primary');
    expect(res1.warnings).toContain('weak_stratagem');

    const userPrisonNo500: Loadout = {
      ...userPrisonWith500,
      stratagemIds: ['arc-3-arc-thrower', 'orbital-smoke-strike', 'a-m-23-ems-mortar-sentry', 'b-1-supply-pack'],
    };
    expect(analyzeLoadout(userPrisonNo500).tier).toBe('lao');

    expect(weaponById.get('las-5-scythe')?.capabilities.elements).not.toContain('fire');

    const profile = createAllUnlockedProfile();
    let shenCount = 0;
    for (let i = 0; i < 60; i++) {
      const rolled = randomizeLoadout(userPrisonWith500, new Set(), profile, true, 'classic');
      if (analyzeLoadout(rolled).tier === 'shen') shenCount++;
    }
    expect(shenCount).toBeLessThan(15);
  });

  it('enforces weakest-link bottleneck, anti-fake-AT, expendable compatibility, starter shen, and unbiased tactical spread', () => {
    const single500Bug: Loadout = {
      id: 'weakest-link-at',
      name: 'Single 500kg AT',
      front: 'terminids',
      tags: [],
      primaryId: 'sg-225ie-breaker-incendiary',
      secondaryId: 'p-2-peacemaker',
      throwableId: 'g-4-gas',
      armorId: 'b-01-tactical',
      stratagemIds: ['eagle-500kg-bomb', 'a-g-16-gatling-sentry', 'eagle-cluster-bomb', 'b-1-supply-pack'],
      boosterId: 'hellpod-space-optimization',
      createdAt: 1,
      updatedAt: 1,
    };
    const weakAtRes = analyzeLoadout(single500Bug);
    expect(['yong', 'lao']).toContain(weakAtRes.tier);
    expect(weakAtRes.combatScore!).toBeLessThanOrEqual(65);

    const fixedAtRes = analyzeLoadout({
      ...single500Bug,
      stratagemIds: ['eagle-500kg-bomb', 'a-g-16-gatling-sentry', 'eat-17-expendable-anti-tank', 'b-1-supply-pack'],
    });
    expect(['hang', 'shen', 'zhong']).toContain(fixedAtRes.tier);

    const fakeAtKit: Loadout = {
      id: 'fake-at-kit',
      name: 'Fake AT',
      front: 'terminids',
      tags: [],
      primaryId: 'm7s-smg',
      secondaryId: 'p-11-stim-pistol',
      throwableId: 'g-16-impact',
      armorId: 'b-01-tactical',
      stratagemIds: ['m-105-stalwart', 'm-104-incinerator-frv', 'eagle-gas-airstrike', 'sh-20-ballistic-shield-backpack'],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    };
    const fakeAtRes = analyzeLoadout(fakeAtKit);
    expect(fakeAtRes.tier).toBe('lao');
    expect(fakeAtRes.combatScore!).toBeLessThan(45);

    const permPlusExp = analyzeLoadout({
      ...single500Bug,
      stratagemIds: ['mg-43-machine-gun', 'eat-17-expendable-anti-tank', 'eagle-500kg-bomb', 'b-1-supply-pack'],
    });
    expect(permPlusExp.warnings).not.toContain('multiple_support_weapons');

    const starters = createStarterPresets().map((p) => analyzeLoadout(p));
    expect(starters[0].tier).toBe('shen');
    expect(starters[0].combatScore!).toBeGreaterThanOrEqual(85);
    expect(['shen', 'hang', 'zhong', 'yong']).toContain(starters[2].tier);
    expect(['shen', 'hang']).toContain(starters[1].tier);
    expect(starters[1].combatScore!).toBeGreaterThanOrEqual(80);

    const profile = createAllUnlockedProfile();
    const base: Loadout = { ...single500Bug, stratagemIds: [null, null, null, null] };
    const tiersSeen = new Set<string>();
    const scores: number[] = [];
    let hangCount = 0;
    for (let i = 0; i < 80; i++) {
      const rolled = randomizeLoadout(base, new Set(), profile, true, 'tactical');
      const res = analyzeLoadout(rolled);
      tiersSeen.add(res.tier!);
      scores.push(res.combatScore!);
      if (res.tier === 'hang') hangCount++;
    }
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const std = Math.sqrt(scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length);
    expect(hangCount / 80).toBeLessThan(0.65);
    expect(tiersSeen.size).toBeGreaterThanOrEqual(3);
    expect(std).toBeGreaterThanOrEqual(10);
  });

  it('slashes trash melee weapons (<1.0) while exempting cqc-20-breaching-hammer', () => {
    const saber = weaponById.get('cqc-2-saber')!;
    const hammer = stratagemById.get('cqc-20-breaching-hammer')!;
    expect(saber.capabilities.radarByFront.terminids.crowdClear).toBeLessThan(1.0);
    expect(saber.capabilities.radarByFront.terminids.selfDefense).toBeLessThan(1.0);
    expect(hammer.capabilities.radarByFront.terminids.antiTank).toBeGreaterThanOrEqual(7.0);
    expect(hammer.capabilities.radarByFront.terminids.demolition).toBeGreaterThanOrEqual(6.5);
  });

  it('slashes tx-41-sterilizer and meme stratagems and caps loadout score', () => {
    const base = createStarterPresets()[0];
    const loadout: Loadout = {
      ...base,
      front: 'terminids',
      stratagemIds: ['tx-41-sterilizer', 'eagle-500kg-bomb', 'orbital-napalm-barrage', 'ax-las-5-guard-dog-rover'],
    };
    const res = analyzeLoadout(loadout);
    expect(res.combatScore).toBeLessThanOrEqual(65);
    expect(res.combatBreakdown.some((b) => b.key === 'meme_strat')).toBe(true);
  });

  it('keeps ar-23c-liberator-concussive low on selfDefense and far below g-4-gas/s-11-speargun on control', () => {
    const conc = weaponById.get('ar-23c-liberator-concussive')!;
    const gas = weaponById.get('g-4-gas')!;
    const spear = stratagemById.get('s-11-speargun')!;
    expect(conc.capabilities.radarByFront.terminids.selfDefense).toBeLessThanOrEqual(1.5);
    expect(conc.capabilities.radarByFront.terminids.control).toBeLessThan(4.0);
    expect(gas.capabilities.radarByFront.terminids.control).toBeGreaterThanOrEqual(8.5);
    expect(spear.capabilities.radarByFront.terminids.control).toBeGreaterThanOrEqual(8.0);
  });

  it('penalizes self-blast primary without close-range peel (eruptor + gp + rr) vs fixed eruptor loadout', () => {
    const base = createStarterPresets()[0];
    const trap: Loadout = {
      ...base,
      front: 'terminids',
      armorId: 'b-01-tactical',
      boosterId: 'hellpod-space-optimization',
      primaryId: 'r-36-eruptor',
      secondaryId: 'gp-31-grenade-pistol',
      stratagemIds: ['gr-8-recoilless-rifle', 'eagle-500kg-bomb', 'orbital-gatling-barrage', 'a-mg-43-machine-gun-sentry'],
    };
    const fixed: Loadout = {
      ...trap,
      secondaryId: 'p-19-redeemer',
      stratagemIds: ['las-99-quasar-cannon', 'sh-32-shield-generator-pack', 'eagle-500kg-bomb', 'orbital-gatling-barrage'],
    };
    const trapRes = analyzeLoadout(trap);
    const fixedRes = analyzeLoadout(fixed);
    expect(trapRes.radar!.selfDefense).toBeLessThan(6.0);
    expect(fixedRes.radar!.selfDefense).toBeGreaterThan(trapRes.radar!.selfDefense + 1.5);
  });

  it('distinguishes marksman vs shotgun across fronts and keeps smoke exempt from 牢九门', () => {
    const diligence = weaponById.get('r-63cs-diligence-counter-sniper')!;
    const cookout = weaponById.get('sg-451-cookout')!;
    expect(diligence.capabilities.radarByFront.terminids.crowdClear).toBeLessThan(3.5);
    expect(diligence.capabilities.radarByFront.automatons.crowdClear).toBeGreaterThan(7.5);
    expect(cookout.capabilities.radarByFront.terminids.crowdClear).toBeGreaterThan(8.0);
    expect(cookout.capabilities.radarByFront.automatons.crowdClear).toBeLessThan(3.5);

    const base = createStarterPresets()[0];
    const smokeRes = analyzeLoadout({ ...base, throwableId: 'g-3-smoke' });
    expect(smokeRes.combatBreakdown.some((b) => b.key === 'dead_throwable')).toBe(false);
    expect(smokeRes.combatBreakdown.some((b) => b.key === 'meme_strat')).toBe(false);
  });

  it('penalizes 牢九门 primary (-22) harder than 牢九门 stratagem (-14) and downweights 牢九门 in tactical randomizer', () => {
    const base = createStarterPresets()[0];
    const sluggerRes = analyzeLoadout({ ...base, primaryId: 'sg-8s-slugger' });
    const laserSentryRes = analyzeLoadout({
      ...base,
      stratagemIds: ['a-las-98-laser-sentry', base.stratagemIds[1], base.stratagemIds[2], base.stratagemIds[3]],
    });
    const deadPrimaryDelta = sluggerRes.combatBreakdown.find((b) => b.key === 'dead_primary')?.delta ?? 0;
    const memeStratDelta = laserSentryRes.combatBreakdown.find((b) => b.key === 'meme_strat')?.delta ?? 0;
    expect(deadPrimaryDelta).toBe(-22);
    expect(memeStratDelta).toBe(-14);
    expect(Math.abs(deadPrimaryDelta)).toBeGreaterThan(Math.abs(memeStratDelta));

    const profile = createAllUnlockedProfile();
    let prisonHits = 0;
    for (let i = 0; i < 60; i++) {
      const rolled = randomizeLoadout(base, new Set(), profile, true, 'tactical');
      if (rolled.primaryId === 'sg-8s-slugger' || rolled.primaryId === 'las-16-sickle') prisonHits++;
    }
    expect(prisonHits).toBeLessThan(5);
  });

  it('rewards DBS-2 Double Freedom when paired with chaff cover + reload armor, and exposes chaff bottleneck when unpaired', () => {
    const base = createStarterPresets()[0];
    const paired: Loadout = {
      ...base,
      front: 'terminids',
      primaryId: 'dbs-2-double-freedom',
      secondaryId: 'p-19-redeemer',
      armorId: 'sr-24-street-scout',
      stratagemIds: [
        'las-99-quasar-cannon',
        'ax-las-5-rover',
        'eagle-500kg-bomb',
        'a-g-16-gatling-sentry',
      ],
    };
    const unpaired: Loadout = {
      ...base,
      front: 'terminids',
      primaryId: 'dbs-2-double-freedom',
      secondaryId: 'gp-31-grenade-pistol',
      throwableId: 'g-123-thermite',
      stratagemIds: [
        'gr-8-recoilless-rifle',
        'orbital-precision-strike',
        'orbital-railcannon-strike',
        'eat-17-expendable-anti-tank',
      ],
    };
    const pairedRes = analyzeLoadout(paired);
    const unpairedRes = analyzeLoadout(unpaired);
    expect(pairedRes.synergies).toContain('reload_speed_synergy');
    expect(pairedRes.radar!.crowdClear).toBeGreaterThanOrEqual(7.5);
    expect(pairedRes.combatBreakdown.some((b) => b.key === 'weak_primary')).toBe(false);
    expect(['shen', 'hang']).toContain(pairedRes.tier);

    expect(unpairedRes.crowdSplit!.chaffClear).toBeLessThan(5.0);
    expect(unpairedRes.combatBreakdown.some((b) => b.key === 'unpaired_specialist_primary')).toBe(true);
    expect(pairedRes.combatScore!).toBeGreaterThan(unpairedRes.combatScore! + 15);
  });

  it('reflects laser 0.01s burn on Bugs, WASP Illuminate advantage, shield defense/control separation, and double-smoke shen cap', () => {
    const scythe = weaponById.get('las-5-scythe')!;
    const dagger = weaponById.get('las-7-dagger')!;
    const laserCannon = stratagemById.get('las-98-laser-cannon')!;
    expect(scythe.capabilities.radarByFront.terminids.crowdClear).toBeGreaterThan(scythe.capabilities.radarByFront.automatons.crowdClear + 2.0);
    expect(dagger.capabilities.radarByFront.terminids.crowdClear).toBeGreaterThan(dagger.capabilities.radarByFront.automatons.crowdClear + 2.0);
    expect(laserCannon.capabilities.radarByFront.terminids.crowdClear).toBeGreaterThan(laserCannon.capabilities.radarByFront.automatons.crowdClear + 1.5);

    const wasp = stratagemById.get('sta-x3-wasp-launcher')!;
    expect(wasp.capabilities.radarByFront.illuminate.crowdClear).toBeGreaterThan(wasp.capabilities.radarByFront.automatons.crowdClear + 2.5);

    const shield = stratagemById.get('sh-32-shield-generator-pack')!;
    expect(shield.capabilities.radarByFront.automatons.selfDefense).toBeGreaterThanOrEqual(8.5);
    expect(shield.capabilities.radarByFront.automatons.control).toBeLessThanOrEqual(1.5);

    const deEsc = stratagemById.get('gl-52-de-escalator')!;
    const blitzer = weaponById.get('arc-12-blitzer')!;
    expect(deEsc.capabilities.radarByFront.terminids.selfDefense).toBeGreaterThanOrEqual(4.8);
    expect(blitzer.capabilities.crowdSplitByFront.terminids.mediumKill).toBeLessThanOrEqual(4.5);

    const illumPreset = createStarterPresets()[2];
    expect(['shen', 'hang']).toContain(analyzeLoadout(illumPreset).tier);

    const botBase = createStarterPresets()[1];
    const doubleSmoke = analyzeLoadout({
      ...botBase,
      primaryId: 'plas-101-purifier',
      secondaryId: 'p-113-verdict',
      throwableId: 'g-3-smoke',
      stratagemIds: ['gr-8-recoilless-rifle', 'eagle-500kg-bomb', 'eagle-smoke-strike', 'a-mls-4x-rocket-sentry'],
    });
    expect(doubleSmoke.tier).toBe('hang');
  });

  it('applies calibrated chaos ratings and continuous linear penalties above 30', () => {
    expect(stratagemById.get('ax-arc-3-k-9')!.capabilities.chaos).toBe(10);
    expect(stratagemById.get('arc-3-arc-thrower')!.capabilities.chaos).toBeGreaterThanOrEqual(7);
    expect(weaponById.get('arc-12-blitzer')!.capabilities.chaos).toBeGreaterThanOrEqual(7);
    expect(weaponById.get('g-31-arc')!.capabilities.chaos).toBeGreaterThanOrEqual(7);
    expect(stratagemById.get('b-100-portable-hellbomb')!.capabilities.chaos).toBe(6);
    expect(stratagemById.get('rl-77-airburst-rocket-launcher')!.capabilities.chaos).toBe(9.2);
    expect(stratagemById.get('a-g-16-gatling-sentry')!.capabilities.chaos).toBe(7);
    expect(stratagemById.get('a-mg-43-machine-gun-sentry')!.capabilities.chaos).toBe(5);
    expect(stratagemById.get('ax-ar-23-guard-dog')!.capabilities.chaos).toBe(5);
    expect(stratagemById.get('orbital-380mm-he-barrage')!.capabilities.chaos).toBe(7);
    expect(stratagemById.get('eagle-cluster-bomb')!.capabilities.chaos).toBe(5);
    expect(stratagemById.get('orbital-120mm-he-barrage')!.capabilities.chaos).toBe(3.2);
    expect(stratagemById.get('md-8-gas-mines')!.capabilities.chaos).toBe(2.6);

    expect(weaponById.get('ted-63-dynamite')!.capabilities.chaos).toBeGreaterThan(
      weaponById.get('g-60-anti-tank-seeker')!.capabilities.chaos
    );
    expect(weaponById.get('g-60-anti-tank-seeker')!.capabilities.chaos).toBeGreaterThan(
      weaponById.get('gp-20-ultimatum')!.capabilities.chaos
    );
    expect(weaponById.get('r-36-eruptor')!.capabilities.chaos).toBe(1.5);
    expect(weaponById.get('g-6-frag')!.capabilities.chaos).toBe(1.5);

    const base = createStarterPresets()[1];
    const safeRes = analyzeLoadout({
      ...base,
      stratagemIds: ['eagle-airstrike', 'orbital-laser', 'gr-8-recoilless-rifle', 'a-mls-4x-rocket-sentry'],
    });
    expect(safeRes.chaosScore).toBeLessThanOrEqual(30);
    expect(safeRes.combatBreakdown.some((b) => b.key === 'chaos_penalty')).toBe(false);
    expect(safeRes.toxicityBreakdown.some((b) => b.key === 'chaos_tox')).toBe(false);

    const midChaosRes = analyzeLoadout({
      ...base,
      stratagemIds: ['orbital-380mm-he-barrage', 'eagle-cluster-bomb', 'gr-8-recoilless-rifle', 'b-1-supply-pack'],
    });
    const highChaosRes = analyzeLoadout({
      ...base,
      stratagemIds: ['orbital-380mm-he-barrage', 'eagle-cluster-bomb', 'ax-arc-3-k-9', 'a-g-16-gatling-sentry'],
    });
    const midPen = midChaosRes.combatBreakdown.find((b) => b.key === 'chaos_penalty')?.delta ?? 0;
    const highPen = highChaosRes.combatBreakdown.find((b) => b.key === 'chaos_penalty')?.delta ?? 0;
    expect(midPen).toBeLessThan(0);
    expect(highPen).toBeLessThan(midPen);
    expect(highPen).toBeGreaterThanOrEqual(-20);
  });

  it('recognizes support-weapon peel (Evictor+Ultimatum+G-60+Stalwart), exempts Bots from close selfDefense, applies conditional control, and fixes Bolt Pistol demo', () => {
    const bugStalwart: Loadout = {
      id: 'evictor-ult-g60-stalwart',
      name: 'Evictor Stalwart',
      front: 'terminids',
      tags: [],
      primaryId: 'gl-15-evictor',
      secondaryId: 'gp-20-ultimatum',
      throwableId: 'g-60-anti-tank-seeker',
      armorId: 'b-01-tactical',
      stratagemIds: ['m-105-stalwart', 'eagle-500kg-bomb', 'orbital-napalm-barrage', 'b-1-supply-pack'],
      boosterId: 'hellpod-space-optimization',
      createdAt: 1,
      updatedAt: 1,
    };
    const bugRes = analyzeLoadout(bugStalwart);
    expect(bugRes.radar!.selfDefense).toBeGreaterThanOrEqual(7.0);
    expect(['shen', 'hang']).toContain(bugRes.tier);

    const botLowSd: Loadout = {
      id: 'bot-low-sd',
      name: 'Bot Long Range',
      front: 'automatons',
      tags: [],
      primaryId: 'r-36-eruptor',
      secondaryId: 'gp-20-ultimatum',
      throwableId: 'g-123-thermite',
      armorId: 'fs-34-exterminator',
      stratagemIds: ['gr-8-recoilless-rifle', 'eagle-500kg-bomb', 'a-mls-4x-rocket-sentry', 'orbital-laser'],
      boosterId: 'vitality-enhancement',
      createdAt: 1,
      updatedAt: 1,
    };
    const botRes = analyzeLoadout(botLowSd);
    expect(botRes.combatBreakdown.some((b) => b.key === 'surv_ceiling')).toBe(false);
    expect(botRes.combatBreakdown.some((b) => b.key === 'low_control_minor')).toBe(false);
    expect(['shen', 'hang']).toContain(botRes.tier);

    const bugControl = analyzeLoadout({
      ...createStarterPresets()[0],
      primaryId: 'sg-451-cookout',
      throwableId: 'g-4-gas',
    });
    expect(bugControl.combatBreakdown.some((b) => b.key === 'control_bonus')).toBe(true);

    const incompleteNoAt = analyzeLoadout({
      ...bugStalwart,
      stratagemIds: ['m-105-stalwart', 'orbital-gas-strike', 'b-1-supply-pack', 'a-mg-43-machine-gun-sentry'],
      secondaryId: 'p-19-redeemer',
      throwableId: 'g-4-gas',
    });
    expect(incompleteNoAt.combatBreakdown.some((b) => b.key === 'control_bonus')).toBe(false);
    expect(incompleteNoAt.combatBreakdown.some((b) => b.key === 'low_control_minor')).toBe(false);

    const boltPistol = weaponById.get('p-40-k-bolt-pistol')!;
    expect(boltPistol.traitIds).toContain('explosive');
    expect(boltPistol.capabilities.elements).toContain('explosive');
    expect(boltPistol.capabilities.maxDemolition).toBe(20);
    expect(boltPistol.capabilities.hasExplosive20Demo).toBe(false);
    const boltOnlyBug = analyzeLoadout({
      id: 'bolt-only-bug',
      name: 'Bolt Only',
      front: 'terminids',
      tags: [],
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-40-k-bolt-pistol',
      throwableId: 'g-23-stun',
      armorId: 'b-01-tactical',
      stratagemIds: ['rs-422-railgun', 'a-g-16-gatling-sentry', 'b-1-supply-pack', 'm-105-stalwart'],
      boosterId: null,
      createdAt: 1,
      updatedAt: 1,
    });
    expect(boltOnlyBug.demolitionReport.hasBugHoleClosing).toBe(false);
    expect(boltOnlyBug.warnings).toContain('no_demolition');
  });

  it('live-patches weapon/stratagem ratings via applyLiveRatingOverrides and restores cleanly', () => {
    const snapshot = JSON.parse(JSON.stringify(getCurrentRatingOverrides()));
    const prevLibCrowd = weaponById.get('ar-23-liberator')!.capabilities.radarByFront.terminids.crowdClear;
    try {
      const next = JSON.parse(JSON.stringify(snapshot));
      next.weapons['ar-23-liberator'] = {
        ...(next.weapons['ar-23-liberator'] ?? {}),
        terminids: {
          ...(next.weapons['ar-23-liberator']?.terminids ?? {}),
          crowdClear: 9.7,
        },
      };
      applyLiveRatingOverrides(next);
      expect(weaponById.get('ar-23-liberator')!.capabilities.radarByFront.terminids.crowdClear).toBe(9.7);
    } finally {
      applyLiveRatingOverrides(snapshot);
      expect(weaponById.get('ar-23-liberator')!.capabilities.radarByFront.terminids.crowdClear).toBe(prevLibCrowd);
    }
  });

  it('evaluates all 3-front subfactions and Terminid modifiers accurately', () => {
    const bugBase = createStarterPresets()[0];

    // 1. Predator: ballistic stagger/DPS + gas rewarded; Blitzer without ballistic peel warned
    const predGood = analyzeLoadout({
      ...bugBase,
      subfaction: 'predator_strain',
      primaryId: 'sg-451-cookout',
      throwableId: 'g-4-gas',
    });
    expect(predGood.combatBreakdown.some((b) => b.key === 'sf_predator_ballistic')).toBe(true);
    expect(predGood.combatBreakdown.some((b) => b.key === 'sf_predator_gas')).toBe(true);
    const predRisk = analyzeLoadout({
      ...bugBase,
      subfaction: 'predator_strain',
      primaryId: 'arc-12-blitzer',
      secondaryId: 'gp-31-grenade-pistol',
    });
    expect(predRisk.combatBreakdown.some((b) => b.key === 'sf_predator_risky_primary')).toBe(true);

    // 2. Spore Burst: light AT warned vs RR + Lumberer + Scythe rewarded
    const sporeLight = analyzeLoadout({
      ...bugBase,
      subfaction: 'spore_burst',
      primaryId: 'ar-23-liberator',
      stratagemIds: ['eat-17-expendable-anti-tank', 'b-1-supply-pack', 'a-g-16-gatling-sentry', 'eagle-cluster-bomb'],
    });
    expect(sporeLight.combatBreakdown.some((b) => b.key === 'sf_spore_no_heavy_at')).toBe(true);
    const sporeBest = analyzeLoadout({
      ...bugBase,
      subfaction: 'spore_burst',
      primaryId: 'las-5-scythe',
      stratagemIds: ['gr-8-recoilless-rifle', 'exo-51-lumberer-exosuit', 'eagle-500kg-bomb', 'a-mg-43-machine-gun-sentry'],
    });
    expect(sporeBest.combatBreakdown.some((b) => b.key === 'sf_spore_lumberer')).toBe(true);
    expect(sporeBest.combatBreakdown.some((b) => b.key === 'sf_spore_fire')).toBe(true);

    // 3. Rupture: slot 1-3 explosive/plasma required (grenades do not count)
    const rupNoExp = analyzeLoadout({
      ...bugBase,
      subfaction: 'rupture_strain',
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-19-redeemer',
      throwableId: 'g-12-high-explosive',
      stratagemIds: ['m-105-stalwart', 'las-98-laser-cannon', 'eagle-500kg-bomb', 'b-1-supply-pack'],
    });
    expect(rupNoExp.combatBreakdown.some((b) => b.key === 'sf_rupture_no_exp')).toBe(true);
    const rupCrossbow = analyzeLoadout({
      ...bugBase,
      subfaction: 'rupture_strain',
      primaryId: 'cb-9-exploding-crossbow',
    });
    expect(rupCrossbow.combatBreakdown.some((b) => b.key === 'sf_rupture_exp')).toBe(true);

    // 4. Caustic: AP2 ballistic primary without anti-Spewer warned; exosuit not penalized
    const causTrap = analyzeLoadout({
      ...bugBase,
      subfaction: 'caustic_strain',
      primaryId: 'ar-23-liberator',
      secondaryId: 'p-2-peacemaker',
      stratagemIds: ['exo-49-emancipator-exosuit', 'm-105-stalwart', 'eagle-500kg-bomb', 'b-1-supply-pack'],
    });
    expect(causTrap.combatBreakdown.some((b) => b.key === 'sf_caustic_ap2_trap')).toBe(true);

    // 5. Dragonroach + Hive Lord (zero penalty!) + Hive World
    const dragonGood = analyzeLoadout({
      ...bugBase,
      modifiers: ['dragonroach'],
      stratagemIds: ['orbital-railcannon-strike', 'gr-8-recoilless-rifle', 'eagle-500kg-bomb', 'a-mg-43-machine-gun-sentry'],
    });
    expect(dragonGood.combatBreakdown.some((b) => b.key === 'mod_dragon_t1')).toBe(true);
    expect(dragonGood.combatBreakdown.some((b) => b.key === 'off_front_strat')).toBe(false);

    const hiveLordPlain = analyzeLoadout({ ...bugBase, modifiers: ['hive_lord'] });
    expect(hiveLordPlain.combatBreakdown.every((b) => !b.key.startsWith('mod_hivelord') || b.delta > 0)).toBe(true);
    expect(hiveLordPlain.contextWarnings).toHaveLength(0);

    const hiveWorldBad = analyzeLoadout({
      ...bugBase,
      modifiers: ['hive_world'],
      stratagemIds: ['eagle-500kg-bomb', 'orbital-napalm-barrage', 'eat-17-expendable-anti-tank', 'a-g-16-gatling-sentry'],
    });
    expect(hiveWorldBad.combatBreakdown.some((b) => b.key === 'mod_hiveworld_callin')).toBe(true);

    // 6. Automatons: Jet Brigade, Incineration Corps, Cyborg Legion
    const botBase = createStarterPresets()[1];
    const jetGl = analyzeLoadout({
      ...botBase,
      subfaction: 'jet_brigade',
      stratagemIds: ['gl-21-grenade-launcher', 'eagle-airstrike', 'gr-8-recoilless-rifle', 'a-mls-4x-rocket-sentry'],
    });
    expect(jetGl.combatBreakdown.some((b) => b.key === 'sf_jet_exp_at')).toBe(true);

    const cyborgSentry = analyzeLoadout({ ...botBase, subfaction: 'cyborg_legion' });
    expect(cyborgSentry.combatBreakdown.some((b) => b.key === 'sf_cyborg_sentry')).toBe(true);
    const cyborgFlameSentry = analyzeLoadout({
      ...botBase,
      subfaction: 'cyborg_legion',
      stratagemIds: ['eagle-strafing-run', 'orbital-railcannon-strike', 'gr-8-recoilless-rifle', 'a-flam-40-flame-sentry'],
    });
    expect(cyborgFlameSentry.combatBreakdown.some((b) => b.key === 'sf_cyborg_sentry')).toBe(false);
    expect(cyborgFlameSentry.combatBreakdown.some((b) => b.key === 'sf_cyborg_vox')).toBe(true);

    // 7. Illuminate: Appropriators, Mindless Masses, Vote Snatchers
    const illumBase = createStarterPresets()[2];
    const appropExp = analyzeLoadout({ ...illumBase, subfaction: 'appropriators' });
    expect(appropExp.synergies).not.toContain('illuminate_explosive_adv');
    expect(appropExp.combatBreakdown.some((b) => b.key === 'sf_approp_exp_weak')).toBe(true);

    const mindlessHorde = analyzeLoadout({
      ...illumBase,
      subfaction: 'mindless_masses',
      stratagemIds: ['gl-52-de-escalator', 'b-1-supply-pack', 'orbital-gas-strike', 'a-g-16-gatling-sentry'],
    });
    expect(mindlessHorde.combatBreakdown.some((b) => b.key === 'sf_mindless_horde')).toBe(true);
    expect(mindlessHorde.warnings).not.toContain('no_anti_tank');

    const voteBad = analyzeLoadout({
      ...illumBase,
      subfaction: 'vote_snatchers',
      primaryId: 'ar-32-pacifier',
      throwableId: 'g-23-stun',
      stratagemIds: ['m-105-stalwart', 'orbital-ems-strike', 'a-mls-4x-rocket-sentry', 'b-1-supply-pack'],
    });
    expect(voteBad.combatBreakdown.some((b) => b.key === 'sf_vote_stun_weak')).toBe(true);
    expect(voteBad.combatBreakdown.some((b) => b.key === 'sf_vote_sentry')).toBe(true);
    expect(voteBad.combatBreakdown.some((b) => b.key === 'sf_vote_no_crusher')).toBe(true);
  });
});
