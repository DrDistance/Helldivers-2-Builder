import { catalog } from '../data/catalog';
import type { Lang } from '../i18n/ui';
import type {
  ArmoryCategory,
  DraftPlayer,
  DraftRoundHistory,
  DraftSettings,
  Loadout,
  PoisonPack,
  WarbondProfile,
} from '../types/loadout';

const KEYS = {
  lang: 'hd2_lang_v1',
  armory: 'hd2_armory_v1',
  warbondProfile: 'hd2_warbond_profile_v1',
  authorName: 'hd2_author_name_v1',
  outgoingPack: 'hd2_outgoing_pack_v1',
  cauldron: 'hd2_cauldron_v1',
  analyzerConfig: 'hd2_analyzer_config_v1',
  draft: 'hd2_builder_draft_v1',
  pickerOwnedOnly: 'hd2_picker_owned_only_v1',
} as const;

export function loadDraftLoadout(): Loadout | null {
  try {
    const raw = localStorage.getItem(KEYS.draft);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.stratagemIds)) return null;
    return parsed as Loadout;
  } catch {
    return null;
  }
}

export function saveDraftLoadout(loadout: Loadout): void {
  try {
    localStorage.setItem(KEYS.draft, JSON.stringify(loadout));
  } catch {
    // ignore
  }
}

export function loadPickerOwnedOnly(): boolean {
  try {
    return localStorage.getItem(KEYS.pickerOwnedOnly) === '1';
  } catch {
    return false;
  }
}

export function savePickerOwnedOnly(v: boolean): void {
  try {
    localStorage.setItem(KEYS.pickerOwnedOnly, v ? '1' : '0');
  } catch {
    // ignore
  }
}

export type AnalyzerPresetId = 'standard' | 'chaos_fun' | 'pure_prison' | 'custom';

export interface AnalyzerConfig {
  presetId: AnalyzerPresetId;
  weightNoAntiTank: number;
  weightNoDemolition: number;
  weightLowCrowdClear: number;
  weightSlotConflict: number;
  weightElementRisk: number;
  weightChaosIntoToxicity: number;
  chaosStampThreshold: number;
}

export const ANALYZER_PRESETS: Record<Exclude<AnalyzerPresetId, 'custom'>, AnalyzerConfig> = {
  standard: {
    presetId: 'standard',
    weightNoAntiTank: 28,
    weightNoDemolition: 20,
    weightLowCrowdClear: 16,
    weightSlotConflict: 18,
    weightElementRisk: 10,
    weightChaosIntoToxicity: 0.35,
    chaosStampThreshold: 65,
  },
  chaos_fun: {
    presetId: 'chaos_fun',
    weightNoAntiTank: 22,
    weightNoDemolition: 16,
    weightLowCrowdClear: 12,
    weightSlotConflict: 14,
    weightElementRisk: 4,
    weightChaosIntoToxicity: 0.1,
    chaosStampThreshold: 55,
  },
  pure_prison: {
    presetId: 'pure_prison',
    weightNoAntiTank: 34,
    weightNoDemolition: 24,
    weightLowCrowdClear: 22,
    weightSlotConflict: 24,
    weightElementRisk: 12,
    weightChaosIntoToxicity: 0.5,
    chaosStampThreshold: 75,
  },
};

export function getDefaultAnalyzerConfig(): AnalyzerConfig {
  return { ...ANALYZER_PRESETS.standard };
}

export function loadAnalyzerConfig(): AnalyzerConfig {
  try {
    const raw = localStorage.getItem(KEYS.analyzerConfig);
    if (!raw) return getDefaultAnalyzerConfig();
    const parsed = JSON.parse(raw);
    const def = getDefaultAnalyzerConfig();
    return {
      presetId:
        parsed?.presetId === 'chaos_fun' ||
        parsed?.presetId === 'pure_prison' ||
        parsed?.presetId === 'custom'
          ? parsed.presetId
          : 'standard',
      weightNoAntiTank: Number(parsed?.weightNoAntiTank ?? def.weightNoAntiTank),
      weightNoDemolition: Number(parsed?.weightNoDemolition ?? def.weightNoDemolition),
      weightLowCrowdClear: Number(parsed?.weightLowCrowdClear ?? def.weightLowCrowdClear),
      weightSlotConflict: Number(parsed?.weightSlotConflict ?? def.weightSlotConflict),
      weightElementRisk: Number(parsed?.weightElementRisk ?? def.weightElementRisk),
      weightChaosIntoToxicity: Number(parsed?.weightChaosIntoToxicity ?? def.weightChaosIntoToxicity),
      chaosStampThreshold: Number(parsed?.chaosStampThreshold ?? def.chaosStampThreshold),
    };
  } catch {
    return getDefaultAnalyzerConfig();
  }
}

export function saveAnalyzerConfig(cfg: AnalyzerConfig): void {
  try {
    localStorage.setItem(KEYS.analyzerConfig, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

export function createAllUnlockedProfile(): WarbondProfile {
  return {
    ownedWarbondIds: catalog.warbonds.map((w) => w.id),
    includeSuperStore: true,
    includeSpecial: true,
  };
}

export function isItemUnlocked(
  source: { type?: string; warbondId?: string | null } | undefined,
  profile: WarbondProfile
): boolean {
  if (!source) return true;
  if (source.type === 'default' || source.type === 'requisition') return true;
  if (source.type === 'warbond' && source.warbondId) {
    return profile.ownedWarbondIds.includes(source.warbondId);
  }
  if (source.type === 'superstore') {
    return profile.includeSuperStore;
  }
  return profile.includeSpecial;
}

export function loadLang(): Lang {
  try {
    const v = localStorage.getItem(KEYS.lang);
    return v === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
}

export function saveLang(lang: Lang): void {
  try {
    localStorage.setItem(KEYS.lang, lang);
  } catch {
    // ignore storage quota errors
  }
}

export function getArmoryCategory(item: Loadout): ArmoryCategory {
  return item.armoryCategory === 'blindbox' ? 'blindbox' : 'personal';
}

export function loadArmory(): Loadout[] {
  try {
    const raw = localStorage.getItem(KEYS.armory);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item: Loadout) => ({
      ...item,
      armoryCategory: getArmoryCategory(item),
    }));
  } catch {
    return [];
  }
}

export function saveArmory(list: Loadout[]): void {
  try {
    localStorage.setItem(KEYS.armory, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export function loadWarbondProfile(): WarbondProfile {
  try {
    const raw = localStorage.getItem(KEYS.warbondProfile);
    if (!raw) return createAllUnlockedProfile();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed?.ownedWarbondIds)) {
      return {
        ownedWarbondIds: parsed.ownedWarbondIds,
        includeSuperStore: Boolean(parsed.includeSuperStore ?? true),
        includeSpecial: Boolean(parsed.includeSpecial ?? true),
      };
    }
  } catch {
    // ignore
  }
  return createAllUnlockedProfile();
}

export function saveWarbondProfile(profile: WarbondProfile): void {
  try {
    localStorage.setItem(KEYS.warbondProfile, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export function loadAuthorName(): string {
  try {
    return localStorage.getItem(KEYS.authorName) || 'Helldiver';
  } catch {
    return 'Helldiver';
  }
}

export function saveAuthorName(name: string): void {
  try {
    localStorage.setItem(KEYS.authorName, name);
  } catch {
    // ignore
  }
}

export function loadOutgoingPack(): Loadout[] {
  try {
    const raw = localStorage.getItem(KEYS.outgoingPack);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOutgoingPack(list: Loadout[]): void {
  try {
    localStorage.setItem(KEYS.outgoingPack, JSON.stringify(list));
  } catch {
    // ignore
  }
}

export interface CauldronPersistState {
  packs: PoisonPack[];
  consumedEntryIds: string[];
  players: DraftPlayer[];
  settings: DraftSettings;
  history: DraftRoundHistory[];
}

export function getDefaultCauldronState(): CauldronPersistState {
  return {
    packs: [],
    consumedEntryIds: [],
    players: [
      { id: 'p1', name: '玩家 1' },
      { id: 'p2', name: '玩家 2' },
    ],
    settings: {
      allowSelf: true,
      consumeFromPool: true,
      preferOwned: true,
      deduplicateBoosters: true,
    },
    history: [],
  };
}

export function loadCauldronState(): CauldronPersistState {
  try {
    const raw = localStorage.getItem(KEYS.cauldron);
    if (!raw) return getDefaultCauldronState();
    const parsed = JSON.parse(raw);
    return {
      packs: Array.isArray(parsed?.packs) ? parsed.packs : [],
      consumedEntryIds: Array.isArray(parsed?.consumedEntryIds) ? parsed.consumedEntryIds : [],
      players: Array.isArray(parsed?.players) && parsed.players.length > 0 ? parsed.players : getDefaultCauldronState().players,
      settings: {
        allowSelf: Boolean(parsed?.settings?.allowSelf ?? true),
        consumeFromPool: Boolean(parsed?.settings?.consumeFromPool ?? true),
        preferOwned: Boolean(parsed?.settings?.preferOwned ?? true),
        deduplicateBoosters: Boolean(parsed?.settings?.deduplicateBoosters ?? true),
      },
      history: Array.isArray(parsed?.history) ? parsed.history : [],
    };
  } catch {
    return getDefaultCauldronState();
  }
}

export function saveCauldronState(state: CauldronPersistState): void {
  try {
    localStorage.setItem(KEYS.cauldron, JSON.stringify(state));
  } catch {
    // ignore
  }
}
