// 캐치캐치 - 정한 채팅을 친 시청자의 닉네임을 모으고, 그중에서 추첨하는 부분
// 방송 화면: /catch   (프릭샷플러스 '웹 페이지' 소스)
// 명단은 custom/catch 폴더에만 저장 (업데이트·GitHub와 상관없음)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_PEOPLE = 10000, MAX_DRAW = 50, MAX_PRIZES = 20, MAX_HIST = 3000, MAX_LIMIT = 3 * 3600;
const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : def; };
const text = (v, max) => [...String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('');
const plain = (v) => text(v, 1000).toLowerCase();
// 뽑기판이 쓰는 채팅 (!17, !뽑기, !랜덤)
const isBoardChat = (v) => /^!\s*(\d{1,3}|뽑기|랜덤)$/.test(text(v, 1000));

// 추첨 순서표: 첫 사람은 4초, 그다음부터는 조금 짧게. 많이 뽑을수록 더 짧게
// parts = [{ prize, who: [뽑힌 사람] }] 상품마다 한 묶음. together = 한 묶음을 한꺼번에 발표
function schedule(parts, together) {
  const n = parts.reduce((a, p) => a + p.who.length, 0), spin = n <= 5 ? 2600 : n <= 12 ? 1500 : 800, hold = n <= 5 ? 1700 : n <= 12 ? 1100 : 700;
  const steps = [];
  let t = 0;
  for (const { prize, who } of parts) {
    const all = who.map((p) => ({ id: p.id, nick: p.nick }));
    if (together && all.length > 1) steps.push({ prize, who: all, of: all.length, spin: steps.length ? 3400 : 4000, hold: 3000 + Math.min(2500, all.length * 100) });
    else all.forEach((p, i) => steps.push({ prize, who: [p], id: p.id, nick: p.nick, i: i + 1, of: all.length, spin: steps.length ? (i ? spin : Math.max(spin, 2600)) : 4000, hold: i === all.length - 1 ? Math.max(hold, 1700) : hold }));
  }
  steps.at(-1).hold = Math.max(steps.at(-1).hold, 3500);
  for (const s of steps) { s.start = t; t += s.spin + s.hold; }
  return { steps, total: t };
}

function cleanPrizes(v) {
  const seen = new Set();
  return (Array.isArray(v) ? v : []).filter((p) => p && typeof p === 'object').slice(0, MAX_PRIZES).map((p) => {
    const id = /^[0-9a-f]{8}$/.test(p.id) && !seen.has(p.id) ? p.id : crypto.randomBytes(4).toString('hex');
    seen.add(id);
    return { id, name: text(p.name, 20), n: int(p.n, 1, MAX_DRAW, 1) };
  });
}
const cleanWin = (w) => ({ no: Number(w.no) || 0, id: String(w.id), nick: text(w.nick, 30), t: Number(w.t) || 0, r: String(w.r || ''),
  ...(w.prize ? { prize: text(w.prize, 20) } : {}), ...(w.pid ? { pid: String(w.pid) } : {}), ...(w.paid ? { paid: true } : {}) });

function createCatch({ dataDir, broadcast }) {
  const HOME = path.join(dataDir, 'custom', 'catch');
  const FILE = path.join(HOME, 'catch.json');

  let old = {};
  try { old = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch {}
  const list = (v) => (Array.isArray(v) ? v.filter((x) => x && x.id && x.nick) : []);
  const c = {
    word: text(old.word, 20) || '!참여', contains: !!old.contains, max: int(old.max, 0, MAX_PEOPLE, 0),
    open: !!old.open, show: old.show !== false,
    n: int(old.n, 1, MAX_DRAW, 1), again: !!old.again, together: !!old.together,
    limit: int(old.limit, 0, MAX_LIMIT, 0), until: Number(old.until) || 0,   // 제한 시간(초), 저절로 마감할 때
    prizes: cleanPrizes(old.prizes),                                          // 상품 [{ id, name, n }]
    seq: Number(old.seq) || 0,
    people: list(old.people).map((p) => ({ id: String(p.id), nick: text(p.nick, 30), ...(p.out ? { out: true } : {}) })),   // out = 뺀 사람
    wins: list(old.wins).map(cleanWin),
    hist: list(old.hist).map(cleanWin),   // 비운 뒤에도 남는 지난 당첨 기록
    todo: list(old.todo),   // 뽑혔지만 아직 화면에 안 나온 사람
  };
  const byId = new Map(c.people.map((p) => [p.id, p]));
  for (const p of c.todo) addWin(p);   // 추첨 도중에 꺼졌으면, 이미 뽑힌 사람은 당첨으로 남김
  c.todo = [];

  let draw = null, timers = [], limitTimer = null, saveTimer = null, sendTimer = null, stopped = false;

  function addWin(p) {
    c.wins.push(cleanWin({ no: ++c.seq, id: p.id, nick: p.nick, t: Date.now(), r: p.r, prize: p.prize, pid: p.pid }));   // r = 같이 뽑힌 묶음
    if (c.wins.length > 1000) archive([c.wins.shift()]);
  }
  function archive(wins) {   // 지난 기록으로 옮김. 시험용 가짜 시청자는 남기지 않음
    c.hist.push(...wins.filter((w) => !w.id.startsWith('fake-')));
    if (c.hist.length > MAX_HIST) c.hist = c.hist.slice(-MAX_HIST);
  }
  function writeNow() {
    clearTimeout(saveTimer); saveTimer = null;
    if (stopped) return;
    try {
      fs.mkdirSync(HOME, { recursive: true });
      fs.writeFileSync(FILE + '.tmp', JSON.stringify(c));
      fs.renameSync(FILE + '.tmp', FILE);
    } catch (e) { console.log('  [!] 캐치캐치 명단을 저장하지 못했어요: ' + e.message); }
  }
  const save = () => { if (!saveTimer && !stopped) saveTimer = setTimeout(writeNow, 300); };

  const active = () => c.people.filter((p) => !p.out);
  function msg() {
    return { type: 'catch', catch: {
      word: c.word, contains: c.contains, max: c.max, open: c.open, show: c.show, n: c.n, again: c.again, together: c.together,
      limit: c.limit, remain: c.open && c.until ? Math.max(0, c.until - Date.now()) : null,
      prizes: c.prizes.map((p) => ({ ...p, got: got(p) })),
      people: c.people, wins: c.wins, left: pool().length,
      draw: draw && { id: draw.id, elapsed: Date.now() - draw.at, steps: draw.steps, total: draw.total },
    } };
  }
  const got = (p) => c.wins.reduce((n, w) => n + (w.pid === p.id), 0);   // 그 상품으로 이미 뽑힌 사람 수
  const histMsg = () => ({ type: 'catchhist', hist: c.hist });            // 길 수 있어서 바뀔 때만 따로 보냄
  function histChanged() { save(); if (!stopped) broadcast(histMsg()); }
  // ---- 모으기 닫기와 제한 시간 ----
  function shut() { c.open = false; c.until = 0; clearTimeout(limitTimer); limitTimer = null; }
  function runLimit() {
    clearTimeout(limitTimer); limitTimer = null;
    if (c.open && c.until) limitTimer = setTimeout(() => { shut(); changed(); }, Math.max(0, c.until - Date.now()));
  }
  function sendNow() { clearTimeout(sendTimer); sendTimer = null; if (!stopped) broadcast(msg()); }
  function changed() { save(); sendNow(); }

  // ---- 채팅 ----
  let count = active().length;   // 채팅이 몰려도 매번 세지 않게
  function onChat({ id, nick, msg: said }) {
    if (!c.open || isBoardChat(said)) return;
    const a = plain(said), b = plain(c.word);
    if (c.contains ? !a.includes(b) : a !== b) return;
    id = text(id, 60).toLowerCase();
    if (!id) return;
    nick = text(nick, 30) || id;
    const p = byId.get(id);
    if (p) { if (p.nick === nick) return; p.nick = nick; }
    else {
      if (c.people.length >= MAX_PEOPLE) return;
      const one = { id, nick };
      c.people.push(one); byId.set(id, one); count++;
      if (c.max && count >= c.max) { shut(); return changed(); }   // 다 차면 저절로 마감
    }
    save();
    if (!sendTimer) sendTimer = setTimeout(sendNow, Math.max(60, c.people.length / 5));   // 한꺼번에 몰리면 모아서 보냄
  }

  // ---- 추첨 ----
  function pool(skip) {
    const won = new Set(c.wins.map((w) => w.id));
    return c.people.filter((p) => !p.out && p.id !== skip && (c.again || !won.has(p.id)));
  }
  // jobs = [{ n, prize, pid }] 이 순서로 뽑음. 한 추첨에서 같은 사람이 두 번 뽑히지 않음
  function startDraw(from, jobs, r = crypto.randomBytes(4).toString('hex')) {
    const left = [...from];
    const parts = jobs.map(({ n, prize = '', pid = '' }) => {
      const who = [];
      while (who.length < n) { const p = left.splice(crypto.randomInt(left.length), 1)[0]; who.push({ id: p.id, nick: p.nick, r, prize, pid }); }   // 모두 같은 확률
      return { prize, who };
    });
    shut();
    c.todo = parts.flatMap((p) => p.who);
    draw = { id: crypto.randomBytes(4).toString('hex'), at: Date.now(), ...schedule(parts, c.together) };
    for (const s of draw.steps) timers.push(setTimeout(() => { c.todo.splice(0, s.who.length).forEach(addWin); changed(); }, s.start + s.spin));
    timers.push(setTimeout(() => { draw = null; timers = []; changed(); }, draw.total));
    writeNow(); sendNow();
  }

  // ---- 관리 화면이 부르는 것 ----
  const BUSY = { error: '추첨하는 중이에요. 끝난 뒤에 눌러 주세요.' };
  const actions = {
    cfg(b) {
      const rule = ['word', 'contains', 'max', 'limit'].some((k) => b[k] !== undefined);
      if (rule && c.open) return { error: '모으는 중에는 바꿀 수 없어요. 먼저 마감해 주세요.' };
      if (b.word !== undefined) {
        const w = text(b.word, 20);
        if (!w) return { error: '모을 채팅을 적어 주세요.' };
        if (isBoardChat(w)) return { error: `'${w}' 채팅은 뽑기판에서 쓰고 있어요. 다른 글자로 정해 주세요.` };
        c.word = w;
      }
      if (b.contains !== undefined) c.contains = !!b.contains;
      if (b.max !== undefined) c.max = int(b.max || 0, 0, MAX_PEOPLE, 0);
      if (b.n !== undefined) c.n = int(b.n, 1, MAX_DRAW, 1);
      if (b.again !== undefined) c.again = !!b.again;
      if (b.together !== undefined) c.together = !!b.together;
      if (b.limit !== undefined) c.limit = int(b.limit || 0, 0, MAX_LIMIT, 0);
      if (b.show !== undefined) c.show = !!b.show;
      changed(); return {};
    },
    start(b) {
      if (draw) return BUSY;
      if (c.open) return { error: '이미 모으는 중이에요.' };
      const r = actions.cfg(b); if (r.error) return r;
      if (c.max && count >= c.max) return { error: `최대 인원 ${c.max}명이 이미 찼어요. 최대 인원을 늘리거나 명단을 비워 주세요.` };
      c.open = true; c.show = true; c.until = c.limit ? Date.now() + c.limit * 1000 : 0;
      runLimit(); changed(); return {};
    },
    stop() { if (!c.open) return { error: '이미 마감했어요.' }; shut(); changed(); return {}; },
    prizes(b) {   // 상품 목록을 통째로 바꿈. 이름을 고치면 지금 당첨자의 상품 이름도 같이 고침
      if (draw) return BUSY;
      if (!Array.isArray(b.list)) return { error: '상품 목록이 잘못됐어요.' };
      if (b.list.length > MAX_PRIZES) return { error: `상품은 ${MAX_PRIZES}개까지 적을 수 있어요.` };
      c.prizes = cleanPrizes(b.list);
      for (const w of c.wins) { const p = w.pid && c.prizes.find((x) => x.id === w.pid); if (p && p.name) w.prize = p.name; }
      changed(); return {};
    },
    paid(b) {   // 상품을 준 사람 표시
      const no = Number(b.no), w = c.wins.find((x) => x.no === no), h = !w && c.hist.find((x) => x.no === no), one = w || h;
      if (!one) return { error: '없는 기록이에요.' };
      if (b.on) one.paid = true; else delete one.paid;
      if (w) changed(); else histChanged();
      return {};
    },
    delhist(b) {
      const n = c.hist.length;
      c.hist = c.hist.filter((x) => x.no !== Number(b.no));
      if (c.hist.length === n) return { error: '이미 지운 기록이에요.' };
      histChanged(); return {};
    },
    out(b) {
      if (draw) return BUSY;
      const p = byId.get(String(b.id));
      if (!p || !!p.out === !!b.out) return { error: '이미 바뀐 사람이에요.' };
      if (b.out) { p.out = true; count--; } else { delete p.out; count++; }
      changed(); return {};
    },
    clear() {
      if (draw) return BUSY;
      if (!c.people.length && !c.wins.length) return { error: '비울 명단이 없어요.' };
      shut(); archive(c.wins);
      c.people = []; c.wins = []; byId.clear(); count = 0; changed(); histChanged(); return {};
    },
    draw(b) {
      if (draw) return BUSY;
      let jobs, n;
      const from = pool();
      if (b.prize || b.all) {   // 상품 추첨: 아직 덜 뽑은 만큼만. 모두 뽑을 때는 맨 아래 상품부터
        const list = b.all ? [...c.prizes].reverse() : c.prizes.filter((p) => p.id === b.prize);
        if (!list.length) return { error: '없는 상품이에요.' };
        if (list.some((p) => !p.name)) return { error: '상품 이름을 적어 주세요.' };
        jobs = list.map((p) => ({ n: p.n - got(p), prize: p.name, pid: p.id })).filter((j) => j.n > 0);
        if (!jobs.length) return { error: '이미 다 뽑았어요. 더 뽑으려면 인원을 늘려 주세요.' };
        n = jobs.reduce((a, j) => a + j.n, 0);
        if (n > MAX_DRAW) return { error: `한 번에 ${MAX_DRAW}명까지 뽑을 수 있어요. 상품을 나눠서 뽑아 주세요.` };
      } else { n = int(b.n, 1, MAX_DRAW, c.n); jobs = [{ n }]; }
      if (!from.length) return { error: count ? '뽑을 사람이 남지 않았어요. 모두 이미 당첨됐어요.' : '아직 모인 사람이 없어요.' };
      if (from.length < n) return { error: `뽑을 수 있는 사람이 ${from.length}명뿐이에요. 뽑을 인원을 줄여 주세요.` };
      if (!b.prize && !b.all) c.n = n;
      c.show = true;
      startDraw(from, jobs); return {};
    },
    redraw(b) {   // 자리에 없는 당첨자 대신 다른 사람을 뽑음
      if (draw) return BUSY;
      const w = c.wins.find((x) => x.no === Number(b.no));
      if (!w) return { error: '이미 취소된 당첨이에요.' };
      const mates = new Set(c.wins.filter((x) => x.r && x.r === w.r).map((x) => x.id));   // 같이 뽑힌 사람이 두 번 당첨되지 않게
      const from = pool(w.id).filter((x) => !mates.has(x.id));
      if (!from.length) return { error: '대신 뽑을 사람이 남지 않았어요.' };
      c.wins = c.wins.filter((x) => x !== w);
      const p = byId.get(w.id);
      if (p && !p.out) { p.out = true; count--; }
      c.show = true;
      startDraw(from, [{ n: 1, prize: w.prize, pid: w.pid }], w.r || undefined); return {};
    },
  };

  // 캐치캐치 주소면 처리하고 true
  async function handle(req, res, url, tools) {
    if (req.method !== 'POST' || !url.pathname.startsWith('/api/catch/')) return false;
    const from = req.headers.origin;   // 다른 사이트가 몰래 건드리지 못하게
    if (from && from !== `http://${req.headers.host}`) { tools.send(res, 403, { error: '관리 화면에서만 할 수 있어요.' }); return true; }
    const name = url.pathname.slice('/api/catch/'.length), body = await tools.readBody(req);
    const r = Object.hasOwn(actions, name) ? actions[name](body && typeof body === 'object' ? body : {}) : { error: '없는 기능이에요.' };
    tools.send(res, r.error ? 400 : 200, r.error ? { error: r.error } : { ok: true });
    return true;
  }

  if (!c.open) c.until = 0;
  runLimit();   // 모으는 중에 껐다 켰으면 남은 시간을 이어서 셈 (이미 지났으면 바로 마감)
  return { onChat, msg, histMsg, handle, stop() { writeNow(); stopped = true; timers.forEach(clearTimeout); clearTimeout(limitTimer); clearTimeout(sendTimer); } };
}
module.exports = createCatch;
