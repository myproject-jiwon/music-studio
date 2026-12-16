// 화면 조작 — 말로 시키기 해석 → 조절판 → 생성(오프라인 렌더) → 재생·내려받기.

import { GENRES, compose, validateSong, summarizeSong } from './engine.js';
import { interpret } from './prompt.js';
import { renderSong, wavBlob, midiBlob } from './render.js';

const FOCUS_ITEMS = [
  ['drums', '드럼'], ['bass', '베이스'], ['piano', '피아노'], ['guitar', '기타'],
  ['chords', '코드'], ['arp', '아르페지오'], ['melody', '멜로디'], ['pad', '패드'],
];
const PART_ITEMS = [
  ['melody', '멜로디'], ['chords', '코드'], ['arp', '아르페지오'],
  ['pad', '패드'], ['bass', '베이스'], ['drums', '드럼'],
];

const $ = (id) => document.getElementById(id);
const el = {
  promptForm: $('prompt-form'),
  prompt: $('prompt'),
  examples: $('examples'),
  explain: $('explain'),
  explainList: $('explain-list'),
  warnings: $('warnings'),
  genre: $('genre'),
  genreNote: $('genre-note'),
  length: $('length'),
  tempo: $('tempo'),
  key: $('key'),
  creativity: $('creativity'),
  creativityValue: $('creativity-value'),
  focus: $('focus'),
  brightness: $('brightness'),
  brightnessValue: $('brightness-value'),
  reverb: $('reverb'),
  delay: $('delay'),
  swing: $('swing'),
  sections: $('sections'),
  seed: $('seed'),
  seedRandom: $('seed-random'),
  partsOff: $('parts-off'),
  generate: $('generate'),
  cancel: $('cancel'),
  progress: $('progress'),
  bar: $('bar'),
  barFill: $('bar-fill'),
  progressText: $('progress-text'),
  error: $('error'),
  result: $('result'),
  songTitle: $('song-title'),
  songMeta: $('song-meta'),
  player: $('player'),
  downloadWav: $('download-wav'),
  downloadMid: $('download-mid'),
  checks: $('checks'),
  detailsText: $('details-text'),
};

let busy = false;
let cancelRequested = false;
let lastSong = null;
let lastUrls = [];

// --- 화면 채우기 -----------------------------------------------------------

function fillGenres() {
  for (const [key, cfg] of Object.entries(GENRES)) {
    const opt = document.createElement('option');
    opt.value = key;
    opt.textContent = `${cfg.title} — ${cfg.default_key} · ${cfg.default_bpm} BPM`;
    el.genre.appendChild(opt);
  }
  el.genre.value = 'lofi';
}

function fillChecks() {
  for (const [value, label] of FOCUS_ITEMS) {
    const l = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = value;
    input.dataset.focus = value;
    const span = document.createElement('span');
    span.textContent = label;
    l.append(input, span);
    el.focus.appendChild(l);
  }
  for (const [value, label] of PART_ITEMS) {
    const l = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = value;
    input.dataset.partOff = value;
    const span = document.createElement('span');
    span.textContent = label;
    l.append(input, span);
    el.partsOff.appendChild(l);
  }
}

function updateGenreNote() {
  const cfg = GENRES[el.genre.value];
  if (!cfg) { el.genreNote.textContent = ''; return; }
  el.genreNote.textContent = `${cfg.summary || ''} 기본 ${cfg.default_key} · ${cfg.default_bpm} BPM · 스윙 ${cfg.swing ?? 0}`;
}

// --- 조절판 읽기 -----------------------------------------------------------

function numOrNull(input) {
  const raw = String(input.value ?? '').trim();
  if (raw === '') return null;
  const v = Number(raw);
  return Number.isFinite(v) ? v : null;
}

function readPanel() {
  const focus = [...el.focus.querySelectorAll('input:checked')].map((i) => i.value);
  const partsOff = [...el.partsOff.querySelectorAll('input:checked')].map((i) => i.value);
  return {
    genre: el.genre.value,
    length: numOrNull(el.length) ?? 120,
    tempo: numOrNull(el.tempo),
    key: String(el.key.value || '').trim() || null,
    creativity: Number(el.creativity.value),
    focus,
    brightness: Number(el.brightness.value),
    reverb: numOrNull(el.reverb),
    delay: numOrNull(el.delay),
    swing: numOrNull(el.swing),
    sections: String(el.sections.value || '').trim() || null,
    seed: numOrNull(el.seed),
    partsOff,
  };
}

function applyParams(p) {
  el.genre.value = p.genre || 'lofi';
  if (p.length !== null && p.length !== undefined) el.length.value = p.length;
  el.tempo.value = p.tempo ?? '';
  el.key.value = p.key ?? '';
  if (p.creativity !== null && p.creativity !== undefined) {
    el.creativity.value = p.creativity;
    el.creativityValue.textContent = String(p.creativity);
  }
  for (const input of el.focus.querySelectorAll('input')) {
    input.checked = (p.focus || []).includes(input.value);
  }
  el.brightness.value = p.brightness ?? 0;
  el.brightnessValue.textContent = String(p.brightness ?? 0);
  el.reverb.value = p.reverb ?? '';
  el.delay.value = p.delay ?? '';
  el.swing.value = p.swing ?? '';
  el.sections.value = p.sections ?? '';
  if (p.seed !== null && p.seed !== undefined) el.seed.value = p.seed;
  for (const input of el.partsOff.querySelectorAll('input')) {
    input.checked = (p.partsOff || []).includes(input.value);
  }
  updateGenreNote();
}

// --- 진행 상태 -------------------------------------------------------------

function setProgress(state, text) {
  el.progress.hidden = false;
  if (state === 'indeterminate') {
    el.bar.classList.add('indeterminate');
    el.barFill.style.width = '';
  } else {
    el.bar.classList.remove('indeterminate');
    el.barFill.style.width = `${Math.round(Math.max(0, Math.min(1, state)) * 100)}%`;
  }
  el.progressText.textContent = text;
}

function hideProgress() {
  el.progress.hidden = true;
  el.bar.classList.remove('indeterminate');
  el.barFill.style.width = '0';
}

function showError(message) {
  el.error.hidden = false;
  el.error.textContent = message;
}

function clearError() {
  el.error.hidden = true;
  el.error.textContent = '';
}

// --- 해석 -----------------------------------------------------------------

function runInterpret() {
  const text = el.prompt.value.trim();
  if (!text) return;
  clearError();
  try {
    const result = interpret(text);
    applyParams(result.params);
    el.explainList.textContent = '';
    for (const line of result.explain) {
      const li = document.createElement('li');
      li.textContent = line;
      el.explainList.appendChild(li);
    }
    el.warnings.textContent = '';
    for (const line of result.warnings) {
      const p = document.createElement('p');
      p.textContent = `! ${line}`;
      el.warnings.appendChild(p);
    }
    el.explain.hidden = false;
  } catch (err) {
    showError(`해석 중 문제가 생겼습니다: ${err.message}`);
  }
}

// --- 생성 -----------------------------------------------------------------

function newSeed() {
  // 마이크로초 시각을 시드로(파이썬 판과 같은 규칙)
  const micro = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
  return Number(micro % 9007199254740991n);
}

function songSummaryHtml(song) {
  const s = summarizeSong(song);
  const rows = [
    ['길이', `${Math.floor(s.bodySec / 60)}:${String(Math.round(s.bodySec % 60)).padStart(2, '0')} 본체 + 꼬리 ${Math.round(song.genreCfg.mix.tail_seconds ?? 0)}초`],
    ['마디', `${s.bars}마디 (${s.bpm} BPM)`],
    ['조성', s.key],
    ['섹션', s.sections],
    ['시드', String(song.seed)],
    ['스윙', String(s.swing)],
    ['창의력', String(s.creativity)],
    ['강조', s.focus.length ? s.focus.join(', ') : '없음'],
  ];
  el.songMeta.textContent = '';
  for (const [k, v] of rows) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    el.songMeta.append(dt, dd);
  }
}

async function generate() {
  if (busy) return;
  clearError();
  const panel = readPanel();

  const seed = panel.seed === null ? newSeed() : panel.seed;
  el.seed.value = seed;  // 다시 뽑을 수 있게 화면에 남긴다

  const opts = {
    genre: panel.genre,
    seed,
    key: panel.key,
    bpm: panel.tempo,
    length: panel.length,
    creativity: panel.creativity,
    swing: panel.swing,
    partsOff: panel.partsOff,
    reverbScale: panel.reverb ?? 1.0,
    delayScale: panel.delay ?? 1.0,
    brightness: panel.brightness,
    sectionsSpec: panel.sections,
    focus: panel.focus,
  };

  let song;
  try {
    song = compose(opts);
  } catch (err) {
    showError(err.message);
    return;
  }

  busy = true;
  cancelRequested = false;
  el.generate.disabled = true;
  el.cancel.hidden = false;
  el.result.hidden = true;
  setProgress(0, '악기 소리를 준비하는 중…');

  const started = performance.now();
  try {
    const { audio, stats } = await renderSong(song, {
      onProgress: ({ stage, ratio, detail }) => {
        if (stage === 'notes') setProgress(ratio, `소리 준비 ${Math.round(ratio * 100)}% ${detail ? `(${detail})` : ''}`);
        else if (stage === 'render') setProgress('indeterminate', '오디오 렌더 중… (기기 성능에 따라 몇 초)');
        else if (stage === 'done') setProgress(1, '완료');
      },
      shouldCancel: () => cancelRequested,
    });

    const wav = wavBlob(audio);
    const midi = midiBlob(song);
    for (const url of lastUrls) URL.revokeObjectURL(url);
    const wavUrl = URL.createObjectURL(wav);
    const midiUrl = URL.createObjectURL(midi);
    lastUrls = [wavUrl, midiUrl];

    const base = `${song.genre}-seed${song.seed}`;
    el.player.src = wavUrl;
    el.downloadWav.href = wavUrl;
    el.downloadWav.download = `${base}.wav`;
    el.downloadMid.href = midiUrl;
    el.downloadMid.download = `${base}.mid`;

    el.songTitle.textContent = song.title;
    songSummaryHtml(song);

    const v = validateSong(song);
    const c = v.checks;
    const line = (label, value) => `${label}: ${value}`;
    el.checks.textContent = [
      line('멜로디가 조성 스케일 안', c.melodyScalePct === null ? '-' : `${c.melodyScalePct}%`),
      line('멜로디 강박 코드톤', c.melodyStrongChordPct === null ? '-' : `${c.melodyStrongChordPct}%`),
      line('멜로디 단2도 충돌', c.melodyMinor2ClashCount === null ? '-' : `${c.melodyMinor2ClashCount}건`),
      line('반주 코드톤', c.accompanimentChordTonePct === null ? '-' : `${c.accompanimentChordTonePct}%`),
      line('베이스 협화', c.bassConsonancePct === null ? '-' : `${c.bassConsonancePct}%`),
      line('킥-베이스 정렬', c.kickBassAlignedPct === null ? '-' : `${c.kickBassAlignedPct}% (${c.kickCount}킥)`),
      line('음역', c.rangeOk ? 'OK' : c.rangeIssues.join(', ')),
      '',
      line('렌더 시간', `${stats.renderMs}ms (본체 ${Math.round(stats.bodySec)}초, 전체 ${stats.totalSec}초)`),
      line('마스터 피크', `${stats.peakDbfs} dBFS (정규화 전) · RMS ${stats.rmsDbfs} dBFS`),
      line('음 하나 캐시', `재사용 ${stats.noteCache.hits} · 새로 만듦 ${stats.noteCache.misses}`),
      line('화면에서 걸린 시간', `${Math.round(performance.now() - started)}ms`),
    ].join('\n');

    const s = summarizeSong(song);
    el.detailsText.textContent = [
      ...s.chords,
      '',
      '트랙:',
      ...s.tracks.map((t) => `  ${t.name} (${t.role}, ${t.instrument || '-'}) — 음표 ${t.notes}개`),
    ].join('\n');

    el.result.hidden = false;
    hideProgress();
    el.result.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    hideProgress();
    if (err && err.cancelled) {
      showError('취소했습니다. 설정을 바꿔 다시 시도할 수 있습니다.');
    } else {
      showError(`곡을 만드는 중 문제가 생겼습니다: ${err.message}`);
      console.error(err);
    }
  } finally {
    busy = false;
    el.generate.disabled = false;
    el.cancel.hidden = true;
  }
}

// --- 연결 -----------------------------------------------------------------

el.promptForm.addEventListener('submit', (e) => {
  e.preventDefault();
  runInterpret();
});

el.examples.addEventListener('click', (e) => {
  const btn = e.target.closest('button.chip');
  if (!btn) return;
  el.prompt.value = btn.textContent.trim();
  runInterpret();
});

el.genre.addEventListener('change', updateGenreNote);

el.creativity.addEventListener('input', () => { el.creativityValue.textContent = el.creativity.value; });
el.brightness.addEventListener('input', () => { el.brightnessValue.textContent = el.brightness.value; });

el.seedRandom.addEventListener('click', () => { el.seed.value = newSeed(); });

el.generate.addEventListener('click', generate);

el.cancel.addEventListener('click', () => {
  cancelRequested = true;
  el.progressText.textContent = '취소하는 중…';
});

fillGenres();
fillChecks();
updateGenreNote();

// 첫 화면에 예시 하나를 미리 해석해 둔다(빈 화면 방지)
el.prompt.value = '잔잔한 새벽 로파이, 드럼 세게, 2분';
runInterpret();
