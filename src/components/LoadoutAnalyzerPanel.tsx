import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Flame,
  Info,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  getItemName,
  getRatingsVersion,
  stratagemById,
  weaponById,
  type CombatFront,
  type FrontRadarMap,
  type FrontSimMap,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { Loadout, MissionModifierId, SlotKey, SubfactionId } from '../types/loadout';
import {
  analyzeLoadout,
  CHAOS_PENALTY_START,
  getItemDisplayTier,
  type WarningCode,
} from '../utils/analyzer';
import {
  getModifierMeta,
  getSubfactionMeta,
  MODIFIERS_BY_FRONT,
  normalizeModifiers,
  normalizeSubfaction,
  SUBFACTIONS_BY_FRONT,
} from '../utils/subfactions';
import { ANALYZER_PRESETS, getDefaultAnalyzerConfig, type AnalyzerConfig } from '../utils/storage';
import { RadarChart } from './RadarChart';
import { TIER_BADGE_STYLES } from './tierStyles';
import { Button, Chip, FRONT_ICONS, Segmented } from './ui';

interface LoadoutAnalyzerPanelProps {
  loadout: Loadout;
  lang: Lang;
  compact?: boolean;
  config?: AnalyzerConfig;
  onChangeConfig?: (next: AnalyzerConfig) => void;
  inspectedSlot?: SlotKey | 'whole';
  onChangeInspectedSlot?: (slot: SlotKey | 'whole') => void;
  onOpenInDev?: (target: { collection: 'weapons' | 'stratagems'; id: string; front: CombatFront }) => void;
  onChangeContext?: (patch: {
    front?: CombatFront;
    subfaction?: SubfactionId;
    modifiers?: MissionModifierId[];
  }) => void;
}

const COMBAT_FRONTS: CombatFront[] = ['terminids', 'automatons', 'illuminate'];
const CRITICAL_BASE_WARNINGS = new Set<WarningCode>([
  'duplicate_stratagem',
  'multiple_exosuits',
  'backpack_conflict',
  'multiple_support_weapons',
  'no_anti_tank',
  'no_demolition',
  'incomplete',
]);

type InspectableItem = {
  id: string;
  name: string;
  capabilities: {
    radarByFront: FrontRadarMap;
    simBenchmarksByFront: FrontSimMap;
    chaos: number;
  };
};

export function LoadoutAnalyzerPanel({
  loadout,
  lang,
  compact = false,
  config,
  onChangeConfig,
  inspectedSlot: controlledSlot,
  onChangeInspectedSlot,
  onOpenInDev,
  onChangeContext,
}: LoadoutAnalyzerPanelProps) {
  const t = UI_TEXT[lang];
  const activeConfig = config ?? getDefaultAnalyzerConfig();
  const [showDetails, setShowDetails] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [internalSlot, setInternalSlot] = useState<SlotKey | 'whole'>('whole');
  // Manual front override is only valid while the loadout's own front tag is unchanged.
  const [manualFront, setManualFront] = useState<{ front: CombatFront; base: string } | null>(null);
  const [previewContext, setPreviewContext] = useState<{
    front: CombatFront;
    subfaction: SubfactionId;
    modifiers: MissionModifierId[];
  } | null>(null);

  const activeSlot = controlledSlot ?? internalSlot;
  const setActiveSlot = (s: SlotKey | 'whole') => {
    if (onChangeInspectedSlot) onChangeInspectedSlot(s);
    else setInternalSlot(s);
  };

  const signature = `${loadout.front}|${loadout.subfaction || 'standard'}|${(loadout.modifiers || []).join(',')}|${loadout.primaryId}|${loadout.secondaryId}|${loadout.throwableId}|${loadout.armorId}|${loadout.boosterId}|${loadout.stratagemIds.join(',')}|${JSON.stringify(activeConfig)}|${getRatingsVersion()}`;

  // When no front is set, default to the weakest front so the radar is always visible.
  const weakestFront = useMemo<CombatFront>(() => {
    let worst: CombatFront = 'terminids';
    let worstScore = Infinity;
    for (const f of COMBAT_FRONTS) {
      const score = analyzeLoadout({ ...loadout, front: f }, activeConfig).combatScore ?? 0;
      if (score < worstScore) {
        worstScore = score;
        worst = f;
      }
    }
    return worst;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  const ownFront: CombatFront | null = loadout.front === 'any' ? null : loadout.front;
  const effectiveFront: CombatFront =
    manualFront && manualFront.base === loadout.front ? manualFront.front : (ownFront ?? weakestFront);
  const isMatchingOwnFront = ownFront !== null && effectiveFront === ownFront;
  const isPreviewingOtherFront = ownFront !== null && effectiveFront !== ownFront;
  const evalSubfaction = isMatchingOwnFront
    ? normalizeSubfaction(effectiveFront, loadout.subfaction)
    : previewContext?.front === effectiveFront
      ? normalizeSubfaction(effectiveFront, previewContext.subfaction)
      : 'standard';
  const evalModifiers = isMatchingOwnFront
    ? normalizeModifiers(effectiveFront, loadout.modifiers)
    : previewContext?.front === effectiveFront
      ? normalizeModifiers(effectiveFront, previewContext.modifiers)
      : [];

  const analysis = analyzeLoadout(
    { ...loadout, front: effectiveFront, subfaction: evalSubfaction, modifiers: evalModifiers },
    activeConfig
  );

  const handleSelectSubfaction = (sfId: SubfactionId) => {
    if (isMatchingOwnFront && onChangeContext) {
      onChangeContext({ subfaction: sfId });
    } else {
      setPreviewContext({
        front: effectiveFront,
        subfaction: sfId,
        modifiers: evalModifiers,
      });
    }
  };

  const handleToggleModifier = (modId: MissionModifierId) => {
    const next = evalModifiers.includes(modId)
      ? evalModifiers.filter((x) => x !== modId)
      : [...evalModifiers, modId];
    if (isMatchingOwnFront && onChangeContext) {
      onChangeContext({ modifiers: next });
    } else {
      setPreviewContext({
        front: effectiveFront,
        subfaction: evalSubfaction,
        modifiers: next,
      });
    }
  };

  /* ----------------------------- inspectables ----------------------------- */
  const inspectableChips: Array<{ slot: SlotKey; label: string; item: InspectableItem; isStrat: boolean }> = [];
  const primary = loadout.primaryId ? weaponById.get(loadout.primaryId) : undefined;
  const secondary = loadout.secondaryId ? weaponById.get(loadout.secondaryId) : undefined;
  const throwable = loadout.throwableId ? weaponById.get(loadout.throwableId) : undefined;
  if (primary) inspectableChips.push({ slot: 'primary', label: t.slots.primary, item: primary, isStrat: false });
  if (secondary) inspectableChips.push({ slot: 'secondary', label: t.slots.secondary, item: secondary, isStrat: false });
  if (throwable) inspectableChips.push({ slot: 'throwable', label: t.slots.throwable, item: throwable, isStrat: false });
  loadout.stratagemIds.forEach((id, idx) => {
    const st = id ? stratagemById.get(id) : undefined;
    if (st) inspectableChips.push({ slot: `stratagem${idx}` as SlotKey, label: `#${idx + 1}`, item: st, isStrat: true });
  });
  const inspectedChip = activeSlot !== 'whole' ? inspectableChips.find((c) => c.slot === activeSlot) : undefined;

  /* ------------------------------- labels -------------------------------- */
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

  const demoBadges = [
    { on: analysis.demolitionReport.hasBugHoleClosing, label: t.analyzer.demoBugHole, tip: t.analyzer.demoBugHoleTip, cls: 'bg-hd-bg border-hd-border text-gray-200' },
    { on: analysis.demolitionReport.hasIlluminateExplosiveAdv, label: t.analyzer.demoIllumExp, tip: t.analyzer.demoIllumExpTip, cls: 'bg-hd-blue/10 border-hd-blue/40 text-hd-blue' },
    { on: analysis.demolitionReport.hasHeavySideObjDemo, label: t.analyzer.demoHeavySide, tip: t.analyzer.demoHeavySideTip, cls: 'bg-hd-yellow/10 border-hd-yellow/40 text-hd-yellow' },
    { on: analysis.demolitionReport.hasJammerBypass, label: t.analyzer.demoJammer, tip: t.analyzer.demoJammerTip, cls: 'bg-hd-hazard/15 border-hd-hazard/50 text-amber-200' },
  ].filter((b) => b.on);

  const toxicityColor =
    analysis.toxicityScore >= 60 ? 'bg-hd-danger' : analysis.toxicityScore >= 30 ? 'bg-hd-yellow' : 'bg-hd-green';
  const chaosColor =
    analysis.chaosScore >= activeConfig.chaosStampThreshold
      ? 'bg-hd-orange'
      : analysis.chaosScore > CHAOS_PENALTY_START
        ? 'bg-hd-yellow'
        : 'bg-hd-blue';

  const updateCustomField = <K extends keyof AnalyzerConfig>(key: K, value: AnalyzerConfig[K]) => {
    if (!onChangeConfig) return;
    onChangeConfig({ ...activeConfig, presetId: 'custom', [key]: value });
  };

  const criticalBaseWarnings = analysis.warnings
    .filter((w) => CRITICAL_BASE_WARNINGS.has(w))
    .map((w) => ({ key: w, text: warnText[w] }));
  const contextWarningEntries = analysis.contextWarnings.map((cw) => ({
    key: cw.key,
    text: lang === 'zh' ? cw.labelZh : cw.labelEn,
  }));
  const otherBaseWarnings = analysis.warnings
    .filter((w) => !CRITICAL_BASE_WARNINGS.has(w))
    .map((w) => ({ key: w, text: warnText[w] }));
  const allWarningEntries = [...criticalBaseWarnings, ...contextWarningEntries, ...otherBaseWarnings];
  const topWarnings = allWarningEntries.slice(0, compact ? 1 : 2);
  const restWarnings = allWarningEntries.slice(topWarnings.length);

  const radarScores = inspectedChip
    ? inspectedChip.item.capabilities.radarByFront[effectiveFront]
    : analysis.radar;
  const radarTier = inspectedChip
    ? getItemDisplayTier(inspectedChip.item.capabilities.radarByFront[effectiveFront], inspectedChip.item.capabilities.chaos)
    : (analysis.tier ?? 'yong');
  const reference = inspectedChip ? (analysis.radar ?? undefined) : (analysis.referenceRadar ?? undefined);

  const frontSwitcher = (
    <div className="flex items-center gap-1.5">
      <Segmented<CombatFront>
        ariaLabel={t.analyzer.previewFrontLabel}
        value={effectiveFront}
        onChange={(f) => setManualFront({ front: f, base: loadout.front })}
        options={COMBAT_FRONTS.map((f) => ({
          id: f,
          label: compact ? '' : t.picker.frontShort[f],
          icon: FRONT_ICONS[f],
          title: t.fronts[f],
        }))}
      />
      {!ownFront && !compact && (
        <span title={t.analyzer.weakestFrontHint} className="text-gray-400 cursor-help">
          <Info className="w-3.5 h-3.5" />
        </span>
      )}
    </div>
  );

  const tierStamp = analysis.tier && (
    <div
      title={t.analyzer.tierDesc[analysis.tier]}
      className={`hud-chamfer-sm border-2 font-tactical font-black tracking-wider leading-none ${
        compact ? 'px-2 py-1 text-sm' : 'px-3 py-1.5 text-xl'
      } ${TIER_BADGE_STYLES[analysis.tier]}`}
    >
      {t.analyzer.tierLabels[analysis.tier]}
      {analysis.tier === 'luan' && analysis.combatTier && (
        <span className="ml-1.5 text-xs font-normal opacity-90">
          ({t.analyzer.baseTierPrefix}:{t.analyzer.tierLabels[analysis.combatTier]})
        </span>
      )}
    </div>
  );

  return (
    <div className={`rounded-lg border border-hd-border bg-hd-surface ${compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'}`}>
      {/* Header: title | front switcher | score + stamp */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!compact && (
          <h3 className="font-tactical font-semibold text-sm uppercase tracking-wider text-hd-yellow flex items-center gap-1.5 shrink-0">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            {t.analyzer.title}
          </h3>
        )}
        {frontSwitcher}
        <div className="flex items-center gap-2.5 ml-auto">
          {analysis.combatScore !== null && (
            <span className="text-xs font-mono-tech text-gray-400 text-right leading-tight">
              {t.analyzer.combatScore}
              <strong className="block text-base text-white">{analysis.combatScore}</strong>
            </span>
          )}
          {tierStamp}
        </div>
      </div>

      {/* Assessment context strip (subfaction & mission modifiers) */}
      {!compact ? (
        <div className="rounded bg-hd-bg/60 border border-hd-border/70 px-2.5 py-2 space-y-1.5">
          {isPreviewingOtherFront && (
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-hd-border/60 text-xs">
              <span className="text-amber-300">
                {t.analyzer.previewOverrideHint(t.fronts[effectiveFront])}
              </span>
              <button
                type="button"
                onClick={() => {
                  setManualFront(null);
                  setPreviewContext(null);
                }}
                className="text-xs text-hd-blue hover:underline cursor-pointer"
              >
                {t.analyzer.resetPreviewFront}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-gray-400 w-9 shrink-0">
              {t.analyzer.contextSubfactionShort}
            </span>
            {SUBFACTIONS_BY_FRONT[effectiveFront].map((sf) => {
              const active = evalSubfaction === sf.id;
              const label = lang === 'zh' ? sf.labelZh : sf.labelEn;
              const interactive = Boolean(onChangeContext) || !isMatchingOwnFront;
              if (!interactive) {
                if (!active) return null;
                return (
                  <span
                    key={sf.id}
                    className="px-2 py-0.5 rounded border text-xs bg-hd-yellow/15 border-hd-yellow/50 text-hd-yellow font-medium"
                  >
                    {label}
                  </span>
                );
              }
              return (
                <button
                  key={sf.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectSubfaction(sf.id)}
                  className={`px-2 py-0.5 rounded border text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-hd-yellow border-hd-yellow text-hd-bg font-semibold'
                      : 'bg-hd-surface border-hd-border text-gray-300 hover:border-gray-500 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {MODIFIERS_BY_FRONT[effectiveFront].length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-gray-400 w-9 shrink-0">
                {t.analyzer.contextModifiersShort}
              </span>
              {MODIFIERS_BY_FRONT[effectiveFront].map((mod) => {
                const active = evalModifiers.includes(mod.id);
                const label = lang === 'zh' ? mod.labelZh : mod.labelEn;
                const interactive = Boolean(onChangeContext) || !isMatchingOwnFront;
                if (!interactive) {
                  if (!active) return null;
                  return (
                    <span
                      key={mod.id}
                      className="px-2 py-0.5 rounded border text-xs bg-hd-blue/15 border-hd-blue/50 text-hd-blue font-medium"
                    >
                      {label}
                    </span>
                  );
                }
                return (
                  <button
                    key={mod.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleToggleModifier(mod.id)}
                    className={`px-2 py-0.5 rounded border text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-hd-blue/15 border-hd-blue text-hd-blue font-medium'
                        : 'bg-hd-surface border-hd-border text-gray-300 hover:border-gray-500 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        (analysis.subfaction !== 'standard' || analysis.modifiers.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {analysis.subfaction !== 'standard' && (
              <span className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-hd-yellow/15 border border-hd-yellow/40 text-hd-yellow">
                {lang === 'zh'
                  ? getSubfactionMeta(analysis.subfaction)?.labelZh
                  : getSubfactionMeta(analysis.subfaction)?.labelEn}
              </span>
            )}
            {analysis.modifiers.map((m) => (
              <span
                key={m}
                className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-hd-blue/15 border border-hd-blue/40 text-hd-blue"
              >
                {lang === 'zh' ? getModifierMeta(m)?.labelZh : getModifierMeta(m)?.labelEn}
              </span>
            ))}
          </div>
        )
      )}

      {/* Single-item inspector chips */}
      {!compact && inspectableChips.length > 0 && (
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-1 px-1 sm:flex-wrap sm:overflow-visible">
          <Chip selected={!inspectedChip} onClick={() => setActiveSlot('whole')} className="shrink-0">
            {t.analyzer.viewWholeLoadout}
          </Chip>
          {inspectableChips.map((c) => {
            const active = inspectedChip?.slot === c.slot;
            return (
              <Chip
                key={c.slot}
                selected={active}
                title={getItemName(c.isStrat ? 'stratagems' : 'weapons', c.item, lang)}
                onClick={() => setActiveSlot(active ? 'whole' : c.slot)}
                className="shrink-0 max-w-40"
              >
                <span className="truncate">
                  {c.label}: {getItemName(c.isStrat ? 'stratagems' : 'weapons', c.item, lang)}
                </span>
              </Chip>
            );
          })}
          {import.meta.env.DEV && onOpenInDev && inspectedChip && (
            <button
              type="button"
              onClick={() =>
                onOpenInDev({
                  collection: inspectedChip.isStrat ? 'stratagems' : 'weapons',
                  id: inspectedChip.item.id,
                  front: effectiveFront,
                })
              }
              className="shrink-0 inline-flex items-center gap-1 min-h-8 px-2.5 py-1 rounded text-xs font-mono-tech bg-emerald-500/15 border border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer"
            >
              <Wrench className="w-3 h-3" />
              {lang === 'zh' ? '调参' : 'Tune'}
            </button>
          )}
        </div>
      )}

      {/* Radar + key metrics */}
      <div className={`flex ${compact ? 'flex-row items-center gap-3' : 'flex-col sm:flex-row sm:items-start items-center gap-4'}`}>
        {radarScores && (
          <div className="flex flex-col items-center shrink-0">
            <RadarChart
              radar={radarScores}
              reference={reference}
              tier={radarTier}
              lang={lang}
              size={compact ? 156 : 228}
              compact={compact}
            />
            {!compact && reference && (
              <span className="text-[11px] text-gray-400 mt-1.5">{t.analyzer.referenceLegend}</span>
            )}
          </div>
        )}

        <div className="flex-1 w-full min-w-0 space-y-2.5">
          {topWarnings.length > 0 && (
            <div className="space-y-1">
              {topWarnings.map((w) => (
                <div
                  key={w.key}
                  className="flex items-start gap-1.5 text-xs text-amber-200 bg-amber-950/30 border border-amber-700/40 rounded px-2.5 py-1.5"
                >
                  <AlertTriangle className="w-3.5 h-3.5 mt-px text-amber-400 shrink-0" />
                  <span>{w.text}</span>
                </div>
              ))}
              {!compact && restWarnings.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowDetails(true)}
                  className="text-xs text-amber-300/80 hover:text-amber-200 underline-offset-2 hover:underline cursor-pointer"
                >
                  {t.analyzer.moreWarnings(restWarnings.length)}
                </button>
              )}
            </div>
          )}

          <Meter label={t.analyzer.toxicity} value={analysis.toxicityScore} color={toxicityColor} />
          <Meter
            label={t.analyzer.chaos}
            value={analysis.chaosScore}
            color={chaosColor}
            valueClass="text-amber-300"
            marker={activeConfig.chaosStampThreshold}
            markerTitle={`${t.analyzer.chaosThresholdLabel}: ${activeConfig.chaosStampThreshold}`}
          />

          <div className="flex flex-wrap gap-1.5 pt-0.5">
            {capList.map((c) => (
              <span
                key={c.key}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium border ${
                  c.active
                    ? 'bg-hd-green/15 border-hd-green/50 text-hd-green'
                    : 'bg-hd-surface-2 border-hd-border text-gray-400 line-through'
                }`}
              >
                <CheckCircle2 className="w-3 h-3" />
                {c.label}
              </span>
            ))}
            {analysis.capabilities.elements.map((el) => (
              <span
                key={el}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs bg-hd-surface-2 border border-hd-border text-amber-300"
              >
                <Flame className="w-3 h-3" />
                {t.elements[el] ?? el}
              </span>
            ))}
          </div>

          {!compact && (analysis.synergies.length > 0 || analysis.contextSynergies.length > 0) && (
            <div className="space-y-1">
              {analysis.contextSynergies.map((syn) => (
                <div
                  key={syn.key}
                  className="flex items-start gap-1.5 text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-800/40 rounded px-2.5 py-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 mt-px shrink-0" />
                  <span>{lang === 'zh' ? syn.labelZh : syn.labelEn}</span>
                </div>
              ))}
              {analysis.synergies.map((syn) => (
                <div
                  key={syn}
                  className="flex items-start gap-1.5 text-xs text-emerald-300 bg-emerald-950/30 border border-emerald-800/40 rounded px-2.5 py-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 mt-px shrink-0" />
                  <span>{t.analyzer.synergyLabels[syn] ?? syn}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Collapsible details & rule customization */}
      {!compact && (
        <div className="pt-2 border-t border-hd-border/80 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              icon={showDetails ? ChevronUp : ChevronDown}
              aria-expanded={showDetails}
              onClick={() => setShowDetails((v) => !v)}
            >
              {showDetails ? t.analyzer.lessDetails : t.analyzer.moreDetails}
            </Button>
            {onChangeConfig && (
              <Button
                size="sm"
                icon={SlidersHorizontal}
                iconClassName="text-hd-yellow"
                aria-expanded={showCustomize}
                onClick={() => setShowCustomize((v) => !v)}
              >
                {t.analyzer.customizeToggle}
              </Button>
            )}
          </div>

          {showDetails && (
            <div className="space-y-2.5 animate-reveal">
              {demoBadges.length > 0 && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {demoBadges.map((b) => (
                    <span key={b.label} title={b.tip} className={`px-2 py-0.5 rounded border cursor-help ${b.cls}`}>
                      {b.label}
                    </span>
                  ))}
                </div>
              )}

              {restWarnings.length > 0 && (
                <div className="space-y-1">
                  {restWarnings.map((w) => (
                    <div
                      key={w.key}
                      className="flex items-start gap-1.5 text-xs text-amber-200 bg-amber-950/30 border border-amber-700/40 rounded px-2.5 py-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5 mt-px text-amber-400 shrink-0" />
                      <span>{w.text}</span>
                    </div>
                  ))}
                </div>
              )}

              {inspectedChip && inspectedChip.item.capabilities.simBenchmarksByFront[effectiveFront].length > 0 && (
                <div className="rounded bg-hd-bg border border-hd-border px-3 py-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                  <span className="font-semibold text-gray-400">{t.analyzer.simBenchmarksTitle}:</span>
                  {inspectedChip.item.capabilities.simBenchmarksByFront[effectiveFront].map((bm, i) => (
                    <span key={i} className="text-gray-300">
                      {lang === 'zh' ? bm.enemyZh : bm.enemyEn}
                      <span className="text-gray-400 ml-0.5">({lang === 'zh' ? bm.noteZh : bm.noteEn})</span>:{' '}
                      <strong className="font-mono-tech text-hd-yellow">
                        {bm.shots !== null && bm.ttkS !== null
                          ? `${bm.shots}${t.picker.shotsUnit}/${bm.ttkS}s`
                          : t.picker.noPen}
                      </strong>
                    </span>
                  ))}
                </div>
              )}

              <div
                className={`grid grid-cols-1 ${analysis.combatScore !== null ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3 p-3 rounded bg-hd-bg border border-hd-border text-xs`}
              >
                {analysis.combatScore !== null && (
                  <Breakdown
                    title={`${t.analyzer.combatScore} (${analysis.combatScore})`}
                    items={analysis.combatBreakdown}
                    lang={lang}
                    colorFor={(item) =>
                      item.key === 'base_power' ? 'text-hd-yellow' : item.delta > 0 ? 'text-hd-green' : 'text-hd-danger'
                    }
                    format={(item) => (item.key === 'base_power' ? `${item.delta}` : undefined)}
                  />
                )}
                <Breakdown
                  title={`${t.analyzer.toxicity} (${analysis.toxicityScore})`}
                  items={analysis.toxicityBreakdown}
                  lang={lang}
                  colorFor={(item) => (item.delta > 0 ? 'text-hd-danger' : 'text-hd-green')}
                />
                <Breakdown
                  title={`${t.analyzer.chaos} (${analysis.chaosScore})`}
                  items={analysis.chaosBreakdown}
                  lang={lang}
                  colorFor={(item) => (item.delta > 0 ? 'text-amber-300' : 'text-hd-green')}
                />
              </div>
            </div>
          )}

          {showCustomize && onChangeConfig && (
            <div className="p-3 rounded bg-hd-bg border border-hd-border space-y-3 text-xs animate-reveal">
              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: 'standard', label: t.analyzer.presetStandard },
                    { id: 'chaos_fun', label: t.analyzer.presetChaosFun },
                    { id: 'pure_prison', label: t.analyzer.presetPurePrison },
                  ] as const
                ).map((p) => (
                  <Chip
                    key={p.id}
                    selected={activeConfig.presetId === p.id}
                    onClick={() => onChangeConfig({ ...ANALYZER_PRESETS[p.id] })}
                  >
                    {p.label}
                  </Chip>
                ))}
                <Button
                  size="sm"
                  icon={RotateCcw}
                  onClick={() => onChangeConfig(getDefaultAnalyzerConfig())}
                  className="ml-auto"
                >
                  {t.analyzer.resetRules}
                </Button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Slider
                  label={t.analyzer.chaosThresholdLabel}
                  value={activeConfig.chaosStampThreshold}
                  min={40}
                  max={95}
                  step={5}
                  accent="accent-hd-orange"
                  valueClass="text-hd-orange"
                  onChange={(v) => updateCustomField('chaosStampThreshold', v)}
                />
                <Slider
                  label={t.analyzer.weightAtLabel}
                  value={activeConfig.weightNoAntiTank}
                  min={10}
                  max={45}
                  step={2}
                  onChange={(v) => updateCustomField('weightNoAntiTank', v)}
                />
                <Slider
                  label={t.analyzer.weightDemoLabel}
                  value={activeConfig.weightNoDemolition}
                  min={5}
                  max={35}
                  step={2}
                  onChange={(v) => updateCustomField('weightNoDemolition', v)}
                />
                <Slider
                  label={t.analyzer.weightChaosToxLabel}
                  value={activeConfig.weightChaosIntoToxicity}
                  min={0}
                  max={0.8}
                  step={0.05}
                  display={(v) => v.toFixed(2)}
                  onChange={(v) => updateCustomField('weightChaosIntoToxicity', v)}
                />
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------------ */

function Meter({
  label,
  value,
  color,
  valueClass = 'text-white',
  marker,
  markerTitle,
}: {
  label: string;
  value: number;
  color: string;
  valueClass?: string;
  marker?: number;
  markerTitle?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-gray-400">{label}</span>
        <span className={`font-mono-tech font-bold ${valueClass}`}>{value}/100</span>
      </div>
      <div
        role="meter"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative w-full h-1.5 bg-hd-bg rounded-full overflow-hidden"
      >
        <div className={`h-full transition-all duration-300 ${color}`} style={{ width: `${value}%` }} />
        {marker !== undefined && (
          <div title={markerTitle} className="absolute top-0 bottom-0 w-0.5 bg-white/80" style={{ left: `${marker}%` }} />
        )}
      </div>
    </div>
  );
}

type BreakdownItem = { key: string; labelZh: string; labelEn: string; delta: number };

function Breakdown({
  title,
  items,
  lang,
  colorFor,
  format,
}: {
  title: string;
  items: BreakdownItem[];
  lang: Lang;
  colorFor: (item: BreakdownItem) => string;
  format?: (item: BreakdownItem) => string | undefined;
}) {
  return (
    <div className="space-y-1">
      <div className="font-semibold text-gray-300 mb-1">{title}</div>
      {items.length === 0 ? (
        <div className="text-gray-400">—</div>
      ) : (
        items.map((item) => (
          <div key={item.key} className="flex justify-between gap-2 text-gray-300">
            <span>{lang === 'zh' ? item.labelZh : item.labelEn}</span>
            <span className={`font-mono-tech ${colorFor(item)}`}>
              {format?.(item) ?? (item.delta > 0 ? `+${item.delta}` : item.delta)}
            </span>
          </div>
        ))
      )}
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  accent = 'accent-hd-yellow',
  valueClass = 'text-hd-yellow',
  display,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  accent?: string;
  valueClass?: string;
  display?: (v: number) => string;
}) {
  return (
    <label className="space-y-1">
      <div className="flex justify-between text-gray-300">
        <span>{label}</span>
        <span className={`font-mono-tech ${valueClass}`}>{display ? display(value) : value}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className={`w-full ${accent}`}
      />
    </label>
  );
}
