// 오디오 렌더 — Web Audio API의 OfflineAudioContext로 곡을 실제 소리로 만든다.
//
// 구조는 Python 엔진(synth.py)과 같습니다: 음표마다 악기 소리를 만들어 트랙에 쌓고,
// 트랙별 필터·딜레이·리버브 센드를 거쳐 마스터(하이패스/로우패스/에어 셸프/페이드)로 모읍니다.
// 다른 점은 합성 엔진이 numpy 대신 브라우저의 오디오 그래프라는 것뿐입니다.
//
//   const { audio, stats } = await renderSong(song, { onProgress });
//   audio = { left, right, sampleRate }  → encodeWav()로 WAV, <audio>로 바로 재생

import {
  SR, compose, renderInstrument, buildDrumKit, makeReverbIR, makeVinyl, encodeWav, encodeMidi,
} from './engine.js';

export { compose, encodeWav, encodeMidi };

const NOTE_CACHE_LIMIT = 900;

class Cancelled extends Error {
  constructor() { super('취소했습니다'); this.cancelled = true; }
}

function yieldToBrowser() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** 같은 악기·음·길이·세기의 소리는 한 번만 만들고 재사용한다. */
class NoteCache {
  constructor() {
    this.map = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  key(instrument, pitch, durSec, vel) {
    return `${instrument}|${pitch}|${Math.round(durSec * 20)}|${vel}`;
  }

  get(instrument, pitch, durSec, vel01, velByte) {
    const k = this.key(instrument, pitch, durSec, velByte);
    let v = this.map.get(k);
    if (v) { this.hits++; return v; }
    v = renderInstrument(instrument, pitch, durSec, vel01);
    this.misses++;
    if (this.map.size < NOTE_CACHE_LIMIT) this.map.set(k, v);
    return v;
  }
}

/**
 * 곡을 오프라인 렌더한다.
 * @param {object} song compose()의 결과
 * @param {{onProgress?: (p:{stage:string, ratio:number, detail?:string})=>void,
 *          shouldCancel?: ()=>boolean}} hooks
 */
export async function renderSong(song, hooks = {}) {
  const { onProgress = () => {}, shouldCancel = () => false } = hooks;
  const cfg = song.genreCfg;
  const mixCfg = cfg.mix;
  const beatSec = 60.0 / song.bpm;
  const bodySec = song.bars * 4.0 * beatSec;
  const tailSec = Number(mixCfg.tail_seconds ?? 2.5);
  const totalSec = bodySec + tailSec;
  const nTotal = Math.round(totalSec * SR);
  const nBody = Math.round(bodySec * SR);

  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) throw new Error('이 브라우저는 OfflineAudioContext를 지원하지 않습니다.');
  const ctx = new Ctx(2, nTotal, SR);

  // --- 마스터 체인 --------------------------------------------------------
  const arr = song.arrangement || null;
  const introRegion = arr ? arr.regions.find((r) => r.id === 'intro') : null;
  const dropRegion = arr ? arr.regions.find((r) => r.id === 'drop') : null;
  const outroRegion = arr ? arr.regions.find((r) => r.id === 'outro') : null;
  const masterIn = ctx.createGain();
  // 도입(닫힌 로우패스·작은 볼륨) → 하이라이트(활짝) → 후반(점점 닫히고 작아짐) 자동화
  const arrLp = ctx.createBiquadFilter();
  arrLp.type = 'lowpass';
  arrLp.Q.value = 0.707;
  arrLp.frequency.value = arr && dropRegion ? Number(arr.dropLowpass ?? 16000) : 16000;
  const arrGain = ctx.createGain();
  arrGain.gain.value = 1.0;
  masterIn.connect(arrLp);
  arrLp.connect(arrGain);

  const masterHp = ctx.createBiquadFilter();
  masterHp.type = 'highpass';
  masterHp.frequency.value = Number(mixCfg.master_highpass ?? 30);
  masterHp.Q.value = 0.707;
  const masterLp = ctx.createBiquadFilter();
  masterLp.type = 'lowpass';
  masterLp.frequency.value = Number(mixCfg.master_lowpass ?? 16000);
  masterLp.Q.value = 0.707;
  const airDb = Number(mixCfg.air_db ?? 0) + (Number(song.meta.brightness ?? 0) / 100.0) * 6.0;
  const air = ctx.createBiquadFilter();
  air.type = 'highshelf';
  air.frequency.value = Number(mixCfg.air_fc ?? 1800);
  air.gain.value = airDb;
  const fade = ctx.createGain();

  arrGain.connect(masterHp);
  masterHp.connect(masterLp);
  masterLp.connect(air);
  air.connect(fade);
  fade.connect(ctx.destination);

  // 구간별 필터·볼륨 자동화(도입은 서서히 열리고, 브레스 컷에서 뚝 끊긴 뒤 하이라이트에서 활짝 열린다)
  if (arr) {
    const maxFreq = 18000;
    const clampFreq = (f) => Math.max(80, Math.min(maxFreq, Number(f) || 1000));
    if (introRegion) {
      const t0 = introRegion.startBeat * beatSec;
      const cutT = arr.breathCut ? arr.breathCut.startBeat * beatSec : introRegion.endBeat * beatSec;
      const tEnd = Math.max(t0 + 0.05, cutT);
      arrGain.gain.setValueAtTime(Math.max(0.001, Number(arr.introGainStart ?? 0.5)), t0);
      arrGain.gain.linearRampToValueAtTime(Math.max(0.01, Number(arr.introGainEnd ?? 0.8)), tEnd);
      arrLp.frequency.setValueAtTime(clampFreq(arr.introLowpassStart ?? 600), t0);
      arrLp.frequency.exponentialRampToValueAtTime(clampFreq(arr.introLowpassEnd ?? 3600), tEnd);
      if (arr.breathCut) {
        const c0 = arr.breathCut.startBeat * beatSec;
        const c1 = arr.breathCut.endBeat * beatSec;
        arrGain.gain.setValueAtTime(Math.max(0.01, Number(arr.introGainEnd ?? 0.8)), c0);
        arrGain.gain.setValueAtTime(0.025, c0 + 0.008);
        arrGain.gain.setValueAtTime(0.025, Math.max(c0 + 0.012, c1 - 0.004));
        arrLp.frequency.setValueAtTime(clampFreq(Math.max(900, (arr.introLowpassEnd ?? 3600) * 0.45)), c0);
      }
    }
    if (dropRegion) {
      const d0 = dropRegion.startBeat * beatSec;
      const d1 = dropRegion.endBeat * beatSec;
      arrGain.gain.setValueAtTime(Math.max(0.01, Number(arr.dropGain ?? 1.0)), d0);
      arrGain.gain.setValueAtTime(Math.max(0.01, Number(arr.dropGain ?? 1.0)), Math.max(d0 + 0.001, d1 - 0.001));
      arrLp.frequency.setValueAtTime(clampFreq(arr.dropLowpass ?? 16000), d0);
      arrLp.frequency.setValueAtTime(clampFreq(arr.dropLowpass ?? 16000), Math.max(d0 + 0.001, d1 - 0.001));
    }
    if (outroRegion) {
      const o0 = outroRegion.startBeat * beatSec;
      const o1 = outroRegion.endBeat * beatSec;
      arrGain.gain.setValueAtTime(Math.max(0.01, Number(arr.outroGainStart ?? 0.78)), o0);
      arrGain.gain.linearRampToValueAtTime(Math.max(0.01, Number(arr.outroGainEnd ?? 0.1)), o1);
      arrLp.frequency.setValueAtTime(clampFreq(arr.outroLowpassStart ?? 8000), o0);
      arrLp.frequency.exponentialRampToValueAtTime(clampFreq(arr.outroLowpassEnd ?? 420), o1);
    }
  }

  // 페이드 인/아웃(코사인 램프)
  const fadeIn = Number(mixCfg.fade_in ?? 1.0);
  const fadeOut = Number(mixCfg.fade_out ?? 3.0);
  const ramp = (seconds, up) => {
    const n = Math.max(2, Math.round(seconds * 200));
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      curve[i] = up ? 0.5 * (1 - Math.cos(Math.PI * t)) : 0.5 * (1 + Math.cos(Math.PI * t));
    }
    return curve;
  };
  if (fadeIn > 0.01 && fadeIn < totalSec * 0.5) {
    fade.gain.setValueAtTime(0, 0);
    fade.gain.setValueCurveAtTime(ramp(fadeIn, true), 0, fadeIn);
    fade.gain.setValueAtTime(1, fadeIn);
  } else {
    fade.gain.setValueAtTime(1, 0);
  }
  if (fadeOut > 0.01 && fadeOut < totalSec * 0.5) {
    fade.gain.setValueCurveAtTime(ramp(fadeOut, false), totalSec - fadeOut, fadeOut);
  }

  // --- 리버브 버스 --------------------------------------------------------
  const reverbIn = ctx.createGain();
  const convolver = ctx.createConvolver();
  const ir = makeReverbIR(Number(mixCfg.reverb_seconds ?? 1.8), Number(mixCfg.reverb_damp ?? 5500), song.seed + 99);
  const irBuffer = ctx.createBuffer(2, ir.left.length, SR);
  irBuffer.copyToChannel(ir.left, 0);
  irBuffer.copyToChannel(ir.right, 1);
  convolver.buffer = irBuffer;
  reverbIn.connect(convolver);
  convolver.connect(masterIn);

  // --- 트랙 --------------------------------------------------------------
  const kit = song.tracks.some((t) => t.role === 'drums') ? buildDrumKit(cfg.drums.kit, song.seed) : null;
  const cache = new NoteCache();
  const drumBuffers = new Map();   // 드럼 원샷(킷 이름 → AudioBuffer)
  const instBuffers = new Map();   // 악기 음(악기·음높이·길이·세기 → AudioBuffer)
  const drumBuffer = (name) => {
    if (!kit || !kit[name]) return null;
    let b = drumBuffers.get(name);
    if (!b) {
      const mono = kit[name];
      b = ctx.createBuffer(1, mono.length, SR);
      b.copyToChannel(mono, 0);
      drumBuffers.set(name, b);
    }
    return b;
  };

  const totalNotes = song.tracks.reduce((s, t) => s + t.notes.length, 0);
  let done = 0;
  let lastYield = performance.now();

  // 하이라이트 사이드체인 펌핑: 킥이 칠 때 패드·코드·아르페지오를 눌러줬다가 풀어 준다.
  const sidechainRoles = new Set(['pad', 'chords', 'arp']);
  let dropKickSecs = [];
  if (arr && arr.sidechain && dropRegion) {
    const drumsTrack = song.tracks.find((t) => t.role === 'drums');
    if (drumsTrack) {
      dropKickSecs = [...new Set(drumsTrack.notes
        .filter((n) => (n.drum === 'kick' || n.drum === 'pulse') && n.start >= dropRegion.startBeat - 1e-6 && n.start < dropRegion.endBeat - 1e-6)
        .map((n) => Math.round(n.start * beatSec * 1000) / 1000))].sort((a, b) => a - b);
    }
  }
  const outroStartSec = outroRegion ? outroRegion.startBeat * beatSec : null;
  const outroEndSec = outroRegion ? Math.min(totalSec, outroRegion.endBeat * beatSec) : null;
  const wetBoost = arr ? Number(arr.outroWetBoost ?? 1.5) : 1.0;

  for (const tr of song.tracks) {
    const trackGain = ctx.createGain();
    trackGain.gain.value = tr.gain;

    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, tr.pan));

    let node = trackGain;
    if (arr && arr.sidechain && dropRegion && sidechainRoles.has(tr.role) && dropKickSecs.length) {
      const pump = ctx.createGain();
      pump.gain.value = 1.0;
      if (dropKickSecs[0] > 0.002) pump.gain.setValueAtTime(1.0, 0);
      for (let i = 0; i < dropKickSecs.length; i++) {
        const k = dropKickSecs[i];
        const nextK = i + 1 < dropKickSecs.length ? dropKickSecs[i + 1] : dropRegion.endBeat * beatSec;
        if (k < 0 || k >= totalSec) continue;
        const rampDur = Math.min(0.30 * beatSec, Math.max(0.025, (nextK - k) * 0.70));
        pump.gain.setValueAtTime(0.60, k);
        pump.gain.linearRampToValueAtTime(1.0, Math.min(totalSec - 0.001, k + rampDur));
      }
      node.connect(pump);
      node = pump;
    }
    if (tr.lowpass || tr.highpass) {
      const filter = ctx.createBiquadFilter();
      if (tr.lowpass && tr.highpass) {
        // 하나의 바이쿼드로 둘 다는 안 되므로 직렬로 두 개 둔다
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = tr.highpass;
        hp.Q.value = 0.707;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = tr.lowpass;
        lp.Q.value = 0.707;
        node.connect(hp); hp.connect(lp); node = lp;
      } else if (tr.lowpass) {
        filter.type = 'lowpass';
        filter.frequency.value = tr.lowpass;
        filter.Q.value = 0.707;
        node.connect(filter); node = filter;
      } else {
        filter.type = 'highpass';
        filter.frequency.value = tr.highpass;
        filter.Q.value = 0.707;
        node.connect(filter); node = filter;
      }
    }
    node.connect(panner);
    panner.connect(masterIn);

    // 딜레이 센드
    if (tr.delay > 0) {
      const delayNode = ctx.createDelay(2.0);
      delayNode.delayTime.value = Math.max(0.01, Math.min(1.95, tr.delayBeats * beatSec));
      const feedback = ctx.createGain();
      feedback.gain.value = 0.35;
      const wet = ctx.createGain();
      wet.gain.value = tr.delay;
      if (outroStartSec !== null && outroEndSec !== null && outroEndSec > outroStartSec && wetBoost > 1) {
        if (outroStartSec > 0.001) wet.gain.setValueAtTime(tr.delay, 0);
        wet.gain.setValueAtTime(tr.delay, outroStartSec);
        wet.gain.linearRampToValueAtTime(Math.min(1, tr.delay * wetBoost), outroEndSec);
      }
      panner.connect(delayNode);
      delayNode.connect(feedback);
      feedback.connect(delayNode);
      delayNode.connect(wet);
      wet.connect(masterIn);
    }

    // 리버브 센드
    if (tr.reverb > 0) {
      const send = ctx.createGain();
      send.gain.value = tr.reverb;
      if (outroStartSec !== null && outroEndSec !== null && outroEndSec > outroStartSec && wetBoost > 1) {
        if (outroStartSec > 0.001) send.gain.setValueAtTime(tr.reverb, 0);
        send.gain.setValueAtTime(tr.reverb, outroStartSec);
        send.gain.linearRampToValueAtTime(Math.min(1, tr.reverb * wetBoost), outroEndSec);
      }
      panner.connect(send);
      send.connect(reverbIn);
    }

    // 음표 예약
    for (const ev of tr.notes) {
      const when = ev.start * beatSec;
      if (when < 0 || when >= totalSec) { done++; continue; }
      if (tr.role === 'drums') {
        const buf = drumBuffer(ev.drum);
        if (!buf) { done++; continue; }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = Math.pow(Math.max(1, ev.velocity) / 127.0, 1.15) * Math.SQRT2;
        src.connect(g);
        g.connect(trackGain);
        src.start(when);
      } else {
        const durSec = Math.max(0.03, ev.duration * beatSec);
        const velByte = Math.max(1, Math.min(127, Math.round(ev.velocity / 4) * 4));
        const samples = cache.get(tr.instrument, ev.pitch, durSec, velByte / 127.0, velByte);
        const isStereo = samples.right !== samples.left;
        const key = `${tr.instrument}|${ev.pitch}|${Math.round(durSec * 20)}|${velByte}`;
        let buf = instBuffers.get(key);
        if (!buf) {
          buf = ctx.createBuffer(isStereo ? 2 : 1, samples.left.length, SR);
          buf.copyToChannel(samples.left, 0);
          if (isStereo) buf.copyToChannel(samples.right, 1);
          if (instBuffers.size < 1500) instBuffers.set(key, buf);
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(trackGain);
        src.start(when);
      }
      done++;
      if (performance.now() - lastYield > 30) {
        if (shouldCancel()) throw new Cancelled();
        onProgress({ stage: 'notes', ratio: done / Math.max(1, totalNotes), detail: `${done}/${totalNotes} 음` });
        await yieldToBrowser();
        lastYield = performance.now();
      }
    }
  }

  // --- 바이닐(로파이) ----------------------------------------------------
  const vinylLevel = Number(mixCfg.vinyl ?? 0);
  if (vinylLevel > 0) {
    const vin = makeVinyl(nTotal, song.seed + 5);
    const buf = ctx.createBuffer(2, nTotal, SR);
    buf.copyToChannel(vin.left, 0);
    buf.copyToChannel(vin.right, 1);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = vinylLevel;
    src.connect(g);
    g.connect(masterIn);
    src.start(0);
  }

  if (shouldCancel()) throw new Cancelled();
  onProgress({ stage: 'render', ratio: 1, detail: '오디오 렌더 중' });
  await yieldToBrowser();

  const t0 = performance.now();
  const rendered = await ctx.startRendering();
  const renderMs = Math.round(performance.now() - t0);

  const left = rendered.getChannelData(0);
  const right = rendered.getChannelData(1);

  // 통계: 마스터 피크/RMS는 정규화 전 값
  let peak = 0, sumSq = 0;
  for (let i = 0; i < nBody; i++) {
    const a = Math.abs(left[i]), b = Math.abs(right[i]);
    if (a > peak) peak = a;
    if (b > peak) peak = b;
    sumSq += left[i] * left[i] + right[i] * right[i];
  }
  const rms = Math.sqrt(sumSq / Math.max(1, nBody * 2));

  const stats = {
    sampleRate: SR,
    samples: nTotal,
    bodySec: Math.round(bodySec * 1000) / 1000,
    tailSec,
    totalSec: Math.round(totalSec * 1000) / 1000,
    peakDbfs: Math.round(20 * Math.log10(peak + 1e-12) * 10) / 10,
    rmsDbfs: Math.round(20 * Math.log10(rms + 1e-12) * 10) / 10,
    renderMs,
    noteCache: { hits: cache.hits, misses: cache.misses },
  };
  onProgress({ stage: 'done', ratio: 1, detail: '' });
  return { audio: { left, right, sampleRate: SR }, stats };
}

/** 렌더 결과를 WAV Blob으로. */
export function wavBlob(audio) {
  const bytes = encodeWav(audio, { peakDb: -1.0 });
  return new Blob([bytes], { type: 'audio/wav' });
}

/** MIDI Blob. */
export function midiBlob(song) {
  return new Blob([encodeMidi(song)], { type: 'video/midi' });
}
