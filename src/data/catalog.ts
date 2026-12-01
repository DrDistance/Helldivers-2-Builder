import rawCatalog from './catalog.json';
import rawOverrides from './ratings-override.json';
import rawZh from './zh-CN.json';
import type { Lang } from '../i18n/ui';

export type CombatFront = 'terminids' | 'automatons' | 'illuminate';

export type RadarAxisKey =
  | 'crowdClear'
  | 'antiTank'
  | 'demolition'
  | 'control'
  | 'sustain'
  | 'selfDefense';

export type RadarScores = Record<RadarAxisKey, number>;
export type FrontRadarMap = Record<CombatFront, RadarScores>;

export interface CrowdClearSplit {
  chaffClear: number;
  mediumKill: number;
}
export type FrontCrowdSplitMap = Record<CombatFront, CrowdClearSplit>;

export interface SimBenchmark {
  enemyZh: string;
  enemyEn: string;
  shots: number | null;
  ttkS: number | null;
  noteZh: string;
  noteEn: string;
}

export type FrontSimMap = Record<CombatFront, SimBenchmark[]>;

export interface ItemSource {
  type: string;
  label: string;
  warbondId: string | null;
}

export interface WarbondItem {
  id: string;
  name: string;
  type: 'standard' | 'premium' | 'legendary' | string;
  releaseDate: string | null;
  localIcon: string;
  remoteIcon: string;
  wikiUrl: string;
}

export interface PassiveItem {
  id: string;
  name: string;
  description: string;
  effects: string[];
  localIcon: string;
  remoteIcon: string;
  wikiUrl: string;
}

export interface BoosterItem {
  id: string;
  name: string;
  description: string;
  effect: string;
  source: ItemSource;
  localIcon: string;
  remoteIcon: string;
  wikiUrl: string;
}

export interface ArmorItem {
  id: string;
  name: string;
  description: string;
  weight: 'light' | 'medium' | 'heavy' | string;
  armorRating: number;
  speed: number;
  staminaRegen: number;
  passiveId: string;
  source: ItemSource;
  localIcon: string;
  remoteIcon: string;
  wikiUrl: string;
}

export interface WeaponCapabilities {
  maxPenetration: string;
  maxDemolition: number;
  hasExplosive20Demo: boolean;
  hasAp5Direct: boolean;
  ap5ExplosiveDamage: number;
  bypassesJammer: boolean;
  antiTank: boolean;
  heavyPen: boolean;
  demolition: boolean;
  crowdControl: boolean;
  elements: string[];
  baseRadarByFront: FrontRadarMap;
  radarByFront: FrontRadarMap;
  crowdSplitByFront: FrontCrowdSplitMap;
  simBenchmarksByFront: FrontSimMap;
  baseChaos: number;
  chaos: number;
}

export interface WeaponItem {
  id: string;
  name: string;
  aliases: string[];
  description: string;
  category: 'primary' | 'secondary' | 'throwable';
  subcategory: string;
  traitIds: string[];
  source: ItemSource;
  localIcon: string;
  remoteIcon: string;
  wikiUrl: string;
  capabilities: WeaponCapabilities;
}

export interface StratagemCapabilities {
  maxPenetration: string;
  maxDemolition: number;
  hasExplosive20Demo: boolean;
  hasAp5Direct: boolean;
  ap5ExplosiveDamage: number;
  bypassesJammer: boolean;
  usesBackpack: boolean;
  isExosuit: boolean;
  isVehicle: boolean;
  antiTank: boolean;
  heavyPen: boolean;
  demolition: boolean;
  crowdControl: boolean;
  elements: string[];
  baseRadarByFront: FrontRadarMap;
  radarByFront: FrontRadarMap;
  crowdSplitByFront: FrontCrowdSplitMap;
  simBenchmarksByFront: FrontSimMap;
  baseChaos: number;
  chaos: number;
}

export type ArrowDir = 'up' | 'down' | 'left' | 'right';

export interface StratagemItem {
  id: string;
  name: string;
  aliases: string[];
  description: string;
  permitType: 'offensive' | 'defensive' | 'supply' | string;
  kind: string;
  code: ArrowDir[];
  cooldownS: number | null;
  uses: number | string | null;
  traitIds: string[];
  source: ItemSource;
  localIcon: string;
  remoteIcon: string;
  wikiUrl: string;
  capabilities: StratagemCapabilities;
}

export interface TraitItem {
  id: string;
  name: string;
  description: string;
}

export interface CatalogData {
  meta: {
    dataVersion: string;
    generatedAt: string;
    sourceUrl: string;
  };
  warbonds: WarbondItem[];
  passives: PassiveItem[];
  boosters: BoosterItem[];
  armors: ArmorItem[];
  weapons: WeaponItem[];
  stratagems: StratagemItem[];
  traits: TraitItem[];
}

interface ZhEntry {
  name: string;
  effect?: string;
  aliases?: string[];
}

type ZhMap = Record<string, Record<string, ZhEntry>>;

export type RatingOverrideEntry = {
  all?: Partial<RadarScores & CrowdClearSplit>;
  terminids?: Partial<RadarScores & CrowdClearSplit>;
  automatons?: Partial<RadarScores & CrowdClearSplit>;
  illuminate?: Partial<RadarScores & CrowdClearSplit>;
  chaos?: number;
};

export type RatingsOverrideFile = {
  weapons: Record<string, RatingOverrideEntry>;
  stratagems: Record<string, RatingOverrideEntry>;
};

const overrides = rawOverrides as RatingsOverrideFile;

const COMBAT_FRONTS: CombatFront[] = ['terminids', 'automatons', 'illuminate'];

function mergeRadar(base: RadarScores, ovAll?: Partial<RadarScores>, ovFront?: Partial<RadarScores>): RadarScores {
  return {
    crowdClear: ovFront?.crowdClear ?? ovAll?.crowdClear ?? base.crowdClear,
    antiTank: ovFront?.antiTank ?? ovAll?.antiTank ?? base.antiTank,
    demolition: ovFront?.demolition ?? ovAll?.demolition ?? base.demolition,
    control: ovFront?.control ?? ovAll?.control ?? base.control,
    sustain: ovFront?.sustain ?? ovAll?.sustain ?? base.sustain,
    selfDefense: ovFront?.selfDefense ?? ovAll?.selfDefense ?? base.selfDefense,
  };
}

function clamp10(v: number): number {
  return Math.round(Math.max(0, Math.min(10, v)) * 10) / 10;
}

function deriveCrowdSplit(
  radar: RadarScores,
  maxPenetration: string,
  ovAll?: Partial<RadarScores & CrowdClearSplit>,
  ovFront?: Partial<RadarScores & CrowdClearSplit>
): CrowdClearSplit {
  const cc = radar.crowdClear;
  const isLight = maxPenetration === 'unarmored' || maxPenetration === 'very_light' || maxPenetration === 'light';
  const defaultChaff = isLight ? clamp10(cc * 1.06) : clamp10(cc * 0.96);
  const defaultMedium = isLight ? clamp10(cc * 0.84) : clamp10(Math.max(cc * 1.04, radar.antiTank * 0.85));
  return {
    chaffClear: ovFront?.chaffClear ?? ovAll?.chaffClear ?? defaultChaff,
    mediumKill: ovFront?.mediumKill ?? ovAll?.mediumKill ?? defaultMedium,
  };
}

function resolveRatings<
  T extends {
    id: string;
    capabilities: {
      maxPenetration: string;
      baseRadarByFront: FrontRadarMap;
      baseChaos: number;
      radarByFront?: FrontRadarMap;
      crowdSplitByFront?: FrontCrowdSplitMap;
      chaos?: number;
    };
  }
>(items: T[], overrideMap: Record<string, RatingOverrideEntry> | undefined): T[] {
  return items.map((item) => {
    const ov = overrideMap?.[item.id];
    const base = item.capabilities.baseRadarByFront;
    const radarByFront = {} as FrontRadarMap;
    const crowdSplitByFront = {} as FrontCrowdSplitMap;
    for (const f of COMBAT_FRONTS) {
      const merged = mergeRadar(base[f], ov?.all, ov?.[f]);
      radarByFront[f] = merged;
      crowdSplitByFront[f] = deriveCrowdSplit(merged, item.capabilities.maxPenetration, ov?.all, ov?.[f]);
    }
    const chaos = ov?.chaos ?? item.capabilities.baseChaos;
    return {
      ...item,
      capabilities: {
        ...item.capabilities,
        radarByFront,
        crowdSplitByFront,
        chaos,
      },
    };
  });
}

const baseCatalog = rawCatalog as unknown as CatalogData;
export const catalog: CatalogData = {
  ...baseCatalog,
  weapons: resolveRatings(baseCatalog.weapons, overrides.weapons),
  stratagems: resolveRatings(baseCatalog.stratagems, overrides.stratagems),
};
const zhMap = rawZh as ZhMap;

export type CollectionKey =
  | 'warbonds'
  | 'passives'
  | 'boosters'
  | 'armors'
  | 'weapons'
  | 'stratagems'
  | 'traits';

export const warbondById = new Map(catalog.warbonds.map((x) => [x.id, x]));
export const passiveById = new Map(catalog.passives.map((x) => [x.id, x]));
export const boosterById = new Map(catalog.boosters.map((x) => [x.id, x]));
export const armorById = new Map(catalog.armors.map((x) => [x.id, x]));
export const weaponById = new Map(catalog.weapons.map((x) => [x.id, x]));
export const stratagemById = new Map(catalog.stratagems.map((x) => [x.id, x]));
export const traitById = new Map(catalog.traits.map((x) => [x.id, x]));

let ratingsVersion = 0;
let currentOverrides: RatingsOverrideFile = overrides;
const ratingListeners = new Set<() => void>();

export function getRatingsVersion(): number {
  return ratingsVersion;
}

export function getCurrentRatingOverrides(): RatingsOverrideFile {
  return currentOverrides;
}

export function subscribeRatingsChange(listener: () => void): () => void {
  ratingListeners.add(listener);
  return () => {
    ratingListeners.delete(listener);
  };
}

function patchCollectionInPlace<
  T extends {
    id: string;
    capabilities: {
      maxPenetration: string;
      baseRadarByFront: FrontRadarMap;
      baseChaos: number;
      radarByFront: FrontRadarMap;
      crowdSplitByFront: FrontCrowdSplitMap;
      chaos: number;
    };
  }
>(items: T[], overrideMap: Record<string, RatingOverrideEntry> | undefined) {
  for (const item of items) {
    const ov = overrideMap?.[item.id];
    const base = item.capabilities.baseRadarByFront;
    const radarByFront = {} as FrontRadarMap;
    const crowdSplitByFront = {} as FrontCrowdSplitMap;
    for (const f of COMBAT_FRONTS) {
      const merged = mergeRadar(base[f], ov?.all, ov?.[f]);
      radarByFront[f] = merged;
      crowdSplitByFront[f] = deriveCrowdSplit(
        merged,
        item.capabilities.maxPenetration,
        ov?.all,
        ov?.[f]
      );
    }
    item.capabilities.radarByFront = radarByFront;
    item.capabilities.crowdSplitByFront = crowdSplitByFront;
    item.capabilities.chaos = ov?.chaos ?? item.capabilities.baseChaos;
  }
}

export function applyLiveRatingOverrides(next: RatingsOverrideFile): number {
  currentOverrides = next;
  patchCollectionInPlace(catalog.weapons, next.weapons);
  patchCollectionInPlace(catalog.stratagems, next.stratagems);
  ratingsVersion += 1;
  for (const fn of ratingListeners) {
    fn();
  }
  return ratingsVersion;
}

if (import.meta.hot) {
  import.meta.hot.accept('./ratings-override.json', (mod) => {
    if (mod?.default) {
      applyLiveRatingOverrides(mod.default as RatingsOverrideFile);
    }
  });
}

export const primaryWeapons = catalog.weapons.filter((w) => w.category === 'primary');
export const secondaryWeapons = catalog.weapons.filter((w) => w.category === 'secondary');
export const throwableWeapons = catalog.weapons.filter((w) => w.category === 'throwable');

export function getIconUrl(localIcon: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = localIcon.startsWith('/') ? localIcon.slice(1) : localIcon;
  return `${normalizedBase}${normalizedPath}`;
}

export function getItemName(
  collection: CollectionKey,
  item: { id: string; name: string },
  lang: Lang
): string {
  if (lang === 'zh') {
    return zhMap[collection]?.[item.id]?.name || item.name;
  }
  return item.name;
}

export function getItemSubName(
  collection: CollectionKey,
  item: { id: string; name: string },
  lang: Lang
): string | null {
  if (lang === 'zh') {
    const zhName = zhMap[collection]?.[item.id]?.name;
    if (zhName && zhName !== item.name) {
      return item.name;
    }
  }
  return null;
}

export function getItemEffect(
  collection: 'passives' | 'boosters',
  item: { id: string; description?: string; effect?: string; effects?: string[] },
  lang: Lang
): string {
  if (lang === 'zh') {
    const zhEffect = zhMap[collection]?.[item.id]?.effect;
    if (zhEffect) return zhEffect;
  }
  if ('effect' in item && item.effect) return item.effect;
  if ('effects' in item && item.effects?.length) return item.effects.join('\n');
  return item.description || '';
}

export function matchesArmorQuery(armor: ArmorItem, query: string): boolean {
  if (matchesQuery('armors', armor, query)) return true;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const passive = passiveById.get(armor.passiveId);
  if (!passive) return false;
  if (matchesQuery('passives', passive, query)) return true;
  const zhEffect = zhMap.passives?.[passive.id]?.effect || '';
  const enEffect = passive.effects?.join(' ') || passive.description || '';
  return zhEffect.toLowerCase().includes(q) || enEffect.toLowerCase().includes(q);
}

export function matchesQuery(
  collection: CollectionKey,
  item: { id: string; name: string; aliases?: string[] },
  query: string
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const zh = zhMap[collection]?.[item.id];
  const candidates = [
    item.id,
    item.name,
    ...(item.aliases || []),
    zh?.name || '',
    ...(zh?.aliases || []),
  ];
  return candidates.some((c) => c.toLowerCase().includes(q));
}
