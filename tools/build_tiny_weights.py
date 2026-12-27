#!/usr/bin/env python3
"""tiny_melody_v1.npz(183KB, float32) → 브라우저용 fp16 가중치 JS 모듈.

원본 가중치는 music-engine/ai/tiny/weights/tiny_melody_v1.npz 에 있습니다.
이 스크립트는 그 파일을 읽어 float16으로 줄이고(base64, 약 123KB) 고정 순서로
tiny-melody-weights.js 에 넣습니다. 또 JS 순전파 검증용 테스트 벡터를
test/tiny_vector.json 에 저장합니다.

    python3 tools/build_tiny_weights.py [npz 경로]
"""
from __future__ import annotations

import base64
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DEFAULT_NPZ = os.path.abspath(os.path.join(ROOT, "..", "music-engine", "ai", "tiny", "weights", "tiny_melody_v1.npz"))
OUT_JS = os.path.join(ROOT, "tiny-melody-weights.js")
OUT_VEC = os.path.join(ROOT, "test", "tiny_vector.json")

ORDER = ("emb", "Wz", "Uz", "bz", "Wr", "Ur", "br", "Wn", "Un", "bn", "Wo", "bo")


def main() -> int:
    path = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else DEFAULT_NPZ)
    if not os.path.exists(path):
        print(f"[오류] 가중치 파일이 없습니다: {path}")
        return 1
    with np.load(path, allow_pickle=False) as z:
        meta = json.loads(bytes(z["meta"].tobytes()).decode("utf-8"))
        arrays = {k: np.asarray(z[k], dtype=np.float32) for k in ORDER}

    parts = []
    shapes = {}
    for k in ORDER:
        a = arrays[k]
        shapes[k] = list(a.shape)
        parts.append(a.astype("<f2").tobytes())
    raw = b"".join(parts)
    b64 = base64.b64encode(raw).decode("ascii")
    assert len(raw) == sum(arrays[k].size for k in ORDER) * 2

    out_meta = {
        "format": meta.get("format", "tiny-melody-v1"),
        "nGenres": int(meta.get("n_genres", len(meta.get("genres", [])))),
        "genres": list(meta.get("genres", [])),
        "hidden": int(meta.get("hidden", 96)),
        "embDim": int(meta.get("emb_dim", 16)),
        "vocab": int(meta.get("vocab", 18)),
        "pitchLo": int(meta.get("pitch_lo", 69)),
        "pitchHi": int(meta.get("pitch_hi", 84)),
        "params": int(sum(a.size for a in arrays.values())),
        "sourceBytes": int(os.path.getsize(path)),
        "fp16Bytes": int(len(raw)),
        "order": list(ORDER),
        "shapes": {k: [int(x) for x in arrays[k].shape] for k in ORDER},
        "trainSongs": meta.get("train_songs"),
        "trainPhrases": meta.get("train_phrases"),
    }
    meta_json = json.dumps(out_meta, ensure_ascii=False)
    n_params = int(sum(a.size for a in arrays.values()))
    hidden_n = int(arrays["Wo"].shape[0])
    emb_n = int(arrays["emb"].shape[1])
    vocab_n = int(arrays["Wo"].shape[1])
    order_txt = ", ".join(ORDER)
    js = f"""// 자동 생성: tools/build_tiny_weights.py
// music-engine/ai/tiny/weights/tiny_melody_v1.npz (float32, 188,139B) → float16, {len(raw):,}B
// 파라미터 {n_params:,}개 · 1층 GRU 은닉 {hidden_n} · 임베딩 {emb_n} · 토큰 {vocab_n}
// 아래 문자열은 원본 가중치 {order_txt} 순서의 float16 리틀엔디언 바이트입니다.

export const TINY_WEIGHTS_B64 = "{b64}";

export const TINY_MODEL_META = {meta_json};
"""
    with open(OUT_JS, "w", encoding="utf-8") as fp:
        fp.write(js)

    # JS 순전파 검증용 벡터: 실제 조건 하나로 64스텝 로짓(원본 float32 기준)
    tiny_dir = os.path.dirname(os.path.dirname(path))
    sys.path.insert(0, tiny_dir)
    from model import TinyMelodyModel, make_cond_steps  # type: ignore

    model = TinyMelodyModel(arrays, meta)
    cond = make_cond_steps(model.n_genres, 0, 0.5, 0,
                           [5, 9, 0, 7], [[5, 9, 0, 4], [9, 0, 4, 7], [0, 4, 7, 11], [7, 11, 2, 5]], 64)
    tokens = np.array([0, 0, 2, 3, 1, 1, 0, 4, 2, 1, 1, 1, 0, 5, 6, 1] * 4, dtype=np.int64)[None]
    prev = np.zeros((1, 64), dtype=np.int64)
    prev[:, 1:] = tokens[:, :-1]
    x = model._inputs(cond[None], prev)
    h = np.zeros((1, model.hidden), dtype=np.float32)
    logits = []
    for t in range(64):
        h, l, _ = model._step(x[:, t, :], h)
        logits.append([round(float(v), 5) for v in l[0]])
    vec = {
        "note": "tiny_melody_v1 float32 logits for JS forward check",
        "genreIdx": 0, "creativity": 0.5, "kindIdx": 0,
        "roots": [5, 9, 0, 7],
        "pcs": [[5, 9, 0, 4], [9, 0, 4, 7], [0, 4, 7, 11], [7, 11, 2, 5]],
        "tokens": tokens[0].tolist(),
        "logitSteps": [0, 1, 7, 15, 31, 63],
        "logits": [logits[i] for i in (0, 1, 7, 15, 31, 63)],
    }
    os.makedirs(os.path.dirname(OUT_VEC), exist_ok=True)
    with open(OUT_VEC, "w", encoding="utf-8") as fp:
        json.dump(vec, fp, ensure_ascii=False, separators=(",", ":"))

    print(f"wrote {OUT_JS}: {os.path.getsize(OUT_JS):,} bytes (fp16 raw {len(raw):,}B, base64 {len(b64):,} chars)")
    print(f"wrote {OUT_VEC}: {os.path.getsize(OUT_VEC):,} bytes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
