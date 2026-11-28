import { BookOpen, Globe, Hammer, Package, Skull } from 'lucide-react';
import { UI_TEXT, type Lang } from '../i18n/ui';

export type ActiveTab = 'builder' | 'armory' | 'poison' | 'warbonds';

interface HeaderProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  lang: Lang;
  onToggleLang: () => void;
  armoryCount: number;
  poolCount: number;
  warbondUnlockedCount: number;
  warbondTotalCount: number;
}

export function Header({
  activeTab,
  onSelectTab,
  lang,
  onToggleLang,
  armoryCount,
  poolCount,
  warbondUnlockedCount,
  warbondTotalCount,
}: HeaderProps) {
  const t = UI_TEXT[lang];

  const tabs: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof Hammer;
    badge?: string | number;
    highlight?: boolean;
  }> = [
    { id: 'builder', label: t.nav.builder, icon: Hammer },
    { id: 'armory', label: t.nav.armory, icon: Package, badge: armoryCount },
    {
      id: 'poison',
      label: t.nav.poison,
      icon: Skull,
      badge: poolCount > 0 ? poolCount : undefined,
      highlight: true,
    },
    {
      id: 'warbonds',
      label: t.nav.warbonds,
      icon: BookOpen,
      badge: `${warbondUnlockedCount}/${warbondTotalCount}`,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#2A3442] bg-[#0B0E11]/95 backdrop-blur-md">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded bg-[#FFE800] text-[#0B0E11] flex items-center justify-center font-tactical font-bold text-lg shadow-[0_0_16px_rgba(255,232,0,0.3)]">
              HD2
            </div>
            <div>
              <h1 className="font-tactical font-bold text-base sm:text-lg tracking-wide text-[#FFE800]">
                {t.appTitle}
              </h1>
              <p className="text-xs text-gray-400">{t.appSubtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleLang}
            className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-[#2A3442] bg-[#13181F] hover:border-[#FFE800] text-xs font-mono-tech text-gray-200 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#FFE800]" />
            {lang === 'zh' ? '中 / EN' : 'EN / 中'}
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
          <nav className="flex items-center gap-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSelectTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded text-sm font-medium whitespace-nowrap transition-all cursor-pointer border ${
                    isActive
                      ? tab.highlight
                        ? 'bg-[#FF5533]/20 border-[#FF5533] text-[#FFE800]'
                        : 'bg-[#FFE800] border-[#FFE800] text-[#0B0E11] font-semibold'
                      : 'bg-[#13181F] border-[#2A3442] text-gray-300 hover:border-gray-500 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`px-1.5 py-0.5 rounded text-xs font-mono-tech ${
                        isActive
                          ? tab.highlight
                            ? 'bg-[#FF5533] text-white'
                            : 'bg-[#0B0E11] text-[#FFE800]'
                          : 'bg-[#1B222C] text-gray-300'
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
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-2 rounded border border-[#2A3442] bg-[#13181F] hover:border-[#FFE800] text-xs font-mono-tech text-gray-200 cursor-pointer ml-1"
          >
            <Globe className="w-3.5 h-3.5 text-[#FFE800]" />
            {lang === 'zh' ? '中 / EN' : 'EN / 中'}
          </button>
        </div>
      </div>
    </header>
  );
}
