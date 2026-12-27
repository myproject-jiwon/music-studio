// 작곡 엔진 음악 로직 테스트 — Node에서 엔진 모듈을 직접 import해 돌린다.
//   node test/engine.test.mjs
//
// 확인하는 것
//   1) 문법·모듈 로드
//   2) 시드 결정성: 같은 (장르·시드·설정) → 음표 목록까지 완전히 같음 / 다른 시드 → 다름
//   3) 화성 규칙: 멜로디 스케일 100%, 강박 코드톤 100%, 단2도 충돌 0, 반주 코드톤 100%,
//      베이스 협화 100%, 킥-베이스 정렬 100%, 음역 위반 0 — 장르 8종 × 시드 여러 개
//   4) 구조: 길이 요청에 맞는 마디, 섹션 합계 일치
//   5) 악기·드럼 합성: NaN/Inf 없음, 소리가 비어 있지 않음, 피크 1 이하
//   6) WAV/MIDI 인코딩: 헤더와 길이 검사

import assert from 'node:assert/strict';
import {
  compose, validateSong, GENRES, SR, encodeWav, encodeMidi, theory,
  renderInstrument, INSTRUMENT_NAMES, buildDrumKit, DRUM_NAMES, makeReverbIR, makeVinyl,
} from '../engine.js';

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
    name: t.name,
    role: t.role,
    gain: t.gain,
    notes: t.notes.map((n) => [n.start, n.duration, n.pitch, n.velocity, n.drum]),
  }));
}

const GENRE_KEYS = Object.keys(GENRES);
console.log(`\n[엔진] 장르 ${GENRE_KEYS.length}종: ${GENRE_KEYS.join(', ')}`);

// ---------------------------------------------------------------------------
console.log('\n1) 시드 결정성');
// ---------------------------------------------------------------------------
for (const genre of GENRE_KEYS) {
  check(`${genre}: 같은 시드 두 번 → 음표까지 동일`, () => {
    const a = compose({ genre, seed: 20261216, length: 60, creativity: 50 });
    const b = compose({ genre, seed: 20261216, length: 60, creativity: 50 });
    assert.deepEqual(noteFingerprint(a), noteFingerprint(b));
    assert.equal(a.bars, b.bars);
  });
  check(`${genre}: 다른 시드 → 다른 곡`, () => {
    const a = compose({ genre, seed: 1, length: 60 });
    const b = compose({ genre, seed: 2, length: 60 });
    assert.notDeepEqual(noteFingerprint(a), noteFingerprint(b));
  });
}

check('RNG는 장르·파트별로 독립적이되 재현 가능', () => {
  const a = compose({ genre: 'lofi', seed: 7, length: 40, focus: ['drums'] });
  const b = compose({ genre: 'lofi', seed: 7, length: 40, focus: ['drums'] });
  assert.deepEqual(noteFingerprint(a), noteFingerprint(b));
});

// ---------------------------------------------------------------------------
console.log('\n2) 화성·음역 규칙 (장르 × 시드 × 창의력/강조/파트끼기)');
// ---------------------------------------------------------------------------
const CASES = [];
for (const genre of GENRE_KEYS) {
  for (const seed of [1, 42, 20261216]) CASES.push({ genre, seed, length: 90 });
}
CASES.push({ genre: 'lofi', seed: 5, length: 70, creativity: 0 });
CASES.push({ genre: 'lofi', seed: 5, length: 70, creativity: 100 });
CASES.push({ genre: 'citypop', seed: 7, length: 90, creativity: 85, focus: ['drums', 'guitar'] });
CASES.push({ genre: 'ambient', seed: 9, length: 60, focus: ['piano'], reverbScale: 1.6, delayScale: 1.3 });
CASES.push({ genre: 'jazz', seed: 3, length: 80, swing: 0.1, brightness: 30 });
CASES.push({ genre: 'edm', seed: 11, length: 80, partsOff: ['pad'] });
CASES.push({ genre: 'phonk', seed: 13, length: 100, creativity: 90, partsOff: ['arp', 'pad'] });
CASES.push({ genre: 'synthwave', seed: 17, length: 120, key: 'Dm', bpm: 92 });
CASES.push({ genre: 'acoustic', seed: 19, sectionsSpec: 'intro-A-B-A-outro' });
CASES.push({ genre: 'lofi', seed: 23, length: 90, swing: 0 });
CASES.push({ genre: 'jazz', seed: 29, length: 90, creativity: 70, sectionsSpec: 'AABA' });

for (const tc of CASES) {
  const label = `${tc.genre} seed=${tc.seed}${tc.creativity !== undefined ? ` c=${tc.creativity}` : ''}`
    + `${tc.focus ? ` focus=${tc.focus.join('+')}` : ''}${tc.partsOff ? ` off=${tc.partsOff.join(',')}` : ''}`
    + `${tc.sectionsSpec ? ` sections=${tc.sectionsSpec}` : ''}`;
  check(`화성 규칙 — ${label}`, () => {
    const song = compose(tc);
    const v = validateSong(song);
    const c = v.checks;
    if (c.melodyScalePct !== null) assert.equal(c.melodyScalePct, 100, `멜로디 스케일 ${c.melodyScalePct}%`);
    if (c.melodyStrongChordPct !== null) assert.equal(c.melodyStrongChordPct, 100, `강박 코드톤 ${c.melodyStrongChordPct}%`);
    if (c.melodyMinor2ClashCount !== null) assert.equal(c.melodyMinor2ClashCount, 0, `단2도 충돌 ${c.melodyMinor2ClashCount}건`);
    if (c.accompanimentChordTonePct !== null) assert.equal(c.accompanimentChordTonePct, 100, `반주 코드톤 ${c.accompanimentChordTonePct}%`);
    if (c.bassConsonancePct !== null) assert.equal(c.bassConsonancePct, 100, `베이스 협화 ${c.bassConsonancePct}%`);
    if (c.kickBassAlignedPct !== null) assert.equal(c.kickBassAlignedPct, 100, `킥-베이스 정렬 ${c.kickBassAlignedPct}%`);
    assert.deepEqual(c.rangeIssues, [], `음역 위반: ${c.rangeIssues.join(', ')}`);
    assert.ok(song.tracks.length >= 2, '트랙이 너무 적음');
    for (const tr of song.tracks) assert.ok(tr.notes.length > 0, `${tr.name} 음표 없음`);
  });
}

check('창의력 0과 100은 실제로 다른 곡을 만든다', () => {
  const a = compose({ genre: 'lofi', seed: 5, length: 60, creativity: 0 });
  const b = compose({ genre: 'lofi', seed: 5, length: 60, creativity: 100 });
  assert.notDeepEqual(noteFingerprint(a), noteFingerprint(b));
  assert.notDeepEqual(a.meta.chordProgressions, b.meta.chordProgressions);
});

check('강조하면 대상 트랙 게인이 오르고 나머지는 내려간다', () => {
  const base = compose({ genre: 'citypop', seed: 8, length: 60 });
  const focused = compose({ genre: 'citypop', seed: 8, length: 60, focus: ['drums'] });
  const bd = base.tracks.find((t) => t.role === 'drums').gain;
  const fd = focused.tracks.find((t) => t.role === 'drums').gain;
  const bb = base.tracks.find((t) => t.role === 'bass').gain;
  const fb = focused.tracks.find((t) => t.role === 'bass').gain;
  assert.ok(fd > bd, `드럼 게인 ${fd} > ${bd}`);
  assert.ok(fb < bb, `베이스 게인 ${fb} < ${bb}`);
});

check('파트 끄기: 끈 파트는 트랙에 없다', () => {
  const song = compose({ genre: 'lofi', seed: 3, length: 60, partsOff: ['pad', 'arp'] });
  assert.ok(!song.tracks.some((t) => t.role === 'pad'));
  assert.ok(!song.tracks.some((t) => t.role === 'arp'));
});

check('잘못된 입력은 이유를 알려 주며 거부한다', () => {
  assert.throws(() => compose({ genre: 'rock', seed: 1 }), /알 수 없는 장르/);
  assert.throws(() => compose({ genre: 'lofi', seed: 1, bpm: 400 }), /템포/);
  assert.throws(() => compose({ genre: 'lofi', seed: 1, focus: ['tuba'] }), /강조 악기/);
  assert.throws(() => compose({ genre: 'lofi', seed: 1, sectionsSpec: 'A-Z' }), /섹션/);
});

// ---------------------------------------------------------------------------
console.log('\n3) 구조');
// ---------------------------------------------------------------------------
check('길이 요청이 마디 수와 대략 맞는다', () => {
  for (const [len, bpm] of [[60, 78], [120, 108], [120, 128], [180, 96]]) {
    const song = compose({ genre: 'lofi', seed: 4, length: len, bpm });
    const bodySec = song.bars * 4 * 60 / bpm;
    assert.ok(Math.abs(bodySec - len) < 32, `요청 ${len}초 → 실제 ${bodySec.toFixed(1)}초`);
  }
});

check('섹션 합계 = 전체 마디, 마커 개수 = 섹션 개수', () => {
  const song = compose({ genre: 'citypop', seed: 6, length: 120 });
  const total = song.sections.reduce((s, x) => s + x.bars, 0);
  assert.equal(total, song.bars);
  assert.equal(song.markers.length, song.sections.length);
  assert.equal(song.barChords.length, song.bars);
  assert.equal(song.sections[0].kind, 'intro');
  assert.equal(song.sections[song.sections.length - 1].kind, 'outro');
});

check('모든 코드는 조성(모드) 스케일 안의 음으로만 이루어진다 — 세컨더리 도미넌트만 의도적 반음', () => {
  let secondarySeen = 0;
  for (const genre of GENRE_KEYS) {
    for (const seed of [21, 42, 20261216]) {
      const song = compose({ genre, seed, length: 60, creativity: 90 });
      for (const chord of song.barChords) {
        const localKey = chord.localKey || song.key;
        const scalePcs = new Set(theory.scalePcs(localKey));
        if (chord.secondary) {
          secondarySeen += 1;
          continue; // V7/X (세컨더리 도미넌트)는 의도적으로 반음을 포함한다
        }
        for (const pc of chord.pcs) {
          assert.ok(scalePcs.has(pc), `${genre} seed=${seed}: 코드 ${chord.symbol}의 ${pc}가 ${localKey.name} 스케일 밖`);
        }
      }
    }
  }
  assert.ok(secondarySeen > 0, '세컨더리 도미넌트가 한 번도 안 나옴');
});

// ---------------------------------------------------------------------------
console.log('\n4) 악기·드럼 합성');
// ---------------------------------------------------------------------------
check(`${INSTRUMENT_NAMES.length}개 악기 모두 소리를 낸다 (NaN/Inf 없음)`, () => {
  for (const name of INSTRUMENT_NAMES) {
    for (const pitch of [45, 60, 72]) {
      const { left, right } = renderInstrument(name, pitch, 0.5, 0.7);
      assert.ok(left.length > 1000, `${name} 길이`);
      assert.equal(left.length, right.length, `${name} 좌우 길이`);
      let peak = 0, energy = 0;
      for (let i = 0; i < left.length; i++) {
        const v = left[i];
        assert.ok(Number.isFinite(v), `${name} p${pitch} 샘플 ${i}가 유한하지 않음`);
        peak = Math.max(peak, Math.abs(v));
        energy += v * v;
      }
      assert.ok(peak <= 1.5, `${name} p${pitch} 피크 ${peak}`);
      assert.ok(energy > 1e-6, `${name} p${pitch} 무음`);
    }
  }
});

check(`드럼 ${DRUM_NAMES.length}종 원샷이 시드로 고정된다`, () => {
  const a = buildDrumKit('lofi', 123);
  const b = buildDrumKit('lofi', 123);
  const c = buildDrumKit('lofi', 124);
  for (const name of DRUM_NAMES) {
    assert.ok(a[name].length > 100, `${name} 길이`);
    assert.deepEqual([...a[name].slice(0, 200)], [...b[name].slice(0, 200)], `${name} 재현`);
    let peak = 0;
    for (const v of a[name]) { assert.ok(Number.isFinite(v)); peak = Math.max(peak, Math.abs(v)); }
    assert.ok(Math.abs(peak - 1) < 1e-6, `${name} 피크 정규화 ${peak}`);
  }
  assert.notDeepEqual([...a.kick.slice(0, 200)], [...c.kick.slice(0, 200)], '다른 시드는 다른 노이즈');
  for (const kit of ['lofi', 'ambient', 'citypop', 'jazz', 'synthwave', 'acoustic', 'edm', 'phonk']) {
    const k = buildDrumKit(kit, 5);
    for (const name of DRUM_NAMES) assert.ok(k[name].length > 100, `${kit}/${name}`);
  }
});

check('리버브 IR·바이닐도 유한한 값으로 나온다', () => {
  const ir = makeReverbIR(1.8, 5500, 99);
  assert.ok(ir.left.length > SR);
  let e = 0;
  for (let i = 0; i < ir.left.length; i++) { assert.ok(Number.isFinite(ir.left[i])); e += ir.left[i] * ir.left[i]; }
  assert.ok(Math.abs(Math.sqrt(e) - 1) < 1e-6, 'IR 에너지 정규화');
  const vin = makeVinyl(SR, 7);
  let ve = 0;
  for (let i = 0; i < SR; i++) { assert.ok(Number.isFinite(vin.left[i])); ve += vin.left[i] * vin.left[i]; }
  assert.ok(ve > 0);
});

// ---------------------------------------------------------------------------
console.log('\n5) 파일 인코딩');
// ---------------------------------------------------------------------------
check('WAV: 44바이트 헤더 + 16비트 스테레오, 피크 -1 dBFS', () => {
  const n = SR;
  const left = new Float32Array(n), right = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    left[i] = 0.5 * Math.sin(2 * Math.PI * 440 * i / SR);
    right[i] = 0.5 * Math.sin(2 * Math.PI * 441 * i / SR);
  }
  const bytes = encodeWav({ left, right, sampleRate: SR });
  const view = new DataView(bytes.buffer);
  const tag = (off, len) => String.fromCharCode(...bytes.slice(off, off + len));
  assert.equal(tag(0, 4), 'RIFF');
  assert.equal(tag(8, 4), 'WAVE');
  assert.equal(tag(12, 4), 'fmt ');
  assert.equal(view.getUint16(20, true), 1);
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), SR);
  assert.equal(view.getUint16(34, true), 16);
  assert.equal(bytes.length, 44 + n * 4);
  let peak = 0;
  for (let i = 44; i < bytes.length; i += 2) peak = Math.max(peak, Math.abs(view.getInt16(i, true)));
  const dbfs = 20 * Math.log10(peak / 32767);
  assert.ok(Math.abs(dbfs - (-1)) < 0.1, `피크 ${dbfs.toFixed(2)} dBFS`);
});

check('MIDI: MThd/MTrk 구조와 트랙 수', () => {
  const song = compose({ genre: 'edm', seed: 31, length: 30 });
  const bytes = encodeMidi(song);
  const tag = (off, len) => String.fromCharCode(...bytes.slice(off, off + len));
  assert.equal(tag(0, 4), 'MThd');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(view.getUint32(4), 6);
  assert.equal(view.getUint16(8), 1);
  const ntrks = view.getUint16(10);
  assert.equal(ntrks, song.tracks.length + 1);
  assert.equal(view.getUint16(12), 480); // PPQ
  let pos = 14, found = 0;
  while (pos < bytes.length) {
    assert.equal(tag(pos, 4), 'MTrk');
    const len = view.getUint32(pos + 4);
    pos += 8 + len;
    found++;
  }
  assert.equal(found, ntrks);
  assert.equal(pos, bytes.length);
});

// ---------------------------------------------------------------------------
console.log(`\n결과: ${pass}개 통과, ${failures.length}개 실패`);
if (failures.length) {
  for (const [name, err] of failures) console.log(`\n[실패] ${name}\n${err.stack}`);
  process.exit(1);
}
console.log('모든 검사 통과.');
