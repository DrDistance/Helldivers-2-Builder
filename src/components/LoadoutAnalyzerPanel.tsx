import { AlertTriangle, CheckCircle2, Flame, ShieldAlert, Sparkles } from 'lucide-react';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { Loadout } from '../types/loadout';
import { analyzeLoadout, type SynergyCode, type WarningCode } from '../utils/analyzer';

interface LoadoutAnalyzerPanelProps {
  loadout: Loadout;
  lang: Lang;
  compact?: boolean;
}

const SYNERGY_LABELS: Record<Lang, Record<SynergyCode, string>> = {
  zh: {
    fire_resistant: '防火甲 + 火焰武器联动',
    arc_resistant: '防电甲 + 电弧武器联动',
    gas_resistant: '防毒甲 + 毒气武器联动',
    grenade_kit: '工程特训 +2 手雷联动',
    melee_physique: '巅峰体魄 + 近战武器联动',
  },
  en: {
    fire_resistant: 'Inflammable + Fire Synergy',
    arc_resistant: 'Electrical Conduit + Arc Synergy',
    gas_resistant: 'Advanced Filtration + Gas Synergy',
    grenade_kit: 'Engineering Kit + Grenades',
    melee_physique: 'Peak Physique + Melee Synergy',
  },
};

export function LoadoutAnalyzerPanel({ loadout, lang, compact = false }: LoadoutAnalyzerPanelProps) {
  const t = UI_TEXT[lang];
  const analysis = analyzeLoadout(loadout);

  const warnText: Record<WarningCode, string> = {
    duplicate_stratagem: t.analyzer.warnDuplicateStratagem,
    multiple_exosuits: t.analyzer.warnMultipleExosuits,
    backpack_conflict: t.analyzer.warnBackpackConflict,
    no_anti_tank: t.analyzer.warnNoAntiTank,
    no_demolition: t.analyzer.warnNoDemolition,
    incomplete: t.analyzer.warnIncomplete,
  };

  const capList = [
    { key: 'at', label: t.analyzer.antiTank, active: analysis.capabilities.hasAntiTank },
    { key: 'hp', label: t.analyzer.heavyPen, active: analysis.capabilities.hasHeavyPen },
    { key: 'dm', label: t.analyzer.demolition, active: analysis.capabilities.hasDemolition },
    { key: 'cc', label: t.analyzer.crowdControl, active: analysis.capabilities.hasCrowdControl },
  ];

  const toxicityColor =
    analysis.toxicityScore >= 60
      ? 'bg-[#FF5533]'
      : analysis.toxicityScore >= 30
        ? 'bg-[#FFE800]'
        : 'bg-[#3FB950]';

  return (
    <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-tactical font-semibold text-sm uppercase tracking-wider text-[#FFE800] flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4" />
          {t.analyzer.title}
        </h3>
        <div className="flex items-center gap-2 text-xs font-mono-tech">
          <span className="text-gray-400">{t.analyzer.toxicity}:</span>
          <span className="font-bold text-white">{analysis.toxicityScore}/100</span>
        </div>
      </div>

      <div className="w-full h-1.5 bg-[#0B0E11] rounded-full overflow-hidden">
        <div
          className={`h-full transition-all duration-300 ${toxicityColor}`}
          style={{ width: `${analysis.toxicityScore}%` }}
        />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {capList.map((c) => (
          <span
            key={c.key}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border ${
              c.active
                ? 'bg-[#3FB950]/15 border-[#3FB950]/50 text-[#3FB950]'
                : 'bg-[#1B222C] border-[#2A3442] text-gray-500 line-through'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            {c.label}
          </span>
        ))}
        {analysis.capabilities.elements.map((el) => (
          <span
            key={el}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono-tech bg-[#1B222C] border border-[#2A3442] text-amber-300 uppercase"
          >
            <Flame className="w-3 h-3" />
            {el}
          </span>
        ))}
      </div>

      {!compact && analysis.synergies.length > 0 && (
        <div className="space-y-1">
          {analysis.synergies.map((syn) => (
            <div
              key={syn}
              className="flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-800/40 rounded px-2.5 py-1.5"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{SYNERGY_LABELS[lang][syn]}</span>
            </div>
          ))}
        </div>
      )}

      {analysis.warnings.length > 0 && (
        <div className="space-y-1">
          {analysis.warnings.map((w) => (
            <div
              key={w}
              className="flex items-center gap-1.5 text-xs text-amber-200 bg-amber-950/30 border border-amber-700/40 rounded px-2.5 py-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{warnText[w]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
