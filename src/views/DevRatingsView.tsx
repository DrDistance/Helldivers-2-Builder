import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  CheckCircle2,
  Clock,
  Copy,
  GitBranch,
  Hammer,
  Play,
  RotateCcw,
  Save,
  Search,
  Upload,
  Wrench,
} from 'lucide-react';
import {
  applyLiveRatingOverrides,
  catalog,
  getCurrentRatingOverrides,
  getItemName,
  matchesQuery,
  type CombatFront,
  type CrowdClearSplit,
  type RadarAxisKey,
  type RadarScores,
  type RatingOverrideEntry,
  type RatingsOverrideFile,
  type StratagemItem,
  type WeaponItem,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import { getItemDisplayTier } from '../utils/analyzer';
import { ItemIcon } from '../components/ItemIcon';
import { RadarChart } from '../components/RadarChart';
import { TIER_BADGE_STYLES } from '../components/tierStyles';
import { type ToastFn } from '../components/Toast';
import { Button, Chip, FRONT_ICONS, Panel, Segmented } from '../components/ui';

interface DevRatingsViewProps {
  lang: Lang;
  initialTarget?: { collection: 'weapons' | 'stratagems'; id: string; front: CombatFront } | null;
  onDirtyCountChange?: (count: number) => void;
  onGoToBuilder: () => void;
  onToast: ToastFn;
}

interface GitState {
  branch: string;
  dirtyRatings: boolean;
  otherDirtyFiles: string[];
  aheadCount: number;
  lastCommit: { hash: string; subject: string; date: string } | null;
}

interface ScheduleState {
  supported: boolean;
  enabled: boolean;
  taskName: string;
  nextRun: string | null;
  scheduleSummary: string;
}

type CategoryFilter =
  | 'all'
  | 'primary'
  | 'secondary'
  | 'throwable'
  | 'orbital'
  | 'eagle'
  | 'support_weapon'
  | 'backpack'
  | 'sentry'
  | 'emplacement'
  | 'vehicle';

type SortKey = 'name' | 'chaos' | RadarAxisKey;

const FRONTS: CombatFront[] = ['terminids', 'automatons', 'illuminate'];
const AXES: RadarAxisKey[] = [
  'crowdClear',
  'antiTank',
  'demolition',
  'control',
  'sustain',
  'selfDefense',
];

const AXIS_LABELS: Record<RadarAxisKey, { zh: string; en: string }> = {
  crowdClear: { zh: '清杂', en: 'Crowd' },
  antiTank: { zh: '反重甲', en: 'AT' },
  demolition: { zh: '拆迁', en: 'Demo' },
  control: { zh: '控场', en: 'Control' },
  sustain: { zh: '续航', en: 'Sustain' },
  selfDefense: { zh: '防身', en: 'Defense' },
};

const CATEGORY_OPTIONS: Array<{ id: CategoryFilter; zh: string; en: string }> = [
  { id: 'all', zh: '全部', en: 'All' },
  { id: 'primary', zh: '主武器', en: 'Primary' },
  { id: 'secondary', zh: '副武器', en: 'Secondary' },
  { id: 'throwable', zh: '投掷物', en: 'Throwable' },
  { id: 'orbital', zh: '轨道', en: 'Orbital' },
  { id: 'eagle', zh: '飞鹰', en: 'Eagle' },
  { id: 'support_weapon', zh: '支援武器', en: 'Support' },
  { id: 'backpack', zh: '背包', en: 'Backpack' },
  { id: 'sentry', zh: '哨戒炮', en: 'Sentry' },
  { id: 'emplacement', zh: '阵地', en: 'Emplace' },
  { id: 'vehicle', zh: '载具', en: 'Vehicle' },
];

function cloneOverrides(src: RatingsOverrideFile): RatingsOverrideFile {
  return JSON.parse(JSON.stringify(src)) as RatingsOverrideFile;
}

function round1(v: number): number {
  return Math.round(Math.max(0, Math.min(10, v)) * 10) / 10;
}

function getExplicitScope(
  entry: RatingOverrideEntry | undefined,
  front: CombatFront
): Partial<RadarScores & CrowdClearSplit> {
  if (!entry) return {};
  return { ...(entry.all ?? {}), ...(entry[front] ?? {}) };
}

function expandAllScope(entry: RatingOverrideEntry): RatingOverrideEntry {
  if (!entry.all) return { ...entry };
  const next: RatingOverrideEntry = { ...entry };
  const allObj = entry.all;
  delete next.all;
  for (const f of FRONTS) {
    next[f] = { ...allObj, ...(next[f] ?? {}) };
  }
  return next;
}

function describeEntryDiff(
  cur: RatingOverrideEntry | undefined,
  head: RatingOverrideEntry | undefined
): string[] {
  const diffs: string[] = [];
  if (JSON.stringify(cur ?? {}) === JSON.stringify(head ?? {})) return diffs;
  const curChaos = cur?.chaos;
  const headChaos = head?.chaos;
  if (curChaos !== headChaos) {
    diffs.push(`chaos ${headChaos ?? '-'}→${curChaos ?? '-'}`);
  }
  for (const f of FRONTS) {
    const cScope = getExplicitScope(cur, f);
    const hScope = getExplicitScope(head, f);
    const keys = new Set([...Object.keys(cScope), ...Object.keys(hScope)]);
    const fTag = f === 'terminids' ? '虫' : f === 'automatons' ? '机' : '光';
    for (const k of keys) {
      const cv = cScope[k as keyof typeof cScope];
      const hv = hScope[k as keyof typeof hScope];
      if (cv !== hv) {
        const axLabel = AXIS_LABELS[k as RadarAxisKey]?.zh ?? k;
        diffs.push(`${fTag}·${axLabel} ${hv ?? '-'}→${cv ?? '-'}`);
      }
    }
  }
  return diffs;
}

export function DevRatingsView({
  lang,
  initialTarget,
  onDirtyCountChange,
  onGoToBuilder,
  onToast,
}: DevRatingsViewProps) {
  const t = UI_TEXT[lang];
  const isZh = lang === 'zh';

  const [savedOverrides, setSavedOverrides] = useState<RatingsOverrideFile>(() =>
    cloneOverrides(getCurrentRatingOverrides())
  );
  const [headOverrides, setHeadOverrides] = useState<RatingsOverrideFile>(() =>
    cloneOverrides(getCurrentRatingOverrides())
  );
  const [draftOverrides, setDraftOverrides] = useState<RatingsOverrideFile>(() =>
    cloneOverrides(getCurrentRatingOverrides())
  );
  const [gitState, setGitState] = useState<GitState | null>(null);
  const [schedule, setSchedule] = useState<ScheduleState | null>(null);

  const [selected, setSelected] = useState<{ collection: 'weapons' | 'stratagems'; id: string }>(() =>
    initialTarget
      ? { collection: initialTarget.collection, id: initialTarget.id }
      : { collection: 'weapons', id: catalog.weapons[0]?.id || '' }
  );
  const [activeFront, setActiveFront] = useState<CombatFront>(
    () => initialTarget?.front ?? 'terminids'
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [onlyModified, setOnlyModified] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDesc, setSortDesc] = useState(true);

  const [showSyncPanel, setShowSyncPanel] = useState(false);
  const [commitMsg, setCommitMsg] = useState('');
  const [skipTestOnPush, setSkipTestOnPush] = useState(false);
  const [schedFreq, setSchedFreq] = useState<'daily' | 'weekly'>('daily');
  const [schedTime, setSchedTime] = useState('23:00');
  const [schedDay, setSchedDay] = useState('SUN');
  const [busy, setBusy] = useState<string | null>(null);
  const [cmdOutput, setCmdOutput] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (initialTarget) {
      setSelected({ collection: initialTarget.collection, id: initialTarget.id });
      setActiveFront(initialTarget.front);
    }
  }, [initialTarget]);

  const fetchDevState = useCallback(async () => {
    try {
      const res = await fetch('/__dev/state');
      if (!res.ok) return;
      const data = (await res.json()) as {
        overrides: RatingsOverrideFile;
        headOverrides: RatingsOverrideFile;
        git: GitState;
        schedule: ScheduleState;
      };
      setSavedOverrides(cloneOverrides(data.overrides));
      setHeadOverrides(cloneOverrides(data.headOverrides));
      setDraftOverrides(cloneOverrides(data.overrides));
      applyLiveRatingOverrides(data.overrides);
      setGitState(data.git);
      setSchedule(data.schedule);
    } catch {
      // ignore if outside dev server
    }
  }, []);

  useEffect(() => {
    fetchDevState();
  }, [fetchDevState]);

  const unsavedIds = useMemo(() => {
    const set = new Set<string>();
    for (const sec of ['weapons', 'stratagems'] as const) {
      const dMap = draftOverrides[sec];
      const sMap = savedOverrides[sec];
      for (const id of new Set([...Object.keys(dMap), ...Object.keys(sMap)])) {
        if (JSON.stringify(dMap[id] ?? {}) !== JSON.stringify(sMap[id] ?? {})) {
          set.add(`${sec}:${id}`);
        }
      }
    }
    return set;
  }, [draftOverrides, savedOverrides]);

  const gitModifiedDiffs = useMemo(() => {
    const list: Array<{
      collection: 'weapons' | 'stratagems';
      id: string;
      name: string;
      changes: string[];
    }> = [];
    for (const sec of ['weapons', 'stratagems'] as const) {
      const dMap = draftOverrides[sec];
      const hMap = headOverrides[sec];
      const items = sec === 'weapons' ? catalog.weapons : catalog.stratagems;
      const byId = new Map<string, WeaponItem | StratagemItem>(items.map((x) => [x.id, x]));
      for (const id of new Set([...Object.keys(dMap), ...Object.keys(hMap)])) {
        const changes = describeEntryDiff(dMap[id], hMap[id]);
        if (changes.length > 0) {
          const item = byId.get(id);
          list.push({
            collection: sec,
            id,
            name: item ? getItemName(sec, item, lang) : id,
            changes,
          });
        }
      }
    }
    return list;
  }, [draftOverrides, headOverrides, lang]);

  useEffect(() => {
    onDirtyCountChange?.(unsavedIds.size);
  }, [unsavedIds.size, onDirtyCountChange]);

  const updateDraft = useCallback((mutator: (draft: RatingsOverrideFile) => void) => {
    setDraftOverrides((prev) => {
      const next = cloneOverrides(prev);
      mutator(next);
      applyLiveRatingOverrides(next);
      return next;
    });
  }, []);

  const handleSaveToFile = useCallback(async (): Promise<boolean> => {
    setBusy('save');
    try {
      const res = await fetch('/__dev/ratings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draftOverrides),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !json.ok) {
        onToast(json.error || 'Save failed', { tone: 'error' });
        return false;
      }
      setSavedOverrides(cloneOverrides(draftOverrides));
      onToast(isZh ? '已写入 src/data/ratings-override.json' : 'Saved ratings-override.json', {
        tone: 'success',
      });
      return true;
    } catch (err) {
      onToast(String(err), { tone: 'error' });
      return false;
    } finally {
      setBusy(null);
    }
  }, [draftOverrides, isZh, onToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (unsavedIds.size > 0 && !busy) {
          void handleSaveToFile();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [unsavedIds.size, busy, handleSaveToFile]);

  const handleDiscardUnsaved = () => {
    const reverted = cloneOverrides(savedOverrides);
    setDraftOverrides(reverted);
    applyLiveRatingOverrides(reverted);
    onToast(isZh ? '已撤销未保存修改' : 'Reverted unsaved changes', { tone: 'info' });
  };

  const handleRunTests = async () => {
    setBusy('test');
    try {
      const res = await fetch('/__dev/test', { method: 'POST' });
      const data = (await res.json()) as { ok: boolean; output?: string; error?: string };
      setCmdOutput({ ok: data.ok, text: data.output || data.error || '' });
      onToast(
        data.ok
          ? isZh
            ? '单元测试全部通过'
            : 'All tests passed'
          : isZh
            ? '测试未通过，请查看下方输出'
            : 'Tests failed',
        { tone: data.ok ? 'success' : 'error' }
      );
    } finally {
      setBusy(null);
    }
  };

  const handlePushToGitHub = async () => {
    if (unsavedIds.size > 0) {
      const saved = await handleSaveToFile();
      if (!saved) return;
    }
    setBusy('push');
    try {
      const res = await fetch('/__dev/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: commitMsg.trim(),
          skipTest: skipTestOnPush,
        }),
      });
      const data = (await res.json()) as { ok: boolean; output?: string; error?: string };
      setCmdOutput({ ok: data.ok, text: data.output || data.error || '' });
      if (data.ok) {
        setCommitMsg('');
        await fetchDevState();
        onToast(isZh ? '已推送到 GitHub' : 'Pushed to GitHub', { tone: 'success' });
      } else {
        onToast(isZh ? '推送失败，请查看输出日志' : 'Push failed', { tone: 'error' });
      }
    } finally {
      setBusy(null);
    }
  };

  const handleScheduleAction = async (action: 'install' | 'remove') => {
    setBusy('schedule');
    try {
      const res = await fetch('/__dev/schedule', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          freq: schedFreq,
          time: schedTime,
          day: schedDay,
        }),
      });
      const data = (await res.json()) as {
        ok: boolean;
        output?: string;
        schedule?: ScheduleState;
      };
      if (data.schedule) setSchedule(data.schedule);
      if (data.output) setCmdOutput({ ok: data.ok, text: data.output });
      onToast(
        data.ok
          ? action === 'install'
            ? isZh
              ? '已启用 Windows 定时自动推送'
              : 'Scheduled auto-push enabled'
            : isZh
              ? '已关闭定时自动推送'
              : 'Scheduled auto-push removed'
          : isZh
            ? '定时任务操作失败'
            : 'Schedule update failed',
        { tone: data.ok ? 'success' : 'error' }
      );
    } finally {
      setBusy(null);
    }
  };

  const modifiedSet = useMemo(
    () => new Set(gitModifiedDiffs.map((d) => `${d.collection}:${d.id}`)),
    [gitModifiedDiffs]
  );

  const explorerItems = useMemo(() => {
    const all: Array<{
      collection: 'weapons' | 'stratagems';
      item: WeaponItem | StratagemItem;
      cat: string;
    }> = [
      ...catalog.weapons.map((w) => ({
        collection: 'weapons' as const,
        item: w,
        cat: w.category,
      })),
      ...catalog.stratagems.map((s) => ({
        collection: 'stratagems' as const,
        item: s,
        cat: s.kind,
      })),
    ];

    const filtered = all.filter((entry) => {
      if (category !== 'all' && entry.cat !== category) return false;
      if (onlyModified) {
        const key = `${entry.collection}:${entry.item.id}`;
        if (!unsavedIds.has(key) && !modifiedSet.has(key)) return false;
      }
      return matchesQuery(entry.collection, entry.item, query);
    });

    filtered.sort((a, b) => {
      if (sortKey === 'name') {
        const na = getItemName(a.collection, a.item, lang);
        const nb = getItemName(b.collection, b.item, lang);
        return sortDesc ? na.localeCompare(nb) : nb.localeCompare(na);
      }
      const va =
        sortKey === 'chaos'
          ? a.item.capabilities.chaos
          : a.item.capabilities.radarByFront[activeFront][sortKey];
      const vb =
        sortKey === 'chaos'
          ? b.item.capabilities.chaos
          : b.item.capabilities.radarByFront[activeFront][sortKey];
      return sortDesc ? vb - va : va - vb;
    });
    return filtered;
  }, [category, onlyModified, query, sortKey, sortDesc, activeFront, lang, unsavedIds, modifiedSet]);

  const currentItem = useMemo(() => {
    if (selected.collection === 'weapons') {
      return catalog.weapons.find((w) => w.id === selected.id) ?? catalog.weapons[0];
    }
    return catalog.stratagems.find((s) => s.id === selected.id) ?? catalog.stratagems[0];
  }, [selected]);

  const activeCol = selected.collection;
  const activeEntry = currentItem ? draftOverrides[activeCol][currentItem.id] : undefined;
  const headEntry = currentItem ? headOverrides[activeCol][currentItem.id] : undefined;
  const savedEntry = currentItem ? savedOverrides[activeCol][currentItem.id] : undefined;

  const setAxisValue = (axis: RadarAxisKey, val: number) => {
    if (!currentItem) return;
    const clamped = round1(val);
    updateDraft((draft) => {
      const prev = draft[activeCol][currentItem.id] ?? {};
      const expanded = expandAllScope(prev);
      expanded[activeFront] = { ...(expanded[activeFront] ?? {}), [axis]: clamped };
      draft[activeCol][currentItem.id] = expanded;
    });
  };

  const setSplitValue = (key: keyof CrowdClearSplit, val: number) => {
    if (!currentItem) return;
    const clamped = round1(val);
    updateDraft((draft) => {
      const prev = draft[activeCol][currentItem.id] ?? {};
      const expanded = expandAllScope(prev);
      expanded[activeFront] = { ...(expanded[activeFront] ?? {}), [key]: clamped };
      draft[activeCol][currentItem.id] = expanded;
    });
  };

  const clearSplitOverride = () => {
    if (!currentItem) return;
    updateDraft((draft) => {
      const prev = draft[activeCol][currentItem.id];
      if (!prev) return;
      const expanded = expandAllScope(prev);
      const scope = { ...(expanded[activeFront] ?? {}) };
      delete scope.chaffClear;
      delete scope.mediumKill;
      expanded[activeFront] = scope;
      draft[activeCol][currentItem.id] = expanded;
    });
  };

  const setChaosValue = (val: number) => {
    if (!currentItem) return;
    const clamped = round1(val);
    updateDraft((draft) => {
      const prev = draft[activeCol][currentItem.id] ?? {};
      draft[activeCol][currentItem.id] = { ...prev, chaos: clamped };
    });
  };

  const copyFrontToAll = () => {
    if (!currentItem) return;
    const curRadar = currentItem.capabilities.radarByFront[activeFront];
    updateDraft((draft) => {
      const prev = expandAllScope(draft[activeCol][currentItem.id] ?? {});
      for (const f of FRONTS) {
        prev[f] = { ...(prev[f] ?? {}), ...curRadar };
      }
      draft[activeCol][currentItem.id] = prev;
    });
    onToast(isZh ? '已将当前战线 6 维同步到三线' : 'Copied current front to all 3 fronts', {
      tone: 'info',
    });
  };

  const restoreItemToSaved = () => {
    if (!currentItem) return;
    updateDraft((draft) => {
      if (savedEntry) draft[activeCol][currentItem.id] = JSON.parse(JSON.stringify(savedEntry));
      else delete draft[activeCol][currentItem.id];
    });
  };

  const restoreItemToBase = () => {
    if (!currentItem) return;
    updateDraft((draft) => {
      const nextEntry: RatingOverrideEntry = {};
      for (const f of FRONTS) {
        nextEntry[f] = { ...currentItem.capabilities.baseRadarByFront[f] };
      }
      nextEntry.chaos = currentItem.capabilities.baseChaos;
      draft[activeCol][currentItem.id] = nextEntry;
    });
  };

  const currentRadar = currentItem?.capabilities.radarByFront[activeFront];
  const baseRadar = currentItem?.capabilities.baseRadarByFront[activeFront];
  const currentSplit = currentItem?.capabilities.crowdSplitByFront[activeFront];
  const currentChaos = currentItem?.capabilities.chaos ?? 0;
  const explicitFrontScope = activeEntry?.[activeFront] ?? activeEntry?.all;
  const hasSplitOverride =
    explicitFrontScope?.chaffClear !== undefined || explicitFrontScope?.mediumKill !== undefined;
  const displayTier = currentRadar ? getItemDisplayTier(currentRadar, currentChaos) : 'yong';
  const chaosPts =
    currentChaos >= 2.2
      ? Math.round(currentChaos * (activeCol === 'stratagems' ? 3.0 : 2.6))
      : 0;

  return (
    <div className="space-y-4">
      {/* Top Dev Control Bar */}
      <Panel
        bodyClassName="flex flex-wrap items-center justify-between gap-3"
        className="border-emerald-500/40"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 font-tactical font-bold text-xs">
            <Wrench className="w-3.5 h-3.5" />
            {isZh ? 'DEV 本地调参工作台' : 'DEV Ratings Workbench'}
          </span>
          {gitState && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-hd-bg border border-hd-border text-xs font-mono-tech text-gray-300">
              <GitBranch className="w-3 h-3 text-hd-blue" />
              {gitState.branch}
            </span>
          )}
          <span className="text-xs font-mono-tech text-amber-300">
            {isZh ? `未保存: ${unsavedIds.size}` : `Unsaved: ${unsavedIds.size}`}
          </span>
          <span className="text-xs font-mono-tech text-cyan-300">
            {isZh ? `待推送改动: ${gitModifiedDiffs.length}` : `Pending vs HEAD: ${gitModifiedDiffs.length}`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="primary"
            icon={Save}
            disabled={unsavedIds.size === 0 || Boolean(busy)}
            onClick={() => void handleSaveToFile()}
          >
            {isZh ? '保存 (Ctrl+S)' : 'Save (Ctrl+S)'}
          </Button>
          <Button
            icon={RotateCcw}
            disabled={unsavedIds.size === 0 || Boolean(busy)}
            onClick={handleDiscardUnsaved}
          >
            {isZh ? '撤销未保存' : 'Discard'}
          </Button>
          <Button icon={Play} disabled={Boolean(busy)} onClick={() => void handleRunTests()}>
            {busy === 'test' ? (isZh ? '测试中...' : 'Testing...') : isZh ? '运行测试' : 'Run Tests'}
          </Button>
          <Button
            variant="info"
            icon={Upload}
            onClick={() => setShowSyncPanel((v) => !v)}
            aria-expanded={showSyncPanel}
          >
            {isZh ? 'GitHub 推送 / 定时' : 'GitHub Push / Schedule'}
          </Button>
          <Button icon={Hammer} onClick={onGoToBuilder}>
            {isZh ? '回配装工坊验算' : 'Test in Builder'}
          </Button>
        </div>
      </Panel>

      {/* Collapsible GitHub Sync & Schedule Panel */}
      {showSyncPanel && (
        <Panel className="border-hd-blue/50 animate-reveal" bodyClassName="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Left: Diff summary vs HEAD */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-gray-200">
                <span>
                  {isZh
                    ? `相对于 HEAD 的数值改动 (${gitModifiedDiffs.length} 项)`
                    : `Changes vs Git HEAD (${gitModifiedDiffs.length})`}
                </span>
                {gitState?.lastCommit && (
                  <span className="font-mono-tech text-gray-400">
                    HEAD: {gitState.lastCommit.hash}
                  </span>
                )}
              </div>
              {gitState && gitState.otherDirtyFiles.length > 0 && (
                <div className="text-[11px] text-amber-300 bg-amber-950/30 border border-amber-700/40 rounded px-2.5 py-1.5">
                  {isZh
                    ? `工作区另有 ${gitState.otherDirtyFiles.length} 个非数值文件未提交；推送数值时只会单独暂存 ratings-override.json，不会误推其他文件。`
                    : `${gitState.otherDirtyFiles.length} other dirty file(s) exist; push only stages ratings-override.json.`}
                </div>
              )}
              <div className="max-h-48 overflow-y-auto rounded bg-hd-bg border border-hd-border p-2.5 space-y-1.5 text-xs">
                {gitModifiedDiffs.length === 0 ? (
                  <div className="text-gray-400">
                    {isZh ? '当前数值与 Git HEAD 一致，无待推送改动。' : 'No rating diffs vs HEAD.'}
                  </div>
                ) : (
                  gitModifiedDiffs.map((d) => (
                    <div key={`${d.collection}:${d.id}`} className="border-b border-hd-border/50 pb-1 last:border-0">
                      <div className="font-semibold text-hd-yellow">{d.name}</div>
                      <div className="font-mono-tech text-[11px] text-gray-300">
                        {d.changes.join(' | ')}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Right: Manual push + Windows Schedule */}
            <div className="space-y-3">
              <div className="space-y-2 p-3 rounded bg-hd-bg border border-hd-border">
                <div className="text-xs font-semibold text-white">
                  {isZh ? '一键提交并推送到 GitHub' : 'Commit & Push to GitHub'}
                </div>
                <input
                  type="text"
                  value={commitMsg}
                  onChange={(e) => setCommitMsg(e.target.value)}
                  placeholder={
                    isZh
                      ? '留空将自动生成改动摘要 commit message...'
                      : 'Leave blank for auto-generated summary...'
                  }
                  className="w-full h-8 px-2.5 rounded bg-hd-surface border border-hd-border text-xs text-white outline-none focus:border-hd-blue"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs text-gray-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={!skipTestOnPush}
                      onChange={(e) => setSkipTestOnPush(!e.target.checked)}
                    />
                    {isZh ? '推送前自动运行单元测试 (推荐)' : 'Run pnpm test before push'}
                  </label>
                  <Button
                    variant="primary"
                    icon={Upload}
                    disabled={Boolean(busy)}
                    onClick={() => void handlePushToGitHub()}
                  >
                    {busy === 'push'
                      ? isZh
                        ? '推送中...'
                        : 'Pushing...'
                      : isZh
                        ? '保存并推送 GitHub'
                        : 'Save & Push'}
                  </Button>
                </div>
              </div>

              <div className="space-y-2 p-3 rounded bg-hd-bg border border-hd-border">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-hd-yellow" />
                    {isZh ? '定期自动推送 (Windows 任务计划)' : 'Periodic Auto-Push (Windows)'}
                  </span>
                  <span
                    className={`font-mono-tech ${
                      schedule?.enabled ? 'text-hd-green' : 'text-gray-400'
                    }`}
                  >
                    {schedule?.enabled
                      ? `${isZh ? '已启用' : 'Active'}: ${schedule.scheduleSummary}`
                      : isZh
                        ? '未启用'
                        : 'Disabled'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <select
                    value={schedFreq}
                    onChange={(e) => setSchedFreq(e.target.value as 'daily' | 'weekly')}
                    className="h-8 px-2 rounded bg-hd-surface border border-hd-border text-white"
                  >
                    <option value="daily">{isZh ? '每天' : 'Daily'}</option>
                    <option value="weekly">{isZh ? '每周' : 'Weekly'}</option>
                  </select>
                  {schedFreq === 'weekly' && (
                    <select
                      value={schedDay}
                      onChange={(e) => setSchedDay(e.target.value)}
                      className="h-8 px-2 rounded bg-hd-surface border border-hd-border text-white"
                    >
                      {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="time"
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    className="h-8 px-2 rounded bg-hd-surface border border-hd-border text-white font-mono-tech"
                  />
                  <Button
                    variant="info"
                    disabled={Boolean(busy) || schedule?.supported === false}
                    onClick={() => void handleScheduleAction('install')}
                  >
                    {isZh ? '启用 / 更新' : 'Enable / Update'}
                  </Button>
                  {schedule?.enabled && (
                    <Button
                      disabled={Boolean(busy)}
                      onClick={() => void handleScheduleAction('remove')}
                    >
                      {isZh ? '关闭定时' : 'Disable'}
                    </Button>
                  )}
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-400 font-mono-tech">
                  <span>CLI: pnpm push-ratings</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText('pnpm push-ratings');
                      onToast('Copied: pnpm push-ratings', { tone: 'info' });
                    }}
                    className="inline-flex items-center gap-1 hover:text-white cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    {t.common.copy}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </Panel>
      )}

      {cmdOutput && (
        <div
          className={`rounded-lg border p-3 text-xs font-mono-tech whitespace-pre-wrap max-h-48 overflow-y-auto ${
            cmdOutput.ok
              ? 'bg-emerald-950/30 border-emerald-700/50 text-emerald-200'
              : 'bg-red-950/30 border-red-700/50 text-red-200'
          }`}
        >
          <div className="flex items-center justify-between mb-1 font-sans font-semibold">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {cmdOutput.ok ? 'OK' : 'ERROR'}
            </span>
            <button
              type="button"
              onClick={() => setCmdOutput(null)}
              className="text-gray-400 hover:text-white cursor-pointer"
            >
              ×
            </button>
          </div>
          {cmdOutput.text}
        </div>
      )}

      {/* Main 2-Column Workbench */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Explorer */}
        <Panel className="lg:col-span-5" bodyClassName="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.common.searchPlaceholder}
              className="w-full h-9 pl-8 pr-3 rounded bg-hd-bg border border-hd-border text-xs text-white outline-none focus:border-hd-yellow"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_OPTIONS.map((opt) => (
              <Chip
                key={opt.id}
                selected={category === opt.id}
                onClick={() => setCategory(opt.id)}
              >
                {isZh ? opt.zh : opt.en}
              </Chip>
            ))}
            <Chip
              tone="multi"
              selected={onlyModified}
              onClick={() => setOnlyModified((v) => !v)}
            >
              {isZh ? '仅看已改' : 'Modified'}
            </Chip>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-gray-400 font-mono-tech">
              {explorerItems.length} {isZh ? '项' : 'items'}
            </span>
            <div className="flex items-center gap-1.5">
              <select
                value={sortKey}
                onChange={(e) => setSortKey(e.target.value as SortKey)}
                className="h-7 px-2 rounded bg-hd-bg border border-hd-border text-xs text-white"
              >
                <option value="name">{isZh ? '按名称' : 'Name'}</option>
                <option value="chaos">{isZh ? '按混乱度' : 'Chaos'}</option>
                {AXES.map((ax) => (
                  <option key={ax} value={ax}>
                    {isZh ? `按${AXIS_LABELS[ax].zh}` : AXIS_LABELS[ax].en}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSortDesc((v) => !v)}
                className="h-7 px-2 rounded bg-hd-bg border border-hd-border text-gray-300 hover:text-white cursor-pointer inline-flex items-center gap-1"
              >
                <ArrowDownUp className="w-3 h-3" />
                {sortDesc ? '↓' : '↑'}
              </button>
            </div>
          </div>

          <div className="max-h-[62vh] overflow-y-auto space-y-1 pr-1">
            {explorerItems.map((entry) => {
              const isSel =
                selected.collection === entry.collection && selected.id === entry.item.id;
              const key = `${entry.collection}:${entry.item.id}`;
              const isUnsaved = unsavedIds.has(key);
              const isGitMod = modifiedSet.has(key);
              const r = entry.item.capabilities.radarByFront[activeFront];
              const c = entry.item.capabilities.chaos;
              const tier = getItemDisplayTier(r, c);
              const metricVal =
                sortKey === 'name'
                  ? c.toFixed(1)
                  : sortKey === 'chaos'
                    ? c.toFixed(1)
                    : r[sortKey].toFixed(1);

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() =>
                    setSelected({ collection: entry.collection, id: entry.item.id })
                  }
                  className={`w-full flex items-center gap-2.5 p-2 rounded border text-left transition-colors cursor-pointer ${
                    isSel
                      ? 'bg-hd-yellow/10 border-hd-yellow text-white'
                      : 'bg-hd-bg border-hd-border/80 text-gray-200 hover:border-gray-500'
                  }`}
                >
                  <ItemIcon
                    localIcon={entry.item.localIcon}
                    remoteIcon={entry.item.remoteIcon}
                    alt={entry.item.name}
                    className="w-9 h-9 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium truncate">
                        {getItemName(entry.collection, entry.item, lang)}
                      </span>
                      {isUnsaved && (
                        <span
                          title={isZh ? '未保存' : 'Unsaved'}
                          className="w-2 h-2 rounded-full bg-amber-400 shrink-0"
                        />
                      )}
                      {!isUnsaved && isGitMod && (
                        <span
                          title={isZh ? '已保存待推送' : 'Saved vs HEAD'}
                          className="w-2 h-2 rounded-full bg-cyan-400 shrink-0"
                        />
                      )}
                    </div>
                    <div className="text-[11px] font-mono-tech text-gray-400 truncate">
                      {entry.item.id}
                    </div>
                  </div>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-tactical font-bold border ${TIER_BADGE_STYLES[tier]}`}
                  >
                    {t.analyzer.tierLabels[tier]}
                  </span>
                  <span className="w-8 text-right text-xs font-mono-tech text-hd-yellow">
                    {metricVal}
                  </span>
                </button>
              );
            })}
          </div>
        </Panel>

        {/* Right Inspector & Sliders */}
        {currentItem && currentRadar && baseRadar && (
          <Panel className="lg:col-span-7" bodyClassName="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ItemIcon
                  localIcon={currentItem.localIcon}
                  remoteIcon={currentItem.remoteIcon}
                  alt={currentItem.name}
                  className="w-14 h-14 shrink-0"
                />
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white truncate">
                    {getItemName(activeCol, currentItem, lang)}
                  </h2>
                  <p className="text-xs font-mono-tech text-gray-400 truncate">
                    {currentItem.name} · {currentItem.id}
                  </p>
                  <div className="flex flex-wrap gap-1.5 mt-1 text-[11px] font-mono-tech">
                    <span className="px-1.5 py-0.5 rounded bg-hd-bg border border-hd-border text-gray-300">
                      pen: {currentItem.capabilities.maxPenetration}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-hd-bg border border-hd-border text-gray-300">
                      demo: {currentItem.capabilities.maxDemolition}
                      {currentItem.capabilities.hasExplosive20Demo ? ' (20+exp)' : ''}
                    </span>
                    {currentItem.capabilities.elements.map((el) => (
                      <span
                        key={el}
                        className="px-1.5 py-0.5 rounded bg-hd-bg border border-hd-border text-amber-300"
                      >
                        {t.elements[el] ?? el}
                      </span>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button onClick={restoreItemToSaved}>
                  {isZh ? '还原已保存' : 'Reset Saved'}
                </Button>
                <Button onClick={restoreItemToBase}>
                  {isZh ? '恢复算法初值' : 'Reset Base'}
                </Button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-hd-border/70">
              <Segmented<CombatFront>
                ariaLabel={t.analyzer.previewFrontLabel}
                value={activeFront}
                onChange={setActiveFront}
                options={FRONTS.map((f) => ({
                  id: f,
                  label: t.fronts[f],
                  icon: FRONT_ICONS[f],
                }))}
              />
              <Button onClick={copyFrontToAll}>
                {isZh ? '同步当前战线到三线' : 'Copy Front to All 3'}
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              <div className="md:col-span-5 flex flex-col items-center">
                <RadarChart
                  radar={currentRadar}
                  reference={baseRadar}
                  tier={displayTier}
                  lang={lang}
                  size={210}
                />
                <span className="text-[11px] text-gray-400 mt-1">
                  {isZh ? '虚线 = 算法初值 (base)' : 'Dashed = base heuristic'}
                </span>
              </div>

              <div className="md:col-span-7 space-y-2.5">
                {AXES.map((ax) => {
                  const val = currentRadar[ax];
                  const baseVal = baseRadar[ax];
                  const headVal = getExplicitScope(headEntry, activeFront)[ax];
                  return (
                    <div key={ax} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-gray-200">
                          {isZh ? AXIS_LABELS[ax].zh : AXIS_LABELS[ax].en}
                        </span>
                        <div className="flex items-center gap-2 font-mono-tech text-[11px] text-gray-400">
                          <span>base: {baseVal.toFixed(1)}</span>
                          {headVal !== undefined && headVal !== val && (
                            <span className="text-cyan-300">HEAD: {headVal.toFixed(1)}</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAxisValue(ax, val - 0.2)}
                          className="w-7 h-7 rounded bg-hd-bg border border-hd-border text-xs text-gray-300 hover:text-white cursor-pointer"
                        >
                          -
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={10}
                          step={0.1}
                          value={val}
                          onChange={(e) => setAxisValue(ax, Number(e.target.value))}
                          className="flex-1 accent-hd-yellow"
                        />
                        <button
                          type="button"
                          onClick={() => setAxisValue(ax, val + 0.2)}
                          className="w-7 h-7 rounded bg-hd-bg border border-hd-border text-xs text-gray-300 hover:text-white cursor-pointer"
                        >
                          +
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={10}
                          step={0.1}
                          value={val}
                          onChange={(e) => setAxisValue(ax, Number(e.target.value))}
                          className="w-14 h-7 px-1.5 rounded bg-hd-bg border border-hd-border text-xs font-mono-tech text-hd-yellow text-right"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Crowd Split (chaffClear / mediumKill) */}
            {currentSplit && (
              <div className="p-3 rounded bg-hd-bg border border-hd-border space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-gray-200">
                    {isZh ? '清杂细项拆分 (轻杂 / 中甲)' : 'Crowd Split (Chaff / Medium)'}
                    <span className="ml-2 text-[11px] font-mono-tech text-gray-400">
                      {hasSplitOverride
                        ? isZh
                          ? '[已手动覆盖]'
                          : '[Overridden]'
                        : isZh
                          ? '[自动推导]'
                          : '[Derived]'}
                    </span>
                  </span>
                  {hasSplitOverride && (
                    <button
                      type="button"
                      onClick={clearSplitOverride}
                      className="text-xs text-hd-blue hover:underline cursor-pointer"
                    >
                      {isZh ? '恢复自动推导' : 'Use Derived'}
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(['chaffClear', 'mediumKill'] as const).map((sk) => (
                    <div key={sk} className="flex items-center gap-2 text-xs">
                      <span className="w-16 text-gray-300">
                        {sk === 'chaffClear'
                          ? isZh
                            ? '轻杂'
                            : 'Chaff'
                          : isZh
                            ? '中甲'
                            : 'Medium'}
                      </span>
                      <input
                        type="range"
                        min={0}
                        max={10}
                        step={0.1}
                        value={currentSplit[sk]}
                        onChange={(e) => setSplitValue(sk, Number(e.target.value))}
                        className="flex-1 accent-hd-blue"
                      />
                      <input
                        type="number"
                        min={0}
                        max={10}
                        step={0.1}
                        value={currentSplit[sk]}
                        onChange={(e) => setSplitValue(sk, Number(e.target.value))}
                        className="w-14 h-7 px-1.5 rounded bg-hd-surface border border-hd-border font-mono-tech text-hd-blue text-right"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Global Chaos Slider */}
            <div className="p-3 rounded bg-hd-bg border border-hd-border space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-amber-300">
                  {isZh ? '全局混乱 / 友伤指数 (chaos)' : 'Global Chaos / TK (chaos)'}
                </span>
                <span className="font-mono-tech text-gray-300">
                  base: {currentItem.capabilities.baseChaos.toFixed(1)} ·{' '}
                  {chaosPts > 0
                    ? isZh
                      ? `计入整套 +${chaosPts} 分`
                      : `Loadout +${chaosPts} pts`
                    : isZh
                      ? '<2.2 不计分'
                      : '<2.2 uncounted'}
                  {currentChaos >= 7.0 ? (isZh ? ' · 单件标「乱」' : ' · Item CHAOS') : ''}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChaosValue(currentChaos - 0.2)}
                  className="w-7 h-7 rounded bg-hd-surface border border-hd-border text-xs text-gray-300 hover:text-white cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={0.1}
                  value={currentChaos}
                  onChange={(e) => setChaosValue(Number(e.target.value))}
                  className="flex-1 accent-hd-orange"
                />
                <button
                  type="button"
                  onClick={() => setChaosValue(currentChaos + 0.2)}
                  className="w-7 h-7 rounded bg-hd-surface border border-hd-border text-xs text-gray-300 hover:text-white cursor-pointer"
                >
                  +
                </button>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={currentChaos}
                  onChange={(e) => setChaosValue(Number(e.target.value))}
                  className="w-14 h-7 px-1.5 rounded bg-hd-surface border border-hd-border text-xs font-mono-tech text-amber-300 text-right"
                />
              </div>
            </div>
          </Panel>
        )}
      </div>
    </div>
  );
}
