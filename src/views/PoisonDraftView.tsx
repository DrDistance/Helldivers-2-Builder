import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Biohazard,
  Check,
  ClipboardPaste,
  Copy,
  Dices,
  Download,
  Eye,
  Flame,
  Hammer,
  Plus,
  Radiation,
  RefreshCw,
  RotateCcw,
  Send,
  Shield,
  ShieldAlert,
  Skull,
  Star,
  Target,
  Trash2,
  UserPlus,
  Users,
  X,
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
import { decodePoisonPack, encodePoisonPack, extractPoisonCodes, formatChatFriendlyCode } from '../utils/codec';
import { buildPoolEntries, runPoisonDraft } from '../utils/draftEngine';
import { exportLoadoutCardPng } from '../utils/exportCard';
import { getUnownedSlots, randomizeLoadout, rollSingleReplacementSlot } from '../utils/randomizer';
import { LoadoutAnalyzerPanel } from '../components/LoadoutAnalyzerPanel';
import { LoadoutCardCompact } from '../components/LoadoutCardCompact';
import { copyAndToast, type ToastFn } from '../components/Toast';
import { Button, Chip, EmptyState, FrontIcon, IconButton, Panel, Toggle } from '../components/ui';
import { getModifierMeta, getSubfactionMeta, normalizeModifiers, normalizeSubfaction } from '../utils/subfactions';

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
  onToast: ToastFn;
  analyzerConfig?: AnalyzerConfig;
}

const newId = (prefix: string, salt: string | number = '') =>
  `${prefix}-${Date.now()}${salt !== '' ? `-${salt}` : ''}-${Math.random().toString(36).slice(2, 6)}`;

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

  const blindboxArmory = useMemo(() => armory.filter((x) => getArmoryCategory(x) === 'blindbox'), [armory]);
  const personalArmory = useMemo(() => armory.filter((x) => getArmoryCategory(x) === 'personal'), [armory]);

  const [pasteInput, setPasteInput] = useState('');
  const [currentAssignments, setCurrentAssignments] = useState<DraftAssignment[]>([]);
  const [isDecrypting, setIsDecrypting] = useState(false);
  const [fallbackBanner, setFallbackBanner] = useState(false);

  const availablePool = useMemo(
    () => buildPoolEntries(cauldron.packs, cauldron.consumedEntryIds, cauldron.settings.consumeFromPool),
    [cauldron.packs, cauldron.consumedEntryIds, cauldron.settings.consumeFromPool]
  );
  const totalPoolCount = useMemo(() => cauldron.packs.reduce((sum, p) => sum + p.loadouts.length, 0), [cauldron.packs]);

  const boomerangStats = useMemo(() => {
    const counts = new Map<string, number>();
    for (const round of cauldron.history) {
      for (const a of round.assignments) {
        if (a.isBoomerang) counts.set(a.playerName, (counts.get(a.playerName) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [cauldron.history]);

  const shortfall = Math.max(0, cauldron.players.length - availablePool.length);
  const canLaunch = cauldron.players.length > 0 && shortfall === 0;

  /* ------------------------------ pack actions ------------------------------ */

  const handleAddRandomToOutgoing = () => {
    const blank: Loadout = {
      id: newId('poison'),
      name: t.poison.mysteryBox(outgoingPack.length + 1),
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
    onChangeOutgoingPack([...outgoingPack, randomizeLoadout(blank, new Set(), createAllUnlockedProfile(), true)]);
  };

  const sealCode = () => encodePoisonPack(authorName, outgoingPack, includeWarbond ? warbondProfile : undefined);

  const handleSealAndCopy = () => {
    if (outgoingPack.length === 0) return;
    const code = sealCode();
    const output = chatFriendly ? formatChatFriendlyCode(authorName, outgoingPack.length, code, lang) : code;
    return copyAndToast(output, t.common.copied, t.common.copyFailed, onToast);
  };

  const addPacksToCauldron = (newPacks: PoisonPack[]) => {
    const existingPlayers = [...cauldron.players];
    // Untouched default seats ("玩家 2" / "Player 2") are reused by incoming authors before adding new seats.
    const isPlaceholder = (p: DraftPlayer) => !p.warbondProfile && /^(玩家|Player)\s*\d+$/i.test(p.name.trim());
    for (const pack of newPacks) {
      const idx = existingPlayers.findIndex((p) => p.name.trim().toLowerCase() === pack.author.trim().toLowerCase());
      if (idx >= 0) {
        if (pack.warbondProfile) existingPlayers[idx] = { ...existingPlayers[idx], warbondProfile: pack.warbondProfile };
        continue;
      }
      const seat = existingPlayers.findIndex(isPlaceholder);
      if (seat >= 0) {
        existingPlayers[seat] = { ...existingPlayers[seat], name: pack.author, warbondProfile: pack.warbondProfile };
      } else if (existingPlayers.length < 4) {
        existingPlayers.push({ id: newId('pl'), name: pack.author, warbondProfile: pack.warbondProfile });
      }
    }
    onChangeCauldron({ ...cauldron, packs: [...cauldron.packs, ...newPacks], players: existingPlayers });
  };

  const handlePushLocalToCauldron = () => {
    if (outgoingPack.length === 0) return;
    const res = decodePoisonPack(sealCode());
    if (!res.ok) return;
    addPacksToCauldron([res.pack]);
    setSubTab('cauldron');
    onToast(t.poison.pushedMsg(res.pack.author, res.pack.loadouts.length));
  };

  const handleParsePaste = () => {
    const codes = extractPoisonCodes(pasteInput);
    if (codes.length === 0) {
      onToast(t.builder.invalidCode, { tone: 'error' });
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
      onToast(t.builder.invalidCode, { tone: 'error' });
      return;
    }
    addPacksToCauldron(decoded);
    setPasteInput('');
    onToast(unknownTotal > 0 ? `(${unknownTotal}) ${t.common.unknownItemsWarning}` : t.poison.parsedPacks(decoded.length), {
      tone: unknownTotal > 0 ? 'info' : 'success',
    });
  };

  const withUndo = (next: CauldronPersistState, message: string, extra?: () => void) => {
    const prev = cauldron;
    const prevAssignments = currentAssignments;
    onChangeCauldron(next);
    extra?.();
    onToast(message, {
      tone: 'info',
      action: {
        label: t.common.undo,
        onClick: () => {
          onChangeCauldron(prev);
          setCurrentAssignments(prevAssignments);
        },
      },
    });
  };

  /* ------------------------------ draft actions ----------------------------- */

  const handleLaunchDraft = () => {
    const res = runPoisonDraft({ players: cauldron.players, poolEntries: availablePool, settings: cauldron.settings });
    if (!res.ok) {
      onToast(t.poison.insufficientPool, { tone: 'error' });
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
    onChangeCauldron({ ...cauldron, consumedEntryIds: newConsumed, history: [round, ...cauldron.history].slice(0, 20) });
    setTimeout(() => setIsDecrypting(false), 1100);
  };

  const setAllStage = (stage: 1 | 2 | 3) => {
    setCurrentAssignments((prev) => prev.map((a) => ({ ...a, revealStage: Math.max(a.revealStage, stage) as 1 | 2 | 3 })));
  };

  const advanceCardStage = (playerId: string) => {
    setCurrentAssignments((prev) =>
      prev.map((a) =>
        a.playerId === playerId && a.revealStage < 3 ? { ...a, revealStage: (a.revealStage + 1) as 1 | 2 | 3 } : a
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
        return { ...a, loadout: nextLoadout, unownedSlots: getUnownedSlots(nextLoadout, profile) };
      })
    );
  };

  const handleRerollPlayer = (playerId: string) => {
    const player = cauldron.players.find((p) => p.id === playerId);
    if (!player) return;
    const res = runPoisonDraft({ players: [player], poolEntries: availablePool, settings: cauldron.settings });
    if (!res.ok) {
      onToast(t.poison.insufficientPool, { tone: 'error' });
      return;
    }
    const replacement = { ...res.assignments[0], revealStage: 2 as const };
    setCurrentAssignments((prev) => prev.map((a) => (a.playerId === playerId ? replacement : a)));
    if (cauldron.settings.consumeFromPool) {
      onChangeCauldron({ ...cauldron, consumedEntryIds: [...cauldron.consumedEntryIds, replacement.poolEntryId] });
    }
  };

  const updateSettings = (patch: Partial<CauldronPersistState['settings']>) =>
    onChangeCauldron({ ...cauldron, settings: { ...cauldron.settings, ...patch } });

  /* --------------------------------- render --------------------------------- */

  const steps = [
    { label: t.poison.stepCollect, done: totalPoolCount > 0 },
    { label: t.poison.stepSquad, done: cauldron.players.length > 0 && totalPoolCount > 0 },
    { label: t.poison.stepLaunch, done: currentAssignments.length > 0 },
  ];

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'cauldron'}
          onClick={() => setSubTab('cauldron')}
          className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 px-2 sm:px-4 min-w-0 rounded font-tactical font-semibold text-xs sm:text-sm cursor-pointer border transition-colors ${
            subTab === 'cauldron'
              ? 'bg-hd-hazard border-hd-hazard text-white'
              : 'bg-hd-surface border-hd-border text-gray-300 hover:text-white hover:border-gray-500'
          }`}
        >
          <Flame className="w-4 h-4" />
          {t.poison.cauldronTab}
          {totalPoolCount > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-black/25 text-xs font-mono-tech">
              {availablePool.length}/{totalPoolCount}
            </span>
          )}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'pack'}
          onClick={() => setSubTab('pack')}
          className={`inline-flex items-center justify-center gap-1.5 sm:gap-2 h-10 px-2 sm:px-4 min-w-0 rounded font-tactical font-semibold text-xs sm:text-sm cursor-pointer border transition-colors ${
            subTab === 'pack'
              ? 'bg-hd-yellow border-hd-yellow text-hd-bg'
              : 'bg-hd-surface border-hd-border text-gray-300 hover:text-white hover:border-gray-500'
          }`}
        >
          <Skull className="w-4 h-4" />
          {t.poison.packTab}
          {outgoingPack.length > 0 && (
            <span className="px-1.5 py-0.5 rounded bg-black/20 text-xs font-mono-tech">{outgoingPack.length}</span>
          )}
        </button>
      </div>

      {/* =========================== PACK & SEAL =========================== */}
      {subTab === 'pack' && (
        <div className="space-y-4">
          <Panel bodyClassName="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
              <label className="block">
                <span className="block text-xs text-gray-400 mb-1">{t.poison.authorLabel}</span>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => onChangeAuthorName(e.target.value)}
                  placeholder={t.poison.authorPlaceholder}
                  className="w-full h-10 px-3 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-sm text-white placeholder:text-gray-500"
                />
              </label>
              <div className="rounded bg-hd-bg border border-hd-border px-3 py-1">
                <Toggle checked={includeWarbond} onChange={setIncludeWarbond}>
                  {t.poison.includeWarbondLabel}
                </Toggle>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Button icon={Hammer} iconClassName="text-hd-yellow" onClick={onGoToBuilder}>
                {t.poison.newInBuilder}
              </Button>
              <Button
                icon={Plus}
                iconClassName="text-hd-blue"
                aria-expanded={showArmoryPicker}
                onClick={() => setShowArmoryPicker((v) => !v)}
              >
                {t.poison.importFromArmory} ({armory.length})
              </Button>
              <Button icon={Dices} iconClassName="text-hd-hazard" onClick={handleAddRandomToOutgoing}>
                {t.poison.addRandomPoison}
              </Button>
              {blindboxArmory.length > 0 && (
                <Button
                  variant="poison"
                  icon={Skull}
                  onClick={() => {
                    const picked = [...blindboxArmory]
                      .sort(() => Math.random() - 0.5)
                      .slice(0, 3)
                      .map((item, idx) => ({ ...item, id: newId('poison', idx) }));
                    onChangeOutgoingPack([...outgoingPack, ...picked]);
                    onToast(`${picked.length} ${t.builder.addedToPoisonMsg}`);
                  }}
                >
                  {t.poison.addRandomFromVault}
                </Button>
              )}
            </div>

            {showArmoryPicker && (
              <div className="p-3 rounded bg-hd-bg border border-hd-border space-y-2 max-h-72 overflow-y-auto animate-reveal">
                <div className="flex items-center gap-2 pb-2 border-b border-hd-surface-2">
                  <Chip tone="hazard" icon={Biohazard} selected={pickerCategory === 'blindbox'} onClick={() => setPickerCategory('blindbox')}>
                    {t.poison.importBlindboxFirst} ({blindboxArmory.length})
                  </Chip>
                  <Chip icon={Shield} selected={pickerCategory === 'personal'} onClick={() => setPickerCategory('personal')}>
                    {t.poison.importPersonalTab} ({personalArmory.length})
                  </Chip>
                </div>
                {(pickerCategory === 'blindbox' ? blindboxArmory : personalArmory).length === 0 ? (
                  <p className="text-xs text-gray-400 py-2">
                    {pickerCategory === 'blindbox' ? t.armory.emptyBlindbox : t.armory.emptyPersonal}
                  </p>
                ) : (
                  (pickerCategory === 'blindbox' ? blindboxArmory : personalArmory).map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-2 py-1.5 border-b border-hd-surface-2 last:border-0"
                    >
                      <span className="text-sm text-white truncate">{item.name}</span>
                      <Button
                        variant="primary"
                        size="sm"
                        icon={Plus}
                        onClick={() => {
                          onChangeOutgoingPack([...outgoingPack, { ...item, id: newId('poison') }]);
                          onToast(t.builder.addedToPoisonMsg);
                        }}
                      >
                        {t.armory.addToPoison}
                      </Button>
                    </div>
                  ))
                )}
              </div>
            )}
          </Panel>

          {outgoingPack.length === 0 ? (
            <EmptyState icon={Skull}>{t.poison.emptyPack}</EmptyState>
          ) : (
            <div className="space-y-3">
              {outgoingPack.map((item, idx) => (
                <Panel key={item.id} bodyClassName="space-y-3">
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
                      className="flex-1 h-9 px-3 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-sm font-tactical font-semibold text-hd-yellow"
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
                      className="flex-1 h-9 px-3 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-xs text-gray-200 placeholder:text-gray-500"
                    />
                    <div className="flex items-center gap-1.5 self-end sm:self-auto">
                      <Button size="sm" icon={Biohazard} iconClassName="text-hd-hazard" onClick={() => onSaveLoadoutToArmory(item, 'blindbox')}>
                        {t.poison.saveItemToBlindbox}
                      </Button>
                      <IconButton
                        icon={Trash2}
                        tone="danger"
                        label={t.poison.removeItem}
                        onClick={() => {
                          const prev = outgoingPack;
                          onChangeOutgoingPack(outgoingPack.filter((_, i) => i !== idx));
                          onToast(t.poison.itemRemoved, {
                            tone: 'info',
                            action: { label: t.common.undo, onClick: () => onChangeOutgoingPack(prev) },
                          });
                        }}
                      />
                    </div>
                  </div>
                  <LoadoutCardCompact loadout={item} lang={lang} />
                </Panel>
              ))}

              <div className="rounded-lg border border-hd-yellow/50 bg-hd-surface p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <Toggle checked={chatFriendly} onChange={setChatFriendly}>
                  {t.poison.chatFriendly}
                </Toggle>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button variant="primary" size="lg" icon={Copy} onClick={handleSealAndCopy}>
                    {t.poison.generateAndCopy}
                  </Button>
                  <Button variant="danger" size="lg" icon={Send} onClick={handlePushLocalToCauldron}>
                    {t.poison.pushToCauldron}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================= CAULDRON ============================= */}
      {subTab === 'cauldron' && (
        <div className="space-y-4">
          {/* Stepper */}
          <ol className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {steps.map((s, i) => (
              <li
                key={s.label}
                className={`flex items-center gap-1.5 sm:gap-2 rounded-lg border px-2 sm:px-3 py-2 text-xs sm:text-sm ${
                  s.done ? 'border-hd-green/50 bg-hd-green/10 text-hd-green' : 'border-hd-border bg-hd-surface text-gray-300'
                }`}
              >
                <span
                  className={`size-6 shrink-0 inline-flex items-center justify-center rounded-full font-mono-tech text-xs font-bold ${
                    s.done ? 'bg-hd-green text-hd-bg' : 'bg-hd-surface-2 text-gray-300'
                  }`}
                >
                  {s.done ? <Check className="w-3.5 h-3.5" /> : i + 1}
                </span>
                <span className="font-medium leading-tight whitespace-nowrap truncate">{s.label}</span>
              </li>
            ))}
          </ol>

          {/* 1. Paste & Pool Status */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel title={t.poison.stepCollect} icon={ClipboardPaste} bodyClassName="space-y-2.5">
              <label htmlFor="poison-paste" className="block text-xs text-gray-400">
                {t.poison.pasteLabel}
              </label>
              <textarea
                id="poison-paste"
                rows={3}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder={t.poison.pastePlaceholder}
                className="w-full px-3 py-2 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-xs font-mono-tech text-gray-200 placeholder:text-gray-500"
              />
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={handleParsePaste} disabled={!pasteInput.trim()}>
                  {t.poison.parseAndAdd}
                </Button>
                {outgoingPack.length > 0 && (
                  <Button variant="poison" icon={Send} onClick={handlePushLocalToCauldron}>
                    {t.poison.pushToCauldron} ({outgoingPack.length})
                  </Button>
                )}
              </div>
            </Panel>

            <Panel
              title={t.poison.poolTitle}
              icon={Biohazard}
              actions={
                <span className="text-xs font-mono-tech text-hd-blue">
                  {t.poison.poolRemaining}: {availablePool.length} / {totalPoolCount}
                </span>
              }
              bodyClassName="space-y-3"
            >
              {cauldron.packs.length === 0 ? (
                <EmptyState
                  className="p-4"
                  actions={
                    <Button size="sm" icon={Skull} onClick={() => setSubTab('pack')}>
                      {t.poison.goMakePack}
                    </Button>
                  }
                >
                  <span className="text-xs">{t.poison.emptyPool}</span>
                </EmptyState>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {cauldron.packs.map((pack) => {
                      const remaining = pack.loadouts.filter(
                        (l, idx) =>
                          !cauldron.settings.consumeFromPool ||
                          !cauldron.consumedEntryIds.includes(`${pack.id}::${l.id}::${idx}`)
                      ).length;
                      return (
                        <div
                          key={pack.id}
                          className="inline-flex items-center gap-2 pl-2.5 pr-1 h-8 rounded bg-hd-bg border border-hd-border text-xs"
                        >
                          <span className="font-medium text-white">{pack.author}</span>
                          <span className="font-mono-tech text-hd-yellow">
                            {remaining}/{pack.loadouts.length}
                          </span>
                          <button
                            type="button"
                            aria-label={`${t.poison.removePack}: ${pack.author}`}
                            onClick={() =>
                              withUndo(
                                { ...cauldron, packs: cauldron.packs.filter((p) => p.id !== pack.id) },
                                t.poison.packRemoved
                              )
                            }
                            className="size-6 inline-flex items-center justify-center rounded text-gray-400 hover:text-hd-danger hover:bg-hd-danger/10 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" icon={RotateCcw} onClick={() => onChangeCauldron({ ...cauldron, consumedEntryIds: [] })}>
                      {t.poison.resetPool}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      className="hover:!text-hd-danger"
                      onClick={() =>
                        withUndo({ ...cauldron, packs: [], consumedEntryIds: [] }, t.poison.poolCleared, () =>
                          setCurrentAssignments([])
                        )
                      }
                    >
                      {t.poison.clearCauldron}
                    </Button>
                  </div>
                </>
              )}
            </Panel>
          </div>

          {/* 2. Squad Roster & Rules */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Panel
              title={t.poison.playersTitle}
              icon={Users}
              actions={
                cauldron.players.length < 4 && (
                  <Button
                    size="sm"
                    icon={UserPlus}
                    onClick={() => {
                      const next: DraftPlayer = { id: newId('pl'), name: t.poison.playerName(cauldron.players.length + 1) };
                      onChangeCauldron({ ...cauldron, players: [...cauldron.players, next] });
                    }}
                  >
                    {t.poison.addPlayer}
                  </Button>
                )
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {cauldron.players.map((pl, idx) => (
                  <div
                    key={pl.id}
                    className="flex items-center gap-1.5 h-10 bg-hd-bg border border-hd-border focus-within:border-hd-yellow rounded pl-2.5 pr-1"
                  >
                    <span className="text-xs font-mono-tech font-bold text-hd-yellow">P{idx + 1}</span>
                    <input
                      type="text"
                      value={pl.name}
                      aria-label={`P${idx + 1}`}
                      onChange={(e) => {
                        const next = [...cauldron.players];
                        next[idx] = { ...pl, name: e.target.value };
                        onChangeCauldron({ ...cauldron, players: next });
                      }}
                      className="flex-1 min-w-0 bg-transparent outline-none text-sm text-white"
                    />
                    {cauldron.players.length > 1 && (
                      <button
                        type="button"
                        aria-label={`${t.poison.removePlayer}: ${pl.name}`}
                        onClick={() =>
                          onChangeCauldron({ ...cauldron, players: cauldron.players.filter((p) => p.id !== pl.id) })
                        }
                        className="size-7 inline-flex items-center justify-center rounded text-gray-400 hover:text-hd-danger hover:bg-hd-danger/10 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Panel>

            <Panel title={t.poison.rulesTitle} icon={ShieldAlert}>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                <Toggle checked={cauldron.settings.allowSelf} onChange={(v) => updateSettings({ allowSelf: v })}>
                  {cauldron.settings.allowSelf ? t.poison.ruleAllowSelf : t.poison.ruleNoSelf}
                </Toggle>
                <Toggle checked={cauldron.settings.consumeFromPool} onChange={(v) => updateSettings({ consumeFromPool: v })}>
                  {t.poison.ruleConsume}
                </Toggle>
                <Toggle checked={cauldron.settings.preferOwned} onChange={(v) => updateSettings({ preferOwned: v })}>
                  {t.poison.rulePreferOwned}
                </Toggle>
                <Toggle checked={cauldron.settings.deduplicateBoosters} onChange={(v) => updateSettings({ deduplicateBoosters: v })}>
                  {t.poison.ruleDedupBoosters}
                </Toggle>
              </div>
            </Panel>
          </div>

          {/* Launch */}
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={handleLaunchDraft}
              disabled={!canLaunch}
              className="hud-chamfer w-full py-3.5 bg-gradient-to-r from-hd-yellow via-[#ffd000] to-hd-hazard text-hd-bg font-tactical font-bold text-base sm:text-lg tracking-wider shadow-lg hover:brightness-105 transition-all cursor-pointer inline-flex items-center justify-center gap-2 disabled:from-hd-surface-2 disabled:via-hd-surface-2 disabled:to-hd-surface-2 disabled:text-gray-500 disabled:cursor-not-allowed disabled:shadow-none"
            >
              <Radiation className="w-5 h-5" />
              {t.poison.launchDraft}
            </button>
            <p className={`text-center text-xs ${canLaunch ? 'text-hd-green' : 'text-gray-400'}`}>
              {canLaunch
                ? t.poison.readyToLaunch(availablePool.length, cauldron.players.length)
                : t.poison.needMore(shortfall)}
            </p>
          </div>

          {fallbackBanner && (
            <div className="flex items-center gap-2 px-4 py-2.5 rounded bg-amber-950/40 border border-amber-600/60 text-xs text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
              {t.poison.fallbackBanner}
            </div>
          )}

          {/* Decrypting */}
          {isDecrypting && (
            <div className="relative overflow-hidden rounded-lg border border-hd-yellow bg-hd-surface p-8 text-center space-y-3 hazard-stripes">
              <div className="pointer-events-none absolute inset-x-0 h-1/3 bg-gradient-to-b from-transparent via-hd-yellow/15 to-transparent animate-scan" />
              <div className="relative font-mono-tech text-sm text-hd-yellow animate-pulse">{t.poison.decrypting}</div>
              <Button size="sm" onClick={() => setIsDecrypting(false)} className="relative">
                {t.poison.skipAnim}
              </Button>
            </div>
          )}

          {/* Reveal */}
          {!isDecrypting && currentAssignments.length > 0 && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-hd-surface border border-hd-border rounded-lg p-3">
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" icon={Eye} iconClassName="text-hd-blue" onClick={() => setAllStage(2)}>
                    {t.poison.revealStage2}
                  </Button>
                  <Button size="sm" icon={ShieldAlert} iconClassName="text-hd-hazard" onClick={() => setAllStage(3)}>
                    {t.poison.revealStage3}
                  </Button>
                </div>
                <Button size="sm" variant="primary" icon={Check} onClick={() => setAllStage(3)}>
                  {t.poison.revealAll}
                </Button>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {currentAssignments.map((a, idx) => {
                  const quip = t.poison.boomerangQuips[idx % t.poison.boomerangQuips.length];
                  const isBoom = a.revealStage === 3 && a.isBoomerang;
                  const sealed = a.revealStage === 1;

                  return (
                    <article
                      key={`${a.playerId}-${a.poolEntryId}`}
                      style={{ animationDelay: `${idx * 90}ms` }}
                      className={`rounded-lg border p-4 space-y-3 animate-reveal ${
                        isBoom ? 'border-hd-hazard bg-hd-surface animate-boomerang hazard-stripes' : 'border-hd-border bg-hd-surface'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-mono-tech text-hd-blue">{a.playerName}</div>
                          <h4 className="font-tactical font-bold text-lg text-hd-yellow">{a.loadout.name}</h4>
                          {a.revealStage >= 2 && (a.loadout.front !== 'any' || normalizeSubfaction(a.loadout.front, a.loadout.subfaction) !== 'standard' || normalizeModifiers(a.loadout.front, a.loadout.modifiers).length > 0) && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                              {a.loadout.front !== 'any' && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-hd-bg border border-hd-border text-[11px] text-gray-300">
                                  <FrontIcon front={a.loadout.front} className="w-3 h-3" />
                                  {t.fronts[a.loadout.front]}
                                </span>
                              )}
                              {(() => {
                                const sf = normalizeSubfaction(a.loadout.front, a.loadout.subfaction);
                                const sfMeta = sf !== 'standard' ? getSubfactionMeta(sf) : undefined;
                                return sfMeta ? (
                                  <span className="px-1.5 py-0.5 rounded bg-hd-yellow/15 border border-hd-yellow/40 text-[11px] text-hd-yellow">
                                    {lang === 'zh' ? sfMeta.labelZh : sfMeta.labelEn}
                                  </span>
                                ) : null;
                              })()}
                              {normalizeModifiers(a.loadout.front, a.loadout.modifiers).map((m) => {
                                const meta = getModifierMeta(m);
                                return meta ? (
                                  <span
                                    key={m}
                                    className="px-1.5 py-0.5 rounded bg-hd-blue/15 border border-hd-blue/40 text-[11px] text-hd-blue"
                                  >
                                    {lang === 'zh' ? meta.labelZh : meta.labelEn}
                                  </span>
                                ) : null;
                              })}
                            </div>
                          )}
                          {a.loadout.note && <p className="text-xs text-gray-300 italic mt-0.5">“{a.loadout.note}”</p>}
                        </div>
                        {a.revealStage === 2 && (
                          <Button size="sm" variant="danger" icon={ShieldAlert} onClick={() => advanceCardStage(a.playerId)}>
                            {t.poison.revealStage3}
                          </Button>
                        )}
                      </div>

                      {sealed ? (
                        <button
                          type="button"
                          onClick={() => advanceCardStage(a.playerId)}
                          className="hud-chamfer group w-full h-40 bg-hd-bg border border-hd-yellow/40 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-hd-yellow/5 transition-colors"
                        >
                          <div className="hazard-bar h-1.5 w-2/3 opacity-60" />
                          <Biohazard className="w-10 h-10 text-hd-yellow group-hover:scale-110 transition-transform" />
                          <span className="font-tactical font-semibold text-sm text-hd-yellow tracking-wider">
                            {t.poison.tapToFlip}
                          </span>
                          <div className="hazard-bar h-1.5 w-2/3 opacity-60" />
                        </button>
                      ) : (
                        <div className="space-y-3 animate-flip">
                          <LoadoutCardCompact
                            loadout={a.loadout}
                            lang={lang}
                            unownedSlots={a.unownedSlots}
                            onReplaceUnowned={(slot) => handleReplaceUnownedSlot(a.playerId, slot)}
                          />
                          <LoadoutAnalyzerPanel loadout={a.loadout} lang={lang} compact config={analyzerConfig} />
                        </div>
                      )}

                      {a.revealStage === 3 && (
                        <div
                          className={`rounded p-2.5 border text-xs animate-reveal ${
                            a.isBoomerang ? 'bg-hd-hazard/20 border-hd-hazard text-white' : 'bg-hd-bg border-hd-border text-gray-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span>
                              {t.poison.authorLabelReveal}: <strong className="text-hd-yellow">{a.author}</strong>
                            </span>
                            {a.isBoomerang && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-hd-hazard text-white font-bold">
                                <Target className="w-3.5 h-3.5" />
                                {t.poison.boomerangBadge}
                              </span>
                            )}
                          </div>
                          {a.isBoomerang && <p className="mt-1 text-amber-200">{quip}</p>}
                        </div>
                      )}

                      {a.revealStage >= 2 && (
                        <div className="flex flex-wrap gap-2 pt-2.5 border-t border-hd-border">
                          <Button size="sm" icon={Star} iconClassName="text-hd-yellow" onClick={() => onSaveLoadoutToArmory(a.loadout, 'personal')}>
                            {t.poison.saveToPersonal}
                          </Button>
                          <Button size="sm" icon={Skull} iconClassName="text-hd-hazard" onClick={() => onSaveLoadoutToArmory(a.loadout, 'blindbox')}>
                            {t.poison.saveToBlindbox}
                          </Button>
                          <Button
                            size="sm"
                            icon={Download}
                            onClick={() =>
                              exportLoadoutCardPng(a.loadout, lang, {
                                author: a.revealStage === 3 ? a.author : undefined,
                                isBoomerang: a.revealStage === 3 && a.isBoomerang,
                              })
                            }
                          >
                            {t.builder.exportPng}
                          </Button>
                          <Button size="sm" variant="ghost" icon={RefreshCw} onClick={() => handleRerollPlayer(a.playerId)} className="ml-auto">
                            {t.poison.rerollPlayer}
                          </Button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}

          {/* History */}
          {cauldron.history.length > 0 && (
            <Panel title={t.poison.historyTitle} icon={Target} bodyClassName="space-y-2">
              {boomerangStats.length > 0 && (
                <div className="flex flex-wrap gap-2 pb-1">
                  {boomerangStats.map(([name, count]) => (
                    <span
                      key={name}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-hd-hazard/15 border border-hd-hazard/50 text-xs text-amber-200"
                    >
                      <Target className="w-3 h-3" />
                      {name}: {count}x
                    </span>
                  ))}
                </div>
              )}
              <div className="space-y-1 max-h-40 overflow-y-auto text-xs text-gray-400">
                {cauldron.history.map((r) => (
                  <div key={r.id} className="flex flex-wrap gap-x-3 gap-y-1 py-1.5 border-b border-hd-surface-2 last:border-0">
                    <span className="font-mono-tech text-hd-blue">#{r.roundNumber}</span>
                    {r.assignments.map((a) => (
                      <span key={a.playerId} className="text-gray-200 inline-flex items-center gap-1">
                        {a.playerName} → <span className="text-hd-yellow">{a.loadout.name}</span>
                        {a.isBoomerang && <Target className="w-3 h-3 text-hd-hazard" />}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}
