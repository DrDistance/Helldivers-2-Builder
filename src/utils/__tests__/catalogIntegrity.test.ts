import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import catalog from '../../data/catalog.json';
import ratingsOverride from '../../data/ratings-override.json';
import zhCn from '../../data/zh-CN.json';
import { stratagemById, weaponById } from '../../data/catalog';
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

  it('has valid 0-10 baseRadarByFront and chaos on all weapons/stratagems and accurate demolition metrics', () => {
    const fronts = ['terminids', 'automatons', 'illuminate'] as const;
    const axes = ['crowdClear', 'antiTank', 'demolition', 'control', 'sustain', 'selfDefense'] as const;
    for (const w of catalog.weapons) {
      expect(w.capabilities.baseChaos).toBeGreaterThanOrEqual(0);
      expect(w.capabilities.baseChaos).toBeLessThanOrEqual(10);
      for (const f of fronts) {
        for (const ax of axes) {
          expect(w.capabilities.baseRadarByFront[f][ax]).toBeGreaterThanOrEqual(0);
          expect(w.capabilities.baseRadarByFront[f][ax]).toBeLessThanOrEqual(10);
        }
      }
    }
    for (const s of catalog.stratagems) {
      expect(s.capabilities.baseChaos).toBeGreaterThanOrEqual(0);
      expect(s.capabilities.baseChaos).toBeLessThanOrEqual(10);
      for (const f of fronts) {
        for (const ax of axes) {
          expect(s.capabilities.baseRadarByFront[f][ax]).toBeGreaterThanOrEqual(0);
          expect(s.capabilities.baseRadarByFront[f][ax]).toBeLessThanOrEqual(10);
        }
      }
    }

    // Physics simulation sanity checks
    const lib = weaponById.get('ar-23-liberator')!;
    const pen = weaponById.get('ar-23p-liberator-penetrator')!;
    const conc = weaponById.get('ar-23c-liberator-concussive')!;
    expect(lib.capabilities.radarByFront.terminids.crowdClear).toBeGreaterThan(
      pen.capabilities.radarByFront.terminids.crowdClear
    );
    expect(pen.capabilities.radarByFront.terminids.crowdClear).toBeGreaterThan(
      conc.capabilities.radarByFront.terminids.crowdClear
    );
    expect(conc.capabilities.radarByFront.terminids.crowdClear).toBeLessThanOrEqual(3.0);
    expect(weaponById.get('p-35-re-educator')!.capabilities.radarByFront.terminids.crowdClear).toBeLessThanOrEqual(2.5);
    expect(stratagemById.get('flam-40-flamethrower')!.capabilities.radarByFront.terminids.crowdClear).toBeGreaterThan(
      stratagemById.get('flam-40-flamethrower')!.capabilities.radarByFront.automatons.crowdClear + 2.5
    );
    expect(stratagemById.get('las-99-quasar-cannon')!.capabilities.radarByFront.terminids.antiTank).toBeGreaterThanOrEqual(7.5);

    expect(weaponById.get('gp-20-ultimatum')?.capabilities.maxDemolition).toBe(40);
    expect(weaponById.get('gp-20-ultimatum')?.capabilities.ap5ExplosiveDamage).toBeGreaterThanOrEqual(1500);
    expect(stratagemById.get('b-100-portable-hellbomb')?.capabilities.maxDemolition).toBe(60);
    expect(stratagemById.get('b-100-portable-hellbomb')?.capabilities.bypassesJammer).toBe(true);
    expect(stratagemById.get('eagle-500kg-bomb')?.capabilities.maxDemolition).toBe(50);
    expect(stratagemById.get('eagle-500kg-bomb')?.capabilities.ap5ExplosiveDamage).toBeGreaterThanOrEqual(1000);
    expect(stratagemById.get('eagle-500kg-bomb')?.capabilities.bypassesJammer).toBe(false);
    expect(stratagemById.get('gr-8-recoilless-rifle')?.capabilities.ap5ExplosiveDamage).toBe(0);
    expect(stratagemById.get('gr-8-recoilless-rifle')?.capabilities.hasAp5Direct).toBe(true);
    expect(weaponById.get('g-23-stun')?.capabilities.elements).not.toContain('arc');
    expect(weaponById.get('cqc-19-stun-lance')?.capabilities.elements).not.toContain('arc');

    for (const wid of Object.keys(ratingsOverride.weapons)) {
      expect(weaponById.has(wid), `Unknown override weapon: ${wid}`).toBe(true);
    }
    for (const sid of Object.keys(ratingsOverride.stratagems)) {
      expect(stratagemById.has(sid), `Unknown override stratagem: ${sid}`).toBe(true);
    }
    const overrideWeapons = ratingsOverride.weapons as Record<string, unknown>;
    const overrideStrats = ratingsOverride.stratagems as Record<string, unknown>;
    for (const w of catalog.weapons) {
      expect(Boolean(overrideWeapons[w.id]), `Missing audited override for weapon: ${w.id}`).toBe(true);
    }
    for (const s of catalog.stratagems) {
      expect(Boolean(overrideStrats[s.id]), `Missing audited override for stratagem: ${s.id}`).toBe(true);
    }
  });
});
