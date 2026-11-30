import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  getItemName,
  stratagemById,
  weaponById,
  type CombatFront,
  type FrontRadarMap,
  type FrontSimMap,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { Loadout, SlotKey } from '../types/loadout';
import {
  analyzeLoadout,
  getItemDisplayTier,
  type LoadoutTier,
  type SynergyCode,
  type WarningCode,
} from '../utils/analyzer';
import {
  ANALYZER_PRESETS,
  getDefaultAnalyzerConfig,
  type AnalyzerConfig,
} from '../utils/storage';
import { RadarChart } from './RadarChart';

interface LoadoutAnalyzerPanelProps {
  loadout: Loadout;
  lang: Lang;
  compact?: boolean;
  config?: AnalyzerConfig;
  onChangeConfig?: (next: AnalyzerConfig) => void;
  inspectedSlot?: SlotKey | 'whole';
  onChangeInspectedSlot?: (slot: SlotKey | 'whole') => void;
  onSelectFront?: (front: CombatFront) => void;
}

const SYNERGY_LABELS: Record<Lang, Record<SynergyCode, string>> = {
  zh: {
    fire_resistant: '易燃易爆 + 火焰武器联动',
    arc_resistant: '电路导管 + 电弧武器联动',
    gas_resistant: '高级过滤能力 + 瓦斯武器联动',
    grenade_kit: '工程包 +2 榴弹联动',
    melee_physique: '健壮体格 + 近战武器联动',
    fortified_explosive: '强化护甲 + 爆炸武器减伤联动',
    shield_one_handed: '持盾 + 单手武器联动',
    fire_double_edge: '防火甲 + 双刃镰刀超载联动',
    supply_pack_sustain: '补给背包 + 高耗弹武器续航联动',
    jammer_bypass: '便携地狱火：唯一可绕过干扰塔终端直接爆破',
    illuminate_explosive_adv: '光能飞碟 +150% 爆炸伤害吃满',
    reload_speed_synergy: '装填加速护甲 + 频繁装填主武器联动',
  },
  en: {
    fire_resistant: 'Inflammable + Fire Synergy',
    arc_resistant: 'Electrical Conduit + Arc Synergy',
    gas_resistant: 'Advanced Filtration + Gas Synergy',
    grenade_kit: 'Engineering Kit + Grenades',
    melee_physique: 'Peak Physique + Melee Synergy',
    fortified_explosive: 'Fortified + Explosive Resistance',
    shield_one_handed: 'Shield + One-Handed Weapon',
    fire_double_edge: 'Inflammable + Double-Edge Sickle',
    supply_pack_sustain: 'Supply Pack + Ammo-Hungry Kit',
    jammer_bypass: 'Portable Hellbomb: Bypasses Jammer Terminal',
    illuminate_explosive_adv: 'Illuminate +150% Explosive Ship Advantage',
    reload_speed_synergy: 'Reload-Speed Armor + Frequent-Reload Primary',
  },
};

const TIER_BADGE_STYLES: Record<LoadoutTier, string> = {
  shen: 'border-[#FFE800] bg-[#FFE800]/15 text-[#FFE800] shadow-[0_0_12px_rgba(255,232,0,0.2)]',
  hang: 'border-[#3FB950] bg-[#3FB950]/15 text-[#3FB950]',
  zhong: 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]',
  yong: 'border-[#94A3B8] bg-[#94A3B8]/15 text-[#CBD5E1]',
  lao: 'border-[#F85149] bg-[#F85149]/15 text-[#F85149]',
  luan: 'border-[#FF7B00] bg-[#FF7B00]/20 text-[#FFB347] hazard-stripes',
};

export function LoadoutAnalyzerPanel({
  loadout,
  lang,
  compact = false,
  config,
  onChangeConfig,
  inspectedSlot: controlledSlot,
  onChangeInspectedSlot,
  onSelectFront,
}: LoadoutAnalyzerPanelProps) {
  const t = UI_TEXT[lang];
  const activeConfig = config ?? getDefaultAnalyzerConfig();
  const [previewFront, setPreviewFront] = useState<CombatFront | null>(null);
  const effectiveLoadout =
    loadout.front === 'any' && previewFront ? { ...loadout, front: previewFront } : loadout;
  const analysis = analyzeLoadout(effectiveLoadout, activeConfig);
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [internalSlot, setInternalSlot] = useState<SlotKey | 'whole'>('whole');
  const activeSlot = controlledSlot ?? internalSlot;
  const setActiveSlot = (s: SlotKey | 'whole') => {
    if (onChangeInspectedSlot) onChangeInspectedSlot(s);
    else setInternalSlot(s);
  };

  const inspectableChips: Array<{
    slot: SlotKey;
    label: string;
    item: {
      id: string;
      name: string;
      capabilities: {
        radarByFront: FrontRadarMap;
        simBenchmarksByFront: FrontSimMap;
        chaos: number;
        maxPenetration: string;
        maxDemolition: number;
        hasExplosive20Demo: boolean;
        ap5ExplosiveDamage: number;
        bypassesJammer: boolean;
      };
    };
    isStrat: boolean;
  }> = [];

  const primary = loadout.primaryId ? weaponById.get(loadout.primaryId) : undefined;
  const secondary = loadout.secondaryId ? weaponById.get(loadout.secondaryId) : undefined;
  const throwable = loadout.throwableId ? weaponById.get(loadout.throwableId) : undefined;
  if (primary) inspectableChips.push({ slot: 'primary', label: t.slots.primary, item: primary, isStrat: false });
  if (secondary) inspectableChips.push({ slot: 'secondary', label: t.slots.secondary, item: secondary, isStrat: false });
  if (throwable) inspectableChips.push({ slot: 'throwable', label: t.slots.throwable, item: throwable, isStrat: false });
  loadout.stratagemIds.forEach((id, idx) => {
    const st = id ? stratagemById.get(id) : undefined;
    if (st) {
      inspectableChips.push({
        slot: `stratagem${idx}` as SlotKey,
        label: `#${idx + 1}`,
        item: st,
        isStrat: true,
      });
    }
  });

  const inspectedChip =
    activeSlot !== 'whole' ? inspectableChips.find((c) => c.slot === activeSlot) : undefined;

  const warnText: Record<WarningCode, string> = {
    duplicate_stratagem: t.analyzer.warnDuplicateStratagem,
    multiple_exosuits: t.analyzer.warnMultipleExosuits,
    backpack_conflict: t.analyzer.warnBackpackConflict,
    multiple_support_weapons: t.analyzer.warnMultipleSupportWeapons,
    shield_no_one_handed: t.analyzer.warnShieldNoOneHanded,
    weak_primary: t.analyzer.warnWeakPrimary,
    weak_stratagem: t.analyzer.warnWeakStratagem,
    no_anti_tank: t.analyzer.warnNoAntiTank,
    no_demolition: t.analyzer.warnNoDemolition,
    low_crowd_clear: t.analyzer.warnLowCrowdClear,
    high_chaos_tk: t.analyzer.warnHighChaosTk,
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
      ? 'bg-[#F85149]'
      : analysis.toxicityScore >= 30
        ? 'bg-[#FFE800]'
        : 'bg-[#3FB950]';

  const chaosColor =
    analysis.chaosScore >= activeConfig.chaosStampThreshold
      ? 'bg-[#FF7B00]'
      : analysis.chaosScore >= 35
        ? 'bg-[#FFE800]'
        : 'bg-[#38BDF8]';

  const updateCustomField = <K extends keyof AnalyzerConfig>(
    key: K,
    value: AnalyzerConfig[K]
  ) => {
    if (!onChangeConfig) return;
    onChangeConfig({
      ...activeConfig,
      presetId: 'custom',
      [key]: value,
    });
  };

  return (
    <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3">
      {/* Header + 5-Tier Stamp */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-tactical font-semibold text-sm uppercase tracking-wider text-[#FFE800] flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4" />
          {t.analyzer.title}
        </h3>

        <div className="flex items-center gap-2">
          {analysis.combatScore !== null && (
            <span className="text-[11px] font-mono-tech text-gray-400">
              {t.analyzer.combatScore}: <strong className="text-white">{analysis.combatScore}</strong>
            </span>
          )}
          {analysis.tier && (
            <div
              title={t.analyzer.tierDesc[analysis.tier]}
              className={`px-2.5 py-0.5 rounded border-2 font-tactical font-black text-sm tracking-wider ${TIER_BADGE_STYLES[analysis.tier]}`}
            >
              {t.analyzer.tierLabels[analysis.tier]}
              {analysis.tier === 'luan' && analysis.combatTier && (
                <span className="ml-1.5 text-[10px] font-normal opacity-90">
                  ({t.analyzer.baseTierPrefix}:{t.analyzer.tierLabels[analysis.combatTier]})
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Single-Item vs Whole-Loadout Radar Switcher */}
      {!compact && analysis.frontSelected && inspectableChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveSlot('whole')}
            className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer border ${
              !inspectedChip
                ? 'bg-[#FFE800]/20 border-[#FFE800] text-[#FFE800]'
                : 'bg-[#0B0E11] border-[#2A3442] text-gray-400 hover:text-gray-200'
            }`}
          >
            {t.analyzer.viewWholeLoadout}
          </button>
          {inspectableChips.map((c) => {
            const active = inspectedChip?.slot === c.slot;
            return (
              <button
                key={c.slot}
                type="button"
                onClick={() => setActiveSlot(active ? 'whole' : c.slot)}
                className={`px-2 py-1 rounded text-[11px] cursor-pointer border truncate max-w-[140px] ${
                  active
                    ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#38BDF8] font-semibold'
                    : 'bg-[#0B0E11] border-[#2A3442] text-gray-400 hover:text-gray-200'
                }`}
              >
                {c.label}: {getItemName(c.isStrat ? 'stratagems' : 'weapons', c.item, lang)}
              </button>
            );
          })}
        </div>
      )}

      {/* Radar + Metrics Grid */}
      <div className={`flex ${compact ? 'flex-row items-center gap-3' : 'flex-col sm:flex-row items-center gap-4'}`}>
        {analysis.frontSelected && analysis.radar ? (
          <RadarChart
            radar={
              inspectedChip
                ? inspectedChip.item.capabilities.radarByFront[analysis.frontSelected]
                : analysis.radar
            }
            reference={inspectedChip ? analysis.radar : (analysis.referenceRadar ?? undefined)}
            tier={
              inspectedChip
                ? getItemDisplayTier(
                    inspectedChip.item.capabilities.radarByFront[analysis.frontSelected],
                    inspectedChip.item.capabilities.chaos
                  )
                : (analysis.tier ?? 'yong')
            }
            lang={lang}
            size={compact ? 168 : 228}
            compact={compact}
          />
        ) : (
          <div
            className={`rounded-lg border border-dashed border-[#364254] bg-[#0B0E11]/80 p-3 flex flex-col items-center justify-center text-center gap-2 shrink-0 ${
              compact ? 'w-[168px] min-h-[140px]' : 'w-[228px] min-h-[200px]'
            }`}
          >
            <div className="text-xs font-semibold text-[#FFE800]">
              {t.analyzer.selectFrontForRadarTitle}
            </div>
            {!compact && (
              <p className="text-[11px] text-gray-400 leading-snug">
                {t.analyzer.selectFrontForRadarDesc}
              </p>
            )}
            <div className="flex flex-col w-full gap-1.5 pt-1">
              {(
                [
                  { id: 'terminids', icon: '🪲' },
                  { id: 'automatons', icon: '🤖' },
                  { id: 'illuminate', icon: '🛸' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    if (onSelectFront) onSelectFront(f.id);
                    else setPreviewFront(f.id);
                  }}
                  className="w-full px-2 py-1 rounded bg-[#13181F] border border-[#2A3442] hover:border-[#FFE800] text-xs text-gray-200 cursor-pointer"
                >
                  {f.icon} {t.fronts[f.id]}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex-1 w-full space-y-2.5">
          {/* Toxicity Bar */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-mono-tech">
              <span className="text-gray-400">{t.analyzer.toxicity}</span>
              <span className="font-bold text-white">{analysis.toxicityScore}/100</span>
            </div>
            <div className="w-full h-1.5 bg-[#0B0E11] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${toxicityColor}`}
                style={{ width: `${analysis.toxicityScore}%` }}
              />
            </div>
          </div>

          {/* Separate Chaos Bar with Threshold Marker */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs font-mono-tech">
              <span className="text-gray-400">{t.analyzer.chaos}</span>
              <span className="font-bold text-amber-300">{analysis.chaosScore}/100</span>
            </div>
            <div className="relative w-full h-1.5 bg-[#0B0E11] rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${chaosColor}`}
                style={{ width: `${analysis.chaosScore}%` }}
              />
              <div
                title={`${t.analyzer.chaosThresholdLabel}: ${activeConfig.chaosStampThreshold}`}
                className="absolute top-0 bottom-0 w-0.5 bg-white/80"
                style={{ left: `${activeConfig.chaosStampThreshold}%` }}
              />
            </div>
          </div>

          {/* Capability Pills */}
          <div className="flex flex-wrap gap-1.5 pt-0.5">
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

          {/* Demolition Sub-badges */}
          {!compact && (
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              {analysis.demolitionReport.hasBugHoleClosing && (
                <span className="px-2 py-0.5 rounded bg-[#0B0E11] border border-[#2A3442] text-gray-300">
                  {t.analyzer.demoBugHole}
                </span>
              )}
              {analysis.demolitionReport.hasIlluminateExplosiveAdv && (
                <span className="px-2 py-0.5 rounded bg-[#38BDF8]/10 border border-[#38BDF8]/40 text-[#38BDF8]">
                  {t.analyzer.demoIllumExp}
                </span>
              )}
              {analysis.demolitionReport.hasHeavySideObjDemo && (
                <span className="px-2 py-0.5 rounded bg-[#FFE800]/10 border border-[#FFE800]/40 text-[#FFE800]">
                  {t.analyzer.demoHeavySide}
                </span>
              )}
              {analysis.demolitionReport.hasJammerBypass && (
                <span className="px-2 py-0.5 rounded bg-[#FF5533]/15 border border-[#FF5533]/50 text-amber-200">
                  {t.analyzer.demoJammer}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Single-Item Simulated Benchmarks */}
      {!compact &&
        inspectedChip &&
        analysis.frontSelected &&
        inspectedChip.item.capabilities.simBenchmarksByFront[analysis.frontSelected].length > 0 && (
          <div className="rounded bg-[#0B0E11] border border-[#2A3442] px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
            <span className="text-[11px] font-semibold text-gray-400">
              {t.analyzer.simBenchmarksTitle}:
            </span>
            {inspectedChip.item.capabilities.simBenchmarksByFront[analysis.frontSelected].map(
              (bm, i) => (
                <span key={i} className="text-gray-300">
                  {lang === 'zh' ? bm.enemyZh : bm.enemyEn}
                  <span className="text-gray-500 ml-0.5">
                    ({lang === 'zh' ? bm.noteZh : bm.noteEn})
                  </span>
                  :{' '}
                  <strong className="font-mono-tech text-[#FFE800]">
                    {bm.shots !== null && bm.ttkS !== null
                      ? `${bm.shots}${lang === 'zh' ? '发' : 'x'}/${bm.ttkS}s`
                      : lang === 'zh'
                        ? '无效'
                        : 'N/A'}
                  </strong>
                </span>
              )
            )}
          </div>
        )}

      {/* Synergies */}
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

      {/* Warnings */}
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

      {/* Collapsible Controls: Breakdown & Customize Rules */}
      {!compact && (
        <div className="pt-1 border-t border-[#2A3442]/80 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowBreakdown((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-gray-400 text-xs text-gray-300 cursor-pointer"
            >
              {showBreakdown ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {t.analyzer.breakdownToggle}
            </button>
            {onChangeConfig && (
              <button
                type="button"
                onClick={() => setShowCustomize((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FFE800] text-xs text-gray-300 cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#FFE800]" />
                {t.analyzer.customizeToggle}
              </button>
            )}
          </div>

          {showBreakdown && (
            <div
              className={`grid grid-cols-1 ${
                analysis.combatScore !== null ? 'md:grid-cols-3' : 'md:grid-cols-2'
              } gap-3 p-3 rounded bg-[#0B0E11] border border-[#2A3442] text-xs`}
            >
              {analysis.combatScore !== null && (
                <div className="space-y-1">
                  <div className="font-semibold text-gray-300 mb-1">
                    {t.analyzer.combatScore} ({analysis.combatScore})
                  </div>
                  {analysis.combatBreakdown.length === 0 ? (
                    <div className="text-gray-500">—</div>
                  ) : (
                    analysis.combatBreakdown.map((item) => (
                      <div key={item.key} className="flex justify-between gap-2 text-gray-300">
                        <span>{lang === 'zh' ? item.labelZh : item.labelEn}</span>
                        <span
                          className={`font-mono-tech ${
                            item.key === 'base_power'
                              ? 'text-[#FFE800]'
                              : item.delta > 0
                                ? 'text-[#3FB950]'
                                : 'text-[#F85149]'
                          }`}
                        >
                          {item.key === 'base_power'
                            ? item.delta
                            : item.delta > 0
                              ? `+${item.delta}`
                              : item.delta}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              <div className="space-y-1">
                <div className="font-semibold text-gray-300 mb-1">
                  {t.analyzer.toxicity} ({analysis.toxicityScore})
                </div>
                {analysis.toxicityBreakdown.length === 0 ? (
                  <div className="text-gray-500">—</div>
                ) : (
                  analysis.toxicityBreakdown.map((item) => (
                    <div key={item.key} className="flex justify-between gap-2 text-gray-300">
                      <span>{lang === 'zh' ? item.labelZh : item.labelEn}</span>
                      <span
                        className={`font-mono-tech ${
                          item.delta > 0 ? 'text-[#F85149]' : 'text-[#3FB950]'
                        }`}
                      >
                        {item.delta > 0 ? `+${item.delta}` : item.delta}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-1">
                <div className="font-semibold text-gray-300 mb-1">
                  {t.analyzer.chaos} ({analysis.chaosScore})
                </div>
                {analysis.chaosBreakdown.length === 0 ? (
                  <div className="text-gray-500">—</div>
                ) : (
                  analysis.chaosBreakdown.map((item) => (
                    <div key={item.key} className="flex justify-between gap-2 text-gray-300">
                      <span>{lang === 'zh' ? item.labelZh : item.labelEn}</span>
                      <span
                        className={`font-mono-tech ${
                          item.delta > 0 ? 'text-amber-300' : 'text-[#3FB950]'
                        }`}
                      >
                        {item.delta > 0 ? `+${item.delta}` : item.delta}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {showCustomize && onChangeConfig && (
            <div className="p-3 rounded bg-[#0B0E11] border border-[#2A3442] space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'standard', label: t.analyzer.presetStandard },
                    { id: 'chaos_fun', label: t.analyzer.presetChaosFun },
                    { id: 'pure_prison', label: t.analyzer.presetPurePrison },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangeConfig({ ...ANALYZER_PRESETS[p.id] })}
                    className={`px-2.5 py-1 rounded border cursor-pointer ${
                      activeConfig.presetId === p.id
                        ? 'bg-[#FFE800]/20 border-[#FFE800] text-[#FFE800] font-semibold'
                        : 'bg-[#13181F] border-[#2A3442] text-gray-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => onChangeConfig(getDefaultAnalyzerConfig())}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#13181F] border border-[#2A3442] text-gray-400 hover:text-white cursor-pointer ml-auto"
                >
                  <RotateCcw className="w-3 h-3" />
                  {t.analyzer.resetRules}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <div className="flex justify-between text-gray-300">
                    <span>{t.analyzer.chaosThresholdLabel}</span>
                    <span className="font-mono-tech text-[#FF7B00]">
                      {activeConfig.chaosStampThreshold}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={40}
                    max={95}
                    step={5}
                    value={activeConfig.chaosStampThreshold}
                    onChange={(e) =>
                      updateCustomField('chaosStampThreshold', Number(e.target.value))
                    }
                    className="w-full accent-[#FF7B00]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-gray-300">
                    <span>{t.analyzer.weightAtLabel}</span>
                    <span className="font-mono-tech text-[#FFE800]">
                      {activeConfig.weightNoAntiTank}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={45}
                    step={2}
                    value={activeConfig.weightNoAntiTank}
                    onChange={(e) =>
                      updateCustomField('weightNoAntiTank', Number(e.target.value))
                    }
                    className="w-full accent-[#FFE800]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-gray-300">
                    <span>{t.analyzer.weightDemoLabel}</span>
                    <span className="font-mono-tech text-[#FFE800]">
                      {activeConfig.weightNoDemolition}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={35}
                    step={2}
                    value={activeConfig.weightNoDemolition}
                    onChange={(e) =>
                      updateCustomField('weightNoDemolition', Number(e.target.value))
                    }
                    className="w-full accent-[#FFE800]"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-gray-300">
                    <span>{t.analyzer.weightChaosToxLabel}</span>
                    <span className="font-mono-tech text-[#FFE800]">
                      {activeConfig.weightChaosIntoToxicity.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.8}
                    step={0.05}
                    value={activeConfig.weightChaosIntoToxicity}
                    onChange={(e) =>
                      updateCustomField('weightChaosIntoToxicity', Number(e.target.value))
                    }
                    className="w-full accent-[#FFE800]"
                  />
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
