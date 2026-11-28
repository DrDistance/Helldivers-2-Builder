import LZString from 'lz-string';
import {
  armorById,
  boosterById,
  stratagemById,
  weaponById,
} from '../data/catalog';
import type { Lang } from '../i18n/ui';
import type {
  FrontTag,
  Loadout,
  PoisonPack,
  RoleTag,
  WarbondProfile,
} from '../types/loadout';

const PLAIN_PREFIX = 'HD2L1:';
const POISON_PREFIX = 'HD2POISON1:';
const APP_CIPHER_KEY = 'SUPER_EARTH_MANAGED_DEMOCRACY_2026_HD2';

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 4);
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function createKeystream(salt: Uint8Array, length: number): Uint8Array {
  const keyBytes = new TextEncoder().encode(APP_CIPHER_KEY);
  let state =
    ((salt[0] << 24) | (salt[1] << 16) | (salt[2] << 8) | salt[3]) ^ 0x9e3779b9;
  for (let i = 0; i < keyBytes.length; i++) {
    state = Math.imul(state ^ keyBytes[i], 0x85ebca6b);
    state ^= state >>> 13;
  }
  const stream = new Uint8Array(length);
  for (let i = 0; i < length; i++) {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    stream[i] = ((t ^ (t >>> 14)) >>> 0) & 0xff;
  }
  return stream;
}

function sanitizeLoadout(raw: Partial<Loadout>): { loadout: Loadout; unknownCount: number } {
  let unknownCount = 0;
  const checkWeapon = (id: string | null | undefined): string | null => {
    if (!id) return null;
    if (weaponById.has(id)) return id;
    unknownCount++;
    return null;
  };
  const checkArmor = (id: string | null | undefined): string | null => {
    if (!id) return null;
    if (armorById.has(id)) return id;
    unknownCount++;
    return null;
  };
  const checkStrat = (id: string | null | undefined): string | null => {
    if (!id) return null;
    if (stratagemById.has(id)) return id;
    unknownCount++;
    return null;
  };
  const checkBooster = (id: string | null | undefined): string | null => {
    if (!id) return null;
    if (boosterById.has(id)) return id;
    unknownCount++;
    return null;
  };

  const now = Date.now();
  const strats = Array.isArray(raw.stratagemIds) ? raw.stratagemIds.slice(0, 4) : [];
  while (strats.length < 4) strats.push(null);

  return {
    loadout: {
      id: raw.id || `ld-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Unnamed Loadout',
      note: typeof raw.note === 'string' ? raw.note : undefined,
      front: (['any', 'terminids', 'automatons', 'illuminate'].includes(raw.front as string)
        ? raw.front
        : 'any') as FrontTag,
      tags: Array.isArray(raw.tags) ? (raw.tags as RoleTag[]) : [],
      primaryId: checkWeapon(raw.primaryId),
      secondaryId: checkWeapon(raw.secondaryId),
      throwableId: checkWeapon(raw.throwableId),
      armorId: checkArmor(raw.armorId),
      stratagemIds: strats.map(checkStrat),
      boosterId: checkBooster(raw.boosterId),
      favorite: Boolean(raw.favorite),
      createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : now,
      updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : now,
    },
    unknownCount,
  };
}

type CompactLoadoutTuple = [
  string, // name
  string, // note
  FrontTag,
  RoleTag[],
  string | null, // primary
  string | null, // secondary
  string | null, // throwable
  string | null, // armor
  (string | null)[], // stratagems[4]
  string | null, // booster
];

function toCompactTuple(l: Loadout): CompactLoadoutTuple {
  return [
    l.name,
    l.note || '',
    l.front,
    l.tags,
    l.primaryId,
    l.secondaryId,
    l.throwableId,
    l.armorId,
    l.stratagemIds.slice(0, 4),
    l.boosterId,
  ];
}

function fromCompactTuple(t: CompactLoadoutTuple): { loadout: Loadout; unknownCount: number } {
  return sanitizeLoadout({
    name: t[0],
    note: t[1] || undefined,
    front: t[2],
    tags: t[3],
    primaryId: t[4],
    secondaryId: t[5],
    throwableId: t[6],
    armorId: t[7],
    stratagemIds: t[8],
    boosterId: t[9],
  });
}

export function encodeLoadoutShareCode(loadout: Loadout): string {
  const json = JSON.stringify(toCompactTuple(loadout));
  const compressed = LZString.compressToEncodedURIComponent(json);
  const chk = fnv1aHex(compressed);
  return `${PLAIN_PREFIX}${compressed}.${chk}`;
}

export function decodeLoadoutShareCode(
  code: string
): { ok: true; loadout: Loadout; unknownCount: number } | { ok: false; error: string } {
  const trimmed = code.trim();
  if (!trimmed.startsWith(PLAIN_PREFIX)) {
    return { ok: false, error: 'Missing HD2L1 prefix' };
  }
  const body = trimmed.slice(PLAIN_PREFIX.length);
  const dotIdx = body.lastIndexOf('.');
  if (dotIdx <= 0) return { ok: false, error: 'Missing checksum' };
  const compressed = body.slice(0, dotIdx);
  const chk = body.slice(dotIdx + 1);
  if (fnv1aHex(compressed) !== chk) {
    return { ok: false, error: 'Checksum mismatch' };
  }
  const json = LZString.decompressFromEncodedURIComponent(compressed);
  if (!json) return { ok: false, error: 'Decompression failed' };
  try {
    const tuple = JSON.parse(json) as CompactLoadoutTuple;
    if (!Array.isArray(tuple) || tuple.length < 10) {
      return { ok: false, error: 'Malformed payload' };
    }
    const { loadout, unknownCount } = fromCompactTuple(tuple);
    return { ok: true, loadout, unknownCount };
  } catch {
    return { ok: false, error: 'JSON parse failed' };
  }
}

interface SealedPayload {
  v: 1;
  a: string;
  w?: { o: string[]; s: number; e: number };
  l: CompactLoadoutTuple[];
}

export function encodePoisonPack(
  author: string,
  loadouts: Loadout[],
  warbondProfile?: WarbondProfile
): string {
  const payload: SealedPayload = {
    v: 1,
    a: author.trim() || 'Helldiver',
    ...(warbondProfile
      ? {
          w: {
            o: warbondProfile.ownedWarbondIds,
            s: warbondProfile.includeSuperStore ? 1 : 0,
            e: warbondProfile.includeSpecial ? 1 : 0,
          },
        }
      : {}),
    l: loadouts.map(toCompactTuple),
  };

  const plainBytes = new TextEncoder().encode(JSON.stringify(payload));
  const salt = new Uint8Array(4);
  crypto.getRandomValues(salt);
  const stream = createKeystream(salt, plainBytes.length);
  const cipher = new Uint8Array(4 + plainBytes.length);
  cipher.set(salt, 0);
  for (let i = 0; i < plainBytes.length; i++) {
    cipher[4 + i] = plainBytes[i] ^ stream[i];
  }

  const b64 = bytesToBase64Url(cipher);
  const compressed = LZString.compressToEncodedURIComponent(b64);
  const chk = fnv1aHex(compressed);
  return `${POISON_PREFIX}${compressed}.${chk}`;
}

export function decodePoisonPack(
  rawCode: string
): { ok: true; pack: PoisonPack; unknownCount: number } | { ok: false; error: string } {
  const trimmed = rawCode.trim();
  if (!trimmed.startsWith(POISON_PREFIX)) {
    return { ok: false, error: 'Missing HD2POISON1 prefix' };
  }
  const body = trimmed.slice(POISON_PREFIX.length);
  const dotIdx = body.lastIndexOf('.');
  if (dotIdx <= 0) return { ok: false, error: 'Missing checksum' };
  const compressed = body.slice(0, dotIdx);
  const chk = body.slice(dotIdx + 1);
  if (fnv1aHex(compressed) !== chk) {
    return { ok: false, error: 'Checksum mismatch' };
  }

  const b64 = LZString.decompressFromEncodedURIComponent(compressed);
  if (!b64) return { ok: false, error: 'Decompression failed' };

  try {
    const cipher = base64UrlToBytes(b64);
    if (cipher.length < 5) return { ok: false, error: 'Cipher too short' };
    const salt = cipher.slice(0, 4);
    const enc = cipher.slice(4);
    const stream = createKeystream(salt, enc.length);
    const plain = new Uint8Array(enc.length);
    for (let i = 0; i < enc.length; i++) {
      plain[i] = enc[i] ^ stream[i];
    }
    const json = new TextDecoder().decode(plain);
    const parsed = JSON.parse(json) as SealedPayload;
    if (parsed.v !== 1 || !Array.isArray(parsed.l)) {
      return { ok: false, error: 'Unsupported version' };
    }

    let unknownCount = 0;
    const loadouts = parsed.l.map((tuple) => {
      const res = fromCompactTuple(tuple);
      unknownCount += res.unknownCount;
      return res.loadout;
    });

    const warbondProfile: WarbondProfile | undefined = parsed.w
      ? {
          ownedWarbondIds: Array.isArray(parsed.w.o) ? parsed.w.o : [],
          includeSuperStore: Boolean(parsed.w.s),
          includeSpecial: Boolean(parsed.w.e),
        }
      : undefined;

    return {
      ok: true,
      unknownCount,
      pack: {
        id: `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        author: parsed.a || 'Helldiver',
        createdAt: Date.now(),
        loadouts,
        warbondProfile,
        rawCode: trimmed,
      },
    };
  } catch {
    return { ok: false, error: 'Decryption failed' };
  }
}

export function extractPoisonCodes(rawText: string): string[] {
  const matches = rawText.match(/HD2POISON1:[A-Za-z0-9+\-_.$=]+/g) || [];
  return Array.from(new Set(matches));
}

export function formatChatFriendlyCode(
  author: string,
  count: number,
  code: string,
  lang: Lang
): string {
  const header =
    lang === 'zh'
      ? `☣️ [超级地球加密毒包 | ${author} | ${count}套配装]`
      : `☣️ [Super Earth Sealed Poison Pack | ${author} | ${count} loadouts]`;
  return `${header}\n${code}`;
}
