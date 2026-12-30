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
const SOOP_ITEM = 'https://res.sooplive.com/new_player/items/m_balloon_';
const SOOP_STEP = 'https://res.sooplive.com/new_player/items/ba_step';
const SOOP_LIST = 'https://live.sooplive.com/api/get_balloon_storytelling_info.php?szBjId=';   // 방송인의 풍선 목록 (SOOP 방송 화면이 쓰는 것)
const FILE_NAME = /^[\w-][\w.-]{0,99}$/, VERSION = /^[\w.-]{1,40}$/;

const CFG = { show: true, sort: 'time', corner: 'lb', maxH: 60, maxW: 45, size: 100, rows: 8, min: 1 };
const CORNERS = ['lb', 'rb', 'lt', 'rt'];
const SORTS = ['time', 'up', 'down'];         // 들어온 순, 개수 적은 순, 개수 많은 순

// 그림을 하나도 못 구했을 때 쓰는 기본 그림 (직접 그린 복숭아 풍선)
const DEFAULT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 293 200"><path d="M146 168q-9 13 2 26" fill="none" stroke="#a5653f" stroke-width="5" stroke-linecap="round"/><path d="M146 166c-52 0-82-34-82-76 0-38 28-62 54-62 14 0 23 5 28 11 5-6 14-11 28-11 26 0 54 24 54 62 0 42-30 76-82 76z" fill="#ffb3b0" stroke="#5a2229" stroke-width="6"/><path d="M146 39c-10 16-13 34-9 52" fill="none" stroke="#e98585" stroke-width="5" stroke-linecap="round"/><path d="M148 34c4-18 22-27 42-24-4 19-21 29-42 24z" fill="#9fd37f" stroke="#5a2229" stroke-width="5" stroke-linejoin="round"/><circle cx="115" cy="98" r="7" fill="#5a2229"/><circle cx="177" cy="98" r="7" fill="#5a2229"/><path d="M134 108q12 13 24 0" fill="none" stroke="#5a2229" stroke-width="5" stroke-linecap="round"/><ellipse cx="98" cy="115" rx="12" ry="7" fill="#ff8a8a"/><ellipse cx="194" cy="115" rx="12" ry="7" fill="#ff8a8a"/></svg>`;

const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max);
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

module.exports = function createWall({ dataDir, broadcast, imageKind, bjid = () => '' }) {
  const HOME = path.join(dataDir, 'custom', 'wall');
  const IMG = path.join(HOME, 'img'), SOOP = path.join(HOME, 'soop');
  const FILE = path.join(HOME, 'wall.json');

  let w = {};
  try { w = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch {}
  w = {
    seq: Number(w.seq) || 0,
    cards: Array.isArray(w.cards) ? w.cards.filter((c) => c && c.id && c.uid && c.count > 0) : [],
    pins: w.pins && typeof w.pins === 'object' ? w.pins : {},      // 손으로 옮긴 더미 { 더미이름: { x, y } } (화면 비율)
    groups: cleanGroups(w.groups),                                 // 묶은 더미들 { id, keys: [더미이름], x, y } (x·y가 없으면 저절로 놓임)
    // cells { 더미이름: [칸, 줄] } 가 있으면 손으로 놓은 모양 그대로, 없으면 순서대로 줄 세움. cells 일 때 x·y 는 at 칸의 가운데·그림 아래쪽 자리
    rules: (Array.isArray(w.rules) ? w.rules : []).filter((r) => r && /^[0-9a-f]{12}\.(png|jpg|webp|gif)$/.test(r.file) && fs.existsSync(path.join(IMG, r.file))),
    cfg: cleanCfg(w.cfg),
    soop: w.soop && w.soop.id && Array.isArray(w.soop.sig) && Array.isArray(w.soop.groups) ? w.soop : null,   // 방송인의 SOOP 풍선 목록
  };
  const undo = [];   // 되돌리기 (켜져 있는 동안만)
  let stopped = false, timer = null;

  function cleanCfg(c, base = CFG) {
    c = c && typeof c === 'object' ? c : {};
    return {
      show: c.show === undefined ? base.show : !!c.show,
      sort: SORTS.includes(c.sort) ? c.sort : base.sort,
      corner: CORNERS.includes(c.corner) ? c.corner : base.corner,
      maxH: int(c.maxH, 20, 100, base.maxH), maxW: int(c.maxW, 10, 100, base.maxW),
      size: int(c.size, 40, 250, base.size), rows: int(c.rows, 1, 30, base.rows),
      min: int(c.min, 1, 100000, base.min),
    };
  }

  // 칸 번호가 없거나 겹치는 더미는 맨 오른쪽 새 칸에 놓음
  function fixCells(g) {
    if (!g.cells) return;
    const ok = (p) => Array.isArray(p) && p.length === 2 && p.every((n) => Number.isInteger(n) && Math.abs(n) < 1000);
    const cells = {}, used = new Set(), left = [];
    for (const k of g.keys) {
      const p = Object.hasOwn(g.cells, k) ? g.cells[k] : null;
      if (ok(p) && !used.has(p.join())) { cells[k] = [p[0], p[1]]; used.add(p.join()); } else left.push(k);
    }
    if (!ok(g.at)) g.at = Object.values(cells)[0] || [0, 0];
    let c = Math.max(g.at[0], ...Object.values(cells).map((p) => p[0]));
    for (const k of left) cells[k] = [++c, g.at[1]];
    g.cells = cells; g.at = [g.at[0], g.at[1]];
  }
  function cleanGroups(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).filter((g) => g && g.id && Array.isArray(g.keys)).map((g) => {
      const keys = g.keys.filter((k) => typeof k === 'string' && !seen.has(k) && seen.add(k));
      const r = { id: g.id, keys };
      if (Number.isFinite(g.x) && Number.isFinite(g.y)) { r.x = g.x; r.y = g.y; }
      if (g.cells && typeof g.cells === 'object') { r.cells = g.cells; r.at = g.at; fixCells(r); } else if (g.order) r.order = true;
      return r;
    });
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

  // 같은 사람 + 같은 개수 + 같은 그림 = 한 더미
  const special = (c) => c.img && !c.def && c.img !== String(c.count) && !ruleFor(c);
  const keyOf = (c) => `${c.uid}|${c.count}${special(c) ? '|' + c.img : ''}`;

  // 그림 고르기: ① 그 시청자 전용 ② 방송인이 등록한 개수별 ③ SOOP 그림 (시그니처·종류별 → 일반 → 기본 풍선)
  function ruleFor(c) {
    const hit = w.rules.filter((r) => (r.min ? c.count >= r.min && c.count <= r.max : !!r.who) &&
      (!r.who || same(r.who, c.uid) || same(r.who, c.nick)));
    const span = (r) => (r.min ? r.max - r.min : Infinity);
    hit.sort((a, b) => (!!b.who - !!a.who) || (span(a) === span(b) ? 0 : span(a) - span(b)));
    return hit[0];
  }
  function srcFor(c) {
    const r = ruleFor(c);
    if (r) return '/wall/img/' + r.file;
    return `/wall/soop/${encodeURIComponent(c.def ? 'ba' : c.img || String(c.count))}?c=${c.count}${c.v ? '&v=' + encodeURIComponent(c.v) : ''}`;
  }
  const view = (c) => ({ id: c.id, key: keyOf(c), uid: c.uid, nick: c.nick, count: c.count, mission: !!c.mission, t: c.t, src: srcFor(c) });
  function msg() {   // cards = 벽지에 붙은 것, off = 방송인이 뗀 것
    return { type: 'wall', wall: {
      cfg: w.cfg, pins: w.pins, groups: w.groups, rules: w.rules, canUndo: undo.length,
      cards: w.cards.filter((c) => !c.off).map(view), off: w.cards.filter((c) => c.off).map(view),
    } };
  }
  function changed() { save(); broadcast(msg()); }

  function remember(op) { undo.push({ pins: { ...w.pins }, groups: structuredClone(w.groups), removed: [], added: [], offs: [], ...op }); if (undo.length > 50) undo.shift(); }
  function dropPins() {   // 카드가 하나도 없는 더미의 자리는 잊음
    const live = new Set(w.cards.map(keyOf));
    for (const k of Object.keys(w.pins)) if (!live.has(k)) delete w.pins[k];
    for (const g of w.groups) { g.keys = g.keys.filter((k) => live.has(k)); fixCells(g); }
    dropGroups();
  }

  // ---- 그룹 (손으로 묶은 더미들) ----
  const groupOf = (key) => w.groups.find((g) => g.keys.includes(key));
  const moved = (g) => g.x !== undefined;
  const clip = (n) => Math.min(1, Math.max(0, n));
  function dropGroups() {   // 하나만 남은 그룹은 풀고, 남은 더미는 그 자리에 둠
    for (const g of w.groups) {
      if (g.keys.length !== 1 || !moved(g)) continue;
      const k = g.keys[0], p = { x: g.x, y: g.y };
      if (g.cells) { p.dc = g.cells[k][0] - g.at[0]; p.dr = g.cells[k][1] - g.at[1]; }   // at 칸에서 몇 칸 떨어진 자리인지
      w.pins[k] = p;
    }
    w.groups = w.groups.filter((g) => g.keys.length > 1);
  }
  function leave(key) {
    const g = groupOf(key);
    if (g) { g.keys = g.keys.filter((k) => k !== key); fixCells(g); dropGroups(); }
    return !!g;
  }
  // 그림을 바꾸면 더미 이름이 달라질 수 있음 → 옮겨 둔 자리와 그룹을 새 이름으로 이어 줌
  function rekey(fn) {
    const was = w.cards.map(keyOf), r = fn();
    w.cards.forEach((c, i) => {
      const k = keyOf(c), g = groupOf(was[i]);
      if (k === was[i] || w.pins[k] || groupOf(k)) return;
      if (g) { g.keys.push(k); if (g.cells) g.cells[k] = g.cells[was[i]]; } else if (w.pins[was[i]]) w.pins[k] = w.pins[was[i]];
    });
    dropPins();
    return r;
  }

  function add({ id, nick, count, mission, file, def, ver }) {
    count = int(count, 1, 10000000, 0);
    if (!count) return null;
    const uid = text(id, 60).toLowerCase() || 'unknown';
    const c = { id: ++w.seq, uid, nick: text(nick, 30) || uid, count, t: Date.now() };
    if (mission) c.mission = true;
    if (def) c.def = true;                                  // SOOP에서도 기본 풍선으로 나오는 개수
    else if (FILE_NAME.test(file || '')) { c.img = file; if (VERSION.test(ver || '')) c.v = ver; }
    else c.b = bjid();                                      // 도전미션은 그림 이름이 안 와서 개수로 찾음
    fillSignature(c);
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

  // 벽지에서 떼기·다시 붙이기 (들어온 후원 목록에는 그대로 남음)
  function attach(test, off) {
    const hit = w.cards.filter((c) => test(c) && !!c.off !== off);
    if (!hit.length) return false;
    remember({ offs: hit.map((c) => [c.id, !!c.off]) });
    for (const c of hit) { if (off) c.off = true; else delete c.off; }
    changed();
    return true;
  }

  // ---- 방송인의 SOOP 풍선 목록 (시그니처·종류별). 못 불러와도 후원 카드는 그대로 붙음 ----
  const list = { loading: null, err: '' };
  const mine = () => (w.soop && w.soop.id === bjid() ? w.soop : null);
  const listed = () => (mine() ? [...w.soop.sig, ...w.soop.groups.flatMap((g) => g.items)] : []);
  function fillSignature(c) {   // 그림 이름이 없거나 바뀐 표시가 없는 카드를 시그니처 목록으로 채움
    if (!w.soop || c.def) return false;
    const s = c.img ? !c.v && w.soop.sig.find((x) => x.file === c.img) : c.b && c.b === w.soop.id && w.soop.sig.find((x) => x.n === c.count);
    if (!s || (c.img && !s.v)) return false;
    c.img = s.file; if (s.v) c.v = s.v;
    return true;
  }
  const soopMsg = () => ({ type: 'wallsoop', soop: { id: bjid(), loading: !!list.loading, err: list.err, t: mine() ? w.soop.t : 0, sig: mine() ? w.soop.sig : [], groups: mine() ? w.soop.groups : [] } });
  const nameOf = (url) => (/\/(?:m_balloon_)?([\w-][\w.-]{0,99})\.png(?:\?|$)/.exec(String(url)) || [])[1];
  const items = (v) => (Array.isArray(v) ? v : []).slice(0, 500).map((x) => ({ n: int(x && x.number, 1, 10000000, 0), file: nameOf(x && x.imageUrl) })).filter((x) => x.n && x.file);
  async function readList(id) {
    const r = await fetch(SOOP_LIST + encodeURIComponent(id), { signal: AbortSignal.timeout(10000), headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'ko-KR,ko;q=0.9' } });   // 한국어라고 알려야 풍선이 모두 옴
    const j = r.ok ? await r.json() : null;
    if (!j || !j.mainBalloons) throw new Error('목록이 비어 있음');
    const sig = j.mainBalloons.isSignatureBalloon ? items(j.mainBalloons.list) : [];
    const groups = (Array.isArray(j.categoryBalloons && j.categoryBalloons.list) ? j.categoryBalloons.list : []).slice(0, 10)
      .map((g) => ({ name: text(g && g.name, 20) || '일반', items: items(g && g.list) })).filter((g) => g.items.length);
    // 방송인이 그림을 바꿨는지 알 수 있게, 그림이 바뀐 때를 같이 적어 둠
    const old = new Map((w.soop ? w.soop.sig : []).map((x) => [x.file, x.v]));
    for (let i = 0; i < sig.length; i += 8) {
      await Promise.all(sig.slice(i, i + 8).map(async (x) => {
        let v = old.get(x.file);
        try {
          const h = await fetch(SOOP_IMG + x.file + '.png', { method: 'HEAD', signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'Mozilla/5.0' } });
          const at = Date.parse(h.headers.get('last-modified') || '');
          if (h.ok && at) v = 'm' + Math.floor(at / 1000);
        } catch {}
        if (v) x.v = v;
      }));
    }
    return { id, t: Date.now(), sig, groups };
  }
  function loadList() {
    const id = bjid();
    if (list.loading && list.loading.id === id) return list.loading.done;
    list.err = '';
    if (!id) { list.loading = null; broadcast(soopMsg()); return Promise.resolve(); }
    const job = { id };
    list.loading = job;
    job.done = readList(id).then((got) => {
      if (list.loading !== job || stopped) return;      // 그사이 아이디를 바꿨으면 버림
      w.soop = got;
      let hit = false; rekey(() => { for (const c of w.cards) hit = fillSignature(c) || hit; });
      if (hit) changed(); else save();
    }, (e) => {
      if (list.loading !== job) return;
      list.err = 'SOOP 풍선 목록을 불러오지 못했어요. 후원 카드는 그대로 붙어요.';
      console.log('  [!] SOOP 풍선 목록: ' + e.message);
    }).finally(() => { if (list.loading === job) { list.loading = null; if (!stopped) broadcast(soopMsg()); } });
    broadcast(soopMsg());
    return job.done;
  }
  const again = setInterval(() => { if (bjid()) loadList(); }, 10 * 60 * 1000);   // 방송 중에 시그니처를 바꿔도 알게
  again.unref();
  setTimeout(() => { if (bjid() && !stopped) loadList(); }, 500).unref();

  // 8판까지는 더미 이름에 그림이 없었음 → 손으로 옮겨 둔 자리를 새 이름으로 이어 줌
  for (const c of w.cards) { const old = `${c.uid}|${c.count}`, k = keyOf(c); if (k !== old && w.pins[old] && !w.pins[k]) w.pins[k] = w.pins[old]; }
  dropPins();

  // ---- 관리 화면이 부르는 것 ----
  const has = (key) => w.cards.some((c) => !c.off && keyOf(c) === key);
  const actions = {
    cfg(b) { w.cfg = cleanCfg(b, w.cfg); changed(); return {}; },
    test(b) {   // 'SOOP 풍선' 칸에서 누른 그림으로 시험용 카드 한 장
      const count = int(b.n, 1, 10000000, 0), one = b.file === 'ba' ? { def: true } : listed().find((x) => x.file === b.file && x.n === count);
      if (!count || !one) return { error: '목록에 없는 풍선이에요. 목록을 다시 불러와 주세요.' };
      const c = add({ id: '_test', nick: '시험', count, file: one.file, def: one.def, ver: one.v });
      remember({ added: [c.id] }); broadcast(msg());
      return {};
    },
    off(b) { return attach((c) => c.id === Number(b.id), true) ? {} : { error: '이미 뗀 카드예요.' }; },
    on(b) { return attach((c) => c.id === Number(b.id), false) ? {} : { error: '이미 붙어 있는 카드예요.' }; },
    offstack(b) { return attach((c) => keyOf(c) === b.key, true) ? {} : { error: '이미 뗀 카드예요.' }; },
    async soop() {
      if (!bjid()) return { error: "'뽑기판' 화면에서 방송국 아이디를 먼저 넣어 주세요." };
      await loadList();
      return list.err ? { error: list.err } : {};
    },
    clear() { return remove(() => true) ? {} : { error: '지울 카드가 없어요.' }; },
    pin(b) {
      if (!has(b.key)) return { error: '없는 카드예요.' };
      const x = Number(b.x), y = Number(b.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { error: '자리가 잘못됐어요.' };
      remember({});
      leave(b.key);   // 그룹에서 멀리 끌어내면 그 더미만 빠짐
      w.pins[b.key] = { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
      changed(); return {};
    },
    unpin(b) {   // key 가 있으면 그 더미만 (그룹에서도 뺌), 없으면 옮긴 카드와 그룹을 모두 제자리로
      if (b.key ? !w.pins[b.key] && !groupOf(b.key) : !Object.keys(w.pins).length && !w.groups.some(moved)) return { error: '손으로 옮긴 카드가 없어요.' };
      remember({});
      if (b.key) { leave(b.key); delete w.pins[b.key]; }
      else { w.pins = {}; for (const g of w.groups) { delete g.x; delete g.y; } }
      changed(); return {};
    },
    // key 더미를 to 더미 옆에 붙여 한 그룹으로. 화면이 cells(놓은 쪽대로 짠 칸)와 to 더미의 자리(at, x, y)를 같이 보냄
    join(b) {
      if (!has(b.key) || !has(b.to) || b.key === b.to) return { error: '없는 카드예요.' };
      const same = groupOf(b.key) && groupOf(b.key) === groupOf(b.to), x = Number(b.x), y = Number(b.y);
      if (b.cells && (typeof b.cells !== 'object' || !Number.isFinite(x) || !Number.isFinite(y))) return { error: '자리가 잘못됐어요.' };
      if (same && !b.cells) return {};
      remember({});
      if (!same) leave(b.key);
      delete w.pins[b.key];
      let g = groupOf(b.to);
      if (!g) { w.groups.push(g = { id: ++w.seq, keys: [b.to], ...(b.cells ? {} : w.pins[b.to]) }); delete w.pins[b.to]; }
      if (!same) g.keys.push(b.key);
      if (b.cells) { g.cells = b.cells; g.at = b.at; g.x = clip(x); g.y = clip(y); delete g.order; }
      fixCells(g);
      changed(); return {};
    },
    movegroup(b) {
      const g = w.groups.find((x) => x.id === b.id), x = Number(b.x), y = Number(b.y);
      if (!g) return { error: '없는 그룹이에요.' };
      if (!Number.isFinite(x) || !Number.isFinite(y)) return { error: '자리가 잘못됐어요.' };
      remember({});
      g.x = clip(x); g.y = clip(y);
      changed(); return {};
    },
    order(b) {   // 손으로 놓은 모양 대신 다시 순서대로 줄 세움
      const g = w.groups.find((x) => x.id === b.id);
      if (!g || !g.cells) return { error: '손으로 놓은 그룹이 아니에요.' };
      remember({});
      delete g.cells; delete g.at; g.order = true;
      if (moved(g)) { const x = Number(b.x), y = Number(b.y); if (Number.isFinite(x) && Number.isFinite(y)) { g.x = clip(x); g.y = clip(y); } }
      changed(); return {};
    },
    ungroup(b) {   // 풀린 카드는 정렬 순서대로 제자리로
      if (!w.groups.some((x) => x.id === b.id)) return { error: '없는 그룹이에요.' };
      remember({});
      w.groups = w.groups.filter((x) => x.id !== b.id);
      changed(); return {};
    },
    undo() {   // 그사이 새로 온 후원 카드는 그대로 둠
      const u = undo.pop();
      if (!u) return { error: '되돌릴 것이 없어요.' };
      const added = new Set(u.added);
      w.cards = [...w.cards.filter((c) => !added.has(c.id)), ...u.removed].sort((a, b) => a.id - b.id);
      const before = new Map(u.offs);
      for (const c of w.cards) if (before.has(c.id)) { if (before.get(c.id)) c.off = true; else delete c.off; }
      w.pins = u.pins; w.groups = u.groups; dropPins(); changed();
      return {};
    },
    rule(b) {
      const r = w.rules.find((x) => x.id === b.id);
      if (!r) return { error: '없는 그림이에요.' };
      const v = range(b);
      if (v.error) return v;
      rekey(() => Object.assign(r, v)); changed(); return {};
    },
    delrule(b) {
      const r = w.rules.find((x) => x.id === b.id);
      if (!r) return { error: '이미 지운 그림이에요.' };
      rekey(() => { w.rules = w.rules.filter((x) => x !== r); });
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
    rekey(() => { w.rules = [...w.rules.filter((r) => r !== old), { id, file, ...v }]; });
    if (old) { try { fs.unlinkSync(path.join(IMG, old.file)); } catch {} }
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
  // SOOP 방송 화면과 같은 규칙: 숫자 이름(22, 2_00040001)은 일반·종류별 풍선, 방송인 아이디가 든 이름은 시그니처
  async function loadSoop(name, count, ver) {
    const want = [], day = 86400000;
    const both = (n, v) => {
      const plain = /^\d+(_\d+)?$/.test(n), q = v ? '?v=' + encodeURIComponent(v) : '';
      const urls = [SOOP_ITEM + n + '.png', SOOP_IMG + n + '.png' + q]; if (!plain) urls.reverse();
      // 바뀐 표시가 없는 시그니처는 10분마다 새로 받아 봄
      want.push({ f: n + (v ? '@' + v : ''), urls, keep: plain || v ? 7 * day : 600000 });
    };
    if (name !== 'ba') { both(name, ver); if (count && String(count) !== name) both(String(count)); }
    const step = stepOf(count || Number(name) || 1);
    want.push({ f: 'ba_step' + step, urls: [SOOP_STEP + step + '.png'], keep: 7 * day });
    let sure = true;   // 인터넷이 잠깐 안 돼서 다른 그림을 대신 준 것이면 false
    for (const x of want) {
      const f = path.join(SOOP, x.f + '.png');
      try {
        if (Date.now() - fs.statSync(f).mtimeMs < x.keep) return { buf: fs.readFileSync(f), sure };
      } catch {}
      let gone = true;
      for (const url of x.urls) {
        const r = await fetchImage(url);
        if (r.buf) {
          try { fs.mkdirSync(SOOP, { recursive: true }); fs.writeFileSync(f, r.buf); } catch {}
          return { buf: r.buf, sure };
        }
        if (!r.gone) gone = false;
      }
      if (!gone) { sure = false; try { return { buf: fs.readFileSync(f), sure }; } catch {} }   // 인터넷이 안 되면 예전 것이라도
    }
    return {};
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
      const v = url.searchParams.get('v') || '', ver = VERSION.test(v) ? v : '';
      let got = {};
      if (FILE_NAME.test(name)) {
        const k = `${name}|${count}|${ver}`;
        if (!pending.has(k)) pending.set(k, loadSoop(name, count, ver).finally(() => pending.delete(k)));
        got = await pending.get(k);
      }
      if (got.buf) sendImage(res, got.buf, TYPES[imageKind(got.buf)], !got.sure ? 'no-store' : ver || /^(ba|\d+)$/.test(name) ? 'max-age=3600' : 'max-age=300');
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
      r = Object.hasOwn(actions, name) ? await actions[name](body || {}) : { error: '없는 기능이에요.' };
    }
    tools.send(res, r.error ? 400 : 200, r.error ? { error: r.error } : { ok: true, ...r });
    return true;
  }

  return { add, msg, soopMsg, loadList, handle, stop() { writeNow(); stopped = true; clearInterval(again); } };
};
