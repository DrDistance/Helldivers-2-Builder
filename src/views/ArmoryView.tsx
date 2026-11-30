import { useMemo, useRef, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Dices,
  Download,
  Hammer,
  Search,
  Send,
  Shield,
  Skull,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { ArmoryCategory, FrontTag, Loadout, WarbondProfile } from '../types/loadout';
import { analyzeLoadout } from '../utils/analyzer';
import {
  decodeLoadoutShareCode,
  encodeLoadoutShareCode,
  encodePoisonPack,
  formatChatFriendlyCode,
} from '../utils/codec';
import { exportLoadoutCardPng } from '../utils/exportCard';
import { getArmoryCategory, type AnalyzerConfig } from '../utils/storage';
import { LoadoutCardCompact } from '../components/LoadoutCardCompact';

interface ArmoryViewProps {
  armory: Loadout[];
  lang: Lang;
  authorName: string;
  warbondProfile: WarbondProfile;
  onLoadInBuilder: (loadout: Loadout) => void;
  onDuplicate: (loadout: Loadout) => void;
  onCopyToCategory: (loadout: Loadout, targetCategory: ArmoryCategory) => void;
  onToggleFavorite: (id: string) => void;
  onDelete: (id: string) => void;
  onAddToPoisonPack: (loadout: Loadout) => void;
  onAddBatchToPoisonPack: (items: Loadout[]) => void;
  onImportLoadouts: (items: Loadout[]) => void;
  onLoadStarterPresets: () => void;
  onLoadBlindBoxPresets: () => void;
  onGoToBuilder: () => void;
  onToast: (msg: string) => void;
  analyzerConfig?: AnalyzerConfig;
}

export function ArmoryView({
  armory,
  lang,
  authorName,
  warbondProfile,
  onLoadInBuilder,
  onDuplicate,
  onCopyToCategory,
  onToggleFavorite,
  onDelete,
  onAddToPoisonPack,
  onAddBatchToPoisonPack,
  onImportLoadouts,
  onLoadStarterPresets,
  onLoadBlindBoxPresets,
  onGoToBuilder,
  onToast,
  analyzerConfig,
}: ArmoryViewProps) {
  const t = UI_TEXT[lang];
  const [subTab, setSubTab] = useState<ArmoryCategory>('personal');
  const [query, setQuery] = useState('');
  const [frontFilter, setFrontFilter] = useState<'all' | FrontTag>('all');
  const [favOnly, setFavOnly] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [selectedBlindboxIds, setSelectedBlindboxIds] = useState<Set<string>>(() => new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const personalItems = useMemo(
    () => armory.filter((item) => getArmoryCategory(item) === 'personal'),
    [armory]
  );
  const blindboxItems = useMemo(
    () => armory.filter((item) => getArmoryCategory(item) === 'blindbox'),
    [armory]
  );

  const activeList = subTab === 'personal' ? personalItems : blindboxItems;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeList.filter((item) => {
      if (favOnly && !item.favorite) return false;
      if (frontFilter !== 'all' && item.front !== frontFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q)
      );
    });
  }, [activeList, favOnly, frontFilter, query]);

  const selectedBlindboxItems = useMemo(
    () => blindboxItems.filter((item) => selectedBlindboxIds.has(item.id)),
    [blindboxItems, selectedBlindboxIds]
  );

  const toggleSelectBlindbox = (id: string) => {
    setSelectedBlindboxIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleSealSelectedAndCopy = async () => {
    const targets = selectedBlindboxItems.length > 0 ? selectedBlindboxItems : blindboxItems;
    if (targets.length === 0) return;
    const code = encodePoisonPack(authorName, targets, warbondProfile);
    const formatted = formatChatFriendlyCode(authorName, targets.length, code, lang);
    await navigator.clipboard.writeText(formatted);
    onToast(t.common.copied);
  };

  const handleRandomPickThree = () => {
    if (blindboxItems.length === 0) return;
    const shuffled = [...blindboxItems].sort(() => Math.random() - 0.5);
    onAddBatchToPoisonPack(shuffled.slice(0, 3));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(armory, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hd2-armory-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        const stamped = parsed.map((item: Loadout) => ({
          ...item,
          armoryCategory: item.armoryCategory === 'blindbox' || item.armoryCategory === 'personal'
            ? item.armoryCategory
            : subTab,
        }));
        onImportLoadouts(stamped);
        onToast(`${stamped.length} ${lang === 'zh' ? '套配装已导入' : 'loadouts imported'}`);
      }
    } catch {
      onToast(t.builder.invalidCode);
    }
    e.target.value = '';
  };

  const handleImportShareCode = () => {
    const res = decodeLoadoutShareCode(shareCodeInput);
    if (!res.ok) {
      onToast(t.builder.invalidCode);
      return;
    }
    onImportLoadouts([{ ...res.loadout, armoryCategory: subTab }]);
    setShareCodeInput('');
    onToast(
      res.unknownCount > 0
        ? `(${res.unknownCount}) ${t.common.unknownItemsWarning}`
        : subTab === 'blindbox'
          ? t.builder.savedBlindboxMsg
          : t.builder.savedPersonalMsg
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-tabs: Personal vs Blind-Box */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('personal')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded font-tactical font-semibold text-sm cursor-pointer border ${
            subTab === 'personal'
              ? 'bg-[#FFE800] border-[#FFE800] text-[#0B0E11]'
              : 'bg-[#13181F] border-[#2A3442] text-gray-300 hover:text-white'
          }`}
        >
          <Shield className="w-4 h-4" />
          {t.armory.personalTab}
          <span
            className={`px-1.5 py-0.5 rounded text-xs font-mono-tech ${
              subTab === 'personal' ? 'bg-[#0B0E11] text-[#FFE800]' : 'bg-[#1B222C] text-gray-300'
            }`}
          >
            {personalItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('blindbox')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded font-tactical font-semibold text-sm cursor-pointer border ${
            subTab === 'blindbox'
              ? 'bg-[#FF5533] border-[#FF5533] text-white'
              : 'bg-[#13181F] border-[#2A3442] text-gray-300 hover:text-white'
          }`}
        >
          <Skull className="w-4 h-4" />
          {t.armory.blindboxTab}
          <span
            className={`px-1.5 py-0.5 rounded text-xs font-mono-tech ${
              subTab === 'blindbox' ? 'bg-black/30 text-white' : 'bg-[#1B222C] text-gray-300'
            }`}
          >
            {blindboxItems.length}
          </span>
        </button>
      </div>

      {/* Toolbar */}
      <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.common.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] focus:border-[#FFE800] outline-none text-sm text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-gray-400 text-xs text-gray-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.armory.exportJson}
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-gray-400 text-xs text-gray-200 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {t.armory.importJson}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={handleImportJson}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'any', 'terminids', 'automatons', 'illuminate'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFrontFilter(f)}
              className={`px-2.5 py-1 rounded text-xs cursor-pointer border ${
                frontFilter === f
                  ? 'bg-[#FFE800] text-[#0B0E11] border-[#FFE800] font-semibold'
                  : 'bg-[#0B0E11] border-[#2A3442] text-gray-300'
              }`}
            >
              {f === 'all' ? t.common.all : t.fronts[f]}
            </button>
          ))}

          <button
            type="button"
            onClick={() => setFavOnly((v) => !v)}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs cursor-pointer border ${
              favOnly
                ? 'bg-[#FFE800]/20 border-[#FFE800] text-[#FFE800]'
                : 'bg-[#0B0E11] border-[#2A3442] text-gray-300'
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            {t.armory.favoritesOnly}
          </button>

          <div className="flex items-center gap-1.5 ml-auto w-full sm:w-auto">
            <input
              type="text"
              value={shareCodeInput}
              onChange={(e) => setShareCodeInput(e.target.value)}
              placeholder={t.builder.importPrompt}
              className="flex-1 sm:w-56 px-2.5 py-1 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-white"
            />
            <button
              type="button"
              onClick={handleImportShareCode}
              className="px-2.5 py-1 rounded bg-[#38BDF8] text-[#0B0E11] font-semibold text-xs cursor-pointer"
            >
              {t.builder.importShareCode}
            </button>
          </div>
        </div>

        {/* Blind-Box Batch Pack Toolbar */}
        {subTab === 'blindbox' && blindboxItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#2A3442]">
            <button
              type="button"
              onClick={() =>
                setSelectedBlindboxIds(new Set(blindboxItems.map((i) => i.id)))
              }
              className="px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-gray-400 text-xs text-gray-200 cursor-pointer"
            >
              {t.armory.selectAll}
            </button>
            {selectedBlindboxIds.size > 0 && (
              <button
                type="button"
                onClick={() => setSelectedBlindboxIds(new Set())}
                className="px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-400 cursor-pointer"
              >
                {t.armory.clearSelection}
              </button>
            )}
            <button
              type="button"
              disabled={selectedBlindboxItems.length === 0}
              onClick={() => {
                onAddBatchToPoisonPack(selectedBlindboxItems);
                setSelectedBlindboxIds(new Set());
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FF5533] disabled:opacity-40 text-white font-semibold text-xs cursor-pointer disabled:cursor-not-allowed"
            >
              <Send className="w-3.5 h-3.5" />
              {t.armory.sendSelectedToPack} ({selectedBlindboxItems.length})
            </button>
            <button
              type="button"
              onClick={handleSealSelectedAndCopy}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#FFE800] text-[#0B0E11] font-semibold text-xs cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {t.armory.sealSelectedAndCopy} (
              {selectedBlindboxItems.length > 0
                ? selectedBlindboxItems.length
                : blindboxItems.length}
              )
            </button>
            <button
              type="button"
              onClick={handleRandomPickThree}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#0B0E11] border border-[#FF5533]/60 text-[#FFE800] text-xs cursor-pointer ml-auto"
            >
              <Dices className="w-3.5 h-3.5" />
              {t.armory.randomPickToPack}
            </button>
          </div>
        )}
      </div>

      {/* Empty State */}
      {activeList.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#2A3442] bg-[#13181F]/60 p-10 text-center space-y-4">
          <p className="text-sm text-gray-300">
            {subTab === 'personal' ? t.armory.emptyPersonal : t.armory.emptyBlindbox}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={
                subTab === 'personal' ? onLoadStarterPresets : onLoadBlindBoxPresets
              }
              className={`inline-flex items-center gap-2 px-4 py-2 rounded font-semibold text-sm cursor-pointer ${
                subTab === 'personal'
                  ? 'bg-[#FFE800] text-[#0B0E11]'
                  : 'bg-[#FF5533] text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              {subTab === 'personal'
                ? t.armory.loadPresets
                : t.armory.loadBlindboxPresets}
            </button>
            <button
              type="button"
              onClick={onGoToBuilder}
              className="inline-flex items-center gap-2 px-4 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FFE800] text-sm text-gray-200 cursor-pointer"
            >
              <Hammer className="w-4 h-4 text-[#FFE800]" />
              {t.nav.builder}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isSelected = selectedBlindboxIds.has(item.id);
            const itemAnalysis = analyzeLoadout(item, analyzerConfig);
            const toxicity =
              subTab === 'blindbox' ? itemAnalysis.toxicityScore : null;

            return (
              <div
                key={item.id}
                className={`rounded-lg border p-4 space-y-3 transition-colors ${
                  subTab === 'blindbox' && isSelected
                    ? 'border-[#FF5533] bg-[#1a1518]'
                    : 'border-[#2A3442] bg-[#13181F]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5 min-w-0">
                    {subTab === 'blindbox' && (
                      <button
                        type="button"
                        onClick={() => toggleSelectBlindbox(item.id)}
                        className="mt-0.5 text-[#FFE800] cursor-pointer shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-5 h-5" />
                        ) : (
                          <Square className="w-5 h-5 text-gray-500 hover:text-gray-300" />
                        )}
                      </button>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-tactical font-bold text-base text-[#FFE800]">
                          {item.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-[#0B0E11] border border-[#2A3442] text-[11px] text-gray-300">
                          {t.fronts[item.front]}
                        </span>
                        {itemAnalysis.tier && (
                          <span className="px-1.5 py-0.5 rounded bg-[#0B0E11] border border-[#2A3442] text-[11px] font-tactical font-bold text-[#FFE800]">
                            {t.analyzer.tierLabels[itemAnalysis.tier]}
                          </span>
                        )}
                        {toxicity !== null && (
                          <span className="px-2 py-0.5 rounded bg-[#FF5533]/20 border border-[#FF5533]/60 text-[11px] font-mono-tech text-amber-200">
                            ☣️ {t.armory.toxicityBadge} {toxicity}
                          </span>
                        )}
                      </div>
                      {item.note && (
                        <p className="text-xs text-gray-300 italic mt-0.5">
                          “{item.note}”
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleFavorite(item.id)}
                    className={`p-1.5 rounded cursor-pointer shrink-0 ${
                      item.favorite ? 'text-[#FFE800]' : 'text-gray-500 hover:text-gray-300'
                    }`}
                  >
                    <Star className="w-4 h-4" fill={item.favorite ? 'currentColor' : 'none'} />
                  </button>
                </div>

                <LoadoutCardCompact loadout={item} lang={lang} />

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#2A3442]">
                  <button
                    type="button"
                    onClick={() => onLoadInBuilder(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#FFE800] text-[#0B0E11] font-semibold text-xs cursor-pointer"
                  >
                    <Hammer className="w-3.5 h-3.5" />
                    {t.armory.loadInBuilder}
                  </button>
                  <button
                    type="button"
                    onClick={() => onAddToPoisonPack(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#FF5533]/20 border border-[#FF5533] text-[#FFE800] text-xs cursor-pointer"
                  >
                    <Skull className="w-3.5 h-3.5" />
                    {t.armory.addToPoison}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onCopyToCategory(
                        item,
                        subTab === 'personal' ? 'blindbox' : 'personal'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#38BDF8] text-xs text-gray-200 cursor-pointer"
                  >
                    {subTab === 'personal'
                      ? t.armory.copyToBlindbox
                      : t.armory.copyToPersonal}
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicate(item)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {t.armory.duplicate}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(encodeLoadoutShareCode(item));
                      onToast(t.common.copied);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer"
                  >
                    {t.builder.copyShareCode}
                  </button>
                  <button
                    type="button"
                    onClick={() => exportLoadoutCardPng(item, lang)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-200 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PNG
                  </button>

                  {confirmDeleteId === item.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(item.id);
                        setConfirmDeleteId(null);
                      }}
                      className="ml-auto px-2.5 py-1.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t.armory.confirmDelete}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="ml-auto p-1.5 rounded text-gray-500 hover:text-red-400 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
