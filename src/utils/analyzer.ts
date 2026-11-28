import { armorById, passiveById, stratagemById, weaponById } from '../data/catalog';
import type { Loadout } from '../types/loadout';

export type WarningCode =
  | 'duplicate_stratagem'
  | 'multiple_exosuits'
  | 'backpack_conflict'
  | 'no_anti_tank'
  | 'no_demolition'
  | 'incomplete';

export type SynergyCode =
  | 'fire_resistant'
  | 'arc_resistant'
  | 'gas_resistant'
  | 'grenade_kit'
  | 'melee_physique';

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
}

export function analyzeLoadout(loadout: Loadout): LoadoutAnalysis {
  const primary = loadout.primaryId ? weaponById.get(loadout.primaryId) : undefined;
  const secondary = loadout.secondaryId ? weaponById.get(loadout.secondaryId) : undefined;
  const throwable = loadout.throwableId ? weaponById.get(loadout.throwableId) : undefined;
  const armor = loadout.armorId ? armorById.get(loadout.armorId) : undefined;
  const passive = armor?.passiveId ? passiveById.get(armor.passiveId) : undefined;

  const strats = loadout.stratagemIds
    .map((id) => (id ? stratagemById.get(id) : undefined))
    .filter((s): s is NonNullable<typeof s> => Boolean(s));

  const weapons = [primary, secondary, throwable].filter(
    (w): w is NonNullable<typeof w> => Boolean(w)
  );

  const hasAntiTank =
    weapons.some((w) => w.capabilities.antiTank) ||
    strats.some((s) => s.capabilities.antiTank);
  const hasHeavyPen =
    hasAntiTank ||
    weapons.some((w) => w.capabilities.heavyPen) ||
    strats.some((s) => s.capabilities.heavyPen);
  const hasDemolition =
    weapons.some((w) => w.capabilities.demolition) ||
    strats.some((s) => s.capabilities.demolition);
  const hasCrowdControl =
    weapons.some((w) => w.capabilities.crowdControl) ||
    strats.some((s) => s.capabilities.crowdControl);

  const elementSet = new Set<string>();
  for (const w of weapons) {
    for (const el of w.capabilities.elements) elementSet.add(el);
  }
  for (const s of strats) {
    for (const el of s.capabilities.elements) elementSet.add(el);
  }

  const warnings: WarningCode[] = [];
  const stratIds = loadout.stratagemIds.filter((id): id is string => Boolean(id));
  if (new Set(stratIds).size < stratIds.length) {
    warnings.push('duplicate_stratagem');
  }
  const exosuitCount = strats.filter((s) => s.capabilities.isExosuit).length;
  if (exosuitCount > 1) {
    warnings.push('multiple_exosuits');
  }
  const backpackCount = strats.filter((s) => s.capabilities.usesBackpack).length;
  if (backpackCount > 1) {
    warnings.push('backpack_conflict');
  }
  if (!hasAntiTank) {
    warnings.push('no_anti_tank');
  }
  if (!hasDemolition) {
    warnings.push('no_demolition');
  }
  if (!primary || !secondary || !throwable || !armor || strats.length < 4) {
    warnings.push('incomplete');
  }

  const synergies: SynergyCode[] = [];
  const pid = passive?.id || '';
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

  let toxicity = 0;
  if (!hasAntiTank) toxicity += 30;
  if (!hasDemolition) toxicity += 20;
  if (backpackCount > 1) toxicity += 20;
  if (exosuitCount > 1) toxicity += 15;
  if (elementSet.has('fire') && pid !== 'inflammable' && pid !== 'acclimated') toxicity += 10;
  if (elementSet.has('arc') && pid !== 'electrical-conduit' && pid !== 'acclimated') toxicity += 10;
  if (elementSet.has('gas') && pid !== 'advanced-filtration' && pid !== 'acclimated') toxicity += 10;
  toxicity = Math.max(0, Math.min(100, toxicity - synergies.length * 10));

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
    toxicityScore: toxicity,
  };
}
