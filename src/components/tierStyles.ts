import type { LoadoutTier } from '../utils/analyzer';

export const TIER_BADGE_STYLES: Record<LoadoutTier, string> = {
  shen: 'border-hd-yellow bg-hd-yellow/15 text-hd-yellow shadow-[0_0_14px_rgba(255,232,0,0.25)]',
  hang: 'border-hd-green bg-hd-green/15 text-hd-green',
  zhong: 'border-hd-blue bg-hd-blue/15 text-hd-blue',
  yong: 'border-slate-400 bg-slate-400/15 text-slate-300',
  lao: 'border-hd-danger bg-hd-danger/15 text-hd-danger',
  luan: 'border-hd-orange bg-hd-orange/20 text-amber-300 hazard-stripes',
};
