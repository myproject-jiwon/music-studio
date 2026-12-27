// 183KB AI·변주·전체 시드 리믹스·도입/하이라이트/후반 구조·필인 테스트
//   node test/remix.test.mjs
//
// 실제 오디오 합성(악기·드럼을 Node에서 직접 섞음)으로 RMS 에너지와 오디오 해시를 확인한다.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  compose, validateSong, summarizeSong, seedBadge, compactProgression, suggestArrangement, suggestTempo,
  GENRES, SR, renderInstrument, buildDrumKit, theory,
} from '../engine.js';
import { TINY_META, TINY_PARAMS, tinyDebugLogits, tinySamplePhrases, tinyModelInfo } from '../tiny-ai.js';
import { PROGRESSION_POOLS, GROOVE_POOLS, GENRE_REMIX } from '../variety-data.js';
import { MAIN_FILL_TYPES, FILL_LABELS, buildMainFill, buildIntroBuild, buildOutroTransition } from '../drum-variety.js';

let pass = 0;
const failures = [];
function check(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failures.push([name, err]);
    console.log(`  ✗ ${name}\n      ${err.message}`);
  }
}

function noteFingerprint(song) {
  return song.tracks.map((t) => ({
    name: t.name, role: t.role, gain: t.gain,
    notes: t.notes.map((n) => [n.start, n.duration, n.pitch, n.velocity, n.drum]),
  }));
}

// ---------------------------------------------------------------------------
// Node용 오프라인 모노 믹스 — render.js 의 트랙 합성·구간 마스터 게인을 그대로 흉내 낸다.
// ---------------------------------------------------------------------------
function arrangementGainAtBeat(song, beat) {
  const arr = song.arrangement;
  if (!arr) return 1;
  const intro = arr.regions.find((r) => r.id === 'intro');
  const drop = arr.regions.find((r) => r.id === 'drop');
  const outro = arr.regions.find((r) => r.id === 'outro');
  if (intro && beat >= intro.startBeat - 1e-9 && beat < intro.endBeat - 1e-9) {
    const cut = arr.breathCut;
    if (cut && beat >= cut.startBeat - 1e-9 && beat < cut.endBeat - 1e-9) return 0.025;
    const end = cut ? cut.startBeat : intro.endBeat;
    const t = Math.max(0, Math.min(1, (beat - intro.startBeat) / Math.max(1e-9, end - intro.startBeat)));
    return (arr.introGainStart ?? 0.5) + ((arr.introGainEnd ?? 0.8) - (arr.introGainStart ?? 0.5)) * t;
  }
  if (drop && beat >= drop.startBeat - 1e-9 && beat < drop.endBeat - 1e-9) return arr.dropGain ?? 1;
  if (outro && beat >= outro.startBeat - 1e-9 && beat < outro.endBeat - 1e-9) {
    const t = Math.max(0, Math.min(1, (beat - outro.startBeat) / Math.max(1e-9, outro.endBeat - outro.startBeat)));
    return (arr.outroGainStart ?? 0.78) + ((arr.outroGainEnd ?? 0.1) - (arr.outroGainStart ?? 0.78)) * t;
  }
  return 1;
}

function mixSongMono(song) {
  const beatSec = 60 / song.bpm;
  const bodySec = song.bars * 4 * beatSec;
  const n = Math.ceil(bodySec * SR);
  const raw = new Float32Array(n);
  const cache = new Map();
  let kit = null;
  for (const tr of song.tracks) {
    if (tr.role === 'drums') kit = kit || buildDrumKit(song.genreCfg.drums.kit, song.seed);
    for (const ev of tr.notes) {
      const off = Math.floor(ev.start * beatSec * SR);
      if (off < 0 || off >= n) continue;
      let smp, amp;
      if (tr.role === 'drums') {
        smp = kit[ev.drum];
        if (!smp) continue;
        amp = tr.gain * Math.pow(Math.max(1, ev.velocity) / 127, 1.15) * Math.SQRT2;
      } else {
        const durSec = Math.max(0.03, ev.duration * beatSec);
        const velByte = Math.max(1, Math.min(127, Math.round(ev.velocity / 4) * 4));
        const key = `${tr.instrument}|${ev.pitch}|${Math.round(durSec * 20)}|${velByte}`;
        smp = cache.get(key);
        if (!smp) { smp = renderInstrument(tr.instrument, ev.pitch, durSec, velByte / 127).left; cache.set(key, smp); }
        amp = tr.gain;
      }
      const len = Math.min(smp.length, n - off);
      for (let i = 0; i < len; i++) raw[off + i] += smp[i] * amp;
    }
  }
  for (let i = 0; i < n; i++) raw[i] *= arrangementGainAtBeat(song, (i / SR) / beatSec);
  return { data: raw, bodySec, n, beatSec };
}

function rmsBetween(data, beatSec, beat0, beat1) {
  const i0 = Math.max(0, Math.floor(beat0 * beatSec * SR));
  const i1 = Math.min(data.length, Math.floor(beat1 * beatSec * SR));
  let s = 0;
  for (let i = i0; i < i1; i++) s += data[i] * data[i];
  return Math.sqrt(s / Math.max(1, i1 - i0));
}
function peakBetween(data, beatSec, beat0, beat1) {
  const i0 = Math.max(0, Math.floor(beat0 * beatSec * SR));
  const i1 = Math.min(data.length, Math.floor(beat1 * beatSec * SR));
  let p = 0;
  for (let i = i0; i < i1; i++) { const a = Math.abs(data[i]); if (a > p) p = a; }
  return p;
}
function hashSamples(data) {
  let h1 = 2166136261 >>> 0, h2 = 0x9e3779b9 >>> 0;
  for (let i = 0; i < data.length; i += 3) {
    const v = Math.round(data[i] * 32767) | 0;
    h1 ^= v & 0xff; h1 = Math.imul(h1, 16777619) >>> 0;
    h1 ^= (v >>> 8) & 0xff; h1 = Math.imul(h1, 16777619) >>> 0;
    h2 = (Math.imul(h2, 31) + v) | 0;
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}
const db = (x) => Math.round(20 * Math.log10(x + 1e-12) * 10) / 10;

// ===========================================================================
console.log('\n1) 183KB 초소형 AI (tiny_melody_v1) 브라우저 JS 탑재');
// ===========================================================================
check('가중치: 원본 188,139B(float32) → fp16 92,196B, JS 모듈 123.9KB (100~190KB 범위)', () => {
  const jsPath = new URL('../tiny-melody-weights.js', import.meta.url);
  const st = fs.statSync(jsPath);
  const info = tinyModelInfo();
  assert.equal(TINY_META.sourceBytes, 188139);
  assert.equal(TINY_META.fp16Bytes, 92196, `fp16 ${TINY_META.fp16Bytes}`);
  assert.equal(TINY_PARAMS, 46098);
  assert.ok(st.size >= 100 * 1024 && st.size <= 190 * 1024, `JS 파일 ${st.size}B`);
  assert.equal(info.genres.length, 8);
  console.log(`      원본 ${info.sourceBytes.toLocaleString()}B → fp16 ${info.fp16Bytes.toLocaleString()}B · JS 파일 ${st.size.toLocaleString()}B · 파라미터 ${info.params.toLocaleString()}`);
});

check('JS 순전파가 Python(numpy float32) 로짓과 일치 (최대 오차 < 0.02)', () => {
  const vec = JSON.parse(fs.readFileSync(new URL('./tiny_vector.json', import.meta.url), 'utf8'));
  const got = tinyDebugLogits({
    genreIdx: vec.genreIdx, creativity: vec.creativity, kindIdx: vec.kindIdx,
    roots: vec.roots, pcs: vec.pcs, tokens: vec.tokens,
  });
  let maxErr = 0, sum = 0, cnt = 0;
  for (let si = 0; si < vec.logitSteps.length; si++) {
    const g = got[vec.logitSteps[si]], e = vec.logits[si];
    for (let v = 0; v < 18; v++) {
      const d = Math.abs(g[v] - e[v]);
      if (d > maxErr) maxErr = d;
      sum += d; cnt++;
    }
  }
  assert.ok(maxErr < 0.02, `최대 오차 ${maxErr}`);
  console.log(`      로짓 최대 오차 ${maxErr.toExponential(2)} · 평균 ${(sum / cnt).toExponential(2)}`);
});

check('AI 샘플링: 같은 시드 두 번 → 같은 토큰열, 다른 시드 → 다른 토큰열', () => {
  const phrase = [{ kind: 'A', roots: [5, 9, 0, 7], pcs: [[5, 9, 0, 4], [9, 0, 4, 7], [0, 4, 7, 11], [7, 11, 2, 5]] }];
  const a = tinySamplePhrases({ genre: 'lofi', creativity: 0.6, phrases: phrase, seed: 42, temperature: 1.05 });
  const b = tinySamplePhrases({ genre: 'lofi', creativity: 0.6, phrases: phrase, seed: 42, temperature: 1.05 });
  const c = tinySamplePhrases({ genre: 'lofi', creativity: 0.6, phrases: phrase, seed: 43, temperature: 1.05 });
  assert.deepEqual(Array.from(a.phrases[0].tokens), Array.from(b.phrases[0].tokens));
  assert.notDeepEqual(Array.from(a.phrases[0].tokens), Array.from(c.phrases[0].tokens));
});

check('AI 멜로디 ON — 장르 8종 × 시드 2개 모두 화성 규칙 100% 통과', () => {
  let count = 0;
  for (const genre of Object.keys(GENRES)) {
    for (const seed of [1, 42]) {
      const song = compose({ genre, seed, length: 45, creativity: 70, aiMelody: true, aiTemperature: 1.05, aiTopK: 10 });
      assert.equal(song.meta.ai.enabled, true, `${genre}/${seed} AI enabled`);
      assert.equal(song.meta.ai.params, 46098);
      const c = validateSong(song).checks;
      assert.equal(c.melodyScalePct, 100, `${genre}/${seed} 스케일 ${c.melodyScalePct}`);
      assert.equal(c.melodyStrongChordPct, 100, `${genre}/${seed} 강박 코드톤 ${c.melodyStrongChordPct}`);
      assert.equal(c.melodyMinor2ClashCount, 0, `${genre}/${seed} 단2도 ${c.melodyMinor2ClashCount}`);
      assert.equal(c.accompanimentChordTonePct, 100, `${genre}/${seed} 반주 ${c.accompanimentChordTonePct}`);
      assert.equal(c.bassConsonancePct, 100, `${genre}/${seed} 베이스 ${c.bassConsonancePct}`);
      assert.equal(c.kickBassAlignedPct, 100, `${genre}/${seed} 킥-베이스 ${c.kickBassAlignedPct}`);
      assert.equal(c.rangeOk, true, `${genre}/${seed} 음역 ${c.rangeIssues}`);
      count++;
    }
  }
  console.log(`      AI ON ${count}곡 전부 화성 검증 통과`);
});

check('AI ON vs OFF(같은 시드) → 멜로디 음표가 실제로 다르다', () => {
  const a = compose({ genre: 'citypop', seed: 7, length: 45, aiMelody: true, aiTemperature: 1.05 });
  const b = compose({ genre: 'citypop', seed: 7, length: 45, aiMelody: false });
  const ma = a.tracks.filter((t) => t.role === 'melody').map((t) => t.notes.map((n) => [n.start, n.duration, n.pitch]));
  const mb = b.tracks.filter((t) => t.role === 'melody').map((t) => t.notes.map((n) => [n.start, n.duration, n.pitch]));
  assert.notDeepEqual(ma, mb);
});

// ===========================================================================
console.log('\n2) 변주 데이터 풀 — 코드 진행·그루브·스케일 모드');
// ===========================================================================
check('장르마다 코드 진행 풀 6~8종 · 드럼 그루브 6종 · 스케일 모드 3종 이상', () => {
  for (const genre of Object.keys(GENRES)) {
    const p = PROGRESSION_POOLS[genre];
    assert.ok(p && p.A.length >= 6, `${genre} 진행 풀 ${p?.A.length}`);
    assert.ok(p.B.length >= 4 && p.C.length >= 3, `${genre} B/C 진행 풀`);
    assert.ok(GROOVE_POOLS[genre].length >= 6, `${genre} 그루브 ${GROOVE_POOLS[genre].length}`);
    for (const g of GROOVE_POOLS[genre]) {
      for (const [layer, steps] of Object.entries(g)) {
        assert.equal(steps.length, 16, `${genre}/${layer} 길이 ${steps.length}`);
        assert.ok(/^[Xxo.]+$/.test(steps), `${genre}/${layer} 문자`);
      }
    }
    assert.ok(GENRE_REMIX[genre].modes.length >= 3, `${genre} 모드 수`);
    assert.ok(GENRE_REMIX[genre].tempoRange[1] - GENRE_REMIX[genre].tempoRange[0] >= 15, `${genre} 템포 범위`);
  }
});

check('시리에 따라 키·스케일 모드가 Major/Minor/Dorian/Phrygian 등으로 실제로 바뀐다', () => {
  const modes = new Set();
  const keys = new Set();
  for (const genre of Object.keys(GENRES)) {
    for (let seed = 1; seed <= 12; seed++) {
      const s = compose({ genre, seed, length: 20, aiMelody: false });
      modes.add(s.key.mode);
      keys.add(`${s.key.name}|${s.bpm}`);
    }
  }
  for (const m of ['major', 'minor', 'dorian', 'phrygian']) assert.ok(modes.has(m), `${m} 모드 없음`);
  assert.ok(keys.size >= 20, `키·템포 조합 ${keys.size}`);
  console.log(`      관찰된 모드: ${[...modes].join(', ')} · 키/템포 조합 ${keys.size}종`);
});

// ===========================================================================
console.log('\n3) 전체 시드 리믹스 — 서로 다른 시드 3개 비교 & 같은 시드 재현');
// ===========================================================================
const SEEDS = [101, 202, 303];
const seedSongs = [];
const seedAudio = [];
for (const seed of SEEDS) {
  const song = compose({
    genre: 'lofi', seed, length: 30, aiMelody: true, aiTemperature: 1.05, fillIntensity: 70,
  });
  const mix = mixSongMono(song);
  seedSongs.push(song);
  seedAudio.push({ hash: hashSamples(mix.data), mix });
}

check('시드 3개: 키(스케일 모드) 모두 다름', () => {
  const keys = seedSongs.map((s) => `${s.key.name}(${s.key.mode})`);
  assert.equal(new Set(keys).size, 3, keys.join(' / '));
  console.log(`      키: ${keys.join(' | ')}`);
});

check('시드 3개: BPM 모두 다름', () => {
  const bpms = seedSongs.map((s) => s.bpm);
  assert.equal(new Set(bpms).size, 3, bpms.join(', '));
  console.log(`      BPM: ${bpms.join(' | ')}`);
});

check('시드 3개: 코드 진행 모두 다름 (하이라이트 첫 진행)', () => {
  const progs = seedSongs.map((s) => {
    const cp = s.meta.chordProgressions;
    const hl = cp.find((c) => ['A1', 'B1', 'A'].includes(c.label)) || cp.find((c) => c.symbols && c.symbols.length) || cp[0];
    return compactProgression(hl.symbols);
  });
  assert.equal(new Set(progs).size, 3, progs.join(' / '));
  console.log(`      코드 진행: ${progs.join(' | ')}`);
});

check('시드 3개: 드럼 그루브 번호·드럼 음표 패턴 모두 다름', () => {
  const g = seedSongs.map((s) => s.meta.groove.index);
  assert.equal(new Set(g).size, 3, `groove ${g}`);
  const fps = seedSongs.map((s) => JSON.stringify(s.tracks.find((t) => t.role === 'drums').notes.map((n) => [n.start, n.drum, n.velocity])));
  assert.equal(new Set(fps).size, 3);
  console.log(`      Groove 번호: ${g.join(' | ')} · 드럼 음표 수: ${seedSongs.map((s) => s.tracks.find((t) => t.role === 'drums').notes.length).join(' / ')}`);
});

check('시드 3개: 멜로디 노트열 모두 다름 (AI 샘플링 시드 포함)', () => {
  const fps = seedSongs.map((s) => JSON.stringify(s.tracks.find((t) => t.role === 'melody').notes.map((n) => [n.start, n.duration, n.pitch, n.velocity])));
  assert.equal(new Set(fps).size, 3);
  console.log(`      멜로디 음표 수: ${seedSongs.map((s) => s.tracks.find((t) => t.role === 'melody').notes.length).join(' / ')} · AI ON: ${seedSongs.map((s) => s.meta.ai.enabled).join(',')}`);
});

check('시드 3개: 렌더 오디오 해시 모두 다름', () => {
  const hashes = seedAudio.map((a) => a.hash);
  assert.equal(new Set(hashes).size, 3, hashes.join(' / '));
  console.log(`      오디오 해시: ${hashes.join(' | ')}`);
});

check('시드 요약 뱃지 형식: Seed # · 키 · BPM · 진행 · Groove · AI', () => {
  const b = seedBadge(seedSongs[0]);
  assert.match(b, /^Seed #101 · .+ · \d+ BPM · [ivIV/]+-[ivIV/]+.* · Groove \d+ · AI ON$/);
  console.log(`      ${b}`);
});

check('같은 시드 2회 생성 → 음표·구조·메타·오디오 해시 100% 동일', () => {
  const opts = {
    genre: 'lofi', seed: SEEDS[0], length: 30, aiMelody: true, aiTemperature: 1.05, fillIntensity: 70,
  };
  const again = compose(opts);
  const base = seedSongs[0];
  assert.deepEqual(noteFingerprint(again), noteFingerprint(base));
  assert.equal(again.key.name, base.key.name);
  assert.equal(again.bpm, base.bpm);
  assert.deepEqual(again.arrangement.regions.map((r) => [r.id, r.startBar, r.bars]), base.arrangement.regions.map((r) => [r.id, r.startBar, r.bars]));
  assert.deepEqual(again.meta.chordProgressions, base.meta.chordProgressions);
  assert.deepEqual(again.meta.fills, base.meta.fills);
  assert.deepEqual(again.meta.ai, base.meta.ai);
  const mix = mixSongMono(again);
  assert.equal(hashSamples(mix.data), seedAudio[0].hash);
});

// ===========================================================================
console.log('\n4) 도입 / 하이라이트 / 후반 — RMS 에너지 실측');
// ===========================================================================
const energySong = compose({
  genre: 'lofi', seed: 20261227, length: 60, aiMelody: true, aiTemperature: 1.05,
  arrangement: { introBars: 4, dropBars: 12, outroBars: 4 },
});
const energyMix = mixSongMono(energySong);
const energy = {};
for (const r of energySong.arrangement.regions) {
  energy[r.id] = {
    rms: rmsBetween(energyMix.data, energyMix.beatSec, r.startBeat, r.endBeat),
    peak: peakBetween(energyMix.data, energyMix.beatSec, r.startBeat, r.endBeat),
  };
}
const cut = energySong.arrangement.breathCut;
const cutRms = cut ? rmsBetween(energyMix.data, energyMix.beatSec, cut.startBeat, cut.endBeat) : null;

check('하이라이트 평균 RMS가 도입·후반보다 확실히 크다 (각각 +3 dB 이상)', () => {
  const d = db(energy.drop.rms), i = db(energy.intro.rms), o = db(energy.outro.rms);
  assert.ok(energy.drop.rms > energy.intro.rms * 1.45, `drop ${energy.drop.rms} vs intro ${energy.intro.rms}`);
  assert.ok(energy.drop.rms > energy.outro.rms * 1.45, `drop ${energy.drop.rms} vs outro ${energy.outro.rms}`);
  assert.ok(d - i >= 3.0 && d - o >= 3.0, `dB 차이 ${d - i}, ${d - o}`);
  console.log(`      RMS: 도입 ${energy.intro.rms.toFixed(4)} (${i} dBFS) → 하이라이트 ${energy.drop.rms.toFixed(4)} (${d} dBFS, +${(d - i).toFixed(1)} dB) → 후반 ${energy.outro.rms.toFixed(4)} (${o} dBFS, +${(d - o).toFixed(1)} dB)`);
  console.log(`      피크: 도입 ${energy.intro.peak.toFixed(3)} · 하이라이트 ${energy.drop.peak.toFixed(3)} · 후반 ${energy.outro.peak.toFixed(3)}`);
});

check('도입 끝 브레스 컷(1~2박)은 실제로 거의 무음이고, 드롭 첫 박은 강한 킥+크래시', () => {
  assert.ok(cut && [1, 2].includes(cut.beats), `breathCut ${JSON.stringify(cut)}`);
  assert.ok(cutRms < energy.drop.rms * 0.08, `컷 RMS ${cutRms} vs drop ${energy.drop.rms}`);
  const drums = energySong.tracks.find((t) => t.role === 'drums');
  const dropStart = energySong.arrangement.regions.find((r) => r.id === 'drop').startBeat;
  const atDrop = drums.notes.filter((n) => Math.abs(n.start - dropStart) < 0.02);
  const kick = atDrop.find((n) => n.drum === 'kick');
  const crash = atDrop.find((n) => n.drum === 'crash');
  assert.ok(kick && kick.velocity >= 115, `드롭 킥 ${kick?.velocity}`);
  assert.ok(crash && crash.velocity >= 105, `드롭 크래시 ${crash?.velocity}`);
  console.log(`      브레스 컷 ${cut.beats}박 RMS ${cutRms.toFixed(4)} (하이라이트의 ${(cutRms / energy.drop.rms * 100).toFixed(1)}%) · 드롭 첫 박 kick ${kick.velocity} / crash ${crash.velocity}`);
});

// ===========================================================================
console.log('\n5) 구간 슬라이더 — 총 길이와 경계 정확성');
// ===========================================================================
check('슬라이더 값(도입 6·하이라이트 16·후반 8) → 정확히 30마디, 경계 6/22/30마디, 120BPM에서 60초', () => {
  const s = compose({ genre: 'lofi', seed: 555, bpm: 120, length: 120, arrangement: { introBars: 6, dropBars: 16, outroBars: 8 } });
  assert.equal(s.bars, 30);
  assert.equal(s.bpm, 120);
  const r = Object.fromEntries(s.arrangement.regions.map((x) => [x.id, x]));
  assert.equal(r.intro.startBar, 0); assert.equal(r.intro.bars, 6); assert.equal(r.intro.endBeat, 24);
  assert.equal(r.drop.startBar, 6); assert.equal(r.drop.bars, 16); assert.equal(r.drop.startBeat, 24); assert.equal(r.drop.endBeat, 88);
  assert.equal(r.outro.startBar, 22); assert.equal(r.outro.bars, 8); assert.equal(r.outro.startBeat, 88); assert.equal(r.outro.endBeat, 120);
  assert.equal(Math.round(s.bars * 4 * 60 / s.bpm), 60);
});

check('슬라이더를 (3·10·5)로 바꾸면 → 18마디, 경계 3/13/18마디, 36초로 실제로 바뀐다', () => {
  const a = compose({ genre: 'lofi', seed: 555, bpm: 120, length: 120, arrangement: { introBars: 6, dropBars: 16, outroBars: 8 } });
  const b = compose({ genre: 'lofi', seed: 555, bpm: 120, length: 120, arrangement: { introBars: 3, dropBars: 10, outroBars: 5 } });
  assert.equal(b.bars, 18);
  assert.deepEqual(b.arrangement.regions.map((r) => [r.id, r.startBar, r.endBar]), [['intro', 0, 3], ['drop', 3, 13], ['outro', 13, 18]]);
  assert.equal(Math.round(b.bars * 4 * 60 / b.bpm), 36);
  assert.notEqual(a.bars, b.bars);
  assert.equal(b.arrangement.breathCut.endBeat, b.arrangement.regions[0].endBeat);
});

check('슬라이더로 고정한 값은 시드가 바뀌어도 그대로 유지된다', () => {
  const arr = { introBars: 6, dropBars: 16, outroBars: 8 };
  const shapes = [11, 22, 33].map((seed) => {
    const s = compose({ genre: 'edm', seed, length: 999, arrangement: arr, aiMelody: true });
    return JSON.stringify([s.bars, s.arrangement.regions.map((r) => [r.id, r.startBar, r.bars])]);
  });
  assert.equal(new Set(shapes).size, 1, shapes.join(' / '));
});

check('슬라이더 자동 상태: suggestArrangement(UI 미리보기) == compose 결과, 시드에 따라 밸런스가 바뀐다', () => {
  for (const seed of [1, 42]) {
    const a = suggestArrangement({ genre: 'citypop', seed, length: 120 });
    const s = compose({ genre: 'citypop', seed, length: 120 });
    assert.equal(s.arrangement.mode, 'auto');
    assert.equal(s.arrangement.introBars, a.introBars);
    assert.equal(s.arrangement.dropBars, a.dropBars);
    assert.equal(s.arrangement.outroBars, a.outroBars);
    assert.equal(s.bars, a.totalBars);
  }
  const a1 = suggestArrangement({ genre: 'citypop', seed: 1, length: 120 });
  const a42 = suggestArrangement({ genre: 'citypop', seed: 42, length: 120 });
  assert.notDeepEqual([a1.introBars, a1.dropBars, a1.outroBars], [a42.introBars, a42.dropBars, a42.outroBars]);
});

// ===========================================================================
console.log('\n6) 드럼 필인 — 맛있는 필인 패턴·다이내믹·인트로 빌드업');
// ===========================================================================
check('메인 필인 8종 각각: 고스트(0.25~0.45) → 액센트(0.9~1.0) 벨로시티 대비 + 탐/스네어/킥/클랩 사용', () => {
  assert.ok(MAIN_FILL_TYPES.length >= 6);
  let withContrast = 0;
  for (const type of MAIN_FILL_TYPES) {
    const ev = buildMainFill(type, { intensity: 80 });
    assert.ok(ev.length >= 8, `${type} 이벤트 ${ev.length}`);
    const lo = Math.min(...ev.map((e) => e.vel)), hi = Math.max(...ev.map((e) => e.vel));
    if (hi - lo >= 0.45 && lo <= 0.45 && hi >= 0.85) withContrast++;
    assert.ok(FILL_LABELS[type], `${type} 라벨`);
    const layers = new Set(ev.map((e) => e.layer));
    assert.ok([...layers].some((l) => ['snare', 'tom_hi', 'tom_mid', 'tom_lo', 'kick', 'clap'].includes(l)), `${type} 레이어`);
  }
  assert.ok(withContrast >= 6, `다이내믹 대비 필인 ${withContrast}종`);
  const labels = MAIN_FILL_TYPES.map((t) => `${FILL_LABELS[t]}`).join(', ');
  console.log(`      ${MAIN_FILL_TYPES.length}종: ${labels}`);
});

check('도입 빌드업: 4분→8분→16분→32분 가속, 벨로시티 상승, 라이저 포함 / 후반 전환: 탐+스웰', () => {
  const ev = buildIntroBuild({ buildBeats: 6, intensity: 80 });
  const sn = ev.filter((e) => e.layer === 'snare');
  assert.ok(sn.length >= 12, `스네어 ${sn.length}`);
  const firstAvg = sn.slice(0, Math.max(1, Math.floor(sn.length / 4))).reduce((s, e) => s + e.vel, 0) / Math.max(1, Math.floor(sn.length / 4));
  const lastAvg = sn.slice(-Math.max(1, Math.floor(sn.length / 4))).reduce((s, e) => s + e.vel, 0) / Math.max(1, Math.floor(sn.length / 4));
  assert.ok(lastAvg > firstAvg + 0.25, `벨로시티 ${firstAvg.toFixed(2)} → ${lastAvg.toFixed(2)}`);
  const gaps = [];
  for (let i = 1; i < sn.length; i++) gaps.push(sn[i].t - sn[i - 1].t);
  assert.ok(gaps[gaps.length - 1] < gaps[0] * 0.5, `간격 ${gaps[0]} → ${gaps[gaps.length - 1]}`);
  assert.ok(ev.some((e) => e.layer === 'riser'), '라이저 없음');
  const out = buildOutroTransition({ intensity: 80 });
  assert.ok(out.some((e) => e.layer === 'swell') && out.some((e) => e.layer === 'tom_lo') && out.some((e) => e.layer === 'tom_hi'));
  console.log(`      빌드업 스네어 ${sn.length}타: 평균 벨로시티 ${firstAvg.toFixed(2)} → ${lastAvg.toFixed(2)}, 간격 ${gaps[0]}박 → ${gaps[gaps.length - 1]}박, riser 포함`);
});

check('여러 시드에서 실제 필인 종류 6종 이상 + introBuild + outroTransition이 쓰인다', () => {
  const seen = new Set();
  for (const seed of [101, 202, 303, 404, 505, 777, 1234, 84210, 1337, 11, 22, 33]) {
    const s = compose({
      genre: 'lofi', seed, length: 40, fillIntensity: 85,
      arrangement: { introBars: 4, dropBars: 16, outroBars: 4 }, aiMelody: true,
    });
    for (const t of s.meta.fillTypes) seen.add(t);
    assert.ok(s.meta.fills.some((f) => f.type === 'introBuild'), `seed ${seed} introBuild`);
    assert.ok(s.meta.fills.some((f) => f.type === 'outroTransition'), `seed ${seed} outroTransition`);
  }
  const mainSeen = MAIN_FILL_TYPES.filter((t) => seen.has(t));
  assert.ok(mainSeen.length >= 6, `메인 필인 ${mainSeen.length}종만: ${mainSeen}`);
  console.log(`      실제 등장 필인 ${seen.size}종 (메인 ${mainSeen.length}/8): ${[...seen].join(', ')}`);
});

check('필인 강도 슬라이더(10 → 95): 필인 이벤트·빌드업 타수·드럼 밀도가 실제로 늘어난다', () => {
  const base = { genre: 'edm', seed: 77, length: 40, arrangement: { introBars: 4, dropBars: 16, outroBars: 4 } };
  const lo = compose({ ...base, fillIntensity: 10 });
  const hi = compose({ ...base, fillIntensity: 95 });
  const evCount = (s) => s.meta.fills.reduce((a, f) => a + f.events, 0);
  const buildCount = (s) => s.meta.fills.find((f) => f.type === 'introBuild')?.events || 0;
  const drumNotes = (s) => s.tracks.find((t) => t.role === 'drums').notes.length;
  assert.ok(evCount(hi) > evCount(lo), `필인 이벤트 ${evCount(hi)} vs ${evCount(lo)}`);
  assert.ok(buildCount(hi) > buildCount(lo), `빌드업 ${buildCount(hi)} vs ${buildCount(lo)}`);
  assert.ok(drumNotes(hi) > drumNotes(lo), `드럼 음표 ${drumNotes(hi)} vs ${drumNotes(lo)}`);
  console.log(`      강도 10: 필인 ${evCount(lo)}이벤트·빌드업 ${buildCount(lo)}타·드럼 ${drumNotes(lo)}음 → 강도 95: 필인 ${evCount(hi)}이벤트·빌드업 ${buildCount(hi)}타·드럼 ${drumNotes(hi)}음`);
});

check('드럼 다이내믹·휴머나이징: 고스트(≤45)~액센트(≥110) 넓은 범위, 킥 외 드럼은 미세하게 그리드 밖', () => {
  const s = compose({
    genre: 'edm', seed: 77, length: 40, fillIntensity: 95,
    arrangement: { introBars: 4, dropBars: 16, outroBars: 4 }, aiMelody: true,
  });
  const drums = s.tracks.find((t) => t.role === 'drums');
  const vels = drums.notes.map((n) => n.velocity);
  assert.ok(Math.min(...vels) <= 45, `min vel ${Math.min(...vels)}`);
  assert.ok(Math.max(...vels) >= 110, `max vel ${Math.max(...vels)}`);
  const humanized = drums.notes.filter((n) => !['kick', 'crash', 'riser', 'swell'].includes(n.drum)
    && Math.abs(((n.start * 4) % 1 + 1) % 1 - 0) > 1e-4 && Math.abs(((n.start * 4) % 1 + 1) % 1 - 1) > 1e-4);
  assert.ok(humanized.length > 20, `휴머나이즈된 음 ${humanized.length}`);
  const c = validateSong(s).checks;
  assert.equal(c.kickBassAlignedPct, 100);
  // 필인 강도가 섞여도 전체 화성 규칙 통과
  assert.equal(c.melodyScalePct, 100);
  assert.equal(c.melodyStrongChordPct, 100);
  console.log(`      드럼 벨로시티 ${Math.min(...vels)}~${Math.max(...vels)} · 그리드 밖 휴머나이즈 ${humanized.length}음 · kick-bass 정렬 ${c.kickBassAlignedPct}%`);
});

// ===========================================================================
console.log(`\n결과: ${pass}개 통과, ${failures.length}개 실패`);
if (failures.length) {
  for (const [name, err] of failures) console.log(`\n[실패] ${name}\n${err.stack}`);
  process.exit(1);
}
console.log('모든 리믹스·AI·구조·필인 검사 통과.');
