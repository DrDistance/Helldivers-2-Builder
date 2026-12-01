import { describe, expect, it } from 'vitest';
import { createBlindBoxPresets } from '../../data/starterPresets';
import { createAllUnlockedProfile } from '../storage';
import {
  decodeLoadoutShareCode,
  decodePoisonPack,
  encodeLoadoutShareCode,
  encodePoisonPack,
  extractPoisonCodes,
} from '../codec';
import type { Loadout, WarbondProfile } from '../../types/loadout';

const sampleLoadout: Loadout = {
  id: 'ld-test-1',
  name: '民主盲盒 · 爆裂艺术',
  note: '祝你好运，兄弟！',
  front: 'terminids',
  tags: ['anti-tank', 'poison'],
  primaryId: 'r-36-eruptor',
  secondaryId: 'gp-20-ultimatum',
  throwableId: 'g-123-thermite',
  armorId: 'b-01-tactical',
  stratagemIds: [
    'eagle-500kg-bomb',
    'orbital-380mm-he-barrage',
    'gr-8-recoilless-rifle',
    'b-100-portable-hellbomb',
  ],
  boosterId: 'firebomb-hellpods',
  createdAt: 1000,
  updatedAt: 1000,
};

describe('codec', () => {
  it('round-trips compact share code HD2L2', () => {
    const code = encodeLoadoutShareCode(sampleLoadout);
    expect(code.startsWith('HD2L2:')).toBe(true);
    expect(code.length).toBeLessThan(120);
    const res = decodeLoadoutShareCode(code);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.loadout.name).toBe(sampleLoadout.name);
      expect(res.loadout.note).toBe(sampleLoadout.note);
      expect(res.loadout.primaryId).toBe('r-36-eruptor');
      expect(res.loadout.stratagemIds).toEqual(sampleLoadout.stratagemIds);
    }

    const withMeta: Loadout = {
      ...sampleLoadout,
      subfaction: 'spore_burst',
      modifiers: ['dragonroach', 'hive_world'],
    };
    const metaCode = encodeLoadoutShareCode(withMeta);
    const metaRes = decodeLoadoutShareCode(metaCode);
    expect(metaRes.ok).toBe(true);
    if (metaRes.ok) {
      expect(metaRes.loadout.subfaction).toBe('spore_burst');
      expect(metaRes.loadout.modifiers).toEqual(['dragonroach', 'hive_world']);
    }
  });

  it('encrypts HD2P2 poison pack opaquely with random salt and round-trips Unicode & Warbond modes', () => {
    const allUnlocked = createAllUnlockedProfile();
    const fewOwned: WarbondProfile = {
      ownedWarbondIds: ['helldivers-mobilize', 'democratic-detonation'],
      includeSuperStore: false,
      includeSpecial: true,
    };
    const fewMissing: WarbondProfile = {
      ownedWarbondIds: allUnlocked.ownedWarbondIds.slice(0, -2),
      includeSuperStore: true,
      includeSpecial: false,
    };

    const code1 = encodePoisonPack('张三', [sampleLoadout], fewOwned);
    const code2 = encodePoisonPack('张三', [sampleLoadout], fewOwned);

    expect(code1.startsWith('HD2P2:')).toBe(true);
    expect(code1).not.toBe(code2);
    expect(code1).not.toContain('eruptor');
    expect(code1).not.toContain('张三');
    expect(code1).not.toContain('民主盲盒');

    for (const profile of [undefined, allUnlocked, fewOwned, fewMissing]) {
      const code = encodePoisonPack('张三', [sampleLoadout], profile);
      const decoded = decodePoisonPack(code);
      expect(decoded.ok).toBe(true);
      if (decoded.ok) {
        expect(decoded.pack.author).toBe('张三');
        expect(decoded.pack.loadouts[0].name).toBe('民主盲盒 · 爆裂艺术');
        expect(decoded.pack.loadouts[0].note).toBe('祝你好运，兄弟！');
        expect(decoded.pack.loadouts[0].primaryId).toBe('r-36-eruptor');
        expect(decoded.pack.warbondProfile).toEqual(profile);
      }
    }
  });

  it('keeps 3 full Chinese blind-box loadouts + all 26 warbonds under 500 chars', () => {
    const presets = createBlindBoxPresets();
    const code = encodePoisonPack('张三', presets, createAllUnlockedProfile());
    expect(code.length).toBeLessThan(500);
    const decoded = decodePoisonPack(code);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.pack.loadouts).toHaveLength(3);
      expect(decoded.pack.loadouts[0].name).toBe(presets[0].name);
    }
  });

  it('extracts multiple poison codes from messy chat logs', () => {
    const c1 = encodePoisonPack('A', [sampleLoadout]);
    const c2 = encodePoisonPack('B', [sampleLoadout]);
    const chat = `张三: 来了\n☣️ [超级地球加密毒包 | A | 1套]\n${c1}\n李四:\n${c2}\n`;
    const extracted = extractPoisonCodes(chat);
    expect(extracted).toEqual([c1, c2]);
  });

  it('rejects corrupted checksums', () => {
    const code = encodePoisonPack('A', [sampleLoadout]);
    const corrupted = code.slice(0, -1) + (code.endsWith('a') ? 'b' : 'a');
    expect(decodePoisonPack(corrupted).ok).toBe(false);
  });
});
