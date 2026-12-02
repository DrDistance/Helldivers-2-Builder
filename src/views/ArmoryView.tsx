import { useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CheckSquare,
  Copy,
  Dices,
  Download,
  Hammer,
  Biohazard,
  Link2,
  Search,
  Send,
  Shield,
  Skull,
  Sparkles,
  Square,
  Star,
  Trash2,
  Upload,
  Files,
  DatabaseBackup,
} from 'lucide-react';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { ArmoryCategory, FrontTag, Loadout, WarbondProfile } from '../types/loadout';
import { analyzeLoadout } from '../utils/analyzer';
import { buildShareLink } from '../utils/clipboard';
import {
  decodeLoadoutShareCode,
  encodeLoadoutShareCode,
  encodePoisonPack,
  formatChatFriendlyCode,
} from '../utils/codec';
import { exportLoadoutCardPng } from '../utils/exportCard';
import { getArmoryCategory, type AnalyzerConfig } from '../utils/storage';
import { getModifierMeta, getSubfactionMeta, normalizeModifiers, normalizeSubfaction } from '../utils/subfactions';
import { LoadoutCardCompact } from '../components/LoadoutCardCompact';
import { TIER_BADGE_STYLES } from '../components/tierStyles';
import { copyAndToast, type ToastFn } from '../components/Toast';
import { Button, Chip, EmptyState, FrontIcon, IconButton, Menu, Panel } from '../components/ui';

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
  onToast: ToastFn;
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
  const [shareCodeInput, setShareCodeInput] = useState('');
  const [selectedBlindboxIds, setSelectedBlindboxIds] = useState<Set<string>>(() => new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const personalItems = useMemo(() => armory.filter((item) => getArmoryCategory(item) === 'personal'), [armory]);
  const blindboxItems = useMemo(() => armory.filter((item) => getArmoryCategory(item) === 'blindbox'), [armory]);
  const activeList = subTab === 'personal' ? personalItems : blindboxItems;

  // Analysis is relatively expensive; compute once per armory/config change, not on every keystroke.
  const analyses = useMemo(
    () => new Map(armory.map((item) => [item.id, analyzeLoadout(item, analyzerConfig)])),
    [armory, analyzerConfig]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeList.filter((item) => {
      if (favOnly && !item.favorite) return false;
      if (frontFilter !== 'all' && item.front !== frontFilter) return false;
      if (!q) return true;
      const sf = normalizeSubfaction(item.front, item.subfaction);
      const sfMeta = sf !== 'standard' ? getSubfactionMeta(sf) : undefined;
      const modMatch = normalizeModifiers(item.front, item.modifiers).some((m) => {
        const meta = getModifierMeta(m);
        return meta && (meta.labelZh.toLowerCase().includes(q) || meta.labelEn.toLowerCase().includes(q));
      });
      return (
        item.name.toLowerCase().includes(q) ||
        (item.note || '').toLowerCase().includes(q) ||
        Boolean(sfMeta && (sfMeta.labelZh.toLowerCase().includes(q) || sfMeta.labelEn.toLowerCase().includes(q))) ||
        modMatch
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

  const handleSealSelectedAndCopy = () => {
    const targets = selectedBlindboxItems.length > 0 ? selectedBlindboxItems : blindboxItems;
    if (targets.length === 0) return;
    const code = encodePoisonPack(authorName, targets, warbondProfile);
    return copyAndToast(
      formatChatFriendlyCode(authorName, targets.length, code, lang),
      t.common.copied,
      t.common.copyFailed,
      onToast
    );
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
      const parsed = JSON.parse(await file.text());
      if (Array.isArray(parsed)) {
        const stamped = parsed.map((item: Loadout) => ({
          ...item,
          armoryCategory:
            item.armoryCategory === 'blindbox' || item.armoryCategory === 'personal' ? item.armoryCategory : subTab,
        }));
        onImportLoadouts(stamped);
        onToast(t.armory.importedCount(stamped.length));
      } else {
        onToast(t.builder.invalidCode, { tone: 'error' });
      }
    } catch {
      onToast(t.builder.invalidCode, { tone: 'error' });
    }
    e.target.value = '';
  };

  const handleImportShareCode = () => {
    const res = decodeLoadoutShareCode(shareCodeInput);
    if (!res.ok) {
      onToast(t.builder.invalidCode, { tone: 'error' });
      return;
    }
    onImportLoadouts([{ ...res.loadout, armoryCategory: subTab }]);
    setShareCodeInput('');
    onToast(
      res.unknownCount > 0
        ? `(${res.unknownCount}) ${t.common.unknownItemsWarning}`
        : subTab === 'blindbox'
          ? t.builder.savedBlindboxMsg
          : t.builder.savedPersonalMsg,
      { tone: res.unknownCount > 0 ? 'info' : 'success' }
    );
  };

  const isBlind = subTab === 'blindbox';

  return (
    <div className="space-y-4">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center gap-2" role="tablist">
        {(
          [
            { id: 'personal', label: t.armory.personalTab, icon: Shield, count: personalItems.length },
            { id: 'blindbox', label: t.armory.blindboxTab, icon: Skull, count: blindboxItems.length },
          ] as const
        ).map((tab) => {
          const active = subTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-2 h-10 px-4 rounded font-tactical font-semibold text-sm cursor-pointer border transition-colors ${
                active
                  ? tab.id === 'blindbox'
                    ? 'bg-hd-hazard border-hd-hazard text-white'
                    : 'bg-hd-yellow border-hd-yellow text-hd-bg'
                  : 'bg-hd-surface border-hd-border text-gray-300 hover:text-white hover:border-gray-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
              <span className={`px-1.5 py-0.5 rounded text-xs font-mono-tech ${active ? 'bg-black/25' : 'bg-hd-surface-2 text-gray-300'}`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Toolbar */}
      <Panel bodyClassName="space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.common.searchPlaceholder}
              className="w-full h-10 pl-9 pr-3 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-sm text-white placeholder:text-gray-500"
            />
          </div>
          <Menu
            label={t.armory.backupMenu}
            items={[
              { label: t.armory.exportJson, icon: Download, onSelect: handleExportJson },
              { label: t.armory.importJson, icon: Upload, onSelect: () => fileInputRef.current?.click() },
            ]}
            trigger={({ open, toggle }) => (
              <Button icon={DatabaseBackup} onClick={toggle} aria-expanded={open} className="h-10">
                <span className="hidden sm:inline">{t.armory.backupMenu}</span>
              </Button>
            )}
          />
          <input ref={fileInputRef} type="file" accept="application/json" className="hidden" onChange={handleImportJson} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'any', 'terminids', 'automatons', 'illuminate'] as const).map((f) => (
            <Chip key={f} selected={frontFilter === f} onClick={() => setFrontFilter(f)}>
              {f !== 'all' && <FrontIcon front={f} />}
              {f === 'all' ? t.common.all : t.fronts[f]}
            </Chip>
          ))}
          <Chip tone="multi" selected={favOnly} onClick={() => setFavOnly((v) => !v)}>
            <Star className="w-3.5 h-3.5" fill={favOnly ? 'currentColor' : 'none'} />
            {t.armory.favoritesOnly}
          </Chip>

          <div className="flex items-center gap-1.5 w-full md:w-auto md:ml-auto">
            <input
              type="text"
              value={shareCodeInput}
              onChange={(e) => setShareCodeInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleImportShareCode()}
              placeholder={t.builder.importPrompt}
              className="flex-1 md:w-60 h-8 px-2.5 rounded bg-hd-bg border border-hd-border focus:border-hd-blue outline-none text-xs text-white placeholder:text-gray-500"
            />
            <Button variant="info" size="sm" onClick={handleImportShareCode} disabled={!shareCodeInput.trim()}>
              {t.builder.importShareCode}
            </Button>
          </div>
        </div>

        {isBlind && blindboxItems.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-hd-border">
            <Button size="sm" icon={CheckSquare} onClick={() => setSelectedBlindboxIds(new Set(blindboxItems.map((i) => i.id)))}>
              {t.armory.selectAll}
            </Button>
            {selectedBlindboxIds.size > 0 && (
              <Button size="sm" variant="ghost" onClick={() => setSelectedBlindboxIds(new Set())}>
                {t.armory.clearSelection}
              </Button>
            )}
            <Button
              size="sm"
              variant="danger"
              icon={Send}
              disabled={selectedBlindboxItems.length === 0}
              onClick={() => {
                onAddBatchToPoisonPack(selectedBlindboxItems);
                setSelectedBlindboxIds(new Set());
              }}
            >
              {t.armory.sendSelectedToPack} ({selectedBlindboxItems.length})
            </Button>
            <Button size="sm" variant="primary" icon={Copy} onClick={handleSealSelectedAndCopy}>
              {t.armory.sealSelectedAndCopy} ({selectedBlindboxItems.length > 0 ? selectedBlindboxItems.length : blindboxItems.length})
            </Button>
            <Button size="sm" variant="poison" icon={Dices} onClick={handleRandomPickThree} className="sm:ml-auto">
              {t.armory.randomPickToPack}
            </Button>
          </div>
        )}
      </Panel>

      {/* List */}
      {activeList.length === 0 ? (
        <EmptyState
          icon={isBlind ? Biohazard : Shield}
          actions={
            <>
              <Button
                variant={isBlind ? 'danger' : 'primary'}
                icon={Sparkles}
                onClick={isBlind ? onLoadBlindBoxPresets : onLoadStarterPresets}
              >
                {isBlind ? t.armory.loadBlindboxPresets : t.armory.loadPresets}
              </Button>
              <Button icon={Hammer} iconClassName="text-hd-yellow" onClick={onGoToBuilder}>
                {t.nav.builder}
              </Button>
            </>
          }
          className="p-10"
        >
          {isBlind ? t.armory.emptyBlindbox : t.armory.emptyPersonal}
        </EmptyState>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Search}>{t.armory.noMatches}</EmptyState>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {filtered.map((item) => {
            const isSelected = selectedBlindboxIds.has(item.id);
            const itemAnalysis = analyses.get(item.id);
            const toxicity = isBlind ? itemAnalysis?.toxicityScore : undefined;
            const otherCategory: ArmoryCategory = isBlind ? 'personal' : 'blindbox';

            return (
              <article
                key={item.id}
                className={`rounded-lg border p-3 sm:p-4 space-y-3 transition-colors ${
                  isBlind && isSelected ? 'border-hd-hazard bg-hd-hazard/5' : 'border-hd-border bg-hd-surface'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    {isBlind && (
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={isSelected}
                        aria-label={item.name}
                        onClick={() => toggleSelectBlindbox(item.id)}
                        className="mt-0.5 -ml-1 size-8 inline-flex items-center justify-center text-hd-yellow cursor-pointer shrink-0"
                      >
                        {isSelected ? <CheckSquare className="w-5 h-5" /> : <Square className="w-5 h-5 text-gray-400 hover:text-gray-200" />}
                      </button>
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="font-tactical font-bold text-base text-hd-yellow mr-1">{item.name}</h3>
                        {itemAnalysis?.tier && (
                          <span
                            title={t.analyzer.tierDesc[itemAnalysis.tier]}
                            className={`hud-chamfer-sm px-1.5 py-0.5 border text-xs font-tactical font-black leading-none ${TIER_BADGE_STYLES[itemAnalysis.tier]}`}
                          >
                            {t.analyzer.tierLabels[itemAnalysis.tier]}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-hd-bg border border-hd-border text-xs text-gray-300">
                          <FrontIcon front={item.front} className="w-3 h-3" />
                          {t.fronts[item.front]}
                        </span>
                        {(() => {
                          const sf = normalizeSubfaction(item.front, item.subfaction);
                          const sfMeta = sf !== 'standard' ? getSubfactionMeta(sf) : undefined;
                          const mods = normalizeModifiers(item.front, item.modifiers);
                          return (
                            <>
                              {sfMeta && (
                                <span className="px-2 py-0.5 rounded bg-hd-yellow/15 border border-hd-yellow/40 text-xs text-hd-yellow">
                                  {lang === 'zh' ? sfMeta.labelZh : sfMeta.labelEn}
                                </span>
                              )}
                              {mods.map((m) => {
                                const meta = getModifierMeta(m);
                                if (!meta) return null;
                                return (
                                  <span
                                    key={m}
                                    className="px-2 py-0.5 rounded bg-hd-blue/15 border border-hd-blue/40 text-xs text-hd-blue"
                                  >
                                    {lang === 'zh' ? meta.labelZh : meta.labelEn}
                                  </span>
                                );
                              })}
                            </>
                          );
                        })()}
                        {toxicity !== undefined && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-hd-hazard/20 border border-hd-hazard/60 text-xs font-mono-tech text-amber-200">
                            <Biohazard className="w-3 h-3" />
                            {t.armory.toxicityBadge} {toxicity}
                          </span>
                        )}
                      </div>
                      {item.note && <p className="text-xs text-gray-300 italic mt-1">“{item.note}”</p>}
                    </div>
                  </div>

                  <IconButton
                    icon={Star}
                    label={t.armory.favoritesOnly}
                    active={item.favorite}
                    aria-pressed={!!item.favorite}
                    onClick={() => onToggleFavorite(item.id)}
                    iconClassName={item.favorite ? 'fill-current' : ''}
                  />
                </div>

                <LoadoutCardCompact loadout={item} lang={lang} />

                <div className="flex items-center gap-2 pt-2.5 border-t border-hd-border">
                  <Button variant="primary" size="sm" icon={Hammer} onClick={() => onLoadInBuilder(item)}>
                    {t.armory.loadInBuilder}
                  </Button>
                  <Button variant="poison" size="sm" icon={Skull} onClick={() => onAddToPoisonPack(item)}>
                    {t.armory.addToPoison}
                  </Button>
                  <div className="ml-auto">
                    <Menu
                      label={t.common.more}
                      direction="up"
                      items={[
                        {
                          label: isBlind ? t.armory.copyToPersonal : t.armory.copyToBlindbox,
                          icon: ArrowRightLeft,
                          onSelect: () => onCopyToCategory(item, otherCategory),
                        },
                        { label: t.armory.duplicate, icon: Files, onSelect: () => onDuplicate(item) },
                        {
                          label: t.common.copyShareLink,
                          icon: Link2,
                          onSelect: () =>
                            copyAndToast(buildShareLink(encodeLoadoutShareCode(item)), t.common.linkCopied, t.common.copyFailed, onToast),
                        },
                        {
                          label: t.builder.copyShareCode,
                          icon: Copy,
                          onSelect: () => copyAndToast(encodeLoadoutShareCode(item), t.common.copied, t.common.copyFailed, onToast),
                        },
                        { label: t.builder.exportPng, icon: Download, onSelect: () => exportLoadoutCardPng(item, lang) },
                        { label: t.common.delete, icon: Trash2, danger: true, onSelect: () => onDelete(item.id) },
                      ]}
                    />
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
