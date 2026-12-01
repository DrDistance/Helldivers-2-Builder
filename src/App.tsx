import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { createBlindBoxPresets, createStarterPresets } from './data/starterPresets';
import { catalog, subscribeRatingsChange, type CombatFront } from './data/catalog';
import { UI_TEXT, type Lang } from './i18n/ui';
import type { ArmoryCategory, Loadout, WarbondProfile } from './types/loadout';
import {
  getArmoryCategory,
  loadAnalyzerConfig,
  loadArmory,
  loadAuthorName,
  loadCauldronState,
  loadDraftLoadout,
  loadLang,
  loadOutgoingPack,
  loadWarbondProfile,
  saveAnalyzerConfig,
  saveArmory,
  saveAuthorName,
  saveCauldronState,
  saveDraftLoadout,
  saveLang,
  saveOutgoingPack,
  saveWarbondProfile,
  type AnalyzerConfig,
  type CauldronPersistState,
} from './utils/storage';
import { decodeLoadoutShareCode } from './utils/codec';
import { Header, MobileTabBar, TAB_IDS, type ActiveTab } from './components/Header';
import { ToastView, type ToastFn, type ToastState } from './components/Toast';
import { BuilderView, type SaveStatus } from './views/BuilderView';

const ArmoryView = lazy(() => import('./views/ArmoryView').then((m) => ({ default: m.ArmoryView })));
const PoisonDraftView = lazy(() =>
  import('./views/PoisonDraftView').then((m) => ({ default: m.PoisonDraftView }))
);
const WarbondsView = lazy(() => import('./views/WarbondsView').then((m) => ({ default: m.WarbondsView })));
const DevRatingsView = import.meta.env.DEV
  ? lazy(() => import('./views/DevRatingsView').then((m) => ({ default: m.DevRatingsView })))
  : null;

function createEmptyLoadout(): Loadout {
  const now = Date.now();
  return {
    id: `ld-${now}`,
    name: '',
    note: '',
    front: 'any',
    tags: [],
    primaryId: 'ar-23-liberator',
    secondaryId: 'p-2-peacemaker',
    throwableId: 'g-12-high-explosive',
    armorId: 'b-01-tactical',
    stratagemIds: ['eagle-500kg-bomb', 'orbital-precision-strike', 'mg-43-machine-gun', 'b-1-supply-pack'],
    boosterId: 'hellpod-space-optimization',
    createdAt: now,
    updatedAt: now,
  };
}

/* ------------------------------ hash routing ------------------------------ */

type Route = { tab: ActiveTab; shareCode?: string };

function parseHash(hash: string): Route {
  const h = hash.replace(/^#\/?/, '');
  if (h.startsWith('b/')) {
    try {
      return { tab: 'builder', shareCode: decodeURIComponent(h.slice(2)) };
    } catch {
      return { tab: 'builder' };
    }
  }
  const tab = h.split('/')[0] as ActiveTab;
  return { tab: TAB_IDS.includes(tab) ? tab : 'builder' };
}

function newId(prefix: string, salt: string | number = '') {
  return `${prefix}-${Date.now()}${salt !== '' ? `-${salt}` : ''}-${Math.random().toString(36).slice(2, 6)}`;
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const [activeTab, setActiveTabState] = useState<ActiveTab>(() => parseHash(window.location.hash).tab);
  const [armory, setArmory] = useState<Loadout[]>(() => loadArmory());
  const [warbondProfile, setWarbondProfile] = useState<WarbondProfile>(() => loadWarbondProfile());
  const [authorName, setAuthorName] = useState<string>(() => loadAuthorName());
  const [outgoingPack, setOutgoingPack] = useState<Loadout[]>(() => loadOutgoingPack());
  const [cauldron, setCauldron] = useState<CauldronPersistState>(() => loadCauldronState());
  const [analyzerConfig, setAnalyzerConfig] = useState<AnalyzerConfig>(() => loadAnalyzerConfig());
  const [currentLoadout, setCurrentLoadout] = useState<Loadout>(
    () => loadDraftLoadout() ?? createEmptyLoadout()
  );
  const [toast, setToast] = useState<ToastState | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [, setRatingsTick] = useState(0);
  const [devTarget, setDevTarget] = useState<{
    collection: 'weapons' | 'stratagems';
    id: string;
    front: CombatFront;
  } | null>(null);
  const [devDirtyCount, setDevDirtyCount] = useState(0);
  const toastSeq = useRef(0);

  useEffect(() => subscribeRatingsChange(() => setRatingsTick((n) => n + 1)), []);

  const t = UI_TEXT[lang];

  const showToast: ToastFn = useCallback((message, opts) => {
    toastSeq.current += 1;
    setToast({ id: toastSeq.current, message, ...opts });
  }, []);
  const dismissToast = useCallback(() => setToast(null), []);

  /* ---- routing ---- */
  const setActiveTab = useCallback((tab: ActiveTab) => {
    setActiveTabState(tab);
    const target = `#/${tab}`;
    if (window.location.hash !== target) window.history.pushState(null, '', target);
    window.scrollTo({ top: 0 });
  }, []);

  const applyShareCode = useCallback(
    (code: string) => {
      const res = decodeLoadoutShareCode(code);
      if (res.ok) {
        setCurrentLoadout(res.loadout);
        showToast(
          res.unknownCount > 0
            ? `(${res.unknownCount}) ${UI_TEXT[loadLang()].common.unknownItemsWarning}`
            : UI_TEXT[loadLang()].common.linkLoaded,
          { tone: res.unknownCount > 0 ? 'info' : 'success' }
        );
      } else {
        showToast(UI_TEXT[loadLang()].builder.invalidCode, { tone: 'error' });
      }
      window.history.replaceState(null, '', '#/builder');
      setActiveTabState('builder');
    },
    [showToast]
  );

  useEffect(() => {
    const initial = parseHash(window.location.hash);
    if (initial.shareCode) applyShareCode(initial.shareCode);
    const onHash = () => {
      const r = parseHash(window.location.hash);
      if (r.shareCode) applyShareCode(r.shareCode);
      else setActiveTabState(r.tab);
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('popstate', onHash);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('popstate', onHash);
    };
  }, [applyShareCode]);

  /* ---- draft persistence (debounced, flushed on page hide) ---- */
  const latestDraft = useRef(currentLoadout);
  latestDraft.current = currentLoadout;
  useEffect(() => {
    const timer = setTimeout(() => saveDraftLoadout(currentLoadout), 300);
    return () => clearTimeout(timer);
  }, [currentLoadout]);
  useEffect(() => {
    const flush = () => saveDraftLoadout(latestDraft.current);
    const onVisibility = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  /* ---- document language & title ---- */
  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = `${t.appTitle} & ${t.nav.poison}`;
  }, [lang, t]);

  /* ---- version check ---- */
  useEffect(() => {
    if (!window.location.protocol.startsWith('http')) return;
    const base = import.meta.env.BASE_URL || './';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    fetch(`${normalizedBase}version.json?t=${Date.now()}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((remote: { appVersion?: string; dataVersion?: string } | null) => {
        if (!remote) return;
        if (
          (remote.appVersion && remote.appVersion !== __APP_VERSION__) ||
          (remote.dataVersion && remote.dataVersion !== catalog.meta.dataVersion)
        ) {
          setUpdateAvailable(true);
        }
      })
      .catch(() => {
        // ignore offline/dev errors
      });
  }, []);

  /* ---- state mutators ---- */
  const commitArmory = (next: Loadout[]) => {
    setArmory(next);
    saveArmory(next);
  };
  const commitOutgoing = (next: Loadout[]) => {
    setOutgoingPack(next);
    saveOutgoingPack(next);
  };
  const commitCauldron = (next: CauldronPersistState) => {
    setCauldron(next);
    saveCauldronState(next);
  };
  const commitWarbonds = (next: WarbondProfile) => {
    setWarbondProfile(next);
    saveWarbondProfile(next);
  };

  const handleToggleLang = () => {
    const next: Lang = lang === 'zh' ? 'en' : 'zh';
    setLang(next);
    saveLang(next);
  };

  const handleSaveToArmory = (
    loadout: Loadout,
    targetCategory: ArmoryCategory,
    options?: { asNew?: boolean; keepBuilder?: boolean }
  ) => {
    const now = Date.now();
    const normalized: Loadout = {
      ...loadout,
      id: options?.asNew ? newId('ld') : loadout.id,
      name: loadout.name.trim() || t.common.unnamed,
      armoryCategory: targetCategory,
      createdAt: options?.asNew ? now : loadout.createdAt || now,
      updatedAt: now,
    };
    const exists = !options?.asNew && armory.some((x) => x.id === normalized.id);
    commitArmory(
      exists ? armory.map((x) => (x.id === normalized.id ? normalized : x)) : [normalized, ...armory]
    );
    if (!options?.keepBuilder) setCurrentLoadout(normalized);
    showToast(targetCategory === 'blindbox' ? t.builder.savedBlindboxMsg : t.builder.savedPersonalMsg);
  };

  const handleCopyToCategory = (item: Loadout, targetCategory: ArmoryCategory) => {
    const now = Date.now();
    commitArmory([
      { ...item, id: newId('ld'), armoryCategory: targetCategory, createdAt: now, updatedAt: now },
      ...armory,
    ]);
    showToast(targetCategory === 'blindbox' ? t.armory.copiedToBlindboxMsg : t.armory.copiedToPersonalMsg);
  };

  const handleAddToPoisonPack = (loadout: Loadout) => {
    commitOutgoing([
      ...outgoingPack,
      { ...loadout, id: newId('poison'), name: loadout.name.trim() || t.common.unnamed },
    ]);
    showToast(t.builder.addedToPoisonMsg);
  };

  const handleAddBatchToPoisonPack = (items: Loadout[]) => {
    if (items.length === 0) return;
    const copies = items.map((item, idx) => ({
      ...item,
      id: newId('poison', idx),
      name: item.name.trim() || t.common.unnamed,
    }));
    commitOutgoing([...outgoingPack, ...copies]);
    showToast(`${items.length} ${t.builder.addedToPoisonMsg}`);
  };

  const handleDeleteFromArmory = (id: string) => {
    const prev = armory;
    commitArmory(armory.filter((x) => x.id !== id));
    showToast(t.armory.deletedMsg, {
      tone: 'info',
      action: { label: t.common.undo, onClick: () => commitArmory(prev) },
    });
  };

  const savedMatch = armory.find((x) => x.id === currentLoadout.id);
  const savedCategory: ArmoryCategory | null = savedMatch ? getArmoryCategory(savedMatch) : null;
  const saveStatus: SaveStatus = !savedMatch
    ? 'draft'
    : savedMatch.updatedAt === currentLoadout.updatedAt
      ? 'saved'
      : 'dirty';
  const poolCount = cauldron.packs.reduce((sum, p) => sum + p.loadouts.length, 0);

  const headerProps = {
    activeTab,
    onSelectTab: setActiveTab,
    lang,
    onToggleLang: handleToggleLang,
    armoryCount: armory.length,
    poolCount,
    warbondUnlockedCount: warbondProfile.ownedWarbondIds.length,
    warbondTotalCount: catalog.warbonds.length,
    devDirtyCount: import.meta.env.DEV ? devDirtyCount : 0,
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header {...headerProps} />

      {updateAvailable && (
        <div className="bg-hd-yellow text-hd-bg px-4 py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-3">
          <span>{t.common.updateBanner}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-2.5 py-1 rounded bg-hd-bg text-hd-yellow text-xs font-bold cursor-pointer"
          >
            {t.common.refreshNow}
          </button>
          <button
            type="button"
            aria-label={t.common.dismiss}
            onClick={() => setUpdateAvailable(false)}
            className="text-hd-bg/70 hover:text-hd-bg text-base leading-none cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-24 md:pb-8">
        <Suspense
          fallback={
            <div className="py-20 text-center text-sm font-mono-tech text-gray-400 animate-pulse">
              LOADING...
            </div>
          }
        >
          {activeTab === 'builder' && (
            <BuilderView
              loadout={currentLoadout}
              onChange={setCurrentLoadout}
              onNewBlank={() => {
                const prev = currentLoadout;
                setCurrentLoadout(createEmptyLoadout());
                showToast(t.builder.newBlankMsg, {
                  tone: 'info',
                  action: { label: t.common.undo, onClick: () => setCurrentLoadout(prev) },
                });
              }}
              lang={lang}
              profile={warbondProfile}
              savedCategory={savedCategory}
              saveStatus={saveStatus}
              onSaveToArmory={(ld, cat, asNew) => handleSaveToArmory(ld, cat, { asNew })}
              onAddToPoisonPack={handleAddToPoisonPack}
              onToast={showToast}
              analyzerConfig={analyzerConfig}
              onChangeAnalyzerConfig={(next) => {
                setAnalyzerConfig(next);
                saveAnalyzerConfig(next);
              }}
              onOpenInDev={
                import.meta.env.DEV
                  ? (target) => {
                      setDevTarget(target);
                      setActiveTab('dev');
                    }
                  : undefined
              }
            />
          )}

          {activeTab === 'armory' && (
            <ArmoryView
              armory={armory}
              lang={lang}
              authorName={authorName}
              warbondProfile={warbondProfile}
              onLoadInBuilder={(item) => {
                setCurrentLoadout(item);
                setActiveTab('builder');
              }}
              onDuplicate={(item) => {
                const now = Date.now();
                commitArmory([
                  { ...item, id: newId('ld'), name: `${item.name}${t.armory.copySuffix}`, createdAt: now, updatedAt: now },
                  ...armory,
                ]);
              }}
              onCopyToCategory={handleCopyToCategory}
              onToggleFavorite={(id) =>
                commitArmory(armory.map((x) => (x.id === id ? { ...x, favorite: !x.favorite } : x)))
              }
              onDelete={handleDeleteFromArmory}
              onAddToPoisonPack={handleAddToPoisonPack}
              onAddBatchToPoisonPack={handleAddBatchToPoisonPack}
              onImportLoadouts={(items) => commitArmory([...items, ...armory])}
              onLoadStarterPresets={() => {
                const presets = createStarterPresets();
                commitArmory([...presets, ...armory]);
                showToast(t.common.presetsLoaded(presets.length));
              }}
              onLoadBlindBoxPresets={() => {
                const presets = createBlindBoxPresets();
                commitArmory([...presets, ...armory]);
                showToast(t.common.presetsLoaded(presets.length));
              }}
              onGoToBuilder={() => setActiveTab('builder')}
              onToast={showToast}
              analyzerConfig={analyzerConfig}
            />
          )}

          {activeTab === 'poison' && (
            <PoisonDraftView
              lang={lang}
              authorName={authorName}
              onChangeAuthorName={(name) => {
                setAuthorName(name);
                saveAuthorName(name);
              }}
              warbondProfile={warbondProfile}
              outgoingPack={outgoingPack}
              onChangeOutgoingPack={commitOutgoing}
              armory={armory}
              cauldron={cauldron}
              onChangeCauldron={commitCauldron}
              onGoToBuilder={() => setActiveTab('builder')}
              onSaveLoadoutToArmory={(ld, cat) => handleSaveToArmory(ld, cat, { asNew: true, keepBuilder: true })}
              onToast={showToast}
              analyzerConfig={analyzerConfig}
            />
          )}

          {activeTab === 'warbonds' && (
            <WarbondsView profile={warbondProfile} onChange={commitWarbonds} lang={lang} onToast={showToast} />
          )}

          {import.meta.env.DEV && DevRatingsView && activeTab === 'dev' && (
            <DevRatingsView
              lang={lang}
              initialTarget={devTarget}
              onDirtyCountChange={setDevDirtyCount}
              onGoToBuilder={() => setActiveTab('builder')}
              onToast={showToast}
            />
          )}
        </Suspense>
      </main>

      <footer className="hidden md:block border-t border-hd-border/70 bg-hd-bg/90 py-3 px-4 text-center text-xs font-mono-tech text-gray-400">
        <span>
          v{__APP_VERSION__} | {t.common.footerDataLabel}: {catalog.meta.dataVersion} |{' '}
          <a href="https://helldivers.wiki.gg" target="_blank" rel="noreferrer" className="hover:text-hd-yellow underline">
            helldivers.wiki.gg
          </a>
        </span>
      </footer>

      <MobileTabBar {...headerProps} />
      <ToastView toast={toast} onDismiss={dismissToast} dismissLabel={t.common.dismiss} />
    </div>
  );
}

export default App;
