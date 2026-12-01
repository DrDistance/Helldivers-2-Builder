import type { CombatFront, RadarScores, StratagemItem, WeaponItem } from '../data/catalog';
import type { FrontTag, MissionModifierId, SubfactionId } from '../types/loadout';

export interface SubfactionDef {
  id: SubfactionId;
  front: CombatFront;
  labelZh: string;
  labelEn: string;
}

export interface MissionModifierDef {
  id: MissionModifierId;
  front: CombatFront;
  labelZh: string;
  labelEn: string;
}

export interface ContextNotice {
  key: string;
  labelZh: string;
  labelEn: string;
}

export interface SubfactionAdjustment {
  key: string;
  labelZh: string;
  labelEn: string;
  delta: number;
}

export const SUBFACTIONS_BY_FRONT: Record<CombatFront, SubfactionDef[]> = {
  terminids: [
    { id: 'standard', front: 'terminids', labelZh: '常规战役', labelEn: 'Standard' },
    { id: 'predator_strain', front: 'terminids', labelZh: '掠食变种', labelEn: 'Predator Strain' },
    { id: 'spore_burst', front: 'terminids', labelZh: '孢裂变种', labelEn: 'Spore Burst' },
    { id: 'rupture_strain', front: 'terminids', labelZh: '爆裂变种', labelEn: 'Rupture Strain' },
    { id: 'caustic_strain', front: 'terminids', labelZh: '腐蚀变种', labelEn: 'Caustic Strain' },
    { id: 'noxious_strain', front: 'terminids', labelZh: '毒瘴变种', labelEn: 'Noxious Strain' },
  ],
  automatons: [
    { id: 'standard', front: 'automatons', labelZh: '常规战役', labelEn: 'Standard' },
    { id: 'jet_brigade', front: 'automatons', labelZh: '喷气旅', labelEn: 'Jet Brigade' },
    { id: 'incineration_corps', front: 'automatons', labelZh: '炽灼部队', labelEn: 'Incineration Corps' },
    { id: 'cyborg_legion', front: 'automatons', labelZh: '生化人军团', labelEn: 'Cyborg Legion' },
  ],
  illuminate: [
    { id: 'standard', front: 'illuminate', labelZh: '常规战役', labelEn: 'Standard' },
    { id: 'appropriators', front: 'illuminate', labelZh: '占领者', labelEn: 'Appropriators' },
    { id: 'mindless_masses', front: 'illuminate', labelZh: '无脑群氓', labelEn: 'Mindless Masses' },
    { id: 'vote_snatchers', front: 'illuminate', labelZh: '窃票者', labelEn: 'Vote Snatchers' },
  ],
};

export const MODIFIERS_BY_FRONT: Record<CombatFront, MissionModifierDef[]> = {
  terminids: [
    { id: 'dragonroach', front: 'terminids', labelZh: '蟑龙', labelEn: 'Dragonroach' },
    { id: 'hive_lord', front: 'terminids', labelZh: '霸王虫', labelEn: 'Hive Lord' },
    { id: 'hive_world', front: 'terminids', labelZh: '虫窝世界', labelEn: 'Hive World' },
  ],
  automatons: [],
  illuminate: [],
};

const ALL_SUBFACTION_DEFS = new Map<SubfactionId, SubfactionDef>(
  Object.values(SUBFACTIONS_BY_FRONT)
    .flat()
    .map((d) => [d.id, d])
);

const ALL_MODIFIER_DEFS = new Map<MissionModifierId, MissionModifierDef>(
  Object.values(MODIFIERS_BY_FRONT)
    .flat()
    .map((d) => [d.id, d])
);

export function getSubfactionMeta(id: SubfactionId | undefined): SubfactionDef | undefined {
  return id ? ALL_SUBFACTION_DEFS.get(id) : undefined;
}

export function getModifierMeta(id: MissionModifierId): MissionModifierDef | undefined {
  return ALL_MODIFIER_DEFS.get(id);
}

export function normalizeSubfaction(
  front: FrontTag,
  subfaction: SubfactionId | string | undefined
): SubfactionId {
  if (front === 'any' || !subfaction || subfaction === 'standard') return 'standard';
  const list = SUBFACTIONS_BY_FRONT[front];
  return list.some((s) => s.id === subfaction) ? (subfaction as SubfactionId) : 'standard';
}

export function normalizeModifiers(
  front: FrontTag,
  modifiers: Array<MissionModifierId | string> | undefined
): MissionModifierId[] {
  if (front === 'any' || !Array.isArray(modifiers) || modifiers.length === 0) return [];
  const valid = new Set(MODIFIERS_BY_FRONT[front].map((m) => m.id));
  const out: MissionModifierId[] = [];
  for (const m of modifiers) {
    if (valid.has(m as MissionModifierId) && !out.includes(m as MissionModifierId)) {
      out.push(m as MissionModifierId);
    }
  }
  return out;
}

export interface SubfactionProfile {
  chaffMediumSplit?: [number, number];
  coreWeights?: [number, number, number];
  tacWeights?: [number, number];
  selfDefenseGates?: { shen: number; hang: number; zhong: number; enforceSurvCeiling: boolean };
  antiTankGates?: { shen: number; hang: number; zhong: number };
  hasAntiTankFloor?: number;
  controlScale?: { maxBonus: number; maxPenalty: number; semiRequired?: boolean };
  suppressIlluminateExplosiveAdv?: boolean;
  exemptOffFrontStratIds?: Set<string>;
  referenceRadarPatch?: Partial<RadarScores>;
}

export function getSubfactionProfile(
  evalFront: CombatFront,
  subfaction: SubfactionId,
  modifiers: MissionModifierId[]
): SubfactionProfile {
  const profile: SubfactionProfile = {};
  const exempt = new Set<string>();

  if (subfaction === 'predator_strain') {
    profile.tacWeights = [0.42, 0.58];
    profile.selfDefenseGates = { shen: 6.2, hang: 5.2, zhong: 4.0, enforceSurvCeiling: true };
    profile.controlScale = { maxBonus: 7, maxPenalty: 6, semiRequired: true };
    profile.referenceRadarPatch = { selfDefense: 7.4, control: 7.0 };
  } else if (subfaction === 'spore_burst') {
    profile.controlScale = { maxBonus: 6, maxPenalty: 4 };
    profile.referenceRadarPatch = { antiTank: 7.8, control: 6.5 };
  } else if (subfaction === 'rupture_strain') {
    profile.referenceRadarPatch = { demolition: 7.6 };
  } else if (subfaction === 'noxious_strain') {
    profile.chaffMediumSplit = [0.38, 0.62];
  } else if (subfaction === 'jet_brigade') {
    profile.tacWeights = [0.72, 0.28];
    profile.selfDefenseGates = { shen: 4.2, hang: 3.4, zhong: 2.5, enforceSurvCeiling: false };
    profile.referenceRadarPatch = { selfDefense: 4.8 };
  } else if (subfaction === 'incineration_corps') {
    profile.chaffMediumSplit = [0.22, 0.78];
    profile.coreWeights = [0.36, 0.40, 0.24];
    profile.referenceRadarPatch = { crowdClear: 7.2 };
  } else if (subfaction === 'cyborg_legion') {
    profile.tacWeights = [0.50, 0.50];
    profile.selfDefenseGates = { shen: 5.5, hang: 4.5, zhong: 3.5, enforceSurvCeiling: true };
    profile.referenceRadarPatch = { selfDefense: 6.5, antiTank: 8.4 };
    exempt.add('orbital-railcannon-strike');
  } else if (subfaction === 'appropriators') {
    profile.chaffMediumSplit = [0.25, 0.75];
    profile.coreWeights = [0.30, 0.44, 0.26];
    profile.antiTankGates = { shen: 7.8, hang: 6.8, zhong: 5.8 };
    profile.suppressIlluminateExplosiveAdv = true;
    exempt.add('eagle-110mm-rocket-pods');
    profile.referenceRadarPatch = { crowdClear: 6.6, antiTank: 7.8, selfDefense: 5.8 };
  } else if (subfaction === 'mindless_masses') {
    profile.chaffMediumSplit = [0.72, 0.28];
    profile.coreWeights = [0.56, 0.16, 0.28];
    profile.antiTankGates = { shen: 4.5, hang: 3.8, zhong: 3.0 };
    profile.hasAntiTankFloor = 3.0;
    profile.tacWeights = [0.52, 0.48];
    profile.referenceRadarPatch = {
      crowdClear: 8.6,
      antiTank: 4.2,
      sustain: 7.6,
      selfDefense: 7.2,
    };
  } else if (subfaction === 'vote_snatchers') {
    profile.tacWeights = [0.46, 0.54];
    profile.selfDefenseGates = { shen: 6.0, hang: 5.0, zhong: 4.0, enforceSurvCeiling: true };
    profile.controlScale = { maxBonus: 6, maxPenalty: 4 };
    profile.referenceRadarPatch = {
      crowdClear: 8.0,
      antiTank: 6.4,
      selfDefense: 7.4,
      control: 6.2,
    };
  }

  if (evalFront === 'terminids') {
    if (modifiers.includes('dragonroach')) {
      exempt.add('orbital-railcannon-strike');
    }
    if (modifiers.includes('hive_world')) {
      profile.controlScale = {
        maxBonus: Math.max(profile.controlScale?.maxBonus ?? 5, 6),
        maxPenalty: Math.max(profile.controlScale?.maxPenalty ?? 3, 4),
        semiRequired: profile.controlScale?.semiRequired,
      };
    }
  }

  if (exempt.size > 0) profile.exemptOffFrontStratIds = exempt;
  return profile;
}

export interface SubfactionEvalInput {
  evalFront: CombatFront;
  subfaction: SubfactionId;
  modifiers: MissionModifierId[];
  primary?: WeaponItem;
  secondary?: WeaponItem;
  throwable?: WeaponItem;
  strats: StratagemItem[];
  allItemIds: Set<string>;
  radar: RadarScores;
}

export interface SubfactionEvalResult {
  antiTankDelta: number;
  combatAdjustments: SubfactionAdjustment[];
  contextWarnings: ContextNotice[];
  contextSynergies: ContextNotice[];
}

const GAS_IDS = new Set([
  'g-4-gas',
  's-11-speargun',
  'ax-tx-13-dog-breath',
  'md-8-gas-mines',
  'orbital-gas-strike',
  'eagle-gas-airstrike',
  'tx-41-sterilizer',
  'a-gm-17-gas-mortar-sentry',
]);

const FIRE_BURN_IDS = new Set([
  'las-5-scythe',
  'flam-66-torcher',
  'las-7-dagger',
  'p-72-crisper',
  'g-13-incendiary-impact',
  'g-10-incendiary',
  'flam-40-flamethrower',
  'b-flam-80-cremator',
  'ax-flam-75-hot-dog',
  'a-flam-40-flame-sentry',
  'eagle-napalm-airstrike',
  'orbital-napalm-barrage',
  'exo-51-lumberer-exosuit',
  'sg-225ie-breaker-incendiary',
  'sg-451-cookout',
]);

export function evaluateSubfactionContext(input: SubfactionEvalInput): SubfactionEvalResult {
  const { evalFront, subfaction, modifiers, primary, secondary, strats, allItemIds, radar } = input;
  const combatAdjustments: SubfactionAdjustment[] = [];
  const contextWarnings: ContextNotice[] = [];
  const contextSynergies: ContextNotice[] = [];
  let antiTankDelta = 0;

  if (subfaction === 'standard' && modifiers.length === 0) {
    return { antiTankDelta, combatAdjustments, contextWarnings, contextSynergies };
  }

  const hasAny = (ids: string[]) => ids.some((id) => allItemIds.has(id));
  const hasGas = [...allItemIds].some((id) => GAS_IDS.has(id));
  const hasFireBurn = [...allItemIds].some((id) => FIRE_BURN_IDS.has(id));
  const hasSupplyPack = allItemIds.has('b-1-supply-pack');

  // ---------------- Terminid Subfactions ----------------
  if (subfaction === 'predator_strain') {
    const predatorBallistic = [
      'sg-225-breaker',
      'sg-451-cookout',
      'sg-8-punisher',
      'm90a-shotgun',
      'sg-20-halt',
      'ar-23a-liberator-carbine',
      'mp-98-knight',
      'plas-1-scorcher',
      'm-105-stalwart',
      'mgx-42-bullet-storm',
      'sg-22-bushwhacker',
      'las-58-talon',
    ];
    if (hasAny(predatorBallistic)) {
      combatAdjustments.push({
        key: 'sf_predator_ballistic',
        labelZh: '掠食变种：高踉跄/高DPS实弹压制',
        labelEn: 'Predator: high-stagger/DPS ballistic',
        delta: 4,
      });
      contextSynergies.push({
        key: 'syn_predator_ballistic',
        labelZh: '掠食对策：高踉跄/高DPS实弹可打断追猎飞扑',
        labelEn: 'Predator counter: high-stagger/DPS ballistic',
      });
    }
    if (hasGas) {
      combatAdjustments.push({
        key: 'sf_predator_gas',
        labelZh: '掠食变种：毒气破隐打散冲锋',
        labelEn: 'Predator: gas breaks cloak & scatters rush',
        delta: 4,
      });
      contextSynergies.push({
        key: 'syn_predator_gas',
        labelZh: '掠食对策：毒气破隐并打散追踪虫包抄',
        labelEn: 'Predator counter: gas anti-cloak CC',
      });
    } else if (radar.control < 4.0) {
      combatAdjustments.push({
        key: 'sf_predator_no_cc',
        labelZh: '掠食变种：缺乏毒气/控场易被包抄',
        labelEn: 'Predator: lacks gas/CC against rushdown',
        delta: -4,
      });
      contextWarnings.push({
        key: 'warn_predator_no_cc',
        labelZh: '掠食变种控场偏弱，建议补充毒气手雷/矛枪/腐息打散虫群',
        labelEn: 'Predator Strain: low CC, add gas to scatter Stalkers/Hunters',
      });
    }
    const riskyPredatorPrimary =
      primary?.id === 'arc-12-blitzer' || primary?.id === 'sg-8p-punisher-plasma';
    const hasBallisticPeel = hasAny([
      'm-105-stalwart',
      'mgx-42-bullet-storm',
      'sg-22-bushwhacker',
      'las-58-talon',
      'p-19-redeemer',
      'ax-ar-23-guard-dog',
    ]);
    if (riskyPredatorPrimary && !hasBallisticPeel) {
      combatAdjustments.push({
        key: 'sf_predator_risky_primary',
        labelZh: '掠食变种：电弧喷蓄力/电浆喷贴脸自爆',
        labelEn: 'Predator: Blitzer charge / Punisher Plasma self-blast',
        delta: -6,
      });
      contextWarnings.push({
        key: 'warn_predator_primary',
        labelZh: '掠食变种下电弧喷蓄力慢、等离子制裁者易贴脸自爆，需配实弹防身',
        labelEn: 'Predator: Blitzer/Punisher Plasma struggle in CQC without ballistic peel',
      });
    }
  } else if (subfaction === 'spore_burst') {
    const heavyTitanKillers = [
      'gr-8-recoilless-rifle',
      'faf-14-spear',
      'eagle-500kg-bomb',
      'exo-51-lumberer-exosuit',
      'eat-411-leveller',
      'b-100-portable-hellbomb',
      'b-md-c4-pack',
    ];
    const hasHeavyTitan =
      hasAny(heavyTitanKillers) || (allItemIds.has('gp-20-ultimatum') && hasSupplyPack);
    if (hasHeavyTitan) {
      combatAdjustments.push({
        key: 'sf_spore_heavy_at',
        labelZh: '孢裂变种：重型反泰坦硬解达标',
        labelEn: 'Spore Burst: heavy Titan killer present',
        delta: 3,
      });
      contextSynergies.push({
        key: 'syn_spore_at',
        labelZh: '孢裂对策：重型反甲可稳杀 2500 血头孢裂泰坦',
        labelEn: 'Spore Burst counter: reliable heavy Titan AT',
      });
    } else {
      antiTankDelta -= 1.4;
      combatAdjustments.push({
        key: 'sf_spore_no_heavy_at',
        labelZh: '孢裂变种：缺重筒硬解(轻筒难秒2500血泰坦头)',
        labelEn: 'Spore Burst: lacks heavy AT for 2500HP Titan head',
        delta: -7,
      });
      contextWarnings.push({
        key: 'warn_spore_light_at',
        labelZh: '孢裂泰坦头血 2500 且刷新极多，次抛/类星体/突击兵/纪元难以瞬秒，建议无后座/飞矛/补包通牒',
        labelEn: 'Spore Burst: light launchers struggle vs 2500HP Titan head; bring RR/Spear/Ultimatum+Supply',
      });
    }
    if (allItemIds.has('exo-51-lumberer-exosuit')) {
      combatAdjustments.push({
        key: 'sf_spore_lumberer',
        labelZh: '孢裂变种：EXO-51 伐木者机甲定制发挥',
        labelEn: 'Spore Burst: EXO-51 Lumberer excels',
        delta: 7,
      });
      contextSynergies.push({
        key: 'syn_spore_lumberer',
        labelZh: '孢裂定制神装：伐木者机甲兼顾反泰坦与挂火免爆雾',
        labelEn: 'Spore Burst MVP: EXO-51 Lumberer Exosuit',
      });
    }
    if (hasFireBurn) {
      combatAdjustments.push({
        key: 'sf_spore_fire',
        labelZh: '孢裂变种：挂火/激光烧死免爆红雾',
        labelEn: 'Spore Burst: burn-kill prevents spore clouds',
        delta: 4,
      });
      contextSynergies.push({
        key: 'syn_spore_fire',
        labelZh: '孢裂对策：火焰/持续激光击杀不触发加速孢子雾',
        labelEn: 'Spore Burst counter: fire/beam prevents death clouds',
      });
    } else if (hasGas) {
      combatAdjustments.push({
        key: 'sf_spore_gas',
        labelZh: '孢裂变种：毒气控场压制加速虫潮',
        labelEn: 'Spore Burst: gas slows frenzied swarms',
        delta: 3,
      });
    } else {
      combatAdjustments.push({
        key: 'sf_spore_no_burn',
        labelZh: '孢裂变种：无火/激光/毒气易触发加速孢雾',
        labelEn: 'Spore Burst: no fire/beam/gas vs spore frenzy',
        delta: -5,
      });
      contextWarnings.push({
        key: 'warn_spore_no_burn',
        labelZh: '孢裂变种全实弹无火/毒气极易引爆红雾加速虫群，建议带长柄镰/火系或毒气',
        labelEn: 'Spore Burst: bring fire/Scythe or gas to prevent speed-buff spore clouds',
      });
    }
  } else if (subfaction === 'rupture_strain') {
    const slot12Exp = [primary, secondary].some(
      (w) =>
        Boolean(w) &&
        (w!.capabilities.hasExplosive20Demo ||
          w!.id.startsWith('plas-') ||
          w!.id === 'sg-8p-punisher-plasma')
    );
    const slot3Exp = strats.some(
      (s) =>
        s.kind === 'support_weapon' &&
        (s.capabilities.elements.includes('explosive') ||
          s.id === 's-11-speargun' ||
          s.id.startsWith('plas-'))
    );
    if (slot12Exp || slot3Exp) {
      combatAdjustments.push({
        key: 'sf_rupture_exp',
        labelZh: '爆裂变种：1-3号位爆炸/电浆强制破土',
        labelEn: 'Rupture: slot 1-3 explosive/plasma unburrows',
        delta: 4,
      });
      contextSynergies.push({
        key: 'syn_rupture_exp',
        labelZh: '掘地对策：1-3 号位爆炸/等离子武器可将钻地虫轰出地面',
        labelEn: 'Rupture counter: slot 1-3 explosive/plasma forces unburrow',
      });
    } else {
      combatAdjustments.push({
        key: 'sf_rupture_no_exp',
        labelZh: '爆裂变种：1-3号位缺爆炸/电浆(手雷不可替代)',
        labelEn: 'Rupture: missing slot 1-3 explosive/plasma',
        delta: -10,
      });
      contextWarnings.push({
        key: 'warn_rupture_no_exp',
        labelZh: '爆裂变种刚需 1/2/3 号位至少一把爆炸或等离子武器（手雷无法替代）逼出钻地虫',
        labelEn: 'Rupture Strain: requires an explosive/plasma weapon in slot 1-3 (grenades cannot replace)',
      });
    }
    if (hasGas) {
      combatAdjustments.push({
        key: 'sf_rupture_gas',
        labelZh: '爆裂变种：毒气抑制钻地',
        labelEn: 'Rupture: gas suppresses burrowing',
        delta: 2,
      });
    }
  } else if (subfaction === 'caustic_strain') {
    const isAp2BallisticPrimary =
      primary &&
      primary.capabilities.maxPenetration === 'light' &&
      !primary.capabilities.elements.includes('explosive') &&
      !primary.capabilities.elements.includes('fire') &&
      !primary.traitIds.includes('beam');
    const hasAntiSpewer =
      (secondary &&
        (secondary.capabilities.elements.includes('explosive') ||
          secondary.capabilities.maxPenetration !== 'light')) ||
      strats.some(
        (s) =>
          s.kind === 'support_weapon' &&
          (s.capabilities.elements.includes('explosive') ||
            s.capabilities.crowdSplitByFront[evalFront].mediumKill >= 6.5)
      );
    if (isAp2BallisticPrimary && !hasAntiSpewer) {
      combatAdjustments.push({
        key: 'sf_caustic_ap2_trap',
        labelZh: '腐蚀变种：AP2实弹主手且缺快速清绿胖手段',
        labelEn: 'Caustic: AP2 ballistic primary lacks anti-Spewer',
        delta: -6,
      });
      contextWarnings.push({
        key: 'warn_caustic_ap2',
        labelZh: '腐蚀变种克制 AP2 实弹，当前缺少快速处理绿胖/腐蚀喷涌虫的副手或支援武器',
        labelEn: 'Caustic Strain: AP2 ballistic primary struggles; add explosive/medium anti-Spewer',
      });
    } else if (hasAntiSpewer) {
      combatAdjustments.push({
        key: 'sf_caustic_spewer_ok',
        labelZh: '腐蚀变种：具备高效清绿胖/迫击喷涌手段',
        labelEn: 'Caustic: solid anti-Spewer coverage',
        delta: 2,
      });
    }
  }

  // ---------------- Terminid Modifiers (Stackable) ----------------
  if (evalFront === 'terminids') {
    if (modifiers.includes('dragonroach')) {
      const hasTier1AA = hasAny([
        'orbital-railcannon-strike',
        'ac-8-autocannon',
        'plas-45-epoch',
      ]);
      const hasTier2AA = hasAny([
        'faf-14-spear',
        'gp-20-ultimatum',
        'gr-8-recoilless-rifle',
        'eat-17-expendable-anti-tank',
        'las-99-quasar-cannon',
        'mls-4x-commando',
        'amw-20-apex',
        'ms-11-solo-silo',
      ]);
      if (hasTier1AA) {
        combatAdjustments.push({
          key: 'mod_dragon_t1',
          labelZh: '蟑龙词条：顶级对空硬解 (轨道炮/机炮/纪元)',
          labelEn: 'Dragonroach: Tier-1 AA (Railcannon/AC/Epoch)',
          delta: 6,
        });
        contextSynergies.push({
          key: 'syn_dragon_t1',
          labelZh: '蟑龙对策：轨道炮露头自瞄即秒 / 机炮高射 / 纪元高效击杀',
          labelEn: 'Dragonroach counter: Tier-1 anti-air solution',
        });
      } else if (hasTier2AA) {
        combatAdjustments.push({
          key: 'mod_dragon_t2',
          labelZh: '蟑龙词条：可用对空反甲手段',
          labelEn: 'Dragonroach: viable AA option',
          delta: 2,
        });
      } else {
        combatAdjustments.push({
          key: 'mod_dragon_none',
          labelZh: '蟑龙词条：缺少有效对空击杀手段',
          labelEn: 'Dragonroach: lacks reliable anti-air',
          delta: -8,
        });
        contextWarnings.push({
          key: 'warn_dragon_none',
          labelZh: '蟑龙词条下缺少可靠对空手段，建议携带轨道炮攻击/机炮/纪元或飞矛',
          labelEn: 'Dragonroach: bring Orbital Railcannon, Autocannon, Epoch, or Spear',
        });
      }
    }

    if (modifiers.includes('hive_lord')) {
      // Optional boss objective: ZERO penalties, bonus only!
      const hasArmorBreak =
        hasAny([
          'eagle-strafing-run',
          'gr-8-recoilless-rifle',
          'amw-20-apex',
          'exo-49-emancipator-exosuit',
          'exo-51-lumberer-exosuit',
          'b-100-portable-hellbomb',
        ]) ||
        (allItemIds.has('gp-20-ultimatum') && hasSupplyPack) ||
        (allItemIds.has('b-md-c4-pack') && hasSupplyPack);
      const hasFleshDump =
        hasAny([
          'exo-55-breakthrough-exosuit',
          'exo-45-patriot-exosuit',
          'ac-8-autocannon',
          'eagle-strafing-run',
          'b-100-portable-hellbomb',
        ]) ||
        (allItemIds.has('gp-20-ultimatum') && hasSupplyPack) ||
        (allItemIds.has('b-md-c4-pack') && hasSupplyPack);

      if (hasArmorBreak && hasFleshDump) {
        combatAdjustments.push({
          key: 'mod_hivelord_both',
          labelZh: '霸王虫词条：兼备破甲与15w里肉灌伤(可选加分)',
          labelEn: 'Hive Lord: armor-break + flesh-dump ready',
          delta: 6,
        });
        contextSynergies.push({
          key: 'syn_hivelord',
          labelZh: '霸王虫对策：破甲与高额里肉灌伤战备齐全',
          labelEn: 'Hive Lord ready: armor-break & 150k flesh-dump',
        });
      } else if (hasArmorBreak || hasFleshDump) {
        combatAdjustments.push({
          key: 'mod_hivelord_one',
          labelZh: '霸王虫词条：具备部分破甲或灌伤战备(可选加分)',
          labelEn: 'Hive Lord: partial armor-break/flesh-dump',
          delta: 3,
        });
      }
    }

    if (modifiers.includes('hive_world')) {
      const restrictedCount = strats.filter(
        (s) =>
          s.kind === 'orbital' ||
          s.kind === 'eagle' ||
          s.kind === 'sentry' ||
          s.kind === 'emplacement' ||
          s.traitIds.includes('expendable')
      ).length;
      if (restrictedCount >= 3) {
        combatAdjustments.push({
          key: 'mod_hiveworld_callin',
          labelZh: '虫窝世界：红/绿/次抛战备过多(地下难呼叫)',
          labelEn: 'Hive World: too many call-in strats underground',
          delta: -(restrictedCount - 2) * 6,
        });
        contextWarnings.push({
          key: 'warn_hiveworld_callin',
          labelZh: '虫窝地下无法呼叫红/绿/次抛战备，当前占槽过多建议改带背包/常驻支援/机甲',
          labelEn: 'Hive World: underground blocks most call-ins; reduce red/green/expendable strats',
        });
      }
      if (
        hasAny([
          'exo-49-emancipator-exosuit',
          'exo-51-lumberer-exosuit',
          'exo-55-breakthrough-exosuit',
        ])
      ) {
        combatAdjustments.push({
          key: 'mod_hiveworld_mech',
          labelZh: '虫窝世界：强力机甲地下推进加成',
          labelEn: 'Hive World: heavy Exosuit underground bonus',
          delta: 6,
        });
        contextSynergies.push({
          key: 'syn_hiveworld_mech',
          labelZh: '虫窝神装：机甲在地下窄道推进与生存极强',
          labelEn: 'Hive World MVP: Exosuit excels in caves',
        });
      } else if (allItemIds.has('exo-45-patriot-exosuit')) {
        combatAdjustments.push({
          key: 'mod_hiveworld_patriot',
          labelZh: '虫窝世界：爱国者机甲地下推进(小幅)',
          labelEn: 'Hive World: Patriot Exosuit bonus',
          delta: 3,
        });
      }
      if (hasGas) {
        combatAdjustments.push({
          key: 'mod_hiveworld_gas',
          labelZh: '虫窝世界：毒气地下封路控场(最优)',
          labelEn: 'Hive World: gas cave CC (top priority)',
          delta: 5,
        });
      } else if (hasFireBurn) {
        combatAdjustments.push({
          key: 'mod_hiveworld_fire',
          labelZh: '虫窝世界：火焰地下封路控场',
          labelEn: 'Hive World: fire cave CC',
          delta: 3,
        });
      } else if (radar.control < 4.5) {
        combatAdjustments.push({
          key: 'mod_hiveworld_nocc',
          labelZh: '虫窝世界：地下缺毒气/火焰控场易被围',
          labelEn: 'Hive World: lacks gas/fire CC in caves',
          delta: -3,
        });
      }
    }
  }

  // ---------------- Automaton Subfactions ----------------
  if (subfaction === 'jet_brigade') {
    const expChainAt = [
      'gl-21-grenade-launcher',
      'gl-28-belt-fed-grenade-launcher',
      'rl-77-airburst-rocket-launcher',
      'e-gl-21-grenadier-battlement',
      'gl-52-de-escalator',
    ];
    if (hasAny(expChainAt)) {
      antiTankDelta += 1.0;
      combatAdjustments.push({
        key: 'sf_jet_exp_at',
        labelZh: '喷气旅：爆炸殉爆喷气背包反甲加成',
        labelEn: 'Jet Brigade: explosive backpack chain AT',
        delta: 4,
      });
      contextSynergies.push({
        key: 'syn_jet_exp',
        labelZh: '喷气旅对策：范围爆炸可引爆喷气背包连锁秒杀',
        labelEn: 'Jet Brigade counter: AoE detonates jump packs',
      });
    }
  } else if (subfaction === 'cyborg_legion') {
    const nonFlameSentries = strats.filter(
      (s) => s.kind === 'sentry' && s.id !== 'a-flam-40-flame-sentry'
    ).length;
    if (nonFlameSentries > 0) {
      combatAdjustments.push({
        key: 'sf_cyborg_sentry',
        labelZh: '生化人军团：非喷火哨戒炮被烟雾弹克制',
        labelEn: 'Cyborg Legion: sentries blinded by Radical smoke',
        delta: -nonFlameSentries * 5,
      });
      contextWarnings.push({
        key: 'warn_cyborg_sentry',
        labelZh: '激进先锋会投掷烟雾弹屏蔽视野，除喷火哨戒炮外其余炮台极难发挥',
        labelEn: 'Cyborg Legion: Radical smoke grenades blind non-flame sentries',
      });
    }
    const antiCyborg = [
      'sg-8p-punisher-plasma',
      'plas-101-purifier',
      'r-36-eruptor',
      'cb-9-exploding-crossbow',
      'gl-15-evictor',
      'r-72-censor',
      'las-13-trident',
      'las-58-talon',
      'apw-1-anti-materiel-rifle',
      'gl-21-grenade-launcher',
      'gl-28-belt-fed-grenade-launcher',
      'gl-52-de-escalator',
      'ac-8-autocannon',
      'mg-206-heavy-machine-gun',
    ];
    if (hasAny(antiCyborg)) {
      combatAdjustments.push({
        key: 'sf_cyborg_counter',
        labelZh: '生化人军团：高爆/高直击对策惑乱者与先锋',
        labelEn: 'Cyborg Legion: strong anti-Agitator/Radical kit',
        delta: 3,
      });
    }
    const antiVox = [
      'gp-20-ultimatum',
      'g-123-thermite',
      'b-md-c4-pack',
      'gr-8-recoilless-rifle',
      'faf-14-spear',
      'eat-411-leveller',
      'ms-11-solo-silo',
      'orbital-railcannon-strike',
      'eagle-strafing-run',
      'orbital-gatling-barrage',
      'b-100-portable-hellbomb',
      'e-at-12-anti-tank-emplacement',
      'amw-20-apex',
    ];
    if (hasAny(antiVox)) {
      combatAdjustments.push({
        key: 'sf_cyborg_vox',
        labelZh: '生化人军团：具备反 9000 血噪轰引擎手段',
        labelEn: 'Cyborg Legion: anti-Vox Engine ready',
        delta: 4,
      });
      contextSynergies.push({
        key: 'syn_cyborg_vox',
        labelZh: '生化人对策：具备高效击杀 9000 血噪轰引擎战备',
        labelEn: 'Cyborg counter: reliable anti-Vox Engine burst',
      });
    } else {
      combatAdjustments.push({
        key: 'sf_cyborg_no_vox',
        labelZh: '生化人军团：缺反 9000 血噪轰引擎爆发',
        labelEn: 'Cyborg Legion: lacks anti-Vox Engine burst',
        delta: -6,
      });
      contextWarnings.push({
        key: 'warn_cyborg_vox',
        labelZh: '生化人军团缺乏反噪轰引擎爆发（推荐通牒/铝热/C4/无后座/飞矛/轨道炮/扫射）',
        labelEn: 'Cyborg Legion: bring Ultimatum/Thermite/C4/RR/Spear/Railcannon/Strafing for Vox Engine',
      });
    }
  }

  // ---------------- Illuminate Subfactions ----------------
  if (subfaction === 'appropriators') {
    const poorExplosive = [
      'sg-8p-punisher-plasma',
      'r-36-eruptor',
      'cb-9-exploding-crossbow',
      'gl-15-evictor',
      'eagle-500kg-bomb',
      'eagle-airstrike',
      'gl-21-grenade-launcher',
    ];
    const poorCount = poorExplosive.filter((id) => allItemIds.has(id)).length;
    if (poorCount > 0) {
      combatAdjustments.push({
        key: 'sf_approp_exp_weak',
        labelZh: '占领者：高爆抗性削弱常规爆炸武器',
        labelEn: 'Appropriators: high blast resist weakens AoE explosives',
        delta: -Math.min(10, poorCount * 3),
      });
      contextWarnings.push({
        key: 'warn_approp_exp',
        labelZh: '占领者（御门/证真者）爆抗极高，500KG/空袭/榴弹及爆炸主手发挥一般',
        labelEn: 'Appropriators: Gatekeepers/Veracitors resist AoE explosives; prefer direct AP3/AP4',
      });
    }
    const directCounters = [
      'apw-1-anti-materiel-rifle',
      'ac-8-autocannon',
      'mg-206-heavy-machine-gun',
      'gr-8-recoilless-rifle',
      'eat-17-expendable-anti-tank',
      'las-99-quasar-cannon',
      'faf-14-spear',
      'amw-20-apex',
      'rs-422-railgun',
      'gl-52-de-escalator',
      'ax-ar-23-guard-dog',
      'p-92-warrant',
      'ar-32-pacifier',
      'a-g-16-gatling-sentry',
      'a-mg-43-machine-gun-sentry',
      'eagle-110mm-rocket-pods',
      'sg-97-sweeper',
    ];
    const goodCount = directCounters.filter((id) => allItemIds.has(id)).length;
    if (goodCount > 0) {
      combatAdjustments.push({
        key: 'sf_approp_direct',
        labelZh: '占领者：高直击/自锁/炮台针对性加成',
        labelEn: 'Appropriators: direct AP/auto-lock/sentry bonus',
        delta: Math.min(6, goodCount * 3),
      });
      contextSynergies.push({
        key: 'syn_approp_direct',
        labelZh: '占领者对策：直击穿甲与自锁/炮台高效击杀御门与证真者',
        labelEn: 'Appropriators counter: direct AP & auto-lock/sentries',
      });
    }
  } else if (subfaction === 'mindless_masses') {
    const hordeCounters = [
      'm-105-stalwart',
      'gl-21-grenade-launcher',
      'gl-28-belt-fed-grenade-launcher',
      'gl-52-de-escalator',
      'ac-8-autocannon',
      'flam-40-flamethrower',
      'b-flam-80-cremator',
      'rl-77-airburst-rocket-launcher',
      'mg-43-machine-gun',
      'mgx-42-bullet-storm',
      'cb-9-exploding-crossbow',
      'flam-66-torcher',
      'sg-225ie-breaker-incendiary',
    ];
    if (hasAny(hordeCounters)) {
      combatAdjustments.push({
        key: 'sf_mindless_horde',
        labelZh: '无脑群氓：高续航清潮/AOE对策加成',
        labelEn: 'Mindless Masses: horde clear & sustain bonus',
        delta: 5,
      });
      contextSynergies.push({
        key: 'syn_mindless_horde',
        labelZh: '群氓对策：盟友/缓和使者/机炮/榴弹/火系高效收割无票潮与肉瘤',
        labelEn: 'Mindless Masses counter: top horde-clear & sustain tools',
      });
    }
  } else if (subfaction === 'vote_snatchers') {
    const voteFire = [
      'b-flam-80-cremator',
      'flam-40-flamethrower',
      'flam-66-torcher',
      'las-5-scythe',
      'las-7-dagger',
      'p-72-crisper',
      'sg-225ie-breaker-incendiary',
      'sg-451-cookout',
      'g-13-incendiary-impact',
      'g-10-incendiary',
      'eagle-napalm-airstrike',
      'orbital-napalm-barrage',
    ];
    if (hasAny(voteFire)) {
      combatAdjustments.push({
        key: 'sf_vote_fire',
        labelZh: '窃票者：火系1.5倍伤+抑制粉碎者回血',
        labelEn: 'Vote Snatchers: 1.5x fire + anti-regen',
        delta: 5,
      });
      contextSynergies.push({
        key: 'syn_vote_fire',
        labelZh: '窃票者核心对策：火焰 1.5 倍伤害速清悲怜体并抑制粉碎者回血',
        labelEn: 'Vote Snatchers counter: 1.5x fire & anti-regen',
      });
    } else if (hasGas) {
      combatAdjustments.push({
        key: 'sf_vote_gas',
        labelZh: '窃票者：毒气控场兼抑制回血',
        labelEn: 'Vote Snatchers: gas CC + anti-regen',
        delta: 2,
      });
    } else {
      combatAdjustments.push({
        key: 'sf_vote_nofire',
        labelZh: '窃票者：缺火/毒气控场与抑制回血',
        labelEn: 'Vote Snatchers: lacks fire/gas anti-regen',
        delta: -4,
      });
      contextWarnings.push({
        key: 'warn_vote_nofire',
        labelZh: '窃票者下悲怜体与粉碎者均吃 1.5 倍火伤，建议带火系或毒气抑制回血',
        labelEn: 'Vote Snatchers: bring fire or gas to counter Wretches & Crusher regen',
      });
    }

    const antiCrusher = [
      'gl-21-grenade-launcher',
      'gl-28-belt-fed-grenade-launcher',
      'ac-8-autocannon',
      'gp-20-ultimatum',
      'g-48-giga-grenade',
      'g-40-k-melta-mine',
      'p-40-k-bolt-pistol',
      'apw-1-anti-materiel-rifle',
      'mg-206-heavy-machine-gun',
      'las-98-laser-cannon',
      'eagle-cluster-bomb',
      'orbital-gatling-barrage',
      'b-flam-80-cremator',
      'flam-40-flamethrower',
    ];
    if (hasAny(antiCrusher)) {
      combatAdjustments.push({
        key: 'sf_vote_crusher',
        labelZh: '窃票者：多部位爆炸/AP4破盔反粉碎者',
        labelEn: 'Vote Snatchers: anti-Crusher explosive/AP4',
        delta: 4,
      });
    } else {
      combatAdjustments.push({
        key: 'sf_vote_no_crusher',
        labelZh: '窃票者：缺高效反 6000 血回血粉碎者手段',
        labelEn: 'Vote Snatchers: lacks anti-Crusher burst',
        delta: -6,
      });
      contextWarnings.push({
        key: 'warn_vote_crusher',
        labelZh: '缺少高效处理 6000 血粉碎者的手段（推荐榴弹/机炮/通牒/千兆/4穿破盔）',
        labelEn: 'Vote Snatchers: bring AoE explosives or AP4 to break Crusher',
      });
    }

    if (
      hasAny([
        'ar-32-pacifier',
        'sg-20-halt',
        'smg-72-pummeler',
        'g-23-stun',
        'orbital-ems-strike',
        'a-m-23-ems-mortar-sentry',
      ])
    ) {
      combatAdjustments.push({
        key: 'sf_vote_stun_weak',
        labelZh: '窃票者：悲怜体眩晕阈值极高(纯眩晕弱效)',
        labelEn: 'Vote Snatchers: stun-resistant Wretches',
        delta: -3,
      });
      contextWarnings.push({
        key: 'warn_vote_stun',
        labelZh: '悲怜体眩晕阈值极高，安抚者/止息/震爆/电磁等纯眩晕装备效果较差',
        labelEn: 'Vote Snatchers: Wretches have very high stun threshold; avoid pure stun',
      });
    }

    const fragileSentries = strats.filter(
      (s) => s.kind === 'sentry' && s.id !== 'a-g-16-gatling-sentry'
    ).length;
    if (fragileSentries > 0) {
      combatAdjustments.push({
        key: 'sf_vote_sentry',
        labelZh: '窃票者：非加特林炮台易被粉碎者一棍拆毁',
        labelEn: 'Vote Snatchers: non-Gatling sentries crushed easily',
        delta: -fragileSentries * 3,
      });
      contextWarnings.push({
        key: 'warn_vote_sentry',
        labelZh: '除加特林哨戒炮外，其余炮台易在打出足额伤害前被粉碎者近身拆毁',
        labelEn: 'Vote Snatchers: non-Gatling sentries are easily destroyed by Crushers',
      });
    }
  }

  return { antiTankDelta, combatAdjustments, contextWarnings, contextSynergies };
}
