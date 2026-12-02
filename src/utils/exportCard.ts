import {
  armorById,
  boosterById,
  getIconUrl,
  getItemName,
  passiveById,
  stratagemById,
  weaponById,
} from '../data/catalog';
import { UI_TEXT, type Lang } from '../i18n/ui';
import type { Loadout } from '../types/loadout';
import { getModifierMeta, getSubfactionMeta, normalizeModifiers, normalizeSubfaction } from './subfactions';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export async function exportLoadoutCardPng(
  loadout: Loadout,
  lang: Lang,
  extra?: { author?: string; isBoomerang?: boolean }
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const t = UI_TEXT[lang];

  // Background
  ctx.fillStyle = '#0B0E11';
  ctx.fillRect(0, 0, 1200, 680);

  // Subtle grid
  ctx.strokeStyle = 'rgba(255,255,255,0.03)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1200; x += 30) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 680);
    ctx.stroke();
  }
  for (let y = 0; y < 680; y += 30) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1200, y);
    ctx.stroke();
  }

  // Outer tactical border
  ctx.strokeStyle = extra?.isBoomerang ? '#FF5533' : '#FFE800';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 20, 20, 1160, 640, 12);
  ctx.stroke();

  // Header bar
  ctx.fillStyle = '#13181F';
  drawRoundedRect(ctx, 24, 24, 1152, 96, 8);
  ctx.fill();

  ctx.fillStyle = '#FFE800';
  ctx.font = 'bold 34px "Chakra Petch", "Noto Sans SC", sans-serif';
  ctx.fillText(loadout.name || t.common.unnamed, 48, 76);

  ctx.fillStyle = '#9CA3AF';
  ctx.font = '18px "JetBrains Mono", "Noto Sans SC", monospace';
  const frontLabel = t.fronts[loadout.front];
  const sf = normalizeSubfaction(loadout.front, loadout.subfaction);
  const sfMeta = sf !== 'standard' ? getSubfactionMeta(sf) : undefined;
  const modLabels = normalizeModifiers(loadout.front, loadout.modifiers)
    .map((m) => {
      const meta = getModifierMeta(m);
      return meta ? (lang === 'zh' ? meta.labelZh : meta.labelEn) : '';
    })
    .filter(Boolean);
  const contextParts = [
    frontLabel,
    sfMeta ? (lang === 'zh' ? sfMeta.labelZh : sfMeta.labelEn) : '',
    modLabels.length > 0 ? modLabels.join(' / ') : '',
  ].filter(Boolean);
  const contextLabel = contextParts.join(' · ');
  const metaLine = extra?.author
    ? `${contextLabel}  •  ${t.poison.authorLabelReveal}: ${extra.author}`
    : `${contextLabel}  •  HELLDIVERS 2`;
  ctx.fillText(metaLine, 48, 106);

  if (extra?.isBoomerang) {
    ctx.fillStyle = '#FF5533';
    drawRoundedRect(ctx, 880, 44, 270, 44, 6);
    ctx.fill();
    ctx.fillStyle = '#0B0E11';
    ctx.font = 'bold 20px "Chakra Petch", "Noto Sans SC", sans-serif';
    ctx.fillText(t.poison.boomerangBadge, 900, 73);
  }

  // Equipment Row
  const slots: Array<{
    label: string;
    name: string;
    icon?: string;
    wide?: boolean;
  }> = [];

  const p = loadout.primaryId ? weaponById.get(loadout.primaryId) : undefined;
  const s = loadout.secondaryId ? weaponById.get(loadout.secondaryId) : undefined;
  const g = loadout.throwableId ? weaponById.get(loadout.throwableId) : undefined;
  const a = loadout.armorId ? armorById.get(loadout.armorId) : undefined;
  const b = loadout.boosterId ? boosterById.get(loadout.boosterId) : undefined;
  const passive = a?.passiveId ? passiveById.get(a.passiveId) : undefined;

  slots.push({
    label: t.slots.primary,
    name: p ? getItemName('weapons', p, lang) : t.common.none,
    icon: p ? getIconUrl(p.localIcon) : undefined,
    wide: true,
  });
  slots.push({
    label: t.slots.secondary,
    name: s ? getItemName('weapons', s, lang) : t.common.none,
    icon: s ? getIconUrl(s.localIcon) : undefined,
    wide: true,
  });
  slots.push({
    label: t.slots.throwable,
    name: g ? getItemName('weapons', g, lang) : t.common.none,
    icon: g ? getIconUrl(g.localIcon) : undefined,
  });
  slots.push({
    label: `${t.slots.armor}${passive ? ` · ${getItemName('passives', passive, lang)}` : ''}`,
    name: a ? getItemName('armors', a, lang) : t.common.none,
    icon: a ? getIconUrl(a.localIcon) : undefined,
  });
  slots.push({
    label: t.slots.booster,
    name: b ? getItemName('boosters', b, lang) : t.common.none,
    icon: b ? getIconUrl(b.localIcon) : undefined,
  });

  const eqImgs = await Promise.all(slots.map((sl) => (sl.icon ? loadImage(sl.icon) : Promise.resolve(null))));
  const passiveImg = passive ? await loadImage(getIconUrl(passive.localIcon)) : null;

  slots.forEach((sl, idx) => {
    const x = 44 + idx * 224;
    const y = 144;
    const w = 212;
    const h = 210;

    ctx.fillStyle = '#13181F';
    drawRoundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = '#2A3442';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#9CA3AF';
    ctx.font = '13px "Noto Sans SC", sans-serif';
    ctx.fillText(sl.label.slice(0, 22), x + 12, y + 24);

    if (idx === 3 && passiveImg) {
      ctx.drawImage(passiveImg, x + w - 38, y + 10, 28, 28);
    }

    const img = eqImgs[idx];
    if (img) {
      const maxW = sl.wide ? 176 : 112;
      const maxH = 104;
      const ratio = Math.min(maxW / img.width, maxH / img.height);
      const dw = img.width * ratio;
      const dh = img.height * ratio;
      ctx.drawImage(img, x + (w - dw) / 2, y + 40 + (maxH - dh) / 2, dw, dh);
    }

    ctx.fillStyle = '#E6EDF3';
    ctx.font = 'bold 16px "Noto Sans SC", sans-serif';
    ctx.fillText(sl.name.slice(0, 16), x + 12, y + 184);
  });

  // Stratagems Row
  const stratItems = loadout.stratagemIds.map((id) => (id ? stratagemById.get(id) : undefined));
  const stratImgs = await Promise.all(
    stratItems.map((st) => (st ? loadImage(getIconUrl(st.localIcon)) : Promise.resolve(null)))
  );

  stratItems.forEach((st, idx) => {
    const x = 44 + idx * 282;
    const y = 378;
    const w = 268;
    const h = 240;

    const accent =
      st?.permitType === 'offensive'
        ? '#E84A3C'
        : st?.permitType === 'defensive'
          ? '#3FB950'
          : '#38BDF8';

    ctx.fillStyle = '#13181F';
    drawRoundedRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = st ? accent : '#2A3442';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.font = '13px "JetBrains Mono", "Noto Sans SC", monospace';
    ctx.fillText(`${t.slots.stratagem} #${idx + 1}`, x + 14, y + 26);

    const img = stratImgs[idx];
    if (img) {
      ctx.drawImage(img, x + (w - 116) / 2, y + 44, 116, 116);
    }

    ctx.fillStyle = '#E6EDF3';
    ctx.font = 'bold 17px "Noto Sans SC", sans-serif';
    const name = st ? getItemName('stratagems', st, lang) : t.common.none;
    ctx.fillText(name.slice(0, 18), x + 14, y + 194);

    if (st?.code?.length) {
      const arrows = st.code
        .map((d) => (d === 'up' ? '▲' : d === 'down' ? '▼' : d === 'left' ? '◀' : '▶'))
        .join(' ');
      ctx.fillStyle = '#FFE800';
      ctx.font = '15px "JetBrains Mono", monospace';
      ctx.fillText(arrows, x + 14, y + 222);
    }
  });

  // Footer
  ctx.fillStyle = '#6B7280';
  ctx.font = '14px "JetBrains Mono", sans-serif';
  ctx.fillText('SUPER EARTH TACTICAL TERMINAL // helldivers.wiki.gg', 44, 646);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const aEl = document.createElement('a');
  aEl.href = url;
  aEl.download = `${(loadout.name || 'hd2-loadout').replace(/[\\/:*?"<>|]/g, '_')}.png`;
  aEl.click();
  URL.revokeObjectURL(url);
}
