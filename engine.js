// 작곡 엔진 (브라우저/Node 공용) — music-engine의 Python 엔진을 JavaScript로 옮긴 것.
//
// 구성
//   1) 시드 고정 난수      같은 시드·같은 설정 → 같은 곡
//   2) 화성 이론           키/스케일, 로마숫자 코드, 보이싱, 협화 판정
//   3) 곡 구성             구조 → 코드 진행 → 보이싱 → 파트별 음표 → 드럼 → 스윙/강조 → 검증
//   4) 악기 합성           표 파형 합성(FM·가산·노이즈)로 음 하나를 샘플 배열로
//   5) 드럼 키트           시드로 고정된 원샷
//   6) 파일 쓰기           WAV(16비트 스테레오), MIDI(SMF Type 1)
//
// 이 파일은 DOM·Web Audio에 의존하지 않습니다. 브라우저의 OfflineAudioContext 렌더는 render.js가 맡습니다.

import { DATA } from './engine-data.js';

export const GENRES = DATA.genres;
export const SR = 44100;
export const PART_NAMES = ['melody', 'chords', 'arp', 'pad', 'bass', 'drums'];

const BASS_LOW = 36;            // C2
const BASS_HIGH = 47;           // B2
const BASS_OCTAVE_HIGH = 59;    // B3
const CHORD_RANGE = [48, 71];   // C3~B4
const ARP_RANGE = [62, 79];     // D4~G5
const MELODY_RANGE = [69, 84];  // A4~C6

const STEP_VEL = { X: 1.0, x: 0.78, o: 0.45 };
const GM_DRUM = {
  kick: 36, pulse: 36, snare: 38, rim: 37, clap: 39, hat: 42,
  ohat: 46, ride: 51, crash: 49, tom: 45, shaker: 82, cowbell: 56,
};

const FOCUS_BOOST = Math.pow(10, 4.5 / 20);
const FOCUS_DIM = Math.pow(10, -1.5 / 20);

const FOCUS_ALIASES = {
  drums: 'drums', drum: 'drums', '드럼': 'drums',
  bass: 'bass', '베이스': 'bass',
  piano: 'piano', pno: 'piano', '피아노': 'piano',
  guitar: 'guitar', gtr: 'guitar', '기타': 'guitar',
  chords: 'chords', comp: 'chords', '코드': 'chords',
  arp: 'arp', arpeggio: 'arp', '아르페지오': 'arp',
  melody: 'melody', lead: 'melody', '멜로디': 'melody',
  pad: 'pad', '패드': 'pad',
};

// ---------------------------------------------------------------------------
// 작은 도우미
// ---------------------------------------------------------------------------

/** 파이썬 round()와 같이 0.5는 짝수 쪽으로(은행가 반올림). */
export function pyRound(v) {
  const f = Math.floor(v);
  const d = v - f;
  if (d > 0.5) return f + 1;
  if (d < 0.5) return f;
  return (f % 2 === 0) ? f : f + 1;
}

function clamp(v, lo, hi) {
  return Math.trunc(Math.max(lo, Math.min(hi, pyRound(v))));
}

function round6(v) {
  return Math.round(v * 1e6) / 1e6;
}

// ---------------------------------------------------------------------------
// 1) 시드 고정 난수
// ---------------------------------------------------------------------------

function hash32(str) {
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

export class Rng {
  constructor(seed) {
    const base = (typeof seed === 'string') ? hash32(seed) : (Math.trunc(seed) >>> 0);
    this.a = (base ^ 0x9e3779b9) >>> 0;
    this.b = (base + 0x85ebca6b) >>> 0;
    this.c = (base ^ 0xc2b2ae35) >>> 0;
    this.d = (base + 0x27d4eb2f) >>> 0;
    this._spare = null;
    for (let i = 0; i < 15; i++) this.next32();
  }

  next32() {
    let a = this.a, b = this.b, c = this.c, d = this.d;
    const t = (a + b | 0) + d | 0;
    d = d + 1 | 0;
    a = b ^ (b >>> 9);
    b = c + (c << 3) | 0;
    c = (c << 21) | (c >>> 11);
    c = c + t | 0;
    this.a = a >>> 0; this.b = b >>> 0; this.c = c >>> 0; this.d = d >>> 0;
    return (t >>> 0) / 4294967296;
  }

  random() { return this.next32(); }

  randint(a, b) { return a + Math.floor(this.random() * (b - a + 1)); }

  randrange(a, b) { return a + Math.floor(this.random() * (b - a)); }

  uniform(a, b) { return a + (b - a) * this.random(); }

  choice(arr) { return arr[Math.floor(this.random() * arr.length)]; }

  choices(pool, weights) {
    let total = 0;
    for (const w of weights) total += w;
    let r = this.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      const t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /** 표준정규분포 한 개(박스-뮬러). */
  gauss() {
    if (this._spare !== null) { const s = this._spare; this._spare = null; return s; }
    let u = 0, v = 0, s = 0;
    do {
      u = this.random() * 2 - 1;
      v = this.random() * 2 - 1;
      s = u * u + v * v;
    } while (s <= 0 || s >= 1);
    const m = Math.sqrt(-2 * Math.log(s) / s);
    this._spare = v * m;
    return u * m;
  }
}

export function deriveSeed(seed, label) {
  return hash32(`${seed}:${label}`);
}

export function rngFor(seed, label) {
  return new Rng(deriveSeed(seed, label));
}

// ---------------------------------------------------------------------------
// 2) 화성 이론
// ---------------------------------------------------------------------------

export const NOTE_TO_PC = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4,
  F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9,
  'A#': 10, Bb: 10, B: 11,
};
export const PC_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
const MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];
const MAJOR_KEY_SIG = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 5: -1, 10: -2, 3: -3, 8: -4, 1: -5 };
const ROMAN = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };

export const theory = {
  parseKey(text) {
    const raw = String(text || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    const m = /^([A-Ga-g][#b]?)(m|min|minor|maj|major)?$/.exec(raw);
    if (!m) throw new Error(`조성 표기를 읽을 수 없습니다: ${text} (예: C, F, Am, Bb)`);
    const note = m[1][0].toUpperCase() + m[1].slice(1);
    if (!(note in NOTE_TO_PC)) throw new Error(`조성 표기를 읽을 수 없습니다: ${text} (예: C, F, Am, Bb)`);
    const mode = ['m', 'min', 'minor'].includes((m[2] || '').toLowerCase()) ? 'minor' : 'major';
    const name = note + (mode === 'minor' ? 'm' : '');
    return { tonicPc: NOTE_TO_PC[note], mode, name };
  },

  scale(key) { return key.mode === 'major' ? MAJOR_SCALE : MINOR_SCALE; },

  label(key) { return `${key.name} ${key.mode === 'minor' ? '단조' : '장조'}`; },

  scalePcs(key) {
    return theory.scale(key).map((s) => (key.tonicPc + s) % 12);
  },

  isInScale(key, midi) {
    const rel = ((midi - key.tonicPc) % 12 + 12) % 12;
    return theory.scale(key).includes(rel);
  },

  midiPitches(key, lo, hi) {
    const pcs = new Set(theory.scalePcs(key));
    const out = [];
    for (let p = Math.trunc(lo); p <= Math.trunc(hi); p++) if (pcs.has(((p % 12) + 12) % 12)) out.push(p);
    return out;
  },

  transposeDiatonic(key, midi, steps) {
    if (steps === 0) return midi;
    const span = 12 * (Math.floor(Math.abs(steps) / 7) + 2);
    const pitches = theory.midiPitches(key, midi - span, midi + span);
    const idx = pitches.indexOf(midi);
    if (idx < 0) return midi;
    const j = Math.max(0, Math.min(pitches.length - 1, idx + steps));
    return pitches[j];
  },

  keySignature(key) {
    if (key.mode === 'major') return [MAJOR_KEY_SIG[key.tonicPc] ?? 0, 0];
    const relMajor = (key.tonicPc + 3) % 12;
    return [MAJOR_KEY_SIG[relMajor] ?? 0, 1];
  },

  parseRoman(symbol) {
    const m = /^([ivIV]+)(.*)$/.exec(String(symbol).trim());
    if (!m) throw new Error(`코드 기호를 읽을 수 없습니다: ${symbol}`);
    const degTxt = m[1].toLowerCase();
    if (!(degTxt in ROMAN)) throw new Error(`코드 기호를 읽을 수 없습니다: ${symbol}`);
    return [ROMAN[degTxt], m[2].toLowerCase()];
  },

  buildChord(key, symbol) {
    const [degree, suffix] = theory.parseRoman(symbol);
    const semitone = (degreeIndex) => {
      const octave = Math.floor(degreeIndex / 7);
      const idx = ((degreeIndex % 7) + 7) % 7;
      return theory.scale(key)[idx] + 12 * octave;
    };
    const rootRel = semitone(degree);
    let rel;
    if (suffix.startsWith('sus4')) {
      rel = [0, semitone(degree + 3) - rootRel, semitone(degree + 4) - rootRel];
    } else if (suffix.startsWith('sus2')) {
      rel = [0, semitone(degree + 1) - rootRel, semitone(degree + 4) - rootRel];
    } else {
      rel = [0, semitone(degree + 2) - rootRel, semitone(degree + 4) - rootRel];
      const hasNinth = suffix.includes('9');
      const hasSeventh = (suffix.includes('7') || hasNinth) && !suffix.includes('add9');
      if (hasSeventh) rel.push(semitone(degree + 6) - rootRel);
      if (hasNinth) rel.push(semitone(degree + 8) - rootRel);
      if (suffix.startsWith('6')) rel.push(semitone(degree + 5) - rootRel);
    }
    rel = [...new Set(rel)].sort((a, b) => a - b);
    const rootPc = ((key.tonicPc + rootRel) % 12 + 12) % 12;
    const pcs = [...new Set(rel.map((r) => ((rootPc + r) % 12 + 12) % 12))].sort((a, b) => a - b);
    return { symbol, degree, rootPc, intervals: rel, pcs };
  },

  isChordTone(pitch, chord) { return chord.pcs.includes(((pitch % 12) + 12) % 12); },

  clashes(pitch, chord) {
    const pc = ((pitch % 12) + 12) % 12;
    if (chord.pcs.includes(pc)) return false;
    return chord.pcs.some((c) => { const d = ((pc - c) % 12 + 12) % 12; return d === 1 || d === 11; });
  },

  allowedMelodyPitches(key, chord, lo, hi, chordOnly) {
    const pitches = theory.midiPitches(key, lo, hi);
    if (chordOnly) return pitches.filter((p) => theory.isChordTone(p, chord));
    return pitches.filter((p) => theory.isChordTone(p, chord) || !theory.clashes(p, chord));
  },

  voiceChord(chord, prev, rng, low = 50, high = 67, numNotes = 4) {
    let rel = [...chord.intervals];
    if (rel.length > numNotes) {
      if (rel.includes(7) && rel.length >= 4) rel = rel.filter((r) => r !== 7);
      if (rel.length > numNotes) rel = rel.slice(0, numNotes);
    }
    const pcs = [...new Set(rel.map((r) => ((chord.rootPc + r) % 12 + 12) % 12))].sort((a, b) => a - b);
    const pitches = [];
    for (let p = Math.trunc(low); p <= Math.trunc(high); p++) {
      if (pcs.includes(((p % 12) + 12) % 12)) pitches.push(p);
    }
    if (!pitches.length) return [];
    const k = Math.min(numNotes, pitches.length);
    const center = (low + high) / 2.0;
    let prevList;
    if (prev && prev.length) {
      prevList = [...prev].sort((a, b) => a - b).slice(0, k);
      while (prevList.length < k) prevList.push(prevList[prevList.length - 1] + 4);
    } else {
      const base = pyRound(center) - 3;
      prevList = [];
      for (let i = 0; i < k; i++) prevList.push(base + 4 * i);
    }

    let best = null;
    let bestCost = null;
    const combos = combinations(pitches, k);
    for (const comb of combos) {
      let cost = 0;
      for (let i = 0; i < k; i++) cost += Math.abs(comb[i] - prevList[i]);
      const pcSet = new Set(comb.map((p) => ((p % 12) + 12) % 12));
      if (!pcSet.has(chord.rootPc)) cost += 4.0;
      const span = comb[k - 1] - comb[0];
      if (span > 17) cost += (span - 17) * 0.6;
      let sum = 0;
      for (const p of comb) sum += p;
      cost += Math.abs(sum / k - center) * 0.25;
      cost += rng.uniform(0, 0.25);
      if (bestCost === null || cost < bestCost) { bestCost = cost; best = comb; }
    }
    return best ? [...best] : [];
  },
};

function combinations(arr, k) {
  const out = [];
  const idx = [];
  const rec = (start, depth) => {
    if (depth === k) { out.push(idx.map((i) => arr[i])); return; }
    for (let i = start; i < arr.length; i++) { idx[depth] = i; rec(i + 1, depth + 1); }
  };
  if (k > 0 && k <= arr.length) rec(0, 0);
  return out;
}

// ---------------------------------------------------------------------------
// 3) 곡 구성
// ---------------------------------------------------------------------------

const SECTION_BARS = { intro: 4, outro: 4, A: 8, B: 8, C: 4 };
const SECTION_ALIASES = {
  intro: 'intro', i: 'intro',
  outro: 'outro', o: 'outro',
  a: 'A', verse: 'A',
  b: 'B', chorus: 'B', hook: 'B',
  c: 'C', bridge: 'C', break: 'C', breakdown: 'C',
};

export function normalizeFocus(focus) {
  if (!focus) return [];
  const raw = Array.isArray(focus)
    ? focus.map((x) => String(x).trim()).filter(Boolean)
    : String(focus).split(',').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const item of raw) {
    const key = item.toLowerCase();
    if (key === 'none' || key === 'off' || key === '') continue;
    if (!(key in FOCUS_ALIASES)) {
      throw new Error(`강조 악기 이름을 알 수 없습니다: ${item} (가능: drums, bass, piano, guitar, chords, arp, melody, pad, none)`);
    }
    const name = FOCUS_ALIASES[key];
    if (!out.includes(name)) out.push(name);
  }
  return out;
}

export function parseSectionsSpec(text) {
  if (!text || !String(text).trim()) throw new Error('섹션 구성이 비어 있습니다. 예: AABA 또는 intro-A-B-A-outro');
  const t = String(text).trim();
  let tokens = [];
  if (/^[ABCabc]{1,12}$/.test(t)) {
    tokens = t.toUpperCase().split('');
  } else {
    for (const raw of t.split(/[\s,\-/]+/)) {
      if (!raw) continue;
      const key = raw.trim().toLowerCase();
      if (!(key in SECTION_ALIASES)) {
        throw new Error(`섹션 이름을 알 수 없습니다: ${raw} (가능: intro, A, B, chorus, C, bridge, outro)`);
      }
      tokens.push(SECTION_ALIASES[key]);
    }
  }
  if (!tokens.length) throw new Error('섹션 구성이 비어 있습니다.');
  return tokens;
}

function planCustomStructure(kinds) {
  const sections = [];
  let cursor = 0;
  const counts = { A: 0, B: 0, C: 0 };
  for (const kind of kinds) {
    const bars = SECTION_BARS[kind];
    const occ = counts[kind] ?? 0;
    let label, energy;
    if (kind === 'intro') { label = 'Intro'; energy = 0.35; }
    else if (kind === 'outro') { label = 'Outro'; energy = 0.35; }
    else if (kind === 'C') { label = 'Bridge'; energy = 0.5; }
    else if (kind === 'A') { label = `A${occ + 1}`; energy = occ === 0 ? 0.68 : 0.82; }
    else { label = `B${occ + 1}`; energy = 0.9; }
    sections.push({ kind, label, startBar: cursor, bars, energy, occurrence: occ });
    cursor += bars;
    if (kind in counts) counts[kind] += 1;
  }
  const bSecs = sections.filter((s) => s.kind === 'B');
  if (bSecs.length) bSecs[bSecs.length - 1].energy = 1.0;
  return [sections, cursor];
}

function planStructure(targetBars, extraIntro = false, extraOutro = false, bridgeBars = 4) {
  const introBars = extraIntro ? 8 : 4;
  const outroBars = extraOutro ? 8 : 4;
  let best = null;
  // n=1이면 intro(4) + A(8) + outro(4) = 16마디. 짧게(1분 미만) 요청해도 24마디로 늘어나지 않게 한다.
  for (let n = 1; n <= 13; n++) {
    const bridge = n >= 3 ? bridgeBars : 0;
    const total = introBars + 8 * n + bridge + outroBars;
    const diff = Math.abs(total - targetBars);
    const key = [Math.round(diff * 1e6) / 1e6, n];
    if (best === null || key[0] < best[0][0] || (key[0] === best[0][0] && key[1] < best[0][1])) {
      best = [key, n, total];
    }
  }
  const n = best[1];
  const total = best[2];

  const sections = [];
  let cursor = 0;
  const counts = { A: 0, B: 0, C: 0 };
  const add = (kind, bars, energy, label) => {
    const occ = counts[kind] ?? 0;
    sections.push({ kind, label, startBar: cursor, bars, energy, occurrence: occ });
    cursor += bars;
    if (kind in counts) counts[kind] += 1;
  };

  add('intro', introBars, 0.35, 'Intro');
  for (let i = 0; i < n; i++) {
    const kind = i % 2 === 0 ? 'A' : 'B';
    if (i === 2 && n >= 3) add('C', bridgeBars, 0.50, 'Bridge');
    if (kind === 'A') {
      const energy = counts.A === 0 ? 0.68 : 0.82;
      add('A', 8, energy, `A${counts.A + 1}`);
    } else {
      const energy = i >= n - 1 ? 1.0 : 0.9;
      add('B', 8, energy, `B${counts.B + 1}`);
    }
  }
  add('outro', outroBars, 0.35, 'Outro');
  return [sections, total];
}

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const SUBSTITUTIONS = { 0: [2, 5, 3], 1: [3, 5], 2: [0, 4], 3: [1, 5], 4: [6, 2], 5: [0, 3], 6: [4] };

function splitSymbol(symbol) {
  const m = /^([ivIV]+)(.*)$/.exec(String(symbol).trim());
  if (!m) throw new Error(`코드 기호를 읽을 수 없습니다: ${symbol}`);
  return [m[1], m[2].toLowerCase()];
}

function upgradeExtension(symbol, rng, c) {
  const [roman, suffix] = splitSymbol(symbol);
  if (suffix === '') {
    if (rng.random() < 0.75 * c) return roman + (rng.random() < 0.7 ? '7' : 'add9');
  } else if (['maj7', '7', 'm7'].includes(suffix)) {
    if (rng.random() < 0.6 * c) return roman + { maj7: 'maj9', 7: '9', m7: 'm9' }[suffix];
  }
  return symbol;
}

function substituteSymbol(symbol, rng) {
  const [roman, suffix] = splitSymbol(symbol);
  const deg = ROMAN[roman.toLowerCase()];
  const newDeg = rng.choice(SUBSTITUTIONS[deg]);
  return ROMAN_UPPER[newDeg] + suffix;
}

function varyProgressionSymbols(symbols, rng, c) {
  const syms = [...symbols];
  if (!syms.length || c <= 0) return syms;
  const out = [];
  for (let i = 0; i < syms.length; i++) {
    let sym = syms[i];
    const protectedPos = (i % 4 === 3) || (i === 0);
    if (!protectedPos && rng.random() < 0.55 * c) sym = substituteSymbol(sym, rng);
    sym = upgradeExtension(sym, rng, c);
    out.push(sym);
  }
  for (let i = 1; i < out.length; i++) {
    if (out[i] === out[i - 1] && i % 4 !== 3) {
      const [roman, suffix] = splitSymbol(out[i]);
      const deg = ROMAN[roman.toLowerCase()];
      out[i] = ROMAN_UPPER[rng.choice(SUBSTITUTIONS[deg])] + suffix;
    }
  }
  return out;
}

function buildBarChordsCreative(key, sections, cfg, rng, c) {
  const barChords = [];
  const info = [];
  const alts = cfg.alt_progressions || {};
  for (const sec of sections) {
    const base = cfg.progressions[sec.kind] || cfg.progressions.A;
    let prog = [...base];
    if (c > 0.35 && ['A', 'B', 'C'].includes(sec.kind) && alts[sec.kind]
        && rng.random() < Math.min(1.0, (c - 0.3) * 1.2)) {
      prog = [...alts[sec.kind]];
    }
    prog = varyProgressionSymbols(prog, rng, c);
    const syms = [];
    for (let i = 0; i < sec.bars; i++) syms.push(prog[i % prog.length]);
    info.push({ label: sec.label, symbols: syms });
    for (const sym of syms) barChords.push(theory.buildChord(key, sym));
  }
  return [barChords, info];
}

function buildVoicings(barChords, rng, low = 50, high = 67) {
  const voicings = [];
  let prev = null;
  for (const chord of barChords) {
    const v = theory.voiceChord(chord, prev, rng, low, high, 4);
    voicings.push(v);
    prev = v;
  }
  return voicings;
}

// --- 반주 파트 -------------------------------------------------------------

function composeChords(cfg, sections, voicings, rng, c = 0, focusHere = false) {
  const notes = [];
  const gate = Number(cfg.gate ?? 0.94);
  const strum = Number(cfg.strum ?? 0.0);
  const altStrum = Boolean(cfg.alternate_strum ?? false);
  const patterns = cfg.patterns;
  for (const sec of sections) {
    let pattern = patterns[sec.kind];
    if (!pattern) continue;
    if (c > 0.55 && ['A', 'B'].includes(sec.kind) && sec.occurrence >= 1 && rng.random() < (c - 0.45)) {
      const others = ['A', 'B'].filter((k) => k !== sec.kind && patterns[k]).map((k) => patterns[k]);
      if (others.length) pattern = rng.choice(others);
    }
    for (let bi = 0; bi < sec.bars; bi++) {
      const bar = sec.startBar + bi;
      const voicing = [...voicings[bar]];
      const barStart = bar * 4.0;
      const baseAcc = cfg.velocity + (sec.energy - 0.6) * 14.0;
      for (let j = 0; j < pattern.length; j++) {
        const [off, dur] = pattern[j];
        let acc = baseAcc + (Math.abs(off) < 1e-9 ? (cfg.accent ?? 6) : 0);
        if (cfg.accent_per_beat && Math.abs(off - pyRound(off)) < 1e-9) acc += Number(cfg.accent_per_beat);
        const vel = clamp(acc + rng.randint(-2, 2), 20, 112);
        const isUp = altStrum && Math.abs(off * 2 - pyRound(off * 2)) < 1e-9 && pyRound(off * 2) % 2 === 1;
        let order, hitVel;
        if (isUp) {
          order = [...voicing].reverse().slice(0, Math.max(2, voicing.length - 1));
          hitVel = clamp(vel - 6, 16, 110);
        } else {
          order = voicing;
          hitVel = vel;
        }
        for (let i = 0; i < order.length; i++) {
          const st = barStart + off + i * strum;
          const remaining = (barStart + 4.0) - st;
          if (remaining <= 0.03) continue;
          const d = Math.max(0.03, Math.min(dur, remaining)) * gate;
          notes.push({ start: st, duration: d, pitch: order[i], velocity: hitVel, drum: null });
        }
      }
      if (focusHere && !pattern.some(([off]) => off >= 3.0)) {
        const extraVel = clamp(baseAcc - 22 + rng.randint(-2, 2), 16, 100);
        for (const p of voicing) {
          notes.push({ start: barStart + 3.5, duration: 0.45 * gate, pitch: p, velocity: extraVel, drum: null });
        }
      }
    }
  }
  return notes;
}

function composePad(cfg, sections, voicings, barChords) {
  const notes = [];
  const allowed = new Set(cfg.sections || ['intro', 'A', 'B', 'C', 'outro']);
  const vel = clamp(cfg.velocity, 20, 110);
  for (const sec of sections) {
    if (!allowed.has(sec.kind)) continue;
    const spans = [];
    let start = 0;
    for (let bi = 1; bi <= sec.bars; bi++) {
      const same = bi < sec.bars && barChords[sec.startBar + bi].symbol === barChords[sec.startBar + start].symbol;
      if (bi === sec.bars || !same) {
        spans.push([start, bi - start]);
        start = bi;
      }
    }
    for (const [b0, length] of spans) {
      const bar = sec.startBar + b0;
      for (const p of voicings[bar]) {
        notes.push({ start: bar * 4.0, duration: length * 4.0, pitch: p, velocity: vel, drum: null });
      }
    }
  }
  return notes;
}

function arpTones(voicing, octaveShift = 12) {
  const tones = voicing.map((q) => q + octaveShift).filter((p) => p <= ARP_RANGE[1]).sort((a, b) => a - b);
  if (tones.length && tones[0] + 12 <= ARP_RANGE[1]) tones.push(tones[0] + 12);
  return tones;
}

function doubleShape(shape) {
  const out = [];
  for (const idx of shape) {
    if (idx === null || idx === undefined) out.push(null, null);
    else out.push(idx, (idx + 1) % 5);
  }
  return out;
}

function mutateShape(shape, rng, c) {
  let out = [...shape];
  if (c <= 0) return out;
  if (rng.random() < 0.55 * c) {
    for (let i = 0; i < out.length; i++) {
      if ((out[i] === null || out[i] === undefined) && rng.random() < 0.55 * c) out[i] = rng.randrange(0, 5);
    }
  }
  if (rng.random() < 0.35 * c && out.length > 2) {
    const k = rng.randint(1, out.length - 1);
    out = out.slice(k).concat(out.slice(0, k));
  }
  return out;
}

function composeArp(cfg, sections, voicings, rng, c = 0, focusHere = false) {
  const notes = [];
  const specs = {};
  for (const [k, v] of Object.entries(cfg.sections || {})) specs[k] = { ...v, shape: [...v.shape] };
  if (focusHere && !('A' in specs) && ('intro' in specs)) specs.A = { ...specs.intro, shape: [...specs.intro.shape] };
  const gate = Number(cfg.gate ?? 0.85);
  const shift = Number(cfg.octave_shift ?? 12);
  for (const sec of sections) {
    const spec = specs[sec.kind];
    if (!spec) continue;
    let step = Number(spec.step);
    let shape = [...spec.shape];
    if (c > 0.0) {
      if (step === 0.5 && sec.kind === 'B' && (focusHere || c > 0.65)) {
        shape = doubleShape(shape);
        step = 0.25;
      }
      shape = mutateShape(shape, rng, c);
    }
    for (let bi = 0; bi < sec.bars; bi++) {
      const bar = sec.startBar + bi;
      const tones = arpTones(voicings[bar], shift);
      if (!tones.length) continue;
      const barStart = bar * 4.0;
      const base = cfg.velocity + (sec.energy - 0.6) * 12.0;
      for (let i = 0; i < shape.length; i++) {
        const idx = shape[i];
        if (idx === null || idx === undefined) continue;
        const off = i * step;
        if (off >= 4.0 - 1e-9) break;
        const p = tones[idx % tones.length];
        const onBeat = Math.abs(off - pyRound(off)) < 1e-9;
        const acc = base + (onBeat ? (cfg.accent ?? 6) : 0);
        const vel = clamp(acc + rng.randint(-3, 3), 20, 110);
        notes.push({ start: barStart + off, duration: step * gate, pitch: p, velocity: vel, drum: null });
      }
    }
  }
  return notes;
}

function bassRoot(chord, low = BASS_LOW) {
  return low + (((chord.rootPc - low) % 12) + 12) % 12;
}

function fifthInterval(chord) {
  return chord.intervals.find((iv) => iv === 6 || iv === 7 || iv === 8) ?? 7;
}

function resolveBassRole(role, root, chord, key, nextRoot) {
  if (role === 'root') return root;
  if (role === 'octave') return root + 12;
  if (role === 'fifth') {
    const iv = fifthInterval(chord);
    let p = root + iv;
    if (p > BASS_HIGH) p = root - (12 - iv);
    if (p < BASS_LOW) p = root + iv;
    return p;
  }
  if (role === 'third') {
    const third = chord.intervals.find((iv) => iv === 3 || iv === 4);
    if (third === undefined) return resolveBassRole('fifth', root, chord, key, nextRoot);
    let p = root + third;
    if (p > BASS_HIGH) p = root - (12 - third);
    if (p < BASS_LOW) p = root + third;
    return p;
  }
  if (role === 'approach') {
    const cands = [];
    for (const d of [-1, 1, -2, 2]) {
      const p = nextRoot + d;
      if (BASS_LOW <= p && p <= BASS_HIGH && theory.isInScale(key, p)
          && !theory.clashes(p, chord) && p !== root) cands.push(p);
    }
    if (cands.length) {
      let best = cands[0];
      for (const p of cands) if (Math.abs(p - root) < Math.abs(best - root)) best = p;
      return best;
    }
    const iv = fifthInterval(chord);
    let p = root + iv;
    if (p > BASS_HIGH) p = root - (12 - iv);
    if (p < BASS_LOW) p = root + iv;
    return p;
  }
  return root;
}

function composeBass(cfg, key, sections, barChords, rng) {
  const notes = [];
  const gate = Number(cfg.gate ?? 0.94);
  const nBars = barChords.length;
  for (const sec of sections) {
    const pattern = cfg.patterns[sec.kind];
    if (!pattern) continue;
    for (let bi = 0; bi < sec.bars; bi++) {
      const bar = sec.startBar + bi;
      const chord = barChords[bar];
      const nextChord = barChords[(bar + 1) % nBars];
      const root = bassRoot(chord);
      const nextRoot = bassRoot(nextChord);
      const barStart = bar * 4.0;
      for (const [off, dur, role] of pattern) {
        const pitch = resolveBassRole(role, root, chord, key, nextRoot);
        let acc = cfg.velocity + (Math.abs(off) < 1e-9 ? (cfg.accent ?? 6) : 0);
        acc += (sec.energy - 0.6) * 10.0;
        if (role === 'approach') acc -= 6.0;
        const vel = clamp(acc + rng.randint(-2, 2), 30, 118);
        const d = Math.max(0.05, Math.min(dur, 4.0 - off)) * gate;
        notes.push({ start: barStart + off, duration: d, pitch, velocity: vel, drum: null });
      }
    }
  }
  return notes;
}

// --- 멜로디 ---------------------------------------------------------------

function isStrong(start) {
  return Math.abs(start - pyRound(start)) < 1e-9 && pyRound(start) % 2 === 0;
}

function chordForOffset(chords4, off) {
  const bar = Math.floor(off / 4.0);
  return chords4[Math.min(Math.max(bar, 0), chords4.length - 1)];
}

function generateMotif(key, chords4, rhythm, rng, center, lo, hi, temp = 0.9, contourAmp = 4.0, leapRelax = 1.0) {
  const notes = [];
  let prev = null;
  const n = rhythm.length;
  for (let i = 0; i < n; i++) {
    const [off, dur] = rhythm[i];
    const chord = chordForOffset(chords4, off);
    const strong = isStrong(off);
    const longNote = dur >= 1.0;
    const isFirst = i === 0;
    const isLast = i === n - 1;

    let cands = theory.allowedMelodyPitches(key, chord, lo, hi, strong);
    if (!cands.length) cands = theory.allowedMelodyPitches(key, chord, Math.max(0, lo - 5), hi + 5, true);
    if (!cands.length) cands = theory.midiPitches(key, lo, hi);

    const arch = Math.sin(Math.PI * (i + 0.5) / Math.max(n, 1));
    let target = center + contourAmp * arch - 2.0;
    if (isLast) target = center - 3.0;

    const scored = [];
    for (const p of cands) {
      const inChord = theory.isChordTone(p, chord);
      let cost = 0.0;
      if (strong) cost += inChord ? 0.0 : 6.0;
      else cost += inChord ? -0.8 : (1.0 + (longNote ? 0.8 : 0.0));
      if (prev !== null) {
        const d = Math.abs(p - prev);
        if (d === 0) cost += 2.4;
        cost += 0.5 * d + 0.05 * d * d;
        if (d > 5) cost += 1.6 * (d - 5) * leapRelax;
        if (d > 12) cost += 4.0 * leapRelax;
      }
      cost += 0.16 * Math.abs(p - target);
      if (isLast) {
        if (inChord) cost -= 2.5;
        if (((p % 12) + 12) % 12 === chord.rootPc) cost -= 0.8;
      }
      if (isFirst) {
        cost += 0.22 * Math.abs(p - center);
        if (inChord) cost -= 1.0;
      }
      scored.push([p, cost]);
    }

    let best = Infinity;
    for (const [, cv] of scored) if (cv < best) best = cv;
    const pool = scored.filter(([, cv]) => cv <= best + (1.6 + 1.2 * temp));
    const weights = pool.map(([, cv]) => Math.exp(-(cv - best) / Math.max(0.18, temp)));
    const p = rng.choices(pool.map(([pp]) => pp), weights);
    notes.push([off, dur, p]);
    prev = p;
  }
  return notes;
}

function snapToChord(pitch, chord, lo, hi) {
  if (theory.isChordTone(pitch, chord)) return pitch;
  const cands = [];
  for (let p = Math.trunc(lo); p <= Math.trunc(hi); p++) {
    if (chord.pcs.includes(((p % 12) + 12) % 12)) cands.push(p);
  }
  if (!cands.length) return pitch;
  let best = cands[0];
  for (const p of cands) {
    const da = Math.abs(p - pitch), db = Math.abs(best - pitch);
    if (da < db || (da === db && p < best)) best = p;
  }
  return best;
}

function adaptSnap(motif, chords4, key, lo, hi) {
  return motif.map(([off, dur, p]) => {
    const chord = chordForOffset(chords4, off);
    let q = p;
    if (isStrong(off) && !theory.isChordTone(q, chord)) q = snapToChord(q, chord, lo, hi);
    else if (!theory.isChordTone(q, chord) && theory.clashes(q, chord)) q = snapToChord(q, chord, lo, hi);
    return [off, dur, q];
  });
}

function transposeInScale(key, pitch, steps, lo, hi) {
  let p = theory.transposeDiatonic(key, pitch, steps);
  let guard = 0;
  while (p > hi && guard++ < 40) p = theory.transposeDiatonic(key, p, -7);
  while (p < lo && guard++ < 80) p = theory.transposeDiatonic(key, p, 7);
  return p;
}

function motifSequence(motif, chords4, key, lo, hi, steps) {
  return motif.map(([off, dur, p]) => {
    let q = transposeInScale(key, p, steps, lo, hi);
    const chord = chordForOffset(chords4, off);
    if (!theory.isChordTone(q, chord) && (isStrong(off) || theory.clashes(q, chord))) q = snapToChord(q, chord, lo, hi);
    return [off, dur, q];
  });
}

function motifOrnament(motif, chords4, key, lo, hi, rng, triplet = false) {
  const base = adaptSnap(motif, chords4, key, lo, hi);
  const idxs = [];
  for (let i = 0; i < base.length; i++) if (base[i][1] >= 1.0) idxs.push(i);
  if (!idxs.length) return base;
  rng.shuffle(idxs);
  const chosen = new Set(idxs.slice(0, triplet ? 3 : 2));
  const out = [];
  for (let i = 0; i < base.length; i++) {
    const [off, dur, p] = base[i];
    if (chosen.has(i)) {
      const chord = chordForOffset(chords4, off);
      if (triplet && dur >= 0.75 && rng.random() < 0.7) {
        const allowed = new Set(theory.allowedMelodyPitches(key, chord, lo, hi, false));
        const dir = rng.choice([1, -1]);
        const q1 = theory.transposeDiatonic(key, p, dir);
        const q2 = theory.transposeDiatonic(key, q1, dir);
        const seq = [p,
          (lo <= q1 && q1 <= hi && allowed.has(q1)) ? q1 : p,
          (lo <= q2 && q2 <= hi && allowed.has(q2)) ? q2 : p];
        for (let j = 0; j < seq.length; j++) out.push([off + dur * j / 3.0, dur / 3.0, seq[j]]);
        continue;
      }
      let neighbour = null;
      for (const st of [rng.choice([1, -1]), -1, 1]) {
        const q = theory.transposeDiatonic(key, p, st);
        if (lo <= q && q <= hi && !theory.clashes(q, chord)) { neighbour = q; break; }
      }
      if (neighbour !== null) {
        out.push([off, dur * 0.5, p]);
        out.push([off + dur * 0.5, dur * 0.5, neighbour]);
        continue;
      }
    }
    out.push([off, dur, p]);
  }
  return out;
}

function motifAnswer(motif, chords4, key, rng, center, lo, hi, temp = 0.9, contourAmp = 4.0, leapRelax = 1.0) {
  const first = adaptSnap(motif.filter((m) => m[0] < 8.0), chords4, key, lo, hi);
  const rhythm2 = motif.filter((m) => m[0] >= 8.0).map(([o, d]) => [o - 8.0, d]);
  if (!rhythm2.length) return adaptSnap(motif, chords4, key, lo, hi);
  const secondCore = generateMotif(key, chords4.slice(2, 4), rhythm2, rng, center, lo, hi, temp, contourAmp, leapRelax);
  const second = secondCore.map(([o, d, p]) => [o + 8.0, d, p]);
  if (first.length && second.length) {
    const lastPitch = first[first.length - 1][2];
    const [o, d, p] = second[0];
    const chord = chordForOffset(chords4, o);
    const cands = theory.allowedMelodyPitches(key, chord, lo, hi, isStrong(o)).filter((q) => Math.abs(q - lastPitch) <= 5);
    if (cands.length) {
      let best = cands[0];
      for (const q of cands) {
        if (Math.abs(q - p) + Math.abs(q - lastPitch) < Math.abs(best - p) + Math.abs(best - lastPitch)) best = q;
      }
      second[0] = [o, d, best];
    }
  }
  return first.concat(second);
}

function mutateRhythm(rhythm, rng, c) {
  if (c < 0.1) return rhythm.map(([o, d]) => [o, d]);
  const rh = rhythm.map(([o, d]) => [o, d]);
  const edits = Math.min(Math.trunc(c * 8), pyRound(c * 0.45 * rh.length));
  for (let e = 0; e < edits; e++) {
    if (!rh.length) break;
    const kind = rng.choice(['shift', 'split', 'syncopate']);
    const i = rng.randrange(0, rh.length);
    const [off, dur] = rh[i];
    const prevEnd = i > 0 ? rh[i - 1][0] + rh[i - 1][1] : 0.0;
    const nextOff = i + 1 < rh.length ? rh[i + 1][0] : 16.0;
    const barEnd = (Math.floor(off / 4) + 1) * 4.0;
    if (kind === 'shift') {
      const delta = rng.choice([-0.25, 0.25]);
      const noff = off + delta;
      if (noff >= prevEnd - 1e-9 && noff >= 0 && noff + dur <= Math.min(nextOff, barEnd) + 1e-9
          && Math.floor(noff / 4) === Math.floor((noff + dur - 1e-9) / 4)) {
        rh[i][0] = noff;
      }
    } else if (kind === 'split') {
      if (dur >= 0.5) {
        const half = pyRound(dur / 2.0 * 4.0) / 4.0;
        if (half >= 0.25 && dur - half >= 0.25) {
          rh[i][1] = half;
          rh.splice(i + 1, 0, [off + half, dur - half]);
        }
      }
    } else if (kind === 'syncopate' && i + 1 < rh.length) {
      const noff = rh[i + 1][0] - 0.25;
      const ndur = rh[i + 1][1];
      if (noff >= off + dur - 1e-9 && noff >= prevEnd
          && Math.floor(noff / 4) === Math.floor((noff + ndur - 1e-9) / 4)) {
        rh[i + 1][0] = noff;
      }
    }
  }
  rh.sort((a, b) => a[0] - b[0]);
  const cleaned = [];
  for (let j = 0; j < rh.length; j++) {
    const [o, d0] = rh[j];
    if (o < -1e-9) continue;
    const barEnd = (Math.floor(o / 4) + 1) * 4.0;
    const nxt = j + 1 < rh.length ? rh[j + 1][0] : 16.0;
    const d = Math.min(d0, barEnd - o, nxt - o);
    if (d >= 0.25 - 1e-9) cleaned.push([Math.round(o * 1e4) / 1e4, Math.round(d * 1e4) / 1e4]);
  }
  return cleaned;
}

function chooseVariation(motif, chords4, key, rng, center, lo, hi, c, lowOpts, highOpts,
                         focusMelody, temp, contourAmp, leapRelax) {
  let kind;
  if (c <= 0.15 && !focusMelody) kind = lowOpts[0];
  else if (c < 0.6 && !focusMelody) {
    const options = [...lowOpts, ...highOpts.slice(0, 2).filter((k) => !lowOpts.includes(k))];
    kind = rng.choice(options);
  } else kind = rng.choice(highOpts);
  if (kind === 'repeat') return adaptSnap(motif, chords4, key, lo, hi);
  if (kind === 'answer') return motifAnswer(motif, chords4, key, rng, center, lo, hi, temp, contourAmp, leapRelax);
  if (kind === 'sequence_up') return motifSequence(motif, chords4, key, lo, hi, rng.choice([1, 1, 2]));
  if (kind === 'sequence_down') return motifSequence(motif, chords4, key, lo, hi, rng.choice([-1, -2]));
  if (kind === 'ornament') return motifOrnament(motif, chords4, key, lo, hi, rng, false);
  if (kind === 'ornament_triplet') return motifOrnament(motif, chords4, key, lo, hi, rng, true);
  return adaptSnap(motif, chords4, key, lo, hi);
}

function composeMelody(cfg, key, sections, barChords, seed, creativity = 50, focusMelody = false) {
  const notes = [];
  const center = Number(cfg.center);
  const lo = Number(cfg.range[0]);
  const hi = Number(cfg.range[1]);
  const rhythms = cfg.rhythms;
  const gate = Number(cfg.gate ?? 0.92);
  const c = Math.max(0, Math.min(1, creativity / 100.0));
  const temp = 0.25 + 0.9 * c;
  const contourAmp = 4.0 + 4.5 * c;
  const leapRelax = 1.0 - 0.5 * c;

  for (const sec of sections) {
    if (!['A', 'B', 'C'].includes(sec.kind)) continue;
    const rng = rngFor(seed, `melody:${sec.kind}:${sec.occurrence}`);
    const pool = rhythms[sec.kind];
    let phrases = [];
    if (sec.kind === 'A') {
      const baseRhythm = sec.occurrence < 2 ? pool[0] : pool[sec.occurrence % pool.length];
      const rhythm = mutateRhythm(baseRhythm, rng, c);
      const c0 = barChords.slice(sec.startBar, sec.startBar + 4);
      const c1 = barChords.slice(sec.startBar + 4, sec.startBar + 8);
      const motif = generateMotif(key, c0, rhythm, rng, center, lo, hi, temp, contourAmp, leapRelax);
      let phr0, phr1;
      if (sec.occurrence === 0) {
        if (focusMelody || rng.random() < 0.25 * c) phr0 = motifOrnament(motif, c0, key, lo, hi, rng, rng.random() < 0.4 * c);
        else phr0 = adaptSnap(motif, c0, key, lo, hi);
        phr1 = chooseVariation(motif, c1, key, rng, center, lo, hi, c,
          ['answer'],
          ['answer', 'repeat', 'sequence_up', 'ornament', 'ornament_triplet'],
          focusMelody, temp, contourAmp, leapRelax);
      } else {
        phr0 = motifOrnament(motif, c0, key, lo, hi, rng, c > 0.55 && rng.random() < 0.6);
        phr1 = chooseVariation(motif, c1, key, rng, center, lo, hi, c,
          ['sequence_up'],
          ['sequence_up', 'sequence_down', 'answer', 'ornament', 'ornament_triplet'],
          focusMelody, temp, contourAmp, leapRelax);
      }
      phrases = [[0.0, phr0], [4.0, phr1]];
    } else if (sec.kind === 'B') {
      const baseRhythm = pool[sec.occurrence % pool.length];
      const rhythm = mutateRhythm(baseRhythm, rng, c);
      const c0 = barChords.slice(sec.startBar, sec.startBar + 4);
      const c1 = barChords.slice(sec.startBar + 4, sec.startBar + 8);
      const motif = generateMotif(key, c0, rhythm, rng, center + 2.0, lo, hi, temp, contourAmp, leapRelax);
      let phr0;
      if (focusMelody || rng.random() < 0.3 * c) phr0 = motifOrnament(motif, c0, key, lo, hi, rng, c > 0.55 && rng.random() < 0.5);
      else phr0 = adaptSnap(motif, c0, key, lo, hi);
      const phr1 = chooseVariation(motif, c1, key, rng, center + 2.0, lo, hi, c,
        ['repeat'],
        ['ornament', 'ornament_triplet', 'sequence_up', 'sequence_down', 'answer'],
        focusMelody, temp, contourAmp, leapRelax);
      phrases = [[0.0, phr0], [4.0, phr1]];
    } else {
      const rhythm = mutateRhythm(pool[0], rng, c);
      const nPhr = Math.max(1, Math.floor(sec.bars / 4));
      for (let ph = 0; ph < nPhr; ph++) {
        const cPh = barChords.slice(sec.startBar + ph * 4, sec.startBar + ph * 4 + 4);
        const motif = generateMotif(key, cPh, rhythm, rng, center - 1.0, lo, hi, temp, contourAmp, leapRelax);
        let phr;
        if (ph === 0) {
          if (c >= 0.5) phr = motifOrnament(motif, cPh, key, lo, hi, rng, c > 0.75);
          else phr = adaptSnap(motif, cPh, key, lo, hi);
        } else {
          phr = chooseVariation(motif, cPh, key, rng, center - 1.0, lo, hi, c,
            ['answer'], ['answer', 'ornament', 'sequence_up'],
            focusMelody, temp, contourAmp, leapRelax);
        }
        phrases.push([ph * 4, phr]);
      }
    }

    const baseVel = cfg.velocity + (sec.energy - 0.6) * 14.0;
    for (const [barOffset, phrase] of phrases) {
      for (const [off, dur, pitchIn] of phrase) {
        const absBeat = sec.startBar * 4.0 + barOffset * 4.0 + off;
        const barIdx = Math.floor(absBeat / 4.0);
        const barEnd = (barIdx + 1) * 4.0;
        const d = Math.min(dur, barEnd - absBeat);
        if (d <= 0.05) continue;
        let p = pitchIn;
        const chord = barChords[Math.min(barIdx, barChords.length - 1)];
        if (isStrong(absBeat) && !theory.isChordTone(p, chord)) p = snapToChord(p, chord, lo, hi);
        else if (!theory.isChordTone(p, chord) && theory.clashes(p, chord)) p = snapToChord(p, chord, lo, hi);
        const acc = baseVel + (Math.abs(off) < 1e-9 ? 6 : 0);
        const vel = clamp(acc + rng.randint(-4, 4), 30, 114);
        notes.push({ start: absBeat, duration: d * gate, pitch: p, velocity: vel, drum: null });
      }
    }
  }
  return notes;
}

// --- 드럼 -----------------------------------------------------------------

function fillNotes(style, barBeat, sec, strength = 1.0) {
  const out = [];
  if (style === 'citypop' || style === 'synthwave') {
    const steps = [['tom', 0.55], ['tom', 0.65], ['snare', 0.55], ['snare', 0.72]];
    for (let i = 0; i < steps.length; i++) {
      const [layer, mult] = steps[i];
      const vel = clamp((100 * mult + sec.energy * 8) * strength, 20, 120);
      out.push({ start: barBeat + 3.0 + i * 0.25, duration: 0.25, pitch: GM_DRUM[layer], velocity: vel, drum: layer });
    }
  } else if (style === 'lofi') {
    const mults = [0.30, 0.42];
    for (let i = 0; i < mults.length; i++) {
      const vel = clamp(92 * mults[i] * strength, 12, 80);
      out.push({ start: barBeat + 3.5 + i * 0.25, duration: 0.25, pitch: GM_DRUM.snare, velocity: vel, drum: 'snare' });
    }
  } else if (style === 'jazz') {
    const steps = [['snare', 0.42], ['tom', 0.50], ['snare', 0.58]];
    for (let i = 0; i < steps.length; i++) {
      const [layer, mult] = steps[i];
      const vel = clamp((84 * mult + sec.energy * 6) * strength, 12, 100);
      out.push({ start: barBeat + 3.25 + i * 0.25, duration: 0.25, pitch: GM_DRUM[layer], velocity: vel, drum: layer });
    }
  } else if (style === 'edm') {
    for (let i = 0; i < 8; i++) {
      const vel = clamp((50 + i * 7 + sec.energy * 12) * strength, 20, 122);
      out.push({ start: barBeat + 2.0 + i * 0.25, duration: 0.25, pitch: GM_DRUM.snare, velocity: vel, drum: 'snare' });
    }
  } else if (style === 'phonk') {
    for (let i = 0; i < 4; i++) {
      const vel = clamp((70 + i * 9 + sec.energy * 8) * strength, 24, 118);
      out.push({ start: barBeat + 3.0 + i * 0.25, duration: 0.25, pitch: GM_DRUM.snare, velocity: vel, drum: 'snare' });
    }
    out.push({ start: barBeat + 3.0, duration: 0.25, pitch: GM_DRUM.cowbell, velocity: clamp(74 * strength, 20, 110), drum: 'cowbell' });
  }
  return out;
}

function composeDrums(cfg, sections, seed, c = 0, focusHere = false) {
  const notes = [];
  const patterns = cfg.patterns;
  const baseVel = cfg.velocities;
  const fills = cfg.fills;
  const rng = rngFor(seed, 'drums:variation');
  const ghostLayers = ['snare', 'hat', 'shaker', 'rim'];

  for (let idx = 0; idx < sections.length; idx++) {
    const sec = sections[idx];
    const patSrc = patterns[sec.kind];
    if (!patSrc) continue;
    const pat = {};
    for (const [layer, steps] of Object.entries(patSrc)) pat[layer] = steps.split('');
    if (c > 0.0) {
      for (const layer of Object.keys(pat)) {
        if (!ghostLayers.includes(layer)) continue;
        for (let slot = 0; slot < 16; slot++) {
          if (pat[layer][slot] === '.' && rng.random() < 0.07 * c) pat[layer][slot] = 'o';
        }
      }
    }
    const breakdown = (c >= 0.7 && sec.kind === 'B' && sec.occurrence >= 1);

    for (let bi = 0; bi < sec.bars; bi++) {
      const barBeat = (sec.startBar + bi) * 4.0;
      const inBreak = breakdown && bi < 2;
      for (const [layer, steps] of Object.entries(pat)) {
        if (inBreak && ['kick', 'snare', 'clap'].includes(layer)) continue;
        if (steps.length !== 16) throw new Error(`드럼 패턴 길이가 16이 아닙니다: ${sec.kind}/${layer} = ${steps.length}`);
        const bv = Number(baseVel[layer] ?? 80);
        for (let i = 0; i < steps.length; i++) {
          const ch = steps[i];
          if (ch === '.') continue;
          if (!(ch in STEP_VEL)) throw new Error(`드럼 패턴 문자를 알 수 없습니다: ${ch}`);
          const vel = clamp(bv * STEP_VEL[ch] * (0.8 + 0.2 * sec.energy), 12, 127);
          notes.push({ start: barBeat + i * 0.25, duration: 0.25, pitch: GM_DRUM[layer], velocity: vel, drum: layer });
        }
      }
      if (focusHere && ['A', 'B'].includes(sec.kind)) {
        const ghostLayer = ('hat' in pat) ? 'hat' : (('shaker' in pat) ? 'shaker' : (('ride' in pat) ? 'ride' : null));
        if (ghostLayer) {
          const bv = Number(baseVel[ghostLayer] ?? 60);
          for (const slot of [1, 3, 5, 7, 9, 11, 13, 15]) {
            if (pat[ghostLayer][slot] === '.') {
              const vel = clamp(bv * 0.32 * (0.8 + 0.2 * sec.energy), 10, 80);
              notes.push({ start: barBeat + slot * 0.25, duration: 0.25, pitch: GM_DRUM[ghostLayer], velocity: vel, drum: ghostLayer });
            }
          }
        }
      }
      if (cfg.crash && bi === 0 && idx > 0 && ['A', 'B'].includes(sec.kind)) {
        const prevKind = sections[idx - 1].kind;
        if (sec.kind === 'B' || ['intro', 'C'].includes(prevKind)) {
          const v = sec.kind === 'B' ? 84 : 68;
          notes.push({ start: barBeat, duration: 1.0, pitch: GM_DRUM.crash, velocity: v, drum: 'crash' });
        }
      }
    }
    if (fills && idx + 1 < sections.length) {
      const nextKind = sections[idx + 1].kind;
      let fillHere = ['A', 'B'].includes(nextKind);
      if (c >= 0.6 && nextKind !== 'outro') fillHere = true;
      if (focusHere && nextKind !== 'outro') fillHere = true;
      if (fillHere) {
        const lastBarBeat = (sec.startBar + sec.bars - 1) * 4.0;
        notes.push(...fillNotes(fills, lastBarBeat, sec, 1.0));
      }
    }
    if (fills && c >= 0.75 && sec.bars >= 8 && ['A', 'B'].includes(sec.kind)) {
      const midBarBeat = (sec.startBar + 3) * 4.0;
      notes.push(...fillNotes(fills, midBarBeat, sec, 0.55));
    }
  }
  return notes;
}

// --- 조립 -----------------------------------------------------------------

function applySwing(tracks, swing) {
  if (!swing) return;
  for (const tr of tracks) {
    for (const ev of tr.notes) {
      const frac = ev.start - Math.floor(ev.start);
      if (Math.abs(frac - 0.5) < 1e-6) ev.start = round6(ev.start + swing);
    }
  }
}

function focusTargetIndices(tracks, focusNorm) {
  const idxs = new Set();
  for (let i = 0; i < tracks.length; i++) {
    const t = tracks[i];
    let hit = false;
    for (const f of focusNorm) {
      if (f === 'drums' && t.role === 'drums') hit = true;
      else if (f === 'bass' && t.role === 'bass') hit = true;
      else if (f === 'chords' && t.role === 'chords') hit = true;
      else if (f === 'arp' && t.role === 'arp') hit = true;
      else if (f === 'pad' && t.role === 'pad') hit = true;
      else if (f === 'melody' && t.role === 'melody') hit = true;
      else if (f === 'piano' && (t.instrument === 'epiano' || t.instrument === 'lead_piano')) hit = true;
      else if (f === 'guitar' && t.instrument === 'guitar_pluck') hit = true;
    }
    if (hit) idxs.add(i);
  }
  return idxs;
}

/**
 * 곡 하나를 구성한다(오디오 합성 전). 모든 파트가 여기서 음표 목록으로 나온다.
 * 같은 인자 → 같은 곡(결정적).
 */
export function compose(opts = {}) {
  const {
    genre, seed = 1, key: keyName = null, bpm = null, length = 120.0,
    creativity = 50, swing = null, partsOff = [], reverbScale = 1.0, delayScale = 1.0,
    brightness = 0.0, sectionsSpec = null, focus = null,
  } = opts;

  if (!(genre in GENRES)) throw new Error(`알 수 없는 장르: ${genre} (가능: ${Object.keys(GENRES).join(', ')})`);
  const cfg = GENRES[genre];
  const key = theory.parseKey(keyName || cfg.default_key);
  const tempo = Number(bpm || cfg.default_bpm);
  if (tempo < 30 || tempo > 220) throw new Error(`템포는 30~220 BPM 사이여야 합니다: ${tempo}`);
  const seedInt = Math.trunc(seed);
  const creat = Math.trunc(Math.max(0, Math.min(100, Math.trunc(creativity))));
  const c = creat / 100.0;
  const focusNorm = normalizeFocus(focus);
  const disabled = new Set(partsOff || []);
  const unknownParts = [...disabled].filter((p) => !PART_NAMES.includes(p));
  if (unknownParts.length) throw new Error(`끄는 악기 이름을 알 수 없습니다: ${unknownParts.join(', ')}`);
  const enabledParts = cfg.parts.filter((p) => !disabled.has(p));

  // --- 구조
  let sections, totalBars;
  if (sectionsSpec) {
    const kinds = parseSectionsSpec(sectionsSpec);
    [sections, totalBars] = planCustomStructure(kinds);
  } else {
    const targetBars = Number(length) * tempo / 240.0;
    const rngStruct = rngFor(seedInt, 'structure');
    let extraIntro = false, extraOutro = false, bridgeBars = 4;
    if (c >= 0.7) {
      extraIntro = rngStruct.random() < (c - 0.6) * 1.2;
      extraOutro = rngStruct.random() < (c - 0.6) * 1.2;
    }
    if (c >= 0.85 && rngStruct.random() < 0.6) bridgeBars = 8;
    [sections, totalBars] = planStructure(targetBars, extraIntro, extraOutro, bridgeBars);
  }

  // --- 코드 진행
  const rngChords = rngFor(seedInt, 'chords');
  const [barChords, chordInfo] = buildBarChordsCreative(key, sections, cfg, rngChords, c);
  const voicings = buildVoicings(barChords, rngFor(seedInt, 'voicing'),
    Number(cfg.chords.voicing[0]), Number(cfg.chords.voicing[1]));

  // --- 파트별 음표
  const tracks = [];
  let channel = 0;
  const nextChannel = () => {
    while (channel === 9) channel += 1;
    const ch = channel;
    channel += 1;
    return ch;
  };
  const makeTrack = (pcfg, part, notes) => {
    let ch, program;
    if (part === 'drums') { ch = 9; program = 0; } else { ch = nextChannel(); program = Math.trunc(pcfg.program ?? 0); }
    notes.sort((a, b) => (a.start - b.start) || (a.pitch - b.pitch));
    return {
      name: pcfg.track, program, channel: ch, instrument: pcfg.instrument ?? '',
      role: part, notes,
      gain: Number(pcfg.gain ?? 0.5), pan: Number(pcfg.pan ?? 0.0),
      reverb: Math.max(0.0, Math.min(1.0, Number(pcfg.reverb ?? 0.0) * Number(reverbScale))),
      delay: Math.max(0.0, Math.min(1.0, Number(pcfg.delay ?? 0.0) * Number(delayScale))),
      delayBeats: Number(pcfg.delay_beats ?? 1.0),
      lowpass: pcfg.lowpass ?? null, highpass: pcfg.highpass ?? null,
    };
  };

  for (const part of enabledParts) {
    const pcfg = cfg[part];
    if (!pcfg) continue;
    const rng = rngFor(seedInt, `part:${part}`);
    const instrument = pcfg.instrument ?? '';
    let notes = [];
    let focusHere = false;
    if (part === 'melody') {
      focusHere = focusNorm.includes('melody') || (focusNorm.includes('piano') && instrument === 'lead_piano');
      notes = composeMelody(pcfg, key, sections, barChords, seedInt, creat, focusHere);
    } else if (part === 'chords') {
      focusHere = focusNorm.includes('chords') || (focusNorm.includes('piano') && ['epiano', 'lead_piano'].includes(instrument));
      notes = composeChords(pcfg, sections, voicings, rng, c, focusHere);
    } else if (part === 'pad') {
      notes = composePad(pcfg, sections, voicings, barChords);
    } else if (part === 'arp') {
      focusHere = focusNorm.includes('arp') || (focusNorm.includes('guitar') && instrument === 'guitar_pluck');
      notes = composeArp(pcfg, sections, voicings, rng, c, focusHere);
    } else if (part === 'bass') {
      notes = composeBass(pcfg, key, sections, barChords, rng);
    } else if (part === 'drums') {
      focusHere = focusNorm.includes('drums');
      notes = composeDrums(pcfg, sections, seedInt, c, focusHere);
    }
    if (notes.length) tracks.push(makeTrack(pcfg, part, notes));
  }

  // --- 기타 강조: 기타 트랙이 없는 장르면 기타 아르페지오 트랙을 새로 넣는다
  const hasGuitar = enabledParts.some((p) => ['chords', 'arp', 'melody', 'pad'].includes(p)
    && (cfg[p]?.instrument === 'guitar_pluck'));
  if (focusNorm.includes('guitar') && !hasGuitar) {
    const gcfg = {
      instrument: 'guitar_pluck', program: 25, track: 'Guitar',
      velocity: 62, accent: 8, gate: 0.85, octave_shift: 12,
      gain: 0.50, pan: 0.25, reverb: 0.30, delay: 0.12, delay_beats: 0.75,
      sections: {
        intro: { step: 0.5, shape: [0, null, 1, 2, null, 3, 2, null] },
        A: { step: 0.5, shape: [0, null, 1, 2, null, 3, 2, null] },
        B: { step: 0.25, shape: [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, null] },
        C: { step: 0.5, shape: [0, null, 2, 1, null, 3, 2, null] },
        outro: { step: 0.5, shape: [0, null, 1, 2, null, 3, 2, null] },
      },
    };
    const gNotes = composeArp(gcfg, sections, voicings, rngFor(seedInt, 'part:guitar_focus'), c, true);
    if (gNotes.length) tracks.push(makeTrack(gcfg, 'arp', gNotes));
  }

  // --- 스윙
  const genreSwing = Number(cfg.swing ?? 0.0);
  let effectiveSwing;
  if (swing !== null && swing !== undefined) effectiveSwing = Math.max(0.0, Math.min(0.30, Number(swing)));
  else effectiveSwing = genreSwing * (0.6 + 0.8 * c);
  effectiveSwing = Math.round(effectiveSwing * 1e4) / 1e4;
  applySwing(tracks, effectiveSwing);

  // --- 악기 강조
  const focusTargets = focusNorm.length ? focusTargetIndices(tracks, focusNorm) : new Set();
  if (focusTargets.size) {
    tracks.forEach((tr, i) => { tr.gain *= focusTargets.has(i) ? FOCUS_BOOST : FOCUS_DIM; });
  }

  const markers = sections.map((sec) => [sec.startBar * 4.0, sec.label]);
  const title = `${cfg.title} · ${theory.label(key)} · ${formatNum(tempo)} BPM · seed ${seedInt}`;
  const meta = {
    creativity: creat,
    swing: effectiveSwing,
    swingRequested: swing,
    focus: focusNorm,
    focusTracks: tracks.filter((_, i) => focusTargets.has(i)).map((t) => t.name),
    disabledParts: [...disabled].sort(),
    reverbScale: Number(reverbScale),
    delayScale: Number(delayScale),
    brightness: Number(brightness),
    sectionsSpec,
    chordProgressions: chordInfo,
    notesSummary: Object.fromEntries(tracks.map((t) => [t.name, t.notes.length])),
  };

  return {
    title, genre, key, bpm: tempo, seed: seedInt, bars: totalBars,
    targetLength: Number(length), sections, barChords, tracks, genreCfg: cfg, markers, meta,
  };
}

function formatNum(v) {
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 100) / 100);
}

/** 만들어진 곡이 조화 기준을 지켰는지 숫자로 점검한다. */
export function validateSong(song) {
  const key = song.key;
  const chords = song.barChords;
  const out = { tracks: {}, checks: {} };
  let melodyTotal = 0, melodyScale = 0, melodyStrongTotal = 0, melodyStrongOk = 0, melodyClash = 0;
  let accTotal = 0, accOk = 0;
  let bassTotal = 0, bassOk = 0, bassStrongTotal = 0, bassStrongOk = 0;

  const drums = song.tracks.find((t) => t.role === 'drums') || null;
  const bass = song.tracks.find((t) => t.role === 'bass') || null;
  const barOf = (beat) => Math.min(Math.floor((beat + 1e-6) / 4.0), chords.length - 1);

  for (const tr of song.tracks) {
    const pitches = tr.notes.map((e) => e.pitch);
    out.tracks[tr.name] = {
      role: tr.role, instrument: tr.instrument, notes: tr.notes.length,
      channel: tr.channel, program: tr.program,
      minPitch: Math.min(...pitches), maxPitch: Math.max(...pitches),
      gain: Math.round(tr.gain * 1e4) / 1e4,
    };
    if (tr.role === 'melody') {
      for (const e of tr.notes) {
        const chord = chords[barOf(e.start)];
        melodyTotal++;
        if (theory.isInScale(key, e.pitch)) melodyScale++;
        if (theory.clashes(e.pitch, chord)) melodyClash++;
        if (isStrong(e.start)) {
          melodyStrongTotal++;
          if (theory.isChordTone(e.pitch, chord)) melodyStrongOk++;
        }
      }
    } else if (['chords', 'pad', 'arp'].includes(tr.role)) {
      for (const e of tr.notes) {
        const chord = chords[barOf(e.start)];
        accTotal++;
        if (theory.isChordTone(e.pitch, chord)) accOk++;
      }
    } else if (tr.role === 'bass') {
      for (const e of tr.notes) {
        const chord = chords[barOf(e.start)];
        bassTotal++;
        if (theory.isInScale(key, e.pitch) && !theory.clashes(e.pitch, chord)) bassOk++;
        if (isStrong(e.start)) {
          bassStrongTotal++;
          if (theory.isChordTone(e.pitch, chord)) bassStrongOk++;
        }
      }
    }
  }

  let kickTotal = 0, kickOk = 0;
  if (drums && bass) {
    const bassStarts = bass.notes.map((e) => e.start);
    for (const kb of drums.notes) {
      if (kb.drum !== 'kick' && kb.drum !== 'pulse') continue;
      kickTotal++;
      if (bassStarts.some((bs) => Math.abs(bs - kb.start) < 0.02)) kickOk++;
    }
  }

  const rangeIssues = [];
  for (const tr of song.tracks) {
    if (!tr.notes.length) continue;
    const lo = Math.min(...tr.notes.map((e) => e.pitch));
    const hi = Math.max(...tr.notes.map((e) => e.pitch));
    if (tr.role === 'bass') {
      if (lo < BASS_LOW || hi > BASS_OCTAVE_HIGH) rangeIssues.push(`${tr.name}: ${lo}~${hi}`);
    } else if (['chords', 'pad'].includes(tr.role)) {
      if (lo < CHORD_RANGE[0] || hi > CHORD_RANGE[1]) rangeIssues.push(`${tr.name}: ${lo}~${hi}`);
    } else if (tr.role === 'arp') {
      if (lo < CHORD_RANGE[0] || hi > ARP_RANGE[1]) rangeIssues.push(`${tr.name}: ${lo}~${hi}`);
    } else if (tr.role === 'melody') {
      if (lo < 60 || hi > MELODY_RANGE[1]) rangeIssues.push(`${tr.name}: ${lo}~${hi}`);
    }
  }

  const pct = (a, b) => (b ? Math.round(1000 * a / b) / 10 : null);
  out.checks = {
    melodyScalePct: pct(melodyScale, melodyTotal),
    melodyStrongChordPct: pct(melodyStrongOk, melodyStrongTotal),
    melodyMinor2ClashCount: melodyTotal ? melodyClash : null,
    accompanimentChordTonePct: pct(accOk, accTotal),
    bassConsonancePct: pct(bassOk, bassTotal),
    bassStrongChordPct: pct(bassStrongOk, bassStrongTotal),
    kickBassAlignedPct: (drums && bass) ? pct(kickOk, kickTotal) : null,
    kickCount: kickTotal,
    rangeIssues,
    rangeOk: rangeIssues.length === 0,
    swing: song.meta.swing,
    creativity: song.meta.creativity,
  };
  return out;
}

// ---------------------------------------------------------------------------
// 4) 악기 합성 — 음 하나를 샘플 배열로
// ---------------------------------------------------------------------------

export function midiToHz(midi) {
  return 440.0 * Math.pow(2.0, (Number(midi) - 69.0) / 12.0);
}

function finishFade(x, fadeMs = 4.0) {
  const n = x.length;
  const f = Math.min(n, Math.max(1, Math.trunc(SR * fadeMs / 1000)));
  for (let i = 0; i < f; i++) x[n - f + i] *= 1.0 - i / f;
  return x;
}

/**
 * 악기 음 하나. 반환: { left, right } (모노 악기는 right = left, 같은 배열)
 */
export function renderInstrument(name, pitch, durSec, vel01) {
  const fn = INSTRUMENTS[name];
  if (!fn) throw new Error(`악기 이름을 알 수 없습니다: ${name}`);
  return fn(midiToHz(pitch), Math.max(0.03, durSec), Math.max(0.05, Math.min(1.2, vel01)));
}

const INSTRUMENTS = {
  epiano(freq, dur, v) {
    const rel = 0.30, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR, w = w0 * t;
      const i1 = 1.05 * v * Math.exp(-t / 0.45) + 0.16;
      const i2 = 0.30 * v * Math.exp(-t / 0.18);
      const body = Math.sin(w + i1 * Math.sin(w) + i2 * Math.sin(2.0 * w));
      const tine = 0.09 * v * Math.exp(-t / 0.035) * Math.sin(5.0 * w);
      let env = (1.0 - Math.exp(-t / 0.004)) * (0.30 + 0.70 * Math.exp(-t / 1.1));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.09);
      const trem = 1.0 + 0.05 * Math.sin(2.0 * Math.PI * 4.2 * t + freq * 0.03);
      out[i] = (body * 0.85 + tine) * env * trem * (0.26 * v);
    }
    finishFade(out);
    return { left: out, right: out };
  },

  pad_warm(freq, dur, v) {
    const attack = 0.55, release = 1.6, n = Math.trunc((dur + release) * SR);
    const left = new Float32Array(n), right = new Float32Array(n);
    const detunes = [[-3.5, 3.0], [-2.5, 4.5]];
    for (let ch = 0; ch < 2; ch++) {
      const out = ch === 0 ? left : right;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        let env = Math.pow(Math.max(0, Math.min(1, t / attack)), 1.4);
        if (t > dur) {
          const pos = Math.max(0, Math.min(1, (t - dur) / release));
          env *= Math.pow(0.5 * (1.0 + Math.cos(Math.PI * pos)), 1.2);
        }
        let sig = 0;
        for (const dc of detunes[ch]) {
          const f = freq * Math.pow(2.0, dc / 1200.0);
          const phase = 2.0 * Math.PI * f * t + 0.35 * Math.sin(2.0 * Math.PI * 0.17 * t + freq * 0.05 + ch);
          for (let k = 1; k <= 6; k++) {
            if (k * f > 0.42 * SR) break;
            sig += (1.0 / Math.pow(k, 1.7)) * Math.sin(k * phase + 0.3 * k * ch);
          }
        }
        const lfo = 1.0 + 0.07 * Math.sin(2.0 * Math.PI * 0.11 * t + ch * 1.9 + freq * 0.01);
        out[i] = sig * env * lfo * (0.20 * v);
      }
      finishFade(out);
    }
    return { left, right };
  },

  bass_round(freq, dur, v) {
    const rel = 0.10, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR, w = w0 * t;
      const wave = Math.sin(w) + 0.28 * Math.sin(2.0 * w) + 0.10 * Math.sin(3.0 * w);
      let env = (1.0 - Math.exp(-t / 0.006)) * (0.72 + 0.28 * Math.exp(-t / 0.35));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.035);
      out[i] = wave * env * 0.42 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  bass_finger(freq, dur, v) {
    const rel = 0.06, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR, w = w0 * t;
      let bright = 0;
      for (let k = 1; k <= 8; k++) {
        if (k * freq > 0.42 * SR) break;
        bright += (1.0 / Math.pow(k, 1.2)) * Math.exp(-t * (1.6 + 0.9 * k)) * Math.sin(k * w);
      }
      const body = 0.75 * Math.sin(w) + 0.30 * Math.sin(2.0 * w);
      let env = (1.0 - Math.exp(-t / 0.004)) * (0.68 + 0.32 * Math.exp(-t / 0.5));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.025);
      out[i] = (0.60 * body + 1.35 * bright) * env * 0.26 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  bass_sub(freq, dur, v) {
    const attack = 0.25, release = 0.8, n = Math.trunc((dur + release) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR, w = w0 * t;
      let env = Math.pow(Math.max(0, Math.min(1, t / attack)), 1.3);
      if (t > dur) {
        const pos = Math.max(0, Math.min(1, (t - dur) / release));
        env *= 0.5 * (1.0 + Math.cos(Math.PI * pos));
      }
      const wave = Math.sin(w) + 0.12 * Math.sin(2.0 * w);
      out[i] = wave * env * 0.40 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  lead_soft(freq, dur, v) {
    const rel = 0.22, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vib = 0.10 * Math.max(0, Math.min(1, (t - 0.18) / 0.35));
      const phase = 2.0 * Math.PI * freq * t + vib * Math.sin(2.0 * Math.PI * 4.8 * t);
      const wave = 0.78 * Math.sin(phase) + 0.20 * Math.sin(2.0 * phase) + 0.07 * Math.sin(3.0 * phase);
      let env = (1.0 - Math.exp(-t / 0.04)) * (0.82 + 0.18 * Math.exp(-t / 0.8));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.09);
      out[i] = wave * env * 0.91 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  lead_piano(freq, dur, v) {
    const rel = 1.1, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const amps = [1.0, 0.48, 0.26, 0.14, 0.08, 0.045];
    const decays = [0.85, 1.3, 1.8, 2.4, 3.2, 3.8];
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let sig = 0;
      for (let k = 1; k <= 6; k++) {
        if (k * freq > 0.42 * SR) break;
        sig += amps[k - 1] * Math.exp(-t * (0.55 + decays[k - 1] * 0.55)) * Math.sin(k * w0 * t + 0.15 * k);
      }
      let env = 1.0 - Math.exp(-t / 0.005);
      if (t > dur) env *= Math.exp(-(t - dur) / 0.45);
      out[i] = sig * env * 0.50 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  pluck_soft(freq, dur, v) {
    const rel = 0.8, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    const harms = [[1, 1.0, 1.0], [2, 0.25, 0.4], [3, 0.10, 0.22], [4, 0.05, 0.14], [5, 0.03, 0.10]];
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let sig = 0;
      for (const [k, amp, tau] of harms) sig += amp * Math.exp(-t / tau) * Math.sin(k * w0 * t);
      let env = 1.0 - Math.exp(-t / 0.003);
      if (t > dur) {
        const pos = Math.max(0, Math.min(1, (t - dur) / rel));
        env *= 0.5 * (1.0 + Math.cos(Math.PI * pos));
      }
      out[i] = sig * env * 0.80 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  guitar_pluck(freq, dur, v) {
    const rel = 0.15, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let sig = 0;
      for (let k = 1; k <= 7; k++) {
        if (k * freq > 0.42 * SR) break;
        sig += (1.0 / Math.pow(k, 1.15)) * Math.exp(-t * (1.4 + 0.5 * k)) * Math.sin(k * w0 * t);
      }
      let env = (1.0 - Math.exp(-t / 0.0025)) * (0.35 + 0.65 * Math.exp(-t / 0.7));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.04);
      out[i] = sig * env * 0.48 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  lead_synth(freq, dur, v) {
    const rel = 0.16, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vib = 0.06 * Math.max(0, Math.min(1, (t - 0.22) / 0.3));
      const phase = 2.0 * Math.PI * freq * t + vib * Math.sin(2.0 * Math.PI * 5.2 * t);
      let sig = 0;
      for (let k = 1; k <= 8; k++) {
        if (k * freq > 0.42 * SR) break;
        const amp = (1.0 / Math.pow(k, 1.1)) * (0.35 + 0.65 * Math.exp(-t * (0.9 + 0.35 * k)));
        sig += amp * Math.sin(k * phase);
      }
      sig += 0.5 * Math.sin(phase);
      let env = (1.0 - Math.exp(-t / 0.015)) * (0.82 + 0.18 * Math.exp(-t / 0.8));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.06);
      out[i] = sig * env * 0.2625 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  vibes(freq, dur, v) {
    const rel = 0.35, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const sig = Math.sin(w0 * t) * Math.exp(-t / 1.3) + 0.22 * Math.sin(4.0 * w0 * t) * Math.exp(-t / 0.35)
        + 0.06 * Math.sin(10.0 * w0 * t) * Math.exp(-t / 0.08);
      let env = 1.0 - Math.exp(-t / 0.003);
      if (t > dur) env *= Math.exp(-(t - dur) / 0.15);
      const trem = 1.0 + 0.16 * Math.sin(2.0 * Math.PI * 5.0 * t);
      out[i] = sig * env * trem * 0.50 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  synth_chords(freq, dur, v) {
    const attack = 0.07, release = 0.45, n = Math.trunc((dur + release) * SR);
    const left = new Float32Array(n), right = new Float32Array(n);
    for (let ch = 0; ch < 2; ch++) {
      const out = ch === 0 ? left : right;
      const dc = ch === 0 ? -5.0 : 5.0;
      const f = freq * Math.pow(2.0, dc / 1200.0);
      const phase0 = 2.0 * Math.PI * f;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        let env = Math.pow(Math.max(0, Math.min(1, t / attack)), 1.2);
        if (t > dur) {
          const pos = Math.max(0, Math.min(1, (t - dur) / release));
          env *= Math.pow(0.5 * (1.0 + Math.cos(Math.PI * pos)), 1.1);
        }
        let sig = 0;
        for (let k = 1; k <= 8; k++) {
          if (k * f > 0.42 * SR) break;
          const amp = (1.0 / Math.pow(k, 1.45)) * (0.55 + 0.45 * Math.exp(-t * (1.2 + 0.4 * k)));
          sig += amp * Math.sin(k * phase0 * t);
        }
        out[i] = sig * env * (0.26 * v);
      }
      finishFade(out);
    }
    return { left, right };
  },

  synth_pluck(freq, dur, v) {
    const rel = 0.10, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let sig = 0;
      for (let k = 1; k <= 10; k++) {
        if (k * freq > 0.42 * SR) break;
        const amp = (1.0 / k) * (0.18 + 0.82 * Math.exp(-t * (3.0 + 1.1 * k)));
        sig += amp * Math.sin(k * w0 * t);
      }
      let env = (1.0 - Math.exp(-t / 0.002)) * (0.25 + 0.75 * Math.exp(-t / 0.32));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.04);
      out[i] = sig * env * 0.55 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  bass_synth(freq, dur, v) {
    const rel = 0.05, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      let bright = 0;
      for (let k = 2; k <= 10; k++) {
        if (k * freq > 0.42 * SR) break;
        bright += (1.0 / Math.pow(k, 1.05)) * Math.exp(-t * (2.2 + 0.8 * k)) * Math.sin(k * w0 * t);
      }
      const body = 0.85 * Math.sin(w0 * t) + 0.25 * Math.sin(2.0 * w0 * t);
      let env = (1.0 - Math.exp(-t / 0.003)) * (0.72 + 0.28 * Math.exp(-t / 0.45));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.02);
      out[i] = (0.62 * body + 1.2 * bright) * env * 0.28 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  supersaw(freq, dur, v) {
    const attack = 0.010, release = 0.13, n = Math.trunc((dur + release) * SR);
    const left = new Float32Array(n), right = new Float32Array(n);
    const detunes = [[-20.0, -9.0, -2.0], [2.0, 9.0, 20.0]];
    for (let ch = 0; ch < 2; ch++) {
      const out = ch === 0 ? left : right;
      for (let i = 0; i < n; i++) {
        const t = i / SR;
        let env = Math.max(0, Math.min(1, t / attack));
        if (t > dur) {
          const pos = Math.max(0, Math.min(1, (t - dur) / release));
          env *= 0.5 * (1.0 + Math.cos(Math.PI * pos));
        }
        let sig = 0;
        for (let vi = 0; vi < detunes[ch].length; vi++) {
          const f = freq * Math.pow(2.0, detunes[ch][vi] / 1200.0);
          const phase = 2.0 * Math.PI * f * t + 0.9 * vi;
          for (let k = 1; k <= 12; k++) {
            if (k * f > 0.45 * SR) break;
            sig += (1.0 / k) * Math.exp(-t * 0.25 * k) * Math.sin(k * phase);
          }
        }
        out[i] = sig * env * (0.075 * v);
      }
      finishFade(out);
    }
    return { left, right };
  },

  edm_lead(freq, dur, v) {
    const rel = 0.18, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const vib = 0.07 * Math.max(0, Math.min(1, (t - 0.12) / 0.25));
      let sig = 0;
      for (const dc of [0.0, 6.0]) {
        const f = freq * Math.pow(2.0, dc / 1200.0);
        const phase = 2.0 * Math.PI * f * t + vib * Math.sin(2.0 * Math.PI * 5.6 * t);
        for (let k = 1; k <= 14; k++) {
          if (k * f > 0.45 * SR) break;
          const amp = (1.0 / Math.pow(k, 1.05)) * (0.30 + 0.70 * Math.exp(-t * (0.9 + 0.25 * k)));
          sig += amp * Math.sin(k * phase);
        }
      }
      let env = (1.0 - Math.exp(-t / 0.006)) * (0.80 + 0.20 * Math.exp(-t / 0.5));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.055);
      out[i] = sig * env * 0.23 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  bass_808(freq, dur, v) {
    const rel = 0.35, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    let phase = 0;
    const tanhNorm = Math.tanh(1.25);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const drop = Math.pow(2.0, -1.2 * Math.exp(-t / 0.045));
      phase += 2.0 * Math.PI * freq * drop / SR;
      let body = Math.sin(phase) + 0.16 * Math.sin(2.0 * phase) + 0.05 * Math.sin(3.0 * phase);
      body = Math.tanh(1.25 * body) / tanhNorm;
      let env = (1.0 - Math.exp(-t / 0.004)) * (0.62 + 0.38 * Math.exp(-t / 1.1));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.12);
      out[i] = body * env * 0.34 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },

  phonk_bell(freq, dur, v) {
    const rel = 0.45, n = Math.trunc((dur + rel) * SR);
    const out = new Float32Array(n);
    const w0 = 2.0 * Math.PI * freq;
    const tn = Math.tanh(1.9);
    for (let i = 0; i < n; i++) {
      const t = i / SR;
      const idx = 2.1 * Math.exp(-t / 0.28) + 0.35;
      let sig = Math.sin(w0 * t + idx * Math.sin(3.5 * w0 * t)) + 0.32 * Math.sin(2.0 * w0 * t);
      sig = Math.tanh(1.9 * sig) / tn;
      let env = (1.0 - Math.exp(-t / 0.003)) * (0.45 + 0.55 * Math.exp(-t / 0.75));
      if (t > dur) env *= Math.exp(-(t - dur) / 0.10);
      const trem = 1.0 + 0.08 * Math.sin(2.0 * Math.PI * 3.1 * t);
      out[i] = sig * env * trem * 0.34 * v;
    }
    finishFade(out);
    return { left: out, right: out };
  },
};

export const INSTRUMENT_NAMES = Object.keys(INSTRUMENTS);

// ---------------------------------------------------------------------------
// 5) 드럼 키트 — 시드로 고정된 원샷
// ---------------------------------------------------------------------------

function normalizePeak(x) {
  let peak = 0;
  for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > peak) peak = a; }
  if (peak < 1e-12) return x;
  for (let i = 0; i < x.length; i++) x[i] /= peak;
  return x;
}

function tailFade(x, samples) {
  const n = x.length, f = Math.min(n, Math.max(1, Math.trunc(samples)));
  for (let i = 0; i < f; i++) x[n - f + i] *= 1.0 - i / f;
  return x;
}

function noiseArray(rng, n) {
  const a = new Float32Array(n);
  for (let i = 0; i < n; i++) a[i] = rng.gauss();
  return a;
}

function stdDev(x) {
  let s = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) { s += x[i]; s2 += x[i] * x[i]; }
  const m = s / x.length;
  return Math.sqrt(Math.max(1e-12, s2 / x.length - m * m));
}

const DRUM_PARAMS = {
  kick: {
    ambient: [0.9, 75.0, 42.0, 0.06, 0.42, 0.0, 300.0],
    lofi: [0.6, 110.0, 45.0, 0.045, 0.22, 0.10, 2500.0],
    jazz: [0.5, 95.0, 46.0, 0.05, 0.2, 0.06, 1200.0],
    synthwave: [0.6, 190.0, 55.0, 0.024, 0.16, 0.36, null],
    acoustic: [0.5, 125.0, 50.0, 0.04, 0.17, 0.16, 3200.0],
    edm: [0.8, 210.0, 48.0, 0.018, 0.30, 0.22, null],
    phonk: [0.75, 160.0, 44.0, 0.030, 0.24, 0.40, null],
    citypop: [0.55, 165.0, 52.0, 0.032, 0.17, 0.30, null],
  },
  snare: {
    citypop: [0.42, 0.14, 900.0, 9500.0, 0.35, 0.05],
    lofi: [0.36, 0.095, 600.0, 4200.0, 0.40, 0.04],
    jazz: [0.36, 0.12, 500.0, 3600.0, 0.18, 0.03],
    synthwave: [0.5, 0.19, 700.0, 10000.0, 0.38, 0.06],
    acoustic: [0.36, 0.11, 800.0, 7000.0, 0.30, 0.045],
    edm: [0.30, 0.10, 1000.0, 11000.0, 0.30, 0.05],
    phonk: [0.40, 0.13, 700.0, 9000.0, 0.45, 0.06],
    ambient: [0.30, 0.08, 500.0, 3000.0, 0.20, 0.03],
  },
  hat: {
    lofi: [0.085, 0.026, 4200.0],
    jazz: [0.085, 0.030, 3800.0],
    synthwave: [0.085, 0.022, 6500.0],
    acoustic: [0.085, 0.030, 5000.0],
    edm: [0.06, 0.016, 7500.0],
    phonk: [0.07, 0.020, 6500.0],
  },
  ohat: {
    edm: [0.62, 0.26, 6500.0, 15000.0],
    phonk: [0.40, 0.16, 6000.0, 13000.0],
  },
};

function drumKick(kit, rng) {
  const p = DRUM_PARAMS.kick[kit] || DRUM_PARAMS.kick.citypop;
  const [length, f0, f1, sweep, tau, click, lp] = p;
  const n = Math.trunc(length * SR);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const phase = 2.0 * Math.PI * (f1 * t + (f0 - f1) * sweep * (1.0 - Math.exp(-t / sweep)));
    const env = (1.0 - Math.exp(-t / 0.0015)) * Math.exp(-t / tau);
    s[i] = Math.sin(phase) * env;
  }
  if (click > 0) {
    const cn = Math.trunc(0.012 * SR);
    const c = new Float32Array(cn);
    for (let i = 0; i < cn; i++) c[i] = rng.gauss() * Math.exp(-(i / SR) / 0.003);
    const cf = fftFilter(c, { highpass: 1200.0, order: 1 });
    let cp = 0;
    for (let i = 0; i < cn; i++) cp = Math.max(cp, Math.abs(cf[i]));
    for (let i = 0; i < cn && i < n; i++) s[i] += click * cf[i] / (cp + 1e-9);
  }
  let out = s;
  if (lp) out = fftFilter(s, { lowpass: lp, order: 2 });
  tailFade(out, 0.01 * SR);
  return normalizePeak(out);
}

function drumSnare(kit, rng) {
  const p = DRUM_PARAMS.snare[kit] || DRUM_PARAMS.snare.ambient;
  const [length, tau, hp, lp, toneAmp, toneTau] = p;
  const n = Math.trunc(length * SR);
  let noise = fftFilter(noiseArray(rng, n), { lowpass: lp, highpass: hp, order: 2 });
  const sd = stdDev(noise);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    noise[i] /= sd;
    const env = (1.0 - Math.exp(-t / 0.002)) * Math.exp(-t / tau);
    const tone = toneAmp * (Math.sin(2.0 * Math.PI * 185.0 * t) + 0.6 * Math.sin(2.0 * Math.PI * 330.0 * t)) * Math.exp(-t / toneTau);
    s[i] = noise[i] * env * 0.5 + tone;
  }
  tailFade(s, 0.008 * SR);
  return normalizePeak(s);
}

function drumRim(kit, rng) {
  const n = Math.trunc(0.09 * SR);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    s[i] = Math.sin(2.0 * Math.PI * 1700.0 * t) * Math.exp(-t / 0.010)
      + 0.6 * Math.sin(2.0 * Math.PI * 430.0 * t) * Math.exp(-t / 0.018)
      + 0.8 * rng.gauss() * Math.exp(-t / 0.006);
  }
  const out = fftFilter(s, { highpass: 300.0, order: 1 });
  return normalizePeak(out);
}

function drumClap(kit, rng) {
  const n = Math.trunc(0.36 * SR);
  const noise = fftFilter(noiseArray(rng, n), { highpass: 700.0, lowpass: 5500.0, order: 2 });
  const env = new Float32Array(n);
  for (const start of [0.0, 0.011, 0.022, 0.034]) {
    const i0 = Math.trunc(start * SR);
    for (let i = i0; i < n; i++) env[i] += Math.exp(-((i - i0) / SR) / 0.012) * 0.8;
  }
  const i0 = Math.trunc(0.04 * SR);
  for (let i = i0; i < n; i++) env[i] += Math.exp(-((i - i0) / SR) / 0.10);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) s[i] = noise[i] * env[i];
  tailFade(s, 0.01 * SR);
  return normalizePeak(s);
}

function drumHat(kit, rng) {
  const [length, tau, hp] = DRUM_PARAMS.hat[kit] || [0.085, 0.030, 5200.0];
  const n = Math.trunc(length * SR);
  const noise = fftFilter(noiseArray(rng, n), { highpass: hp, lowpass: 13000.0, order: 2 });
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    s[i] = noise[i] * (1.0 - Math.exp(-t / 0.0005)) * Math.exp(-t / tau);
  }
  return normalizePeak(s);
}

function drumOhat(kit, rng) {
  const [length, tau, hp, lp] = DRUM_PARAMS.ohat[kit] || [0.45, 0.20, 5500.0, 13000.0];
  const n = Math.trunc(length * SR);
  const noise = fftFilter(noiseArray(rng, n), { highpass: hp, lowpass: lp, order: 2 });
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    s[i] = noise[i] * (1.0 - Math.exp(-t / 0.001)) * Math.exp(-t / tau);
  }
  tailFade(s, 0.02 * SR);
  return normalizePeak(s);
}

function drumCowbell(kit, rng) {
  const n = Math.trunc(0.30 * SR);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = 0;
    for (const [f, amp] of [[540.0, 0.55], [800.0, 0.45]]) {
      for (const k of [1, 3, 5]) {
        if (k * f > 0.42 * SR) break;
        v += (amp / k) * Math.sin(2.0 * Math.PI * k * f * t);
      }
    }
    s[i] = v * (1.0 - Math.exp(-t / 0.0008)) * Math.exp(-t / 0.11);
  }
  const out = fftFilter(s, { highpass: 350.0, lowpass: 6500.0, order: 2 });
  tailFade(out, 0.008 * SR);
  return normalizePeak(out);
}

function drumRide(kit, rng) {
  const n = Math.trunc(0.7 * SR);
  let noise = fftFilter(noiseArray(rng, n), { highpass: 5000.0, lowpass: 11000.0, order: 2 });
  const sd = stdDev(noise);
  const phases = [3200.0, 4700.0, 6100.0, 7400.0].map(() => rng.uniform(0, 6.28));
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let tone = 0;
    const freqs = [3200.0, 4700.0, 6100.0, 7400.0];
    for (let k = 0; k < freqs.length; k++) tone += 0.06 * Math.sin(2.0 * Math.PI * freqs[k] * t + phases[k]) * Math.exp(-t / 0.25);
    s[i] = (noise[i] / sd) * Math.exp(-t / 0.28) * 0.5 + tone;
    s[i] *= 1.0 - Math.exp(-t / 0.002);
  }
  tailFade(s, 0.02 * SR);
  return normalizePeak(s);
}

function drumCrash(kit, rng) {
  const n = Math.trunc(2.0 * SR);
  let noise = fftFilter(noiseArray(rng, n), { highpass: 3200.0, lowpass: 12000.0, order: 2 });
  const sd = stdDev(noise);
  const freqs = [4100.0, 5600.0, 7300.0, 9100.0];
  const phases = freqs.map(() => rng.uniform(0, 6.28));
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let v = (noise[i] / sd) * (1.0 - Math.exp(-t / 0.003)) * Math.exp(-t / 0.65);
    for (let k = 0; k < freqs.length; k++) v += 0.03 * Math.sin(2.0 * Math.PI * freqs[k] * t + phases[k]) * Math.exp(-t / 0.4);
    s[i] = v;
  }
  tailFade(s, 0.05 * SR);
  return normalizePeak(s);
}

function drumTom(kit, rng) {
  const n = Math.trunc(0.45 * SR);
  const f0 = 150.0, f1 = 78.0, sweep = 0.05, tau = 0.16;
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const phase = 2.0 * Math.PI * (f1 * t + (f0 - f1) * sweep * (1.0 - Math.exp(-t / sweep)));
    s[i] = Math.sin(phase) * (1.0 - Math.exp(-t / 0.002)) * Math.exp(-t / tau);
  }
  const out = fftFilter(s, { lowpass: 2500.0, order: 1 });
  tailFade(out, 0.01 * SR);
  return normalizePeak(out);
}

function drumShaker(kit, rng) {
  const n = Math.trunc(0.16 * SR);
  const noise = fftFilter(noiseArray(rng, n), { highpass: 2800.0, lowpass: 9000.0, order: 2 });
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    s[i] = noise[i] * (1.0 - Math.exp(-t / 0.012)) * Math.exp(-t / 0.045);
  }
  return normalizePeak(s);
}

const DRUM_GENERATORS = {
  kick: drumKick,
  snare: drumSnare,
  rim: drumRim,
  clap: drumClap,
  hat: drumHat,
  ohat: drumOhat,
  ride: drumRide,
  crash: drumCrash,
  tom: drumTom,
  shaker: drumShaker,
  pulse: (kit, rng) => drumKick('ambient', rng),
  cowbell: drumCowbell,
};

export const DRUM_NAMES = Object.keys(DRUM_GENERATORS);

export function buildDrumKit(kit, seed) {
  const out = {};
  for (const [name, gen] of Object.entries(DRUM_GENERATORS)) {
    const rng = new Rng(hash32(`${seed}|${kit}:${name}`));
    out[name] = gen(kit, rng);
  }
  return out;
}

// --- FFT (반음 보정 없이 크기 응답만 곱하는 제로 위상 필터) -----------------

function nextPow2(n) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

function fftInPlace(re, im, inverse) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (inverse ? 2 : -2) * Math.PI / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ur = re[i + k], ui = im[i + k];
        const vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci;
        const vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
        re[i + k] = ur + vr; im[i + k] = ui + vi;
        re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
  }
}

/** numpy fft_filter와 같은 방식: 버터워스 크기 응답을 주파수 영역에서 곱한다. */
export function fftFilter(x, opts = {}) {
  const { lowpass = null, highpass = null, order = 2 } = opts;
  const n = x.length;
  if (!n || (lowpass === null && highpass === null)) return Float32Array.from(x);
  const size = nextPow2(Math.max(2, n * 2));
  const re = new Float64Array(size), im = new Float64Array(size);
  for (let i = 0; i < n; i++) re[i] = x[i];
  fftInPlace(re, im, false);
  const half = size / 2;
  for (let k = 0; k <= half; k++) {
    const f = k * SR / size;
    let g = 1.0;
    if (lowpass) g /= Math.sqrt(1.0 + Math.pow(f / lowpass, 2 * order));
    if (highpass) g /= Math.sqrt(1.0 + Math.pow(highpass / Math.max(f, 1e-6), 2 * order));
    if (k === 0) g = highpass ? 0.0 : 1.0;
    if (k === half && lowpass) g = 0.0;
    re[k] *= g; im[k] *= g;
    if (k > 0 && k < half) { re[size - k] *= g; im[size - k] *= g; }
  }
  fftInPlace(re, im, true);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = re[i];
  return out;
}

/** 리버브 임펄스 응답(스테레오). 지수 감쇠 노이즈를 대역 제한해 만든다. */
export function makeReverbIR(seconds, damp, seed) {
  const n = Math.max(Math.trunc(seconds * SR), Math.trunc(0.2 * SR));
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    env[i] = Math.exp(-t / (seconds / 6.0));
  }
  const pre = Math.trunc(0.012 * SR);
  for (let i = 0; i < Math.min(pre, n); i++) env[i] = 0;
  const ir = { left: new Float32Array(n), right: new Float32Array(n) };
  for (const ch of [0, 1]) {
    const rng = new Rng(hash32(`${seed + 7919 * (ch + 1)}|ir`));
    let w = fftFilter(noiseArray(rng, n), { lowpass: damp, highpass: 180.0, order: 1 });
    const out = ch === 0 ? ir.left : ir.right;
    let energy = 0;
    const tailLen = 0.05 * SR;
    for (let i = 0; i < n; i++) {
      const w2 = w[i] * env[i] * Math.min(1.0, (n - i) / tailLen);
      out[i] = w2;
      energy += w2 * w2;
    }
    const norm = Math.sqrt(energy) + 1e-12;
    for (let i = 0; i < n; i++) out[i] /= norm;
  }
  return ir;
}

/** 로파이 바이닐 질감(히스 + 지직거림) 스테레오. 표준편차 1로 정규화. */
export function makeVinyl(n, seed) {
  const out = { left: new Float32Array(n), right: new Float32Array(n) };
  for (const ch of [0, 1]) {
    const rng = new Rng(hash32(`${seed * 31 + 17 * (ch + 1)}|vinyl`));
    let hiss = fftFilter(noiseArray(rng, n), { lowpass: 5500.0, highpass: 350.0, order: 1 });
    const hs = stdDev(hiss);
    const pops = new Float32Array(n);
    const nPops = Math.trunc(n / SR * 7);
    if (nPops > 0 && n > 400) {
      for (let p = 0; p < nPops; p++) {
        const pos = rng.randrange(0, n - 180);
        const amp = rng.uniform(0.25, 1.0);
        const length = rng.randrange(40, 160);
        for (let i = 0; i < length; i++) {
          pops[pos + i] += rng.gauss() * Math.exp(-i / (length * 0.25)) * amp;
        }
      }
    }
    const pf = fftFilter(pops, { lowpass: 6000.0, highpass: 900.0, order: 1 });
    const ps = stdDev(pf);
    const tex = new Float32Array(n);
    for (let i = 0; i < n; i++) tex[i] = 0.55 * (hiss[i] / hs) + 0.45 * (pf[i] / ps);
    const ts = stdDev(tex);
    const target = ch === 0 ? out.left : out.right;
    for (let i = 0; i < n; i++) target[i] = tex[i] / ts;
  }
  return out;
}

// ---------------------------------------------------------------------------
// 6) 파일 쓰기 — WAV(16비트 스테레오) / MIDI(SMF Type 1)
// ---------------------------------------------------------------------------

/**
 * 스테레오 float 오디오를 16비트 WAV 바이트로.
 * @param {{left: Float32Array, right: Float32Array, sampleRate?: number}} audio
 * @param {{peakDb?: number}} opts  기본 -1 dBFS로 피크 정규화
 */
export function encodeWav(audio, opts = {}) {
  const sr = audio.sampleRate || SR;
  const left = audio.left, right = audio.right;
  const n = left.length;
  const target = Math.pow(10, (opts.peakDb ?? -1.0) / 20.0);
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(left[i]); if (a > peak) peak = a;
    const b = Math.abs(right[i]); if (b > peak) peak = b;
  }
  const scale = peak > 1e-12 ? target / peak : 1.0;

  const bytes = new Uint8Array(44 + n * 4);
  const view = new DataView(bytes.buffer);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) bytes[off + i] = s.charCodeAt(i); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + n * 4, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, n * 4, true);
  let off = 44;
  for (let i = 0; i < n; i++) {
    let l = left[i] * scale, r = right[i] * scale;
    l = Math.max(-1, Math.min(1, l));
    r = Math.max(-1, Math.min(1, r));
    view.setInt16(off, Math.round(l * 32767), true); off += 2;
    view.setInt16(off, Math.round(r * 32767), true); off += 2;
  }
  return bytes;
}

const PPQ = 480;

function vlq(value) {
  let v = Math.max(0, Math.trunc(value));
  const out = [v & 0x7F];
  v >>>= 7;
  while (v) { out.push((v & 0x7F) | 0x80); v >>>= 7; }
  return out.reverse();
}

function metaEvent(kind, data) {
  return [0xFF, kind, ...vlq(data.length), ...data];
}

function trackChunk(events) {
  const body = [];
  let last = 0;
  for (const [tick, payload] of events) {
    body.push(...vlq(tick - last), ...payload);
    last = tick;
  }
  body.push(...vlq(0), ...metaEvent(0x2F, []));
  const header = [...'MTrk'].map((c) => c.charCodeAt(0));
  const len = body.length;
  return [...header, (len >>> 24) & 0xFF, (len >>> 16) & 0xFF, (len >>> 8) & 0xFF, len & 0xFF, ...body];
}

function utf8Bytes(str) {
  return [...new TextEncoder().encode(str)];
}

/** Song을 표준 MIDI 파일 바이트로. */
export function encodeMidi(song) {
  const tempoUs = Math.round(60000000.0 / song.bpm);
  const [sf, mi] = theory.keySignature(song.key);

  const be3 = (v) => [(v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF];
  const conductor = [
    [0, metaEvent(0x03, utf8Bytes('Tempo / Section Markers'))],
    [0, metaEvent(0x51, be3(tempoUs))],
    [0, metaEvent(0x58, [4, 2, 24, 8])],
    [0, metaEvent(0x59, [sf & 0xFF, mi & 0xFF])],
  ];
  for (const [beat, text] of song.markers || []) {
    conductor.push([Math.round(beat * PPQ), metaEvent(0x06, utf8Bytes(text))]);
  }
  conductor.sort((a, b) => a[0] - b[0]);
  const chunks = [trackChunk(conductor)];

  for (const tr of song.tracks) {
    if (!tr.notes.length) continue;
    const ch = tr.channel & 0x0F;
    const head = [metaEvent(0x03, utf8Bytes(tr.name).slice(0, 100))];
    if (ch !== 9) head.push([0xC0 | ch, tr.program & 0x7F]);
    head.push([0xB0 | ch, 7, 100]);
    const panByte = Math.round((Math.max(-1, Math.min(1, tr.pan)) + 1.0) * 63.5);
    head.push([0xB0 | ch, 10, panByte]);
    head.push([0xB0 | ch, 91, Math.round(Math.max(0, Math.min(1, tr.reverb)) * 127)]);

    const events = [];
    for (const ev of tr.notes) {
      const onTick = Math.round(ev.start * PPQ);
      const offTick = Math.max(onTick + 1, Math.round((ev.start + ev.duration) * PPQ));
      const vel = Math.max(1, Math.min(127, Math.trunc(ev.velocity)));
      const pitch = Math.max(0, Math.min(127, Math.trunc(ev.pitch)));
      events.push([onTick, 1, [0x90 | ch, pitch, vel]]);
      events.push([offTick, 0, [0x80 | ch, pitch, 0]]);
    }
    events.sort((a, b) => (a[0] - b[0]) || (a[1] - b[1]));
    const merged = head.map((payload) => [0, payload]);
    for (const [tick, , payload] of events) merged.push([tick, payload]);
    merged.sort((a, b) => a[0] - b[0]);  // 안정 정렬: tick 0 헤더 순서 유지
    chunks.push(trackChunk(merged));
  }

  const header = [...'MThd'].map((c) => c.charCodeAt(0));
  header.push(0, 0, 0, 6, 0, 1, (chunks.length >> 8) & 0xFF, chunks.length & 0xFF, (PPQ >> 8) & 0xFF, PPQ & 0xFF);
  const out = [];
  for (const b of header) out.push(b);
  for (const chunk of chunks) for (const b of chunk) out.push(b);
  return Uint8Array.from(out);
}

/** 사람이 읽는 요약 (진행 상태·결과 카드에 쓴다). */
export function summarizeSong(song) {
  const secs = song.sections.map((s) => `${s.label}(${s.bars})`).join(' → ');
  return {
    title: song.title,
    genre: song.genre,
    genreTitle: song.genreCfg.title,
    key: `${song.key.name} ${song.key.mode === 'minor' ? '단조' : '장조'}`,
    bpm: song.bpm,
    bars: song.bars,
    bodySec: Math.round(song.bars * 4 * (60 / song.bpm) * 10) / 10,
    sections: secs,
    chords: song.meta.chordProgressions.map((c) => `${c.label}: ${c.symbols.join(' ')}`),
    tracks: song.tracks.map((t) => ({ name: t.name, role: t.role, notes: t.notes.length, instrument: t.instrument })),
    swing: song.meta.swing,
    creativity: song.meta.creativity,
    focus: song.meta.focus,
  };
}
