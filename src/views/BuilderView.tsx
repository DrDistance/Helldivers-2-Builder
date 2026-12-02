import { useState } from 'react';
import {
  ChevronDown,
  Copy,
  Crosshair,
  Dices,
  Download,
  FilePlus2,
  Import,
  Link2,
  Lock,
  Save,
  Share2,
  Shield,
  Skull,
  Biohazard,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  armorById,
  boosterById,
  getItemEffect,
  getItemName,
  passiveById,
  stratagemById,
  weaponById,
  type CombatFront,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type {
  ArmoryCategory,
  FrontTag,
  Loadout,
  MissionModifierId,
  RoleTag,
  SlotKey,
  WarbondProfile,
} from '../types/loadout';
import {
  MODIFIERS_BY_FRONT,
  SUBFACTIONS_BY_FRONT,
  normalizeModifiers,
  normalizeSubfaction,
} from '../utils/subfactions';
import { buildShareLink } from '../utils/clipboard';
import { decodeLoadoutShareCode, encodeLoadoutShareCode } from '../utils/codec';
import { exportLoadoutCardPng } from '../utils/exportCard';
import { randomizeLoadout, type RandomizePreset } from '../utils/randomizer';
import type { AnalyzerConfig } from '../utils/storage';
import { EquipmentPickerModal, type PickerTarget } from '../components/EquipmentPickerModal';
import { ItemIcon } from '../components/ItemIcon';
import { LoadoutAnalyzerPanel } from '../components/LoadoutAnalyzerPanel';
import { StratagemArrows } from '../components/StratagemArrows';
import { copyAndToast, type ToastFn } from '../components/Toast';
import {
  Button,
  Chip,
  FieldLabel,
  FrontIcon,
  IconButton,
  Menu,
  Panel,
  Segmented,
  Toggle,
  type MenuItem,
} from '../components/ui';

export type SaveStatus = 'draft' | 'dirty' | 'saved';

interface BuilderViewProps {
  loadout: Loadout;
  onChange: (next: Loadout) => void;
  onNewBlank: () => void;
  lang: Lang;
  profile: WarbondProfile;
  savedCategory: ArmoryCategory | null;
  saveStatus: SaveStatus;
  onSaveToArmory: (loadout: Loadout, targetCategory: ArmoryCategory, asNew?: boolean) => void;
  onAddToPoisonPack: (loadout: Loadout) => void;
  onToast: ToastFn;
  analyzerConfig?: AnalyzerConfig;
  onChangeAnalyzerConfig?: (next: AnalyzerConfig) => void;
  onOpenInDev?: (target: { collection: 'weapons' | 'stratagems'; id: string; front: CombatFront }) => void;
}

const FRONTS: FrontTag[] = ['any', 'terminids', 'automatons', 'illuminate'];
const ROLES: RoleTag[] = ['anti-tank', 'crowd-clear', 'demolition', 'support', 'stealth', 'poison'];

export function BuilderView({
  loadout,
  onChange,
  onNewBlank,
  lang,
  profile,
  savedCategory,
  saveStatus,
  onSaveToArmory,
  onAddToPoisonPack,
  onToast,
  analyzerConfig,
  onChangeAnalyzerConfig,
  onOpenInDev,
}: BuilderViewProps) {
  const t = UI_TEXT[lang];
  const [lockedSlots, setLockedSlots] = useState<Set<SlotKey>>(() => new Set());
  const [respectRules, setRespectRules] = useState(true);
  const [randomPreset, setRandomPreset] = useState<RandomizePreset>('tactical');
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [showImportBox, setShowImportBox] = useState(false);
  const [importText, setImportText] = useState('');
  const [inspectedSlot, setInspectedSlot] = useState<SlotKey | 'whole'>('whole');

  const patch = (p: Partial<Loadout>) => onChange({ ...loadout, ...p, updatedAt: Date.now() });

  const toggleLock = (slot: SlotKey) => {
    setLockedSlots((prev) => {
      const next = new Set(prev);
      if (next.has(slot)) next.delete(slot);
      else next.add(slot);
      return next;
    });
  };

  const toggleRole = (role: RoleTag) => {
    const exists = loadout.tags.includes(role);
    patch({ tags: exists ? loadout.tags.filter((r) => r !== role) : [...loadout.tags, role] });
  };

  const handleRandomize = () => {
    onChange(randomizeLoadout(loadout, lockedSlots, profile, respectRules, randomPreset, analyzerConfig));
  };

  const handleClear = () => {
    const prev = loadout;
    patch({
      primaryId: lockedSlots.has('primary') ? loadout.primaryId : null,
      secondaryId: lockedSlots.has('secondary') ? loadout.secondaryId : null,
      throwableId: lockedSlots.has('throwable') ? loadout.throwableId : null,
      armorId: lockedSlots.has('armor') ? loadout.armorId : null,
      boosterId: lockedSlots.has('booster') ? loadout.boosterId : null,
      stratagemIds: loadout.stratagemIds.map((id, i) => (lockedSlots.has(`stratagem${i}` as SlotKey) ? id : null)),
    });
    onToast(t.builder.clearedMsg, {
      tone: 'info',
      action: { label: t.common.undo, onClick: () => onChange(prev) },
    });
  };

  const handleCopyShareCode = () =>
    copyAndToast(encodeLoadoutShareCode(loadout), t.common.copied, t.common.copyFailed, onToast);

  const handleCopyShareLink = () =>
    copyAndToast(buildShareLink(encodeLoadoutShareCode(loadout)), t.common.linkCopied, t.common.copyFailed, onToast);

  const handleImportCode = () => {
    const res = decodeLoadoutShareCode(importText);
    if (!res.ok) {
      onToast(t.builder.invalidCode, { tone: 'error' });
      return;
    }
    onChange(res.loadout);
    setImportText('');
    setShowImportBox(false);
    onToast(
      res.unknownCount > 0 ? `(${res.unknownCount}) ${t.common.unknownItemsWarning}` : t.builder.loadedFromArmory,
      { tone: res.unknownCount > 0 ? 'info' : 'success' }
    );
  };

  /* ---------------------------- save actions ---------------------------- */

  const primarySave =
    savedCategory === 'personal'
      ? { label: t.builder.updatePersonal, icon: Save, run: () => onSaveToArmory(loadout, 'personal', false) }
      : savedCategory === 'blindbox'
        ? { label: t.builder.updateBlindbox, icon: Save, run: () => onSaveToArmory(loadout, 'blindbox', false) }
        : { label: t.builder.saveToPersonal, icon: Shield, run: () => onSaveToArmory(loadout, 'personal', false) };

  const otherSaveItems: MenuItem[] =
    savedCategory === null
      ? [{ label: t.builder.saveToBlindbox, icon: Skull, onSelect: () => onSaveToArmory(loadout, 'blindbox', false) }]
      : [
          { label: t.builder.saveAsPersonal, icon: Shield, onSelect: () => onSaveToArmory(loadout, 'personal', true) },
          { label: t.builder.saveAsBlindbox, icon: Skull, onSelect: () => onSaveToArmory(loadout, 'blindbox', true) },
        ];

  const shareItems: MenuItem[] = [
    { label: t.common.copyShareLink, icon: Link2, onSelect: handleCopyShareLink },
    { label: t.builder.copyShareCode, icon: Copy, onSelect: handleCopyShareCode },
    { label: t.builder.exportPng, icon: Download, onSelect: () => exportLoadoutCardPng(loadout, lang) },
  ];

  const statusPill =
    saveStatus === 'saved'
      ? { text: t.common.allSaved, cls: 'text-hd-green border-hd-green/40 bg-hd-green/10', dot: 'bg-hd-green' }
      : saveStatus === 'dirty'
        ? { text: t.common.changesUnsaved, cls: 'text-amber-300 border-amber-500/40 bg-amber-500/10', dot: 'bg-amber-400' }
        : { text: t.common.draftUnsaved, cls: 'text-gray-300 border-hd-border bg-hd-bg', dot: 'bg-gray-400' };

  /* ------------------------------ gear data ----------------------------- */

  const primary = loadout.primaryId ? weaponById.get(loadout.primaryId) : undefined;
  const secondary = loadout.secondaryId ? weaponById.get(loadout.secondaryId) : undefined;
  const throwable = loadout.throwableId ? weaponById.get(loadout.throwableId) : undefined;
  const armor = loadout.armorId ? armorById.get(loadout.armorId) : undefined;
  const passive = armor?.passiveId ? passiveById.get(armor.passiveId) : undefined;
  const booster = loadout.boosterId ? boosterById.get(loadout.boosterId) : undefined;

  const gearCards: Array<{
    slot: SlotKey;
    target: PickerTarget;
    label: string;
    name: string;
    empty: boolean;
    sub?: string;
    subIcon?: string;
    subRemoteIcon?: string;
    subTitle?: string;
    localIcon?: string;
    remoteIcon?: string;
  }> = [
    {
      slot: 'primary',
      target: { type: 'primary' },
      label: t.slots.primary,
      name: primary ? getItemName('weapons', primary, lang) : t.common.none,
      empty: !primary,
      localIcon: primary?.localIcon,
      remoteIcon: primary?.remoteIcon,
    },
    {
      slot: 'secondary',
      target: { type: 'secondary' },
      label: t.slots.secondary,
      name: secondary ? getItemName('weapons', secondary, lang) : t.common.none,
      empty: !secondary,
      localIcon: secondary?.localIcon,
      remoteIcon: secondary?.remoteIcon,
    },
    {
      slot: 'throwable',
      target: { type: 'throwable' },
      label: t.slots.throwable,
      name: throwable ? getItemName('weapons', throwable, lang) : t.common.none,
      empty: !throwable,
      localIcon: throwable?.localIcon,
      remoteIcon: throwable?.remoteIcon,
    },
    {
      slot: 'armor',
      target: { type: 'armor' },
      label: t.slots.armor,
      name: armor ? getItemName('armors', armor, lang) : t.common.none,
      empty: !armor,
      sub: passive ? getItemName('passives', passive, lang) : undefined,
      subIcon: passive?.localIcon,
      subRemoteIcon: passive?.remoteIcon,
      subTitle: passive ? getItemEffect('passives', passive, lang) : undefined,
      localIcon: armor?.localIcon,
      remoteIcon: armor?.remoteIcon,
    },
    {
      slot: 'booster',
      target: { type: 'booster' },
      label: `${t.slots.booster} (${t.common.optional})`,
      name: booster ? getItemName('boosters', booster, lang) : t.common.none,
      empty: !booster,
      localIcon: booster?.localIcon,
      remoteIcon: booster?.remoteIcon,
    },
  ];

  const renderLock = (slot: SlotKey) => {
    const locked = lockedSlots.has(slot);
    return (
      <IconButton
        icon={locked ? Lock : Unlock}
        label={locked ? t.builder.unlockSlot : t.builder.lockSlot}
        active={locked}
        aria-pressed={locked}
        onClick={() => toggleLock(slot)}
        className="absolute top-1 right-1 z-10"
        iconClassName="w-3.5 h-3.5"
      />
    );
  };

  return (
    <div className="space-y-4 pb-16 md:pb-0">
      {/* ------------------------------ Identity ------------------------------ */}
      <Panel bodyClassName="space-y-3">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={loadout.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder={t.builder.namePlaceholder}
            className="flex-1 min-w-0 h-10 px-3 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-sm sm:text-base font-tactical font-semibold text-white placeholder:font-sans placeholder:font-normal placeholder:text-gray-500"
          />
          <span
            role="status"
            title={statusPill.text}
            aria-label={statusPill.text}
            className={`inline-flex items-center gap-1.5 h-7 px-2 rounded border text-xs whitespace-nowrap ${statusPill.cls}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusPill.dot}`} />
            <span className="hidden sm:inline">{statusPill.text}</span>
          </span>
          <Menu
            label={t.common.more}
            items={[
              { label: t.builder.newBlank, icon: FilePlus2, onSelect: onNewBlank },
              { label: t.common.clear, icon: Trash2, onSelect: handleClear, danger: true },
            ]}
          />
        </div>

        <input
          type="text"
          value={loadout.note || ''}
          onChange={(e) => patch({ note: e.target.value })}
          placeholder={t.builder.notePlaceholder}
          className="w-full h-9 px-3 rounded bg-hd-bg border border-hd-border focus:border-hd-yellow outline-none text-xs text-gray-200 placeholder:text-gray-500"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          <FieldLabel className="w-16 sm:w-20">{t.common.roles}</FieldLabel>
          {ROLES.map((r) => (
            <Chip key={r} tone="multi" selected={loadout.tags.includes(r)} onClick={() => toggleRole(r)}>
              {t.roles[r]}
            </Chip>
          ))}
        </div>

        <div className="rounded-md border border-hd-border/80 bg-hd-bg/50 px-3 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <FieldLabel className="w-16 sm:w-20">{t.common.front}</FieldLabel>
            {FRONTS.map((f) => (
              <Chip
                key={f}
                selected={loadout.front === f}
                onClick={() =>
                  patch({
                    front: f,
                    subfaction: normalizeSubfaction(f, loadout.subfaction),
                    modifiers: normalizeModifiers(f, loadout.modifiers),
                  })
                }
              >
                <FrontIcon front={f} />
                {t.fronts[f]}
              </Chip>
            ))}
          </div>

          {loadout.front !== 'any' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <FieldLabel className="w-16 sm:w-20">{t.common.subfaction}</FieldLabel>
              {SUBFACTIONS_BY_FRONT[loadout.front].map((sf) => {
                const active = normalizeSubfaction(loadout.front, loadout.subfaction) === sf.id;
                return (
                  <Chip
                    key={sf.id}
                    selected={active}
                    onClick={() => patch({ subfaction: sf.id })}
                  >
                    {lang === 'zh' ? sf.labelZh : sf.labelEn}
                  </Chip>
                );
              })}
            </div>
          )}

          {loadout.front !== 'any' && MODIFIERS_BY_FRONT[loadout.front].length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <FieldLabel className="w-16 sm:w-20">{t.common.modifiers}</FieldLabel>
              {MODIFIERS_BY_FRONT[loadout.front].map((mod) => {
                const cur = normalizeModifiers(loadout.front, loadout.modifiers);
                const active = cur.includes(mod.id);
                const toggleMod = (id: MissionModifierId) => {
                  const next = active ? cur.filter((x) => x !== id) : [...cur, id];
                  patch({ modifiers: next });
                };
                return (
                  <Chip
                    key={mod.id}
                    tone="multi"
                    selected={active}
                    onClick={() => toggleMod(mod.id)}
                  >
                    {lang === 'zh' ? mod.labelZh : mod.labelEn}
                  </Chip>
                );
              })}
            </div>
          )}
        </div>
      </Panel>

      {/* ----------------------------- Randomizer ----------------------------- */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-hd-border bg-hd-surface px-3 py-2">
        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-tactical font-semibold uppercase tracking-wider text-gray-400 mr-1">
          <Dices className="w-4 h-4 text-hd-yellow" />
          {t.builder.randomizerLabel}
        </span>
        <Segmented<RandomizePreset>
          ariaLabel={t.builder.randomizerLabel}
          value={randomPreset}
          onChange={setRandomPreset}
          options={[
            { id: 'tactical', label: t.builder.presetTactical, icon: Crosshair, title: t.builder.presetTacticalTip },
            { id: 'classic', label: t.builder.presetClassic, icon: Dices, title: t.builder.presetClassicTip },
            { id: 'poison', label: t.builder.presetPoison, icon: Biohazard, title: t.builder.presetPoisonTip, tone: 'hazard' },
          ]}
        />
        <Toggle checked={respectRules} onChange={setRespectRules} title={t.builder.respectRulesTip} className="px-1">
          {t.builder.respectRules}
        </Toggle>
        <div className="flex items-center gap-2 ml-auto">
          <span className="hidden lg:inline text-xs text-gray-400" title={t.builder.lockHint}>
            {lockedSlots.size > 0 ? (
              <span className="inline-flex items-center gap-1 text-hd-yellow">
                <Lock className="w-3 h-3" />
                {t.builder.lockedCount(lockedSlots.size)}
              </span>
            ) : (
              t.builder.lockHint
            )}
          </span>
          <Button variant="primary" icon={Dices} onClick={handleRandomize} className="hidden md:inline-flex">
            {t.builder.randomize}
          </Button>
        </div>
      </div>

      {/* -------------------------------- Gear -------------------------------- */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 px-0.5">
          <span className="text-xs font-tactical font-semibold uppercase tracking-wider text-gray-400">
            {t.builder.gearTitle}
          </span>
          <span className="h-px flex-1 bg-hd-border/60" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {gearCards.map((g) => {
            const locked = lockedSlots.has(g.slot);
            return (
              <div
                key={g.slot}
                className={`relative rounded-lg border bg-hd-surface hover:border-hd-yellow/70 transition-colors ${
                  locked ? 'border-hd-yellow/60' : 'border-hd-border'
                } ${g.slot === 'booster' ? 'col-span-2 sm:col-span-1' : ''}`}
              >
                {renderLock(g.slot)}
                <button
                  type="button"
                  onClick={() => setPickerTarget(g.target)}
                  className="w-full h-full flex flex-col items-center justify-start gap-1.5 px-3 pt-3 pb-3 text-center cursor-pointer rounded-lg"
                >
                  <span className="text-xs uppercase tracking-wider text-gray-400 max-w-[calc(100%-1.75rem)] truncate">
                    {g.label}
                  </span>
                <ItemIcon localIcon={g.localIcon} remoteIcon={g.remoteIcon} alt={g.name} className="w-24 h-16" />
                <span className={`text-sm font-medium line-clamp-1 ${g.empty ? 'text-gray-500' : 'text-white'}`}>
                  {g.name}
                </span>
                {g.sub && (
                  <span
                    title={g.subTitle}
                    className="inline-flex items-center justify-center gap-1 text-xs text-hd-yellow max-w-full"
                  >
                    {g.subIcon && (
                      <ItemIcon localIcon={g.subIcon} remoteIcon={g.subRemoteIcon} alt={g.sub} className="w-4 h-4 shrink-0" />
                    )}
                    <span className="truncate">{g.sub}</span>
                  </span>
                )}
              </button>
            </div>
          );
        })}
        </div>
      </div>

      {/* ------------------------------ Stratagems ---------------------------- */}
      <div className="space-y-2">
        <div className="flex items-center gap-2 px-0.5">
          <span className="text-xs font-tactical font-semibold uppercase tracking-wider text-gray-400">
            {t.builder.stratagemsTitle}
          </span>
          <span className="h-px flex-1 bg-hd-border/60" />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {loadout.stratagemIds.map((id, idx) => {
          const st = id ? stratagemById.get(id) : undefined;
          const slot = `stratagem${idx}` as SlotKey;
          const locked = lockedSlots.has(slot);
          const accent =
            st?.permitType === 'offensive'
              ? 'border-t-hd-red'
              : st?.permitType === 'defensive'
                ? 'border-t-hd-green'
                : st
                  ? 'border-t-hd-blue'
                  : 'border-t-hd-border';
          const name = st ? getItemName('stratagems', st, lang) : t.common.none;

          return (
            <div
              key={slot}
              className={`relative rounded-lg border border-t-[3px] ${accent} bg-hd-surface hover:border-hd-yellow/70 transition-colors ${
                locked ? 'border-hd-yellow/60' : 'border-hd-border'
              }`}
            >
              {renderLock(slot)}
              <button
                type="button"
                onClick={() => setPickerTarget({ type: 'stratagem', slotIndex: idx })}
                className="w-full flex items-center gap-3 p-3 pr-10 text-left cursor-pointer rounded-lg"
              >
                <ItemIcon localIcon={st?.localIcon} remoteIcon={st?.remoteIcon} alt={name} className="w-12 h-12 sm:w-14 sm:h-14 shrink-0" />
                <span className="min-w-0 flex-1 space-y-1">
                  <span className="block text-xs font-mono-tech text-gray-400">
                    {t.slots.stratagem} #{idx + 1}
                  </span>
                  <span className={`block text-sm font-medium leading-snug line-clamp-2 ${st ? 'text-white' : 'text-gray-500'}`}>
                    {name}
                  </span>
                  {st?.code && <StratagemArrows code={st.code} size={13} />}
                </span>
              </button>
            </div>
          );
        })}
        </div>
      </div>

      {/* ------------------------- Analyzer & Actions ------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2 min-w-0">
          <LoadoutAnalyzerPanel
            loadout={loadout}
            lang={lang}
            config={analyzerConfig}
            onChangeConfig={onChangeAnalyzerConfig}
            inspectedSlot={inspectedSlot}
            onChangeInspectedSlot={setInspectedSlot}
            onOpenInDev={onOpenInDev}
            onChangeContext={(next) => {
              const nextFront = next.front ?? loadout.front;
              patch({
                front: nextFront,
                subfaction: normalizeSubfaction(nextFront, next.subfaction ?? loadout.subfaction),
                modifiers: normalizeModifiers(nextFront, next.modifiers ?? loadout.modifiers),
              });
            }}
          />
        </div>

        <Panel title={t.builder.actionsTitle} icon={Save} className="lg:sticky lg:top-20" bodyClassName="space-y-2.5">
          <div className="flex items-stretch gap-1.5">
            <Button variant="primary" size="lg" icon={primarySave.icon} onClick={primarySave.run} className="flex-1">
              {primarySave.label}
            </Button>
            <Menu
              label={t.builder.otherSaveTargets}
              items={otherSaveItems}
              trigger={({ open, toggle }) => (
                <Button
                  variant="secondary"
                  size="lg"
                  aria-label={t.builder.otherSaveTargets}
                  title={t.builder.otherSaveTargets}
                  aria-expanded={open}
                  onClick={toggle}
                  className="px-2.5"
                >
                  <ChevronDown className="w-4 h-4" />
                </Button>
              )}
            />
          </div>

          <Button variant="poison" size="lg" block icon={Skull} onClick={() => onAddToPoisonPack(loadout)}>
            {t.builder.addToPoisonPack}
          </Button>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <Menu
              label={t.common.share}
              align="left"
              items={shareItems}
              trigger={({ open, toggle }) => (
                <Button icon={Share2} aria-expanded={open} onClick={toggle} block>
                  {t.common.share}
                  <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                </Button>
              )}
            />
            <Button icon={Import} onClick={() => setShowImportBox((v) => !v)} aria-expanded={showImportBox}>
              {t.builder.importShareCode}
            </Button>
          </div>

          {showImportBox && (
            <div className="flex gap-2 pt-1 animate-reveal">
              <input
                type="text"
                autoFocus
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleImportCode()}
                placeholder={t.builder.importPrompt}
                className="flex-1 min-w-0 h-9 px-2.5 rounded bg-hd-bg border border-hd-border focus:border-hd-blue outline-none text-xs text-white"
              />
              <Button variant="info" onClick={handleImportCode}>
                {t.common.confirm}
              </Button>
            </div>
          )}
        </Panel>
      </div>

      {/* --------------------------- Mobile action bar ------------------------ */}
      <div className="md:hidden fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-20 border-t border-hd-border bg-hd-bg/95 backdrop-blur-md px-3 py-2 flex items-center gap-2">
        <Button icon={Dices} onClick={handleRandomize} aria-label={t.builder.randomize}>
          {t.builder.randomize}
        </Button>
        <Button variant="primary" icon={primarySave.icon} onClick={primarySave.run} className="flex-1">
          {primarySave.label}
        </Button>
        <Menu
          label={t.common.share}
          direction="up"
          items={[
            { label: t.builder.addToPoisonPack, icon: Skull, onSelect: () => onAddToPoisonPack(loadout) },
            ...otherSaveItems,
            ...shareItems,
          ]}
        />
      </div>

      {pickerTarget && (
        <EquipmentPickerModal
          target={pickerTarget}
          lang={lang}
          profile={profile}
          equippedStratagemIds={loadout.stratagemIds}
          activeFront={loadout.front}
          currentSelectedId={
            pickerTarget.type === 'primary'
              ? loadout.primaryId
              : pickerTarget.type === 'secondary'
                ? loadout.secondaryId
                : pickerTarget.type === 'throwable'
                  ? loadout.throwableId
                  : pickerTarget.type === 'armor'
                    ? loadout.armorId
                    : pickerTarget.type === 'booster'
                      ? loadout.boosterId
                      : loadout.stratagemIds[pickerTarget.slotIndex]
          }
          respectGameRules={respectRules}
          onSelect={(id) => {
            if (pickerTarget.type === 'primary') patch({ primaryId: id });
            else if (pickerTarget.type === 'secondary') patch({ secondaryId: id });
            else if (pickerTarget.type === 'throwable') patch({ throwableId: id });
            else if (pickerTarget.type === 'armor') patch({ armorId: id });
            else if (pickerTarget.type === 'booster') patch({ boosterId: id });
            else if (pickerTarget.type === 'stratagem') {
              const next = [...loadout.stratagemIds];
              next[pickerTarget.slotIndex] = id;
              patch({ stratagemIds: next });
            }
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
}
