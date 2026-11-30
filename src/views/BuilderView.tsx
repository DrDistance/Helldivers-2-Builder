import { useState } from 'react';
import {
  Copy,
  Dices,
  Download,
  FilePlus2,
  Import,
  Lock,
  Save,
  Shield,
  Skull,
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
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { ArmoryCategory, FrontTag, Loadout, RoleTag, SlotKey, WarbondProfile } from '../types/loadout';
import { decodeLoadoutShareCode, encodeLoadoutShareCode } from '../utils/codec';
import { exportLoadoutCardPng } from '../utils/exportCard';
import { randomizeLoadout, type RandomizePreset } from '../utils/randomizer';
import type { AnalyzerConfig } from '../utils/storage';
import { EquipmentPickerModal, type PickerTarget } from '../components/EquipmentPickerModal';
import { ItemIcon } from '../components/ItemIcon';
import { LoadoutAnalyzerPanel } from '../components/LoadoutAnalyzerPanel';
import { StratagemArrows } from '../components/StratagemArrows';

interface BuilderViewProps {
  loadout: Loadout;
  onChange: (next: Loadout) => void;
  onNewBlank: () => void;
  lang: Lang;
  profile: WarbondProfile;
  savedCategory: ArmoryCategory | null;
  onSaveToArmory: (loadout: Loadout, targetCategory: ArmoryCategory, asNew?: boolean) => void;
  onAddToPoisonPack: (loadout: Loadout) => void;
  onToast: (msg: string) => void;
  analyzerConfig?: AnalyzerConfig;
  onChangeAnalyzerConfig?: (next: AnalyzerConfig) => void;
}

const FRONTS: FrontTag[] = ['any', 'terminids', 'automatons', 'illuminate'];
const ROLES: RoleTag[] = [
  'anti-tank',
  'crowd-clear',
  'demolition',
  'support',
  'stealth',
  'poison',
];

export function BuilderView({
  loadout,
  onChange,
  onNewBlank,
  lang,
  profile,
  savedCategory,
  onSaveToArmory,
  onAddToPoisonPack,
  onToast,
  analyzerConfig,
  onChangeAnalyzerConfig,
}: BuilderViewProps) {
  const t = UI_TEXT[lang];
  const [lockedSlots, setLockedSlots] = useState<Set<SlotKey>>(() => new Set());
  const [respectRules, setRespectRules] = useState(true);
  const [randomPreset, setRandomPreset] = useState<RandomizePreset>('tactical');
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [showImportBox, setShowImportBox] = useState(false);
  const [importText, setImportText] = useState('');
  const [inspectedSlot, setInspectedSlot] = useState<SlotKey | 'whole'>('whole');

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
    onChange({
      ...loadout,
      tags: exists ? loadout.tags.filter((r) => r !== role) : [...loadout.tags, role],
      updatedAt: Date.now(),
    });
  };

  const handleRandomize = () => {
    onChange(randomizeLoadout(loadout, lockedSlots, profile, respectRules, randomPreset, analyzerConfig));
  };

  const handleClear = () => {
    onChange({
      ...loadout,
      primaryId: lockedSlots.has('primary') ? loadout.primaryId : null,
      secondaryId: lockedSlots.has('secondary') ? loadout.secondaryId : null,
      throwableId: lockedSlots.has('throwable') ? loadout.throwableId : null,
      armorId: lockedSlots.has('armor') ? loadout.armorId : null,
      boosterId: lockedSlots.has('booster') ? loadout.boosterId : null,
      stratagemIds: loadout.stratagemIds.map((id, i) =>
        lockedSlots.has(`stratagem${i}` as SlotKey) ? id : null
      ),
      updatedAt: Date.now(),
    });
  };

  const handleCopyShareCode = async () => {
    const code = encodeLoadoutShareCode(loadout);
    await navigator.clipboard.writeText(code);
    onToast(t.common.copied);
  };

  const handleImportCode = () => {
    const res = decodeLoadoutShareCode(importText);
    if (!res.ok) {
      onToast(t.builder.invalidCode);
      return;
    }
    onChange(res.loadout);
    setImportText('');
    setShowImportBox(false);
    onToast(
      res.unknownCount > 0
        ? `(${res.unknownCount}) ${t.common.unknownItemsWarning}`
        : t.builder.loadedFromArmory
    );
  };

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
      localIcon: primary?.localIcon,
      remoteIcon: primary?.remoteIcon,
    },
    {
      slot: 'secondary',
      target: { type: 'secondary' },
      label: t.slots.secondary,
      name: secondary ? getItemName('weapons', secondary, lang) : t.common.none,
      localIcon: secondary?.localIcon,
      remoteIcon: secondary?.remoteIcon,
    },
    {
      slot: 'throwable',
      target: { type: 'throwable' },
      label: t.slots.throwable,
      name: throwable ? getItemName('weapons', throwable, lang) : t.common.none,
      localIcon: throwable?.localIcon,
      remoteIcon: throwable?.remoteIcon,
    },
    {
      slot: 'armor',
      target: { type: 'armor' },
      label: t.slots.armor,
      name: armor ? getItemName('armors', armor, lang) : t.common.none,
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
      localIcon: booster?.localIcon,
      remoteIcon: booster?.remoteIcon,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Metadata & Randomize Bar */}
      <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3">
          <input
            type="text"
            value={loadout.name}
            onChange={(e) => onChange({ ...loadout, name: e.target.value, updatedAt: Date.now() })}
            placeholder={t.builder.namePlaceholder}
            className="flex-1 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] focus:border-[#FFE800] outline-none text-sm font-medium text-white"
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded border border-[#2A3442] bg-[#0B0E11] p-0.5">
              {(
                [
                  { id: 'tactical', icon: '🎯', label: t.builder.presetTactical, tip: t.builder.presetTacticalTip },
                  { id: 'classic', icon: '🎲', label: t.builder.presetClassic, tip: t.builder.presetClassicTip },
                  { id: 'poison', icon: '☣️', label: t.builder.presetPoison, tip: t.builder.presetPoisonTip },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  title={p.tip}
                  onClick={() => setRandomPreset(p.id)}
                  className={`px-2.5 py-1.5 rounded text-xs font-medium cursor-pointer transition-colors ${
                    randomPreset === p.id
                      ? p.id === 'poison'
                        ? 'bg-[#FF5533] text-white font-semibold'
                        : 'bg-[#FFE800]/20 text-[#FFE800] font-semibold'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  {p.icon} {p.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleRandomize}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-[#FFE800] hover:bg-[#ffd500] text-[#0B0E11] font-semibold text-sm cursor-pointer"
            >
              <Dices className="w-4 h-4" />
              {t.builder.randomize}
            </button>
            <label
              title={t.builder.respectRulesTip}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-gray-300 cursor-pointer select-none"
            >
              <input
                type="checkbox"
                checked={respectRules}
                onChange={(e) => setRespectRules(e.target.checked)}
                className="accent-[#FFE800]"
              />
              {t.builder.respectRules}
            </label>
            <button
              type="button"
              onClick={handleClear}
              className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-red-400 text-xs text-gray-300 hover:text-red-300 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.common.clear}
            </button>
            <button
              type="button"
              onClick={onNewBlank}
              className="inline-flex items-center gap-1 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#38BDF8] text-xs text-gray-300 hover:text-[#38BDF8] cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              {t.builder.newBlank}
            </button>
          </div>
        </div>

        <input
          type="text"
          value={loadout.note || ''}
          onChange={(e) => onChange({ ...loadout, note: e.target.value, updatedAt: Date.now() })}
          placeholder={t.builder.notePlaceholder}
          className="w-full px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] focus:border-[#FFE800] outline-none text-xs text-gray-200"
        />

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs text-gray-400 mr-1">{t.common.front}:</span>
          {FRONTS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => onChange({ ...loadout, front: f, updatedAt: Date.now() })}
              className={`px-2.5 py-1 rounded text-xs cursor-pointer border ${
                loadout.front === f
                  ? 'bg-[#FFE800]/15 border-[#FFE800] text-[#FFE800]'
                  : 'bg-[#0B0E11] border-[#2A3442] text-gray-400 hover:text-gray-200'
              }`}
            >
              {t.fronts[f]}
            </button>
          ))}

          <span className="text-xs text-gray-400 ml-2 mr-1">{t.common.roles}:</span>
          {ROLES.map((r) => {
            const active = loadout.tags.includes(r);
            return (
              <button
                key={r}
                type="button"
                onClick={() => toggleRole(r)}
                className={`px-2 py-1 rounded text-xs cursor-pointer border ${
                  active
                    ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                    : 'bg-[#0B0E11] border-[#2A3442] text-gray-400 hover:text-gray-200'
                }`}
              >
                {t.roles[r]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Equipment Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {gearCards.map((g) => {
          const locked = lockedSlots.has(g.slot);
          return (
            <div
              key={g.slot}
              className="relative rounded-lg border border-[#2A3442] bg-[#13181F] hover:border-[#FFE800]/70 transition-colors p-3 flex flex-col items-center text-center"
            >
              <button
                type="button"
                onClick={() => toggleLock(g.slot)}
                title={locked ? t.builder.unlockSlot : t.builder.lockSlot}
                className={`absolute top-2 right-2 p-1 rounded cursor-pointer ${
                  locked ? 'text-[#FFE800] bg-[#FFE800]/15' : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setPickerTarget(g.target)}
                className="w-full flex flex-col items-center gap-2 pt-1 cursor-pointer"
              >
                <span className="text-[11px] uppercase tracking-wider text-gray-400">
                  {g.label}
                </span>
                <ItemIcon
                  localIcon={g.localIcon}
                  remoteIcon={g.remoteIcon}
                  alt={g.name}
                  className="w-24 h-16"
                />
                <div className="text-sm font-medium text-white line-clamp-1">{g.name}</div>
                {g.sub && (
                  <div
                    title={g.subTitle}
                    className="inline-flex items-center justify-center gap-1 text-[11px] text-[#FFE800] max-w-full"
                  >
                    {g.subIcon && (
                      <ItemIcon
                        localIcon={g.subIcon}
                        remoteIcon={g.subRemoteIcon}
                        alt={g.sub}
                        className="w-4 h-4 shrink-0"
                      />
                    )}
                    <span className="truncate">{g.sub}</span>
                  </div>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Stratagems Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {loadout.stratagemIds.map((id, idx) => {
          const st = id ? stratagemById.get(id) : undefined;
          const slot = `stratagem${idx}` as SlotKey;
          const locked = lockedSlots.has(slot);
          const accent =
            st?.permitType === 'offensive'
              ? 'border-l-[#E84A3C]'
              : st?.permitType === 'defensive'
                ? 'border-l-[#3FB950]'
                : st
                  ? 'border-l-[#38BDF8]'
                  : 'border-l-[#2A3442]';

          return (
            <div
              key={slot}
              className={`relative rounded-lg border border-[#2A3442] border-l-4 ${accent} bg-[#13181F] hover:border-[#FFE800]/70 transition-colors p-3`}
            >
              <button
                type="button"
                onClick={() => toggleLock(slot)}
                title={locked ? t.builder.unlockSlot : t.builder.lockSlot}
                className={`absolute top-2 right-2 p-1 rounded cursor-pointer ${
                  locked ? 'text-[#FFE800] bg-[#FFE800]/15' : 'text-gray-500 hover:text-gray-300'
                }`}
              >
                {locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={() => setPickerTarget({ type: 'stratagem', slotIndex: idx })}
                className="w-full flex items-center gap-3 text-left cursor-pointer pr-6"
              >
                <ItemIcon
                  localIcon={st?.localIcon}
                  remoteIcon={st?.remoteIcon}
                  alt={st ? getItemName('stratagems', st, lang) : t.common.none}
                  className="w-14 h-14 shrink-0"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-[11px] font-mono-tech text-gray-400">
                    {t.slots.stratagem} #{idx + 1}
                  </div>
                  <div className="text-sm font-medium text-white truncate">
                    {st ? getItemName('stratagems', st, lang) : t.common.none}
                  </div>
                  {st?.code && <StratagemArrows code={st.code} size={13} />}
                </div>
              </button>
            </div>
          );
        })}
      </div>

      {/* Analyzer & Action Bar */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
        <div className="lg:col-span-2">
          <LoadoutAnalyzerPanel
            loadout={loadout}
            lang={lang}
            config={analyzerConfig}
            onChangeConfig={onChangeAnalyzerConfig}
            inspectedSlot={inspectedSlot}
            onChangeInspectedSlot={setInspectedSlot}
            onSelectFront={(f) => onChange({ ...loadout, front: f, updatedAt: Date.now() })}
          />
        </div>

        <div className="rounded-lg border border-[#2A3442] bg-[#13181F] p-4 space-y-2.5">
          {savedCategory === 'personal' ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onSaveToArmory(loadout, 'personal', false)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#FFE800] hover:bg-[#ffd500] text-[#0B0E11] font-semibold text-sm cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {t.builder.updatePersonal}
              </button>
              <button
                type="button"
                onClick={() => onSaveToArmory(loadout, 'blindbox', true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded bg-[#0B0E11] border border-[#FF5533]/60 hover:border-[#FF5533] text-amber-200 text-xs font-medium cursor-pointer"
              >
                <Skull className="w-3.5 h-3.5 text-[#FF5533]" />
                {t.builder.saveAsBlindbox}
              </button>
            </div>
          ) : savedCategory === 'blindbox' ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => onSaveToArmory(loadout, 'blindbox', false)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#FFE800] hover:bg-[#ffd500] text-[#0B0E11] font-semibold text-sm cursor-pointer"
              >
                <Skull className="w-4 h-4" />
                {t.builder.updateBlindbox}
              </button>
              <button
                type="button"
                onClick={() => onSaveToArmory(loadout, 'personal', true)}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-[#FFE800] text-gray-200 text-xs font-medium cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5 text-[#FFE800]" />
                {t.builder.saveAsPersonal}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onSaveToArmory(loadout, 'personal', false)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#FFE800] hover:bg-[#ffd500] text-[#0B0E11] font-semibold text-xs cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                {t.builder.saveToPersonal}
              </button>
              <button
                type="button"
                onClick={() => onSaveToArmory(loadout, 'blindbox', false)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded bg-[#1B222C] hover:bg-[#232c38] border border-[#FF5533]/70 text-[#FFE800] font-semibold text-xs cursor-pointer"
              >
                <Skull className="w-3.5 h-3.5 text-[#FF5533]" />
                {t.builder.saveToBlindbox}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onAddToPoisonPack(loadout)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-[#FF5533]/20 hover:bg-[#FF5533]/30 border border-[#FF5533] text-[#FFE800] font-semibold text-sm cursor-pointer"
          >
            <Skull className="w-4 h-4" />
            {t.builder.addToPoisonPack}
          </button>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={() => exportLoadoutCardPng(loadout, lang)}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-gray-400 text-xs text-gray-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              {t.builder.exportPng}
            </button>
            <button
              type="button"
              onClick={handleCopyShareCode}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-gray-400 text-xs text-gray-200 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {t.builder.copyShareCode}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowImportBox((v) => !v)}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] hover:border-gray-400 text-xs text-gray-300 cursor-pointer"
          >
            <Import className="w-3.5 h-3.5" />
            {t.builder.importShareCode}
          </button>

          {showImportBox && (
            <div className="space-y-2 pt-1">
              <input
                type="text"
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={t.builder.importPrompt}
                className="w-full px-2.5 py-1.5 rounded bg-[#0B0E11] border border-[#2A3442] text-xs text-white"
              />
              <button
                type="button"
                onClick={handleImportCode}
                className="w-full py-1.5 rounded bg-[#38BDF8] text-[#0B0E11] font-semibold text-xs cursor-pointer"
              >
                {t.common.confirm}
              </button>
            </div>
          )}
        </div>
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
            if (pickerTarget.type === 'primary') onChange({ ...loadout, primaryId: id, updatedAt: Date.now() });
            else if (pickerTarget.type === 'secondary') onChange({ ...loadout, secondaryId: id, updatedAt: Date.now() });
            else if (pickerTarget.type === 'throwable') onChange({ ...loadout, throwableId: id, updatedAt: Date.now() });
            else if (pickerTarget.type === 'armor') onChange({ ...loadout, armorId: id, updatedAt: Date.now() });
            else if (pickerTarget.type === 'booster') onChange({ ...loadout, boosterId: id, updatedAt: Date.now() });
            else if (pickerTarget.type === 'stratagem') {
              const next = [...loadout.stratagemIds];
              next[pickerTarget.slotIndex] = id;
              onChange({ ...loadout, stratagemIds: next, updatedAt: Date.now() });
            }
          }}
          onClose={() => setPickerTarget(null)}
        />
      )}
    </div>
  );
}
