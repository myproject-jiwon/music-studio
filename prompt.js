// 말로 시키기 — 한국어/영어 한 줄을 작곡 파라미터로 해석한다.
// music-engine/prompt/nl_to_params.py의 규칙표와 해석 순서를 그대로 옮겼습니다.
//
//   interpret('잔잔한 새벽 로파이, 드럼 세게, 2분')
//     → { params: {...}, explain: [...], warnings: [...], leftovers: [...] }
//
// 원칙: 규칙(정규식) 기반이라 모든 표현을 알아듣지는 못한다. 못 알아들은 말은 지어내지 않고
// 기본값을 쓰며, 무엇을 어떻게 해석했는지 한 줄씩 남긴다.

import { DATA, } from './engine-data.js';

const GENRES = DATA.genres;
const GENRE_ALIASES = DATA.genreAliases;
const GENRE_APPROX_NOTE = DATA.genreApproxNote;
const GENRE_FALLBACK = DATA.genreFallback;
const UNSUPPORTED_GENRE_HINTS = DATA.unsupportedGenreHints;
const INSTRUMENT_ALIASES = DATA.instrumentAliases;
const KEEP_ONLY_PARTS = DATA.keepOnlyParts;
const MOOD_RULES = DATA.moodRules;
const STOPWORDS = new Set(DATA.stopwords);

export const DEFAULT_GENRE = 'lofi';
export const DEFAULT_LENGTH = 120;
export const DEFAULT_CREATIVITY = 50;
const LENGTH_MIN = 20, LENGTH_MAX = 420;
const TEMPO_MIN = 30, TEMPO_MAX = 220;
const PART_NAMES = ['melody', 'chords', 'arp', 'pad', 'bass', 'drums'];
const MASK = '\u0001';

const KO_PART = {
  melody: '멜로디', chords: '코드', arp: '아르페지오', pad: '패드',
  bass: '베이스', drums: '드럼', piano: '피아노', guitar: '기타',
};
const koPart = (n) => KO_PART[n] || n;

const FOCUS_CUE_RE = new RegExp(
  '(?:더\\s*)?(?:세게|쎄게|세게좀|강하게|강하|강조|살려|살리|올려|올리고|높여|크게|터지|묵직|'
  + '빡세|빡|중심|위주|주로|앞세|앞으로|많이|풀|두드러|도드라|시원하게'
  + '|(?<![a-z])(?:louder|loud|boost|boosting|prominent|punchy|punch|heavier|heavy|driving'
  + '|up|forward|mainly|more)(?![a-z])'
  + '|(?<![a-z])focus\\s*on(?![a-z]))');
const OFF_CUE_RE = new RegExp(
  '(?:빼|빼고|빼줘|빼줄|빼버|없이|없는|없애|제외|끄고|끄|꺼'
  + '|(?<![a-z])(?:without|no|off|remove|mute|drop|minus|take\\s*out)(?![a-z]))');
const ONLY_CUE_RE = '(?:만|뿐|독주|솔로|(?<![a-z])(?:only|solo)(?![a-z]))';

// ---------------------------------------------------------------------------
// 텍스트 정리 · 한글 자모 유사도
// ---------------------------------------------------------------------------
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';

export function normalize(raw) {
  let t = String(raw || '').normalize('NFKC');
  t = t.replace(/♯/g, '#').replace(/♭/g, 'b').replace(/[–—]/g, '-').replace(/·/g, ' ');
  t = t.toLowerCase();
  t = t.replace(/[^0-9a-z가-힣ㄱ-ㅎㅏ-ㅣ:#.\-]+/g, ' ');
  t = t.replace(/\s+/g, ' ').trim();
  return t;
}

function decompose(text) {
  const out = [];
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const idx = code - 0xAC00;
      out.push(CHO[Math.floor(idx / 588)]);
      out.push(JUNG[Math.floor((idx % 588) / 28)]);
      const jong = JONG[idx % 28];
      if (jong.trim()) out.push(jong);
    } else out.push(ch);
  }
  return out.join('');
}

function lcsLength(a, b) {
  const n = a.length, m = b.length;
  if (!n || !m) return 0;
  let prev = new Array(m + 1).fill(0);
  let cur = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    const t = prev; prev = cur; cur = t;
    cur.fill(0);
  }
  return prev[m];
}

/** 0~1 유사도. 한글은 자모 단위로 비교한다(‘기터브’ ↔ ‘기타’ 같은 거친 발음 보정용). */
export function similar(a, b) {
  if (!a || !b) return 0.0;
  const da = decompose(a), db = decompose(b);
  return (2 * lcsLength(da, db)) / (da.length + db.length);
}

const PARTICLES = ['으로', '이랑', '하고', '처럼', '같은', '부터', '까지', '로', '랑', '와', '과',
  '은', '는', '이', '가', '을', '를', '의', '에', '도', '만', '좀', '더', '요'];

function stripParticle(token) {
  for (const p of PARTICLES) {
    if (token.length > p.length + 1 && token.endsWith(p)) return token.slice(0, -p.length);
  }
  return token;
}

const KOR_NUM = {
  '한': 1, '일': 1, '두': 2, '이': 2, '세': 3, '삼': 3, '네': 4, '사': 4,
  '다섯': 5, '오': 5, '여섯': 6, '육': 6, '일곱': 7, '칠': 7,
  '여덟': 8, '팔': 8, '아홉': 9, '구': 9, '열': 10, '십': 10,
};
const NUM_RE = '(?:\\d+(?:\\.\\d+)?|한|일|두|이|세|삼|네|사|다섯|오|여섯|육|일곱|칠|여덟|팔|아홉|구|열|십)';

function toNumber(text) {
  const t = String(text).trim();
  if (/^\d+(\.\d+)?$/.test(t)) return parseFloat(t);
  if (t in KOR_NUM) return KOR_NUM[t];
  return null;
}

function isInstrumentWord(token) {
  const t = normalize(token).replace(/ /g, '');
  for (const aliases of Object.values(INSTRUMENT_ALIASES)) {
    for (const alias of aliases) if (normalize(alias).replace(/ /g, '') === t) return true;
  }
  return false;
}

function aliasPattern(alias) {
  const a = normalize(alias).trim();
  if (!a) return '';
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (/[가-힣]/.test(a)) {
    const chars = [...a].filter((c) => !/\s/.test(c));
    return chars.map(esc).join('\\s*');
  }
  const parts = a.split(/[\s\-_]+/).filter(Boolean).map(esc);
  return '(?<![a-z0-9])' + parts.join('[\\s\\-_]*') + '(?![a-z0-9])';
}

function partsFor(instrument) {
  const mapping = {
    melody: ['melody'], chords: ['chords'], arp: ['arp'], pad: ['pad'],
    bass: ['bass'], drums: ['drums'], piano: ['chords'], guitar: ['arp'],
  };
  return mapping[instrument] || [];
}

function fmtLen(secs) {
  const m = Math.floor(secs / 60);
  const s = Math.round(secs - m * 60);
  if (m && s) return `${m}분 ${s}초`;
  if (m) return `${m}분`;
  return `${s}초`;
}

/** 정리된 문장 + '이미 해석한 자리' 표시. */
class WorkText {
  constructor(raw) {
    this.raw = raw;
    this.text = normalize(raw);
    this.chars = [...this.text];
  }

  get current() { return this.chars.join(''); }

  finditer(pattern, flags = 'g') {
    const re = new RegExp(pattern, flags.includes('g') ? flags : flags + 'g');
    const out = [];
    let m;
    while ((m = re.exec(this.current)) !== null) {
      out.push(m);
      if (m.index === re.lastIndex) re.lastIndex++;
    }
    return out;
  }

  search(pattern) {
    return new RegExp(pattern).exec(this.current);
  }

  alive(start, end) {
    for (let i = start; i < end; i++) if (this.chars[i] === MASK) return false;
    return true;
  }

  take(start, end) {
    for (let i = Math.max(0, start); i < Math.min(end, this.chars.length); i++) this.chars[i] = MASK;
  }

  surface(start, end) {
    return this.text.slice(Math.max(0, start), Math.min(end, this.text.length)).trim();
  }

  /** 매치 끝을 같은 단어의 나머지 글자까지 늘린다(‘잔잔’ → ‘잔잔한’). */
  extendWord(start, end, maxExtra = 3) {
    let i = end;
    while (i < this.text.length && i - end < maxExtra && /[가-힣]/.test(this.text[i])) i++;
    return i;
  }

  leftovers() {
    const out = [];
    for (const raw of this.current.split(/[\s:.\-]+/)) {
      const tok = raw.trim();
      if (!tok || tok.includes(MASK)) continue;
      if (tok.length < 2) continue;
      if (STOPWORDS.has(tok) || STOPWORDS.has(stripParticle(tok))) continue;
      if (/^[0-9.]+$/.test(tok)) continue;
      if (!out.includes(tok)) out.push(tok);
    }
    return out;
  }
}

// ---------------------------------------------------------------------------
// 해석기
// ---------------------------------------------------------------------------
class Interpreter {
  constructor(raw, genres, loadWarnings = []) {
    this.raw = raw;
    this.genres = genres;
    this.w = new WorkText(raw);
    this.facts = [];
    this.warnings = [...loadWarnings];
    this.seq = 0;
    this.explicit = {};
    this.eff = { tempo_rel: 1.0, bright: 0, reverb: 1.0, delay: 1.0, creat: 0 };
    this.effUsed = { tempo_rel: false, bright: false, reverb: false, delay: false, creat: false };
    this.keyMode = null;
    this.keyModeSrc = null;
    this.moods = [];
    this.genreChoice = null;
    this.genreAlias = null;
    this.genreApprox = null;
    this.genreHints = [];
    this.genreOtherMentions = [];
    this.focus = [];
    this.partsOff = [];
    this.keepOnly = [];
    this.explicitKey = null;
    this.explicitSections = null;
    this.unsupportedHit = false;
  }

  fact(order, text) {
    this.seq++;
    this.facts.push({ order, seq: this.seq, text });
  }

  warn(text) {
    if (!this.warnings.includes(text)) this.warnings.push(text);
  }

  takeMatch(m) { this.w.take(m.index, m.index + m[0].length); }

  // --- 1단계: 숫자로 콕 집어 말한 값
  stageExplicit() {
    this.extractSeed();
    this.extractKey();
    this.extractTempo();
    this.extractCreativity();
    this.extractBrightness();
    this.extractReverbDelay();
    this.extractSwing();
    this.extractSections();
    this.extractLength();
  }

  extractSeed() {
    const m = this.w.search('(?:시드|seed)\\s*(?:는|은|를|값|:|=)*\\s*(\\d{1,10})');
    if (m) {
      this.explicit.seed = parseInt(m[1], 10);
      this.takeMatch(m);
      this.fact(60, `시드: ${this.explicit.seed} (같은 시드면 같은 곡)`);
    }
  }

  extractKey() {
    const ko = { '다': 'C', '라': 'D', '마': 'E', '바': 'F', '사': 'G', '가': 'A', '나': 'B' };
    let m = this.w.search('([다라마바사가나])\\s*(장조|단조)');
    if (m) {
      this.explicitKey = ko[m[1]] + (m[2] === '단조' ? 'm' : '');
      this.takeMatch(m);
      this.fact(41, `조성: ${this.explicitKey} (${m[2]})`);
      return;
    }
    m = this.w.search('(?:키|조성|key)\\s*(?:는|은|를|가|:|=|of)*\\s*([a-g])\\s*(#|b|샤프|플랫)?\\s*(m|min|minor|maj|major|단조|장조)?(?![a-z])');
    if (m) {
      let acc = m[2] || '';
      acc = acc === '샤프' ? '#' : (acc === 'b' || acc === '플랫' ? 'b' : acc);
      const mode = (m[3] || '').toLowerCase();
      const minor = ['m', 'min', 'minor', '단조'].includes(mode);
      this.explicitKey = m[1].toUpperCase() + acc + (minor ? 'm' : '');
      this.takeMatch(m);
      this.fact(41, `조성: ${this.explicitKey} (말한 값)`);
      return;
    }
    m = this.w.search('\\bin\\s+([a-g])\\s*(#|b)?\\s*(minor|major|m|min|maj)\\b');
    if (m) {
      const minor = ['minor', 'm', 'min'].includes(m[3]);
      this.explicitKey = m[1].toUpperCase() + (m[2] || '') + (minor ? 'm' : '');
      this.takeMatch(m);
      this.fact(41, `조성: ${this.explicitKey} (말한 값)`);
      return;
    }
    m = this.w.search('(?:단조|마이너|minor)');
    if (m) {
      this.keyMode = 'minor';
      this.keyModeSrc = '단조로';
      this.w.take(m.index, this.w.extendWord(m.index, m.index + m[0].length));
      return;
    }
    m = this.w.search('(?:장조|메이저|major)');
    if (m) {
      this.keyMode = 'major';
      this.keyModeSrc = '장조로';
      this.w.take(m.index, this.w.extendWord(m.index, m.index + m[0].length));
    }
  }

  extractTempo() {
    for (const pat of [
      '(?:템포|빠르기|속도|비피엠|tempo|bpm)\\s*(?:는|은|를|가|:|=)*\\s*(\\d{2,3})',
      '(\\d{2,3})\\s*(?:bpm|비피엠|템포)',
    ]) {
      const m = this.w.search(pat);
      if (m) {
        let value = parseFloat(m[1]);
        if (value < TEMPO_MIN || value > TEMPO_MAX) {
          const fixed = Math.min(Math.max(value, TEMPO_MIN), TEMPO_MAX);
          this.warn(`템포 ${value} BPM은 엔진 범위(${TEMPO_MIN}~${TEMPO_MAX}) 밖이라 ${fixed}로 맞췄습니다.`);
          value = fixed;
        }
        this.explicit.tempo = value;
        this.takeMatch(m);
        return;
      }
    }
    const m = this.w.search('(?:템포|빠르기|속도|비피엠|tempo|bpm)\\s*(?:는|은|를|가|도|만|쪽)?');
    if (m) this.takeMatch(m);
  }

  extractCreativity() {
    let m = this.w.search('(?:창의력|창의성|창의|creativity|creative)\\s*(?:은|이|을|를|:|=)*\\s*(\\d{1,3})');
    if (m) { this.explicit.creativity = parseFloat(m[1]); this.takeMatch(m); return; }
    m = this.w.search('(\\d{1,3})\\s*(?:으로|로)?\\s*(?:창의력|creativity)');
    if (m) { this.explicit.creativity = parseFloat(m[1]); this.takeMatch(m); return; }
    m = this.w.search('(?:창의력|창의)\\s*(?:을|를)?\\s*(?:최대|최고|풀|많이|높게|높은|끝까지)');
    if (m) {
      this.explicit.creativity = 95;
      this.takeMatch(m);
      this.fact(52, '창의력: 95 (’최대·높게’ → 최대한 변주)');
      return;
    }
    m = this.w.search('(?:창의력|창의)\\s*(?:을|를)?\\s*(?:최소|없이|낮게|낮은|제로|0)');
    if (m) {
      this.explicit.creativity = 5;
      this.takeMatch(m);
      this.fact(52, '창의력: 5 (’최소·없이’ → 프리셋에 가깝게)');
      return;
    }
    m = this.w.search('(?:변주\\s*(?:많이|강하게|크게)|많이\\s*바꿔|실험적|독특|새롭|과감|파격|뜻밖|예측\\s*불가|wild|experimental|creative high)');
    if (m) {
      this.explicit.creativity = 85;
      const phrase = this.w.surface(m.index, m.index + m[0].length);
      this.takeMatch(m);
      this.fact(52, `창의력: 85 (‘${phrase}’ → 변주 많이)`);
      return;
    }
    m = this.w.search('(?:프리셋\\s*(?:대로|그대로)|단순하게|단순히|기본대로|변주\\s*(?:없이|적게)|예측\\s*가능|평범|무난|안전하게|그대로|plain|simple|predictable)');
    if (m) {
      this.explicit.creativity = 15;
      const phrase = this.w.surface(m.index, m.index + m[0].length);
      this.takeMatch(m);
      this.fact(52, `창의력: 15 (‘${phrase}’ → 프리셋에 가깝게)`);
    }
  }

  extractBrightness() {
    let m = this.w.search('(?:밝기|톤|brightness|tone)\\s*(?:는|을|를|:|=)*\\s*(-?\\d{1,3})');
    if (m) {
      this.explicit.brightness = Math.min(Math.max(parseFloat(m[1]), -100), 100);
      this.takeMatch(m);
      return;
    }
    m = this.w.search('밝기\\s*(?:를|을)?\\s*(낮|내려|내리|줄|다운)');
    if (m) {
      this.explicit.brightness = -30;
      this.takeMatch(m);
      this.fact(56, '밝기: -30 (’밝기 낮춰’ → 어둡게)');
      return;
    }
    m = this.w.search('밝기\\s*(?:를|을)?\\s*(올|높|업)');
    if (m) {
      this.explicit.brightness = 30;
      this.takeMatch(m);
      this.fact(56, '밝기: +30 (’밝기 올려’ → 밝게)');
    }
  }

  extractReverbDelay() {
    let m = this.w.search('(?:리버브|잔향|reverb)\\s*(?:는|를|을|:|=)*\\s*(\\d+(?:\\.\\d+)?)');
    if (m) {
      this.explicit.reverb = Math.min(Math.max(parseFloat(m[1]), 0), 2);
      this.takeMatch(m);
    } else {
      m = this.w.search('(?:리버브|잔향|reverb)\\s*(?:를|을)?\\s*(많이|크게|강하게|넓게|풍부|big|lots?)');
      if (m) { this.explicit.reverb = 1.6; this.takeMatch(m); }
      else {
        m = this.w.search('(?:리버브|잔향|reverb)\\s*(?:를|을)?\\s*(적게|조금|줄|작게|건조|마르|드라이|dry|little)');
        if (m) { this.explicit.reverb = 0.5; this.takeMatch(m); }
      }
    }
    m = this.w.search('(?:딜레이|에코|delay|echo)\\s*(?:는|를|을|:|=)*\\s*(\\d+(?:\\.\\d+)?)');
    if (m) {
      this.explicit.delay = Math.min(Math.max(parseFloat(m[1]), 0), 2);
      this.takeMatch(m);
    } else {
      m = this.w.search('(?:딜레이|에코|delay|echo)\\s*(?:를|을)?\\s*(많이|크게|강하게|넓게)');
      if (m) {
        this.explicit.delay = 1.6;
        this.takeMatch(m);
        this.fact(58, '딜레이: ×1.6 (’딜레이 많이’)');
      } else {
        m = this.w.search('(?:딜레이|에코|delay|echo)\\s*(?:를|을)?\\s*(적게|조금|줄|작게|없이|빼)');
        if (m) {
          this.explicit.delay = 0.3;
          this.takeMatch(m);
          this.fact(58, '딜레이: ×0.3 (’딜레이 적게’)');
        }
      }
    }
  }

  extractSwing() {
    let m = this.w.search('(?:스윙|swing)\\s*(?:은|을|를|:|=)*\\s*(\\d+(?:\\.\\d+)?)');
    if (m) {
      let value = parseFloat(m[1]);
      if (value > 0.3) value = value <= 30 ? value / 100 : 0.3;
      this.explicit.swing = Math.round(Math.min(Math.max(value, 0), 0.3) * 1000) / 1000;
      this.takeMatch(m);
      this.fact(59, `스윙: ${this.explicit.swing}박 (말한 값)`);
      return;
    }
    m = this.w.search('(?:스윙|swing)\\s*(?:을|를)?\\s*(강하게|많이|묵직|넣|줘|있게|좀)');
    if (m) {
      this.explicit.swing = 0.2;
      this.takeMatch(m);
      this.fact(59, '스윙: 0.2박 (’스윙 넣어/강하게’)');
      return;
    }
    m = this.w.search('(?:스트레이트|정박|스윙\\s*없이|스윙\\s*빼|no swing|straight)');
    if (m) {
      this.explicit.swing = 0;
      this.takeMatch(m);
      this.fact(59, '스윙: 0박 (’스트레이트/스윙 없이’)');
    }
  }

  extractSections() {
    let m = this.w.search('(?<![a-z])([abc]{3,8})(?![a-z])');
    if (m && new Set(m[1].split('')).size >= 2) {
      this.explicitSections = m[1].toUpperCase();
      this.takeMatch(m);
      this.fact(45, `섹션: ${this.explicitSections} (말한 구성 그대로, 길이는 구조가 정함)`);
      return;
    }
    const koMap = {
      '인트로': 'intro', '아웃트로': 'outro', '아우트로': 'outro',
      '브릿지': 'C', '브리지': 'C', '간주': 'C', '벌스': 'A', '후렴': 'B',
      '코러스': 'B', '코러스부': 'B', '후렴구': 'B',
    };
    const enMap = {
      intro: 'intro', outro: 'outro', bridge: 'C', verse: 'A',
      chorus: 'B', hook: 'B', break: 'C', breakdown: 'C',
    };
    const keys = Object.keys(koMap).sort((a, b) => b.length - a.length);
    const tokenRe = keys.join('|') + '|intro|outro|bridge|verse|chorus|hook|breakdown|break|(?<![a-z])[abc](?![a-z])';
    const tokens = this.w.finditer(tokenRe);
    if (tokens.length >= 3) {
      const group = [tokens[0]];
      for (let i = 1; i < tokens.length; i++) {
        const prev = tokens[i - 1], cur = tokens[i];
        const gap = this.w.current.slice(prev.index + prev[0].length, cur.index);
        if (/^[\s\-,/&]*(?:그리고|다음|그다음|then)?[\s\-,/&]*$/.test(gap || '')) group.push(cur);
        else break;
      }
      if (group.length >= 3) {
        const kinds = group.map((tok) => {
          const word = tok[0].toLowerCase();
          return koMap[word] || enMap[word] || word.toUpperCase();
        });
        this.explicitSections = kinds.join('-');
        this.w.take(group[0].index, group[group.length - 1].index + group[group.length - 1][0].length);
        this.fact(45, `섹션: ${this.explicitSections} (말한 구성 그대로, 길이는 구조가 정함)`);
      }
    }
  }

  extractLength() {
    let m = this.w.search('(?<![\\d.])(\\d{1,2})\\s*:\\s*(\\d{2})(?![\\d])');
    if (m) { this.setLength(parseFloat(m[1]) * 60 + parseFloat(m[2]), m, `${m[1]}분 ${m[2]}초`); return; }
    m = this.w.search(`(${NUM_RE})\\s*(?:분|minute?s?|min)\\s*(\\d{1,2})\\s*(?:초|seconds?|secs?|s)(?![a-z])`);
    if (m) { this.setLength((toNumber(m[1]) || 0) * 60 + parseFloat(m[2]), m, `${m[1]}분 ${m[2]}초`); return; }
    m = this.w.search(`(${NUM_RE})\\s*분\\s*(?:반|하고\\s*반)`);
    if (m) { this.setLength((toNumber(m[1]) || 0) * 60 + 30, m, `${m[1]}분 반`); return; }
    m = this.w.search(`(${NUM_RE})\\s*시간`);
    if (m) { this.setLength((toNumber(m[1]) || 0) * 3600, m, `${m[1]}시간`); return; }
    m = this.w.search(`(?<![\\d.])(${NUM_RE})\\s*(?:분|minutes?|min|mins|m)(?![a-z])`);
    if (m && toNumber(m[1])) { this.setLength((toNumber(m[1]) || 0) * 60, m, `${m[1]}분`); return; }
    m = this.w.search(`(?<![\\d.])(${NUM_RE})\\s*(?:초|seconds?|secs?|s)(?![a-z])`);
    if (m && toNumber(m[1])) { this.setLength(toNumber(m[1]), m, `${m[1]}초`); return; }
    m = this.w.search('(?:길이|재생시간|length)\\s*(?:는|은|를|:|=)*\\s*(\\d{2,3})');
    if (m) { this.setLength(parseFloat(m[1]), m, `${m[1]}초`); return; }
    m = this.w.search('(?:짧게|짧은|짧고|short)');
    if (m) { this.setLength(60.0, m, '’짧게’ → 1분'); return; }
    m = this.w.search('(?:길게|긴|넉넉|longer|long)');
    if (m) this.setLength(180.0, m, '’길게’ → 3분');
  }

  setLength(secs, m, phrase) {
    const clamped = Math.min(Math.max(secs, LENGTH_MIN), LENGTH_MAX);
    if (clamped !== secs) {
      this.warn(`길이 ${secs}초는 엔진 범위(${LENGTH_MIN}~${LENGTH_MAX}초) 밖이라 ${clamped}초로 맞췄습니다.`);
    }
    this.explicit.length = clamped;
    this.takeMatch(m);
    this.fact(50, `길이: ${fmtLen(clamped)} (${clamped}초) — ‘${phrase}’`);
  }

  // --- 2단계: 장르
  stageGenre() {
    this.unsupportedGenres();
    const candidates = [];
    for (const [genre, aliases] of Object.entries(GENRE_ALIASES)) {
      for (const [alias, weight] of aliases) {
        const pat = aliasPattern(alias);
        if (!pat) continue;
        for (const m of this.w.finditer(pat)) {
          if (!this.w.alive(m.index, m.index + m[0].length)) continue;
          candidates.push([weight, m.index, genre, alias]);
        }
      }
    }
    candidates.sort((a, b) => (b[0] - a[0]) || (b[1] - a[1]));
    let picked = null;
    for (const cand of candidates) {
      if (this.w.alive(cand[1], cand[1] + normalize(cand[3]).length)) { picked = cand; break; }
    }
    if (picked) {
      const [weight, start, genre, alias] = picked;
      this.genreChoice = genre;
      this.genreAlias = alias;
      const pat = aliasPattern(alias);
      let end = start + normalize(alias).replace(/ /g, '').length;
      const m = new RegExp(pat).exec(this.w.current.slice(start));
      if (m) end = start + m[0].length;
      this.genreApprox = GENRE_APPROX_NOTE[alias] || null;
      this.w.take(start, end);
      this.genreOtherMentions = [...new Set(candidates.filter((c) => c[2] !== genre && c[0] >= 70).map((c) => c[2]))];
      for (const [, cstart, , calias] of candidates) {
        const m2 = new RegExp(aliasPattern(calias)).exec(this.w.current.slice(cstart));
        if (m2 && this.w.alive(cstart, cstart + m2[0].length)) this.w.take(cstart, cstart + m2[0].length);
      }
      return;
    }
    // 오타·발음 보정
    let best = null;
    for (const tokMatch of this.w.finditer('[가-힣]{2,}|[a-z]{3,}')) {
      const tok = tokMatch[0];
      if (!this.w.alive(tokMatch.index, tokMatch.index + tok.length)) continue;
      const stem = stripParticle(tok);
      if (STOPWORDS.has(stem) || isInstrumentWord(stem)) continue;
      for (const [genre, aliases] of Object.entries(GENRE_ALIASES)) {
        for (const [alias, weight] of aliases) {
          const clean = normalize(alias).replace(/ /g, '');
          if (clean.length < 3 || stem.length < 3) continue;
          if (Math.abs(clean.length - stem.length) > 2) continue;
          const ratio = similar(stem, clean);
          if (ratio >= 0.78 && (!best || ratio > best[0])) {
            best = [ratio, genre, alias, tokMatch.index, tokMatch.index + tok.length, stem];
          }
        }
      }
    }
    if (best) {
      const [, genre, alias, start, end, stem] = best;
      this.genreChoice = genre;
      this.genreAlias = alias;
      this.w.take(start, end);
      this.warn(`‘${stem}’를 ‘${alias}’(${genre})로 알아들었습니다(발음/오타 보정).`);
    }
  }

  unsupportedGenres() {
    for (const [pattern, message] of UNSUPPORTED_GENRE_HINTS) {
      const m = this.w.search(pattern);
      if (m && this.w.alive(m.index, m.index + m[0].length)) {
        this.w.take(m.index, this.w.extendWord(m.index, m.index + m[0].length));
        this.unsupportedHit = true;
        this.warn(message);
      }
    }
  }

  // --- 3단계: 분위기
  stageMood() {
    for (const rule of MOOD_RULES) {
      const hits = this.w.finditer(rule.re).filter((m) => this.w.alive(m.index, m.index + m[0].length));
      if (!hits.length) continue;
      const first = hits[0];
      const phrase = this.w.surface(first.index, this.w.extendWord(first.index, first.index + first[0].length));
      for (const m of hits) this.w.take(m.index, this.w.extendWord(m.index, m.index + m[0].length));
      const eff = rule.effects;
      const parts = [];
      if ('tempo_rel' in eff) {
        this.eff.tempo_rel *= eff.tempo_rel;
        this.effUsed.tempo_rel = true;
        parts.push(`템포 ×${eff.tempo_rel.toFixed(2)}`);
      }
      if ('bright' in eff) {
        this.eff.bright += eff.bright;
        this.effUsed.bright = true;
        parts.push(`밝기 ${eff.bright > 0 ? '+' : ''}${eff.bright}`);
      }
      if ('reverb' in eff) {
        this.eff.reverb *= eff.reverb;
        this.effUsed.reverb = true;
        parts.push(`리버브 ×${eff.reverb.toFixed(2)}`);
      }
      if ('delay' in eff) {
        this.eff.delay *= eff.delay;
        this.effUsed.delay = true;
        parts.push(`딜레이 ×${eff.delay.toFixed(2)}`);
      }
      if ('creat' in eff) {
        this.eff.creat += eff.creat;
        this.effUsed.creat = true;
        parts.push(`창의력 ${eff.creat > 0 ? '+' : ''}${eff.creat}`);
      }
      if ('key_mode' in eff) {
        this.keyMode = eff.key_mode;
        this.keyModeSrc = phrase;
        parts.push(eff.key_mode === 'minor' ? '단조' : '장조');
      }
      if (rule.hint) this.genreHints.push([rule.hint, phrase]);
      this.moods.push(rule.id);
      this.fact(rule.order, `분위기 ‘${phrase}’(${rule.label}) → ${parts.join(' · ')}`);
    }
  }

  // --- 4단계: 악기 강조 / 빼기 / 하나만
  stageInstrument() {
    this.vocal();
    this.partsOffStage();
    this.only();
    this.focusStage();
    this.walkingBass();
    this.bareInstruments();
  }

  vocal() {
    const m = this.w.search('(?:보컬|보칼|vocal|vocals|가사|lyrics|노래하는|singing)');
    if (m) {
      this.w.take(m.index, this.w.extendWord(m.index, m.index + m[0].length));
      this.warn('이 엔진은 인스트루멘털(연주곡)만 만듭니다 — 보컬·가사는 넣을 수 없습니다.');
    }
  }

  findInstruments(start, end, fuzzy = false) {
    const seg = this.w.current.slice(start, end);
    const hits = [];
    for (const [name, aliases] of Object.entries(INSTRUMENT_ALIASES)) {
      for (const alias of aliases) {
        const pat = aliasPattern(alias);
        if (!pat) continue;
        const patK = /[가-힣]/.test(alias) ? pat : '(?<![a-z])' + pat + '(?![a-z])';
        const re = new RegExp(patK, 'g');
        let m;
        while ((m = re.exec(seg)) !== null) {
          hits.push([name, start + m.index, start + m.index + m[0].length]);
          if (m.index === re.lastIndex) re.lastIndex++;
        }
      }
    }
    hits.sort((a, b) => (a[1] - b[1]) || ((b[2] - b[1]) - (a[2] - a[1])));
    const out = [];
    for (const hit of hits) {
      if (out.every((o) => hit[2] <= o[1] || hit[1] >= o[2])) out.push(hit);
    }
    if (fuzzy) {
      const taken = out.map((h) => [h[1], h[2]]);
      const re = new RegExp('[가-힣]{2,}|[a-z]{3,}', 'g');
      let tok;
      while ((tok = re.exec(seg)) !== null) {
        const ts = start + tok.index, te = start + tok.index + tok[0].length;
        if (taken.some(([s, e]) => ts < e && te > s)) continue;
        const stem = stripParticle(tok[0]);
        let best = null;
        for (const [name, aliases] of Object.entries(INSTRUMENT_ALIASES)) {
          for (const alias of aliases) {
            const clean = normalize(alias).replace(/ /g, '');
            if (clean.length < 2 || stem.length < 2) continue;
            if (clean[0] !== stem[0]) continue;
            const ratio = similar(stem, clean);
            const limit = clean.length >= 3 ? 0.72 : 0.55;
            if (ratio >= limit && (!best || ratio > best[0])) best = [ratio, name];
          }
        }
        if (best) {
          out.push([best[1], ts, te]);
          this.warn(`‘${tok[0]}’를 악기 ‘${koPart(best[1])}’(으)로 알아들었습니다(발음/오타 보정).`);
        }
      }
      out.sort((a, b) => a[1] - b[1]);
    }
    return out;
  }

  instrumentsForCue(cueStart, cueEnd, before = 16, after = 12, fuzzy = false) {
    let near = this.findInstruments(Math.max(0, cueStart - before), cueStart, fuzzy)
      .filter((h) => this.w.alive(h[1], h[2]));
    near = near.filter((h) => cueStart - h[2] <= 14);
    if (near.length) {
      near.sort((a, b) => b[2] - a[2]);
      const group = [near[0]];
      for (const h of near.slice(1)) {
        const gap = this.w.current.slice(h[2], group[group.length - 1][1]);
        if (/^[\s,]*(?:이랑|랑|와|과|하고|및|and|&|\/)?[\s,]*$/.test(gap || '')) group.push(h);
        else break;
      }
      return group.sort((a, b) => a[1] - b[1]);
    }
    const tail = this.findInstruments(cueEnd, Math.min(this.w.current.length, cueEnd + after), fuzzy)
      .filter((h) => this.w.alive(h[1], h[2]));
    return tail.slice(0, 1);
  }

  partsOffStage() {
    for (const m of this.w.finditer(OFF_CUE_RE)) {
      if (!this.w.alive(m.index, m.index + m[0].length)) continue;
      const found = this.instrumentsForCue(m.index, m.index + m[0].length, 16, 10, true);
      if (!found.length) continue;
      const names = [];
      for (const [name, s, e] of found) {
        if (!names.includes(name)) names.push(name);
        this.w.take(s, e);
      }
      const cueEnd = this.w.extendWord(m.index, m.index + m[0].length);
      const phrase = this.w.surface(
        Math.min(m.index, ...found.map((h) => h[1])),
        Math.max(cueEnd, ...found.map((h) => h[2])),
      ).trim();
      this.w.take(m.index, cueEnd);
      const parts = [];
      for (const name of names) parts.push(...partsFor(name));
      for (const p of parts) if (!this.partsOff.includes(p)) this.partsOff.push(p);
      this.fact(31, `구성: ${[...new Set(parts)].map(koPart).join(', ')} 빼기 — ‘${phrase}’`);
    }
  }

  only() {
    for (const m of this.w.finditer(ONLY_CUE_RE)) {
      if (!this.w.alive(m.index, m.index + m[0].length)) continue;
      const found = this.findInstruments(Math.max(0, m.index - 14), m.index).filter((h) => this.w.alive(h[1], h[2]));
      if (!found.length) continue;
      const near = found.filter((h) => m.index - h[2] >= 0 && m.index - h[2] <= 6);
      const use = near.length ? near : found;
      const names = [];
      for (const [name, s, e] of use) {
        if (!names.includes(name)) names.push(name);
        this.w.take(s, e);
      }
      this.w.take(m.index, m.index + m[0].length);
      for (const name of names) if (!this.keepOnly.includes(name)) this.keepOnly.push(name);
    }
  }

  focusStage() {
    for (const m of this.w.finditer(FOCUS_CUE_RE)) {
      if (!this.w.alive(m.index, m.index + m[0].length)) continue;
      const found = this.instrumentsForCue(m.index, m.index + m[0].length, 18, 12, true);
      if (!found.length) continue;
      const names = [];
      for (const [name, s, e] of found) {
        if (!names.includes(name)) names.push(name);
        this.w.take(s, e);
      }
      const cueEnd = this.w.extendWord(m.index, m.index + m[0].length);
      const phrase = this.w.surface(
        Math.min(m.index, ...found.map((h) => h[1])),
        Math.max(cueEnd, ...found.map((h) => h[2])),
      ).trim();
      const tail = this.w.current.slice(cueEnd, cueEnd + 10);
      const neg = /^\s*(?:하지\s*말고|하지\s*말|하지마|지\s*말|말고|말아|않|don'?t|not|no)/.exec(tail);
      if (neg) {
        for (const [, s, e] of found) this.w.take(s, e);
        this.w.take(m.index, cueEnd + neg[0].length);
        this.fact(32, `‘${phrase}’는 하지 말라는 뜻으로 보고 강조를 넣지 않았습니다(기본 비율).`);
        continue;
      }
      for (const name of names) if (!this.focus.includes(name)) this.focus.push(name);
      this.w.take(m.index, cueEnd);
      this.fact(32, `악기 강조: ${names.map(koPart).join(', ')} — ‘${phrase}’`);
    }
  }

  bareInstruments() {
    const found = this.findInstruments(0, this.w.current.length).filter((h) => this.w.alive(h[1], h[2]));
    const names = [];
    for (const [name, s, e] of found) {
      if (names.includes(name)) continue;
      names.push(name);
      this.w.take(s, e);
    }
    if (!names.length) return;
    for (const name of names) if (!this.focus.includes(name)) this.focus.push(name);
    this.fact(34, `악기 강조: ${names.map(koPart).join(', ')} — 악기 이름만 나와 그 악기를 살렸습니다`);
  }

  walkingBass() {
    const m = this.w.search('(?:워킹\\s*베이스|walking\\s*bass)');
    if (m) {
      if (!this.focus.includes('bass')) this.focus.push('bass');
      this.w.take(m.index, m.index + m[0].length);
      this.fact(32, '악기 강조: 베이스 — ‘워킹 베이스’');
      this.genreHints.push(['jazz', '워킹 베이스']);
    }
  }

  // --- 5단계: 빠르게/느리게
  stageModifier() {
    let m = this.w.search('(?:템포|속도)\\s*(?:를|를\\s*)?(?:올|높)|빠르게|빠른|빠릿|빨리|fast(?:er)?|uptempo|speed\\s*up|신속');
    if (m) {
      const phrase = this.w.surface(m.index, m.index + m[0].length);
      this.takeMatch(m);
      this.eff.tempo_rel *= 1.12;
      this.effUsed.tempo_rel = true;
      this.moods.push('fast');
      this.fact(40, `‘${phrase}’ → 템포 빠르게(×1.12)`);
      return;
    }
    m = this.w.search('(?:템포|속도)\\s*(?:를\\s*)?(?:내|낮)|느리게|느린|느릿|천천히|슬로우|slow(?:er)?|down\\s*tempo');
    if (m) {
      const phrase = this.w.surface(m.index, m.index + m[0].length);
      this.takeMatch(m);
      this.eff.tempo_rel *= 0.90;
      this.effUsed.tempo_rel = true;
      this.moods.push('slow');
      this.fact(40, `‘${phrase}’ → 템포 느리게(×0.90)`);
    }
  }

  // --- 결과 만들기
  resolve() {
    const available = Object.keys(this.genres);
    const defaultGenre = available.includes(DEFAULT_GENRE) ? DEFAULT_GENRE : (available[0] || 'lofi');

    let genre, how;
    if (this.genreChoice) { genre = this.genreChoice; how = '말한 대로'; }
    else if (this.keepOnly.length === 1 && this.keepOnly[0] === 'piano' && 'ambient' in this.genres) {
      genre = 'ambient';
      how = '‘피아노만’이라 피아노가 코드와 멜로디를 모두 맡는 장르(ambient)를 골랐습니다';
    } else if (this.genreHints.length) {
      genre = this.genreHints[0][0];
      how = `장르 이름은 없고 ‘${this.genreHints[0][1]}’ 같은 말에서 추측했습니다`;
      if (!(genre in this.genres)) { genre = defaultGenre; how = '장르를 알아내지 못해 기본값'; }
    } else { genre = defaultGenre; how = '장르를 말하지 않아 기본값'; }

    if (!(genre in this.genres)) {
      let alt = GENRE_FALLBACK[genre];
      if (!(alt in this.genres)) alt = defaultGenre;
      this.warn(`엔진에 ‘${genre}’ 프리셋이 아직 없어 ‘${alt}’로 대신 뽑습니다. (엔진에 있는 장르: ${available.join(', ')})`);
      how = `‘${genre}’ 프리셋이 엔진에 없어 ‘${alt}’로 대신`;
      genre = alt;
    }

    const cfg = this.genres[genre] || {};
    const title = cfg.title || genre;
    this.fact(10, `장르: ${title} — ${how}`);
    if (this.genreApprox) this.warn(`‘${this.genreApprox}’ 전용 프리셋은 없어 가장 가까운 ‘${title}’로 뽑습니다.`);
    if (this.genreOtherMentions.length) {
      const others = this.genreOtherMentions.filter((g) => g in this.genres).map((g) => this.genres[g].title || g);
      if (others.length) {
        this.warn(`장르를 여러 개 말해 마지막에 말한 ‘${title}’를 골랐습니다 (다른 후보: ${others.join(', ')}).`);
      }
    }

    const baseBpm = parseFloat(cfg.default_bpm || 90);
    let tempo = null;
    if ('tempo' in this.explicit) {
      tempo = Math.round(this.explicit.tempo);
      this.fact(42, `템포: ${tempo} BPM (말한 값)`);
    } else if (this.effUsed.tempo_rel) {
      tempo = Math.round(Math.min(Math.max(baseBpm * this.eff.tempo_rel, TEMPO_MIN), TEMPO_MAX));
      this.fact(42, `템포: ${baseBpm} → ${tempo} BPM (장르 기본 × 분위기 ${this.eff.tempo_rel.toFixed(2)})`);
    } else {
      this.fact(42, `템포: ${baseBpm} BPM (장르 기본)`);
    }

    let creat;
    if ('creativity' in this.explicit) {
      creat = Math.round(Math.min(Math.max(this.explicit.creativity, 0), 100));
      if (!this.facts.some((f) => f.text.startsWith('창의력:'))) this.fact(52, `창의력: ${creat} (말한 값)`);
    } else if (this.effUsed.creat) {
      creat = Math.round(Math.min(Math.max(DEFAULT_CREATIVITY + this.eff.creat, 0), 100));
      this.fact(52, `창의력: ${creat} (기본 ${DEFAULT_CREATIVITY} + 분위기 ${this.eff.creat > 0 ? '+' : ''}${this.eff.creat})`);
    } else {
      creat = DEFAULT_CREATIVITY;
      this.fact(52, `창의력: ${creat} (기본값)`);
    }

    let key = null;
    const baseKey = String(cfg.default_key || 'C');
    if (this.explicitKey) key = this.explicitKey;
    else if (this.keyMode) {
      const tonic = baseKey.endsWith('m') ? baseKey.slice(0, -1) : baseKey;
      const isMinor = baseKey.endsWith('m');
      if (this.keyMode === 'minor' && !isMinor) {
        key = tonic + 'm';
        this.fact(41, `조성: ${baseKey} → ${key} (분위기 ‘${this.keyModeSrc}’ → 단조)`);
      } else if (this.keyMode === 'major' && isMinor) {
        key = tonic;
        this.fact(41, `조성: ${baseKey} → ${key} (분위기 ‘${this.keyModeSrc}’ → 장조)`);
      } else {
        key = null;
        this.fact(41, `조성: ${baseKey} (장르 기본, 이미 ${isMinor ? '단조' : '장조'})`);
      }
    } else {
      this.fact(41, `조성: ${baseKey} (장르 기본)`);
    }

    const length = Math.round(this.explicit.length ?? DEFAULT_LENGTH);
    if (!('length' in this.explicit)) {
      this.fact(50, `길이: ${fmtLen(length)} (${length}초) — 길이를 말하지 않아 기본 2분`);
    }
    if (this.explicitSections) {
      this.fact(51, '섹션 구성을 말해서 길이 대신 그 구조의 마디 수로 곡 길이가 정해집니다.');
    }

    let reverb = null;
    if ('reverb' in this.explicit) {
      reverb = Math.round(this.explicit.reverb * 100) / 100;
      this.fact(57, `리버브: ×${reverb} (말한 값)`);
    } else if (this.effUsed.reverb && Math.abs(this.eff.reverb - 1) > 1e-6) {
      reverb = Math.round(Math.min(Math.max(this.eff.reverb, 0), 2) * 100) / 100;
      this.fact(57, `리버브: ×${reverb} (분위기 반영)`);
    }
    let delay = null;
    if ('delay' in this.explicit) {
      delay = Math.round(this.explicit.delay * 100) / 100;
      this.fact(58, `딜레이: ×${delay} (말한 값)`);
    } else if (this.effUsed.delay && Math.abs(this.eff.delay - 1) > 1e-6) {
      delay = Math.round(Math.min(Math.max(this.eff.delay, 0), 2) * 100) / 100;
      this.fact(58, `딜레이: ×${delay} (분위기 반영)`);
    }

    let brightness = null;
    if ('brightness' in this.explicit) brightness = Math.round(this.explicit.brightness);
    else if (this.effUsed.bright && Math.abs(this.eff.bright) > 1e-6) {
      brightness = Math.round(Math.min(Math.max(this.eff.bright, -100), 100));
      this.fact(56, `밝기: ${brightness > 0 ? '+' : ''}${brightness} (분위기 반영)`);
    }

    const swing = ('swing' in this.explicit) ? Math.round(this.explicit.swing * 1000) / 1000 : null;

    if (this.keepOnly.length) {
      const keep = [];
      for (const name of this.keepOnly) {
        for (const p of (KEEP_ONLY_PARTS[name] || [])) if (!keep.includes(p)) keep.push(p);
      }
      const off = PART_NAMES.filter((p) => !keep.includes(p));
      for (const p of off) if (!this.partsOff.includes(p)) this.partsOff.push(p);
      this.fact(31, `구성: ${this.keepOnly.map(koPart).join('·')}만 남기고 ${off.map(koPart).join(', ')} 끔`);
    }

    if (this.focus.length && this.partsOff.length) {
      const kept = [], dropped = [];
      for (const name of this.focus) {
        if (partsFor(name).some((p) => this.partsOff.includes(p))) dropped.push(name);
        else kept.push(name);
      }
      if (dropped.length) {
        this.focus = kept;
        this.facts = this.facts.filter((f) => !(f.text.startsWith('악기 강조:') && dropped.some((n) => f.text.includes(koPart(n)))));
        this.warn(`'${dropped.map(koPart).join('·')} 강조'를 말했지만 그 악기를 끄라고도 해서 강조는 넣지 않았습니다.`);
        if (kept.length) this.fact(32, `악기 강조: ${kept.map(koPart).join(', ')}`);
      }
    }

    const understood = Boolean(this.genreChoice || this.moods.length || Object.keys(this.explicit).length
      || this.focus.length || this.partsOff.length || this.explicitKey || this.explicitSections || this.unsupportedHit);
    if (!understood) {
      this.fact(5, `아무 표현도 알아듣지 못해 안전한 기본값으로 갑니다: ${title} · 창의력 ${DEFAULT_CREATIVITY} · 2분.`);
      this.warn('장르·분위기·길이를 하나도 알아듣지 못했습니다. 예: ‘잔잔한 새벽 로파이 2분’, ‘신나는 시티팝 90초’처럼 말해 보세요.');
    }

    const leftovers = this.w.leftovers();
    if (leftovers.length) {
      const shown = leftovers.slice(0, 6).map((t) => `‘${t}’`).join(', ');
      const more = leftovers.length > 6 ? ` 외 ${leftovers.length - 6}개` : '';
      this.warn(`이런 말은 못 알아들었습니다: ${shown}${more} (규칙 기반이라 모든 표현을 알아듣지는 못합니다).`);
    }

    const seed = ('seed' in this.explicit) ? this.explicit.seed : null;
    if (seed === null) this.warn('시드를 말하지 않아 뽑을 때마다 새 곡이 나옵니다(같은 곡을 원하면 ‘시드 7’처럼).');

    const params = {
      genre,
      genreTitle: title,
      seed,
      key,
      tempo,
      length,
      creativity: creat,
      swing,
      focus: [...this.focus],
      reverb,
      delay,
      brightness,
      sections: this.explicitSections,
      partsOff: [...this.partsOff],
    };

    return {
      input: this.raw,
      understood,
      params,
      explain: [...this.facts].sort((a, b) => (a.order - b.order) || (a.seq - b.seq)).map((f) => f.text),
      warnings: this.warnings,
      availableGenres: available,
      leftoverWords: leftovers,
    };
  }
}

export function interpret(text, genres = GENRES) {
  const interp = new Interpreter(text, genres, []);
  interp.stageExplicit();
  interp.stageGenre();
  interp.stageMood();
  interp.stageInstrument();
  interp.stageModifier();
  return interp.resolve();
}
