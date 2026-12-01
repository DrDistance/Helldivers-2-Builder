import {
  armorById,
  boosterById,
  getItemName,
  passiveById,
  stratagemById,
  weaponById,
  type CombatFront,
  type CrowdClearSplit,
  type RadarAxisKey,
  type RadarScores,
} from '../data/catalog';
import type { FrontTag, Loadout, MissionModifierId, SubfactionId } from '../types/loadout';
import { getDefaultAnalyzerConfig, type AnalyzerConfig } from './storage';
import {
  evaluateSubfactionContext,
  getSubfactionProfile,
  normalizeModifiers,
  normalizeSubfaction,
  type ContextNotice,
} from './subfactions';

export function isCombatFront(front: FrontTag): front is CombatFront {
  return front === 'terminids' || front === 'automatons' || front === 'illuminate';
}

export type WarningCode =
  | 'duplicate_stratagem'
  | 'multiple_exosuits'
  | 'backpack_conflict'
  | 'multiple_support_weapons'
  | 'shield_no_one_handed'
  | 'weak_primary'
  | 'weak_stratagem'
  | 'no_anti_tank'
  | 'no_demolition'
  | 'low_crowd_clear'
  | 'high_chaos_tk'
  | 'incomplete';

export type SynergyCode =
  | 'fire_resistant'
  | 'arc_resistant'
  | 'gas_resistant'
  | 'grenade_kit'
  | 'melee_physique'
  | 'fortified_explosive'
  | 'shield_one_handed'
  | 'fire_double_edge'
  | 'supply_pack_sustain'
  | 'jammer_bypass'
  | 'illuminate_explosive_adv'
  | 'reload_speed_synergy';

export type LoadoutTier = 'shen' | 'hang' | 'zhong' | 'yong' | 'lao' | 'luan';

export const CHAOS_PENALTY_START = 30;

export const SMOKE_IDS = new Set([
  'g-3-smoke',
  'g-89-smokescreen',
  'eagle-smoke-strike',
  'orbital-smoke-strike',
]);

export const PRISON_WEAPON_IDS = new Set([
  'sg-8s-slugger',
  'g-7-pineapple',
  'g-109-urchin',
  'las-16-sickle',
  'plas-39-accelerator-rifle',
  'ar-23c-liberator-concussive',
  'r-2124-constitution',
  'p-35-re-educator',
  'p-2-peacemaker',
  'k-2-throwing-knife',
  'cqc-2-saber',
  'cqc-42-machete',
  'cqc-5-combat-hatchet',
  'cqc-73-entrenchment-tool',
  'cqc-19-stun-lance',
  'cqc-30-stun-baton',
]);

export const PRISON_STRATAGEM_IDS = new Set([
  'a-las-98-laser-sentry',
  'md-6-anti-personnel-minefield',
  'sh-51-directional-shield',
  'tx-41-sterilizer',
  'cqc-1-one-true-flag',
  'cqc-9-defoliation-tool',
  'eagle-fly-by',
  'orbital-confetti',
]);

export interface ScoreBreakdownItem {
  key: string;
  labelZh: string;
  labelEn: string;
  delta: number;
}

export interface DemolitionReport {
  hasBugHoleClosing: boolean;
  hasAp5Outpost: boolean;
  hasIlluminateExplosiveAdv: boolean;
  hasHeavySideObjDemo: boolean;
  hasJammerBypass: boolean;
  maxDemolition: number;
  maxAp5ExplosiveDamage: number;
  frontSatisfied: boolean;
}

export interface LoadoutAnalysis {
  frontSelected: CombatFront | null;
  subfaction: SubfactionId;
  modifiers: MissionModifierId[];
  contextWarnings: ContextNotice[];
  contextSynergies: ContextNotice[];
  capabilities: {
    hasAntiTank: boolean;
    hasHeavyPen: boolean;
    hasDemolition: boolean;
    hasCrowdControl: boolean;
    elements: string[];
  };
  warnings: WarningCode[];
  synergies: SynergyCode[];
  toxicityScore: number;
  chaosScore: number;
  combatScore: number | null;
  tier: LoadoutTier | null;
  combatTier: Exclude<LoadoutTier, 'luan'> | null;
  radar: RadarScores | null;
  crowdSplit: CrowdClearSplit | null;
  referenceRadar: RadarScores | null;
  demolitionReport: DemolitionReport;
  combatBreakdown: ScoreBreakdownItem[];
  toxicityBreakdown: ScoreBreakdownItem[];
  chaosBreakdown: ScoreBreakdownItem[];
}

export const FRONT_REFERENCE_RADAR: Record<FrontTag, RadarScores> = {
  any: {
    crowdClear: 6.8,
    antiTank: 7.0,
    demolition: 6.8,
    control: 4.5,
    sustain: 6.5,
    selfDefense: 5.5,
  },
  terminids: {
    crowdClear: 7.8,
    antiTank: 7.0,
    demolition: 7.2,
    control: 5.5,
    sustain: 6.8,
    selfDefense: 6.5,
  },
  automatons: {
    crowdClear: 6.4,
    antiTank: 8.0,
    demolition: 7.2,
    control: 3.0,
    sustain: 6.4,
    selfDefense: 3.0,
  },
  illuminate: {
    crowdClear: 7.8,
    antiTank: 5.8,
    demolition: 6.8,
    control: 4.5,
    sustain: 6.8,
    selfDefense: 6.2,
  },
};

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

function round1(val: number): number {
  return Math.round(clamp(val, 0, 10) * 10) / 10;
}

export function getItemDisplayTier(radar: RadarScores, chaos: number): LoadoutTier {
  if (chaos >= 7.0) return 'luan';
  const vals = Object.values(radar);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const primaryPeak = Math.max(
    radar.crowdClear,
    radar.antiTank,
    radar.demolition,
    radar.control,
    radar.sustain >= 9.0 ? radar.sustain : 0,
    radar.selfDefense >= 8.5 ? radar.selfDefense : 0
  );
  const score = primaryPeak * 0.72 + avg * 0.28;
  if (score >= 8.0) return 'shen';
  if (score >= 6.6) return 'hang';
  if (score >= 5.2) return 'zhong';
  if (score >= 3.6) return 'yong';
  return 'lao';
}

const SELF_BURN_IDS = new Set([
  'flam-66-torcher',
  'p-72-crisper',
  'flam-40-flamethrower',
  'b-flam-80-cremator',
  'las-17-double-edge-sickle',
  'ax-flam-75-hot-dog',
  'g-8-immolation',
  'smg-flam-34-stoker',
]);

const SELF_GAS_IDS = new Set(['tx-41-sterilizer', 'ax-tx-13-dog-breath']);

const SELF_ARC_IDS = new Set([
  'arc-3-arc-thrower',
  'ax-arc-3-k-9',
  'a-arc-3-tesla-tower',
  'gl-52-de-escalator',
  'g-31-arc',
]);

const GUARD_DOG_IDS = new Set([
  'ax-ar-23-guard-dog',
  'ax-las-5-rover',
  'ax-flam-75-hot-dog',
  'ax-arc-3-k-9',
]);

const DEDICATED_AT_EXTRA_IDS = new Set([
  'e-at-12-anti-tank-emplacement',
  'td-220-bastion-mk-xvi',
]);

function aggregateWeighted(values: number[], weights: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => b - a);
  let sum = 0;
  for (let i = 0; i < sorted.length && i < weights.length; i++) {
    sum += sorted[i] * weights[i];
  }
  return sum;
}

function weightedPowerMean(
  pairs: Array<[number, number]>,
  p: number,
  floor: number
): number {
  let wSum = 0;
  let acc = 0;
  for (const [val, w] of pairs) {
    wSum += w;
    acc += w * Math.pow(Math.max(floor, val), p);
  }
  return Math.pow(acc / wSum, 1 / p);
}

export function analyzeLoadout(
  loadout: Loadout,
  config: AnalyzerConfig = getDefaultAnalyzerConfig()
): LoadoutAnalysis {
  const primary = loadout.primaryId ? weaponById.get(loadout.primaryId) : undefined;
  const secondary = loadout.secondaryId ? weaponById.get(loadout.secondaryId) : undefined;
  const throwable = loadout.throwableId ? weaponById.get(loadout.throwableId) : undefined;
  const armor = loadout.armorId ? armorById.get(loadout.armorId) : undefined;
  const passive = armor?.passiveId ? passiveById.get(armor.passiveId) : undefined;
  const booster = loadout.boosterId ? boosterById.get(loadout.boosterId) : undefined;

  const strats = loadout.stratagemIds
    .map((id) => (id ? stratagemById.get(id) : undefined))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const weapons = [primary, secondary, throwable].filter(
    (w): w is NonNullable<typeof w> => Boolean(w)
  );
  const allItemIds = new Set([...weapons.map((w) => w.id), ...strats.map((s) => s.id)]);

  // Elements
  const elementSet = new Set<string>();
  for (const w of weapons) {
    for (const el of w.capabilities.elements) elementSet.add(el);
  }
  for (const s of strats) {
    for (const el of s.capabilities.elements) elementSet.add(el);
  }

  // Demolition mechanics (Wiki-accurate per front)
  const allCaps = [...weapons.map((w) => w.capabilities), ...strats.map((s) => s.capabilities)];
  const hasBugHoleClosing = allCaps.some(
    (c) => c.hasExplosive20Demo || c.maxDemolition >= 40
  );
  const hasAp5Outpost = allCaps.some((c) => c.hasAp5Direct);
  const hasIlluminateExplosiveAdv = allCaps.some((c) => c.ap5ExplosiveDamage >= 500);
  const hasHeavySideObjDemo = allCaps.some((c) => c.maxDemolition >= 50);
  const hasJammerBypass = allCaps.some((c) => c.bypassesJammer);
  const maxDemolition = allCaps.reduce((m, c) => Math.max(m, c.maxDemolition), 0);
  const maxAp5ExplosiveDamage = allCaps.reduce((m, c) => Math.max(m, c.ap5ExplosiveDamage), 0);

  const front = loadout.front || 'any';
  const evalFront: CombatFront = isCombatFront(front) ? front : 'terminids';
  const frontSelected: CombatFront | null = isCombatFront(front) ? front : null;
  const activeSubfaction = normalizeSubfaction(front, loadout.subfaction);
  const activeModifiers = normalizeModifiers(front, loadout.modifiers);
  const sfProfile = getSubfactionProfile(evalFront, activeSubfaction, activeModifiers);
  const frontSatisfied =
    front === 'automatons' || front === 'illuminate'
      ? hasBugHoleClosing || hasAp5Outpost
      : hasBugHoleClosing;

  const demolitionReport: DemolitionReport = {
    hasBugHoleClosing,
    hasAp5Outpost,
    hasIlluminateExplosiveAdv,
    hasHeavySideObjDemo,
    hasJammerBypass,
    maxDemolition,
    maxAp5ExplosiveDamage,
    frontSatisfied,
  };

  // Slot conflicts
  const stratIds = loadout.stratagemIds.filter((id): id is string => Boolean(id));
  const hasDuplicateStratagem = new Set(stratIds).size < stratIds.length;
  const exosuitCount = strats.filter((s) => s.capabilities.isExosuit).length;
  const backpackCount = strats.filter((s) => s.capabilities.usesBackpack).length;
  const nonExpSupportCount = strats.filter(
    (s) => s.kind === 'support_weapon' && !s.traitIds.includes('expendable')
  ).length;
  const hasShield = strats.some(
    (s) => s.id === 'sh-20-ballistic-shield-backpack' || s.id === 'sh-51-directional-shield'
  );
  const hasOneHandedWeapon = weapons.some((w) => w.traitIds.includes('one-handed'));

  // Stratagem conflict factors (only 2nd+ backpack or 2nd+ permanent support weapon)
  const stratFactors: number[] = [];
  let seenBackpack = false;
  let seenNonExpSupport = false;
  for (const s of strats) {
    let factor = 1.0;
    if (s.capabilities.usesBackpack) {
      if (seenBackpack) factor *= 0.30;
      seenBackpack = true;
    }
    if (s.kind === 'support_weapon' && !s.traitIds.includes('expendable')) {
      if (seenNonExpSupport) factor *= 0.30;
      seenNonExpSupport = true;
    }
    stratFactors.push(factor);
  }

  // 1. Crowd Clear: complementary Chaff Clear + Medium Kill aggregation
  const computeSubCrowd = (pick: (s: CrowdClearSplit) => number): number => {
    const chassisVals: number[] = [];
    if (primary) chassisVals.push(pick(primary.capabilities.crowdSplitByFront[evalFront]));
    if (secondary) chassisVals.push(pick(secondary.capabilities.crowdSplitByFront[evalFront]) * 0.85);
    strats.forEach((s, idx) => {
      const isPermSupport = s.kind === 'support_weapon' && !s.traitIds.includes('expendable');
      if (isPermSupport || GUARD_DOG_IDS.has(s.id)) {
        chassisVals.push(pick(s.capabilities.crowdSplitByFront[evalFront]) * stratFactors[idx]);
      }
    });
    chassisVals.sort((a, b) => b - a);
    const chassis = clamp((chassisVals[0] ?? 0) + (chassisVals[1] ?? 0) * 0.14, 0, 10);

    const allVals = [
      ...weapons.map((w) => pick(w.capabilities.crowdSplitByFront[evalFront])),
      ...strats.map((s, idx) => pick(s.capabilities.crowdSplitByFront[evalFront]) * stratFactors[idx]),
    ];
    const depth = aggregateWeighted(allVals, [0.56, 0.30, 0.14]);
    return Math.min(depth, chassis + 2.4) * 0.48 + chassis * 0.52;
  };

  const chaffScore = computeSubCrowd((s) => s.chaffClear);
  const mediumScore = computeSubCrowd((s) => s.mediumKill);
  const crowdSplit: CrowdClearSplit = {
    chaffClear: round1(chaffScore),
    mediumKill: round1(mediumScore),
  };
  const crowdClearScore = round1(
    weightedPowerMean(
      sfProfile.chaffMediumSplit
        ? [
            [chaffScore, sfProfile.chaffMediumSplit[0]],
            [mediumScore, sfProfile.chaffMediumSplit[1]],
          ]
        : evalFront === 'automatons'
          ? [
              [chaffScore, 0.30],
              [mediumScore, 0.70],
            ]
          : [
              [chaffScore, 0.54],
              [mediumScore, 0.46],
            ],
      -1.5,
      0.5
    )
  );

  // 2. Anti-Tank: dedicated AT backbone vs cooldown/backup redundancy
  const allAT = [
    ...weapons.map((w) => w.capabilities.radarByFront[evalFront].antiTank),
    ...strats.map((s, idx) => s.capabilities.radarByFront[evalFront].antiTank * stratFactors[idx]),
  ];
  const maxItemAT = Math.max(0, ...allAT);
  const hasDedicatedAT = strats.some((s, idx) => {
    const at = s.capabilities.radarByFront[evalFront].antiTank * stratFactors[idx];
    const isATPlatform = s.kind === 'support_weapon' || DEDICATED_AT_EXTRA_IDS.has(s.id);
    return isATPlatform && at >= (evalFront === 'illuminate' ? 6.8 : 7.2);
  });
  const antiTankScore = round1(
    aggregateWeighted(allAT, hasDedicatedAT ? [0.66, 0.24, 0.10] : [0.48, 0.34, 0.18])
  );

  // 3. Demolition: depth + front rules
  const allDM = [
    ...weapons.map((w) => w.capabilities.radarByFront[evalFront].demolition),
    ...strats.map((s, idx) => s.capabilities.radarByFront[evalFront].demolition * stratFactors[idx]),
  ];
  let demolitionScore = round1(aggregateWeighted(allDM, [0.58, 0.28, 0.14]));
  if ((front === 'terminids' || front === 'any') && !hasBugHoleClosing) {
    demolitionScore = Math.min(demolitionScore, 2.2);
  } else if ((front === 'automatons' || front === 'illuminate') && !frontSatisfied) {
    demolitionScore = Math.min(demolitionScore, 2.2);
  }
  if (front === 'illuminate' && hasIlluminateExplosiveAdv && !sfProfile.suppressIlluminateExplosiveAdv) {
    demolitionScore = round1(demolitionScore + 0.8);
  }
  if (hasHeavySideObjDemo) {
    demolitionScore = round1(demolitionScore + 0.5);
  }
  if (front === 'automatons' && hasJammerBypass) {
    demolitionScore = round1(demolitionScore + 0.8);
  }

  // 4. Control & Survival
  const pid = passive?.id || '';
  const bid = booster?.id || '';
  const allCtrl = [
    ...weapons.map((w) => w.capabilities.radarByFront[evalFront].control),
    ...strats.map((s, idx) => s.capabilities.radarByFront[evalFront].control * stratFactors[idx]),
  ];
  let controlBonus = 0;
  if (armor) {
    controlBonus += clamp((armor.armorRating - 100) / 50, -0.5, 1.0);
  }
  if (pid === 'democracy-protects' || pid === 'extra-padding' || pid === 'fortified') {
    controlBonus += 0.8;
  }
  if (bid === 'vitality-enhancement') controlBonus += 0.7;
  const controlScore = round1(aggregateWeighted(allCtrl, [0.55, 0.30, 0.15]) + controlBonus);

  // 5. Bottleneck Sustain
  const primarySustain = primary?.capabilities.radarByFront[evalFront].sustain ?? 2.5;
  const supportStrat = strats.find((s) => s.kind === 'support_weapon');
  const avgStratSustain =
    strats.length > 0
      ? strats.reduce((sum, s) => sum + s.capabilities.radarByFront[evalFront].sustain, 0) / strats.length
      : 3.0;
  const workhorseStratSustain = supportStrat
    ? supportStrat.capabilities.radarByFront[evalFront].sustain
    : avgStratSustain;

  let sustainScore =
    primarySustain * 0.44 + workhorseStratSustain * 0.34 + avgStratSustain * 0.22;

  const hasSupplyPack = strats.some((s) => s.id === 'b-1-supply-pack');
  if (hasSupplyPack) sustainScore += 2.3;
  if (strats.some((s) => s.id === 'm-103-supply-frv')) sustainScore += 1.0;
  if (pid === 'siege-ready') sustainScore += 1.2;
  if (pid === 'med-kit' || pid === 'engineering-kit') sustainScore += 0.6;
  if (pid === 'peak-physique') sustainScore += 0.4;
  if (bid === 'hellpod-space-optimization') sustainScore += 1.0;
  if (bid === 'experimental-infusion') sustainScore += 0.5;

  if (
    primarySustain < 4.5 &&
    !hasSupplyPack &&
    pid !== 'siege-ready' &&
    bid !== 'hellpod-space-optimization'
  ) {
    sustainScore -= (4.5 - primarySustain) * 0.65;
  }
  const lowSusStrats = strats.filter(
    (s) => s.capabilities.radarByFront[evalFront].sustain <= 4.0
  ).length;
  if (lowSusStrats >= 2) sustainScore -= (lowSusStrats - 1) * 0.75;
  if (backpackCount > 1 || nonExpSupportCount > 1) sustainScore -= 0.7;

  const hasReloadSynergy = Boolean(
    primary &&
      (pid === 'siege-ready' || pid === 'reinforced-epaulettes') &&
      (primary.traitIds.includes('rounds-reload') ||
        ['dbs-2-double-freedom', 'r-36-eruptor', 'cb-9-exploding-crossbow', 'jar-5-dominator'].includes(
          primary.id
        ))
  );
  if (hasReloadSynergy) {
    sustainScore += 0.8;
  }

  // 6. Bottleneck Self-Defense (close-range peel, armor/pack/secondary safety, self-blast & stationary exposure)
  const SELF_BLAST_PRIMARY_IDS = new Set([
    'r-36-eruptor',
    'cb-9-exploding-crossbow',
    'plas-101-purifier',
    'plas-1-scorcher',
    'gl-15-evictor',
  ]);
  const DEFENSIVE_PACK_IDS = new Set([
    'sh-32-shield-generator-pack',
    'sh-20-ballistic-shield-backpack',
    'ax-las-5-rover',
    'ax-ar-23-guard-dog',
    'ax-tx-13-dog-breath',
    'ax-arc-3-k-9',
    'ax-flam-75-hot-dog',
    'lift-850-jump-pack',
    'lift-860-hover-pack',
    'lift-182-warp-pack',
  ]);

  const primarySd = primary ? primary.capabilities.radarByFront[evalFront].selfDefense : 2.0;
  const secondarySd = secondary ? secondary.capabilities.radarByFront[evalFront].selfDefense : 1.0;
  const throwableSd = throwable ? throwable.capabilities.radarByFront[evalFront].selfDefense : 1.0;

  const supportPeels = strats
    .map((s, idx) =>
      s.kind === 'support_weapon' && !s.traitIds.includes('expendable')
        ? s.capabilities.radarByFront[evalFront].selfDefense * stratFactors[idx]
        : 0
    )
    .filter((v) => v > 0);
  const bestSupportPeel = supportPeels.length > 0 ? Math.max(...supportPeels) : 0;

  const packPeels = strats
    .map((s, idx) =>
      DEFENSIVE_PACK_IDS.has(s.id)
        ? s.capabilities.radarByFront[evalFront].selfDefense * 0.92 * stratFactors[idx]
        : 0
    )
    .filter((v) => v > 0);

  const peelCandidates = [primarySd, secondarySd * 0.95, ...supportPeels, ...packPeels].sort(
    (a, b) => b - a
  );
  const bestPeel = peelCandidates[0] ?? 2.0;
  const secondPeel = peelCandidates[1] ?? 0;

  let selfDefenseScore = bestPeel;
  if (secondPeel >= 5.0) {
    selfDefenseScore += (secondPeel - 4.5) * 0.28;
  }
  if (throwableSd >= 5.0) {
    selfDefenseScore += (throwableSd - 4.5) * 0.18;
  }

  let armorPackBonus = 0;
  if (armor) {
    if (armor.weight === 'light') armorPackBonus += 0.45;
    else if (armor.weight === 'heavy') armorPackBonus -= 0.35;
  }
  const hasDefensivePack = strats.some((s) => DEFENSIVE_PACK_IDS.has(s.id));
  if (hasDefensivePack) armorPackBonus += 0.6;
  if (bid === 'experimental-infusion') armorPackBonus += 0.5;
  if (bid === 'stamina-enhancement') armorPackBonus += 0.35;
  if (bid === 'muscle-enhancement') armorPackBonus += 0.25;
  if (pid === 'democracy-protects' || pid === 'fortified' || pid === 'med-kit') {
    armorPackBonus += 0.35;
  }
  selfDefenseScore += clamp(armorPackBonus, -0.8, 2.0);

  const hasExternalPeel = secondarySd >= 4.5 || hasDefensivePack || bestSupportPeel >= 5.0;
  if (primary && SELF_BLAST_PRIMARY_IDS.has(primary.id) && !hasExternalPeel) {
    selfDefenseScore -= 1.1;
  }
  const stationaryCount =
    strats.filter((s) => s.traitIds.includes('stationary-reload')).length +
    strats.filter((s) => s.capabilities.isExosuit || s.kind === 'emplacement').length;
  if (stationaryCount > 0 && !hasDefensivePack) {
    selfDefenseScore -= Math.min(1.5, stationaryCount * 0.55);
  }
  if (hasReloadSynergy) {
    selfDefenseScore += 0.6;
  }

  const radar: RadarScores = {
    crowdClear: crowdClearScore,
    antiTank: antiTankScore,
    demolition: demolitionScore,
    control: controlScore,
    sustain: round1(sustainScore),
    selfDefense: round1(selfDefenseScore),
  };

  const sfResult = evaluateSubfactionContext({
    evalFront,
    subfaction: activeSubfaction,
    modifiers: activeModifiers,
    primary,
    secondary,
    throwable,
    strats,
    allItemIds,
    radar,
  });

  if (sfResult.antiTankDelta !== 0) {
    radar.antiTank = round1(radar.antiTank + sfResult.antiTankDelta);
  }

  const atFloor = sfProfile.hasAntiTankFloor;
  const effectiveMaxAT = maxItemAT + Math.max(0, sfResult.antiTankDelta);
  const hasAntiTank =
    atFloor !== undefined
      ? radar.antiTank >= atFloor
      : evalFront === 'illuminate'
        ? radar.antiTank >= 4.8 && effectiveMaxAT >= 5.5
        : radar.antiTank >= 5.0 && effectiveMaxAT >= 6.0;
  const hasHeavyPen =
    hasAntiTank ||
    weapons.some((w) => w.capabilities.heavyPen) ||
    strats.some((s) => s.capabilities.heavyPen);
  const hasDemolition = frontSatisfied;
  const hasCrowdControl = radar.crowdClear >= 5.8 || radar.control >= 6.2;

  // Synergies
  const synergies: SynergyCode[] = [];
  if ((pid === 'inflammable' || pid === 'acclimated') && elementSet.has('fire')) {
    synergies.push('fire_resistant');
  }
  if ((pid === 'electrical-conduit' || pid === 'acclimated') && elementSet.has('arc')) {
    synergies.push('arc_resistant');
  }
  if ((pid === 'advanced-filtration' || pid === 'acclimated') && elementSet.has('gas')) {
    synergies.push('gas_resistant');
  }
  if (pid === 'engineering-kit' && throwable) {
    synergies.push('grenade_kit');
  }
  if (
    pid === 'peak-physique' &&
    weapons.some((w) => w.traitIds.includes('melee') || w.subcategory === 'melee')
  ) {
    synergies.push('melee_physique');
  }
  if (pid === 'fortified' && elementSet.has('explosive')) {
    synergies.push('fortified_explosive');
  }
  if (hasShield && hasOneHandedWeapon) {
    synergies.push('shield_one_handed');
  }
  if (
    primary?.id === 'las-17-double-edge-sickle' &&
    (pid === 'inflammable' || pid === 'acclimated')
  ) {
    synergies.push('fire_double_edge');
  }
  if (
    hasSupplyPack &&
    (primary?.id === 'r-36-eruptor' ||
      primary?.id === 'plas-1-scorcher' ||
      primary?.id === 'sg-225ie-breaker-incendiary' ||
      secondary?.id === 'gp-20-ultimatum' ||
      strats.some((s) => s.kind === 'support_weapon' && !s.capabilities.usesBackpack))
  ) {
    synergies.push('supply_pack_sustain');
  }
  if (hasJammerBypass) {
    synergies.push('jammer_bypass');
  }
  if (front === 'illuminate' && hasIlluminateExplosiveAdv && !sfProfile.suppressIlluminateExplosiveAdv) {
    synergies.push('illuminate_explosive_adv');
  }
  if (hasReloadSynergy) {
    synergies.push('reload_speed_synergy');
  }

  // Separate Chaos Score (0-100)
  const chaosBreakdown: ScoreBreakdownItem[] = [];
  let chaosRaw = 0;

  for (const w of weapons) {
    if (w.capabilities.chaos >= 2.2) {
      const pts = Math.round(w.capabilities.chaos * 2.6);
      chaosRaw += pts;
      chaosBreakdown.push({
        key: `chaos_${w.id}`,
        labelZh: `${getItemName('weapons', w, 'zh')} 友伤/自伤风险`,
        labelEn: `${w.name} self/FF risk`,
        delta: pts,
      });
    }
  }
  for (const s of strats) {
    if (s.capabilities.chaos >= 2.2) {
      const pts = Math.round(s.capabilities.chaos * 3.0);
      chaosRaw += pts;
      chaosBreakdown.push({
        key: `chaos_${s.id}`,
        labelZh: `${getItemName('stratagems', s, 'zh')} 混乱/友伤`,
        labelEn: `${s.name} chaos/TK`,
        delta: pts,
      });
    }
  }
  if (pid === 'integrated-explosives') {
    chaosRaw += 18;
    chaosBreakdown.push({
      key: 'chaos_integrated_explosives',
      labelZh: '阵亡自爆护甲 (Integrated Explosives)',
      labelEn: 'Integrated Explosives armor',
      delta: 18,
    });
  }
  if (bid === 'firebomb-hellpods') {
    chaosRaw += 22;
    chaosBreakdown.push({
      key: 'chaos_firebomb_hellpods',
      labelZh: '燃烧弹空投舱 (全队落地着火)',
      labelEn: 'Firebomb Hellpods',
      delta: 22,
    });
  } else if (bid === 'stun-pods') {
    chaosRaw += 10;
    chaosBreakdown.push({
      key: 'chaos_stun_pods',
      labelZh: '眩晕空投舱',
      labelEn: 'Stun Pods',
      delta: 10,
    });
  } else if (bid === 'dead-sprint') {
    chaosRaw += 8;
    chaosBreakdown.push({
      key: 'chaos_dead_sprint',
      labelZh: '死亡冲刺 (全队扣血)',
      labelEn: 'Dead Sprint',
      delta: 8,
    });
  }

  // Resistance armor reduces self-damage only, NOT teammate TK chaos
  const hasResistMitigation =
    synergies.includes('fire_resistant') ||
    synergies.includes('arc_resistant') ||
    synergies.includes('gas_resistant');
  if (hasResistMitigation && chaosRaw > 0) {
    const mit = -Math.min(8, Math.round(chaosRaw * 0.15));
    chaosRaw += mit;
    chaosBreakdown.push({
      key: 'chaos_resist_self',
      labelZh: '抗性护甲减免自伤 (不影响队友误伤)',
      labelEn: 'Resist armor reduces self-damage only',
      delta: mit,
    });
  }

  const chaosScore = clamp(Math.round(chaosRaw), 0, 100);

  // Core-slot weak-gear evaluation
  const prRadar = primary?.capabilities.radarByFront[evalFront];
  const prSplit = primary?.capabilities.crowdSplitByFront[evalFront];
  const primaryPower =
    prRadar && prSplit
      ? Math.max(
          prRadar.crowdClear,
          prSplit.mediumKill * 0.92,
          prRadar.antiTank,
          prRadar.demolition
        ) *
          0.62 +
        ((prRadar.crowdClear + prRadar.control + prRadar.sustain + prRadar.selfDefense) / 4) * 0.38
      : 0;
  const hasDeadPrimary = Boolean(
    primary && (PRISON_WEAPON_IDS.has(primary.id) || primaryPower < 3.2)
  );
  const hasWeakPrimary = Boolean(primary && primaryPower < 5.2);

  let weakStratCount = 0;
  let memeStratCount = 0;
  let offFrontStratCount = 0;
  let nonLethalStratCount = 0;
  for (const s of strats) {
    const r = s.capabilities.radarByFront[evalFront];
    const isSmoke = SMOKE_IDS.has(s.id);
    const dims = [
      r.crowdClear,
      r.antiTank,
      r.demolition,
      r.control,
      r.sustain * 0.85,
      r.selfDefense * 0.85,
    ].sort((a, b) => b - a);
    const stratEff = dims[0] * 0.65 + dims[1] * 0.35;
    if (PRISON_STRATAGEM_IDS.has(s.id) || (!isSmoke && dims[0] <= 2.8)) {
      memeStratCount++;
    } else if (
      s.kind === 'support_weapon' &&
      Math.max(r.crowdClear, r.antiTank, r.demolition) <= 5.5
    ) {
      weakStratCount++;
    } else if (!isSmoke && stratEff < 4.8 && !sfProfile.exemptOffFrontStratIds?.has(s.id)) {
      offFrontStratCount++;
    }
    if (r.crowdClear < 3.5 && r.antiTank < 3.5 && r.demolition < 3.5) {
      nonLethalStratCount++;
    }
  }
  const hasWeakStratagem =
    memeStratCount > 0 || weakStratCount > 0 || offFrontStratCount > 0;

  // Warnings
  const warnings: WarningCode[] = [];
  if (hasDuplicateStratagem) warnings.push('duplicate_stratagem');
  if (exosuitCount > 1) warnings.push('multiple_exosuits');
  if (backpackCount > 1) warnings.push('backpack_conflict');
  if (nonExpSupportCount > 1) warnings.push('multiple_support_weapons');
  if (hasShield && !hasOneHandedWeapon) warnings.push('shield_no_one_handed');
  if (hasWeakPrimary) warnings.push('weak_primary');
  if (hasWeakStratagem) warnings.push('weak_stratagem');
  if (!hasAntiTank) warnings.push('no_anti_tank');
  if (!hasDemolition) warnings.push('no_demolition');
  if (radar.crowdClear < 5.0) warnings.push('low_crowd_clear');
  if (chaosScore >= config.chaosStampThreshold) warnings.push('high_chaos_tk');
  if (!primary || !secondary || !throwable || !armor || strats.length < 4) {
    warnings.push('incomplete');
  }

  // Transparent Toxicity Score (0-100)
  const toxicityBreakdown: ScoreBreakdownItem[] = [];
  let toxicityRaw = 0;
  const addTox = (key: string, labelZh: string, labelEn: string, delta: number) => {
    if (delta === 0) return;
    toxicityRaw += delta;
    toxicityBreakdown.push({ key, labelZh, labelEn, delta });
  };

  if (!hasAntiTank) {
    const atPenalty =
      front === 'illuminate' && hasHeavyPen
        ? Math.round(config.weightNoAntiTank * 0.55)
        : config.weightNoAntiTank;
    addTox('no_at', '缺少反重甲手段', 'Missing Anti-Tank', atPenalty);
  }
  if (!hasDemolition) {
    addTox(
      'no_demo',
      front === 'terminids' || front === 'any'
        ? '缺少虫巢拆迁手段 (需20拆爆炸或40拆)'
        : '缺少哨站拆迁手段',
      'Missing front-valid demolition',
      config.weightNoDemolition
    );
  }
  if (radar.crowdClear < 5.0) {
    addTox('low_cc', '对群清杂能力不足', 'Low crowd-clear capability', config.weightLowCrowdClear);
  }
  if (hasWeakPrimary && primary) {
    const wpPen = Math.round((5.0 - primaryPower) * 8 + 6);
    addTox('weak_primary', '主武器实战强度偏弱', 'Weak primary weapon', wpPen);
  }
  if (memeStratCount > 0) {
    addTox(
      'meme_strat',
      `整活/无效战备 (${memeStratCount} 个)`,
      `Meme/low-impact stratagem (${memeStratCount})`,
      memeStratCount * 16
    );
  }
  if (weakStratCount > 0) {
    addTox('weak_support', '支援武器输出/功能偏弱', 'Weak support weapon', weakStratCount * 10);
  }
  if (offFrontStratCount > 0) {
    addTox(
      'off_front_strat',
      `战线适配度偏低战备 (${offFrontStratCount} 个)`,
      `Off-front stratagem (${offFrontStratCount})`,
      offFrontStratCount * 7
    );
  }
  if (nonLethalStratCount >= 3) {
    addTox(
      'non_lethal_stack',
      '战备槽过多非杀伤功能件',
      'Too many non-lethal utility stratagems',
      (nonLethalStratCount - 2) * 10
    );
  }

  if (backpackCount > 1) {
    addTox('backpack_conflict', '双背包槽位冲突', 'Backpack slot conflict', config.weightSlotConflict);
  }
  if (nonExpSupportCount > 1) {
    addTox(
      'support_conflict',
      '多把常驻支援武器冲突',
      'Multiple permanent support weapons',
      Math.round(config.weightSlotConflict * 0.75)
    );
  }
  if (exosuitCount > 1) {
    addTox(
      'exosuit_conflict',
      '多台机甲冲突 (无法同时携带)',
      'Multiple exosuits conflict',
      config.weightSlotConflict
    );
  }
  if (hasDuplicateStratagem) {
    addTox('dup_strat', '重复战略配备', 'Duplicate stratagem', config.weightSlotConflict);
  }
  if (hasShield && !hasOneHandedWeapon) {
    addTox('shield_no_1h', '持盾但无单手武器', 'Shield without one-handed weapon', 8);
  }

  const hasSelfBurnRisk = [...allItemIds].some((id) => SELF_BURN_IDS.has(id));
  const hasSelfArcRisk = [...allItemIds].some((id) => SELF_ARC_IDS.has(id));
  const hasSelfGasRisk = [...allItemIds].some((id) => SELF_GAS_IDS.has(id));

  if (hasSelfBurnRisk && pid !== 'inflammable' && pid !== 'acclimated') {
    addTox('risk_fire', '无防火甲自燃风险', 'Unmitigated fire self-risk', config.weightElementRisk);
  }
  if (hasSelfArcRisk && pid !== 'electrical-conduit' && pid !== 'acclimated') {
    addTox(
      'risk_arc',
      '无防电甲电弧风险',
      'Unmitigated arc risk',
      Math.round(config.weightElementRisk * 0.8)
    );
  }
  if (hasSelfGasRisk && pid !== 'advanced-filtration' && pid !== 'acclimated') {
    addTox(
      'risk_gas',
      '无防毒甲瓦斯风险',
      'Unmitigated gas risk',
      Math.round(config.weightElementRisk * 0.8)
    );
  }

  if (chaosScore > CHAOS_PENALTY_START && config.weightChaosIntoToxicity > 0) {
    const chaosTox = Math.round(
      (chaosScore - CHAOS_PENALTY_START) * config.weightChaosIntoToxicity
    );
    addTox('chaos_tox', '高混乱度折算', 'Chaos/TK factor', chaosTox);
  }

  if (synergies.length > 0) {
    const synBonus = -Math.min(16, synergies.length * 5);
    addTox('synergy_bonus', `联动加成 (${synergies.length} 项)`, `Synergy bonus (${synergies.length})`, synBonus);
  }

  const toxicityScore = clamp(Math.round(toxicityRaw), 0, 100);

  // Weakest-Link Combat Score (0-100) & 5-Tier Stamp (神 / 夯 / 庸 / 牢 / 乱)
  const coreWeights: Array<[number, number]> = sfProfile.coreWeights
    ? [
        [radar.crowdClear, sfProfile.coreWeights[0]],
        [radar.antiTank, sfProfile.coreWeights[1]],
        [radar.demolition, sfProfile.coreWeights[2]],
      ]
    : evalFront === 'automatons'
      ? [
          [radar.crowdClear, 0.30],
          [radar.antiTank, 0.44],
          [radar.demolition, 0.26],
        ]
      : evalFront === 'illuminate'
        ? [
            [radar.crowdClear, 0.44],
            [radar.antiTank, 0.28],
            [radar.demolition, 0.28],
          ]
        : [
            [radar.crowdClear, 0.40],
            [radar.antiTank, 0.34],
            [radar.demolition, 0.26],
          ];

  const tacWeights: Array<[number, number]> = sfProfile.tacWeights
    ? [
        [radar.sustain, sfProfile.tacWeights[0]],
        [radar.selfDefense, sfProfile.tacWeights[1]],
      ]
    : evalFront === 'automatons'
      ? [
          [radar.sustain, 0.90],
          [radar.selfDefense, 0.10],
        ]
      : evalFront === 'illuminate'
        ? [
            [radar.sustain, 0.52],
            [radar.selfDefense, 0.48],
          ]
        : [
            [radar.sustain, 0.50],
            [radar.selfDefense, 0.50],
          ];

  const corePower = weightedPowerMean(coreWeights, -1.5, 0.5);
  const tacPower = weightedPowerMean(tacWeights, -1.0, 0.8);

  const combatBreakdown: ScoreBreakdownItem[] = [];
  let combatRaw = 0;
  const addCombat = (key: string, labelZh: string, labelEn: string, delta: number) => {
    if (delta === 0) return;
    combatRaw += delta;
    combatBreakdown.push({ key, labelZh, labelEn, delta });
  };

  const baseScore = Math.round((corePower * 0.72 + tacPower * 0.28 - 0.8) * 11.8);
  addCombat('base_power', '基础短板战力 (核心/韧性)', 'Base weakest-link power', baseScore);

  const coreAxes: Array<{ key: RadarAxisKey; zh: string; en: string; val: number }> = [
    { key: 'crowdClear', zh: '清杂', en: 'Crowd Clear', val: radar.crowdClear },
    {
      key: 'antiTank',
      zh: '反重甲',
      en: 'Anti-Tank',
      val: atFloor !== undefined ? clamp(radar.antiTank + 2.8, 0, 10) : radar.antiTank,
    },
    { key: 'demolition', zh: '拆迁', en: 'Demolition', val: radar.demolition },
  ];
  coreAxes.sort((a, b) => a.val - b.val);
  const minCoreAxis = coreAxes[0];
  const coreMin = minCoreAxis.val;
  const enforceSdSurv =
    sfProfile.selfDefenseGates?.enforceSurvCeiling ?? evalFront !== 'automatons';
  const tacMin = enforceSdSurv ? Math.min(radar.sustain, radar.selfDefense) : radar.sustain;
  const survMin = tacMin;

  if (coreMin < 7.0) {
    const drag = -Math.round(Math.min(34, Math.pow(7.0 - coreMin, 1.25) * 5.4));
    addCombat(
      'core_drag',
      `核心短板拖累 (${minCoreAxis.zh} ${coreMin})`,
      `Core bottleneck (${minCoreAxis.en} ${coreMin})`,
      drag
    );
  }
  if (tacMin < 5.0) {
    const tDrag = -Math.round(Math.min(18, (5.0 - tacMin) * 4.0));
    addCombat(
      'tac_drag',
      evalFront === 'automatons' ? '续航短板' : '防身/续航短板',
      evalFront === 'automatons' ? 'Sustain bottleneck' : 'Tactical defense/sustain bottleneck',
      tDrag
    );
  }

  let hasDeadSecondary = false;
  if (secondary) {
    const sr = secondary.capabilities.radarByFront[evalFront];
    const secPeak = Math.max(sr.crowdClear, sr.antiTank, sr.demolition, sr.selfDefense, sr.control);
    if (secondary.id === 'p-11-stim-pistol') {
      addCombat('non_combat_secondary', '非战斗辅助副武器', 'Non-combat utility secondary', -8);
    } else if (!SMOKE_IDS.has(secondary.id) && (PRISON_WEAPON_IDS.has(secondary.id) || secPeak < 2.2)) {
      hasDeadSecondary = true;
      addCombat('dead_secondary', '副武器槽位废品', 'Ineffective secondary slot', -14);
    }
  }

  let hasDeadThrowable = false;
  if (throwable) {
    const tr = throwable.capabilities.radarByFront[evalFront];
    const thrPeak = Math.max(tr.crowdClear, tr.antiTank, tr.demolition, tr.selfDefense, tr.control);
    if (!SMOKE_IDS.has(throwable.id) && (PRISON_WEAPON_IDS.has(throwable.id) || thrPeak < 2.2)) {
      hasDeadThrowable = true;
      addCombat('dead_throwable', '投掷物槽位废品', 'Ineffective throwable slot', -12);
    }
  }

  if (!hasAntiTank) addCombat('no_at', '缺少有效反重甲', 'No Anti-Tank', -14);
  if (!hasDemolition) addCombat('no_demo', '缺少战线拆迁', 'No Demolition', -14);
  if (radar.crowdClear < 5.2) addCombat('low_cc', '对群清杂不足', 'Low Crowd Clear', -11);

  if (hasDeadPrimary) {
    addCombat('dead_primary', '主武器坐牢/废品占位', 'Prison/dead primary slot', -22);
  } else if (primary && primaryPower < 5.2) {
    addCombat(
      'weak_primary',
      '主武器强度不足',
      'Weak primary weapon',
      -Math.round((5.2 - primaryPower) * 5.5)
    );
  }
  if (primary && prSplit && prSplit.mediumKill >= 7.5 && prSplit.chaffClear < 4.5) {
    const otherChaffVals = [
      secondary ? secondary.capabilities.crowdSplitByFront[evalFront].chaffClear : 0,
      throwable ? throwable.capabilities.crowdSplitByFront[evalFront].chaffClear : 0,
      ...strats.map((s, idx) => s.capabilities.crowdSplitByFront[evalFront].chaffClear * stratFactors[idx]),
    ];
    const otherChaffMax = Math.max(0, ...otherChaffVals);
    if (otherChaffMax < 6.0) {
      addCombat(
        'unpaired_specialist_primary',
        '特化主手缺清轻杂搭档',
        'Specialist primary lacks chaff partner',
        -6
      );
    }
  }
  if (memeStratCount > 0) {
    addCombat('meme_strat', `废品/牢九门战备 (${memeStratCount} 个)`, `Dead-slot stratagem (${memeStratCount})`, -memeStratCount * 14);
  }
  if (weakStratCount > 0) {
    addCombat('weak_support', '支援武器偏弱', 'Weak support weapon', -weakStratCount * 11);
  }
  if (offFrontStratCount > 0) {
    addCombat('off_front_strat', `战线不适配战备 (${offFrontStratCount} 个)`, `Off-front stratagem (${offFrontStratCount})`, -offFrontStratCount * 9);
  }
  if (nonLethalStratCount >= 3) {
    addCombat(
      'non_lethal_stack',
      '过多非杀伤功能战备',
      'Too many non-lethal stratagems',
      -(nonLethalStratCount - 2) * 9
    );
  }
  if (backpackCount > 1) addCombat('backpack_conflict', '双背包冲突', 'Backpack conflict', -14);
  if (nonExpSupportCount > 1) addCombat('support_conflict', '多把常驻支援武器冲突', 'Support weapon conflict', -10);
  if (exosuitCount > 1) addCombat('exosuit_conflict', '多台机甲冲突', 'Multiple exosuits', -16);
  if (hasDuplicateStratagem) addCombat('dup_strat', '重复战略配备', 'Duplicate stratagem', -16);
  if (hasShield && !hasOneHandedWeapon) addCombat('shield_no_1h', '持盾无单手武器', 'Shield without 1H weapon', -8);

  const isIncomplete = warnings.includes('incomplete');
  if (isIncomplete) addCombat('incomplete', '槽位未填满', 'Incomplete loadout', -20);
  if (synergies.length > 0) {
    addCombat('synergy_bonus', `联动加成 (${synergies.length} 项)`, `Synergy bonus (${synergies.length})`, Math.min(6, synergies.length * 2));
  }

  const otherWellRounded =
    hasAntiTank &&
    hasDemolition &&
    coreMin >= 6.5 &&
    radar.sustain >= 5.2 &&
    (!enforceSdSurv || radar.selfDefense >= 4.8);
  if (otherWellRounded) {
    if (radar.control >= 5.5) {
      const maxCtrlBonus =
        sfProfile.controlScale?.maxBonus ??
        (evalFront === 'terminids' ? 5 : evalFront === 'illuminate' ? 3 : 2);
      const ctrlBonus = Math.round(clamp((radar.control - 5.5) / 3.0, 0, 1) * maxCtrlBonus);
      if (ctrlBonus > 0) {
        addCombat(
          'control_bonus',
          '控场锦上添花加成',
          'Control bonus on well-rounded kit',
          ctrlBonus
        );
      }
    } else if (radar.control < 2.5) {
      const maxCtrlPen =
        sfProfile.controlScale?.maxPenalty ??
        (evalFront === 'terminids' ? 3 : evalFront === 'illuminate' ? 2 : 0);
      const ctrlPen = -Math.round(clamp((2.5 - radar.control) / 2.5, 0, 1) * maxCtrlPen);
      if (ctrlPen < 0) {
        addCombat(
          'low_control_minor',
          '控场偏弱小幅扣分',
          'Minor low-control penalty',
          ctrlPen
        );
      }
    }
  }

  for (const adj of sfResult.combatAdjustments) {
    addCombat(adj.key, adj.labelZh, adj.labelEn, adj.delta);
  }

  // Liebig's Law bottleneck ceiling when a core axis or survivability is severely lacking
  if (coreMin < 6.4) {
    const ceiling = Math.round(38 + coreMin * 4.8);
    if (combatRaw > ceiling) {
      const capDelta = Math.round(ceiling - combatRaw);
      addCombat(
        'bottleneck_cap',
        `木桶短板上限 (${minCoreAxis.zh} ${coreMin})`,
        `Bottleneck cap (${minCoreAxis.en} ${coreMin})`,
        capDelta
      );
      combatRaw = ceiling;
    }
  }
  if (survMin < 4.8) {
    const survCeiling = Math.round(34 + survMin * 6.5);
    if (combatRaw > survCeiling) {
      addCombat(
        'surv_ceiling',
        '防身/续航上限压制',
        'Survivability score ceiling',
        Math.round(survCeiling - combatRaw)
      );
      combatRaw = survCeiling;
    }
  }
  if (memeStratCount > 0) {
    const memeCeiling = Math.max(32, 74 - memeStratCount * 12);
    if (combatRaw > memeCeiling) {
      addCombat(
        'meme_ceiling',
        '废品战备上限压制',
        'Dead-slot stratagem ceiling',
        Math.round(memeCeiling - combatRaw)
      );
      combatRaw = memeCeiling;
    }
  }

  if (chaosScore > CHAOS_PENALTY_START) {
    const chaosPen = -Math.round(Math.min(20, (chaosScore - CHAOS_PENALTY_START) * 0.3));
    addCombat(
      'chaos_penalty',
      `高混乱/友伤扣分 (混乱度 ${chaosScore})`,
      `High chaos/TK penalty (chaos ${chaosScore})`,
      chaosPen
    );
  }

  const combatScore = clamp(Math.round(combatRaw), 0, 100);

  const hasHardSlotConflict =
    backpackCount > 1 || exosuitCount > 1 || hasDuplicateStratagem;

  const atShenGate = sfProfile.antiTankGates?.shen ?? (evalFront === 'illuminate' ? 7.0 : 7.8);
  const atHangGate = sfProfile.antiTankGates?.hang ?? (evalFront === 'illuminate' ? 6.0 : 6.8);
  const atZhongGate = sfProfile.antiTankGates?.zhong ?? (evalFront === 'illuminate' ? 5.2 : 5.8);
  const sdShenGate = sfProfile.selfDefenseGates?.shen ?? (evalFront === 'automatons' ? 0 : 5.5);
  const sdHangGate = sfProfile.selfDefenseGates?.hang ?? (evalFront === 'automatons' ? 0 : 4.5);
  const sdZhongGate = sfProfile.selfDefenseGates?.zhong ?? (evalFront === 'automatons' ? 0 : 3.5);
  const nonLethalSlotCount =
    nonLethalStratCount + (throwable && SMOKE_IDS.has(throwable.id) ? 1 : 0);

  let combatTier: Exclude<LoadoutTier, 'luan'> = 'lao';
  if (!hasAntiTank && !hasDemolition) {
    combatTier = 'lao';
  } else if (
    combatScore >= 85 &&
    toxicityScore <= 18 &&
    hasAntiTank &&
    hasDemolition &&
    !hasHardSlotConflict &&
    nonExpSupportCount <= 1 &&
    nonLethalSlotCount <= 1 &&
    !hasDeadPrimary &&
    !hasWeakPrimary &&
    !hasDeadSecondary &&
    !hasDeadThrowable &&
    !hasWeakStratagem &&
    !isIncomplete &&
    radar.crowdClear >= 7.6 &&
    radar.antiTank >= atShenGate &&
    radar.demolition >= 7.4 &&
    radar.selfDefense >= sdShenGate &&
    radar.sustain >= 6.2
  ) {
    combatTier = 'shen';
  } else if (
    combatScore >= 72 &&
    toxicityScore < 32 &&
    hasAntiTank &&
    hasDemolition &&
    !hasHardSlotConflict &&
    nonExpSupportCount <= 1 &&
    !isIncomplete &&
    !hasDeadPrimary &&
    !hasWeakPrimary &&
    !hasDeadSecondary &&
    !hasDeadThrowable &&
    memeStratCount === 0 &&
    offFrontStratCount === 0 &&
    radar.crowdClear >= 6.6 &&
    radar.antiTank >= atHangGate &&
    radar.demolition >= 6.2 &&
    radar.selfDefense >= sdHangGate &&
    radar.sustain >= 5.0
  ) {
    combatTier = 'hang';
  } else if (
    combatScore >= 58 &&
    toxicityScore < 46 &&
    hasAntiTank &&
    hasDemolition &&
    !hasHardSlotConflict &&
    !isIncomplete &&
    !hasDeadPrimary &&
    memeStratCount === 0 &&
    radar.crowdClear >= 5.5 &&
    radar.antiTank >= atZhongGate &&
    radar.demolition >= 5.2 &&
    radar.selfDefense >= sdZhongGate &&
    radar.sustain >= 4.2
  ) {
    combatTier = 'zhong';
  } else if (
    combatScore >= 42 &&
    toxicityScore < 62 &&
    (hasAntiTank || hasDemolition) &&
    !isIncomplete
  ) {
    combatTier = 'yong';
  }

  const tier: LoadoutTier | null =
    chaosScore >= config.chaosStampThreshold
      ? 'luan'
      : frontSelected
        ? combatTier
        : null;

  return {
    frontSelected,
    subfaction: activeSubfaction,
    modifiers: activeModifiers,
    contextWarnings: sfResult.contextWarnings,
    contextSynergies: sfResult.contextSynergies,
    capabilities: {
      hasAntiTank,
      hasHeavyPen,
      hasDemolition,
      hasCrowdControl,
      elements: Array.from(elementSet),
    },
    warnings,
    synergies,
    toxicityScore,
    chaosScore,
    combatScore: frontSelected ? combatScore : null,
    tier,
    combatTier: frontSelected ? combatTier : null,
    radar: frontSelected ? radar : null,
    crowdSplit: frontSelected ? crowdSplit : null,
    referenceRadar: frontSelected
      ? { ...FRONT_REFERENCE_RADAR[frontSelected], ...(sfProfile.referenceRadarPatch ?? {}) }
      : null,
    demolitionReport,
    combatBreakdown: frontSelected ? combatBreakdown : [],
    toxicityBreakdown,
    chaosBreakdown,
  };
}
