// (music-studio용 ES 모듈 변환 — 원본 music-engine/ai/v2/melody_v2_ref.js 의 UMD 래퍼와 Node CLI 블록만 걷어냈다.
//  디코더 코드·수식·상수는 원본과 동일하다. 모델 로딩·조건 매핑은 ./melody-v2.js 에 있다.)

  const PARAM_ORDER = [
    "tok_emb", "genre_emb", "mode_emb", "tonic_emb", "section_emb",
    "W_ih_l0", "W_hh_l0", "b_ih_l0", "b_hh_l0",
    "W_ih_l1", "W_hh_l1", "b_ih_l1", "b_hh_l1",
    "W_out", "b_out",
  ];
  const VOCAB = 18, REST = 0, HOLD = 1, PITCH_LO = 69, PITCH_HI = 84;
  const STEPS_PER_BAR = 16, BARS_PER_PHRASE = 4, STEPS_PER_PHRASE = 64, CONT_DIM = 54;

  // IEEE 754 binary16 (little-endian uint16) → JS number
  function halfToFloat(h) {
    const s = (h & 0x8000) >> 15;
    const e = (h & 0x7c00) >> 10;
    const f = h & 0x03ff;
    if (e === 0) return (s ? -1 : 1) * Math.pow(2, -14) * (f / 1024);
    if (e === 0x1f) return f ? NaN : (s ? -Infinity : Infinity);
    return (s ? -1 : 1) * Math.pow(2, e - 15) * (1 + f / 1024);
  }

  function readTensor(buf, e) {
    const numel = e.numel | 0;
    const shape = e.shape || [numel];
    const out = new Float32Array(numel);
    if (e.dtype === "float16") {
      const dv = new DataView(buf, e.offset, numel * 2);
      for (let i = 0; i < numel; i++) out[i] = halfToFloat(dv.getUint16(i * 2, true));
      return { data: out, shape };
    }
    if (e.dtype === "int8") {
      const q = new Int8Array(buf, e.offset, numel);
      const nSc = e.scale_shape[0] | 0;
      if (e.scale_offset % 4 !== 0) throw new Error("scale_offset must be 4-byte aligned");
      const sc = new Float32Array(buf, e.scale_offset, nSc);
      if (shape.length === 2) {
        const cols = shape[1] | 0;
        for (let r = 0; r < shape[0]; r++) {
          const s = sc[r];
          for (let j = 0; j < cols; j++) out[r * cols + j] = q[r * cols + j] * s;
        }
      } else {
        const s = sc[0];
        for (let j = 0; j < numel; j++) out[j] = q[j] * s;
      }
      return { data: out, shape };
    }
    if (e.dtype === "float32") {
      const dv = new DataView(buf, e.offset, numel * 4);
      for (let i = 0; i < numel; i++) out[i] = dv.getFloat32(i * 4, true);
      return { data: out, shape };
    }
    throw new Error("unknown dtype " + e.dtype);
  }

  // cond (64×54 Float32Array) 만들기 — meta.condition.cont 참고
  function buildCond(creativity, energy, curRoots, curMasks, nextRoots, nextMasks) {
    const c = new Float32Array(STEPS_PER_PHRASE * CONT_DIM);
    const cr = Math.max(0, Math.min(1, +creativity)), en = Math.max(0, Math.min(1, +energy));
    for (let t = 0; t < STEPS_PER_PHRASE; t++) {
      const o = t * CONT_DIM;
      c[o] = cr; c[o + 1] = en;
      const bar = Math.floor(t / STEPS_PER_BAR);
      c[o + 2 + ((curRoots[bar] | 0) % 12)] = 1;
      const cm = curMasks[bar] >>> 0;
      for (let pc = 0; pc < 12; pc++) if ((cm >>> pc) & 1) c[o + 14 + pc] = 1;
      c[o + 26 + ((nextRoots[bar] | 0) % 12)] = 1;
      const nm = nextMasks[bar] >>> 0;
      for (let pc = 0; pc < 12; pc++) if ((nm >>> pc) & 1) c[o + 38 + pc] = 1;
      const sib = t % STEPS_PER_BAR;
      c[o + 50] = sib / STEPS_PER_BAR;
      c[o + 51] = bar / BARS_PER_PHRASE;
      c[o + 52] = (t % 8) === 0 ? 1 : 0;
      c[o + 53] = sib === 0 ? 1 : 0;
    }
    return c;
  }

  function sigmoid(x) { return 1 / (1 + Math.exp(-Math.max(-40, Math.min(40, x)))); }

  class MelodyV2Ref {
    constructor(weights, meta) {
      this.w = weights;
      this.meta = meta;
      const a = meta.architecture;
      this.H = a.hidden | 0;
      this.V = a.vocab | 0;
      this.inputDim = a.input_dim | 0;
      this.tokDim = a.tok_emb_dim | 0;
      this.genreDim = a.genre_emb_dim | 0;
      this.modeDim = a.mode_emb_dim | 0;
      this.tonicDim = a.tonic_emb_dim | 0;
      this.sectionDim = a.section_emb_dim | 0;
    }

    static fromBuffers(meta, buffer, scheme) {
      scheme = scheme || "int8";
      const wm = meta.weights[scheme];
      const weights = {};
      for (const e of wm.tensors) weights[e.name] = readTensor(buffer, e);
      return new MelodyV2Ref(weights, meta);
    }

    // 한 스텝: x (122) 와 이전 은닉 (h0,h1 각 Float32Array(H)) → [logits(18), h0', h1']
    _step(x, h0, h1) {
      const W = this.w, H = this.H;
      const Wih0 = W.W_ih_l0.data, Whh0 = W.W_hh_l0.data, bih0 = W.b_ih_l0.data, bhh0 = W.b_hh_l0.data;
      const Wih1 = W.W_ih_l1.data, Whh1 = W.W_hh_l1.data, bih1 = W.b_ih_l1.data, bhh1 = W.b_hh_l1.data;
      const Wi = this.inputDim, H3 = 3 * H;
      const gi = new Float32Array(H3), gh = new Float32Array(H3);

      for (let r = 0; r < H3; r++) {
        let s = bih0[r]; const base = r * Wi;
        for (let j = 0; j < Wi; j++) s += Wih0[base + j] * x[j];
        gi[r] = s;
        let sh = bhh0[r]; const baseh = r * H;
        for (let j = 0; j < H; j++) sh += Whh0[baseh + j] * h0[j];
        gh[r] = sh;
      }
      const nh0 = new Float32Array(H);
      for (let k = 0; k < H; k++) {
        const r = sigmoid(gi[k] + gh[k]);
        const z = sigmoid(gi[H + k] + gh[H + k]);
        const n = Math.tanh(gi[2 * H + k] + r * gh[2 * H + k]);
        nh0[k] = (1 - z) * n + z * h0[k];
      }
      for (let r = 0; r < H3; r++) {
        let s = bih1[r]; const base = r * H;
        for (let j = 0; j < H; j++) s += Wih1[base + j] * nh0[j];
        gi[r] = s;
        let sh = bhh1[r];
        for (let j = 0; j < H; j++) sh += Whh1[base + j] * h1[j];
        gh[r] = sh;
      }
      const nh1 = new Float32Array(H);
      for (let k = 0; k < H; k++) {
        const r = sigmoid(gi[k] + gh[k]);
        const z = sigmoid(gi[H + k] + gh[H + k]);
        const n = Math.tanh(gi[2 * H + k] + r * gh[2 * H + k]);
        nh1[k] = (1 - z) * n + z * h1[k];
      }
      const Wout = W.W_out.data, bout = W.b_out.data;
      const logits = new Float32Array(this.V);
      for (let v = 0; v < this.V; v++) {
        let s = bout[v]; const base = v * H;
        for (let j = 0; j < H; j++) s += Wout[base + j] * nh1[j];
        logits[v] = s;
      }
      return [logits, nh0, nh1];
    }

    _makeX(prevTok, genreIdx, modeIdx, tonicIdx, sectionIdx, cond, t) {
      const W = this.w, x = new Float32Array(this.inputDim);
      let o = 0;
      const te = W.tok_emb.data, td = this.tokDim;
      for (let j = 0; j < td; j++) x[o++] = te[prevTok * td + j];
      const tables = [[W.genre_emb.data, this.genreDim, genreIdx], [W.mode_emb.data, this.modeDim, modeIdx],
                      [W.tonic_emb.data, this.tonicDim, tonicIdx], [W.section_emb.data, this.sectionDim, sectionIdx]];
      for (const [dat, d, idx] of tables) {
        const base = idx * d;
        for (let j = 0; j < d; j++) x[o++] = dat[base + j];
      }
      const co = t * CONT_DIM;
      for (let j = 0; j < CONT_DIM; j++) x[o++] = cond[co + j];
      return x;
    }

    // teacher-forcing 등: 조건 1구간 → logits Float32Array(64*18) 와 최종 [h0,h1]
    forward(cond, opts) {
      const T = STEPS_PER_PHRASE, H = this.H;
      const prev = opts.prevTokens || new Uint8Array(T); // 없으면 전부 REST(0)
      let h0 = opts.h ? opts.h[0] : new Float32Array(H);
      let h1 = opts.h ? opts.h[1] : new Float32Array(H);
      const logitsAll = new Float32Array(T * this.V);
      for (let t = 0; t < T; t++) {
        const x = this._makeX(prev[t] | 0, opts.genreIdx | 0, opts.modeIdx | 0, opts.tonicIdx | 0, opts.sectionIdx | 0, cond, t);
        const res = this._step(x, h0, h1);
        logitsAll.set(res[0], t * this.V);
        h0 = res[1]; h1 = res[2];
      }
      return { logits: logitsAll, h: [h0, h1] };
    }

    // 샘플링: rng() → [0,1). opts: {genreIdx, modeIdx, tonicIdx, sectionIdx, temperature, topK, prevToken, h, forceFirstNote}
    sample(cond, opts, rng) {
      const T = STEPS_PER_PHRASE, H = this.H, V = this.V;
      const temperature = opts.temperature == null ? 1.0 : +opts.temperature;
      const topK = opts.topK == null ? 0 : (opts.topK | 0);
      let h0 = opts.h ? opts.h[0] : new Float32Array(H);
      let h1 = opts.h ? opts.h[1] : new Float32Array(H);
      const tokens = new Uint8Array(T);
      let prev = opts.prevToken == null ? REST : (opts.prevToken | 0);
      let started = false;
      const lg = new Float64Array(V);
      for (let t = 0; t < T; t++) {
        const x = this._makeX(prev, opts.genreIdx | 0, opts.modeIdx | 0, opts.tonicIdx | 0, opts.sectionIdx | 0, cond, t);
        const res = this._step(x, h0, h1);
        h0 = res[1]; h1 = res[2];
        for (let v = 0; v < V; v++) lg[v] = res[0][v] / Math.max(1e-3, temperature);
        if (opts.forceFirstNote && !started && t < 8) { lg[0] = -1e9; lg[1] = -1e9; }
        if (topK > 0 && topK < V) {
          const sorted = Array.from(lg).sort((a, b) => b - a);
          const kth = sorted[topK - 1];
          for (let v = 0; v < V; v++) if (lg[v] < kth) lg[v] = -1e9;
        }
        let mx = -Infinity;
        for (let v = 0; v < V; v++) if (lg[v] > mx) mx = lg[v];
        let sum = 0;
        for (let v = 0; v < V; v++) { lg[v] = Math.exp(lg[v] - mx); sum += lg[v]; }
        let u = rng() * sum, tok = V - 1;
        for (let v = 0; v < V; v++) { u -= lg[v]; if (u <= 0) { tok = v; break; } }
        tokens[t] = tok;
        if (tok >= 2) started = true;
        prev = tok;
      }
      return { tokens, h: [h0, h1] };
    }
  }

  function tokensToNotes(tokens, startBeat) {
    startBeat = startBeat || 0;
    const out = []; let cur = null;
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i] | 0;
      if (tok >= 2) {
        if (cur) out.push(cur);
        cur = { step: i, dur: 1, pitch: PITCH_LO + Math.min(PITCH_HI - PITCH_LO, tok - 2) };
      } else if (tok === HOLD && cur) cur.dur += 1;
      else { if (cur) { out.push(cur); cur = null; } }
    }
    if (cur) out.push(cur);
    return out.map(n => ({ start: startBeat + n.step * 0.25, duration: n.dur * 0.25, pitch: n.pitch }));
  }

  // 간단한 시드 RNG (mulberry32) — 브라우저/Node 공용
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

export { MelodyV2Ref, buildCond, tokensToNotes, mulberry32, PARAM_ORDER };
export const fromBuffers = MelodyV2Ref.fromBuffers;
export const MelodyV2 = { MelodyV2Ref, fromBuffers, buildCond, tokensToNotes, mulberry32, PARAM_ORDER };
export default MelodyV2;
