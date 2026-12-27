// 화면 조작 — 말로 시키기 해석 → 조절판 → 생성(오프라인 렌더) → 재생·내려받기.
// 시드 하나로 조성·모드·템포·진행·그루브·음색·AI 멜로디까지 통째로 바뀐다.

import {
  GENRES, compose, validateSong, summarizeSong, suggestArrangement, suggestTempo, seedBadge,
} from './engine.js';
import { interpret } from './prompt.js';
import { renderSong, wavBlob, midiBlob } from './render.js';
import { initMelodyV2, melodyV2Ready } from './melody-v2.js';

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
  aiMelody: $('ai-melody'),
  aiTemp: $('ai-temp'),
  aiTempValue: $('ai-temp-value'),
  introBars: $('intro-bars'),
  dropBars: $('drop-bars'),
  outroBars: $('outro-bars'),
  introBarsLabel: $('intro-bars-label'),
  dropBarsLabel: $('drop-bars-label'),
  outroBarsLabel: $('outro-bars-label'),
  arrangementTotal: $('arrangement-total'),
  structStatus: $('struct-status'),
  structAuto: $('struct-auto'),
  fillIntensity: $('fill-intensity'),
  fillIntensityValue: $('fill-intensity-value'),
  seedReroll: $('seed-reroll'),
  autoSeed: $('auto-seed'),
  seedBadge: $('seed-badge'),
  brightness: $('brightness'),
  brightnessValue: $('brightness-value'),
  reverb: $('reverb'),
  delay: $('delay'),
  swing: $('swing'),
  sections: $('sections'),
  seed: $('seed'),
  partsOff: $('parts-off'),
  generate: $('generate'),
  cancel: $('cancel'),
  progress: $('progress'),
  bar: $('bar'),
  barFill: $('bar-fill'),
  progressText: $('progress-text'),
  error: $('error'),
  result: $('result'),
  resultBadge: $('result-badge'),
  songTitle: $('song-title'),
  songMeta: $('song-meta'),
  player: $('player'),
  timelineTrack: $('timeline-track'),
  timelineNow: $('timeline-now'),
  timelineTime: $('timeline-time'),
  downloadWav: $('download-wav'),
  downloadMid: $('download-mid'),
  checks: $('checks'),
  detailsText: $('details-text'),
};

let busy = false;
let cancelRequested = false;
let lastSong = null;
let lastUrls = [];
let arrangementLocked = false;

// 타임라인 상태
let tlRegions = [];
let tlSegs = [];
let tlPlayhead = null;
let tlBodySec = 0;
let tlTotalSec = 0;
let tlBeatSec = 0.5;
let rafId = null;
let lastSeedUsed = 1;

// --- 공통 ------------------------------------------------------------------

function fmtTime(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function numOrNull(input) {
  const raw = String(input.value ?? '').trim();
  if (raw === '') return null;
  const v = Number(raw);
  return Number.isFinite(v) ? v : null;
}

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
  el.genreNote.textContent = `${cfg.summary || ''} 기본 ${cfg.default_key} · ${cfg.default_bpm} BPM · 스윙 ${cfg.swing ?? 0} — 시드가 바뀌면 키·스케일 모드·BPM·진행·그루브까지 다 바뀝니다.`;
}

function fillIntensityWord(v) {
  if (v < 35) return '약';
  if (v < 70) return '중';
  return '강';
}

function updateFillLabel() {
  const v = Number(el.fillIntensity.value);
  el.fillIntensityValue.textContent = `${v} · ${fillIntensityWord(v)}`;
}

function updateAiTempLabel() {
  el.aiTempValue.textContent = Number(el.aiTemp.value).toFixed(2);
}

// --- 구간(도입/하이라이트/후반) 슬라이더 -----------------------------------

function tempoForLabel() {
  const genre = el.genre.value;
  const bpm = numOrNull(el.tempo);
  if (bpm !== null && bpm >= 30 && bpm <= 220) return bpm;
  const seed = numOrNull(el.seed);
  try { return suggestTempo(genre, seed !== null ? seed : 1); } catch { return GENRES[genre]?.default_bpm ?? 100; }
}

function updateArrangementLabels() {
  const tempo = tempoForLabel();
  const intro = Number(el.introBars.value);
  const drop = Number(el.dropBars.value);
  const outro = Number(el.outroBars.value);
  const secs = (bars) => Math.max(1, Math.round(bars * 4 * 60 / tempo));
  el.introBarsLabel.textContent = `${intro}마디 (~${secs(intro)}초)`;
  el.dropBarsLabel.textContent = `${drop}마디 (~${secs(drop)}초)`;
  el.outroBarsLabel.textContent = `${outro}마디 (~${secs(outro)}초)`;
  const totalBars = intro + drop + outro;
  const totalSec = Math.round(totalBars * 4 * 60 / tempo);
  el.arrangementTotal.textContent = `총 ${totalBars}마디 · ~${totalSec}초 (${fmtTime(totalSec)}) · 도입은 필터가 서서히 열리고 브레스 컷 뒤 하이라이트가 터집니다.`;
  el.structStatus.textContent = arrangementLocked
    ? '직접 고정됨 (시드가 바뀌어도 유지)'
    : '자동 밸런스 (길이·시드에 맞춰 바뀜)';
}

function refreshAutoArrangementPreview() {
  if (arrangementLocked) { updateArrangementLabels(); return; }
  if (String(el.sections.value || '').trim()) { updateArrangementLabels(); return; }
  const genre = el.genre.value;
  const length = numOrNull(el.length) ?? 120;
  const bpm = numOrNull(el.tempo);
  const seed = numOrNull(el.seed);
  try {
    const a = suggestArrangement({ genre, seed: seed !== null ? seed : 1, length, bpm });
    el.introBars.value = a.introBars;
    el.dropBars.value = a.dropBars;
    el.outroBars.value = a.outroBars;
  } catch { /* 입력 도중 숫자가 아니면 마지막 값을 둔다 */ }
  updateArrangementLabels();
}

function updateSeedBadgePreview(seed) {
  if (seed === null || seed === undefined) {
    el.seedBadge.textContent = 'Seed — · 곡 만들기를 누르면 여기에 요약이 뜹니다';
    return;
  }
  if (lastSong && lastSong.seed === seed) {
    el.seedBadge.textContent = seedBadge(lastSong);
  } else {
    el.seedBadge.textContent = `Seed #${seed} · 곡 만들기 또는 🎲 시드 변경을 누르면 전체 리믹스가 뜹니다`;
  }
}

// --- 조절판 읽기 -----------------------------------------------------------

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
    aiMelody: Boolean(el.aiMelody.checked),
    aiTemperature: Number(el.aiTemp.value),
    fillIntensity: Number(el.fillIntensity.value),
    autoSeed: Boolean(el.autoSeed.checked),
    arrangement: arrangementLocked
      ? { introBars: Number(el.introBars.value), dropBars: Number(el.dropBars.value), outroBars: Number(el.outroBars.value) }
      : null,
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
  if (p.seed !== null && p.seed !== undefined) {
    el.seed.value = p.seed;
    el.autoSeed.checked = false; // 시드를 직접 지정했으면 그 시드로 재현
  }
  for (const input of el.partsOff.querySelectorAll('input')) {
    input.checked = (p.partsOff || []).includes(input.value);
  }
  updateGenreNote();
  refreshAutoArrangementPreview();
  updateSeedBadgePreview(numOrNull(el.seed));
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
  // 마이크로초 시각 + 난수 (같은 값은 화면 시드 입력으로 재현 가능)
  const micro = BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000));
  return Number(micro % 9007199254740991n);
}

function songSummaryHtml(song) {
  const s = summarizeSong(song);
  const arr = song.arrangement;
  const ai = song.meta.ai || {};
  const rows = [
    ['길이', `${fmtTime(s.bodySec)} 본체 + 꼬리 ${Math.round(song.genreCfg.mix.tail_seconds ?? 0)}초`],
    ['마디', `${s.bars}마디 (${s.bpm} BPM)`],
    ['조성', `${s.key}${song.meta.modulation ? ` · 마지막 구간 +${song.meta.modulation} 반음 전조` : ''}`],
    ['구간', `도입 ${arr.introBars}마디 → 하이라이트 ${arr.dropBars}마디 → 후반 ${arr.outroBars}마디`],
    ['섹션', s.sections],
    ['시드', String(song.seed)],
    ['스윙', String(s.swing)],
    ['창의력', String(s.creativity)],
    ['강조', s.focus.length ? s.focus.join(', ') : '없음'],
    ['AI 멜로디', ai.enabled
      ? `ON · melody_v2 (${ai.params.toLocaleString()} 파라미터 · int8 408KB · ${(ai.trainSongs || 13200).toLocaleString()}곡) · 자유도 ${Number(ai.temperature).toFixed(2)}`
      : (ai.requested ? 'OFF (AI 오류로 알고리즘 대체)' : 'OFF')],
    ['그루브', song.meta.groove ? `Groove ${song.meta.groove.index} · ${song.meta.groove.name}` : '-'],
    ['필인', `강도 ${song.meta.fillIntensity} · ${song.meta.fillTypes.length ? song.meta.fillTypes.length + '종' : '없음'}`],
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

// --- 타임라인 --------------------------------------------------------------

function updateTimeline() {
  if (!tlPlayhead) return;
  const cur = Number(el.player.currentTime) || 0;
  const body = Math.max(0.1, tlBodySec);
  tlPlayhead.style.left = `${(Math.max(0, Math.min(1, cur / body)) * 100).toFixed(3)}%`;
  const beat = cur / Math.max(0.01, tlBeatSec);
  const activeIdx = tlRegions.findIndex((r) => beat >= r.startBeat - 1e-6 && beat < r.endBeat - 1e-6);
  tlSegs.forEach((s, i) => s.el.classList.toggle('active', i === activeIdx));
  if (activeIdx >= 0) {
    const r = tlRegions[activeIdx];
    el.timelineNow.textContent = `${r.label} · ${r.bars}마디`;
  } else {
    el.timelineNow.textContent = '도입 · 하이라이트 · 후반';
  }
  el.timelineTime.textContent = `${fmtTime(cur)} / ${fmtTime(tlTotalSec)}`;
}

function timelineTick() {
  updateTimeline();
  if (!el.player.paused && !el.player.ended) rafId = requestAnimationFrame(timelineTick);
  else rafId = null;
}

function startTimelineLoop() {
  if (rafId === null) rafId = requestAnimationFrame(timelineTick);
}

function setupTimeline(song, stats) {
  lastSong = song;
  tlBodySec = song.bars * 4 * 60 / song.bpm;
  tlBeatSec = 60 / song.bpm;
  tlTotalSec = stats && stats.totalSec ? stats.totalSec : tlBodySec;
  tlRegions = song.arrangement ? song.arrangement.regions.map((r) => ({ ...r })) : [];
  tlSegs = [];
  el.timelineTrack.textContent = '';
  for (const r of tlRegions) {
    const seg = document.createElement('div');
    seg.className = 'timeline-seg';
    seg.dataset.region = r.id;
    seg.style.flex = `${Math.max(1, r.bars)} 1 0%`;
    const name = r.label || (r.id === 'intro' ? '도입' : r.id === 'drop' ? '하이라이트' : '후반');
    seg.textContent = `${name} ${r.bars}`;
    seg.title = `${name} ${r.bars}마디 (~${Math.round(r.bars * 4 * tlBeatSec)}초)`;
    el.timelineTrack.appendChild(seg);
    tlSegs.push({ el: seg, region: r });
  }
  tlPlayhead = document.createElement('div');
  tlPlayhead.className = 'timeline-playhead';
  el.timelineTrack.appendChild(tlPlayhead);
  el.timelineNow.textContent = '도입 · 하이라이트 · 후반';
  el.timelineTime.textContent = `0:00 / ${fmtTime(tlTotalSec)}`;
  updateTimeline();
}

function timelineSeek(ev) {
  if (!tlBodySec) return;
  const rect = el.timelineTrack.getBoundingClientRect();
  if (!rect.width) return;
  const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
  const t = Math.min(Math.max(0, tlBodySec - 0.02), frac * tlBodySec);
  try { el.player.currentTime = t; } catch { /* 메타 로드 전이면 무시 */ }
  updateTimeline();
}

// --- 생성 실행 -------------------------------------------------------------

let warming = false;

async function generate(seedOverride = null) {
  if (busy || warming) return;
  clearError();
  const panel = readPanel();

  // melody_v2 가중치(418KB int8 + 31KB meta)는 첫 생성 때 한 번만 불러온다. 실패하면 compose 가 알고리즘 멜로디로 대체.
  if (panel.aiMelody && !melodyV2Ready()) {
    warming = true;
    el.generate.disabled = true;
    el.seedReroll.disabled = true;
    setProgress('indeterminate', 'AI 멜로디 v2 모델 불러오는 중… (int8 408KB)');
    try {
      await initMelodyV2();
    } catch (err) {
      console.warn('melody_v2 load failed → 알고리즘 멜로디로 대체합니다:', err);
    }
    hideProgress();
    el.generate.disabled = false;
    el.seedReroll.disabled = false;
    warming = false;
  }

  let seed;
  if (seedOverride !== null && seedOverride !== undefined) seed = Math.trunc(Number(seedOverride));
  else if (panel.autoSeed) seed = newSeed();
  else seed = panel.seed === null ? newSeed() : panel.seed;
  el.seed.value = seed;
  lastSeedUsed = seed;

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
    aiMelody: panel.aiMelody,
    aiTemperature: panel.aiMelody ? panel.aiTemperature : null,
    fillIntensity: panel.fillIntensity,
  };
  if (panel.arrangement) opts.arrangement = panel.arrangement;

  let song;
  try {
    song = compose(opts);
  } catch (err) {
    showError(err.message);
    return;
  }

  // 실제로 만들어진 구간을 슬라이더와 뱃지에 반영
  if (song.arrangement) {
    if (!panel.sections) {
      el.introBars.value = song.arrangement.introBars ?? el.introBars.value;
      el.dropBars.value = song.arrangement.dropBars ?? el.dropBars.value;
      el.outroBars.value = song.arrangement.outroBars ?? el.outroBars.value;
    }
    updateArrangementLabels();
  }
  const badge = seedBadge(song);
  el.seedBadge.textContent = badge;
  el.resultBadge.textContent = badge;
  lastSong = song;

  busy = true;
  cancelRequested = false;
  el.generate.disabled = true;
  el.seedReroll.disabled = true;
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
    el.player.pause();
    el.player.src = wavUrl;
    el.player.load();
    el.downloadWav.href = wavUrl;
    el.downloadWav.download = `${base}.wav`;
    el.downloadMid.href = midiUrl;
    el.downloadMid.download = `${base}.mid`;

    el.songTitle.textContent = song.title;
    songSummaryHtml(song);

    const v = validateSong(song);
    const c = v.checks;
    const m = song.meta;
    const arr = song.arrangement;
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
      line('시드 요약', badge),
      line('구간', `도입 ${arr.introBars}마디 · 하이라이트 ${arr.dropBars}마디 · 후반 ${arr.outroBars}마디 (총 ${song.bars}마디)`),
      line('AI 멜로디', m.ai.enabled
        ? `ON · melody_v2 ${m.ai.params.toLocaleString()}p · int8 408KB (418,080B) · ${(m.ai.trainSongs || 13200).toLocaleString()}곡 · 온도 ${Number(m.ai.temperature).toFixed(2)} · 원본 ${m.ai.rawNotes}음 → 저장 ${m.ai.finalNotes}음 · 구간 ${(m.ai.sectionKinds || []).join('/')}`
        : (m.ai.requested ? `OFF (오류: ${m.ai.error || '알 수 없음'})` : 'OFF')),
      line('그루브', m.groove ? `Groove ${m.groove.index} · ${m.groove.name}` : '-'),
      line('필인', `${m.fillCount}개: ${m.fillTypes.map((t) => ({
        tomCascade: '탐 캐스케이드', snareFlamRoll: '스네어 플램 롤', syncSnareKick: '싱코 스네어+킥',
        ghostFlam: '고스트-플램', snareBuild16: '16분 스네어 빌드', doubleKickSnap: '더블킥 스냅',
        hiTomRumble: '하이톰 럼블', clapRush: '클랩 러시', introBuild: '도입 빌드업', outroTransition: '후반 전환 스웰',
      }[t] || t)).join(', ') || '없음'}`),
      line('전조', m.modulation ? `마지막 하이라이트 구간 +${m.modulation} 반음` : '없음'),
      '',
      line('렌더 시간', `${stats.renderMs}ms (본체 ${Math.round(stats.bodySec)}초, 전체 ${stats.totalSec}초)`),
      line('마스터 피크', `${stats.peakDbfs} dBFS (정규화 전) · RMS ${stats.rmsDbfs} dBFS`),
      line('음 하나 캐시', `재사용 ${stats.noteCache.hits} · 새로 만듦 ${stats.noteCache.misses}`),
      line('화면에서 걸린 시간', `${Math.round(performance.now() - started)}ms`),
    ].join('\n');

    const s = summarizeSong(song);
    el.detailsText.textContent = [
      `시드 요약: ${badge}`,
      `구간: ${arr.regions.map((r) => `${r.label} ${r.startBar}~${r.startBar + r.bars - 1}마디(${r.bars})`).join(' / ')}`,
      arr.breathCut ? `브레스 컷: ${arr.breathCut.startBeat / 4}마디 ${(arr.breathCut.startBeat % 4) + 1}박~${arr.breathCut.beats}박 무음` : '브레스 컷: 없음',
      `음색: ${Object.entries(m.timbres || {}).map(([k, v]) => `${k}=${v}`).join(', ')}`,
      `필인: ${m.fills.length ? m.fills.map((f) => `${f.label}@${f.bar}마디`).join(', ') : '없음'}`,
      '',
      ...s.chords,
      '',
      '트랙:',
      ...s.tracks.map((t) => `  ${t.name} (${t.role}, ${t.instrument || '-'}) — 음표 ${t.notes}개`),
    ].join('\n');

    setupTimeline(song, stats);
    updateTimeline();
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
    el.seedReroll.disabled = false;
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

el.genre.addEventListener('change', () => {
  updateGenreNote();
  refreshAutoArrangementPreview();
});

el.length.addEventListener('input', () => refreshAutoArrangementPreview());
el.tempo.addEventListener('input', () => refreshAutoArrangementPreview());
el.sections.addEventListener('input', () => refreshAutoArrangementPreview());

for (const slider of [el.introBars, el.dropBars, el.outroBars]) {
  slider.addEventListener('input', () => {
    arrangementLocked = true;
    updateArrangementLabels();
  });
}

el.structAuto.addEventListener('click', () => {
  arrangementLocked = false;
  refreshAutoArrangementPreview();
  updateArrangementLabels();
});

el.fillIntensity.addEventListener('input', updateFillLabel);
el.aiTemp.addEventListener('input', updateAiTempLabel);

el.seed.addEventListener('input', () => {
  if (String(el.seed.value).trim() !== '') el.autoSeed.checked = false;
  refreshAutoArrangementPreview();
  updateSeedBadgePreview(numOrNull(el.seed));
});

el.autoSeed.addEventListener('change', () => {
  if (!el.autoSeed.checked) {
    if (numOrNull(el.seed) === null) el.seed.value = lastSeedUsed;
  }
});

el.seedReroll.addEventListener('click', () => {
  if (busy) return;
  const seed = newSeed();
  el.seed.value = seed;
  refreshAutoArrangementPreview();
  updateSeedBadgePreview(seed);
  generate(seed); // 시드를 새로 뽑아 곡 전체를 다시 리믹스
});

el.creativity.addEventListener('input', () => { el.creativityValue.textContent = el.creativity.value; });
el.brightness.addEventListener('input', () => { el.brightnessValue.textContent = el.brightness.value; });

el.generate.addEventListener('click', () => generate());

el.cancel.addEventListener('click', () => {
  cancelRequested = true;
  el.progressText.textContent = '취소하는 중…';
});

el.timelineTrack.addEventListener('click', timelineSeek);
el.player.addEventListener('play', startTimelineLoop);
el.player.addEventListener('timeupdate', updateTimeline);
el.player.addEventListener('seeked', updateTimeline);
el.player.addEventListener('ended', () => { updateTimeline(); });

fillGenres();
fillChecks();
updateGenreNote();
updateAiTempLabel();
updateFillLabel();
updateArrangementLabels();

// 첫 화면에 예시 하나를 미리 해석해 둔다(빈 화면 방지)
el.prompt.value = '잔잔한 새벽 로파이, 드럼 세게, 2분';
runInterpret();
refreshAutoArrangementPreview();
