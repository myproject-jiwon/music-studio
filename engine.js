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
import { GENRE_REMIX, PROGRESSION_POOLS, GROOVE_POOLS, GROOVE_LABELS } from './variety-data.js';
import {
  melodyV2SamplePhrases, melodyV2GenreIndex, melodyV2ModeIndex, melodyV2Energy,
  MELODY_V2_PARAMS, MELODY_V2_BIN_BYTES, MELODY_V2_TRAIN_SONGS, MELODY_V2_TRAIN_PHRASES,
  MELODY_V2_SCHEME,
} from './melody-v2.js';
import {
  MAIN_FILL_TYPES, FILL_LABELS, buildMainFill, buildIntroBuild, buildOutroTransition,
} from './drum-variety.js';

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
  tom_hi: 50, tom_mid: 47, tom_lo: 43, riser: 119, swell: 55,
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
export const SCALES = {
  major: MAJOR_SCALE,
  minor: MINOR_SCALE,
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
};
const MODE_LABELS = {
  major: '장조', minor: '단조', dorian: '도리안', phrygian: '프리지안',
  lydian: '리디안', mixolydian: '믹솔리디안', locrian: '로크리안', harmonicMinor: '하모닉 마이너',
};
const MODE_SHORT = {
  major: 'Major', minor: 'Minor', dorian: 'Dorian', phrygian: 'Phrygian',
  lydian: 'Lydian', mixolydian: 'Mixolydian', locrian: 'Locrian', harmonicMinor: 'HarmonicMinor',
};
const MAJOR_KEY_SIG = { 0: 0, 7: 1, 2: 2, 9: 3, 4: 4, 11: 5, 6: 6, 5: -1, 10: -2, 3: -3, 8: -4, 1: -5 };
const ROMAN = { i: 0, ii: 1, iii: 2, iv: 3, v: 4, vi: 5, vii: 6 };

export const theory = {
  parseKey(text) {
    const raw = String(text || '').trim().replace(/♯/g, '#').replace(/♭/g, 'b');
    const m = /^([A-Ga-g][#b]?)\s*(major|maj|minor|min|m|dorian|dor|phrygian|phr|lydian|lyd|mixolydian|mix|locrian|loc|harmonic\s*minor|harmonicminor|hm)?$/i.exec(raw);
    if (!m) throw new Error(`조성 표기를 읽을 수 없습니다: ${text} (예: C, F, Am, Bb, D dorian)`);
    const note = m[1][0].toUpperCase() + m[1].slice(1);
    if (!(note in NOTE_TO_PC)) throw new Error(`조성 표기를 읽을 수 없습니다: ${text} (예: C, F, Am, Bb, D dorian)`);
    const token = (m[2] || 'major').toLowerCase().replace(/\s+/g, '');
    const mode = ({
      m: 'minor', min: 'minor', minor: 'minor',
      maj: 'major', major: 'major',
      dor: 'dorian', dorian: 'dorian',
      phr: 'phrygian', phrygian: 'phrygian',
      lyd: 'lydian', lydian: 'lydian',
      mix: 'mixolydian', mixolydian: 'mixolydian',
      loc: 'locrian', locrian: 'locrian',
      hm: 'harmonicMinor', harmonicminor: 'harmonicMinor',
    })[token] || 'major';
    const name = mode === 'major' ? note : (mode === 'minor' ? `${note}m` : `${note} ${MODE_SHORT[mode]}`);
    const family = ['major', 'lydian', 'mixolydian'].includes(mode) ? 'major' : 'minor';
    return { tonicPc: NOTE_TO_PC[note], mode, scaleMode: mode, family, name, tonicName: note };
  },

  transposeKey(key, semitones) {
    const shift = Math.trunc(semitones || 0);
    const tonicPc = ((key.tonicPc + shift) % 12 + 12) % 12;
    const tonicName = PC_NAMES[tonicPc];
    const mode = key.mode;
    const name = mode === 'major' ? tonicName : (mode === 'minor' ? `${tonicName}m` : `${tonicName} ${MODE_SHORT[mode]}`);
    return { ...key, tonicPc, tonicName, name };
  },

  scale(key) { return SCALES[key.scaleMode || key.mode] || MINOR_SCALE; },

  label(key) {
    const m = MODE_LABELS[key.scaleMode || key.mode] || '장조';
    if (key.mode === 'major' || key.mode === 'minor') return `${key.name} ${m}`;
    return `${key.name} (${m})`;
  },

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
    const relMajorByMode = { minor: 3, dorian: 10, phrygian: 8, lydian: 5, mixolydian: 5, locrian: 1, harmonicMinor: 3 };
    const relMajor = (key.tonicPc + (relMajorByMode[key.scaleMode || key.mode] ?? 3)) % 12;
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
    const raw = String(symbol).trim();
    // 세컨더리 도미넌트: V7/V, V7/vi 처럼 '대상 코드'의 5도 위에서 만드는 장조 7화음(의도적으로 스케일 밖 음 포함)
    const slash = raw.indexOf('/');
    if (slash > 0) {
      const target = raw.slice(slash + 1).trim();
      const main = raw.slice(0, slash).trim();
      const tm = /^([ivIV]+)/.exec(target);
      if (!tm) throw new Error(`코드 기호를 읽을 수 없습니다: ${symbol}`);
      const tDeg = ROMAN[tm[1].toLowerCase()];
      if (tDeg === undefined) throw new Error(`코드 기호를 읽을 수 없습니다: ${symbol}`);
      const targetRel = theory.scale(key)[tDeg];
      const domRel = targetRel + 7;
      const rootPc = ((key.tonicPc + domRel) % 12 + 12) % 12;
      const suffix = main.replace(/^[ivIV]+/, '').toLowerCase();
      const intervals = [0, 4, 7, suffix.includes('9') ? 14 : 10];
      const pcs = [...new Set(intervals.map((r) => ((rootPc + r) % 12 + 12) % 12))].sort((a, b) => a - b);
      const deg = ROMAN[main.replace(/[^ivIV]/g, '').toLowerCase()] ?? 4;
      return { symbol: raw, degree: deg, rootPc, intervals, pcs, secondary: true, chromatic: true, target };
    }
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
    const scalePcs = new Set(theory.scalePcs(key));
    const chromatic = pcs.some((pc) => !scalePcs.has(pc));
    return { symbol, degree, rootPc, intervals: rel, pcs, secondary: false, chromatic };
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

// --- 마스터 시드 리믹스: 템포·조성·구조 자동 밸런스 ------------------------

export function suggestTempo(genre, seed = 1) {
  const cfg = GENRES[genre];
  const rem = GENRE_REMIX[genre];
  if (!cfg) throw new Error(`알 수 없는 장르: ${genre} (가능: ${Object.keys(GENRES).join(', ')})`);
  if (!rem || !rem.tempoRange) return Number(cfg.default_bpm);
  const [lo, hi] = rem.tempoRange;
  const rng = rngFor(Math.trunc(seed) || 0, 'remix:tempo');
  return lo + rng.randrange(0, hi - lo + 1);
}

function planAutoArrangement(targetBars, rng) {
  const total = Math.max(8, Math.min(64, Math.round(targetBars + (rng.random() - 0.5))));
  let intro = clamp(Math.round(total * (0.10 + 0.12 * rng.random())), 2, 16);
  let outro = clamp(Math.round(total * (0.10 + 0.12 * rng.random())), 2, 16);
  let drop = total - intro - outro;
  let guard = 0;
  while (drop > 32 && guard++ < 200) {
    if (intro <= outro && intro < 16) { intro++; drop--; }
    else if (outro < 16) { outro++; drop--; }
    else if (intro < 16) { intro++; drop--; }
    else break;
  }
  guard = 0;
  while (drop < 4 && guard++ < 200) {
    if (intro > 2 && intro >= outro) { intro--; drop++; }
    else if (outro > 2) { outro--; drop++; }
    else if (intro > 2) { intro--; drop++; }
    else break;
  }
  return { introBars: intro, dropBars: drop, outroBars: outro, totalBars: intro + drop + outro, mode: 'auto' };
}

/** UI 슬라이더 미리보기와 compose()가 같은 값을 쓰도록 내보내는 자동 배치 계산. */
export function suggestArrangement({ genre = 'lofi', seed = 1, length = 120, bpm = null } = {}) {
  const cfg = GENRES[genre] || GENRES.lofi;
  const tempo = (bpm !== null && bpm !== undefined && Number.isFinite(Number(bpm)) && Number(bpm) > 0)
    ? Number(bpm) : suggestTempo(genre in GENRES ? genre : 'lofi', Math.trunc(seed) || 0);
  const targetBars = Number(length) * tempo / 240.0;
  const rng = rngFor(Math.trunc(seed) || 0, 'structure:arrangement');
  const bars = planAutoArrangement(targetBars, rng);
  return { ...bars, tempo, bodySec: Math.round(bars.totalBars * 4 * 60 / tempo * 10) / 10 };
}

function planHighlightKinds(dropBars, rng) {
  const nBlocks = Math.max(1, Math.ceil(dropBars / 4));
  if (nBlocks === 1) return ['A'];
  if (nBlocks === 2) return ['A', 'B'];
  const kinds = ['A'];
  for (let i = 1; i < nBlocks - 1; i++) {
    const prev = kinds[kinds.length - 1];
    const r = rng.random();
    let k;
    if (prev === 'C') k = r < 0.56 ? 'B' : 'A';
    else k = r < 0.44 ? 'B' : (r < 0.70 ? 'A' : 'C');
    kinds.push(k);
  }
  kinds.push('B');
  return kinds;
}

function planSliderSections(totalBars, requested) {
  const cfg = GENRE_REMIX[requested.genre] || {};
  let introBars = Math.max(1, Math.min(64, Math.trunc(requested.introBars)));
  let dropBars = Math.max(1, Math.min(128, Math.trunc(requested.dropBars)));
  let outroBars = Math.max(1, Math.min(64, Math.trunc(requested.outroBars)));
  const rng = requested.rng || new Rng(1);

  const sections = [];
  let cursor = 0;
  sections.push({ kind: 'intro', label: 'Intro', startBar: 0, bars: introBars, energy: 0.30, occurrence: 0 });
  cursor += introBars;

  const blockKinds = dropBars >= 4 ? planHighlightKinds(dropBars, rng) : ['A'];
  let remaining = dropBars;
  const counts = { A: 0, B: 0, C: 0 };
  for (let bi = 0; bi < blockKinds.length && remaining > 0; bi++) {
    const kind = blockKinds[bi];
    const bars = Math.min(4, remaining);
    const occ = counts[kind];
    counts[kind] += 1;
    let label, energy;
    if (kind === 'A') { label = `A${occ + 1}`; energy = occ === 0 ? 0.82 : 0.90; }
    else if (kind === 'B') { label = `B${occ + 1}`; energy = 0.96; }
    else { label = `C${occ + 1}`; energy = 0.72; }
    sections.push({ kind, label, startBar: cursor, bars, energy, occurrence: occ });
    cursor += bars;
    remaining -= bars;
  }
  if (sections.length && sections[sections.length - 1].kind !== 'intro') {
    sections[sections.length - 1].energy = 1.0;
  }
  sections.push({ kind: 'outro', label: 'Outro', startBar: cursor, bars: outroBars, energy: 0.28, occurrence: 0 });
  cursor += outroBars;
  return { sections, totalBars: cursor, introBars, dropBars, outroBars, mode: 'fixed' };
}

function regionsFromSections(sections) {
  const regions = [];
  for (const sec of sections) {
    let id, label;
    if (sec.kind === 'intro') { id = 'intro'; label = '도입'; }
    else if (sec.kind === 'outro') { id = 'outro'; label = '후반'; }
    else { id = 'drop'; label = '하이라이트'; }
    const last = regions[regions.length - 1];
    const endBar = sec.startBar + sec.bars;
    if (last && last.id === id && last.endBar === sec.startBar) {
      last.endBar = endBar;
      last.bars += sec.bars;
    } else {
      regions.push({ id, label, startBar: sec.startBar, endBar, bars: sec.bars });
    }
  }
  return regions.map((r) => ({ ...r, startBeat: r.startBar * 4, endBeat: r.endBar * 4 }));
}

function buildArrangementFx(seed, regions, opts) {
  const rng = rngFor(seed, 'arrangement:fx');
  const intro = regions.find((r) => r.id === 'intro') || null;
  const drop = regions.find((r) => r.id === 'drop') || null;
  const outro = regions.find((r) => r.id === 'outro') || null;
  const fillIntensity = Math.max(0, Math.min(100, Number(opts.fillIntensity ?? 60)));
  let breathCut = null;
  let buildStartBeat = null;
  let buildEndBeat = null;
  let buildBars = 0;
  if (intro && drop) {
    const cutBeats = intro.bars <= 2 ? 1 : (rng.random() < 0.50 ? 2 : 1);
    breathCut = { startBeat: intro.endBeat - cutBeats, endBeat: intro.endBeat, beats: cutBeats };
    if (intro.bars >= 2) {
      buildBars = intro.bars >= 3 && (fillIntensity >= 45 || rng.random() < 0.65) ? 2 : 1;
      buildBars = Math.min(buildBars, Math.max(1, Math.floor((intro.endBeat - intro.startBeat - cutBeats) / 4)));
      buildStartBeat = intro.endBeat - buildBars * 4;
      buildEndBeat = breathCut.startBeat;
    }
  }
  const introLowpassStart = Math.round(420 + rng.random() * 520);
  const introLowpassEnd = Math.round(2200 + rng.random() * 1900);
  const dropLowpass = Math.round(14800 + rng.random() * 1700);
  const outroLowpassStart = Math.round(6200 + rng.random() * 2800);
  const outroLowpassEnd = Math.round(330 + rng.random() * 260);
  const introGainStart = Math.round((0.34 + rng.random() * 0.10) * 1000) / 1000;
  const introGainEnd = Math.round((0.68 + rng.random() * 0.12) * 1000) / 1000;
  const outroGainStart = Math.round((0.72 + rng.random() * 0.10) * 1000) / 1000;
  const outroGainEnd = Math.round((0.08 + rng.random() * 0.04) * 1000) / 1000;
  const outroWetBoost = Math.round((1.45 + rng.random() * 0.35) * 100) / 100;
  return {
    regions,
    breathCut, buildStartBeat, buildEndBeat, buildBars,
    introLowpassStart, introLowpassEnd, dropLowpass,
    outroLowpassStart, outroLowpassEnd,
    introGainStart, introGainEnd, dropGain: 1.0,
    outroGainStart, outroGainEnd, outroWetBoost,
    sidechain: true, fillIntensity,
  };
}

const ROMAN_UPPER = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const SUBSTITUTIONS = { 0: [2, 5, 3], 1: [3, 5], 2: [0, 4], 3: [1, 5], 4: [6, 2], 5: [0, 3], 6: [4] };

function splitSymbol(symbol) {
  const m = /^([ivIV]+)(.*)$/.exec(String(symbol).trim());
  if (!m) throw new Error(`코드 기호를 읽을 수 없습니다: ${symbol}`);
  return [m[1], m[2].toLowerCase()];
}

function upgradeExtension(symbol, rng, c) {
  if (symbol.includes('/')) return symbol;
  const [roman, suffix] = splitSymbol(symbol);
  if (suffix === '') {
    if (rng.random() < 0.75 * c) return roman + (rng.random() < 0.65 ? '7' : 'add9');
  } else if (['maj7', '7', 'm7'].includes(suffix)) {
    if (rng.random() < 0.6 * c) return roman + { maj7: 'maj9', 7: '9', m7: 'm9' }[suffix];
  } else if (suffix === 'add9' || suffix === '9' || suffix === 'maj9' || suffix === 'm9') {
    // 이미 확장 음이면 그대로
  }
  return symbol;
}

function substituteSymbol(symbol, rng) {
  if (symbol.includes('/')) return symbol;
  const [roman, suffix] = splitSymbol(symbol);
  const deg = ROMAN[roman.toLowerCase()];
  const newDeg = rng.choice(SUBSTITUTIONS[deg]);
  const up = /[IV]/.test(roman) && roman === roman.toUpperCase();
  const newRoman = up ? ROMAN_UPPER[newDeg] : ROMAN_UPPER[newDeg].toLowerCase();
  return newRoman + (suffix || '');
}

function toSusSymbol(symbol, rng) {
  if (symbol.includes('/')) return symbol;
  const [roman, suffix] = splitSymbol(symbol);
  if (['', '7', 'maj7', 'm7', 'add9'].includes(suffix)) {
    return roman + (rng.random() < 0.62 ? 'sus4' : 'sus2');
  }
  return symbol;
}

function varyProgressionSymbols(symbols, rng, c) {
  const syms = [...symbols];
  if (!syms.length) return syms;
  let out = syms.map((s) => s);
  if (c > 0) {
    out = out.map((sym, i) => {
      let s = sym;
      const protectedPos = (i === 0) || (i % 4 === 3);
      if (!protectedPos && rng.random() < 0.34 * c) s = substituteSymbol(s, rng);
      if (!s.includes('/') && rng.random() < 0.28 * c) s = toSusSymbol(s, rng);
      s = upgradeExtension(s, rng, c);
      return s;
    });
    // 세컨더리 도미넌트(전조감): 다음 코드로 향하는 V7/X 를 하나 끼워 넣는다.
    if (out.length >= 3) {
      const idx = rng.randrange(1, out.length - 1);
      const nextSym = out[idx + 1];
      const m = /^([ivIV]+)/.exec(nextSym);
      if (m && !out[idx].includes('/') && !nextSym.includes('/')) {
        const nextDeg = ROMAN[m[1].toLowerCase()];
        if (nextDeg >= 1 && nextDeg <= 5 && rng.random() < (0.22 + 0.46 * c)) {
          out[idx] = `V7/${m[1]}`;
        }
      }
    }
    for (let i = 1; i < out.length; i++) {
      if (out[i] === out[i - 1] && !out[i].includes('/') && i % 4 !== 3) {
        const [roman, suffix] = splitSymbol(out[i]);
        const deg = ROMAN[roman.toLowerCase()];
        const up = roman === roman.toUpperCase();
        const nd = rng.choice(SUBSTITUTIONS[deg]);
        out[i] = (up ? ROMAN_UPPER[nd] : ROMAN_UPPER[nd].toLowerCase()) + suffix;
      }
    }
  }
  return out;
}

function buildBarChordsCreative(key, sections, cfg, rng, c, genre, remix) {
  const barChords = [];
  const info = [];
  const pools = PROGRESSION_POOLS[genre] || null;
  const chosen = {};
  const pickProg = (kind) => {
    const pool = (pools && pools[kind]) || null;
    let base;
    if (pool && pool.length) {
      base = pool[rng.randrange(0, pool.length)];
    } else {
      const alts = cfg.alt_progressions || {};
      base = (c > 0.35 && ['A', 'B', 'C'].includes(kind) && alts[kind] && rng.random() < 0.65)
        ? alts[kind] : (cfg.progressions[kind] || cfg.progressions.A);
    }
    return varyProgressionSymbols(base, rng, c);
  };
  const modChance = remix && remix.modulationChance ? remix.modulationChance : 0.0;
  let modUsed = false;
  // 하이라이트의 마지막 구간 하나만 선택적으로 +1/+2 반음 전조한다.
  let modSecIdx = -1;
  if (modChance > 0 && sections.length && rng.random() < modChance) {
    for (let i = sections.length - 1; i >= 0; i--) {
      if (['A', 'B', 'C'].includes(sections[i].kind) && sections[i].bars >= 2) { modSecIdx = i; break; }
    }
  }
  const modShift = modSecIdx >= 0 ? (rng.random() < 0.6 ? 2 : 1) : 0;
  for (let si = 0; si < sections.length; si++) {
    const sec = sections[si];
    if (!(sec.kind in chosen)) chosen[sec.kind] = pickProg(sec.kind);
    let prog = chosen[sec.kind];
    if (c > 0.55 && ['A', 'B'].includes(sec.kind) && sec.occurrence >= 1 && !sec.keyShift) {
      // 반복 구간은 한 번씩 다른 변형을 쓴다
      prog = varyProgressionSymbols(prog, rng, Math.min(1, c * 0.85));
    }
    const shift = (si === modSecIdx) ? modShift : 0;
    if (shift) { sec.keyShift = shift; modUsed = true; }
    const localKey = shift ? theory.transposeKey(key, shift) : key;
    const syms = [];
    for (let i = 0; i < sec.bars; i++) syms.push(prog[i % prog.length]);
    info.push({ label: sec.label, symbols: syms, ...(shift ? { keyShift: shift } : {}) });
    for (const sym of syms) {
      const chord = theory.buildChord(localKey, sym);
      chord.localKey = localKey;
      if (shift) chord.keyShift = shift;
      barChords.push(chord);
    }
  }
  return [barChords, info, { modulation: modUsed ? modShift : 0 }];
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

// --- 시드 리믹스: 음색·필터·밸런스 고르기 ---------------------------------

const INSTRUMENT_LABELS = {
  epiano: 'EP', pad_warm: 'Warm Pad', bass_round: 'Round Bass', bass_finger: 'Finger Bass',
  bass_sub: 'Sub Bass', lead_soft: 'Soft Lead', lead_piano: 'Piano Lead', pluck_soft: 'Soft Pluck',
  guitar_pluck: 'Guitar', lead_synth: 'Synth Lead', vibes: 'Vibes', synth_chords: 'Synth Chords',
  synth_pluck: 'Synth Pluck', bass_synth: 'Synth Bass', supersaw: 'Supersaw', edm_lead: 'EDM Lead',
  bass_808: '808 Bass', phonk_bell: 'Phonk Bell',
};
const PART_TRACK_PREFIX = { melody: 'Lead', chords: 'Chords', arp: 'Arp', pad: 'Pad', bass: 'Bass', drums: 'Drums' };

function buildRemixConfig(genre, cfg, seed, creat) {
  const rem = GENRE_REMIX[genre] || {};
  const rngT = rngFor(seed, 'remix:timbre');
  const pick = (pool, fallback) => (pool && pool.length ? rngT.choice(pool) : fallback);
  const timbres = {
    melody: pick(rem.melodyPool, cfg.melody.instrument),
    chords: pick(rem.chordsPool, cfg.chords.instrument),
    arp: pick(rem.arpPool, cfg.arp.instrument),
    pad: pick(rem.padPool, cfg.pad.instrument),
    bass: pick(rem.bassPool, cfg.bass.instrument),
  };
  const rngG = rngFor(seed, 'remix:groove');
  const poolLen = (GROOVE_POOLS[genre] || []).length || 1;
  const grooveIdx = rngG.randrange(0, poolLen);
  const modulationChance = 0.24 + 0.32 * (creat / 100);
  return { timbres, grooveIdx, groovePoolLen: poolLen, modulationChance };
}

function remixPartConfig(part, baseCfg, timbres, seed) {
  const cfg = { ...baseCfg, patterns: baseCfg.patterns ? JSON.parse(JSON.stringify(baseCfg.patterns)) : baseCfg.patterns };
  if (part === 'drums') return cfg;
  const rng = rngFor(seed, `remix:timbre:${part}`);
  const instr = timbres[part] || baseCfg.instrument;
  cfg.instrument = instr;
  const label = INSTRUMENT_LABELS[instr] || instr;
  if (PART_TRACK_PREFIX[part]) cfg.track = `${PART_TRACK_PREFIX[part]} (${label})`;
  const gainBase = Number(baseCfg.gain ?? 0.5);
  cfg.gain = Math.round(gainBase * (0.84 + 0.32 * rng.random()) * 1000) / 1000;
  cfg.pan = Math.max(-0.65, Math.min(0.65, Number(baseCfg.pan ?? 0) + (rng.random() - 0.5) * 0.26));
  if (baseCfg.reverb !== undefined) cfg.reverb = Math.min(1, Number(baseCfg.reverb) * (0.78 + 0.44 * rng.random()));
  if (baseCfg.delay !== undefined) cfg.delay = Math.min(1, Number(baseCfg.delay) * (0.68 + 0.52 * rng.random()));
  if (baseCfg.delay_beats !== undefined) cfg.delay_beats = rng.choice([0.5, 0.75, 1.0]);
  if (part === 'pad' && baseCfg.lowpass) cfg.lowpass = Math.round(Number(baseCfg.lowpass) * (0.72 + 0.62 * rng.random()));
  if (part === 'chords' && !baseCfg.lowpass && rng.random() < 0.35) cfg.lowpass = Math.round(2600 + rng.random() * 2800);
  if (part === 'melody' && !baseCfg.lowpass && rng.random() < 0.30) cfg.lowpass = Math.round(5200 + rng.random() * 3200);
  if (part === 'arp' && !baseCfg.lowpass && rng.random() < 0.25) cfg.lowpass = Math.round(6000 + rng.random() * 3000);
  if (part === 'bass' && !baseCfg.lowpass && rng.random() < 0.30) cfg.lowpass = Math.round(900 + rng.random() * 700);
  return cfg;
}

// --- 반주 파트 -------------------------------------------------------------

function varyChordPattern(pattern, rng) {
  const out = pattern.map(([o, d]) => [o, d]);
  const kind = rng.randrange(0, 3);
  if (kind === 0) {
    const cands = [[2.75, 0.28], [3.5, 0.4], [1.75, 0.25], [0.75, 0.3], [2.25, 0.25]];
    const pick = rng.choice(cands);
    if (!out.some(([o]) => Math.abs(o - pick[0]) < 0.2)) out.push(pick);
  } else if (kind === 1 && out.length > 2) {
    out.splice(rng.randrange(1, out.length), 1);
  } else {
    const i = rng.randrange(0, out.length);
    const shift = rng.choice([-0.25, 0.25]);
    const no = out[i][0] + shift;
    if (no >= 0 && no < 3.75) out[i][0] = no;
  }
  return out.sort((a, b) => a[0] - b[0]);
}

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
    // 시드마다 코드 치는 리듬을 조금씩 바꾼다(첫 박은 유지).
    if (rng.random() < 0.55 + 0.25 * c) pattern = varyChordPattern(pattern, rng);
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
  // 창의력 0이어도 시드마다 모양을 바꿔서 같은 장르라도 아르페지오가 달라지게 한다.
  const p = 0.34 + 0.46 * c;
  if (rng.random() < p && out.length > 2) {
    const mode = rng.randrange(0, 4);
    if (mode === 0) {
      const k = rng.randint(1, out.length - 1);
      out = out.slice(k).concat(out.slice(0, k));
    } else if (mode === 1) {
      out = out.reverse();
    } else if (mode === 2) {
      out = out.map((v) => (v === null || v === undefined ? v : (v + rng.randrange(0, 5)) % 5));
    } else if (mode === 3) {
      for (let i = 0; i < out.length; i++) {
        if (out[i] !== null && out[i] !== undefined && rng.random() < 0.25) out[i] = null;
      }
    }
  }
  if (rng.random() < 0.35 + 0.45 * c) {
    for (let i = 0; i < out.length; i++) {
      if ((out[i] === null || out[i] === undefined) && rng.random() < 0.35 + 0.5 * c) out[i] = rng.randrange(0, 5);
    }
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
    if (sec.kind === 'B' && (focusHere || c > 0.55 || rng.random() < 0.35)) {
      if (step === 0.5) { shape = doubleShape(shape); step = 0.25; }
    }
    shape = mutateShape(shape, rng, c);
    const sectionShift = (shift && sec.kind === 'C' && rng.random() < 0.35) ? 0 : shift;
    for (let bi = 0; bi < sec.bars; bi++) {
      const bar = sec.startBar + bi;
      const tones = arpTones(voicings[bar], sectionShift);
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

function bassRootFor(chord, localKey) {
  const base = bassRoot(chord);
  if (!localKey) return base;
  if (theory.isInScale(localKey, base) && !theory.clashes(base, chord)) return base;
  // 세컨더리 도미넌트처럼 근음이 스케일 밖인 코드: 베이스는 스케일 안 협화음으로 피한다.
  const chordTones = [];
  for (let p = BASS_LOW; p <= BASS_HIGH; p++) {
    if (theory.isInScale(localKey, p) && theory.isChordTone(p, chord) && !theory.clashes(p, chord)) chordTones.push(p);
  }
  const pool = chordTones.length ? chordTones : (() => {
    const q = [];
    for (let p = BASS_LOW; p <= BASS_HIGH; p++) if (theory.isInScale(localKey, p) && !theory.clashes(p, chord)) q.push(p);
    return q;
  })();
  if (!pool.length) return base;
  let best = pool[0];
  for (const p of pool) if (Math.abs(p - base) < Math.abs(best - base)) best = p;
  return best;
}

function fifthInterval(chord) {
  return chord.intervals.find((iv) => iv === 6 || iv === 7 || iv === 8) ?? 7;
}

function resolveBassRole(role, root, chord, key, nextRoot) {
  const ok = (p) => p >= BASS_LOW && p <= BASS_OCTAVE_HIGH && theory.isInScale(key, p) && !theory.clashes(p, chord);
  if (role === 'root') return ok(root) ? root : bassRootFor(chord, key);
  if (role === 'octave') {
    const oct = root + 12;
    if (ok(oct)) return oct;
    return ok(root) ? root : bassRootFor(chord, key);
  }
  if (role === 'fifth') {
    const iv = fifthInterval(chord);
    let p = root + iv;
    if (p > BASS_HIGH) p = root - (12 - iv);
    if (p < BASS_LOW) p = root + iv;
    return ok(p) ? p : (ok(root) ? root : bassRootFor(chord, key));
  }
  if (role === 'third') {
    const third = chord.intervals.find((iv) => iv === 3 || iv === 4);
    if (third === undefined) return resolveBassRole('fifth', root, chord, key, nextRoot);
    let p = root + third;
    if (p > BASS_HIGH) p = root - (12 - third);
    if (p < BASS_LOW) p = root + third;
    return ok(p) ? p : resolveBassRole('fifth', root, chord, key, nextRoot);
  }
  if (role === 'approach') {
    const cands = [];
    for (const d of [-1, 1, -2, 2]) {
      const p = nextRoot + d;
      if (ok(p) && p !== root) cands.push(p);
    }
    if (cands.length) {
      let best = cands[0];
      for (const p of cands) if (Math.abs(p - root) < Math.abs(best - root)) best = p;
      return best;
    }
    return ok(root) ? root : bassRootFor(chord, key);
  }
  return ok(root) ? root : bassRootFor(chord, key);
}

function varyBassPattern(pattern, rng, sec, c) {
  const pat = pattern.map(([o, d, r]) => [o, d, r]);
  if (sec.kind === 'intro' || sec.kind === 'outro' || !pat.length) return pat;
  const edits = rng.random() < (0.65 + 0.25 * c) ? (rng.random() < 0.35 + 0.3 * c ? 2 : 1) : 0;
  for (let e = 0; e < edits; e++) {
    const kind = rng.randrange(0, 5);
    if (kind === 0) {
      const cands = [[3.5, 0.45, 'approach'], [3.25, 0.35, 'fifth'], [1.5, 0.4, 'octave'], [2.75, 0.35, 'root'], [0.75, 0.3, 'root']];
      const pc = rng.choice(cands);
      if (!pat.some(([o]) => Math.abs(o - pc[0]) < 0.2)) pat.push(pc);
    } else if (kind === 1 && pat.length >= 2) {
      const i = rng.randrange(1, pat.length);
      const delta = rng.choice([-0.25, 0.25]);
      const no = pat[i][0] + delta;
      if (no >= 0.25 && no < 3.9 && !pat.some((q, qi) => qi !== i && Math.abs(q[0] - no) < 0.2)) pat[i][0] = no;
    } else if (kind === 2 && pat.length >= 3) {
      pat.splice(rng.randrange(1, pat.length), 1);
    } else if (kind === 3 && pat.length >= 1) {
      const i = rng.randrange(0, pat.length);
      if (pat[i][2] === 'root') pat[i][2] = rng.choice(['octave', 'fifth', 'root']);
    } else if (pat.length >= 2) {
      const i = rng.randrange(0, pat.length);
      if (pat[i][1] >= 0.9) pat[i][1] = Math.round(pat[i][1] * 0.6 * 100) / 100;
    }
  }
  return pat.sort((a, b) => a[0] - b[0]);
}

function composeBass(cfg, key, sections, barChords, rng, c = 0) {
  const notes = [];
  const gate = Number(cfg.gate ?? 0.94);
  const nBars = barChords.length;
  for (const sec of sections) {
    if (!cfg.patterns[sec.kind]) continue;
    const pattern = varyBassPattern(cfg.patterns[sec.kind], rng, sec, c);
    for (let bi = 0; bi < sec.bars; bi++) {
      const bar = sec.startBar + bi;
      const chord = barChords[bar];
      const nextChord = barChords[(bar + 1) % nBars];
      const localKey = chord.localKey || key;
      const root = bassRootFor(chord, localKey);
      const nextRoot = bassRootFor(nextChord, nextChord.localKey || localKey);
      const barStart = bar * 4.0;
      for (const [off, dur, role] of pattern) {
        const pitch = resolveBassRole(role, root, chord, localKey, nextRoot);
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

function snapToChordDiatonic(pitch, chord, key, lo, hi) {
  const scalePitches = theory.midiPitches(key, lo, hi);
  const inChord = scalePitches.filter((p) => theory.isChordTone(p, chord));
  const cands = inChord.length ? inChord : scalePitches;
  if (!cands.length) return pitch;
  let best = cands[0];
  for (const p of cands) {
    const da = Math.abs(p - pitch), db = Math.abs(best - pitch);
    if (da < db || (da === db && p < best)) best = p;
  }
  return best;
}

function nearestScalePitch(pitch, key, lo, hi) {
  const scalePitches = theory.midiPitches(key, lo, hi);
  if (!scalePitches.length) return pitch;
  let best = scalePitches[0];
  for (const p of scalePitches) {
    const da = Math.abs(p - pitch), db = Math.abs(best - pitch);
    if (da < db || (da === db && p < best)) best = p;
  }
  return best;
}

function adaptSnap(motif, chords4, key, lo, hi) {
  return motif.map(([off, dur, p]) => {
    const chord = chordForOffset(chords4, off);
    let q = p;
    if (!theory.isInScale(key, q)) q = nearestScalePitch(q, key, lo, hi);
    if (isStrong(off) && !theory.isChordTone(q, chord)) q = snapToChordDiatonic(q, chord, key, lo, hi);
    else if (!theory.isChordTone(q, chord) && theory.clashes(q, chord)) q = snapToChordDiatonic(q, chord, key, lo, hi);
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
    if (!theory.isInScale(key, q)) q = nearestScalePitch(q, key, lo, hi);
    if (!theory.isChordTone(q, chord) && (isStrong(off) || theory.clashes(q, chord))) q = snapToChordDiatonic(q, chord, key, lo, hi);
    return [off, dur, q];
  });
}

function motifRetrograde(motif, chords4, key, lo, hi) {
  const pitches = motif.map((m) => m[2]).reverse();
  return adaptSnap(motif.map(([off, dur], i) => [off, dur, pitches[i]]), chords4, key, lo, hi);
}

function motifOctaveJump(motif, chords4, key, lo, hi, rng) {
  const out = motif.map(([off, dur, p]) => {
    let q = p;
    const up = p + 12, down = p - 12;
    if (up <= hi && rng.random() < 0.58) q = up;
    else if (down >= lo && rng.random() < 0.35) q = down;
    return [off, dur, q];
  });
  return adaptSnap(out, chords4, key, lo, hi);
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
  if (c < 0.1) {
    if (rng.random() < 0.55) return mutateRhythm(rhythm, rng, 0.28);
    return rhythm.map(([o, d]) => [o, d]);
  }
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
  if (c <= 0.15 && !focusMelody) {
    // 창의력이 낮아도 시드에 따라 반복·전위·장식 중 하나로 조금씩 바꾼다.
    const options = lowOpts.length ? lowOpts : ['answer'];
    kind = rng.choice(options);
  } else if (c < 0.6 && !focusMelody) {
    const options = [...lowOpts, ...highOpts.slice(0, 4).filter((k) => !lowOpts.includes(k))];
    kind = rng.choice(options);
  } else kind = rng.choice(highOpts);
  if (kind === 'repeat') return adaptSnap(motif, chords4, key, lo, hi);
  if (kind === 'answer') return motifAnswer(motif, chords4, key, rng, center, lo, hi, temp, contourAmp, leapRelax);
  if (kind === 'sequence_up') return motifSequence(motif, chords4, key, lo, hi, rng.choice([1, 1, 2]));
  if (kind === 'sequence_down') return motifSequence(motif, chords4, key, lo, hi, rng.choice([-1, -2]));
  if (kind === 'ornament') return motifOrnament(motif, chords4, key, lo, hi, rng, false);
  if (kind === 'ornament_triplet') return motifOrnament(motif, chords4, key, lo, hi, rng, true);
  if (kind === 'retrograde') return motifRetrograde(motif, chords4, key, lo, hi);
  if (kind === 'octave_jump') return motifOctaveJump(motif, chords4, key, lo, hi, rng);
  return adaptSnap(motif, chords4, key, lo, hi);
}

function padChordSlice(barChords, startBar, n, fallbackIdx) {
  const out = [];
  const last = Math.min(barChords.length - 1, Math.max(0, fallbackIdx ?? startBar));
  for (let i = 0; i < n; i++) {
    const idx = Math.min(barChords.length - 1, startBar + i);
    out.push(barChords[idx] || barChords[last]);
  }
  while (out.length < n) out.push(out[out.length - 1]);
  return out;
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
    const secKey = sec.keyShift ? theory.transposeKey(key, sec.keyShift) : key;
    const rng = rngFor(seed, `melody:${sec.kind}:${sec.occurrence}:${sec.startBar}`);
    const pool = rhythms[sec.kind] || rhythms.A;
    const nPhr = Math.max(1, Math.ceil(sec.bars / 4));
    const secStartBeat = sec.startBar * 4.0;
    const secEndBeat = (sec.startBar + sec.bars) * 4.0;
    const phrases = [];
    let themeMotif = null;
    for (let ph = 0; ph < nPhr; ph++) {
      const startBar = sec.startBar + ph * 4;
      const cPh = padChordSlice(barChords, startBar, 4, sec.startBar);
      const baseRhythm = pool[(sec.occurrence + ph) % pool.length] || pool[0];
      const rhythm = mutateRhythm(baseRhythm, rng, c);
      const phraseCenter = sec.kind === 'B' ? center + 2.0 : (sec.kind === 'C' ? center - 1.0 : center);
      let motif = generateMotif(secKey, cPh, rhythm, rng, phraseCenter, lo, hi, temp, contourAmp, leapRelax);
      if (ph === 0 && themeMotif === null) themeMotif = motif;
      let phr;
      if (ph === 0) {
        if (focusMelody || rng.random() < 0.18 + 0.30 * c) {
          phr = motifOrnament(motif, cPh, secKey, lo, hi, rng, c > 0.55 && rng.random() < 0.45);
        } else phr = adaptSnap(motif, cPh, secKey, lo, hi);
      } else if (sec.kind === 'C') {
        phr = chooseVariation(themeMotif || motif, cPh, secKey, rng, phraseCenter, lo, hi, c,
          ['answer', 'ornament', 'sequence_up'],
          ['answer', 'ornament', 'ornament_triplet', 'sequence_up', 'sequence_down', 'retrograde', 'octave_jump'],
          focusMelody, temp, contourAmp, leapRelax);
      } else if (sec.kind === 'B') {
        phr = rng.random() < 0.45
          ? motifOrnament(motif, cPh, secKey, lo, hi, rng, c > 0.5 && rng.random() < 0.5)
          : chooseVariation(motif, cPh, secKey, rng, phraseCenter, lo, hi, c,
            ['repeat', 'answer', 'ornament'],
            ['ornament', 'ornament_triplet', 'sequence_up', 'sequence_down', 'answer', 'retrograde', 'octave_jump'],
            focusMelody, temp, contourAmp, leapRelax);
      } else {
        // A 구간: 첫 모티프를 반복·전위·역행·장식·옥타브 도약·콜앤리스폰스로 발전
        if (sec.occurrence >= 1 && ph === 0 && rng.random() < 0.5) {
          phr = motifOrnament(motif, cPh, secKey, lo, hi, rng, c > 0.55 && rng.random() < 0.5);
        } else {
          phr = chooseVariation(themeMotif || motif, cPh, secKey, rng, phraseCenter, lo, hi, c,
            ['answer', 'sequence_up', 'ornament'],
            ['answer', 'repeat', 'sequence_up', 'sequence_down', 'ornament', 'ornament_triplet', 'retrograde', 'octave_jump'],
            focusMelody, temp, contourAmp, leapRelax);
        }
      }
      phrases.push([ph * 4, phr]);
    }

    const baseVel = cfg.velocity + (sec.energy - 0.6) * 14.0;
    for (const [barOffset, phrase] of phrases) {
      for (const [off, dur, pitchIn] of phrase) {
        const absBeat = secStartBeat + barOffset * 4.0 + off;
        if (absBeat < secStartBeat - 1e-9 || absBeat >= secEndBeat - 1e-9) continue;
        const barIdx = Math.floor(absBeat / 4.0);
        const barEnd = (barIdx + 1) * 4.0;
        const d = Math.min(dur, barEnd - absBeat, secEndBeat - absBeat);
        if (d <= 0.05) continue;
        let p = pitchIn;
        const chord = barChords[Math.min(barIdx, barChords.length - 1)];
        const localKey = chord.localKey || secKey;
        if (!theory.isInScale(localKey, p)) p = nearestScalePitch(p, localKey, lo, hi);
        if (isStrong(absBeat) && !theory.isChordTone(p, chord)) p = snapToChordDiatonic(p, chord, localKey, lo, hi);
        else if (!theory.isChordTone(p, chord) && theory.clashes(p, chord)) p = snapToChordDiatonic(p, chord, localKey, lo, hi);
        const acc = baseVel + (Math.abs(off) < 1e-9 ? 6 : 0);
        const vel = clamp(acc + rng.randint(-4, 4), 30, 114);
        notes.push({ start: absBeat, duration: d * gate, pitch: p, velocity: vel, drum: null });
      }
    }
  }
  return notes;
}

// --- 드럼 -----------------------------------------------------------------

const DRUM_FALLBACK_VEL = {
  kick: 106, pulse: 80, snare: 90, rim: 64, clap: 80, hat: 68, ohat: 60, ride: 70,
  crash: 88, tom: 88, tom_hi: 92, tom_mid: 90, tom_lo: 90, shaker: 58, cowbell: 78,
  riser: 92, swell: 88,
};

function drumBaseVel(cfg, layer) {
  const v = cfg.velocities || {};
  if (v[layer] !== undefined) return Number(v[layer]);
  if (layer.startsWith('tom_')) return Number(v.tom ?? DRUM_FALLBACK_VEL[layer]);
  return Number(DRUM_FALLBACK_VEL[layer] ?? 84);
}

function pushDrumNote(notes, cfg, startBeat, layer, ratio, energy, dur = 0.25) {
  const pitch = GM_DRUM[layer];
  if (pitch === undefined) return;
  const base = drumBaseVel(cfg, layer);
  const vel = clamp(base * ratio * (0.78 + 0.22 * energy), 8, 127);
  notes.push({ start: Math.round(startBeat * 1e6) / 1e6, duration: dur, pitch, velocity: vel, drum: layer });
}

function patternToBar(notes, cfg, pattern, barBeat, sec, rng, opts = {}) {
  const energy = sec.energy;
  const focusHere = Boolean(opts.focusHere);
  const c = Number(opts.c || 0);
  const addedGhost = Boolean(opts.addedGhost);
  for (const [layer, stepsRaw] of Object.entries(pattern)) {
    const steps = String(stepsRaw);
    if (steps.length !== 16) throw new Error(`드럼 패턴 길이가 16이 아닙니다: ${sec.kind}/${layer} = ${steps.length}`);
    for (let i = 0; i < 16; i++) {
      const ch = steps[i];
      if (ch === '.') continue;
      if (!(ch in STEP_VEL)) throw new Error(`드럼 패턴 문자를 알 수 없습니다: ${ch}`);
      pushDrumNote(notes, cfg, barBeat + i * 0.25, layer, STEP_VEL[ch], energy);
    }
  }
  // 고스트 노트: 빈 칸에 아주 여린 소리(0.24~0.4)를 섞어 그루브를 찰지게
  if (!addedGhost) return;
  const ghostLayers = ['hat', 'shaker', 'rim', 'snare'];
  const pBase = 0.06 + 0.12 * c + (sec.kind === 'B' ? 0.06 : 0) + (focusHere ? 0.05 : 0);
  for (const layer of ghostLayers) {
    if (!(layer in pattern)) continue;
    const steps = String(pattern[layer]);
    for (let i = 0; i < 16; i++) {
      if (steps[i] !== '.') continue;
      if (layer === 'snare' && ![3, 7, 11, 15].includes(i)) continue;
      if (rng.random() < pBase) {
        const ratio = 0.24 + rng.random() * 0.15;
        pushDrumNote(notes, cfg, barBeat + i * 0.25, layer, ratio, energy, 0.25);
      }
    }
  }
  // 하이라이트 B: 오픈 햇/클랩 추가로 밀도 확실히 올림
  if (sec.kind === 'B' && !('ohat' in pattern) && ('hat' in pattern || 'shaker' in pattern)) {
    const baseLayer = 'hat' in pattern ? 'hat' : 'shaker';
    if (baseLayer === 'hat') {
      for (const slot of [2, 6, 10, 14]) {
        if (String(pattern.hat)[slot] === '.') pushDrumNote(notes, cfg, barBeat + slot * 0.25, 'ohat', 0.62, energy, 0.5);
      }
    }
  }
  if (sec.kind === 'B' && !('clap' in pattern) && ('snare' in pattern)) {
    const sn = String(pattern.snare);
    for (const slot of [4, 12]) {
      if (sn[slot] !== '.') pushDrumNote(notes, cfg, barBeat + slot * 0.25, 'clap', 0.66, energy, 0.25);
    }
  }
}

function removeDrumNotesInWindow(notes, startBeat, endBeat, keepLayers = []) {
  const keep = new Set(keepLayers);
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i];
    if (n.start >= startBeat - 1e-6 && n.start < endBeat - 1e-6 && !keep.has(n.drum)) notes.splice(i, 1);
  }
}

function stripPattern(pattern, allowed, dropLayers = []) {
  const drop = new Set(dropLayers);
  const out = {};
  for (const [l, steps] of Object.entries(pattern)) {
    if (allowed && !allowed.includes(l)) continue;
    if (drop.has(l)) continue;
    out[l] = steps;
  }
  return out;
}

function composeDrums(cfg, sections, seed, c = 0, focusHere = false, ctx = {}) {
  const notes = [];
  const genre = ctx.genre || 'lofi';
  const arrangement = ctx.arrangement || null;
  const fillIntensity = ctx.fillIntensity !== undefined ? Number(ctx.fillIntensity) : 60;
  const pool = GROOVE_POOLS[genre] || null;
  let grooveIdx = ctx.grooveIdx !== undefined ? Number(ctx.grooveIdx) : 0;
  if (pool && pool.length) grooveIdx = ((grooveIdx % pool.length) + pool.length) % pool.length;
  const mainPattern = pool && pool.length ? pool[grooveIdx] : (cfg.patterns.A || cfg.patterns.intro);
  const altPattern = pool && pool.length > 1 ? pool[(grooveIdx + 2) % pool.length] : (cfg.patterns.B || mainPattern);
  const rng = rngFor(seed, 'drums:variation');
  const rngFill = rngFor(seed, `drums:fill:${Math.round(fillIntensity)}`);
  const fillsMeta = [];
  const dropRegion = arrangement ? arrangement.regions.find((r) => r.id === 'drop') : null;
  const introRegion = arrangement ? arrangement.regions.find((r) => r.id === 'intro') : null;
  const outroRegion = arrangement ? arrangement.regions.find((r) => r.id === 'outro') : null;
  const dropStartBeat = dropRegion ? dropRegion.startBeat : null;
  const lastHighlightIdx = (() => {
    for (let i = sections.length - 1; i >= 0; i--) if (['A', 'B', 'C'].includes(sections[i].kind)) return i;
    return -1;
  })();
  let lastFillType = null;
  let fillCount = 0;

  // ---- 도입: 비움/가벼운 킥·햇만 + 패드·아르페지오가 공간을 채운다
  for (const sec of sections) {
    if (sec.kind !== 'intro') continue;
    const introPat = { ...(cfg.patterns.intro || {}) };
    // 시드 그루브의 가벼운 층(햇·셰이커·라이드)을 도입에도 반영해 곡마다 다르게
    for (const l of ['hat', 'shaker', 'ride']) {
      if (mainPattern[l] && (l in introPat)) introPat[l] = mainPattern[l];
      else if (mainPattern[l] && !('snare' in mainPattern) && l === 'shaker') introPat[l] = mainPattern[l];
    }
    const lightPat = stripPattern(introPat, null, ['snare', 'clap', 'cowbell']);
    const softOnly = stripPattern(lightPat, ['hat', 'shaker', 'ride', 'rim', 'pulse']);
    for (let bi = 0; bi < sec.bars; bi++) {
      const barBeat = (sec.startBar + bi) * 4.0;
      if (sec.bars >= 3 && bi === 0) continue; // 첫 마디는 드럼을 완전히 비운다
      const useSoft = bi < Math.max(1, Math.floor(sec.bars / 2));
      const pat = useSoft ? softOnly : lightPat;
      const patSave = { ...pat };
      if (useSoft) {
        for (const [l, steps] of Object.entries(pat)) patSave[l] = l === 'kick' || l === 'pulse' ? steps.replace(/[Xx]/g, 'o') : steps;
      }
      patternToBar(notes, cfg, patSave, barBeat, { ...sec, energy: 0.26 }, rng, { c, focusHere: false, addedGhost: false });
    }
  }

  // ---- 하이라이트(A/B/C): 씨드 그루브 + 고스트 + 밀도 변화
  for (const sec of sections) {
    if (!['A', 'B', 'C'].includes(sec.kind)) continue;
    let basePat = sec.kind === 'A' ? mainPattern : (sec.kind === 'B' ? altPattern : mainPattern);
    if (sec.kind === 'C') {
      basePat = stripPattern(mainPattern, ['kick', 'hat', 'shaker', 'rim', 'ride', 'pulse', 'ohat'], ['snare', 'clap', 'cowbell']);
      if (!Object.keys(basePat).length) basePat = { kick: 'X.......x.......', hat: 'o.o.o.o.o.o.o.o.' };
    }
    for (let bi = 0; bi < sec.bars; bi++) {
      const barBeat = (sec.startBar + bi) * 4.0;
      const isBlockStart = bi === 0 && (sec.kind === 'B' || sec.occurrence >= 1);
      const tbl = sec.kind === 'B' && bi >= Math.max(0, sec.bars - 1) ? 1.0 : 1.0;
      patternToBar(notes, cfg, basePat, barBeat, sec, rng, { c, focusHere, addedGhost: true, tbl });
      // B구간 또는 반복 A구간 첫 박: 크래시 + 강한 kick 보강
      if (isBlockStart || (sec.kind === 'B' && bi === 0)) {
        pushDrumNote(notes, cfg, barBeat, 'crash', 0.88 + 0.12 * (c * 0.5 + 0.5), sec.energy, 1.0);
      }
      if (sec.kind === 'B' && bi === sec.bars - 1) {
        // B 마지막 마디에는 오픈햇/고스트를 더해 절정감
        pushDrumNote(notes, cfg, barBeat + 3.5, 'ohat', 0.5, sec.energy, 0.5);
      }
    }
  }

  // ---- 후반: 스트립다운(킥·스네어 → 햇만 → 없음), 점점 작게
  for (const sec of sections) {
    if (sec.kind !== 'outro') continue;
    const fullSoft = stripPattern(mainPattern, ['kick', 'hat', 'shaker', 'rim', 'pulse', 'ohat'], ['snare', 'clap', 'cowbell', 'ride']);
    const hatsOnly = stripPattern(mainPattern, ['hat', 'shaker', 'rim', 'ride', 'pulse']);
    for (let bi = 0; bi < sec.bars; bi++) {
      const ratio = sec.bars <= 1 ? 0.4 : bi / (sec.bars - 1);
      const barBeat = (sec.startBar + bi) * 4.0;
      if (ratio >= 0.68) continue; // 마지막 구간은 드럼 완전히 빠짐
      const pat = ratio < 0.34 ? (Object.keys(fullSoft).length ? fullSoft : hatsOnly) : hatsOnly;
      if (!Object.keys(pat).length) continue;
      const decay = 1.0 - 0.5 * ratio;
      const tmpNotes = [];
      patternToBar(tmpNotes, cfg, pat, barBeat, { ...sec, energy: 0.24 + 0.10 * (1 - ratio) }, rng, { c: 0, focusHere: false, addedGhost: false });
      for (const n of tmpNotes) { n.velocity = clamp(n.velocity * decay, 8, 100); notes.push(n); }
    }
  }

  // ---- 메인 필인: 하이라이트 매 4마디(구간) 끝마다 (마지막 하이라이트는 후반 전환 필)
  const highlightSecs = sections.filter((s) => ['A', 'B', 'C'].includes(s.kind));
  for (let hi = 0; hi < highlightSecs.length; hi++) {
    const sec = highlightSecs[hi];
    const isLastHighlight = sec === sections[lastHighlightIdx];
    const blockBars = sec.bars;
    const fillBars = [];
    if (blockBars >= 8) fillBars.push(sec.startBar + 3);
    if (blockBars >= 4) fillBars.push(sec.startBar + blockBars - 1);
    else if (blockBars >= 2) fillBars.push(sec.startBar + blockBars - 1);
    for (const fb of fillBars) {
      const barBeat = fb * 4.0;
      if (isLastHighlight && fb === sec.startBar + blockBars - 1) {
        // 후반 진입 전 트랜지션 필: 탐 캐스케이드 + 심벌 스웰
        removeDrumNotesInWindow(notes, barBeat + 1.45, barBeat + 4.0, ['crash', 'riser']);
        const ev = buildOutroTransition({ intensity: fillIntensity });
        for (const e of ev) {
          pushDrumNote(notes, cfg, barBeat + e.t, e.layer, e.vel, sec.energy, e.dur ?? 0.25);
        }
        fillsMeta.push({ type: 'outroTransition', label: FILL_LABELS.outroTransition, bar: fb, baseBeat: barBeat, events: ev.length });
        lastFillType = 'outroTransition';
        continue;
      }
      // 시드·장르로 5~6종 이상 중 고르되 직전과 겹치지 않게
      let type = MAIN_FILL_TYPES[Math.floor(rngFill.random() * MAIN_FILL_TYPES.length) % MAIN_FILL_TYPES.length];
      let guard = 0;
      while (type === lastFillType && guard++ < 4) {
        type = MAIN_FILL_TYPES[Math.floor(rngFill.random() * MAIN_FILL_TYPES.length) % MAIN_FILL_TYPES.length];
      }
      removeDrumNotesInWindow(notes, barBeat + 1.45, barBeat + 4.0, ['crash', 'riser']);
      const ev = buildMainFill(type, { intensity: fillIntensity });
      for (const e of ev) pushDrumNote(notes, cfg, barBeat + e.t, e.layer, e.vel, sec.energy, e.dur ?? 0.25);
      fillsMeta.push({ type, label: FILL_LABELS[type], bar: fb, baseBeat: barBeat, events: ev.length });
      lastFillType = type;
      fillCount += 1;
    }
  }

  // ---- 도입 → 하이라이트 빌드업(가속 스네어 + 라이저)과 브레스 컷
  if (arrangement && introRegion && dropRegion && arrangement.buildStartBeat !== null && arrangement.buildStartBeat !== undefined) {
    const bStart = arrangement.buildStartBeat;
    const bEnd = arrangement.buildEndBeat !== null && arrangement.buildEndBeat !== undefined ? arrangement.buildEndBeat : dropRegion.startBeat;
    const buildBeats = Math.max(0.5, bEnd - bStart);
    // 빌드업 구간의 기존 드럼은 비우고 가속 스네어/탐/라이저로 채운다
    removeDrumNotesInWindow(notes, bStart, bEnd, []);
    const ev = buildIntroBuild({ buildBeats, intensity: fillIntensity });
    for (const e of ev) {
      pushDrumNote(notes, cfg, bStart + e.t, e.layer, e.vel, 0.85, e.dur ?? 0.25);
    }
    fillsMeta.push({ type: 'introBuild', label: FILL_LABELS.introBuild, bar: Math.floor(bStart / 4), baseBeat: bStart, events: ev.length });
    lastFillType = 'introBuild';
  }

  // ---- 드롭 첫 박: 최소 한 번은 강한 킥 + 크래시 히트
  if (dropStartBeat !== null && dropStartBeat !== undefined) {
    let hasKick = false, hasCrash = false;
    for (const n of notes) {
      if (Math.abs(n.start - dropStartBeat) < 0.02) {
        if (n.drum === 'kick' || n.drum === 'pulse') { hasKick = true; n.velocity = Math.max(n.velocity, 122); }
        if (n.drum === 'crash') { hasCrash = true; n.velocity = Math.max(n.velocity, 112); }
      }
    }
    if (!hasKick) pushDrumNote(notes, cfg, dropStartBeat, 'kick', 1.18, 1.0, 0.25);
    if (!hasCrash) {
      pushDrumNote(notes, cfg, dropStartBeat, 'crash', 1.42, 1.0, 1.0);
      if (notes.length) notes[notes.length - 1].velocity = Math.max(notes[notes.length - 1].velocity, 114);
    }
  }

  ctx.drumMeta = {
    grooveIdx: grooveIdx + 1,
    grooveName: (GROOVE_LABELS[genre] && GROOVE_LABELS[genre][grooveIdx]) || `Groove ${grooveIdx + 1}`,
    fills: fillsMeta,
    fillTypes: [...new Set(fillsMeta.map((f) => f.type))],
    fillCount,
  };
  return notes;
}

function humanizeDrums(tracks, seed) {
  const drum = tracks.find((t) => t.role === 'drums');
  if (!drum) return;
  const rng = rngFor(seed, 'drums:humanize');
  for (const n of drum.notes) {
    if (['kick', 'pulse', 'crash', 'riser', 'swell'].includes(n.drum)) continue;
    const jitter = (rng.random() - 0.5) * 0.018; // 약 ±0.009박(10~15ms)
    n.start = Math.max(0, Math.round((n.start + jitter) * 1e6) / 1e6);
    n.velocity = clamp(n.velocity + rng.randint(-3, 3), 6, 127);
  }
}

function ensureKickBassAlignment(tracks, barChords, key) {
  const drums = tracks.find((t) => t.role === 'drums');
  const bass = tracks.find((t) => t.role === 'bass');
  if (!drums || !bass) return;
  const bassStarts = bass.notes.map((n) => n.start);
  const barOf = (beat) => Math.max(0, Math.min(barChords.length - 1, Math.floor((beat + 1e-6) / 4.0)));
  const additions = [];
  for (const k of drums.notes) {
    if (k.drum !== 'kick' && k.drum !== 'pulse') continue;
    if (bassStarts.some((bs) => Math.abs(bs - k.start) < 0.02)) continue;
    const chord = barChords[barOf(k.start)];
    const pitch = bassRootFor(chord, chord.localKey || key);
    additions.push({
      start: k.start,
      duration: 0.5,
      pitch,
      velocity: clamp(Math.min(112, k.velocity), 60, 112),
      drum: null,
    });
    bassStarts.push(k.start);
  }
  if (additions.length) {
    bass.notes.push(...additions);
    bass.notes.sort((a, b) => (a.start - b.start) || (a.pitch - b.pitch));
  }
}

// --- 조립 -----------------------------------------------------------------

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

// --- 초소형 AI 멜로디 (melody_v2) + AI·알고리즘 변주 ------------------------

function pcsToMask(pcs) {
  let m = 0;
  for (const pc of pcs || []) m |= 1 << (((pc | 0) % 12 + 12) % 12);
  return m >>> 0;
}

function composeAiMelody(pcfg, key, genre, sections, barChords, seed, creativity, aiTemperature, aiTopK, focusMelody) {
  const lo = Number(pcfg.range[0]);
  const hi = Number(pcfg.range[1]);
  const gate = Number(pcfg.gate ?? 0.92);
  const baseVel = Number(pcfg.velocity ?? 78);
  const genreIdx = melodyV2GenreIndex(genre);
  if (genreIdx < 0) throw new Error(`melody_v2 has no genre: ${genre}`);
  // v2 는 절대 MIDI 69~84 · 절대 pc 좌표계 + 으뜸음(tonic)·스케일 모드 조건이라 v1 같은 이조가 필요 없다.
  const modeIdx = melodyV2ModeIndex(key.mode);
  const tonicPc = ((key.tonicPc % 12) + 12) % 12;
  let lastBIdx = -1;
  for (let i = sections.length - 1; i >= 0; i--) { if (sections[i].kind === 'B') { lastBIdx = i; break; } }
  const chordAt = (bar) => barChords[Math.max(0, Math.min(barChords.length - 1, bar))] || barChords[0];
  const refs = [];
  for (let si = 0; si < sections.length; si++) {
    const sec = sections[si];
    if (!['intro', 'A', 'B', 'C', 'outro'].includes(sec.kind)) continue;
    const nPhr = Math.max(1, Math.ceil(sec.bars / 4));
    const energy = melodyV2Energy(sec.kind, sec.occurrence ?? 0, si === lastBIdx);
    for (let ph = 0; ph < nPhr; ph++) {
      const startBar = sec.startBar + ph * 4;
      const barsInPhrase = Math.min(4, sec.startBar + sec.bars - startBar);
      const roots = [], masks = [], nextRoots = [], nextMasks = [];
      for (let b = 0; b < 4; b++) {
        const chord = chordAt(startBar + b);
        const next = chordAt(startBar + b + 1); // 한 마디 미리 보기 (곡 끝이면 마지막 마디 코드 반복)
        roots.push(((chord.rootPc % 12) + 12) % 12);
        masks.push(pcsToMask(chord.pcs));
        nextRoots.push(((next.rootPc % 12) + 12) % 12);
        nextMasks.push(pcsToMask(next.pcs));
      }
      refs.push({
        kind: sec.kind, roots, masks, nextRoots, nextMasks, energy,
        startBar, barsInPhrase, secEndBeat: (startBar + barsInPhrase) * 4,
      });
    }
  }
  const rng = rngFor(seed, `ai:melody:${creativity}`);
  const gen = melodyV2SamplePhrases({
    genre, genreIdx, modeIdx, tonicPc, creativity: creativity / 100.0,
    phrases: refs.map((r) => ({
      kind: r.kind, energy: r.energy, roots: r.roots, masks: r.masks, nextRoots: r.nextRoots, nextMasks: r.nextMasks,
    })),
    temperature: aiTemperature === null || aiTemperature === undefined || aiTemperature === '' ? null : Number(aiTemperature),
    topK: aiTopK === null || aiTopK === undefined ? 10 : Number(aiTopK),
    seed, rng: () => rng.random(), forceFirstNote: true,
  });
  const rawNotes = [];
  for (let i = 0; i < refs.length; i++) {
    const ref = refs[i];
    const phrase = gen.phrases[i];
    const modelNotes = phrase.notes; // [{startStep, steps, pitch}] 절대 MIDI 69..84 그대로
    for (const n of modelNotes) {
      const startBeat = ref.startBar * 4.0 + n.startStep * 0.25;
      if (startBeat >= ref.secEndBeat - 1e-9) continue;
      const dur = Math.min(n.steps * 0.25, ref.secEndBeat - startBeat);
      rawNotes.push({ start: startBeat, dur, pitch: n.pitch });
    }
  }
  const secEnergyByBar = [];
  for (const sec of sections) for (let i = 0; i < sec.bars; i++) secEnergyByBar[sec.startBar + i] = sec.energy;
  const rngVel = rngFor(seed, `ai:vel:${creativity}`);
  const out = [];
  for (const raw of rawNotes) {
    const bar = Math.max(0, Math.min(barChords.length - 1, Math.floor((raw.start + 1e-6) / 4.0)));
    const chord = barChords[bar];
    const localKey = chord.localKey || key;
    let p = Math.trunc(Math.max(lo, Math.min(hi, Math.round(raw.pitch))));
    if (!theory.isInScale(localKey, p)) p = nearestScalePitch(p, localKey, lo, hi);
    const strong = isStrong(raw.start);
    if (strong && !theory.isChordTone(p, chord)) p = snapToChordDiatonic(p, chord, localKey, lo, hi);
    else if (!theory.isChordTone(p, chord) && theory.clashes(p, chord)) p = snapToChordDiatonic(p, chord, localKey, lo, hi);
    if (!theory.isInScale(localKey, p)) p = nearestScalePitch(p, localKey, lo, hi);
    const barEnd = (bar + 1) * 4.0;
    const d = Math.min(raw.dur, barEnd - raw.start) * gate;
    if (d <= 0.05) continue;
    const energy = secEnergyByBar[bar] !== undefined ? secEnergyByBar[bar] : 0.8;
    const onDown = Math.abs(raw.start - Math.round(raw.start)) < 1e-9 && Math.round(raw.start) % 4 === 0;
    const vel = clamp(baseVel + (energy - 0.6) * 14.0 + (onDown ? 6.0 : 0.0) + rngVel.randint(-4, 4), 30, 114);
    out.push({ start: raw.start, duration: d, pitch: p, velocity: vel, drum: null });
  }
  const stats = {
    model: 'melody_v2', params: MELODY_V2_PARAMS, binBytes: MELODY_V2_BIN_BYTES, scheme: MELODY_V2_SCHEME,
    trainSongs: MELODY_V2_TRAIN_SONGS, trainPhrases: MELODY_V2_TRAIN_PHRASES,
    genre, genreIdx, mode: key.mode, modeIdx, tonicPc,
    sectionKinds: [...new Set(refs.map((r) => r.kind))],
    phraseCount: refs.length, rawNotes: rawNotes.length, finalNotes: out.length,
    temperature: gen.temperature, topK: gen.topK,
  };
  return { notes: out, stats };
}

function sectionForBeat(sections, beat) {
  for (const s of sections) {
    const a = s.startBar * 4.0, b = (s.startBar + s.bars) * 4.0;
    if (beat >= a - 1e-6 && beat < b - 1e-6) return s;
  }
  return null;
}

function composeIntroPreview(mainNotes, introRegion, barChords, key, arrangement, seed) {
  if (!introRegion || introRegion.bars < 2 || !mainNotes.length) return [];
  const introStart = introRegion.startBeat;
  const introEnd = introRegion.endBeat;
  const buildStart = arrangement.buildStartBeat !== null && arrangement.buildStartBeat !== undefined ? arrangement.buildStartBeat : introEnd;
  const cutStart = arrangement.breathCut ? arrangement.breathCut.startBeat : introEnd;
  const hardEnd = Math.min(buildStart, cutStart);
  if (hardEnd - introStart < 2) return [];
  // 도입 후반(빌드업 앞)에 메인 모티프를 조용히 미리 들려준다.
  const windowLen = Math.min(8, hardEnd - introStart);
  const previewStart = hardEnd - windowLen;
  const dropStart = (() => {
    const r = arrangement.regions.find((x) => x.id === 'drop');
    return r ? r.startBeat : introEnd;
  })();
  const srcEnd = dropStart + Math.min(8, windowLen);
  const src = mainNotes.filter((n) => n.start >= dropStart - 1e-6 && n.start < srcEnd - 1e-6).slice(0, 8);
  if (!src.length) return [];
  const firstSrc = src[0].start;
  const out = [];
  for (const n of src) {
    const t = previewStart + (n.start - firstSrc);
    if (t >= hardEnd - 0.06) continue;
    const bar = Math.max(0, Math.min(barChords.length - 1, Math.floor(t / 4.0)));
    const chord = barChords[bar];
    const localKey = chord.localKey || key;
    let p = Math.min(84, Math.max(69, n.pitch));
    if (!theory.isInScale(localKey, p)) p = nearestScalePitch(p, localKey, 69, 84);
    if (isStrong(t) && !theory.isChordTone(p, chord)) p = snapToChordDiatonic(p, chord, localKey, 69, 84);
    else if (!theory.isChordTone(p, chord) && theory.clashes(p, chord)) p = snapToChordDiatonic(p, chord, localKey, 69, 84);
    const d = Math.max(0.08, Math.min(n.duration * 0.85, hardEnd - t, (bar + 1) * 4 - t));
    out.push({ start: t, duration: d, pitch: p, velocity: clamp(n.velocity * 0.55, 28, 72), drum: null });
  }
  return out;
}

function composeOutroEcho(mainNotes, outroRegion, barChords, key, arrangement) {
  if (!outroRegion || outroRegion.bars < 1 || !mainNotes.length) return [];
  const outStart = outroRegion.startBeat;
  const outEnd = outroRegion.endBeat;
  const echoLen = Math.min(4, outEnd - outStart);
  if (echoLen < 1) return [];
  const srcStart = outStart - 4;
  const src = mainNotes.filter((n) => n.start >= srcStart - 1e-6 && n.start < outStart - 1e-6).slice(0, 7);
  if (!src.length) return [];
  const firstSrc = src[0].start;
  const out = [];
  for (const n of src) {
    const rel = n.start - firstSrc;
    const t = outStart + rel;
    if (t >= outStart + echoLen - 0.06) continue;
    const bar = Math.max(0, Math.min(barChords.length - 1, Math.floor(t / 4.0)));
    const chord = barChords[bar];
    const localKey = chord.localKey || key;
    let p = Math.min(84, Math.max(69, n.pitch));
    if (!theory.isInScale(localKey, p)) p = nearestScalePitch(p, localKey, 69, 84);
    if (isStrong(t) && !theory.isChordTone(p, chord)) p = snapToChordDiatonic(p, chord, localKey, 69, 84);
    else if (!theory.isChordTone(p, chord) && theory.clashes(p, chord)) p = snapToChordDiatonic(p, chord, localKey, 69, 84);
    const fade = 1.0 - 0.45 * (rel / Math.max(1, echoLen));
    const d = Math.max(0.08, Math.min(n.duration * 0.8, (bar + 1) * 4 - t, outEnd - t));
    out.push({ start: t, duration: d, pitch: p, velocity: clamp(n.velocity * 0.62 * fade, 24, 78), drum: null });
  }
  return out;
}

function applyMelodyDropExtras(melodyNotes, sections, barChords, key, arrangement, seed, c) {
  // 하이라이트의 B(절정) 구간에 리드를 한 옥타브 겹쳐 소리를 더 꽉 채운다.
  const drop = arrangement.regions.find((r) => r.id === 'drop');
  if (!drop) return [];
  const out = [];
  for (const n of melodyNotes) {
    const sec = sectionForBeat(sections, n.start);
    if (!sec || !['A', 'B', 'C'].includes(sec.kind)) continue;
    if (!(sec.kind === 'B' || sec.energy >= 0.98)) continue;
    let p2;
    if (n.pitch <= 72) p2 = n.pitch + 12;
    else if (n.pitch >= 76) p2 = n.pitch - 12;
    else p2 = n.pitch;
    if (p2 < 60 || p2 > 84 || p2 === n.pitch) continue;
    // 같은 pitch class 이므로 화성·스케일은 자동으로 맞는다.
    out.push({ start: n.start, duration: n.duration * 0.88, pitch: p2, velocity: clamp(n.velocity * 0.66, 20, 100), drum: null });
  }
  return out;
}

function composeCounterMelody(coreNotes, sections, barChords, key, seed, c, arrangement) {
  const out = [];
  if (!coreNotes.length) return out;
  const rng = rngFor(seed, 'melody:counter');
  const drop = arrangement.regions.find((r) => r.id === 'drop');
  if (!drop) return out;
  let idx = 0;
  for (const n of coreNotes) {
    const sec = sectionForBeat(sections, n.start);
    if (!sec || !['A', 'B', 'C'].includes(sec.kind)) continue;
    if (!(sec.kind === 'B' || sec.energy >= 0.95)) continue;
    idx += 1;
    if (idx % 2 === 0 && rng.random() < 0.35) continue; // 너무 촘촘하지 않게
    const start = n.start + 0.5;
    if (start >= (sec.startBar + sec.bars) * 4.0 - 0.1) continue;
    const bar = Math.max(0, Math.min(barChords.length - 1, Math.floor((start + 1e-6) / 4.0)));
    const chord = barChords[bar];
    const localKey = chord.localKey || key;
    let p = theory.transposeDiatonic(localKey, n.pitch, -2);
    while (p < 60) p += 12;
    while (p > 84) p -= 12;
    if (!theory.isInScale(localKey, p)) p = nearestScalePitch(p, localKey, 60, 84);
    if (isStrong(start) && !theory.isChordTone(p, chord)) p = snapToChordDiatonic(p, chord, localKey, 60, 84);
    else if (!theory.isChordTone(p, chord) && theory.clashes(p, chord)) p = snapToChordDiatonic(p, chord, localKey, 60, 84);
    const d = Math.max(0.1, Math.min(n.duration * 0.7, (bar + 1) * 4 - start));
    out.push({ start, duration: d, pitch: p, velocity: clamp(n.velocity * 0.56, 22, 84), drum: null });
  }
  return out;
}

function applyBreathCut(tracks, arrangement) {
  const cut = arrangement && arrangement.breathCut;
  if (!cut) return;
  const a = cut.startBeat, b = cut.endBeat;
  for (const tr of tracks) {
    for (let i = tr.notes.length - 1; i >= 0; i--) {
      const n = tr.notes[i];
      if (n.start >= a - 1e-6 && n.start < b - 1e-6) {
        tr.notes.splice(i, 1);
      } else if (n.start < a - 1e-6 && n.start + n.duration > a + 1e-6) {
        n.duration = Math.max(0, Math.min(n.duration, a - n.start));
        if (n.duration < 0.05) tr.notes.splice(i, 1);
      }
    }
  }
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
    arrangement: arrangementReq = null, aiMelody = false, aiTemperature = null,
    aiTopK = 10, fillIntensity = 60,
  } = opts;

  if (!(genre in GENRES)) throw new Error(`알 수 없는 장르: ${genre} (가능: ${Object.keys(GENRES).join(', ')})`);
  const cfg = GENRES[genre];
  const seedInt = Math.trunc(seed);
  const creat = Math.trunc(Math.max(0, Math.min(100, Math.trunc(creativity))));
  const c = creat / 100.0;
  const focusNorm = normalizeFocus(focus);
  const disabled = new Set(partsOff || []);
  const unknownParts = [...disabled].filter((p) => !PART_NAMES.includes(p));
  if (unknownParts.length) throw new Error(`끄는 악기 이름을 알 수 없습니다: ${unknownParts.join(', ')}`);
  const enabledParts = cfg.parts.filter((p) => !disabled.has(p));

  // --- 마스터 시드: 조성(키·스케일 모드)과 템포도 함께 바뀐다
  let key;
  if (keyName !== null && keyName !== undefined && String(keyName).trim() !== '') {
    key = theory.parseKey(keyName);
  } else {
    const rem = GENRE_REMIX[genre];
    if (rem && rem.keyTonics && rem.keyTonics.length && rem.modes && rem.modes.length) {
      const rk = rngFor(seedInt, 'remix:key');
      const tonic = rk.choice(rem.keyTonics);
      const mode = rk.choice(rem.modes);
      const token = mode === 'major' ? tonic : (mode === 'minor' ? `${tonic}m` : `${tonic} ${mode}`);
      key = theory.parseKey(token);
    } else {
      key = theory.parseKey(cfg.default_key);
    }
  }

  let tempo;
  const bpmRaw = (bpm === null || bpm === undefined || String(bpm).trim() === '') ? null : Number(bpm);
  if (bpmRaw !== null) tempo = bpmRaw;
  else tempo = suggestTempo(genre, seedInt);
  if (!Number.isFinite(tempo) || tempo < 30 || tempo > 220) {
    throw new Error(`템포는 30~220 BPM 사이여야 합니다: ${tempo}`);
  }

  // --- 구조: 도입 / 하이라이트(여러 블록) / 후반
  let sections, totalBars, arrReqBits;
  if (sectionsSpec) {
    const kinds = parseSectionsSpec(sectionsSpec);
    [sections, totalBars] = planCustomStructure(kinds);
    const sumBars = (pred) => sections.filter(pred).reduce((s, x) => s + x.bars, 0);
    arrReqBits = {
      introBars: sumBars((s) => s.kind === 'intro'),
      dropBars: sumBars((s) => ['A', 'B', 'C'].includes(s.kind)),
      outroBars: sumBars((s) => s.kind === 'outro'),
      mode: 'custom',
    };
  } else if (arrangementReq && ['introBars', 'dropBars', 'outroBars'].every((k) => Number.isFinite(Number(arrangementReq[k])))) {
    const planned = planSliderSections(0, {
      genre, introBars: Number(arrangementReq.introBars), dropBars: Number(arrangementReq.dropBars),
      outroBars: Number(arrangementReq.outroBars), rng: rngFor(seedInt, 'structure:blocks'),
    });
    sections = planned.sections; totalBars = planned.totalBars;
    arrReqBits = { introBars: planned.introBars, dropBars: planned.dropBars, outroBars: planned.outroBars, mode: 'fixed' };
  } else {
    const targetBars = Number(length) * tempo / 240.0;
    const bars = planAutoArrangement(targetBars, rngFor(seedInt, 'structure:arrangement'));
    const planned = planSliderSections(0, {
      genre, introBars: bars.introBars, dropBars: bars.dropBars, outroBars: bars.outroBars,
      rng: rngFor(seedInt, 'structure:blocks'),
    });
    sections = planned.sections; totalBars = planned.totalBars;
    arrReqBits = { introBars: bars.introBars, dropBars: bars.dropBars, outroBars: bars.outroBars, mode: 'auto' };
  }
  const regions = regionsFromSections(sections);
  const arrangement = {
    ...buildArrangementFx(seedInt, regions, { fillIntensity }),
    ...arrReqBits,
    targetBars: Math.round((Number(length) * tempo / 240.0) * 100) / 100,
  };

  // --- 코드 진행 + 음색/그루브 변주 고르기
  const remix = buildRemixConfig(genre, cfg, seedInt, creat);
  const rngChords = rngFor(seedInt, `chords:${creat}`);
  const [barChords, chordInfo, chordMeta] = buildBarChordsCreative(key, sections, cfg, rngChords, c, genre, remix);
  const voicings = buildVoicings(barChords, rngFor(seedInt, 'voicing'),
    Number(cfg.chords.voicing[0]), Number(cfg.chords.voicing[1]));
  const partConfigs = {};
  for (const part of cfg.parts) partConfigs[part] = remixPartConfig(part, cfg[part], remix.timbres, seedInt);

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

  let aiStats = null;
  let counterInstrument = null;
  let drumMeta = null;
  const defaultKey = theory.parseKey(cfg.default_key);

  for (const part of enabledParts) {
    const pcfg = partConfigs[part];
    if (!pcfg) continue;
    const rng = rngFor(seedInt, `part:${part}`);
    const instrument = pcfg.instrument ?? '';
    if (part === 'melody') {
      const focusHere = focusNorm.includes('melody') || (focusNorm.includes('piano') && instrument === 'lead_piano');
      let notes = [];
      if (aiMelody) {
        try {
          const aiRes = composeAiMelody(pcfg, key, genre, sections, barChords, seedInt, creat,
            aiTemperature, aiTopK, focusHere);
          if (aiRes.notes.length) { notes = aiRes.notes; aiStats = aiRes.stats; }
        } catch (err) {
          aiStats = { error: String((err && err.message) || err) };
        }
      }
      if (!notes.length) notes = composeMelody(pcfg, key, sections, barChords, seedInt, creat, focusHere);
      const coreNotes = notes.map((n) => ({ ...n }));
      const introR = arrangement.regions.find((r) => r.id === 'intro');
      const outroR = arrangement.regions.find((r) => r.id === 'outro');
      const preview = composeIntroPreview(coreNotes, introR, barChords, key, arrangement, seedInt);
      const echo = composeOutroEcho(coreNotes, outroR, barChords, key, arrangement);
      const lifted = applyMelodyDropExtras(notes, sections, barChords, key, arrangement, seedInt, c);
      notes = notes.concat(preview, echo, lifted);
      if (notes.length) tracks.push(makeTrack(pcfg, 'melody', notes));
      // AI든 알고리즘이든, 하이라이트에서 콜앤리스폰스 카운터 멜로디를 한 겹 얹는다.
      const counterNotes = composeCounterMelody(coreNotes, sections, barChords, key, seedInt, c, arrangement);
      if (counterNotes.length) {
        const counterPool = ['vibes', 'pluck_soft', 'guitar_pluck', 'lead_soft', 'synth_pluck', 'lead_synth'];
        const crng = rngFor(seedInt, 'remix:counter');
        const pool = counterPool.filter((x) => x !== instrument);
        const cInstr = pool[crng.randrange(0, pool.length)] || 'vibes';
        counterInstrument = cInstr;
        const clabel = INSTRUMENT_LABELS[cInstr] || cInstr;
        const counterCfg = {
          instrument: cInstr, program: Math.trunc(pcfg.program ?? 0), track: `Counter (${clabel})`,
          gain: Math.round(Number(pcfg.gain ?? 0.5) * 0.42 * 1000) / 1000,
          pan: Math.max(-0.5, Math.min(0.5, -(Number(pcfg.pan ?? 0)) * 0.9)),
          reverb: Math.min(1, Number(pcfg.reverb ?? 0.2) * 1.15 + 0.06),
          delay: Math.min(1, Number(pcfg.delay ?? 0.1) * 1.2 + 0.08),
          delayBeats: 0.5, lowpass: pcfg.lowpass ?? null, highpass: null,
        };
        tracks.push(makeTrack(counterCfg, 'melody', counterNotes));
      }
      continue;
    }
    let notes = [];
    let focusHere = false;
    if (part === 'chords') {
      focusHere = focusNorm.includes('chords') || (focusNorm.includes('piano') && ['epiano', 'lead_piano'].includes(instrument));
      notes = composeChords(pcfg, sections, voicings, rng, c, focusHere);
    } else if (part === 'pad') {
      notes = composePad(pcfg, sections, voicings, barChords);
    } else if (part === 'arp') {
      focusHere = focusNorm.includes('arp') || (focusNorm.includes('guitar') && instrument === 'guitar_pluck');
      notes = composeArp(pcfg, sections, voicings, rng, c, focusHere);
    } else if (part === 'bass') {
      notes = composeBass(pcfg, key, sections, barChords, rng, c);
    } else if (part === 'drums') {
      focusHere = focusNorm.includes('drums');
      const ctx = { genre, arrangement, barChords, fillIntensity, grooveIdx: remix.grooveIdx };
      notes = composeDrums(pcfg, sections, seedInt, c, focusHere, ctx);
      drumMeta = ctx.drumMeta;
    }
    if (notes.length) tracks.push(makeTrack(pcfg, part, notes));
  }

  // --- 기타 강조: 기타 트랙이 없는 장르면 기타 아르페지오 트랙을 새로 넣는다
  const hasGuitar = enabledParts.some((p) => ['chords', 'arp', 'melody', 'pad'].includes(p)
    && (partConfigs[p]?.instrument === 'guitar_pluck'));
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

  // --- 브레스 컷(도입 끝 1~2박 무음), 스윙, 드럼 휴머나이징, 킥-베이스 정렬
  applyBreathCut(tracks, arrangement);
  const genreSwing = Number(cfg.swing ?? 0.0);
  let effectiveSwing;
  if (swing !== null && swing !== undefined) effectiveSwing = Math.max(0.0, Math.min(0.30, Number(swing)));
  else effectiveSwing = genreSwing * (0.6 + 0.8 * c);
  effectiveSwing = Math.round(effectiveSwing * 1e4) / 1e4;
  applySwing(tracks, effectiveSwing);
  humanizeDrums(tracks, seedInt);
  ensureKickBassAlignment(tracks, barChords, key);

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
    timbres: { ...remix.timbres, ...(counterInstrument ? { counter: counterInstrument } : {}) },
    groove: drumMeta ? { index: drumMeta.grooveIdx, name: drumMeta.grooveName } : null,
    fills: drumMeta ? drumMeta.fills : [],
    fillTypes: drumMeta ? drumMeta.fillTypes : [],
    fillCount: drumMeta ? drumMeta.fillCount : 0,
    modulation: chordMeta.modulation,
    ai: aiStats && !aiStats.error
      ? { ...aiStats, enabled: true }
      : { enabled: false, requested: Boolean(aiMelody), ...(aiStats && aiStats.error ? { error: aiStats.error } : {}) },
    arrangementMode: arrangement.mode,
    fillIntensity: Number(fillIntensity),
    counterMelody: Boolean(counterInstrument),
  };

  return {
    title, genre, key, bpm: tempo, seed: seedInt, bars: totalBars,
    targetLength: Number(length), sections, barChords, tracks, genreCfg: cfg, markers, meta,
    arrangement,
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
        const localKey = chord.localKey || key;
        melodyTotal++;
        if (theory.isInScale(localKey, e.pitch)) melodyScale++;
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
        const localKey = chord.localKey || key;
        bassTotal++;
        if (theory.isInScale(localKey, e.pitch) && !theory.clashes(e.pitch, chord)) bassOk++;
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

function drumTom(kit, rng, opts = {}) {
  const { length = 0.45, f0 = 150.0, f1 = 78.0, sweep = 0.05, tau = 0.16, lp = 2500.0 } = opts;
  const n = Math.trunc(length * SR);
  const s = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const phase = 2.0 * Math.PI * (f1 * t + (f0 - f1) * sweep * (1.0 - Math.exp(-t / sweep)));
    s[i] = Math.sin(phase) * (1.0 - Math.exp(-t / 0.002)) * Math.exp(-t / tau);
  }
  const out = fftFilter(s, { lowpass: lp, order: 1 });
  tailFade(out, 0.01 * SR);
  return normalizePeak(out);
}

function drumRiser(kit, rng) {
  // 브레스 컷/드롭 직전을 향해 올라가는 필터 노이즈 + 상승 사인 스웹
  const dur = 2.0, n = Math.trunc(dur * SR);
  const noise = fftFilter(noiseArray(rng, n), { highpass: 600.0, lowpass: 9500.0, order: 2 });
  const sd = stdDev(noise);
  const s = new Float32Array(n);
  let phase = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, p = t / dur;
    const env = Math.pow(p, 2.1) * (1.0 - Math.exp(-t / 0.02));
    const freq = 160.0 + 1900.0 * p * p;
    phase += 2.0 * Math.PI * freq / SR;
    s[i] = ((noise[i] / (sd + 1e-9)) * 0.62 + 0.38 * Math.sin(phase)) * env;
  }
  tailFade(s, 0.012 * SR);
  return normalizePeak(s);
}

function drumSwell(kit, rng) {
  // 후반 전환용 리버스 심벌 스웰: 천천히 부풀었다가 마지막에 살짝 꺾인다
  const dur = 1.8, n = Math.trunc(dur * SR);
  const noise = fftFilter(noiseArray(rng, n), { highpass: 2600.0, lowpass: 12000.0, order: 2 });
  const sd = stdDev(noise);
  const s = new Float32Array(n);
  const peakAt = 0.82;
  for (let i = 0; i < n; i++) {
    const t = i / SR, p = t / dur;
    const env = p <= peakAt
      ? Math.pow(p / peakAt, 2.3)
      : Math.exp(-(p - peakAt) * dur / 0.22);
    s[i] = (noise[i] / (sd + 1e-9)) * env;
  }
  tailFade(s, 0.02 * SR);
  return normalizePeak(s);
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
  tom_hi: (kit, rng) => drumTom(kit, rng, { length: 0.30, f0: 235.0, f1: 140.0, sweep: 0.035, tau: 0.10, lp: 4200.0 }),
  tom_mid: (kit, rng) => drumTom(kit, rng, { length: 0.38, f0: 168.0, f1: 96.0, sweep: 0.045, tau: 0.13, lp: 3200.0 }),
  tom_lo: (kit, rng) => drumTom(kit, rng, { length: 0.48, f0: 118.0, f1: 62.0, sweep: 0.058, tau: 0.17, lp: 2200.0 }),
  riser: drumRiser,
  swell: drumSwell,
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

/** 코드 기호에서 장식(7·maj7·sus4…)을 떼어 뱃지용 짧은 로마숫자 진행으로. */
export function compactProgression(symbols) {
  if (!symbols || !symbols.length) return '-';
  return symbols.slice(0, 4).map((s) => {
    const raw = String(s).trim();
    const slash = raw.indexOf('/');
    const core = slash > 0 ? raw.slice(0, slash) : raw;
    const target = slash > 0 ? raw.slice(slash + 1) : '';
    const m = /^([ivIV]+)/.exec(core);
    const roman = m ? m[1] : core;
    return target ? `${roman}/${target}` : roman;
  }).join('-');
}

export function seedBadge(song) {
  const m = song.meta || {};
  const ai = m.ai && m.ai.enabled ? 'ON' : 'OFF';
  const groove = m.groove ? m.groove.index : '-'
  let prog = '-';
  const cp = m.chordProgressions || [];
  const hl = cp.find((c) => ['A1', 'B1', 'A'].includes(c.label)) || cp.find((c) => c.symbols && c.symbols.length) || cp[0];
  if (hl) prog = compactProgression(hl.symbols);
  const keyShort = song.key.name;
  return `Seed #${song.seed} · ${keyShort} · ${formatNum(song.bpm)} BPM · ${prog} · Groove ${groove} · AI ${ai}`;
}

/** 사람이 읽는 요약 (진행 상태·결과 카드에 쓴다). */
export function summarizeSong(song) {
  const secs = song.sections.map((s) => `${s.label}(${s.bars})`).join(' → ');
  const arr = song.arrangement || null;
  const m = song.meta || {};
  return {
    title: song.title,
    genre: song.genre,
    genreTitle: song.genreCfg.title,
    key: theory.label(song.key),
    keyShort: song.key.name,
    mode: song.key.scaleMode || song.key.mode,
    bpm: song.bpm,
    bars: song.bars,
    bodySec: Math.round(song.bars * 4 * (60 / song.bpm) * 10) / 10,
    sections: secs,
    chords: m.chordProgressions.map((c) => `${c.label}: ${c.symbols.join(' ')}${c.keyShift ? ` (+${c.keyShift} 전조)` : ''}`),
    tracks: song.tracks.map((t) => ({ name: t.name, role: t.role, notes: t.notes.length, instrument: t.instrument })),
    swing: m.swing,
    creativity: m.creativity,
    focus: m.focus,
    arrangement: arr ? {
      mode: arr.mode, introBars: arr.introBars, dropBars: arr.dropBars, outroBars: arr.outroBars,
      regions: arr.regions.map((r) => ({ id: r.id, label: r.label, startBar: r.startBar, bars: r.bars, startBeat: r.startBeat, endBeat: r.endBeat })),
      breathCut: arr.breathCut,
    } : null,
    ai: m.ai || null,
    groove: m.groove || null,
    fills: m.fills || [],
    fillTypes: m.fillTypes || [],
    timbres: m.timbres || null,
    modulation: m.modulation || 0,
    seedBadge: seedBadge(song),
  };
}
