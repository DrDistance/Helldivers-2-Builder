import {
  armorById,
  boosterById,
  passiveById,
  stratagemById,
  weaponById,
  type RadarAxisKey,
  type RadarScores,
} from '../data/catalog';
import type { FrontTag, Loadout } from '../types/loadout';
import { getDefaultAnalyzerConfig, type AnalyzerConfig } from './storage';

export type WarningCode =
  | 'duplicate_stratagem'
  | 'multiple_exosuits'
  | 'backpack_conflict'
  | 'multiple_support_weapons'
  | 'shield_no_one_handed'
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
  | 'illuminate_explosive_adv';

export type LoadoutTier = 'shen' | 'hang' | 'yong' | 'lao' | 'luan';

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
  combatScore: number;
  tier: LoadoutTier;
  combatTier: Exclude<LoadoutTier, 'luan'>;
  radar: RadarScores;
  referenceRadar: RadarScores;
  demolitionReport: DemolitionReport;
  toxicityBreakdown: ScoreBreakdownItem[];
  chaosBreakdown: ScoreBreakdownItem[];
}

export const FRONT_REFERENCE_RADAR: Record<FrontTag, RadarScores> = {
  any: {
    crowdClear: 6.8,
    antiTank: 7.0,
    demolition: 6.8,
    control: 5.5,
    sustain: 6.5,
    mobility: 6.5,
  },
  terminids: {
    crowdClear: 7.8,
    antiTank: 7.0,
    demolition: 7.2,
    control: 6.0,
    sustain: 6.8,
    mobility: 7.2,
  },
  automatons: {
    crowdClear: 5.8,
    antiTank: 8.0,
    demolition: 7.2,
    control: 6.5,
    sustain: 6.2,
    mobility: 6.0,
  },
  illuminate: {
    crowdClear: 7.8,
    antiTank: 5.8,
    demolition: 6.8,
    control: 6.5,
    sustain: 6.8,
    mobility: 7.0,
  },
};

const RADAR_AXES: RadarAxisKey[] = [
  'crowdClear',
  'antiTank',
  'demolition',
  'control',
  'sustain',
  'mobility',
];

function clamp(val: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, val));
}

function round1(val: number): number {
  return Math.round(clamp(val, 0, 10) * 10) / 10;
}

function aggregateAxis(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => b - a);
  const weights = [0.72, 0.24, 0.12, 0.06, 0.03];
  let sum = 0;
  for (let i = 0; i < sorted.length && i < weights.length; i++) {
    sum += sorted[i] * weights[i];
  }
  return round1(sum);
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
  const supportWeaponCount = strats.filter((s) => s.kind === 'support_weapon').length;
  const hasShield = strats.some(
    (s) => s.id === 'sh-20-ballistic-shield-backpack' || s.id === 'sh-51-directional-shield'
  );
  const hasOneHandedWeapon = weapons.some((w) => w.traitIds.includes('one-handed'));

  // Aggregate 6D Radar (discount conflicting 2nd+ backpacks/support weapons)
  const axisBuckets: Record<RadarAxisKey, number[]> = {
    crowdClear: [],
    antiTank: [],
    demolition: [],
    control: [],
    sustain: [],
    mobility: [],
  };

  for (const w of weapons) {
    for (const ax of RADAR_AXES) {
      axisBuckets[ax].push(w.capabilities.radar[ax]);
    }
  }

  let seenBackpack = false;
  let seenSupport = false;
  for (const s of strats) {
    let factor = 1.0;
    if (s.capabilities.usesBackpack) {
      if (seenBackpack) factor *= 0.35;
      seenBackpack = true;
    }
    if (s.kind === 'support_weapon') {
      if (seenSupport) factor *= 0.35;
      seenSupport = true;
    }
    for (const ax of RADAR_AXES) {
      axisBuckets[ax].push(s.capabilities.radar[ax] * factor);
    }
  }

  const radar: RadarScores = {
    crowdClear: aggregateAxis(axisBuckets.crowdClear),
    antiTank: aggregateAxis(axisBuckets.antiTank),
    demolition: aggregateAxis(axisBuckets.demolition),
    control: aggregateAxis(axisBuckets.control),
    sustain: aggregateAxis(axisBuckets.sustain),
    mobility: aggregateAxis(axisBuckets.mobility),
  };

  // Armor & Booster adjustments to Control / Sustain / Mobility
  const pid = passive?.id || '';
  const bid = booster?.id || '';

  if (armor) {
    const mobFromArmor = clamp((armor.speed - 450) / 35 + (armor.staminaRegen - 75) / 25, -1.0, 2.2);
    const ctrlFromArmor = clamp((armor.armorRating - 100) / 40, -0.5, 1.5);
    radar.mobility = round1(radar.mobility + mobFromArmor);
    radar.control = round1(radar.control + ctrlFromArmor);
  }
  if (pid === 'med-kit' || pid === 'siege-ready' || pid === 'engineering-kit') {
    radar.sustain = round1(radar.sustain + 1.0);
  }
  if (pid === 'democracy-protects' || pid === 'extra-padding' || pid === 'fortified') {
    radar.control = round1(radar.control + 0.9);
  }
  if (pid === 'scout' || pid === 'peak-physique' || pid === 'servo-assisted') {
    radar.mobility = round1(radar.mobility + 0.8);
  }
  if (bid === 'hellpod-space-optimization' || bid === 'experimental-infusion') {
    radar.sustain = round1(radar.sustain + 1.0);
  }
  if (bid === 'stamina-enhancement' || bid === 'muscle-enhancement' || bid === 'dead-sprint') {
    radar.mobility = round1(radar.mobility + 1.1);
  }
  if (bid === 'vitality-enhancement') {
    radar.control = round1(radar.control + 0.9);
  }

  // Front-specific demolition radar adjustments
  if ((front === 'terminids' || front === 'any') && !hasBugHoleClosing) {
    radar.demolition = Math.min(radar.demolition, 3.0);
  } else if ((front === 'automatons' || front === 'illuminate') && hasAp5Outpost) {
    radar.demolition = Math.max(radar.demolition, 5.5);
  }
  if (front === 'illuminate' && hasIlluminateExplosiveAdv) {
    radar.demolition = round1(radar.demolition + 1.2);
  }
  if (hasHeavySideObjDemo) {
    radar.demolition = round1(radar.demolition + 0.8);
  }
  if (front === 'automatons' && hasJammerBypass) {
    radar.demolition = round1(radar.demolition + 1.2);
  }

  const hasAntiTank =
    weapons.some((w) => w.capabilities.antiTank) ||
    strats.some((s) => s.capabilities.antiTank);
  const hasHeavyPen =
    hasAntiTank ||
    weapons.some((w) => w.capabilities.heavyPen) ||
    strats.some((s) => s.capabilities.heavyPen);
  const hasDemolition = frontSatisfied;
  const hasCrowdControl = radar.crowdClear >= 5.5 || radar.control >= 6.0;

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
    strats.some((s) => s.id === 'b-1-supply-pack') &&
    (primary?.id === 'r-36-eruptor' ||
      secondary?.id === 'gp-20-ultimatum' ||
      strats.some((s) => s.kind === 'support_weapon' && !s.capabilities.usesBackpack))
  ) {
    synergies.push('supply_pack_sustain');
  }
  if (hasJammerBypass) {
    synergies.push('jammer_bypass');
  }
  if (front === 'illuminate' && hasIlluminateExplosiveAdv) {
    synergies.push('illuminate_explosive_adv');
  }

  // Separate Chaos Score (0-100)
  const chaosBreakdown: ScoreBreakdownItem[] = [];
  let chaosRaw = 0;

  for (const w of weapons) {
    if (w.capabilities.chaos >= 2.0) {
      const pts = Math.round(w.capabilities.chaos * 2.6);
      chaosRaw += pts;
      chaosBreakdown.push({
        key: `chaos_${w.id}`,
        labelZh: `${w.name} 友伤/自伤风险`,
        labelEn: `${w.name} self/FF risk`,
        delta: pts,
      });
    }
  }
  for (const s of strats) {
    if (s.capabilities.chaos >= 2.0) {
      const pts = Math.round(s.capabilities.chaos * 3.0);
      chaosRaw += pts;
      chaosBreakdown.push({
        key: `chaos_${s.id}`,
        labelZh: `${s.name} 混乱/友伤`,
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

  // Warnings
  const warnings: WarningCode[] = [];
  if (hasDuplicateStratagem) warnings.push('duplicate_stratagem');
  if (exosuitCount > 1) warnings.push('multiple_exosuits');
  if (backpackCount > 1) warnings.push('backpack_conflict');
  if (supportWeaponCount > 1) warnings.push('multiple_support_weapons');
  if (hasShield && !hasOneHandedWeapon) warnings.push('shield_no_one_handed');
  if (!hasAntiTank) warnings.push('no_anti_tank');
  if (!hasDemolition) warnings.push('no_demolition');
  if (radar.crowdClear < 4.5) warnings.push('low_crowd_clear');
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
  if (radar.crowdClear < 4.5) {
    addTox('low_cc', '对群清杂能力不足', 'Low crowd-clear capability', config.weightLowCrowdClear);
  }

  const avgRadar =
    (radar.crowdClear +
      radar.antiTank +
      radar.demolition +
      radar.control +
      radar.sustain +
      radar.mobility) /
    6;
  if (avgRadar < 4.5) {
    const weakPen = Math.round((4.5 - avgRadar) * 8);
    addTox('low_avg', '整体武器强度偏低', 'Low overall combat rating', weakPen);
  }

  if (backpackCount > 1) {
    addTox('backpack_conflict', '双背包槽位冲突', 'Backpack slot conflict', config.weightSlotConflict);
  }
  if (supportWeaponCount > 1) {
    addTox(
      'support_conflict',
      '多把支援武器冲突',
      'Multiple support weapons',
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

  if (elementSet.has('fire') && pid !== 'inflammable' && pid !== 'acclimated') {
    addTox('risk_fire', '无防火甲自燃风险', 'Unmitigated fire self-risk', config.weightElementRisk);
  }
  if (elementSet.has('arc') && pid !== 'electrical-conduit' && pid !== 'acclimated') {
    addTox('risk_arc', '无防电甲电弧风险', 'Unmitigated arc risk', config.weightElementRisk);
  }
  if (elementSet.has('gas') && pid !== 'advanced-filtration' && pid !== 'acclimated') {
    addTox('risk_gas', '无防毒甲瓦斯风险', 'Unmitigated gas risk', config.weightElementRisk);
  }

  if (chaosScore >= 25 && config.weightChaosIntoToxicity > 0) {
    const chaosTox = Math.round(chaosScore * config.weightChaosIntoToxicity);
    addTox('chaos_tox', '高混乱度折算', 'Chaos/TK factor', chaosTox);
  }

  if (synergies.length > 0) {
    const synBonus = -Math.min(18, synergies.length * 6);
    addTox('synergy_bonus', `联动加成 (${synergies.length} 项)`, `Synergy bonus (${synergies.length})`, synBonus);
  }

  const toxicityScore = clamp(Math.round(toxicityRaw), 0, 100);

  // Combat Score & 5-Tier Stamp (神 / 夯 / 庸 / 牢 / 乱)
  const combatRaw =
    avgRadar * 10.5 -
    (hasAntiTank ? 0 : 14) -
    (hasDemolition ? 0 : 12) -
    (radar.crowdClear < 4.5 ? 10 : 0) -
    (backpackCount > 1 ? 10 : 0) -
    (exosuitCount > 1 ? 10 : 0) -
    (hasDuplicateStratagem ? 12 : 0) +
    Math.min(8, synergies.length * 2.5);

  const combatScore = clamp(Math.round(combatRaw), 0, 100);

  const hasHardSlotConflict =
    backpackCount > 1 || exosuitCount > 1 || hasDuplicateStratagem;
  const isIncomplete = warnings.includes('incomplete');

  let combatTier: Exclude<LoadoutTier, 'luan'> = 'lao';
  if (!hasAntiTank && !hasDemolition) {
    combatTier = 'lao';
  } else if (
    combatScore >= 75 &&
    hasAntiTank &&
    hasDemolition &&
    !hasHardSlotConflict &&
    !isIncomplete &&
    Math.min(radar.crowdClear, radar.antiTank, radar.demolition) >= 5.5
  ) {
    combatTier = 'shen';
  } else if (
    combatScore >= 60 &&
    toxicityScore < 42 &&
    (hasAntiTank || hasDemolition) &&
    !hasHardSlotConflict
  ) {
    combatTier = 'hang';
  } else if (combatScore >= 42 && toxicityScore < 65) {
    combatTier = 'yong';
  }

  const tier: LoadoutTier =
    chaosScore >= config.chaosStampThreshold ? 'luan' : combatTier;

  return {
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
    combatScore,
    tier,
    combatTier,
    radar,
    referenceRadar: FRONT_REFERENCE_RADAR[front],
    demolitionReport,
    toxicityBreakdown,
    chaosBreakdown,
  };
}
