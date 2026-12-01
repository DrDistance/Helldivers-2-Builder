export type FrontTag = 'any' | 'terminids' | 'automatons' | 'illuminate';

export type SubfactionId =
  | 'standard'
  | 'predator_strain'
  | 'spore_burst'
  | 'rupture_strain'
  | 'caustic_strain'
  | 'noxious_strain'
  | 'jet_brigade'
  | 'incineration_corps'
  | 'cyborg_legion'
  | 'appropriators'
  | 'mindless_masses'
  | 'vote_snatchers';

export type MissionModifierId = 'dragonroach' | 'hive_lord' | 'hive_world';

export type ArmoryCategory = 'personal' | 'blindbox';

export type RoleTag =
  | 'anti-tank'
  | 'crowd-clear'
  | 'demolition'
  | 'support'
  | 'stealth'
  | 'poison';

export type SlotKey =
  | 'primary'
  | 'secondary'
  | 'throwable'
  | 'armor'
  | 'booster'
  | 'stratagem0'
  | 'stratagem1'
  | 'stratagem2'
  | 'stratagem3';

export interface Loadout {
  id: string;
  name: string;
  note?: string;
  front: FrontTag;
  subfaction?: SubfactionId;
  modifiers?: MissionModifierId[];
  tags: RoleTag[];
  primaryId: string | null;
  secondaryId: string | null;
  throwableId: string | null;
  armorId: string | null;
  stratagemIds: (string | null)[];
  boosterId: string | null;
  armoryCategory?: ArmoryCategory;
  favorite?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface WarbondProfile {
  ownedWarbondIds: string[];
  includeSuperStore: boolean;
  includeSpecial: boolean;
}

export interface PoisonPack {
  id: string;
  author: string;
  createdAt: number;
  loadouts: Loadout[];
  warbondProfile?: WarbondProfile;
  rawCode: string;
}

export interface DraftSettings {
  allowSelf: boolean;
  consumeFromPool: boolean;
  preferOwned: boolean;
  deduplicateBoosters: boolean;
}

export interface DraftPlayer {
  id: string;
  name: string;
  warbondProfile?: WarbondProfile;
}

export interface DraftAssignment {
  playerId: string;
  playerName: string;
  loadout: Loadout;
  sourcePackId: string;
  sourceLoadoutId: string;
  poolEntryId: string;
  author: string;
  isBoomerang: boolean;
  boosterConflict?: boolean;
  boosterAutoReplaced?: boolean;
  originalBoosterId?: string | null;
  unownedSlots: SlotKey[];
  revealStage: 0 | 1 | 2 | 3;
}

export interface DraftRoundHistory {
  id: string;
  timestamp: number;
  roundNumber: number;
  assignments: DraftAssignment[];
}
