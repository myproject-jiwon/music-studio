// 183KB 초소형 멜로디 AI (tiny_melody_v1) — 브라우저·Node 공용 순수 JS 순전파.
//
// 원본은 music-engine/ai/tiny/model.py (순수 numpy GRU 46,098 파라미터).
// 가중치는 tiny-melody-weights.js 에 float16 + base64 로 들어 있습니다
// (원본 188,139B → 92,196B, JS 파일 123,934B). 외부 서버·네트워크 요청 없음.
//
// 입력(16분음표 한 칸): [직전 토큰 임베딩 16] + [조건 40 = 장르8 + 창의력1 + 섹션3 + 근음12 + 구성음12 + 위치4]
// 은닉: 1층 GRU 96 · 출력 토큰 18 (0 쉼, 1 유지, 2..17 = MIDI 69..84)

import { TINY_WEIGHTS_B64, TINY_MODEL_META } from './tiny-melody-weights.js';

export const TINY_META = TINY_MODEL_META;
export const TINY_PARAMS = TINY_MODEL_META.params;
export const TINY_SOURCE_BYTES = TINY_MODEL_META.sourceBytes;
export const TINY_FP16_BYTES = TINY_MODEL_META.fp16Bytes;
export const TINY_GENRES = TINY_MODEL_META.genres;
export const TINY_PITCH_LO = TINY_MODEL_META.pitchLo;
export const TINY_PITCH_HI = TINY_MODEL_META.pitchHi;
export const TINY_VOCAB = TINY_MODEL_META.vocab;

const H = TINY_MODEL_META.hidden;          // 96
const E = TINY_MODEL_META.embDim;          // 16
const V = TINY_MODEL_META.vocab;           // 18
const N_GENRES = TINY_MODEL_META.nGenres;  // 8
const COND_DIM = N_GENRES + 1 + 3 + 12 + 12 + 4; // 40
const X_DIM = E + COND_DIM;                // 56
const STEPS = 64;
const STEPS_PER_BAR = 16;
const KIND_NAMES = ['A', 'B', 'C'];

let MODEL = null;

function b64ToBytes(b64) {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function halfToFloat(h) {
  const s = (h & 0x8000) >>> 15;
  const e = (h & 0x7c00) >> 10;
  const f = h & 0x03ff;
  if (e === 0) {
    const v = (f / 1024) * Math.pow(2, -14);
    return s ? -v : v;
  }
  if (e === 31) return f ? NaN : (s ? -Infinity : Infinity);
  const v = (1 + f / 1024) * Math.pow(2, e - 15);
  return s ? -v : v;
}

function decodeModel() {
  if (MODEL) return MODEL;
  const bytes = b64ToBytes(TINY_WEIGHTS_B64);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const total = bytes.byteLength / 2;
  const floats = new Float32Array(total);
  for (let i = 0; i < total; i++) floats[i] = halfToFloat(view.getUint16(i * 2, true));
  const shapes = TINY_MODEL_META.shapes;
  const w = {};
  let off = 0;
  for (const name of TINY_MODEL_META.order) {
    const shp = shapes[name];
    const size = shp.reduce((a, b) => a * b, 1);
    w[name] = floats.subarray(off, off + size);
    off += size;
  }
  if (off !== TINY_PARAMS) throw new Error(`tiny weights size mismatch: ${off} != ${TINY_PARAMS}`);
  MODEL = { w, bytes: bytes.byteLength };
  return MODEL;
}

export function tinyModelInfo() {
  const m = decodeModel();
  return {
    format: TINY_MODEL_META.format,
    params: TINY_PARAMS,
    sourceBytes: TINY_SOURCE_BYTES,
    fp16Bytes: m.bytes,
    jsFileBytes: Math.ceil(TINY_WEIGHTS_B64.length / 4) * 3 + 800,
    genres: TINY_GENRES,
    hidden: H, embDim: E, vocab: V,
    trainSongs: TINY_MODEL_META.trainSongs,
    trainPhrases: TINY_MODEL_META.trainPhrases,
  };
}

/** 장르 이름 → 모델의 장르 인덱스 (학습한 장르가 아니면 -1). */
export function tinyGenreIndex(genre) {
  return TINY_GENRES.indexOf(String(genre || '').toLowerCase());
}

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

function makeRng(seed) {
  // mulberry32 — tiny-ai 단독으로도 재현 가능하게
  let a = (typeof seed === 'string' ? hashString(seed) : Math.trunc(seed)) >>> 0;
  return {
    random() {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
  };
}

/** 4마디(64스텝) 조건 행렬을 만든다. pcs: 4마디 각각의 코드 구성음 pitch class 목록. */
function makeCond(genreIdx, creativity01, kindIdx, roots, pcs) {
  const c = new Float32Array(STEPS * COND_DIM);
  const gOff = N_GENRES;
  const rootOff = gOff + 1 + 3;
  const maskOff = rootOff + 12;
  const posOff = maskOff + 12;
  const cr = Math.max(0, Math.min(1, Number(creativity01) || 0));
  for (let t = 0; t < STEPS; t++) {
    const bar = Math.floor(t / STEPS_PER_BAR) % 4;
    const sib = t % STEPS_PER_BAR;
    const base = t * COND_DIM;
    c[base + genreIdx] = 1;
    c[base + gOff] = cr;
    c[base + gOff + 1 + kindIdx] = 1;
    const r = ((roots[bar] | 0) % 12 + 12) % 12;
    c[base + rootOff + r] = 1;
    const barPcs = pcs[bar] || [];
    for (const pc of barPcs) c[base + maskOff + (((pc | 0) % 12 + 12) % 12)] = 1;
    c[base + posOff + 0] = sib / STEPS_PER_BAR;
    c[base + posOff + 1] = bar / 4;
    c[base + posOff + 2] = (sib === 0 || sib === 8) ? 1 : 0;
    c[base + posOff + 3] = sib === 0 ? 1 : 0;
  }
  return c;
}

/** 한 스텝 순전파: x(56) · hPrev(96) → hNew(96), logits(18) */
function step(w, x, hPrev, hNew, logits, acc) {
  const { Wz, Uz, bz, Wr, Ur, br, Wn, Un, bn, Wo, bo } = w;
  const aZ = acc.z, aR = acc.r, aN = acc.n;
  for (let j = 0; j < H; j++) { aZ[j] = bz[j]; aR[j] = br[j]; aN[j] = bn[j]; }
  // 입력 x @ W
  for (let i = 0; i < X_DIM; i++) {
    const xi = x[i];
    if (xi === 0) continue;
    const oz = i * H, or = i * H, on = i * H;
    for (let j = 0; j < H; j++) {
      aZ[j] += xi * Wz[oz + j];
      aR[j] += xi * Wr[or + j];
      aN[j] += xi * Wn[on + j];
    }
  }
  // 이전 상태 h @ U
  for (let i = 0; i < H; i++) {
    const hi = hPrev[i];
    if (hi === 0) continue;
    const o = i * H;
    for (let j = 0; j < H; j++) {
      aZ[j] += hi * Uz[o + j];
      aR[j] += hi * Ur[o + j];
    }
  }
  const z = acc.zsig, r = acc.rsig, n = acc.nval, rh = acc.rh;
  for (let j = 0; j < H; j++) {
    const zz = aZ[j] < -40 ? -40 : (aZ[j] > 40 ? 40 : aZ[j]);
    const rr = aR[j] < -40 ? -40 : (aR[j] > 40 ? 40 : aR[j]);
    z[j] = 1 / (1 + Math.exp(-zz));
    r[j] = 1 / (1 + Math.exp(-rr));
    rh[j] = r[j] * hPrev[j];
  }
  for (let i = 0; i < H; i++) {
    const ri = rh[i];
    if (ri === 0) continue;
    const o = i * H;
    for (let j = 0; j < H; j++) aN[j] += ri * Un[o + j];
  }
  for (let j = 0; j < H; j++) n[j] = Math.tanh(aN[j]);
  for (let j = 0; j < H; j++) hNew[j] = (1 - z[j]) * n[j] + z[j] * hPrev[j];
  for (let v = 0; v < V; v++) logits[v] = bo[v];
  for (let i = 0; i < H; i++) {
    const hi = hNew[i];
    if (hi === 0) continue;
    const o = i * V;
    for (let v = 0; v < V; v++) logits[v] += hi * Wo[o + v];
  }
}

function makeBuffers() {
  return {
    x: new Float32Array(X_DIM),
    h: new Float32Array(H),
    hNew: new Float32Array(H),
    logits: new Float32Array(V),
    acc: {
      z: new Float32Array(H), r: new Float32Array(H), n: new Float32Array(H),
      zsig: new Float32Array(H), rsig: new Float32Array(H), nval: new Float32Array(H), rh: new Float32Array(H),
    },
  };
}

function fillX(x, w, prevToken, cond, t) {
  const eo = prevToken * E;
  for (let i = 0; i < E; i++) x[i] = w.emb[eo + i];
  const co = t * COND_DIM;
  for (let i = 0; i < COND_DIM; i++) x[E + i] = cond[co + i];
}

function softmaxInPlace(logits) {
  let m = -Infinity;
  for (let v = 0; v < V; v++) if (logits[v] > m) m = logits[v];
  let sum = 0;
  for (let v = 0; v < V; v++) { const e = Math.exp(logits[v] - m); logits[v] = e; sum += e; }
  for (let v = 0; v < V; v++) logits[v] /= sum;
}

/**
 * 4마디(64스텝) 구간 하나를 샘플링한다.
 * @param {object} o
 * @param {number} o.genreIdx 모델 장르 인덱스(0..7)
 * @param {number} o.creativity01 0..1
 * @param {number} o.kindIdx 0=A,1=B,2=C
 * @param {number[]} o.roots 마디별 코드 근음 pitch class 4개
 * @param {number[][]} o.pcs 마디별 코드 구성음 pitch class 목록 4개
 * @param {number} o.temperature
 * @param {number} o.topK
 * @param {{random:()=>number}} o.rng
 * @param {Float32Array} [o.h] 은닉 상태(이어서 생성). 없으면 0에서 시작
 * @param {number} [o.prevToken]
 * @param {boolean} [o.forceFirstNote]
 * @returns {{tokens:Uint8Array, h:Float32Array, lastToken:number}}
 */
export function tinySamplePhrase(o) {
  const w = decodeModel().w;
  const cond = makeCond(o.genreIdx, o.creativity01, o.kindIdx, o.roots, o.pcs);
  const buf = o._buf || makeBuffers();
  let hPrev = o.h || buf.h;
  const hNew = buf.hNew;
  const x = buf.x;
  const logits = buf.logits;
  const tokens = new Uint8Array(STEPS);
  let prev = Number.isInteger(o.prevToken) ? o.prevToken : 0;
  const temp = Math.max(0.05, Number(o.temperature) || 1.0);
  const topK = Math.max(0, Math.trunc(o.topK ?? 10));
  const force = Boolean(o.forceFirstNote);
  let started = false;
  for (let t = 0; t < STEPS; t++) {
    fillX(x, w, prev, cond, t);
    step(w, x, hPrev, hNew, logits, buf.acc);
    // 다음 스텝의 hPrev는 방금 만든 hNew. 버퍼 두 개를 번갈아 쓰지 않고 복사.
    hPrev.set(hNew);
    const scaled = buf.hNew === hPrev ? logits : logits; // (명시적: 아래에서 logits 자체를 확률로 바꿔 쓴다)
    for (let v = 0; v < V; v++) scaled[v] = logits[v] / temp;
    if (force && !started && t < 8) { scaled[0] = -1e9; scaled[1] = -1e9; }
    if (topK && topK < V) {
      const sorted = Array.from(scaled).sort((a, b) => b - a);
      const kth = sorted[topK - 1];
      for (let v = 0; v < V; v++) if (scaled[v] < kth) scaled[v] = -1e9;
    }
    softmaxInPlace(scaled);
    let r = o.rng.random();
    let tok = V - 1;
    for (let v = 0; v < V; v++) {
      r -= scaled[v];
      if (r <= 0) { tok = v; break; }
    }
    tokens[t] = tok;
    if (tok >= 2) started = true;
    prev = tok;
  }
  return { tokens, h: hPrev, lastToken: prev, _buf: buf };
}

/**
 * 여러 4마디 구간을 이어서(은닉 상태·직전 토큰을 넘기며) 샘플링한다.
 * phrases: [{kind:'A'|'B'|'C'|0|1|2, roots:[4], pcs:[[..],...]}]
 */
export function tinySamplePhrases({
  genre, genreIdx = null, creativity = 0.5, phrases, temperature = null,
  topK = 10, seed = 1, rng = null, forceFirstNote = true,
} = {}) {
  const gi = genreIdx !== null ? genreIdx : tinyGenreIndex(genre);
  if (gi < 0) throw new Error(`tiny model has no genre: ${genre}`);
  const cr = Math.max(0, Math.min(1, Number(creativity) || 0));
  const temp = temperature === null || temperature === undefined
    ? 0.8 + 0.5 * cr
    : Math.max(0.05, Number(temperature));
  const r = rng || makeRng(`${seed}|tiny-ai|${genre || gi}|${cr}`);
  let h = null;
  let prevToken = 0;
  let buf = null;
  const out = [];
  for (let i = 0; i < phrases.length; i++) {
    const ph = phrases[i];
    const kindIdx = typeof ph.kind === 'number'
      ? ph.kind
      : Math.max(0, KIND_NAMES.indexOf(String(ph.kind).toUpperCase()));
    const res = tinySamplePhrase({
      genreIdx: gi, creativity01: cr, kindIdx,
      roots: ph.roots, pcs: ph.pcs, temperature: temp, topK, rng: r,
      h, prevToken, forceFirstNote: Boolean(forceFirstNote && i === 0),
      _buf: buf,
    });
    h = res.h;
    buf = res._buf;
    prevToken = res.lastToken;
    out.push({ tokens: res.tokens, kind: KIND_NAMES[kindIdx] });
  }
  return { phrases: out, temperature: temp, topK, genreIdx: gi };
}

/** 토큰(64칸) → [{step, steps, pitch}] (아직 박 단위 변환 전) */
export function tinyTokensToNotes(tokens, pitchLo = TINY_PITCH_LO) {
  const out = [];
  let cur = null;
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok >= 2) {
      if (cur) out.push(cur);
      cur = { startStep: i, steps: 1, pitch: pitchLo + Math.min(15, tok - 2) };
    } else if (tok === 1 && cur) {
      cur.steps += 1;
    } else {
      if (cur) { out.push(cur); cur = null; }
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** 테스트용: 정해진 토큰열을 넣고 스텝별 로짓(원본과 비교)을 돌려준다. */
export function tinyDebugLogits({ genreIdx = 0, creativity = 0.5, kindIdx = 0, roots, pcs, tokens }) {
  const w = decodeModel().w;
  const cond = makeCond(genreIdx, creativity, kindIdx, roots, pcs);
  const buf = makeBuffers();
  let prev = 0;
  const out = [];
  for (let t = 0; t < STEPS; t++) {
    fillX(buf.x, w, prev, cond, t);
    step(w, buf.x, buf.h, buf.hNew, buf.logits, buf.acc);
    buf.h.set(buf.hNew);
    out.push(Array.from(buf.logits));
    prev = tokens[t];
  }
  return out;
}
