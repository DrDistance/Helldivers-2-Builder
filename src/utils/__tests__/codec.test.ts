import { describe, expect, it } from 'vitest';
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
  it('round-trips plain share code HD2L1', () => {
    const code = encodeLoadoutShareCode(sampleLoadout);
    expect(code.startsWith('HD2L1:')).toBe(true);
    const res = decodeLoadoutShareCode(code);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.loadout.name).toBe(sampleLoadout.name);
      expect(res.loadout.note).toBe(sampleLoadout.note);
      expect(res.loadout.primaryId).toBe('r-36-eruptor');
      expect(res.loadout.stratagemIds).toEqual(sampleLoadout.stratagemIds);
    }
  });

  it('encrypts poison pack opaquely with random salt and round-trips Unicode', () => {
    const profile: WarbondProfile = {
      ownedWarbondIds: ['helldivers-mobilize', 'democratic-detonation'],
      includeSuperStore: false,
      includeSpecial: true,
    };
    const code1 = encodePoisonPack('张三', [sampleLoadout], profile);
    const code2 = encodePoisonPack('张三', [sampleLoadout], profile);

    expect(code1.startsWith('HD2POISON1:')).toBe(true);
    expect(code1).not.toBe(code2);
    expect(code1).not.toContain('eruptor');
    expect(code1).not.toContain('张三');
    expect(code1).not.toContain('民主盲盒');

    const decoded = decodePoisonPack(code1);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.pack.author).toBe('张三');
      expect(decoded.pack.loadouts[0].name).toBe('民主盲盒 · 爆裂艺术');
      expect(decoded.pack.warbondProfile?.ownedWarbondIds).toEqual([
        'helldivers-mobilize',
        'democratic-detonation',
      ]);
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
