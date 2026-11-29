import { useEffect, useState } from 'react';
import { createBlindBoxPresets, createStarterPresets } from './data/starterPresets';
import { catalog } from './data/catalog';
import { UI_TEXT, type Lang } from './i18n/ui';
import type { ArmoryCategory, Loadout, WarbondProfile } from './types/loadout';
import {
  getArmoryCategory,
  loadAnalyzerConfig,
  loadArmory,
  loadAuthorName,
  loadCauldronState,
  loadLang,
  loadOutgoingPack,
  loadWarbondProfile,
  saveAnalyzerConfig,
  saveArmory,
  saveAuthorName,
  saveCauldronState,
  saveLang,
  saveOutgoingPack,
  saveWarbondProfile,
  type AnalyzerConfig,
  type CauldronPersistState,
} from './utils/storage';
import { Header, type ActiveTab } from './components/Header';
import { ArmoryView } from './views/ArmoryView';
import { BuilderView } from './views/BuilderView';
import { PoisonDraftView } from './views/PoisonDraftView';
import { WarbondsView } from './views/WarbondsView';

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
    stratagemIds: [
      'eagle-500kg-bomb',
      'orbital-precision-strike',
      'mg-43-machine-gun',
      'b-1-supply-pack',
    ],
    boosterId: 'hellpod-space-optimization',
    createdAt: now,
    updatedAt: now,
  };
}

export function App() {
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const [activeTab, setActiveTab] = useState<ActiveTab>('builder');
  const [armory, setArmory] = useState<Loadout[]>(() => loadArmory());
  const [warbondProfile, setWarbondProfile] = useState<WarbondProfile>(() =>
    loadWarbondProfile()
  );
  const [authorName, setAuthorName] = useState<string>(() => loadAuthorName());
  const [outgoingPack, setOutgoingPack] = useState<Loadout[]>(() => loadOutgoingPack());
  const [cauldron, setCauldron] = useState<CauldronPersistState>(() => loadCauldronState());
  const [analyzerConfig, setAnalyzerConfig] = useState<AnalyzerConfig>(() => loadAnalyzerConfig());
  const [currentLoadout, setCurrentLoadout] = useState<Loadout>(() => createEmptyLoadout());
  const [toast, setToast] = useState<string | null>(null);
  const [updateAvailable, setUpdateAvailable] = useState(false);

  const t = UI_TEXT[lang];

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

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(timer);
  }, [toast]);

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
      id: options?.asNew
        ? `ld-${now}-${Math.random().toString(36).slice(2, 6)}`
        : loadout.id,
      name: loadout.name.trim() || t.common.unnamed,
      armoryCategory: targetCategory,
      createdAt: options?.asNew ? now : loadout.createdAt || now,
      updatedAt: now,
    };
    const exists = !options?.asNew && armory.some((x) => x.id === normalized.id);
    const next = exists
      ? armory.map((x) => (x.id === normalized.id ? normalized : x))
      : [normalized, ...armory];
    setArmory(next);
    saveArmory(next);
    if (!options?.keepBuilder) {
      setCurrentLoadout(normalized);
    }
    showToast(
      targetCategory === 'blindbox' ? t.builder.savedBlindboxMsg : t.builder.savedPersonalMsg
    );
  };

  const handleCopyToCategory = (item: Loadout, targetCategory: ArmoryCategory) => {
    const now = Date.now();
    const copy: Loadout = {
      ...item,
      id: `ld-${now}-${Math.random().toString(36).slice(2, 6)}`,
      armoryCategory: targetCategory,
      createdAt: now,
      updatedAt: now,
    };
    const next = [copy, ...armory];
    setArmory(next);
    saveArmory(next);
    showToast(
      targetCategory === 'blindbox' ? t.armory.copiedToBlindboxMsg : t.armory.copiedToPersonalMsg
    );
  };

  const handleAddToPoisonPack = (loadout: Loadout) => {
    const copy: Loadout = {
      ...loadout,
      id: `poison-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: loadout.name.trim() || t.common.unnamed,
    };
    const next = [...outgoingPack, copy];
    setOutgoingPack(next);
    saveOutgoingPack(next);
    showToast(t.builder.addedToPoisonMsg);
  };

  const handleAddBatchToPoisonPack = (items: Loadout[]) => {
    if (items.length === 0) return;
    const copies = items.map((item, idx) => ({
      ...item,
      id: `poison-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      name: item.name.trim() || t.common.unnamed,
    }));
    const next = [...outgoingPack, ...copies];
    setOutgoingPack(next);
    saveOutgoingPack(next);
    showToast(`${items.length} ${t.builder.addedToPoisonMsg}`);
  };

  const savedMatch = armory.find((x) => x.id === currentLoadout.id);
  const savedCategory: ArmoryCategory | null = savedMatch
    ? getArmoryCategory(savedMatch)
    : null;
  const poolCount = cauldron.packs.reduce((sum, p) => sum + p.loadouts.length, 0);

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        lang={lang}
        onToggleLang={handleToggleLang}
        armoryCount={armory.length}
        poolCount={poolCount}
        warbondUnlockedCount={warbondProfile.ownedWarbondIds.length}
        warbondTotalCount={catalog.warbonds.length}
      />

      {updateAvailable && (
        <div className="bg-[#FFE800] text-[#0B0E11] px-4 py-2 text-xs sm:text-sm font-semibold flex items-center justify-center gap-3">
          <span>{t.common.updateBanner}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-2.5 py-1 rounded bg-[#0B0E11] text-[#FFE800] text-xs font-bold cursor-pointer"
          >
            {t.common.refreshNow}
          </button>
          <button
            type="button"
            onClick={() => setUpdateAvailable(false)}
            className="text-[#0B0E11]/70 hover:text-[#0B0E11] text-xs cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {activeTab === 'builder' && (
          <BuilderView
            loadout={currentLoadout}
            onChange={setCurrentLoadout}
            onNewBlank={() => setCurrentLoadout(createEmptyLoadout())}
            lang={lang}
            profile={warbondProfile}
            savedCategory={savedCategory}
            onSaveToArmory={(ld, cat, asNew) =>
              handleSaveToArmory(ld, cat, { asNew })
            }
            onAddToPoisonPack={handleAddToPoisonPack}
            onToast={showToast}
            analyzerConfig={analyzerConfig}
            onChangeAnalyzerConfig={(next) => {
              setAnalyzerConfig(next);
              saveAnalyzerConfig(next);
            }}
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
              const dup: Loadout = {
                ...item,
                id: `ld-${Date.now()}`,
                name: `${item.name} (Copy)`,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              };
              const next = [dup, ...armory];
              setArmory(next);
              saveArmory(next);
            }}
            onCopyToCategory={handleCopyToCategory}
            onToggleFavorite={(id) => {
              const next = armory.map((x) =>
                x.id === id ? { ...x, favorite: !x.favorite } : x
              );
              setArmory(next);
              saveArmory(next);
            }}
            onDelete={(id) => {
              const next = armory.filter((x) => x.id !== id);
              setArmory(next);
              saveArmory(next);
            }}
            onAddToPoisonPack={handleAddToPoisonPack}
            onAddBatchToPoisonPack={handleAddBatchToPoisonPack}
            onImportLoadouts={(items) => {
              const next = [...items, ...armory];
              setArmory(next);
              saveArmory(next);
            }}
            onLoadStarterPresets={() => {
              const presets = createStarterPresets();
              const next = [...presets, ...armory];
              setArmory(next);
              saveArmory(next);
              showToast(t.builder.savedPersonalMsg);
            }}
            onLoadBlindBoxPresets={() => {
              const presets = createBlindBoxPresets();
              const next = [...presets, ...armory];
              setArmory(next);
              saveArmory(next);
              showToast(t.builder.savedBlindboxMsg);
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
            onChangeOutgoingPack={(next) => {
              setOutgoingPack(next);
              saveOutgoingPack(next);
            }}
            armory={armory}
            cauldron={cauldron}
            onChangeCauldron={(next) => {
              setCauldron(next);
              saveCauldronState(next);
            }}
            onGoToBuilder={() => setActiveTab('builder')}
            onSaveLoadoutToArmory={(ld, cat) =>
              handleSaveToArmory(ld, cat, { asNew: true, keepBuilder: true })
            }
            onToast={showToast}
            analyzerConfig={analyzerConfig}
          />
        )}

        {activeTab === 'warbonds' && (
          <WarbondsView
            profile={warbondProfile}
            onChange={(next) => {
              setWarbondProfile(next);
              saveWarbondProfile(next);
            }}
            lang={lang}
          />
        )}
      </main>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-[#FFE800] text-[#0B0E11] font-semibold text-sm shadow-xl animate-reveal">
          {toast}
        </div>
      )}

      <footer className="border-t border-[#2A3442]/70 bg-[#0B0E11]/90 py-3 px-4 text-center text-[11px] font-mono-tech text-gray-500">
        <span>
          v{__APP_VERSION__} · {t.common.footerDataLabel}: {catalog.meta.dataVersion} ·{' '}
          <a
            href="https://helldivers.wiki.gg"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#FFE800] underline"
          >
            helldivers.wiki.gg
          </a>
        </span>
      </footer>
    </div>
  );
}

export default App;
