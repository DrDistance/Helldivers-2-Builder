import LZString from 'lz-string';
import {
  armorById,
  boosterById,
  catalog,
  stratagemById,
  weaponById,
} from '../data/catalog';
import type { Lang } from '../i18n/ui';
import type {
  FrontTag,
  Loadout,
  MissionModifierId,
  PoisonPack,
  RoleTag,
  SubfactionId,
  WarbondProfile,
} from '../types/loadout';
import { normalizeModifiers, normalizeSubfaction } from './subfactions';

const PLAIN_V1_PREFIX = 'HD2L1:';
const PLAIN_V2_PREFIX = 'HD2L2:';
const POISON_V1_PREFIX = 'HD2POISON1:';
const POISON_V2_PREFIX = 'HD2P2:';
const APP_CIPHER_KEY = 'SUPER_EARTH_MANAGED_DEMOCRACY_2026_HD2';
const TEXT_SEP = '\u001f';

const FRONT_LIST: FrontTag[] = ['any', 'terminids', 'automatons', 'illuminate'];
const ROLE_LIST: RoleTag[] = [
  'anti-tank',
  'crowd-clear',
  'demolition',
  'support',
  'stealth',
  'poison',
];

export function hashId16(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const v = ((h >>> 16) ^ (h & 0xffff)) & 0xffff;
  return v === 0 ? 1 : v;
}

const weaponByHash16 = new Map(catalog.weapons.map((x) => [hashId16(x.id), x.id]));
const armorByHash16 = new Map(catalog.armors.map((x) => [hashId16(x.id), x.id]));
const stratagemByHash16 = new Map(catalog.stratagems.map((x) => [hashId16(x.id), x.id]));
const boosterByHash16 = new Map(catalog.boosters.map((x) => [hashId16(x.id), x.id]));
const warbondByHash16 = new Map(catalog.warbonds.map((x) => [hashId16(x.id), x.id]));

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').slice(0, 4);
}

function fnv1a16Bytes(bytes: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193);
  }
  return ((hash >>> 16) ^ (hash & 0xffff)) & 0xffff;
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
    salt.length >= 4
      ? ((salt[0] << 24) | (salt[1] << 16) | (salt[2] << 8) | salt[3]) ^ 0x9e3779b9
      : ((salt[0] << 8) | salt[1]) ^ 0x9e3779b9;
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

  const front = (FRONT_LIST.includes(raw.front as FrontTag) ? raw.front : 'any') as FrontTag;
  const subfaction = normalizeSubfaction(front, raw.subfaction);
  const modifiers = normalizeModifiers(front, raw.modifiers);

  return {
    loadout: {
      id: raw.id || `ld-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Unnamed Loadout',
      note: typeof raw.note === 'string' ? raw.note : undefined,
      front,
      ...(subfaction !== 'standard' ? { subfaction } : {}),
      ...(modifiers.length > 0 ? { modifiers } : {}),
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

function encodeTextCompact(parts: string[]): { bytes: Uint8Array; compressed: boolean } {
  const joined = parts.map((p) => p.replaceAll(TEXT_SEP, ' ')).join(TEXT_SEP);
  const raw = new TextEncoder().encode(joined);
  const lz = LZString.compressToUint8Array(joined);
  if (lz && lz.length > 0 && lz.length < raw.length) {
    return { bytes: lz, compressed: true };
  }
  return { bytes: raw, compressed: false };
}

function decodeTextCompact(bytes: Uint8Array, compressed: boolean): string[] {
  const text = compressed
    ? LZString.decompressFromUint8Array(bytes) || ''
    : new TextDecoder().decode(bytes);
  return text.split(TEXT_SEP);
}

function writeU16BE(buf: number[], val: number): void {
  buf.push((val >>> 8) & 0xff, val & 0xff);
}

function readU16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function packLoadoutBinary(buf: number[], l: Loadout): void {
  const frontIdx = Math.max(0, FRONT_LIST.indexOf(l.front)) & 0x03;
  let tagMask = 0;
  for (const r of l.tags) {
    const idx = ROLE_LIST.indexOf(r);
    if (idx >= 0) tagMask |= 1 << idx;
  }
  buf.push(frontIdx | ((tagMask & 0x3f) << 2));

  const ids = [
    l.primaryId,
    l.secondaryId,
    l.throwableId,
    l.armorId,
    l.stratagemIds[0] ?? null,
    l.stratagemIds[1] ?? null,
    l.stratagemIds[2] ?? null,
    l.stratagemIds[3] ?? null,
    l.boosterId,
  ];
  for (const id of ids) {
    writeU16BE(buf, id ? hashId16(id) : 0);
  }
}

function unpackLoadoutBinary(
  bytes: Uint8Array,
  offset: number,
  name: string,
  note: string
): { loadout: Loadout; unknownCount: number } {
  const meta = bytes[offset];
  const front = FRONT_LIST[meta & 0x03] || 'any';
  const tagMask = (meta >>> 2) & 0x3f;
  const tags: RoleTag[] = [];
  for (let i = 0; i < ROLE_LIST.length; i++) {
    if (tagMask & (1 << i)) tags.push(ROLE_LIST[i]);
  }

  let unknownCount = 0;
  const resolve = (h: number, map: Map<number, string>): string | null => {
    if (h === 0) return null;
    const id = map.get(h);
    if (!id) {
      unknownCount++;
      return null;
    }
    return id;
  };

  const now = Date.now();
  return {
    loadout: {
      id: `ld-${now}-${Math.random().toString(36).slice(2, 7)}`,
      name: name.trim() || 'Unnamed Loadout',
      note: note || undefined,
      front,
      tags,
      primaryId: resolve(readU16BE(bytes, offset + 1), weaponByHash16),
      secondaryId: resolve(readU16BE(bytes, offset + 3), weaponByHash16),
      throwableId: resolve(readU16BE(bytes, offset + 5), weaponByHash16),
      armorId: resolve(readU16BE(bytes, offset + 7), armorByHash16),
      stratagemIds: [
        resolve(readU16BE(bytes, offset + 9), stratagemByHash16),
        resolve(readU16BE(bytes, offset + 11), stratagemByHash16),
        resolve(readU16BE(bytes, offset + 13), stratagemByHash16),
        resolve(readU16BE(bytes, offset + 15), stratagemByHash16),
      ],
      boosterId: resolve(readU16BE(bytes, offset + 17), boosterByHash16),
      createdAt: now,
      updatedAt: now,
    },
    unknownCount,
  };
}

type CompactLoadoutTuple = [
  string,
  string,
  FrontTag,
  RoleTag[],
  string | null,
  string | null,
  string | null,
  string | null,
  (string | null)[],
  string | null,
];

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
  const sub = normalizeSubfaction(loadout.front, loadout.subfaction);
  const mods = normalizeModifiers(loadout.front, loadout.modifiers);
  const textParts = [loadout.name, loadout.note || ''];
  if (sub !== 'standard' || mods.length > 0) {
    textParts.push(`${sub}|${mods.join(',')}`);
  }
  const { bytes: textBytes, compressed } = encodeTextCompact(textParts);
  const buf: number[] = [compressed ? 1 : 0];
  packLoadoutBinary(buf, loadout);
  for (let i = 0; i < textBytes.length; i++) buf.push(textBytes[i]);

  const payload = new Uint8Array(buf);
  const chk = fnv1a16Bytes(payload);
  const out = new Uint8Array(payload.length + 2);
  out.set(payload, 0);
  out[payload.length] = (chk >>> 8) & 0xff;
  out[payload.length + 1] = chk & 0xff;
  return `${PLAIN_V2_PREFIX}${bytesToBase64Url(out)}`;
}

export function decodeLoadoutShareCode(
  code: string
): { ok: true; loadout: Loadout; unknownCount: number } | { ok: false; error: string } {
  const trimmed = code.trim();
  if (trimmed.startsWith(PLAIN_V2_PREFIX)) {
    try {
      const raw = base64UrlToBytes(trimmed.slice(PLAIN_V2_PREFIX.length));
      if (raw.length < 22) return { ok: false, error: 'Payload too short' };
      const payload = raw.slice(0, -2);
      const chk = readU16BE(raw, raw.length - 2);
      if (fnv1a16Bytes(payload) !== chk) return { ok: false, error: 'Checksum mismatch' };
      const compressed = (payload[0] & 1) === 1;
      const [name = '', note = '', metaPart = ''] = decodeTextCompact(payload.slice(20), compressed);
      const { loadout, unknownCount } = unpackLoadoutBinary(payload, 1, name, note);
      if (metaPart) {
        const [rawSub, rawMods = ''] = metaPart.split('|');
        const sub = normalizeSubfaction(loadout.front, rawSub as SubfactionId);
        const mods = normalizeModifiers(
          loadout.front,
          rawMods.split(',').filter(Boolean) as MissionModifierId[]
        );
        if (sub !== 'standard') loadout.subfaction = sub;
        if (mods.length > 0) loadout.modifiers = mods;
      }
      return { ok: true, loadout, unknownCount };
    } catch {
      return { ok: false, error: 'Malformed HD2L2 code' };
    }
  }

  if (!trimmed.startsWith(PLAIN_V1_PREFIX)) {
    return { ok: false, error: 'Missing HD2L2/HD2L1 prefix' };
  }
  const body = trimmed.slice(PLAIN_V1_PREFIX.length);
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

export function encodePoisonPack(
  author: string,
  loadouts: Loadout[],
  warbondProfile?: WarbondProfile
): string {
  const safeAuthor = author.trim() || 'Helldiver';
  const textParts = [safeAuthor];
  for (const l of loadouts) {
    textParts.push(l.name, l.note || '');
  }
  const { bytes: textBytes, compressed: textCompressed } = encodeTextCompact(textParts);

  let wbMode = 0;
  let wbHashes: number[] = [];
  let flags = textCompressed ? 1 << 4 : 0;

  if (warbondProfile) {
    const ownedSet = new Set(warbondProfile.ownedWarbondIds);
    const allIds = catalog.warbonds.map((w) => w.id);
    const missingIds = allIds.filter((id) => !ownedSet.has(id));

    if (
      missingIds.length === 0 &&
      warbondProfile.includeSuperStore &&
      warbondProfile.includeSpecial
    ) {
      wbMode = 1;
    } else if (missingIds.length < warbondProfile.ownedWarbondIds.length) {
      wbMode = 3;
      wbHashes = missingIds.map(hashId16);
    } else {
      wbMode = 2;
      wbHashes = warbondProfile.ownedWarbondIds.map(hashId16);
    }
    if (warbondProfile.includeSuperStore) flags |= 1 << 2;
    if (warbondProfile.includeSpecial) flags |= 1 << 3;
  }
  flags |= wbMode & 0x03;

  const buf: number[] = [flags];
  if (wbMode === 2 || wbMode === 3) {
    buf.push(wbHashes.length & 0xff);
    for (const h of wbHashes) writeU16BE(buf, h);
  }
  buf.push(loadouts.length & 0xff);
  for (const l of loadouts) {
    packLoadoutBinary(buf, l);
  }
  for (let i = 0; i < textBytes.length; i++) {
    buf.push(textBytes[i]);
  }

  const plainBytes = new Uint8Array(buf);
  const salt = new Uint8Array(2);
  crypto.getRandomValues(salt);
  const stream = createKeystream(salt, plainBytes.length);

  const envelope = new Uint8Array(2 + plainBytes.length + 2);
  envelope.set(salt, 0);
  for (let i = 0; i < plainBytes.length; i++) {
    envelope[2 + i] = plainBytes[i] ^ stream[i];
  }
  const chk = fnv1a16Bytes(envelope.subarray(0, 2 + plainBytes.length));
  envelope[2 + plainBytes.length] = (chk >>> 8) & 0xff;
  envelope[2 + plainBytes.length + 1] = chk & 0xff;

  return `${POISON_V2_PREFIX}${bytesToBase64Url(envelope)}`;
}

interface SealedPayloadV1 {
  v: 1;
  a: string;
  w?: { o: string[]; s: number; e: number };
  l: CompactLoadoutTuple[];
}

function decodePoisonPackV1(
  trimmed: string
): { ok: true; pack: PoisonPack; unknownCount: number } | { ok: false; error: string } {
  const body = trimmed.slice(POISON_V1_PREFIX.length);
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
    const parsed = JSON.parse(json) as SealedPayloadV1;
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

export function decodePoisonPack(
  rawCode: string
): { ok: true; pack: PoisonPack; unknownCount: number } | { ok: false; error: string } {
  const trimmed = rawCode.trim();
  if (trimmed.startsWith(POISON_V1_PREFIX)) {
    return decodePoisonPackV1(trimmed);
  }
  if (!trimmed.startsWith(POISON_V2_PREFIX)) {
    return { ok: false, error: 'Missing HD2P2/HD2POISON1 prefix' };
  }

  try {
    const envelope = base64UrlToBytes(trimmed.slice(POISON_V2_PREFIX.length));
    if (envelope.length < 7) return { ok: false, error: 'Cipher too short' };

    const body = envelope.subarray(0, envelope.length - 2);
    const expectedChk = readU16BE(envelope, envelope.length - 2);
    if (fnv1a16Bytes(body) !== expectedChk) {
      return { ok: false, error: 'Checksum mismatch' };
    }

    const salt = body.subarray(0, 2);
    const enc = body.subarray(2);
    const stream = createKeystream(salt, enc.length);
    const plain = new Uint8Array(enc.length);
    for (let i = 0; i < enc.length; i++) {
      plain[i] = enc[i] ^ stream[i];
    }

    let pos = 0;
    const flags = plain[pos++];
    const wbMode = flags & 0x03;
    const includeSuperStore = Boolean((flags >>> 2) & 1);
    const includeSpecial = Boolean((flags >>> 3) & 1);
    const textCompressed = Boolean((flags >>> 4) & 1);

    let warbondProfile: WarbondProfile | undefined;
    if (wbMode === 1) {
      warbondProfile = {
        ownedWarbondIds: catalog.warbonds.map((w) => w.id),
        includeSuperStore: true,
        includeSpecial: true,
      };
    } else if (wbMode === 2 || wbMode === 3) {
      const wbCount = plain[pos++];
      const hashes = new Set<number>();
      for (let i = 0; i < wbCount; i++) {
        hashes.add(readU16BE(plain, pos));
        pos += 2;
      }
      const ownedWarbondIds =
        wbMode === 2
          ? Array.from(hashes)
              .map((h) => warbondByHash16.get(h))
              .filter((id): id is string => Boolean(id))
          : catalog.warbonds
              .filter((w) => !hashes.has(hashId16(w.id)))
              .map((w) => w.id);
      warbondProfile = {
        ownedWarbondIds,
        includeSuperStore,
        includeSpecial,
      };
    }

    const loadoutCount = plain[pos++];
    const slotsOffset = pos;
    const textOffset = slotsOffset + loadoutCount * 19;
    const textParts = decodeTextCompact(plain.subarray(textOffset), textCompressed);
    const author = textParts[0] || 'Helldiver';

    let unknownCount = 0;
    const loadouts: Loadout[] = [];
    for (let i = 0; i < loadoutCount; i++) {
      const name = textParts[1 + i * 2] || '';
      const note = textParts[2 + i * 2] || '';
      const res = unpackLoadoutBinary(plain, slotsOffset + i * 19, name, note);
      unknownCount += res.unknownCount;
      loadouts.push(res.loadout);
    }

    return {
      ok: true,
      unknownCount,
      pack: {
        id: `pack-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        author,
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
  const matches = rawText.match(/(?:HD2P2|HD2POISON1):[A-Za-z0-9+\-_.$=]+/g) || [];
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
