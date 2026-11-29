import rawCatalog from './catalog.json';
import rawOverrides from './ratings-override.json';
import rawZh from './zh-CN.json';
import type { Lang } from '../i18n/ui';

export type RadarAxisKey =
  | 'crowdClear'
  | 'antiTank'
  | 'demolition'
  | 'control'
  | 'sustain'
  | 'mobility';

export type RadarScores = Record<RadarAxisKey, number>;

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
  baseRadar: RadarScores;
  baseChaos: number;
  radar: RadarScores;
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
  baseRadar: RadarScores;
  baseChaos: number;
  radar: RadarScores;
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

type RatingOverrideEntry = Partial<RadarScores> & { chaos?: number };
const overrides = rawOverrides as {
  weapons?: Record<string, RatingOverrideEntry>;
  stratagems?: Record<string, RatingOverrideEntry>;
};

function resolveRatings<
  T extends { id: string; capabilities: { baseRadar: RadarScores; baseChaos: number; radar?: RadarScores; chaos?: number } }
>(items: T[], overrideMap: Record<string, RatingOverrideEntry> | undefined): T[] {
  return items.map((item) => {
    const ov = overrideMap?.[item.id];
    const base = item.capabilities.baseRadar;
    const radar: RadarScores = {
      crowdClear: ov?.crowdClear ?? base.crowdClear,
      antiTank: ov?.antiTank ?? base.antiTank,
      demolition: ov?.demolition ?? base.demolition,
      control: ov?.control ?? base.control,
      sustain: ov?.sustain ?? base.sustain,
      mobility: ov?.mobility ?? base.mobility,
    };
    const chaos = ov?.chaos ?? item.capabilities.baseChaos;
    return {
      ...item,
      capabilities: {
        ...item.capabilities,
        radar,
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
