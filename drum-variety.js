// 드럼 필인 레시피 — 장르·시드에 따라 골라 쓰는 필인 패턴들.
// 이벤트는 {t: 박(beat, 0~4 또는 빌드업 시작 기준), layer, vel: 0~1 비율, dur?: 박} 로 돌려준다.
// 실제 MIDI/합성 값 변환은 engine.js 가 한다.

export const MAIN_FILL_TYPES = [
  'tomCascade', 'snareFlamRoll', 'syncSnareKick', 'ghostFlam',
  'snareBuild16', 'doubleKickSnap', 'hiTomRumble', 'clapRush',
];

export const FILL_LABELS = {
  tomCascade: '탐 캐스케이드',
  snareFlamRoll: '스네어 플램 롤',
  syncSnareKick: '싱코 스네어+킥',
  ghostFlam: '고스트-플램 대비',
  snareBuild16: '16분 스네어 빌드',
  doubleKickSnap: '더블킥 스냅',
  hiTomRumble: '하이톰 럼블',
  clapRush: '클랩 러시',
  introBuild: '도입→하이라이트 가속 스네어 빌드업 + 라이저 + 브레스 컷',
  outroTransition: '하이라이트→후반 탐/심벌 스웰',
};

function scaled(events, intensity) {
  const I = Math.max(0, Math.min(100, Number(intensity ?? 60)));
  const f = 0.80 + 0.24 * (I / 100);
  const out = events.map((e) => ({ ...e, vel: Math.max(0.08, Math.min(1, e.vel * f)) }));
  if (I >= 72) {
    // 강한 필인: 강박 직전 32분 고스트/플램을 더한다.
    const base = out.slice();
    for (const e of base) {
      if (['snare', 'snare', 'clap'].includes(e.layer) && e.vel >= 0.72 && e.t >= 2.4) {
        out.push({ t: Math.max(0, Math.round((e.t - 0.0625) * 10000) / 10000), layer: 'snare', vel: Math.max(0.2, e.vel * 0.42), dur: 0.125 });
      }
    }
    out.sort((a, b) => a.t - b.t);
  }
  return out;
}

/** 4박짜리 한 마디의 마지막 부분(보통 2.0~4.0박)을 채우는 메인 필인. t는 그 마디 시작 기준. */
export function buildMainFill(type, { intensity = 60 } = {}) {
  let ev = [];
  switch (type) {
    case 'tomCascade':
      ev = [
        { t: 1.75, layer: 'snare', vel: 0.28, dur: 0.25 },
        { t: 2.0, layer: 'tom_hi', vel: 0.55, dur: 0.25 },
        { t: 2.25, layer: 'tom_hi', vel: 0.64, dur: 0.25 },
        { t: 2.5, layer: 'tom_mid', vel: 0.72, dur: 0.25 },
        { t: 2.75, layer: 'tom_mid', vel: 0.79, dur: 0.25 },
        { t: 3.0, layer: 'tom_lo', vel: 0.86, dur: 0.25 },
        { t: 3.25, layer: 'tom_lo', vel: 0.90, dur: 0.25 },
        { t: 3.5, layer: 'tom_lo', vel: 0.94, dur: 0.25 },
        { t: 3.75, layer: 'tom_lo', vel: 0.98, dur: 0.25 },
        { t: 3.875, layer: 'snare', vel: 0.88, dur: 0.125 },
      ];
      break;
    case 'snareFlamRoll':
      ev = [
        { t: 1.75, layer: 'rim', vel: 0.30, dur: 0.125 },
        { t: 2.0, layer: 'snare', vel: 0.38, dur: 0.25 },
        { t: 2.25, layer: 'snare', vel: 0.48, dur: 0.25 },
        { t: 2.5, layer: 'snare', vel: 0.56, dur: 0.25 },
        { t: 2.75, layer: 'snare', vel: 0.68, dur: 0.25 },
        { t: 2.965, layer: 'snare', vel: 0.32, dur: 0.125 },
        { t: 3.0, layer: 'snare', vel: 0.82, dur: 0.25 },
        { t: 3.25, layer: 'snare', vel: 0.70, dur: 0.25 },
        { t: 3.465, layer: 'snare', vel: 0.38, dur: 0.125 },
        { t: 3.5, layer: 'snare', vel: 0.94, dur: 0.25 },
        { t: 3.625, layer: 'snare', vel: 0.58, dur: 0.125 },
        { t: 3.75, layer: 'snare', vel: 0.98, dur: 0.125 },
        { t: 3.875, layer: 'snare', vel: 1.0, dur: 0.125 },
      ];
      break;
    case 'syncSnareKick':
      ev = [
        { t: 2.0, layer: 'kick', vel: 0.95, dur: 0.25 },
        { t: 2.25, layer: 'snare', vel: 0.55, dur: 0.25 },
        { t: 2.5, layer: 'kick', vel: 0.86, dur: 0.25 },
        { t: 2.75, layer: 'snare', vel: 0.66, dur: 0.25 },
        { t: 3.0, layer: 'kick', vel: 0.90, dur: 0.25 },
        { t: 3.25, layer: 'snare', vel: 0.76, dur: 0.25 },
        { t: 3.5, layer: 'snare', vel: 0.84, dur: 0.25 },
        { t: 3.625, layer: 'snare', vel: 0.58, dur: 0.125 },
        { t: 3.75, layer: 'snare', vel: 0.92, dur: 0.125 },
        { t: 3.875, layer: 'snare', vel: 1.0, dur: 0.125 },
        { t: 3.25, layer: 'rim', vel: 0.34, dur: 0.125 },
      ];
      break;
    case 'ghostFlam':
      ev = [
        { t: 2.0, layer: 'rim', vel: 0.30, dur: 0.125 },
        { t: 2.25, layer: 'snare', vel: 0.26, dur: 0.125 },
        { t: 2.465, layer: 'snare', vel: 0.34, dur: 0.125 },
        { t: 2.5, layer: 'snare', vel: 0.96, dur: 0.25 },
        { t: 2.75, layer: 'snare', vel: 0.28, dur: 0.125 },
        { t: 3.0, layer: 'snare', vel: 0.54, dur: 0.25 },
        { t: 3.25, layer: 'snare', vel: 0.30, dur: 0.125 },
        { t: 3.465, layer: 'snare', vel: 0.40, dur: 0.125 },
        { t: 3.5, layer: 'snare', vel: 1.0, dur: 0.25 },
        { t: 3.625, layer: 'snare', vel: 0.24, dur: 0.125 },
        { t: 3.75, layer: 'snare', vel: 0.94, dur: 0.25 },
        { t: 3.875, layer: 'snare', vel: 0.32, dur: 0.125 },
      ];
      break;
    case 'snareBuild16':
      ev = [
        { t: 2.0, layer: 'snare', vel: 0.34, dur: 0.25 },
        { t: 2.25, layer: 'snare', vel: 0.40, dur: 0.25 },
        { t: 2.5, layer: 'snare', vel: 0.48, dur: 0.25 },
        { t: 2.75, layer: 'snare', vel: 0.56, dur: 0.25 },
        { t: 3.0, layer: 'snare', vel: 0.66, dur: 0.25 },
        { t: 3.25, layer: 'snare', vel: 0.76, dur: 0.25 },
        { t: 3.5, layer: 'snare', vel: 0.86, dur: 0.25 },
        { t: 3.625, layer: 'tom_hi', vel: 0.55, dur: 0.125 },
        { t: 3.75, layer: 'snare', vel: 0.95, dur: 0.125 },
        { t: 3.875, layer: 'snare', vel: 1.0, dur: 0.125 },
      ];
      break;
    case 'doubleKickSnap':
      ev = [
        { t: 2.0, layer: 'snare', vel: 0.30, dur: 0.125 },
        { t: 2.25, layer: 'kick', vel: 0.92, dur: 0.25 },
        { t: 2.5, layer: 'snare', vel: 0.56, dur: 0.25 },
        { t: 2.75, layer: 'kick', vel: 0.86, dur: 0.25 },
        { t: 3.0, layer: 'snare', vel: 0.74, dur: 0.25 },
        { t: 3.0, layer: 'kick', vel: 0.80, dur: 0.25 },
        { t: 3.25, layer: 'clap', vel: 0.62, dur: 0.25 },
        { t: 3.5, layer: 'snare', vel: 0.90, dur: 0.25 },
        { t: 3.625, layer: 'rim', vel: 0.48, dur: 0.125 },
        { t: 3.75, layer: 'kick', vel: 0.9, dur: 0.125 },
        { t: 3.75, layer: 'tom_lo', vel: 0.92, dur: 0.25 },
        { t: 3.875, layer: 'snare', vel: 1.0, dur: 0.125 },
      ];
      break;
    case 'hiTomRumble':
      ev = [
        { t: 2.0, layer: 'tom_hi', vel: 0.52, dur: 0.25 },
        { t: 2.25, layer: 'snare', vel: 0.30, dur: 0.125 },
        { t: 2.5, layer: 'tom_hi', vel: 0.66, dur: 0.25 },
        { t: 2.75, layer: 'tom_mid', vel: 0.74, dur: 0.25 },
        { t: 3.0, layer: 'snare', vel: 0.86, dur: 0.25 },
        { t: 3.125, layer: 'snare', vel: 0.36, dur: 0.125 },
        { t: 3.25, layer: 'tom_mid', vel: 0.84, dur: 0.25 },
        { t: 3.5, layer: 'tom_lo', vel: 0.92, dur: 0.25 },
        { t: 3.625, layer: 'tom_lo', vel: 0.70, dur: 0.125 },
        { t: 3.75, layer: 'snare', vel: 0.96, dur: 0.25 },
        { t: 3.875, layer: 'snare', vel: 0.55, dur: 0.125 },
      ];
      break;
    case 'clapRush':
      ev = [
        { t: 2.0, layer: 'rim', vel: 0.36, dur: 0.125 },
        { t: 2.25, layer: 'snare', vel: 0.30, dur: 0.125 },
        { t: 2.5, layer: 'clap', vel: 0.56, dur: 0.25 },
        { t: 2.75, layer: 'snare', vel: 0.42, dur: 0.25 },
        { t: 3.0, layer: 'clap', vel: 0.76, dur: 0.25 },
        { t: 3.25, layer: 'snare', vel: 0.56, dur: 0.25 },
        { t: 3.5, layer: 'clap', vel: 0.90, dur: 0.25 },
        { t: 3.625, layer: 'snare', vel: 0.66, dur: 0.125 },
        { t: 3.75, layer: 'snare', vel: 0.95, dur: 0.125 },
        { t: 3.875, layer: 'snare', vel: 1.0, dur: 0.125 },
      ];
      break;
    default:
      ev = [];
  }
  return scaled(ev, intensity);
}

/**
 * 도입→하이라이트 직전 빌드업. t는 buildStart 기준 0..buildBeats.
 * 4분 → 8분 → 16분 → 32분으로 가속하며 벨로시티도 올라가고, riser(필터 노이즈 스웹)를 깐다.
 * buildBeats 뒤에는 브레스 컷(무음)이 이어진다.
 */
export function buildIntroBuild({ buildBeats = 4, intensity = 60 } = {}) {
  const I = Math.max(0, Math.min(100, Number(intensity ?? 60)));
  const total = Math.max(1, Number(buildBeats) || 4);
  const f = 0.82 + 0.23 * (I / 100);
  const ev = [];
  let t = 0;
  let guard = 0;
  while (t < total - 1e-9 && guard++ < 200) {
    const p = t / total;
    const step = p < 0.34 ? 1.0 : (p < 0.57 ? 0.5 : (p < 0.82 ? 0.25 : 0.125));
    const prog = Math.min(1, (t + step * 0.5) / total);
    const vel = Math.max(0.12, Math.min(1.0, (0.24 + 0.76 * Math.pow(prog, 1.35)) * f));
    ev.push({ t: Math.round(t * 10000) / 10000, layer: 'snare', vel, dur: Math.min(step, 0.25) });
    if (p >= 0.57 && step <= 0.25 && I >= 55) {
      // 뒤쪽은 탐과 번갈아 더 찰지게
      const li = Math.floor(t * 4) % 4;
      const layer = ['tom_hi', 'snare', 'tom_mid', 'tom_lo'][li];
      if (layer !== 'snare') ev.push({ t: Math.round(t * 10000) / 10000, layer, vel: Math.max(0.15, vel * 0.82), dur: 0.125 });
    }
    t += step;
  }
  // 라이저: 브레스 컷 직전 4박(없으면 빌드 전체)에 깔아 컷과 함께 뚝 끊긴다.
  const riserStart = Math.max(0, total - 4);
  ev.push({ t: riserStart, layer: 'riser', vel: Math.max(0.35, Math.min(1, 0.58 + 0.42 * (I / 100))), dur: total - riserStart });
  return ev.sort((a, b) => a.t - b.t);
}

/** 하이라이트→후반 전환: 무겁게 긁는 탐 캐스케이드 + 심벌 스웰(hyper-fill). t는 마지막 하이라이트 마디 시작 기준 0~4. */
export function buildOutroTransition({ intensity = 60 } = {}) {
  const I = Math.max(0, Math.min(100, Number(intensity ?? 60)));
  const f = 0.82 + 0.22 * (I / 100);
  const ev = [
    { t: 1.5, layer: 'swell', vel: Math.min(1, 0.62 * f + 0.18), dur: 2.5 },
    { t: 2.0, layer: 'tom_hi', vel: 0.62 * f, dur: 0.25 },
    { t: 2.25, layer: 'tom_hi', vel: 0.70 * f, dur: 0.25 },
    { t: 2.5, layer: 'tom_mid', vel: 0.78 * f, dur: 0.25 },
    { t: 2.75, layer: 'tom_mid', vel: 0.85 * f, dur: 0.25 },
    { t: 3.0, layer: 'tom_lo', vel: 0.92 * f, dur: 0.25 },
    { t: 3.25, layer: 'tom_lo', vel: 0.96 * f, dur: 0.25 },
    { t: 3.5, layer: 'tom_lo', vel: 1.0 * f, dur: 0.25 },
    { t: 3.75, layer: 'snare', vel: 0.45 * f, dur: 0.125 },
  ];
  return ev.map((e) => ({ ...e, vel: Math.max(0.1, Math.min(1, e.vel)) }));
}
