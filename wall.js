// 풍벽지 - 후원이 오면 카드(그림 + 이름표)를 만들어 쌓아 두는 부분
// 방송 화면: /wall   (프릭샷플러스 '웹 페이지' 소스, 1920×1080)
// 기록과 올린 그림은 custom/wall 폴더에만 저장 (업데이트·GitHub와 상관없음)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
const MAX_CARDS = 600;                       // 너무 많이 쌓이면 가장 오래된 것부터 지움
const MAX_UPLOAD = 10 * 1024 * 1024;         // 위플랩과 같은 10MB
const SOOP_IMG = 'https://static.file.sooplive.com/starballoon/story_m/';
const SOOP_STEP = 'https://res.sooplive.com/new_player/items/ba_step';

const CFG = { show: true, corner: 'lb', maxH: 60, maxW: 45, size: 100, rows: 8, min: 1 };
const CORNERS = ['lb', 'rb', 'lt', 'rt'];

// 그림을 하나도 못 구했을 때 쓰는 기본 그림 (직접 그린 복숭아 풍선)
const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 293 200"><path d="M146 168q-9 13 2 26" fill="none" stroke="#a5653f" stroke-width="5" stroke-linecap="round"/><path d="M146 166c-52 0-82-34-82-76 0-38 28-62 54-62 14 0 23 5 28 11 5-6 14-11 28-11 26 0 54 24 54 62 0 42-30 76-82 76z" fill="#ffb3b0" stroke="#5a2229" stroke-width="6"/><path d="M146 39c-10 16-13 34-9 52" fill="none" stroke="#e98585" stroke-width="5" stroke-linecap="round"/><path d="M148 34c4-18 22-27 42-24-4 19-21 29-42 24z" fill="#9fd37f" stroke="#5a2229" stroke-width="5" stroke-linejoin="round"/><circle cx="115" cy="98" r="7" fill="#5a2229"/><circle cx="177" cy="98" r="7" fill="#5a2229"/><path d="M134 108q12 13 24 0" fill="none" stroke="#5a2229" stroke-width="5" stroke-linecap="round"/><ellipse cx="98" cy="115" rx="12" ry="7" fill="#ff8a8a"/><ellipse cx="194" cy="115" rx="12" ry="7" fill="#ff8a8a"/></svg>`;

const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

module.exports = function createWall({ dataDir, broadcast, imageKind }) {
  const HOME = path.join(dataDir, 'custom', 'wall');
  const IMG = path.join(HOME, 'img'), SOOP = path.join(HOME, 'soop');
  const FILE = path.join(HOME, 'wall.json');

  let w = {};
  try { w = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch {}
  w = {
    seq: Number(w.seq) || 0,
    cards: Array.isArray(w.cards) ? w.cards.filter((c) => c && c.id && c.uid && c.count > 0) : [],
    pins: w.pins && typeof w.pins === 'object' ? w.pins : {},      // 손으로 옮긴 더미 { 더미이름: { x, y } } (화면 비율)
    rules: (Array.isArray(w.rules) ? w.rules : []).filter((r) => r && /^[0-9a-f]{12}\.(png|jpg|webp|gif)$/.test(r.file) && fs.existsSync(path.join(IMG, r.file))),
    cfg: cleanCfg(w.cfg),
  };
  const undo = [];   // 되돌리기 (켜져 있는 동안만)
  let stopped = false, timer = null;

  function cleanCfg(c, base = CFG) {
    c = c && typeof c === 'object' ? c : {};
    return {
      show: c.show === undefined ? base.show : !!c.show,
      corner: CORNERS.includes(c.corner) ? c.corner : base.corner,
      maxH: int(c.maxH, 20, 100, base.maxH), maxW: int(c.maxW, 10, 100, base.maxW),
      size: int(c.size, 40, 250, base.size), rows: int(c.rows, 1, 30, base.rows),
      min: int(c.min, 1, 100000, base.min),
    };
  }

  function writeNow() {
    clearTimeout(timer); timer = null;
    if (stopped) return;
    try {
      fs.mkdirSync(HOME, { recursive: true });
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(w));
      fs.renameSync(FILE + '.tmp', FILE);
    } catch (e) { console.log('  [!] 풍벽지를 저장하지 못했어요: ' + e.message); }
  }
  // 후원이 몰려도 파일을 계속 쓰지 않게 잠깐 모아서 저장
  const save = () => { if (!timer) timer = setTimeout(writeNow, 300); };

  const keyOf = (c) => `${c.uid}|${c.count}`;   // 같은 사람 + 같은 개수 = 한 더미 (그림이 같음)

  // 그림 고르기: ① 그 시청자 전용 ② 방송인이 등록한 개수별 ③ SOOP 그림
  function ruleFor(c) {
    const hit = w.rules.filter((r) => (r.min ? c.count >= r.min && c.count <= r.max : !!r.who) &&
      (!r.who || same(r.who, c.uid) || same(r.who, c.nick)));
    const span = (r) => (r.min ? r.max - r.min : Infinity);
    hit.sort((a, b) => (!!b.who - !!a.who) || (span(a) === span(b) ? 0 : span(a) - span(b)));
    return hit[0];
  }
  function srcFor(c) {
    const r = ruleFor(c);
    return r ? '/wall/img/' + r.file : `/wall/soop/${encodeURIComponent(c.img || String(c.count))}?c=${c.count}`;
  }
  function msg() {
    return { type: 'wall', wall: {
      cfg: w.cfg, pins: w.pins, rules: w.rules, canUndo: undo.length,
      cards: w.cards.map((c) => ({ id: c.id, key: keyOf(c), uid: c.uid, nick: c.nick, count: c.count, mission: !!c.mission, t: c.t, src: srcFor(c) })),
    } };
  }
  function changed() { save(); broadcast(msg()); }

  function remember(op) { undo.push({ pins: { ...w.pins }, removed: [], added: [], ...op }); if (undo.length > 50) undo.shift(); }
  function dropPins() {   // 카드가 하나도 없는 더미의 자리는 잊음
    const live = new Set(w.cards.map(keyOf));
    for (const k of Object.keys(w.pins)) if (!live.has(k)) delete w.pins[k];
  }

  function add({ id, nick, count, mission, file }) {
    count = int(count, 1, 10000000, 0);
    if (!count) return null;
    const uid = text(id, 60).toLowerCase() || 'unknown';
    const c = { id: ++w.seq, uid, nick: text(nick, 30) || uid, count, t: Date.now() };
    if (mission) c.mission = true;
    if (/^[\w.-]{1,100}$/.test(file || '')) c.img = file;
    w.cards.push(c);
    if (w.cards.length > MAX_CARDS) { w.cards.splice(0, w.cards.length - MAX_CARDS); dropPins(); }
    changed();
    return c;
  }

  function remove(test) {
    const gone = w.cards.filter(test);
    if (!gone.length) return false;
    remember({ removed: gone });
    w.cards = w.cards.filter((c) => !gone.includes(c));
    dropPins(); changed();
    return true;
  }

  // ---- 관리 화면이 부르는 것 ----
  const has = (key) => w.cards.some((c) => keyOf(c) === key);
  const actions = {
    cfg(b) { w.cfg = cleanCfg(b, w.cfg); changed(); return {}; },
    add(b) {
      const nick = text(b.nick, 30), count = int(b.count, 1, 10000000, 0);
      if (!nick) return { error: '닉네임을 넣어 주세요.' };
      if (!count) return { error: '별풍선 개수를 넣어 주세요.' };
      // 이미 있는 사람이면 그 사람 더미에 쌓음
      const known = [...w.cards].reverse().find((c) => same(c.nick, nick) || same(c.uid, nick));
      const c = add({ id: known ? known.uid : nick, nick: known ? known.nick : nick, count, mission: !!b.mission });
      remember({ added: [c.id] }); broadcast(msg());
      return {};
    },
    del(b) { return remove((c) => c.id === Number(b.id)) ? {} : { error: '이미 지워진 카드예요.' }; },
    delstack(b) { return remove((c) => keyOf(c) === b.key) ? {} : { error: '이미 지워진 카드예요.' }; },
    clear() { return remove(() => true) ? {} : { error: '지울 카드가 없어요.' }; },
    pin(b) {
      if (!has(b.key)) return { error: '없는 카드예요.' };
      const x = Number(b.x), y = Number(b.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { error: '자리가 잘못됐어요.' };
      remember({});
      w.pins[b.key] = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
      changed(); return {};
    },
    unpin(b) {   // key 가 없으면 전부 자동 정렬
      if (b.key ? !w.pins[b.key] : !Object.keys(w.pins).length) return { error: '손으로 옮긴 카드가 없어요.' };
      remember({});
      if (b.key) delete w.pins[b.key]; else w.pins = {};
      changed(); return {};
    },
    undo() {   // 그사이 새로 온 후원 카드는 그대로 둠
      const u = undo.pop();
      if (!u) return { error: '되돌릴 것이 없어요.' };
      const added = new Set(u.added);
      w.cards = [...w.cards.filter((c) => !added.has(c.id)), ...u.removed].sort((a, b) => a.id - b.id);
      w.pins = u.pins; dropPins(); changed();
      return {};
    },
    rule(b) {
      const r = w.rules.find((x) => x.id === b.id);
      if (!r) return { error: '없는 그림이에요.' };
      const v = range(b);
      if (v.error) return v;
      Object.assign(r, v); changed(); return {};
    },
    delrule(b) {
      const r = w.rules.find((x) => x.id === b.id);
      if (!r) return { error: '이미 지운 그림이에요.' };
      w.rules = w.rules.filter((x) => x !== r);
      try { fs.unlinkSync(path.join(IMG, r.file)); } catch {}
      changed(); return {};
    },
  };
  // 개수 칸: 비우면 0 (시청자 전용이면 모든 개수, 아니면 아직 안 정함)
  function range(b) {
    const min = b.min ? int(b.min, 1, 10000000, 0) : 0;
    const max = min ? (b.max ? int(b.max, 1, 10000000, min) : min) : 0;
    if (max < min) return { error: '개수 범위가 거꾸로예요. 작은 수를 앞에 적어 주세요.' };
    return { min, max, who: text(b.who, 30) };
  }

  function addImage(buf, q) {
    const kind = imageKind(buf);
    if (!kind) return { error: 'PNG·JPG·WEBP·GIF 그림만 올릴 수 있어요.' };
    if (w.rules.length >= 300) return { error: '그림은 300개까지 넣을 수 있어요.' };
    const v = range({ min: q.get('min'), max: q.get('max'), who: q.get('who') });
    if (v.error) return v;
    const id = crypto.randomBytes(6).toString('hex'), file = `${id}.${kind}`;
    try { fs.mkdirSync(IMG, { recursive: true }); fs.writeFileSync(path.join(IMG, file), buf); }
    catch (e) { return { error: '그림을 저장하지 못했어요: ' + e.message }; }
    // 같은 개수·같은 사람 그림이 있으면 새 그림으로 바꿈
    const old = v.min || v.who ? w.rules.find((r) => r.min === v.min && r.max === v.max && same(r.who, v.who)) : null;
    if (old) { w.rules = w.rules.filter((r) => r !== old); try { fs.unlinkSync(path.join(IMG, old.file)); } catch {} }
    w.rules.push({ id, file, ...v });
    changed();
    return { id, replaced: !!old };
  }

  // ---- SOOP 그림 (한 번 받은 것은 저장해 두고 다시 씀) ----
  const pending = new Map();
  async function fetchImage(url) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) return { gone: r.status === 404 };
      const buf = Buffer.from(await r.arrayBuffer());
      return buf.length <= MAX_UPLOAD && imageKind(buf) ? { buf } : { gone: true };
    } catch { return {}; }
  }
  const stepOf = (n) => (n < 10 ? 1 : n < 50 ? 2 : n < 100 ? 3 : n < 500 ? 4 : n < 1000 ? 5 : 6);   // SOOP 기본 별풍선 그림 번호
  async function loadSoop(name, count) {
    const want = [[name, SOOP_IMG + name + '.png']];
    if (count && String(count) !== name) want.push([String(count), `${SOOP_IMG}${count}.png`]);
    const step = 'ba_step' + stepOf(count || Number(name) || 1);
    want.push([step, SOOP_STEP + stepOf(count || Number(name) || 1) + '.png']);
    for (const [n, url] of want) {
      const f = path.join(SOOP, n + '.png');
      try {
        const st = fs.statSync(f);
        if (Date.now() - st.mtimeMs < 7 * 86400000) return fs.readFileSync(f);   // 일주일에 한 번은 새로 받아 봄
      } catch {}
      const r = await fetchImage(url);
      if (r.buf) {
        try { fs.mkdirSync(SOOP, { recursive: true }); fs.writeFileSync(f, r.buf); } catch {}
        return r.buf;
      }
      if (!r.gone) { try { return fs.readFileSync(f); } catch {} }   // 인터넷이 안 되면 예전 것이라도
    }
    return null;
  }

  function sendImage(res, buf, type, cache) {
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' });
    res.end(buf);
  }

  // 풍벽지 주소면 처리하고 true
  async function handle(req, res, url, tools) {
    const p = url.pathname;
    if (req.method === 'GET' && p.startsWith('/wall/img/')) {
      const m = /^\/wall\/img\/([0-9a-f]{12}\.(png|jpg|webp|gif))$/.exec(p);
      let buf = null;
      if (m) { try { buf = await fs.promises.readFile(path.join(IMG, m[1])); } catch {} }
      if (buf) sendImage(res, buf, TYPES[m[2]], 'max-age=86400');
      else sendImage(res, DEFAULT_SVG, 'image/svg+xml', 'no-store');
      return true;
    }
    if (req.method === 'GET' && p.startsWith('/wall/soop/')) {
      const name = tools.safeDecode(p.slice('/wall/soop/'.length));
      const count = int(url.searchParams.get('c'), 0, 10000000, 0);
      let buf = null;
      if (/^[\w-][\w.-]{0,99}$/.test(name)) {
        const k = name + '|' + count;
        if (!pending.has(k)) pending.set(k, loadSoop(name, count).finally(() => pending.delete(k)));
        buf = await pending.get(k);
      }
      if (buf) sendImage(res, buf, TYPES[imageKind(buf)], 'max-age=3600');
      else sendImage(res, DEFAULT_SVG, 'image/svg+xml', 'no-store');
      return true;
    }
    if (req.method !== 'POST' || !p.startsWith('/api/wall/')) return false;

    const from = req.headers.origin;   // 다른 사이트가 몰래 건드리지 못하게
    if (from && from !== `http://${req.headers.host}`) { tools.send(res, 403, { error: '관리 화면에서만 할 수 있어요.' }); return true; }
    const name = p.slice('/api/wall/'.length);
    let r;
    if (name === 'image') {
      const chunks = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > MAX_UPLOAD) break; chunks.push(c); }
      r = size > MAX_UPLOAD ? { error: '그림이 너무 커요. 10MB보다 작은 그림을 올려 주세요.' } : addImage(Buffer.concat(chunks), url.searchParams);
    } else {
      const body = await tools.readBody(req);
      r = Object.hasOwn(actions, name) ? actions[name](body || {}) : { error: '없는 기능이에요.' };
    }
    tools.send(res, r.error ? 400 : 200, r.error ? { error: r.error } : { ok: true, ...r });
    return true;
  }

  return { add, msg, handle, stop() { writeNow(); stopped = true; } };
};
