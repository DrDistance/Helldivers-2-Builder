import { BookOpen, Globe, Hammer, Package, Skull, Wrench, type LucideIcon } from 'lucide-react';
import { UI_TEXT, type Lang } from '../i18n/ui';

export type ActiveTab = 'builder' | 'armory' | 'poison' | 'warbonds' | 'dev';

export const TAB_IDS: ActiveTab[] = import.meta.env.DEV
  ? ['builder', 'armory', 'poison', 'warbonds', 'dev']
  : ['builder', 'armory', 'poison', 'warbonds'];

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  lang: Lang;
  onToggleLang: () => void;
  armoryCount: number;
  poolCount: number;
  warbondUnlockedCount: number;
  warbondTotalCount: number;
  devDirtyCount?: number;
}

interface TabDef {
  id: ActiveTab;
  label: string;
  short: string;
  icon: LucideIcon;
  badge?: string | number;
  hazard?: boolean;
  dev?: boolean;
}

function useTabs(props: HeaderProps): TabDef[] {
  const t = UI_TEXT[props.lang];
  return [
    { id: 'builder', label: t.nav.builder, short: t.navShort.builder, icon: Hammer },
    {
      id: 'armory',
      label: t.nav.armory,
      short: t.navShort.armory,
      icon: Package,
      badge: props.armoryCount > 0 ? props.armoryCount : undefined,
    },
    {
      id: 'poison',
      label: t.nav.poison,
      short: t.navShort.poison,
      icon: Skull,
      badge: props.poolCount > 0 ? props.poolCount : undefined,
      hazard: true,
    },
    {
      id: 'warbonds',
      label: t.nav.warbonds,
      short: t.navShort.warbonds,
      icon: BookOpen,
      badge: `${props.warbondUnlockedCount}/${props.warbondTotalCount}`,
    },
    ...(import.meta.env.DEV
      ? [
          {
            id: 'dev' as const,
            label: t.nav.dev,
            short: t.navShort.dev,
            icon: Wrench,
            badge: props.devDirtyCount && props.devDirtyCount > 0 ? props.devDirtyCount : undefined,
            dev: true,
          },
        ]
      : []),
  ];
}

export function Header(props: HeaderProps) {
  const { activeTab, onSelectTab, lang, onToggleLang } = props;
  const t = UI_TEXT[lang];
  const tabs = useTabs(props);

  return (
    <header className="sticky top-0 z-30 border-b border-hd-border bg-hd-bg/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 h-14 md:h-16 flex items-center justify-between gap-3">
        <a
          href="#/builder"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('builder');
          }}
          className="flex items-center gap-2.5 min-w-0"
        >
          <div className="hud-chamfer-sm w-9 h-9 md:w-10 md:h-10 bg-hd-yellow text-hd-bg flex items-center justify-center font-tactical font-bold text-base shrink-0 shadow-[0_0_16px_rgba(255,232,0,0.3)]">
            HD2
          </div>
          <div className="min-w-0">
            <h1 className="font-tactical font-bold text-sm md:text-base tracking-wide text-hd-yellow truncate">
              <span className="xl:hidden">{t.appShortTitle}</span>
              <span className="hidden xl:inline">{t.appTitle}</span>
            </h1>
            <p className="hidden xl:block text-xs text-gray-400 truncate">{t.appSubtitle}</p>
          </div>
        </a>

        <div className="flex items-center gap-2">
          <nav aria-label="Main" className="hidden md:flex items-center gap-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              const activeCls = tab.hazard
                ? 'bg-hd-hazard border-hd-hazard text-white font-semibold'
                : tab.dev
                  ? 'bg-emerald-500 border-emerald-400 text-hd-bg font-semibold'
                  : 'bg-hd-yellow border-hd-yellow text-hd-bg font-semibold';
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-2 h-9 px-3 rounded text-sm whitespace-nowrap transition-colors cursor-pointer border ${
                    isActive
                      ? activeCls
                      : 'bg-hd-surface border-hd-border text-gray-300 hover:border-gray-500 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="lg:hidden">{tab.short}</span>
                  <span className="hidden lg:inline">{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-[11px] leading-none font-mono-tech ${
                        isActive ? 'bg-black/25' : 'bg-hd-surface-2 text-gray-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={t.common.langToggle}
            title={t.common.langToggle}
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded border border-hd-border bg-hd-surface hover:border-hd-yellow text-xs font-mono-tech text-gray-200 whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-hd-yellow" />
            {lang === 'zh' ? 'EN' : '中'}
          </button>
        </div>
      </div>
    </header>
  );
}

/** Fixed bottom tab bar for small screens (replaces the horizontal-scrolling header nav). */
export function MobileTabBar(props: HeaderProps) {
  const { activeTab, onSelectTab } = props;
  const tabs = useTabs(props);
  return (
    <nav
      aria-label="Main"
      className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-hd-border bg-hd-bg/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
    >
      <div className={`grid ${tabs.length === 5 ? 'grid-cols-5' : 'grid-cols-4'}`}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const color = isActive
            ? tab.hazard
              ? 'text-hd-hazard'
              : tab.dev
                ? 'text-emerald-400'
                : 'text-hd-yellow'
            : 'text-gray-400';
          return (
            <button
              key={tab.id}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onSelectTab(tab.id)}
              className={`relative flex flex-col items-center justify-center gap-0.5 h-14 text-[11px] cursor-pointer ${color}`}
            >
              {isActive && (
                <span
                  className={`absolute top-0 inset-x-6 h-0.5 rounded-b ${
                    tab.hazard ? 'bg-hd-hazard' : tab.dev ? 'bg-emerald-400' : 'bg-hd-yellow'
                  }`}
                />
              )}
              <span className="relative">
                <Icon className="w-5 h-5" />
                {tab.badge !== undefined && tab.id !== 'warbonds' && (
                  <span className="absolute -top-1.5 -right-3 min-w-4 px-1 rounded-full bg-hd-hazard text-white text-[10px] leading-4 font-mono-tech text-center">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span className={isActive ? 'font-semibold' : ''}>{tab.short}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
