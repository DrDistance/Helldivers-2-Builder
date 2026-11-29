import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Dices,
  Download,
  Eye,
  Flame,
  Hammer,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Skull,
  Star,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type {
  ArmoryCategory,
  DraftAssignment,
  DraftPlayer,
  Loadout,
  PoisonPack,
  SlotKey,
  WarbondProfile,
} from '../types/loadout';
import {
  getArmoryCategory,
  createAllUnlockedProfile,
  type AnalyzerConfig,
  type CauldronPersistState,
} from '../utils/storage';
import {
  decodePoisonPack,
  encodePoisonPack,
  extractPoisonCodes,
  formatChatFriendlyCode,
} from '../utils/codec';
import { buildPoolEntries, runPoisonDraft } from '../utils/draftEngine';
import { exportLoadoutCardPng } from '../utils/exportCard';
import { getUnownedSlots, randomizeLoadout, rollSingleReplacementSlot } from '../utils/randomizer';
import { LoadoutAnalyzerPanel } from '../components/LoadoutAnalyzerPanel';
import { LoadoutCardCompact } from '../components/LoadoutCardCompact';

interface PoisonDraftViewProps {
  lang: Lang;
  authorName: string;
  onChangeAuthorName: (name: string) => void;
  warbondProfile: WarbondProfile;
  outgoingPack: Loadout[];
  onChangeOutgoingPack: (next: Loadout[]) => void;
  armory: Loadout[];
  cauldron: CauldronPersistState;
  onChangeCauldron: (next: CauldronPersistState) => void;
  onGoToBuilder: () => void;
  onSaveLoadoutToArmory: (loadout: Loadout, targetCategory: ArmoryCategory) => void;
  onToast: (msg: string) => void;
  analyzerConfig?: AnalyzerConfig;
}

export function PoisonDraftView({
  lang,
  authorName,
  onChangeAuthorName,
  warbondProfile,
  outgoingPack,
  onChangeOutgoingPack,
  armory,
  cauldron,
  onChangeCauldron,
  onGoToBuilder,
  onSaveLoadoutToArmory,
  onToast,
  analyzerConfig,
}: PoisonDraftViewProps) {
  const t = UI_TEXT[lang];
  const [subTab, setSubTab] = useState<'pack' | 'cauldron'>('cauldron');
  const [includeWarbond, setIncludeWarbond] = useState(true);
  const [chatFriendly, setChatFriendly] = useState(true);
  const [showArmoryPicker, setShowArmoryPicker] = useState(false);
  const [pickerCategory, setPickerCategory] = useState<ArmoryCategory>('blindbox');

  const blindboxArmory = useMemo(
    () => armory.filter((x) => getArmoryCategory(x) === 'blindbox'),
    [armory]
  );
  const personalArmory = useMemo(
    () => armory.filter((x) => getArmoryCategory(x) === 'personal'),
    [armory]
  );

  const [pasteInput, setPasteInput] = useState('');
  const [currentAssignments, setCurrentAssignments] = useState<DraftAssignment[]>([]);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [fallbackBanner, setFallbackBanner] = useState(false);

  const availablePool = useMemo(
    () =>
      buildPoolEntries(
        cauldron.packs,
        cauldron.consumedEntryIds,
        cauldron.settings.consumeFromPool
      ),
    [cauldron.packs, cauldron.consumedEntryIds, cauldron.settings.consumeFromPool]
  );

  const totalPoolCount = useMemo(
    () => cauldron.packs.reduce((sum, p) => sum + p.loadouts.length, 0),
    [cauldron.packs]
  );

  const boomerangStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const round of cauldron.history) {
      for (const a of round.assignments) {
        if (a.isBoomerang) {
          counts.set(a.playerName, (counts.get(a.playerName) || 0) + 1);
        }
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [cauldron.history]);

  const handleAddRandomToOutgoing = () => {
    const blank: Loadout = {
      id: `poison-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: lang === 'zh' ? `神秘盲盒 #${outgoingPack.length + 1}` : `Mystery Box #${outgoingPack.length + 1}`,
      note: '',
      front: 'any',
      tags: ['poison'],
      primaryId: null,
      secondaryId: null,
      throwableId: null,
      armorId: null,
      stratagemIds: [null, null, null, null],
      boosterId: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    const rolled = randomizeLoadout(blank, new Set(), createAllUnlockedProfile(), true);
    onChangeOutgoingPack([...outgoingPack, rolled]);
  };

  const handleSealAndCopy = async () => {
    if (outgoingPack.length === 0) return;
    const code = encodePoisonPack(
      authorName,
      outgoingPack,
      includeWarbond ? warbondProfile : undefined
    );
    const output = chatFriendly
      ? formatChatFriendlyCode(authorName, outgoingPack.length, code, lang)
      : code;
    await navigator.clipboard.writeText(output);
    onToast(t.common.copied);
  };

  const handlePushLocalToCauldron = () => {
    if (outgoingPack.length === 0) return;
    const code = encodePoisonPack(
      authorName,
      outgoingPack,
      includeWarbond ? warbondProfile : undefined
    );
    const res = decodePoisonPack(code);
    if (!res.ok) return;
    addPacksToCauldron([res.pack]);
    setSubTab('cauldron');
    onToast(`${res.pack.author} (${res.pack.loadouts.length}) → Cauldron`);
  };

  const addPacksToCauldron = (newPacks: PoisonPack[]) => {
    const existingPlayers = [...cauldron.players];
    for (const pack of newPacks) {
      const idx = existingPlayers.findIndex(
        (p) => p.name.trim().toLowerCase() === pack.author.trim().toLowerCase()
      );
      if (idx >= 0) {
        if (pack.warbondProfile) {
          existingPlayers[idx] = { ...existingPlayers[idx], warbondProfile: pack.warbondProfile };
        }
      } else if (existingPlayers.length < 4) {
        existingPlayers.push({
          id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: pack.author,
          warbondProfile: pack.warbondProfile,
        });
      }
    }
    onChangeCauldron({
      ...cauldron,
      packs: [...cauldron.packs, ...newPacks],
      players: existingPlayers,
    });
  };

  const handleParsePaste = () => {
    const codes = extractPoisonCodes(pasteInput);
    if (codes.length === 0) {
      onToast(t.builder.invalidCode);
      return;
    }
    const decoded: PoisonPack[] = [];
    let unknownTotal = 0;
    for (const c of codes) {
      const res = decodePoisonPack(c);
      if (res.ok) {
        decoded.push(res.pack);
        unknownTotal += res.unknownCount;
      }
    }
    if (decoded.length === 0) {
      onToast(t.builder.invalidCode);
      return;
    }
    addPacksToCauldron(decoded);
    setPasteInput('');
    onToast(
      unknownTotal > 0
        ? `(${unknownTotal}) ${t.common.unknownItemsWarning}`
        : lang === 'zh'
          ? `成功解析 ${decoded.length} 个加密毒包！`
          : `Parsed ${decoded.length} sealed poison pack(s)!`
    );
  };

  const handleLaunchDraft = () => {
    const res = runPoisonDraft({
      players: cauldron.players,
      poolEntries: availablePool,
      settings: cauldron.settings,
    });

    if (!res.ok) {
      onToast(t.poison.insufficientPool);
      return;
    }

    setFallbackBanner(res.fellBackToAllowSelf);
    setIsDecrypting(true);
    setCurrentAssignments(res.assignments);

    const newConsumed = cauldron.settings.consumeFromPool
      ? [...cauldron.consumedEntryIds, ...res.assignments.map((a) => a.poolEntryId)]
      : cauldron.consumedEntryIds;

    const round = {
      id: `rnd-${Date.now()}`,
      timestamp: Date.now(),
      roundNumber: cauldron.history.length + 1,
      assignments: res.assignments,
    };

    onChangeCauldron({
      ...cauldron,
      consumedEntryIds: newConsumed,
      history: [round, ...cauldron.history].slice(0, 20),
    });

    setTimeout(() => setIsDecrypting(false), 1100);
  };

  const setAllStage = (stage: 1 | 2 | 3) => {
    setCurrentAssignments((prev) =>
      prev.map((a) => ({ ...a, revealStage: Math.max(a.revealStage, stage) as 1 | 2 | 3 }))
    );
  };

  const advanceCardStage = (playerId: string) => {
    setCurrentAssignments((prev) =>
      prev.map((a) =>
        a.playerId === playerId && a.revealStage < 3
          ? { ...a, revealStage: (a.revealStage + 1) as 1 | 2 | 3 }
          : a
      )
    );
  };

  const handleReplaceUnownedSlot = (playerId: string, slot: SlotKey) => {
    const player = cauldron.players.find((p) => p.id === playerId);
    const profile = player?.warbondProfile || createAllUnlockedProfile();
    setCurrentAssignments((prev) =>
      prev.map((a) => {
        if (a.playerId !== playerId) return a;
        const nextLoadout = rollSingleReplacementSlot(slot, a.loadout, profile);
        return {
          ...a,
          loadout: nextLoadout,
          unownedSlots: getUnownedSlots(nextLoadout, profile),
        };
      })
    );
  };

  const handleRerollPlayer = (playerId: string) => {
    const player = cauldron.players.find((p) => p.id === playerId);
    if (!player) return;
    const res = runPoisonDraft({
      players: [player],
      poolEntries: availablePool,
      settings: cauldron.settings,
    });
    if (!res.ok) {
      onToast(t.poison.insufficientPool);
      return;
    }
    const replacement = { ...res.assignments[0], revealStage: 2 as const };
    setCurrentAssignments((prev) =>
      prev.map((a) => (a.playerId === playerId ? replacement : a))
    );
    if (cauldron.settings.consumeFromPool) {
      onChangeCauldron({
        ...cauldron,
        consumedEntryIds: [...cauldron.consumedEntryIds, replacement.poolEntryId],
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('cauldron')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded font-tactical font-semibold text-sm cursor-pointer border ${
            subTab === 'cauldron'
              ? 'bg-[#FF5533] border-[#FF5533] text-white'
              : 'bg-[#13181F] border-[#2A3442] text-gray-300 hover:text-white'
          }`}
        >
          <Flame className="w-4 h-4" />
          {t.poison.cauldronTab}
          {totalPoolCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-black/30 text-xs font-mono-tech">
              {availablePool.length}/{totalPoolCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubTab('pack')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded font-tactical font-semibold text-sm cursor-pointer border ${
            subTab === 'pack'
              ? 'bg-[#FFE800] border-[#FFE800] text-[#0B0E11]'
              : 'bg-[#13181F] border-[#2A3442] text-gray-300 hover:text-white'
          }`}
        >
          <Skull className="w-4 h-4" />
          {t.poison.packTab}
          {outgoingPack.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-black/20 text-xs font-mono-tech">
              {outgoingPack.length}
            </span>
          )}
        </button>
      </div>

      {/* SUB-TAB A: PACK & SEAL */}
      {subTab === 'pack' && (
        <div className="space-y-4">
          <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-xs text-gray-400 mb-1">
                  {t.poison.authorLabel}
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => onChangeAuthorName(e.target.value)}
                  placeholder={t.poison.authorPlaceholder}
                  className="w-full px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] focus:border-[#FFE800] outline-none text-sm text-white"
                />
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeWarbond}
                  onChange={(e) => setIncludeWarbond(e.target.checked)}
                  className="accent-[#FFE800]"
                />
                {t.poison.includeWarbondLabel}
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={onGoToBuilder}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FFE800] text-xs text-gray-200 cursor-pointer"
              >
                <Hammer className="w-3.5 h-3.5 text-[#FFE800]" />
                {t.poison.newInBuilder}
              </button>
              <button
                type="button"
                onClick={() => setShowArmoryPicker((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FFE800] text-xs text-gray-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#38BDF8]" />
                {t.poison.importFromArmory} ({armory.length})
              </button>
              <button
                type="button"
                onClick={handleAddRandomToOutgoing}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FF5533] text-xs text-gray-200 cursor-pointer"
              >
                <Dices className="w-3.5 h-3.5 text-[#FF5533]" />
                {t.poison.addRandomPoison}
              </button>
              {blindboxArmory.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const picked = [...blindboxArmory]
                      .sort(() => Math.random() - 0.5)
                      .slice(0, 3)
                      .map((item, idx) => ({
                        ...item,
                        id: `poison-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                      }));
                    onChangeOutgoingPack([...outgoingPack, ...picked]);
                    onToast(`${picked.length} ${t.builder.addedToPoisonMsg}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#FF5533]/15 border border-[#FF5533]/60 text-xs text-[#FFE800] cursor-pointer"
                >
                  <Skull className="w-3.5 h-3.5" />
                  {t.poison.addRandomFromVault}
                </button>
              )}
            </div>

            {showArmoryPicker && (
              <div className="p-3 rounded bg-[#0B0E11] border border-[#2A3442] space-y-2 max-h-64 overflow-y-auto">
                <div className="flex items-center gap-2 pb-1.5 border-b border-[#1B222C]">
                  <button
                    type="button"
                    onClick={() => setPickerCategory('blindbox')}
                    className={`px-2.5 py-1 rounded text-xs cursor-pointer border ${
                      pickerCategory === 'blindbox'
                        ? 'bg-[#FF5533] border-[#FF5533] text-white font-semibold'
                        : 'bg-[#13181F] border-[#2A3442] text-gray-300'
                    }`}
                  >
                    ☣️ {t.poison.importBlindboxFirst} ({blindboxArmory.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPickerCategory('personal')}
                    className={`px-2.5 py-1 rounded text-xs cursor-pointer border ${
                      pickerCategory === 'personal'
                        ? 'bg-[#FFE800] border-[#FFE800] text-[#0B0E11] font-semibold'
                        : 'bg-[#13181F] border-[#2A3442] text-gray-300'
                    }`}
                  >
                    🛡️ {t.poison.importPersonalTab} ({personalArmory.length})
                  </button>
                </div>

                {(pickerCategory === 'blindbox' ? blindboxArmory : personalArmory).length === 0 ? (
                  <p className="text-xs text-gray-400">
                    {pickerCategory === 'blindbox' ? t.armory.emptyBlindbox : t.armory.emptyPersonal}
                  </p>
                ) : (
                  (pickerCategory === 'blindbox' ? blindboxArmory : personalArmory).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-1.5 border-b border-[#1B222C] last:border-0"
                    >
                      <span className="text-xs text-white truncate">{item.name}</span>
                      <button
                        type="button"
                        onClick={() => {
                          onChangeOutgoingPack([
                            ...outgoingPack,
                            {
                              ...item,
                              id: `poison-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            },
                          ]);
                          onToast(t.builder.addedToPoisonMsg);
                        }}
                        className="px-2 py-1 rounded bg-[#FFE800] text-[#0B0E11] text-xs font-semibold cursor-pointer shrink-0"
                      >
                        + {t.armory.addToPoison}
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {outgoingPack.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#2A3442] bg-[#13181F]/60 p-8 text-center text-sm text-gray-400">
              {t.poison.emptyPack}
            </div>
          ) : (
            <div className="space-y-3">
              {outgoingPack.map((item, idx) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3"
                >
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) => {
                        const next = [...outgoingPack];
                        next[idx] = { ...item, name: e.target.value };
                        onChangeOutgoingPack(next);
                      }}
                      placeholder={t.poison.codenamePlaceholder}
                      className="flex-1 px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-sm font-semibold text-[#FFE800]"
                    />
                    <input
                      type="text"
                      value={item.note || ''}
                      onChange={(e) => {
                        const next = [...outgoingPack];
                        next[idx] = { ...item, note: e.target.value };
                        onChangeOutgoingPack(next);
                      }}
                      placeholder={t.poison.tauntPlaceholder}
                      className="flex-1 px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200"
                    />
                    <button
                      type="button"
                      onClick={() => onSaveLoadoutToArmory(item, 'blindbox')}
                      className="px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FF5533] text-xs text-amber-200 cursor-pointer shrink-0"
                    >
                      ☣️ {t.poison.saveItemToBlindbox}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeOutgoingPack(outgoingPack.filter((_, i) => i !== idx))
                      }
                      className="p-2 rounded text-gray-400 hover:text-red-400 cursor-pointer self-end sm:self-auto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <LoadoutCardCompact loadout={item} lang={lang} />
                </div>
              ))}

              <div className="rounded-lg border border-[#FFE800]/50 bg-[#13181F] p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chatFriendly}
                    onChange={(e) => setChatFriendly(e.target.checked)}
                    className="accent-[#FFE800]"
                  />
                  {t.poison.chatFriendly}
                </label>

                <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={handleSealAndCopy}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#FFE800] hover:bg-[#ffd500] text-[#0B0E11] font-bold text-sm cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                    {t.poison.generateAndCopy}
                  </button>
                  <button
                    type="button"
                    onClick={handlePushLocalToCauldron}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#FF5533] hover:bg-[#ff401a] text-white font-bold text-sm cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    {t.poison.pushToCauldron}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB B: HOST CAULDRON */}
      {subTab === 'cauldron' && (
        <div className="space-y-4">
          {/* 1. Paste & Pool Status */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-2.5">
              <label className="block text-xs font-medium text-gray-300">
                {t.poison.pasteLabel}
              </label>
              <textarea
                rows={3}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder={t.poison.pastePlaceholder}
                className="w-full px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] focus:border-[#FFE800] outline-none text-xs font-mono-tech text-gray-200"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleParsePaste}
                  className="px-3.5 py-2 rounded bg-[#FFE800] text-[#0B0E11] font-semibold text-xs cursor-pointer"
                >
                  {t.poison.parseAndAdd}
                </button>
                {outgoingPack.length > 0 && (
                  <button
                    type="button"
                    onClick={handlePushLocalToCauldron}
                    className="px-3 py-2 rounded bg-[#0B0E11] border border-[#FF5533] text-[#FFE800] text-xs cursor-pointer"
                  >
                    + {t.poison.pushToCauldron} ({outgoingPack.length})
                  </button>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-tactical font-semibold text-sm text-[#FFE800]">
                  {t.poison.poolTitle}
                </h3>
                <span className="text-xs font-mono-tech text-[#38BDF8]">
                  {t.poison.poolRemaining}: {availablePool.length} / {totalPoolCount}
                </span>
              </div>

              <div className="flex flex-wrap gap-2 min-h-[44px]">
                {cauldron.packs.map((pack) => {
                  const remaining = pack.loadouts.filter(
                    (l, idx) =>
                      !cauldron.settings.consumeFromPool ||
                      !cauldron.consumedEntryIds.includes(`${pack.id}::${l.id}::${idx}`)
                  ).length;
                  return (
                    <div
                      key={pack.id}
                      className="inline-flex items-center gap-2 px-2.5 py-1 rounded bg-[#0B0E11] border border-[#2A3442] text-xs"
                    >
                      <span className="font-medium text-white">{pack.author}</span>
                      <span className="font-mono-tech text-[#FFE800]">
                        {remaining}/{pack.loadouts.length}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCauldron({
                            ...cauldron,
                            packs: cauldron.packs.filter((p) => p.id !== pack.id),
                          })
                        }
                        className="text-gray-500 hover:text-red-400 cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    onChangeCauldron({ ...cauldron, consumedEntryIds: [] })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-300 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {t.poison.resetPool}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChangeCauldron({
                      ...cauldron,
                      packs: [],
                      consumedEntryIds: [],
                    });
                    setCurrentAssignments([]);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-red-400 text-xs text-gray-300 hover:text-red-300 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t.poison.clearCauldron}
                </button>
              </div>
            </div>
          </div>

          {/* 2. Squad Roster & Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-tactical font-semibold text-sm text-white flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#FFE800]" />
                  {t.poison.playersTitle}
                </h3>
                {cauldron.players.length < 4 && (
                  <button
                    type="button"
                    onClick={() => {
                      const next: DraftPlayer = {
                        id: `pl-${Date.now()}`,
                        name: `${lang === 'zh' ? '玩家' : 'Player'} ${cauldron.players.length + 1}`,
                      };
                      onChangeCauldron({
                        ...cauldron,
                        players: [...cauldron.players, next],
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FFE800] text-xs text-gray-200 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {t.poison.addPlayer}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {cauldron.players.map((pl, idx) => (
                  <div
                    key={pl.id}
                    className="flex items-center gap-1.5 bg-[#0B0E11] border border-[#2A3442] rounded px-2.5 py-1.5"
                  >
                    <span className="text-xs font-mono-tech text-[#FFE800]">
                      P{idx + 1}
                    </span>
                    <input
                      type="text"
                      value={pl.name}
                      onChange={(e) => {
                        const next = [...cauldron.players];
                        next[idx] = { ...pl, name: e.target.value };
                        onChangeCauldron({ ...cauldron, players: next });
                      }}
                      className="flex-1 min-w-0 bg-transparent outline-none text-xs text-white"
                    />
                    {cauldron.players.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          onChangeCauldron({
                            ...cauldron,
                            players: cauldron.players.filter((p) => p.id !== pl.id),
                          })
                        }
                        className="text-gray-500 hover:text-red-400 cursor-pointer text-xs"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-2">
              <h3 className="font-tactical font-semibold text-sm text-white">
                {t.poison.rulesTitle}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-200">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cauldron.settings.allowSelf}
                    onChange={(e) =>
                      onChangeCauldron({
                        ...cauldron,
                        settings: { ...cauldron.settings, allowSelf: e.target.checked },
                      })
                    }
                    className="accent-[#FFE800]"
                  />
                  {cauldron.settings.allowSelf ? t.poison.ruleAllowSelf : t.poison.ruleNoSelf}
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cauldron.settings.consumeFromPool}
                    onChange={(e) =>
                      onChangeCauldron({
                        ...cauldron,
                        settings: { ...cauldron.settings, consumeFromPool: e.target.checked },
                      })
                    }
                    className="accent-[#FFE800]"
                  />
                  {t.poison.ruleConsume}
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cauldron.settings.preferOwned}
                    onChange={(e) =>
                      onChangeCauldron({
                        ...cauldron,
                        settings: { ...cauldron.settings, preferOwned: e.target.checked },
                      })
                    }
                    className="accent-[#FFE800]"
                  />
                  {t.poison.rulePreferOwned}
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cauldron.settings.deduplicateBoosters}
                    onChange={(e) =>
                      onChangeCauldron({
                        ...cauldron,
                        settings: {
                          ...cauldron.settings,
                          deduplicateBoosters: e.target.checked,
                        },
                      })
                    }
                    className="accent-[#FFE800]"
                  />
                  {t.poison.ruleDedupBoosters}
                </label>
              </div>
            </div>
          </div>

          {/* Launch Button */}
          <button
            type="button"
            onClick={handleLaunchDraft}
            className="w-full py-3.5 rounded-lg bg-gradient-to-r from-[#FFE800] via-[#ffd000] to-[#FF5533] text-[#0B0E11] font-tactical font-bold text-base sm:text-lg tracking-wider shadow-lg hover:brightness-105 transition-all cursor-pointer"
          >
            ☢️ {t.poison.launchDraft}
          </button>

          {fallbackBanner && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded bg-amber-950/40 border border-amber-600/60 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              {t.poison.fallbackBanner}
            </div>
          )}

          {/* Decrypting Animation */}
          {isDecrypting && (
            <div className="rounded-lg border border-[#FFE800] bg-[#13181F] p-8 text-center space-y-3 hazard-stripes">
              <div className="font-mono-tech text-sm text-[#FFE800] animate-pulse">
                {t.poison.decrypting}
              </div>
              <button
                type="button"
                onClick={() => setIsDecrypting(false)}
                className="px-3 py-1 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-300 cursor-pointer"
              >
                {t.poison.skipAnim}
              </button>
            </div>
          )}

          {/* Reveal Stage */}
          {!isDecrypting && currentAssignments.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#13181F] border border-[#2A3442] rounded-lg p-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setAllStage(2)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FFE800] text-xs text-white cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5 text-[#38BDF8]" />
                    {t.poison.revealStage2}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllStage(3)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FF5533] text-xs text-white cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-[#FF5533]" />
                    {t.poison.revealStage3}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setAllStage(3)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FFE800] text-[#0B0E11] font-semibold text-xs cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  {t.poison.revealAll}
                </button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {currentAssignments.map((a, idx) => {
                  const quip =
                    t.poison.boomerangQuips[idx % t.poison.boomerangQuips.length];
                  const isBoom = a.revealStage === 3 && a.isBoomerang;

                  return (
                    <div
                      key={a.playerId}
                      className={`rounded-lg border p-4 space-y-3 animate-reveal ${
                        isBoom
                          ? 'border-[#FF5533] bg-[#13181F] animate-boomerang hazard-stripes'
                          : 'border-[#2A3442] bg-[#13181F]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-xs font-mono-tech text-[#38BDF8]">
                            {a.playerName}
                          </div>
                          <h4 className="font-tactical font-bold text-lg text-[#FFE800]">
                            {a.loadout.name}
                          </h4>
                          {a.loadout.note && (
                            <p className="text-xs text-gray-300 italic mt-0.5">
                              “{a.loadout.note}”
                            </p>
                          )}
                        </div>

                        {a.revealStage < 3 && (
                          <button
                            type="button"
                            onClick={() => advanceCardStage(a.playerId)}
                            className="px-2.5 py-1 rounded bg-[#FFE800] text-[#0B0E11] font-semibold text-xs cursor-pointer shrink-0"
                          >
                            {a.revealStage === 1
                              ? t.poison.revealStage2
                              : t.poison.revealStage3}
                          </button>
                        )}
                      </div>

                      {a.revealStage >= 2 && (
                        <div className="space-y-3">
                          <LoadoutCardCompact
                            loadout={a.loadout}
                            lang={lang}
                            unownedSlots={a.unownedSlots}
                            onReplaceUnowned={(slot) =>
                              handleReplaceUnownedSlot(a.playerId, slot)
                            }
                          />
                          <LoadoutAnalyzerPanel
                            loadout={a.loadout}
                            lang={lang}
                            compact
                            config={analyzerConfig}
                          />
                        </div>
                      )}

                      {a.revealStage === 3 && (
                        <div
                          className={`rounded p-2.5 border text-xs ${
                            a.isBoomerang
                              ? 'bg-[#FF5533]/20 border-[#FF5533] text-white'
                              : 'bg-[#0B0E11] border-[#2A3442] text-gray-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              {t.poison.authorLabelReveal}:{' '}
                              <strong className="text-[#FFE800]">{a.author}</strong>
                            </span>
                            {a.isBoomerang && (
                              <span className="px-2 py-0.5 rounded bg-[#FF5533] text-white font-bold">
                                🎯 {t.poison.boomerangBadge}
                              </span>
                            )}
                          </div>
                          {a.isBoomerang && (
                            <p className="mt-1 text-amber-200">{quip}</p>
                          )}
                        </div>
                      )}

                      {a.revealStage >= 2 && (
                        <div className="flex flex-wrap gap-2 pt-1 border-t border-[#2A3442]">
                          <button
                            type="button"
                            onClick={() => onSaveLoadoutToArmory(a.loadout, 'personal')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5 text-[#FFE800]" />
                            {t.poison.saveToPersonal}
                          </button>
                          <button
                            type="button"
                            onClick={() => onSaveLoadoutToArmory(a.loadout, 'blindbox')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-amber-200 cursor-pointer"
                          >
                            <Skull className="w-3.5 h-3.5 text-[#FF5533]" />
                            {t.poison.saveToBlindbox}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              exportLoadoutCardPng(a.loadout, lang, {
                                author: a.revealStage === 3 ? a.author : undefined,
                                isBoomerang: a.revealStage === 3 && a.isBoomerang,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PNG
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRerollPlayer(a.playerId)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer ml-auto"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            {t.poison.rerollPlayer}
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Session History & Boomerang Leaderboard */}
          {cauldron.history.length > 0 && (
            <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-2">
              <h3 className="font-tactical font-semibold text-sm text-[#FFE800]">
                {t.poison.historyTitle}
              </h3>
              {boomerangStats.length > 0 && (
                <div className="flex flex-wrap gap-2 pb-2">
                  {boomerangStats.map(([name, count]) => (
                    <span
                      key={name}
                      className="px-2.5 py-1 rounded bg-[#FF5533]/15 border border-[#FF5533]/50 text-xs text-amber-200"
                    >
                      🎯 {name}: {count}x
                    </span>
                  ))}
                </div>
              )}
              <div className="space-y-1 max-h-40 overflow-y-auto text-xs text-gray-400">
                {cauldron.history.map((r) => (
                  <div key={r.id} className="flex flex-wrap gap-2 py-1 border-b border-[#1B222C] last:border-0">
                    <span className="font-mono-tech text-[#38BDF8]">#{r.roundNumber}</span>
                    {r.assignments.map((a) => (
                      <span key={a.playerId} className="text-gray-200">
                        {a.playerName} → <span className="text-[#FFE800]">{a.loadout.name}</span>
                        {a.isBoomerang ? ' 🎯' : ''}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
