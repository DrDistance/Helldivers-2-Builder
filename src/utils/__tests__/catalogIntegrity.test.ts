import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import catalog from '../../data/catalog.json';
import zhCn from '../../data/zh-CN.json';
import { createBlindBoxPresets, createStarterPresets } from '../../data/starterPresets';
import { hashId16 } from '../codec';
import { getArmoryCategory } from '../storage';

describe('catalog & localization integrity', () => {
  it('has expected non-empty collections without civilian/mission items', () => {
    expect(catalog.warbonds.length).toBeGreaterThanOrEqual(20);
    expect(catalog.weapons.length).toBeGreaterThanOrEqual(100);
    expect(catalog.stratagems.length).toBeGreaterThanOrEqual(90);
    expect(catalog.armors.length).toBeGreaterThanOrEqual(100);
    expect(catalog.passives.length).toBeGreaterThanOrEqual(30);
    expect(catalog.boosters.length).toBeGreaterThanOrEqual(15);

    const invalidWeapons = catalog.weapons.filter(
      (w) => !['primary', 'secondary', 'throwable'].includes(w.category)
    );
    expect(invalidWeapons).toHaveLength(0);
  });

  it('has 100% Chinese localization coverage for every catalog ID', () => {
    const zh = zhCn as Record<string, Record<string, unknown>>;
    for (const col of [
      'warbonds',
      'passives',
      'boosters',
      'armors',
      'weapons',
      'stratagems',
      'traits',
    ] as const) {
      const missing = catalog[col].filter((item) => !zh[col]?.[item.id]);
      expect(missing, `Missing zh-CN entries in ${col}`).toHaveLength(0);
    }
  });

  it('has every referenced localIcon file present in public/', () => {
    const publicDir = path.resolve(process.cwd(), 'public');
    for (const col of [
      'warbonds',
      'passives',
      'boosters',
      'armors',
      'weapons',
      'stratagems',
    ] as const) {
      for (const item of catalog[col]) {
        const iconPath = path.join(publicDir, item.localIcon);
        expect(fs.existsSync(iconPath), `Missing icon: ${item.localIcon}`).toBe(true);
      }
    }
  });

  it('has valid catalog IDs in starter & blind-box presets and defaults legacy armoryCategory', () => {
    const weaponIds = new Set(catalog.weapons.map((w) => w.id));
    const armorIds = new Set(catalog.armors.map((a) => a.id));
    const stratIds = new Set(catalog.stratagems.map((s) => s.id));
    const boosterIds = new Set(catalog.boosters.map((b) => b.id));

    const allPresets = [...createStarterPresets(), ...createBlindBoxPresets()];
    for (const p of allPresets) {
      if (p.primaryId) expect(weaponIds.has(p.primaryId)).toBe(true);
      if (p.secondaryId) expect(weaponIds.has(p.secondaryId)).toBe(true);
      if (p.throwableId) expect(weaponIds.has(p.throwableId)).toBe(true);
      if (p.armorId) expect(armorIds.has(p.armorId)).toBe(true);
      if (p.boosterId) expect(boosterIds.has(p.boosterId)).toBe(true);
      for (const sid of p.stratagemIds) {
        if (sid) expect(stratIds.has(sid)).toBe(true);
      }
    }

    const legacy = { ...allPresets[0], armoryCategory: undefined };
    expect(getArmoryCategory(legacy)).toBe('personal');
    expect(getArmoryCategory(createBlindBoxPresets()[0])).toBe('blindbox');
  });

  it('has zero hashId16 collisions within each catalog collection', () => {
    for (const col of ['weapons', 'stratagems', 'armors', 'boosters', 'warbonds'] as const) {
      const hashes = new Set(catalog[col].map((item) => hashId16(item.id)));
      expect(hashes.size, `hashId16 collision in ${col}`).toBe(catalog[col].length);
    }
  });
});
