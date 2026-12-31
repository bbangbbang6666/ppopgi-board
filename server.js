// 뿌뿌_방송도우미 - 작은 서버 (설치할 것 없음, Node만 있으면 됨)
// 관리 화면:  http://127.0.0.1:7777/
// 방송 화면:  http://127.0.0.1:7777/overlay   (프릭샷플러스 '웹 페이지' 소스에 넣기)
// 풍벽지:     http://127.0.0.1:7777/wall      (후원 카드가 쌓이는 화면, wall.js)
// 캐치캐치:   http://127.0.0.1:7777/catch     (채팅으로 닉네임 모으기·추첨, catch.js)
// 앱(설치 프로그램) 안에서 켜지면 앱이 global.ppopgiHost 를 넣어 줌. 폴더판(시작.bat)에서는 없음
const HOST = global.ppopgiHost || null;
if (!HOST) process.title = '뿌뿌_방송도우미 서버 (방송 중에는 이 창을 닫지 마세요)';
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { SoopChat } = require('./soop');
const createWall = require('./wall');
const createCatch = require('./catch');
const updater = HOST ? null : require('./updater');

const PORT = Number(process.env.PORT) || 7777;
const DIR = __dirname;
const DATA_DIR = HOST ? HOST.dataDir : DIR;   // 앱은 사용자 앱 데이터 폴더에 기록을 둠
try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch {}
const STATE_FILE = path.join(DATA_DIR, 'state.json');

// 빵부기 뽑기판 그림은 가로 10칸 x 세로 7칸 = 70칸으로 고정
const ROWS = 7, COLS = 10;

function defaultConfig() {
  return {
    title: '빵부기뽑기판',
    rows: ROWS,
    cols: COLS,
    prizes: [
      { name: '1등', item: '특별상', count: 1, color: '#d8434d' },
      { name: '2등', item: '인형', count: 2, color: '#d8434d' },
      { name: '3등', item: '간식세트', count: 5, color: '#d8434d' },
      { name: '4등', item: '문구세트', count: 10, color: '#d8434d' },
      { name: '5등', item: '꽝 아님!', count: 20, color: '#d8434d' },
    ],
  };
}
const newPrizeId = () => crypto.randomBytes(4).toString('hex');

function clampInt(v, lo, hi, def) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return def;
  return Math.min(hi, Math.max(lo, n));
}

function cleanPrizes(list) {
  const seen = new Set();
  return list
    .map((p) => {
      let id = /^[0-9a-f]{8}$/.test(p.id) && !seen.has(p.id) ? p.id : newPrizeId();
      seen.add(id);
      return {
        id,
        name: String(p.name || '').slice(0, 8) || '당첨',
        item: String(p.item || '').slice(0, 20),
        count: clampInt(p.count, 0, 300, 1),
        color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#d8434d',
      };
    })
    .slice(0, 8);
}

function cleanConfig(cfg) {
  const d = defaultConfig();
  cfg = cfg || {};
  const prizes = cleanPrizes(Array.isArray(cfg.prizes) ? cfg.prizes : d.prizes);
  const title = String(cfg.title || d.title).slice(0, 20);
  return { title, rows: ROWS, cols: COLS, prizes };
}

function newBoard(cfg) {
  cfg = cleanConfig(cfg);
  const total = cfg.rows * cfg.cols;
  const bag = [];
  cfg.prizes.forEach((p, i) => { for (let k = 0; k < p.count; k++) bag.push(i); });
  if (bag.length > total) throw new Error(`상품이 ${bag.length}개인데 칸은 ${total}칸뿐입니다. 칸을 늘리거나 상품 개수를 줄여 주세요.`);
  while (bag.length < total) bag.push(-1); // -1 = 꽝
  for (let i = bag.length - 1; i > 0; i--) { // 공정하게 섞기
    const j = crypto.randomInt(i + 1);
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return {
    ...cfg,
    id: Date.now(),
    cells: bag.map((p, i) => ({ n: i + 1, p, open: false, by: '' })),
    log: [],
  };
}

// ---- 디자인 (관리 화면 '디자인' 칸) ----
// bbangbu = 빵부기 원본 그림, 나머지는 방송 화면이 코드로 그리는 판 (제목·아래 글·캐릭터 사진을 바꿀 수 있음)
const THEMES = ['bbangbu', 'sea', 'forest', 'night', 'snack'];
const CUSTOM_DIR = path.join(DATA_DIR, 'custom');   // 방송인이 올린 캐릭터 사진
const CHAR_TYPES = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
function cleanDesign(d) {
  d = d && typeof d === 'object' ? d : {};
  const ch = /^char\.(png|jpg|webp|gif)$/.test(d.char) && fs.existsSync(path.join(CUSTOM_DIR, d.char)) ? d.char : '';
  return {
    theme: THEMES.includes(d.theme) ? d.theme : 'bbangbu',
    title: String(d.title ?? '행운의 뽑기판').replace(/\s+/g, ' ').trim().slice(0, 12),
    sub: String(d.sub ?? '행운의 주인공은 누구?').replace(/\s+/g, ' ').trim().slice(0, 20),
    char: ch,
    v: ch ? (Number(d.v) || Date.now()) : 0,
  };
}
// 관리 화면의 모양 ('화면 디자인' 버튼). 모양은 admin.css 에 있고, 여기서는 고른 것만 기억함
const SKINS = ['studio', 'peach', 'plain', 'sticker', 'desk'];
const cleanSkin = (s) => SKINS.includes(s) ? s : SKINS[0];
// 방송 화면 소리 크기 (%). all = 전체, board = 뽑기판, catch = 캐치캐치, mute = 모두 끔
function cleanSound(s) {
  const r = { all: 100, board: 100, catch: 100, mute: !!(s && s.mute === true) };
  for (const k of ['all', 'board', 'catch']) if (s && Number.isFinite(s[k])) r[k] = Math.round(Math.min(150, Math.max(0, s[k])));
  return r;
}
function imageKind(buf) {   // 파일 앞부분으로 진짜 그림인지 확인
  if (buf.length > 8 && buf[0] === 0x89 && buf.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (buf.length > 6 && buf.toString('latin1', 0, 4) === 'GIF8') return 'gif';
  return null;
}
function removeChars() {
  for (const e of Object.keys(CHAR_TYPES)) { try { fs.unlinkSync(path.join(CUSTOM_DIR, 'char.' + e)); } catch {} }
}

let state, saved = null;
try { saved = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch {}
try {
  state = saved;
  if (!state || !Array.isArray(state.cells)) throw new Error('bad');
  if (state.rows !== ROWS || state.cols !== COLS) throw new Error('size'); // 예전 판 크기면 새 그림에 맞는 판으로
  state.prizes = cleanPrizes(state.prizes || []);
} catch {
  // 판 정보가 없거나 망가져도 SOOP 연결 설정·뽑기권·알림 기록은 살림
  const keep = saved && typeof saved === 'object' ? { soop: saved.soop, tickets: saved.tickets, feed: saved.feed, design: saved.design, skin: saved.skin, sound: saved.sound } : {};
  state = { ...newBoard(defaultConfig()), ...keep };
}
// 판을 새로 만들어도 남는 것: SOOP 연결 설정, 시청자 뽑기권, 알림 기록
state.soop = { bjid: '', per: 10, mper: 0, on: false, ...(state.soop || {}) };
state.tickets = state.tickets || {};
state.feed = state.feed || [];
state.design = cleanDesign(state.design);
state.skin = cleanSkin(state.skin);
state.sound = cleanSound(state.sound);

let stopped = false;   // 업데이트로 새 서버에 넘긴 뒤에는 기록을 더 쓰지 않음
function save() {   // 다 쓴 뒤 바꿔 끼워서, 쓰는 도중 꺼져도 기록이 깨지지 않게
  if (stopped) return;
  const tmp = STATE_FILE + '.tmp';
  fs.writeFile(tmp, JSON.stringify(state, null, 1), (e) => { if (!e && !stopped) fs.rename(tmp, STATE_FILE, () => {}); });
}
function saveNow() {   // 끄기 직전에 바로 저장
  const tmp = STATE_FILE + '.last';
  try { fs.writeFileSync(tmp, JSON.stringify(state, null, 1)); fs.renameSync(tmp, STATE_FILE); } catch (e) { console.log('  [!] 기록을 저장하지 못했어요: ' + e.message); }
}

// ---- 실시간 알림 (WebSocket, 받는 쪽만) ----
// SSE는 브라우저가 같은 주소에 6개까지만 열어 줘서, 관리 화면을 여러 번 열면 막힘 → WebSocket 사용
const clients = new Set();
function wsFrame(text) {
  const body = Buffer.from(text, 'utf8');
  const len = body.length;
  const head = len < 126 ? Buffer.from([0x81, len])
    : len < 65536 ? Buffer.from([0x81, 126, len >> 8, len & 255])
    : (() => { const h = Buffer.alloc(10); h[0] = 0x81; h[1] = 127; h.writeBigUInt64BE(BigInt(len), 2); return h; })();
  return Buffer.concat([head, body]);
}
function wsSend(sock, msg) { try { sock.write(wsFrame(JSON.stringify(msg))); } catch {} }
function broadcast(msg) {
  const frame = wsFrame(JSON.stringify(msg));
  for (const s of clients) { try { s.write(frame); } catch {} }
}
const link = { status: '꺼짐', ok: false };
const wall = createWall({ dataDir: DATA_DIR, broadcast, imageKind, bjid: () => state.soop.bjid });   // 풍벽지
const catcher = createCatch({ dataDir: DATA_DIR, broadcast });       // 캐치캐치
// 버전 (새 버전이 나오면 알려 주고, 바꾸는 건 관리 화면 '업데이트' 버튼을 누르거나 다음에 켤 때)
let about = {};
if (HOST) { try { about = JSON.parse(fs.readFileSync(path.join(DIR, 'about.json'), 'utf8')); } catch {} }
else about = updater.localManifest();
const app = {
  kind: HOST ? 'app' : 'folder',
  version: HOST ? 'v' + HOST.version : about.version,
  date: about.date || '', note: about.note || '',              // 이 버전이 나온 날, 바뀐 점
  at: HOST ? HOST.updatedAt || 0 : updater.lastUpdate(),       // 이 컴퓨터에서 바뀐 때
  newer: null,                                                  // { version, date, note, ready } ready = 버튼을 눌러도 됨
  up: null,                                                     // 업데이트 중 { step: 'down' | 'restart' | 'fail', text }
  skip: HOST ? 0 : updater.skipped(),                           // 안 켜져서 되돌린 판
  check: { at: 0, busy: false, fail: false },                   // 새 버전 확인 { 마지막으로 확인된 때, 확인하는 중, 방금 확인 못 함 }
};
function setUp(up) { app.up = up; broadcast({ type: 'app', app }); }
function setNewer(n) {
  if (JSON.stringify(n) !== JSON.stringify(app.newer)) { app.newer = n; broadcast({ type: 'app', app }); }
}
if (HOST) { HOST.setNewer = setNewer; HOST.setUp = setUp; }   // 앱 업데이트 알림은 앱이 알려 줌
// 새 버전이 있는지 확인: 켠 뒤 5초, 그다음 10분마다, 그리고 관리 화면 버튼을 누를 때
const updating = () => !!app.up && app.up.step !== 'fail';
let checking = null;
function checkNewer() {
  if (stopped || updating() || (HOST && !HOST.checkUpdate)) return Promise.resolve();
  if (checking) return checking;                       // 이미 확인하는 중이면 그 결과를 같이 기다림
  const done = (c) => { app.check = { ...app.check, busy: false, ...c }; if (!stopped) broadcast({ type: 'app', app }); };
  app.check = { ...app.check, busy: true };
  broadcast({ type: 'app', app });
  checking = (async () => {
    if (HOST) return HOST.checkUpdate();               // 찾으면 앱이 setNewer 로 알려 줌
    const n = await updater.peek();
    if (!updating()) setNewer(n && { ...n, ready: true });
  })().then((r) => done(r === false ? {} : { at: Date.now(), fail: false }), () => done({ fail: true })).finally(() => { checking = null; });
  return checking;
}
setTimeout(checkNewer, 5000);
setInterval(checkNewer, 10 * 60 * 1000);
const stateMsg = () => ({ type: 'state', state, link, app });
function changed() { save(); broadcast(stateMsg()); }

function feed(text) {
  state.feed.push({ t: Date.now(), text });
  if (state.feed.length > 80) state.feed.splice(0, state.feed.length - 80);
}
function toast(text) { broadcast({ type: 'toast', text }); }

// ---- 뽑기 ----
function doPick(n, name) {
  const closed = state.cells.filter((c) => !c.open);
  if (!closed.length) return { error: '판이 다 뜯겼어요' };
  let cell;
  if (n != null) {
    cell = state.cells[Number(n) - 1];
    if (!cell) return { error: `${n}번은 없어요 (1~${state.cells.length}번)` };
    if (cell.open) return { error: `${cell.n}번은 이미 뜯었어요` };
  } else {
    cell = closed[crypto.randomInt(closed.length)];
  }
  cell.open = true;
  cell.by = String(name || '').trim().slice(0, 20);
  const entry = { n: cell.n, p: cell.p, by: cell.by, t: Date.now() };
  state.log.push(entry);
  save();
  broadcast({ type: 'pick', pick: entry, state, link });
  return { entry };
}

// ---- 경품 실시간 수정 (판을 새로 만들지 않고 바로 반영) ----
// 이름·상품·색은 그대로 바꾸고, 개수가 바뀌거나 줄이 늘고 줄면 '아직 안 뜯은 칸'만 다시 섞음
function liveUpdate(list) {
  if (!Array.isArray(list)) return { error: '경품 목록이 비어 있어요.' };
  const np = cleanPrizes(list);
  const newIdx = new Map(np.map((p, i) => [p.id, i]));
  const oldToNew = state.prizes.map((p) => (newIdx.has(p.id) ? newIdx.get(p.id) : null));
  const used = np.map(() => 0);
  for (const c of state.cells) {
    if (!c.open || c.p < 0) continue;
    const ni = oldToNew[c.p];
    if (ni == null) return { error: `'${state.prizes[c.p].name}'은 이미 뽑힌 적이 있어서 지울 수 없어요.` };
    used[ni]++;
  }
  for (let i = 0; i < np.length; i++) {
    if (np[i].count < used[i]) return { error: `${np[i].name}은 이미 ${used[i]}개 나가서 ${used[i]}개보다 줄일 수 없어요.` };
  }
  const closed = state.cells.filter((c) => !c.open);
  const bag = [];
  np.forEach((p, i) => { for (let k = used[i]; k < p.count; k++) bag.push(i); });
  if (bag.length > closed.length) return { error: `남은 칸은 ${closed.length}칸인데 남은 경품이 ${bag.length}개예요. 개수를 줄여 주세요.` };

  const sameShape = np.length === state.prizes.length &&
    np.every((p, i) => p.id === state.prizes[i].id && p.count === state.prizes[i].count);
  for (const c of state.cells) if (c.open && c.p >= 0) c.p = oldToNew[c.p];
  for (const l of state.log) if (l.p >= 0) l.p = oldToNew[l.p] ?? -1;
  if (sameShape) {
    for (const c of closed) if (c.p >= 0) c.p = oldToNew[c.p];
  } else {
    while (bag.length < closed.length) bag.push(-1);
    for (let i = bag.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    closed.forEach((c, i) => { c.p = bag[i]; });
  }
  state.prizes = np;
  changed();
  return { prizes: np, reshuffled: !sameShape };
}

// ---- 별풍선 → 뽑기권, 채팅 !번호 → 뜯기 ----
const per = () => Math.max(1, Number(state.soop.per) || 10);
const mper = () => Math.max(1, Number(state.soop.mper) || per()); // 도전미션 개수 (0 = 일반 별풍선과 같음). 도전미션만 다른 개수로 받고 싶을 때 씀
const howTo = () => (mper() === per() ? `별풍선 딱 ${per()}개` : `별풍선 딱 ${per()}개 또는 도전미션 딱 ${mper()}개`) + ' = 1장';
const noTicketToastAt = new Map();

const MAX_TICKETS = 1; // 한 사람이 가지고 있을 수 있는 뽑기권 (쌓아 두기 금지 → 받으면 바로 뽑기)

function onBalloon({ id, nick, count, mission }) {
  if (!id || !(count > 0)) return;
  const what = mission ? '도전미션 별풍선' : '별풍선'; // 도전미션도 쏘는 순간 똑같이 인정
  const need = mission ? mper() : per();
  if (count !== need) { // 정확히 N개만 인정. 나눠 쏘기(5+5)·더 많이 쏘기(20)는 뽑기권 없음
    feed(`${nick}님 ${what} ${count}개 → 정확히 ${need}개가 아니라서 뽑기권 없음`);
    return changed();
  }
  const u = state.tickets[id] || (state.tickets[id] = { nick, t: 0, b: 0 });
  u.nick = nick; u.b = 0;
  if (u.t >= MAX_TICKETS) {
    feed(`${nick}님 ${what} ${count}개 → 이미 뽑기권이 있어서 더 안 줌`);
    toast(`${nick}님은 이미 뽑기권이 있어요! 먼저 채팅에 !번호 를 쳐 주세요`);
    return changed();
  }
  u.t += 1;
  feed(`${nick}님 ${what} ${count}개 → 뽑기권 1장`);
  toast(`${nick}님 뽑기권 1장! 바로 채팅에 !번호 를 쳐 주세요`);
  changed();
}

function onChat({ id, nick, msg }) {
  const m = /^!\s*(\d{1,3})$/.exec(msg);
  const rand = /^!\s*(뽑기|랜덤)$/.test(msg);
  if (!m && !rand) return;
  const u = state.tickets[id];
  if (!u || u.t <= 0) {
    feed(`${nick}님 ${msg} → 뽑기권 없음`);
    const last = noTicketToastAt.get(id) || 0;
    if (Date.now() - last > 30000) { // 같은 사람에게는 30초에 한 번만 안내
      noTicketToastAt.set(id, Date.now());
      toast(`${nick}님, 뽑기권이 없어요 (${howTo()})`);
    }
    return changed();
  }
  u.t -= 1; // 먼저 쓰고, 못 뜯으면 돌려줌
  const res = doPick(m ? Number(m[1]) : null, nick);
  if (res.error) {
    u.t += 1;
    feed(`${nick}님 ${msg} → ${res.error} (뽑기권 그대로 ${u.t}장)`);
    toast(`${nick}님, ${res.error}! 다른 번호를 쳐 주세요`);
  } else {
    feed(`${nick}님 ${msg} → ${res.entry.n}번 뜯음 (남은 뽑기권 ${u.t}장)`);
    if (u.t <= 0) delete state.tickets[id];
  }
  changed();
}

const soop = new SoopChat();
soop.on('status', (status, ok) => {
  link.status = status; link.ok = ok;
  broadcast({ type: 'link', link });
  console.log('  [SOOP] ' + status);
});
function onDonate(b) {   // 풍벽지에서 문제가 나도 뽑기권은 꼭 나가게
  try { wall.add(b); } catch (e) { console.log('  [!] 풍벽지 카드를 만들지 못했어요: ' + e.message); }
  onBalloon(b);
}
soop.on('balloon', onDonate);
function onAnyChat(c) {   // 캐치캐치에서 문제가 나도 뽑기는 꼭 되게
  try { catcher.onChat(c); } catch (e) { console.log('  [!] 캐치캐치가 채팅을 읽지 못했어요: ' + e.message); }
  onChat(c);
}
soop.on('chat', onAnyChat);
if (state.soop.on && state.soop.bjid) soop.start(state.soop.bjid);

// ---- 업데이트 버튼 ----
// 폴더판: 새 파일을 받아 바꾼 뒤, 같은 검은 창에서 새 서버를 켬. 이 프로그램은 새 서버를 지켜보는 역할만 함
// (시작.bat 은 업데이트로 바꿀 수 없어서, 예전 시작.bat 에서도 되게 서버가 직접 다시 켬)
const RESTART = 75;   // 새 서버가 이 번호로 꺼지면 '또 업데이트했으니 다시 켜 줘' 라는 뜻
const isChild = !!(process.env.PPOPGI_CHILD && process.send);
if (isChild) process.on('disconnect', () => process.exit(0));   // 지켜보던 쪽이 꺼지면 같이 꺼짐

async function runUpdate() {
  setUp({ step: 'down' });
  let r;
  try { r = await updater.update(); }
  catch (e) { console.log('  [!] 업데이트 실패: ' + e.message); return setUp({ step: 'fail', text: '새 버전을 받지 못해서 지금 버전을 그대로 써요. 잠시 뒤 다시 눌러 주세요.' }); }
  if (r.status === 'offline') return setUp({ step: 'fail', text: '인터넷 연결이 안 돼서 새 버전을 받지 못했어요.' });
  if (r.status !== 'updated') { app.newer = null; return setUp(null); }
  console.log(`  ★ 새 버전으로 바꿨습니다 (${r.from} → ${r.to}판). 방송도우미를 다시 켭니다.`);
  setUp({ step: 'restart' });
  setTimeout(() => {
    saveNow(); stopped = true;
    wall.stop(); catcher.stop();
    soop.stop();
    if (isChild) process.exit(RESTART);
    for (const s of clients) s.destroy();
    server.close(); server.closeAllConnections();
    watchNewServer();
  }, 400);
}

function watchNewServer() {
  let tries = 0;
  const run = (fresh) => {   // fresh = 방금 업데이트한 판이라, 안 켜지면 되돌림
    const c = require('child_process').spawn(process.execPath, [path.join(DIR, 'server.js')],
      { cwd: DIR, stdio: ['inherit', 'inherit', 'inherit', 'ipc'], env: { ...process.env, PPOPGI_CHILD: '1' } });
    let ready = false, ended = false;
    const slow = setTimeout(() => { if (!ready) c.kill(); }, 20000);
    c.on('message', (m) => { if (m === 'ready') { ready = true; tries = 0; clearTimeout(slow); } });
    const end = (code) => {
      if (ended) return; ended = true; clearTimeout(slow);
      if (ready && code === RESTART) return run(true);
      if (ready || !fresh) return process.exit(code ?? 1);
      if (++tries < 2) return setTimeout(() => run(true), 1500);
      tries = 0;
      console.log('  [!] 새 버전이 켜지지 않아서 이전 판으로 되돌립니다.');
      updater.rollback();
      run(false);
    };
    c.on('error', () => end(1));
    c.on('exit', end);
  };
  run(true);
}

function startUpdate() {
  if (app.up && app.up.step !== 'fail') return { error: '이미 업데이트하는 중이에요.' };
  if (!app.newer || !app.newer.ready) return { error: '지금은 업데이트할 것이 없어요.' };
  if (!HOST) { runUpdate(); return {}; }
  setUp({ step: 'restart' });
  setTimeout(() => { saveNow(); wall.stop(); catcher.stop(); HOST.installUpdate(); }, 400);
  return {};
}

// ---- HTTP ----
function readBody(req) {
  return new Promise((resolve) => {
    let s = '';
    req.on('data', (c) => { s += c; if (s.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(s || '{}')); } catch { resolve({}); } });
  });
}

function send(res, code, obj) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(obj));
}

function sendFile(res, file, type, change) {
  fs.readFile(path.join(DIR, file), (err, buf) => {
    if (err) { res.writeHead(404); return res.end('없음'); }
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(change ? change(buf.toString('utf8')) : buf);
  });
}

function safeDecode(s) { try { return decodeURIComponent(s); } catch { return ''; } }   // 깨진 주소에 서버가 꺼지지 않게

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (req.method === 'GET' && (p === '/' || p === '/control'))   // 고른 화면 디자인을 처음부터 입혀서 보냄 (열 때 번쩍이지 않게)
    return sendFile(res, 'control.html', 'text/html', (s) => s.replace(/data-skin="\w+"/, `data-skin="${state.skin}"`));
  if (req.method === 'GET' && p === '/admin.css') return sendFile(res, 'admin.css', 'text/css');
  if (req.method === 'GET' && p === '/overlay') return sendFile(res, 'overlay.html', 'text/html');
  if (req.method === 'GET' && p === '/wall') return sendFile(res, 'wall.html', 'text/html');
  if (req.method === 'GET' && p === '/wall-admin.js') return sendFile(res, 'wall-admin.js', 'text/javascript');
  if (req.method === 'GET' && p === '/catch') return sendFile(res, 'catch.html', 'text/html');
  if (req.method === 'GET' && p === '/catch-admin.js') return sendFile(res, 'catch-admin.js', 'text/javascript');
  if (await catcher.handle(req, res, url, { send, readBody })) return;
  if (await wall.handle(req, res, url, { send, readBody, safeDecode })) return;
  if (req.method === 'GET' && p === '/api/state') return send(res, 200, state);
  if (req.method === 'GET' && p.startsWith('/assets/')) {
    const name = path.basename(safeDecode(p));
    const types = { '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
    const type = types[path.extname(name).toLowerCase()];
    if (!type) { res.writeHead(404); return res.end(); }
    return fs.readFile(path.join(DIR, 'assets', name), (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'max-age=60' });
      res.end(buf);
    });
  }

  if (req.method === 'GET' && p.startsWith('/mine/')) {   // 방송인이 올린 캐릭터 사진
    const name = path.basename(safeDecode(p));
    const m = /^char\.(png|jpg|webp|gif)$/.exec(name);
    if (!m) { res.writeHead(404); return res.end(); }
    return fs.readFile(path.join(CUSTOM_DIR, name), (err, buf) => {
      if (err) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': CHAR_TYPES[m[1]], 'Cache-Control': 'max-age=60' });
      res.end(buf);
    });
  }

  if (req.method !== 'POST') { res.writeHead(404); return res.end('없음'); }

  if (p === '/api/char') {   // 캐릭터 사진 올리기 (그림 파일을 그대로 받음, 5MB까지)
    const chunks = []; let size = 0, tooBig = false;
    for await (const c of req) { size += c.length; if (size > 5 * 1024 * 1024) { tooBig = true; break; } chunks.push(c); }
    if (tooBig) return send(res, 400, { error: '사진이 너무 커요. 5MB보다 작은 사진을 올려 주세요.' });
    const buf = Buffer.concat(chunks);
    const kind = imageKind(buf);
    if (!kind) return send(res, 400, { error: 'PNG·JPG·WEBP·GIF 그림만 올릴 수 있어요.' });
    try {
      fs.mkdirSync(CUSTOM_DIR, { recursive: true });
      removeChars();
      fs.writeFileSync(path.join(CUSTOM_DIR, 'char.' + kind), buf);
    } catch (e) { return send(res, 500, { error: '사진을 저장하지 못했어요: ' + e.message }); }
    state.design = cleanDesign({ ...state.design, char: 'char.' + kind, v: Date.now() });
    changed();
    return send(res, 200, { ok: true });
  }

  const body = await readBody(req);

  if (p === '/api/update' || p === '/api/update/check') {
    const from = req.headers.origin;   // 다른 사이트가 몰래 누르지 못하게
    if (from && from !== `http://${req.headers.host}`) return send(res, 403, { error: '관리 화면에서만 누를 수 있어요.' });
    if (p === '/api/update/check') { await checkNewer(); return send(res, 200, { ok: true, check: app.check, newer: app.newer }); }
    const r = startUpdate();
    if (r.error) return send(res, 400, { error: r.error });
    return send(res, 200, { ok: true });
  }

  if (p === '/api/design') {   // 디자인 바꾸기 (방송 화면에 바로 반영)
    const next = { ...state.design };
    for (const k of ['theme', 'title', 'sub']) if (body[k] !== undefined) next[k] = body[k];
    if (body.removeChar) { removeChars(); next.char = ''; }
    state.design = cleanDesign(next);
    changed();
    return send(res, 200, { ok: true, design: state.design });
  }

  if (p === '/api/sound') {   // 소리 크기. 막대를 끄는 동안 자주 오므로 소리 값만 알려 줌
    const v = {};
    for (const k of ['all', 'board', 'catch']) if (body[k] !== undefined) {
      if (typeof body[k] !== 'number' || !Number.isFinite(body[k])) return send(res, 400, { error: '소리 크기가 잘못됐어요.' });
      v[k] = body[k];
    }
    if (body.mute !== undefined) v.mute = body.mute === true;
    state.sound = cleanSound({ ...state.sound, ...v });
    save(); broadcast({ type: 'sound', sound: state.sound });
    return send(res, 200, { ok: true, sound: state.sound });
  }

  if (p === '/api/skin') {   // 관리 화면 모양 바꾸기 (방송 화면은 그대로)
    if (!SKINS.includes(body.skin)) return send(res, 400, { error: '그 디자인이 없어요.' });
    state.skin = body.skin;
    changed();
    return send(res, 200, { ok: true, skin: state.skin });
  }

  if (p === '/api/pick') {
    const r = doPick(body.n != null ? body.n : null, body.name);
    if (r.error) return send(res, 400, { error: r.error });
    return send(res, 200, { ok: true, pick: r.entry });
  }

  if (p === '/api/undo') {
    const last = state.log.pop();
    if (!last) return send(res, 400, { error: '되돌릴 기록이 없습니다.' });
    const cell = state.cells[last.n - 1];
    cell.open = false; cell.by = '';
    changed();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/demo') { // 1등·2등 연출만 미리 보기 (판은 그대로)
    const i = Number(body.p);
    if (!Number.isInteger(i) || !state.prizes[i]) return send(res, 400, { error: '그 경품이 없어요.' });
    broadcast({ type: 'demo', p: i });
    return send(res, 200, { ok: true });
  }

  if (p === '/api/close') {
    broadcast({ type: 'close' });
    return send(res, 200, { ok: true });
  }

  if (p === '/api/new') {
    let board;
    try { board = newBoard(body.config); } catch (e) { return send(res, 400, { error: e.message }); }
    state = { ...board, soop: state.soop, tickets: state.tickets, feed: state.feed, design: state.design, skin: state.skin, sound: state.sound };
    changed();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/live') { // 경품 실시간 수정
    const r = liveUpdate(body.prizes);
    if (r.error) return send(res, 400, { error: r.error });
    return send(res, 200, { ok: true, prizes: r.prizes, reshuffled: r.reshuffled });
  }

  if (p === '/api/soop') { // 연결 설정
    const oldId = state.soop.bjid;
    state.soop.bjid = String(body.bjid ?? state.soop.bjid).trim().toLowerCase().slice(0, 40);
    if (state.soop.bjid !== oldId) wall.loadList();   // 그 방송인의 시그니처 풍선 목록
    state.soop.per = clampInt(body.per, 1, 100000, state.soop.per);
    if (body.mper !== undefined) state.soop.mper = Number(body.mper) > 0 ? clampInt(body.mper, 1, 100000, 0) : 0; // 비우면 일반 별풍선과 같은 개수
    if (!body.keep) { // keep = 개수만 바꿈 → 채팅 연결은 끊지 않음
      state.soop.on = !!body.on;
      if (state.soop.on) soop.start(state.soop.bjid); else soop.stop();
    }
    changed();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/ticket') { // 뽑기권 직접 더하기/빼기
    const id = String(body.id || '').trim().toLowerCase();
    if (!id) return send(res, 400, { error: '아이디를 넣어 주세요.' });
    const u = state.tickets[id] || (state.tickets[id] = { nick: String(body.nick || id).slice(0, 20), t: 0, b: 0 });
    if (body.nick) u.nick = String(body.nick).slice(0, 20);
    if (body.delta > 0 && u.t >= MAX_TICKETS) return send(res, 400, { error: `${u.nick}님은 이미 뽑기권이 있어요 (한 사람 최대 ${MAX_TICKETS}장)` });
    u.t = Math.min(MAX_TICKETS, Math.max(0, u.t + clampInt(body.delta, -100, 100, 0)));
    feed(`(방송인) ${u.nick}님 뽑기권 ${body.delta > 0 ? '+' : ''}${body.delta} → ${u.t}장`);
    if (u.t <= 0) delete state.tickets[id];
    changed();
    return send(res, 200, { ok: true });
  }

  if (p === '/api/fake') { // 시험용: 진짜 방송 없이 별풍선·채팅 흉내
    const id = String(body.id || 'test').trim().toLowerCase();
    const nick = String(body.nick || id).slice(0, 20);
    if (body.kind === 'balloon' || body.kind === 'mission') onDonate({ id, nick, count: clampInt(body.count, 1, 100000, 10), mission: body.kind === 'mission' });
    else onAnyChat({ id, nick, msg: String(body.msg || '').trim() });
    return send(res, 200, { ok: true });
  }

  res.writeHead(404); res.end('없음');
}

// 요청 하나에서 생각 못 한 오류가 나도 뽑기판(서버)은 꺼지지 않게
const server = http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    console.log('  [오류] ' + req.method + ' ' + req.url + ' : ' + (e && e.message));
    try { if (!res.headersSent) res.writeHead(500); res.end(); } catch {}
  });
});

server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  if (new URL(req.url, 'http://x').pathname !== '/ws' || !key) return sock.destroy();
  const accept = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${accept}\r\n\r\n`);
  sock.setNoDelay(true);
  clients.add(sock);
  wsSend(sock, stateMsg());
  wsSend(sock, wall.msg());
  wsSend(sock, wall.soopMsg());
  wsSend(sock, catcher.msg());
  wsSend(sock, catcher.histMsg());
  const ping = setInterval(() => { try { sock.write(Buffer.from([0x89, 0])); } catch {} }, 25000);
  const bye = () => { clearInterval(ping); clients.delete(sock); };
  sock.on('data', (d) => { if ((d[0] & 0x0f) === 8) { bye(); sock.end(); } }); // 받는 내용은 쓰지 않음 (닫기만 처리)
  sock.on('close', bye);
  sock.on('error', bye);
});

server.on('error', (e) => {
  if (HOST) return HOST.onServerError(e);
  console.log('');
  if (e.code === 'EADDRINUSE') {
    console.log('  [!] 뿌뿌_방송도우미가 이미 켜져 있습니다 (다른 검은 창이 열려 있어요).');
    console.log('      열려 있는 창을 그대로 쓰거나, 그 창을 닫고 시작.bat 을 다시 켜 주세요.');
  } else {
    console.log('  [!] 서버를 켜지 못했습니다: ' + e.message);
  }
  console.log('');
  process.exit(1);
});

server.listen(PORT, '127.0.0.1', () => {
  if (HOST) return HOST.onReady(PORT);
  if (isChild) process.send('ready');
  console.log('');
  console.log(`  ★ 뿌뿌_방송도우미 서버가 켜졌습니다 ★${app.version ? `  (${app.version}판)` : ''}`);
  console.log(`  관리 화면 : http://127.0.0.1:${PORT}/`);
  console.log(`  뽑기판    : http://127.0.0.1:${PORT}/overlay`);
  console.log(`  풍벽지    : http://127.0.0.1:${PORT}/wall`);
  console.log(`  캐치캐치  : http://127.0.0.1:${PORT}/catch`);
  console.log('  이 창을 닫으면 방송도우미가 멈춥니다. 방송 중에는 켜 두세요.');
  console.log('');
});
