// melody_v2 — 차세대 초소형 멜로디 AI (408,570 파라미터 · 2층 GRU hidden 192 · 조건 임베딩 · int8 408KB · 13,200곡 학습)
//
// 원본: music-engine/ai/v2 (out/melody_v2.bin + out/melody_v2_meta.json + melody_v2_ref.js).
// - 가중치는 같은 폴더의 melody_v2.bin(418,080B int8) + melody_v2_meta.json 을
//   브라우저에서는 fetch 로, Node 테스트에서는 fs 로 읽는다. 외부 서버 요청 없음(같은 출처의 정적 파일 2개).
// - 토큰 의미(0 쉼, 1 유지, 2..17 = 절대 MIDI 69..84)와 16분 격자 64스텝(4마디)은 v1 과 같다.
// - v1 과 다른 점: 조건에 스케일 모드·으뜸음·구간(intro/A/B/C/outro)·에너지·현재+다음 마디 코드가 들어간다.
//
// 사용(브라우저): await initMelodyV2() → melodyV2SamplePhrases({...}) (동기)
// 사용(Node):     모듈 import 시 fs 로 바로 로딩되므로 initMelodyV2() 없이 바로 melodyV2SamplePhrases().

import { MelodyV2Ref, buildCond, mulberry32 } from './melody_v2_ref.js';

export const MELODY_V2_GENRES = ['lofi', 'ambient', 'citypop', 'jazz', 'synthwave', 'acoustic', 'edm', 'phonk'];
export const MELODY_V2_MODES = ['major', 'minor', 'dorian', 'mixolydian', 'phrygian'];
export const MELODY_V2_SECTIONS = ['intro', 'A', 'B', 'C', 'outro'];
export const MELODY_V2_PITCH_LO = 69;
export const MELODY_V2_PITCH_HI = 84;
export const MELODY_V2_VOCAB = 18;
export const MELODY_V2_PARAMS = 408570;
export const MELODY_V2_BIN_BYTES = 418080;       // int8 가중치 (408.3KB)
export const MELODY_V2_META_BYTES = 31126;       // meta json
export const MELODY_V2_TRAIN_SONGS = 13200;
export const MELODY_V2_TRAIN_PHRASES = 88593;    // 4마디 구간 (train 86,043 + val 2,550)
export const MELODY_V2_SCHEME = 'int8';
export const MELODY_V2_VERSION = 1;

// v2 가 학습한 구간 에너지 표 (meta.condition.sections_energy_table)
export const MELODY_V2_ENERGY = {
  intro: 0.30, A_first: 0.65, A_later: 0.80, B: 0.92, B_last: 1.0, C: 0.50, outro: 0.30,
};

// v2 미지원 모드 → 가장 가까운 지원 모드 (lydian=장조 계열, locrian=phrygian 계열, harmonicMinor=minor 계열)
const MODE_FALLBACK = { lydian: 'major', locrian: 'phrygian', harmonicminor: 'minor', harmonicMinor: 'minor' };

const META_FILE_URL = new URL('./melody_v2_meta.json', import.meta.url);
const BIN_FILE_URL = new URL('./melody_v2.bin', import.meta.url);
export const MELODY_V2_META_URL = META_FILE_URL.href;
export const MELODY_V2_BIN_URL = BIN_FILE_URL.href;

let MODEL = null;
let META = null;
let LOAD_PROMISE = null;
let LOAD_ERROR = null;

function toArrayBuffer(u8) {
  if (u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength) return u8.buffer;
  return u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
}

function loadFromBuffers(meta, buffer, scheme = MELODY_V2_SCHEME) {
  const model = MelodyV2Ref.fromBuffers(meta, buffer, scheme);
  MODEL = model;
  META = meta;
  LOAD_ERROR = null;
  return model;
}

// --- Node(테스트·스크립트): import 시점에 fs 로 바로 읽어 compose() 를 동기로 유지 --------------
const IS_NODE = typeof process !== 'undefined' && !!process.versions && !!process.versions.node;
if (IS_NODE) {
  try {
    const fs = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const meta = JSON.parse(fs.readFileSync(fileURLToPath(META_FILE_URL), 'utf8'));
    const buf = fs.readFileSync(fileURLToPath(BIN_FILE_URL));
    loadFromBuffers(meta, toArrayBuffer(buf), MELODY_V2_SCHEME);
  } catch (err) {
    LOAD_ERROR = String((err && err.message) || err);
  }
}

// --- 브라우저: 같은 출처의 정적 파일 2개를 fetch (418KB + 31KB) --------------------------------
export async function initMelodyV2(opts = {}) {
  if (MODEL) return melodyV2Info();
  if (LOAD_PROMISE) return LOAD_PROMISE;
  const metaUrl = opts.metaUrl || `${MELODY_V2_META_URL}?v=${MELODY_V2_VERSION}`;
  const binUrl = opts.binUrl || `${MELODY_V2_BIN_URL}?v=${MELODY_V2_VERSION}`;
  LOAD_PROMISE = (async () => {
    const [metaRes, binRes] = await Promise.all([fetch(metaUrl), fetch(binUrl)]);
    if (!metaRes.ok) throw new Error(`melody_v2_meta.json HTTP ${metaRes.status}`);
    if (!binRes.ok) throw new Error(`melody_v2.bin HTTP ${binRes.status}`);
    const [meta, ab] = await Promise.all([metaRes.json(), binRes.arrayBuffer()]);
    loadFromBuffers(meta, ab, MELODY_V2_SCHEME);
    return melodyV2Info();
  })();
  try {
    return await LOAD_PROMISE;
  } catch (err) {
    LOAD_ERROR = String((err && err.message) || err);
    LOAD_PROMISE = null;
    throw err;
  }
}

export function melodyV2Ready() { return MODEL !== null; }
export function melodyV2LoadError() { return LOAD_ERROR; }

export function melodyV2Info() {
  return {
    model: 'melody_v2',
    format: META ? META.format : null,
    params: MELODY_V2_PARAMS,
    binBytes: MELODY_V2_BIN_BYTES,
    metaBytes: MELODY_V2_META_BYTES,
    scheme: MELODY_V2_SCHEME,
    layers: 2, hidden: 192,
    genres: MELODY_V2_GENRES.slice(), modes: MELODY_V2_MODES.slice(), sections: MELODY_V2_SECTIONS.slice(),
    trainSongs: MELODY_V2_TRAIN_SONGS, trainPhrases: MELODY_V2_TRAIN_PHRASES,
    ready: MODEL !== null,
  };
}

// --- 조건 매핑 ------------------------------------------------------------------------------

/** 장르 이름 → v2 장르 인덱스 (학습한 8장르가 아니면 -1). */
export function melodyV2GenreIndex(genre) {
  return MELODY_V2_GENRES.indexOf(String(genre || '').toLowerCase());
}

/** 엔진 스케일 모드 → v2 모드 인덱스 (lydian→major, locrian→phrygian, harmonicMinor→minor 로 안전 매핑). */
export function melodyV2ModeIndex(mode) {
  const m = String(mode || 'major');
  const direct = MELODY_V2_MODES.indexOf(m);
  if (direct >= 0) return direct;
  const fb = MODE_FALLBACK[m] || 'major';
  return Math.max(0, MELODY_V2_MODES.indexOf(fb));
}

/** 구간 종류(intro/A/B/C/outro) → v2 구간 인덱스. 모르는 값은 A(1). */
export function melodyV2SectionIndex(kind) {
  const k = String(kind || 'A');
  let i = MELODY_V2_SECTIONS.indexOf(k);
  if (i < 0) i = MELODY_V2_SECTIONS.indexOf(k.toUpperCase());
  return i >= 0 ? i : 1;
}

/** 구간 종류·등장 순번·마지막 B 여부 → v2 학습 에너지 값(0.30~1.0). */
export function melodyV2Energy(kind, occurrence = 0, isLastOfKind = false) {
  if (kind === 'intro') return MELODY_V2_ENERGY.intro;
  if (kind === 'outro') return MELODY_V2_ENERGY.outro;
  if (kind === 'C') return MELODY_V2_ENERGY.C;
  if (kind === 'A') return occurrence === 0 ? MELODY_V2_ENERGY.A_first : MELODY_V2_ENERGY.A_later;
  if (kind === 'B') return isLastOfKind ? MELODY_V2_ENERGY.B_last : MELODY_V2_ENERGY.B;
  return MELODY_V2_ENERGY.A_later;
}

// --- 샘플링 ---------------------------------------------------------------------------------

function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 16; h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 3266489909) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

/** 토큰 64칸 → [{startStep, steps, pitch}] (절대 MIDI 69..84, 아직 박 단위 변환 전). */
export function melodyV2TokensToNotes(tokens) {
  const out = [];
  let cur = null;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i] | 0;
    if (tok >= 2) {
      if (cur) out.push(cur);
      cur = { startStep: i, steps: 1, pitch: MELODY_V2_PITCH_LO + Math.min(MELODY_V2_PITCH_HI - MELODY_V2_PITCH_LO, tok - 2) };
    } else if (tok === 1 && cur) {
      cur.steps += 1;
    } else {
      if (cur) { out.push(cur); cur = null; }
    }
  }
  if (cur) out.push(cur);
  return out;
}

/**
 * 4마디(64스텝) 구간들을 이어서 샘플링한다(은닉 상태 h(2층)·직전 토큰을 다음 구간으로 넘김).
 * phrases: [{
 *   kind: 'intro'|'A'|'B'|'C'|'outro',   // 구간 종류(→ sectionIdx)
 *   energy: 0..1,                          // 없으면 kind 에 맞는 표 값? → 호출자가 넣는다(기본 0.80)
 *   roots: [4], masks: [4],                // 현재 마디 코드 근음 pc · 구성음 12비트 마스크 (절대 pc)
 *   nextRoots: [4], nextMasks: [4],        // 다음 마디 코드 (없으면 현재 마디 반복)
 * }]
 */
export function melodyV2SamplePhrases({
  genre, genreIdx = null, mode = null, modeIdx = null, tonicPc = null,
  creativity = 0.5, phrases, temperature = null, topK = 10, seed = 1, rng = null, forceFirstNote = true,
} = {}) {
  if (!MODEL) {
    throw new Error(LOAD_ERROR ? `melody_v2 load failed: ${LOAD_ERROR}` : 'melody_v2 is not loaded yet (call initMelodyV2() first)');
  }
  const gi = genreIdx !== null && genreIdx !== undefined && genreIdx >= 0 ? (genreIdx | 0) : melodyV2GenreIndex(genre);
  if (gi < 0) throw new Error(`melody_v2 has no genre: ${genre}`);
  const mi = modeIdx !== null && modeIdx !== undefined ? Math.max(0, Math.min(MELODY_V2_MODES.length - 1, modeIdx | 0)) : melodyV2ModeIndex(mode);
  const ti = tonicPc !== null && tonicPc !== undefined
    ? (((Math.trunc(tonicPc) % 12) + 12) % 12)
    : 0;
  const cr = Math.max(0, Math.min(1, Number(creativity) || 0));
  const temp = temperature === null || temperature === undefined || temperature === ''
    ? 0.8 + 0.5 * cr
    : Math.max(0.05, Number(temperature));
  const r = rng || mulberry32(hashString(`${seed}|melody-v2|${genre || gi}|${mode || mi}|${ti}|${cr}`));
  const rand = typeof r === 'function' ? r : () => r.random();
  let h = null;
  let prevToken = 0;
  const out = [];
  for (let i = 0; i < phrases.length; i++) {
    const ph = phrases[i];
    const kind = String(ph.kind || 'A');
    const sectionIdx = ph.sectionIdx !== undefined && ph.sectionIdx !== null ? (ph.sectionIdx | 0) : melodyV2SectionIndex(kind);
    const energy = Math.max(0, Math.min(1, Number(ph.energy ?? 0.80)));
    const roots = ph.roots;
    const masks = ph.masks;
    const nextRoots = ph.nextRoots || ph.roots;
    const nextMasks = ph.nextMasks || ph.masks;
    const cond = buildCond(cr, energy, roots, masks, nextRoots, nextMasks);
    const res = MODEL.sample(cond, {
      genreIdx: gi, modeIdx: mi, tonicIdx: ti, sectionIdx,
      temperature: temp, topK, prevToken, h,
      forceFirstNote: Boolean(forceFirstNote && i === 0),
    }, rand);
    h = res.h;
    prevToken = res.tokens[res.tokens.length - 1];
    out.push({ tokens: res.tokens, kind, sectionIdx, energy, notes: melodyV2TokensToNotes(res.tokens) });
  }
  return { phrases: out, temperature: temp, topK, genreIdx: gi, modeIdx: mi, tonicIdx: ti };
}

/** 테스트용: 정해진 조건+토큰열을 teacher-forcing 으로 넣어 스텝별 로짓(64×18)과 최종 h 를 돌려준다. */
export function melodyV2Forward({
  genreIdx = 0, modeIdx = 0, tonicIdx = 0, sectionIdx = 0,
  creativity = 0.5, energy = 0.8, roots, masks, nextRoots, nextMasks, tokens,
} = {}) {
  if (!MODEL) throw new Error('melody_v2 is not loaded');
  const cond = buildCond(creativity, energy, roots, masks, nextRoots, nextMasks);
  const res = MODEL.forward(cond, {
    genreIdx, modeIdx, tonicIdx, sectionIdx,
    prevTokens: tokens ? Uint8Array.from(tokens) : null,
  });
  return { logits: res.logits, h: res.h };
}
