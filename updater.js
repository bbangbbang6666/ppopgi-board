// 뿌뿌_방송도우미 자동 업데이트
// 시작.bat 을 켤 때 GitHub 에 새 버전이 있으면, 바뀐 파일만 받아서 바꿔 끼웁니다.
// state.json(아이디·경품·뜯은 칸·뽑기권)은 절대 건드리지 않습니다.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const REPO = 'bbangbbang6666/ppopgi-board';   // GitHub 저장소 (계정이름/저장소이름)
const BRANCH = 'main';
const BASE = process.env.PPOPGI_UPDATE_BASE || `https://raw.githubusercontent.com/${REPO}/${BRANCH}/`;
const DIR = __dirname;
const BACKUP = path.join(DIR, '이전버전');
const UNDO = '되돌리기.json';
const INFO = path.join(DIR, 'update.json');   // 이 컴퓨터에서 언제 업데이트했는지, 건너뛸 판이 있는지
// 업데이트로 바꾸면 안 되는 것: 내 기록, 켜는 파일(켜져 있는 동안 바꾸면 고장), 실행 파일
const NEVER = new Set(['state.json', 'update.json', '시작.bat', 'node/node.exe', 'manifest.json']);
const SAFE_NAME = /^[\p{L}\p{N}_.\- ]+$/u;

const sha = buf => crypto.createHash('sha256').update(buf).digest('hex');
const enabled = () => !BASE.includes('OWNER/REPO');

async function get(url, ms){
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), ms);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { 'Cache-Control': 'no-cache' } });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return Buffer.from(await r.arrayBuffer());
  } finally { clearTimeout(t); }
}

function localManifest(){
  try {
    const m = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
    return { version: Number(m.version) || 0, date: m.date || '', note: m.note || '', files: m.files || {} };
  } catch { return { version: 0, date: '', note: '', files: {} }; }
}

// 마지막 업데이트 시각. 적어 둔 것이 없으면 판 목록 파일이 바뀐 때로 (예전 업데이터는 시각을 안 적었음)
function readInfo(){ try { return JSON.parse(fs.readFileSync(INFO, 'utf8')) || {}; } catch { return {}; } }
function writeInfo(o){ try { fs.writeFileSync(INFO, JSON.stringify(o)); } catch {} }
function lastUpdate(){
  const i = readInfo();
  if (i.at && i.version === localManifest().version) return i.at;
  try { return Math.round(fs.statSync(path.join(DIR, 'manifest.json')).mtimeMs); } catch { return 0; }
}
const skipped = () => readInfo().skip || 0;   // 바꿨는데 안 켜져서 되돌린 판

async function remoteManifest(){
  const raw = await get(BASE + 'manifest.json?t=' + Date.now(), 6000);
  const m = JSON.parse(raw.toString('utf8'));
  if (!Number.isInteger(m.version) || !m.files || typeof m.files !== 'object') throw new Error('업데이트 목록 모양이 이상해요');
  return { m, raw };
}

function checkName(rel){
  const parts = rel.split('/');
  if (!parts.every(p => SAFE_NAME.test(p) && p !== '.' && p !== '..') || NEVER.has(rel))
    throw new Error('받으면 안 되는 파일 이름이 있어요: ' + rel);
  return path.join(DIR, ...parts);
}

// 새 버전이 있으면 바꿔 끼우고 결과를 알려 줌
async function update(){
  if (!enabled()) return { status: 'off' };
  const local = localManifest();
  let remote, raw;
  try { ({ m: remote, raw } = await remoteManifest()); }
  catch (e) { return { status: 'offline', version: local.version, why: e.message }; }
  if (remote.version <= local.version || remote.version === skipped()) return { status: 'latest', version: local.version };

  // 1) 바뀐 파일 고르기
  const todo = [];
  for (const [rel, info] of Object.entries(remote.files)){
    const p = checkName(rel);
    if (!info || !/^[0-9a-f]{64}$/.test(info.sha256)) throw new Error('업데이트 목록 모양이 이상해요: ' + rel);
    let cur = null;
    try { cur = sha(fs.readFileSync(p)); } catch {}
    if (cur !== info.sha256) todo.push({ rel, p, want: info.sha256 });
  }

  // 2) 전부 먼저 받아서 하나라도 덜 받아지면 아무것도 안 바꿈
  for (const f of todo){
    f.buf = await get(BASE + f.rel.split('/').map(encodeURIComponent).join('/') + '?v=' + remote.version, 60000);
    if (sha(f.buf) !== f.want) throw new Error(f.rel + ' 파일이 제대로 안 받아졌어요');
  }

  // 3) 지금 파일은 '이전버전' 폴더에 남겨 두고 바꿔 끼우기
  const before = lastUpdate();
  fs.rmSync(BACKUP, { recursive: true, force: true });
  fs.mkdirSync(BACKUP, { recursive: true });
  for (const f of todo){
    if (fs.existsSync(f.p)){
      const b = path.join(BACKUP, ...f.rel.split('/'));
      fs.mkdirSync(path.dirname(b), { recursive: true });
      fs.copyFileSync(f.p, b);
    }
  }
  try { fs.copyFileSync(path.join(DIR, 'manifest.json'), path.join(BACKUP, 'manifest.json')); } catch {}
  const had = rel => fs.existsSync(path.join(BACKUP, ...rel.split('/')));
  fs.writeFileSync(path.join(BACKUP, UNDO), JSON.stringify({ from: local.version, to: remote.version, at: before,
    changed: todo.filter(f => had(f.rel)).map(f => f.rel), added: todo.filter(f => !had(f.rel)).map(f => f.rel) }));
  try {
    for (const f of todo){
      fs.mkdirSync(path.dirname(f.p), { recursive: true });
      fs.writeFileSync(f.p + '.new', f.buf);
      fs.renameSync(f.p + '.new', f.p);
    }
    fs.writeFileSync(path.join(DIR, 'manifest.json'), raw);
  } catch (e) {   // 바꾸다가 막히면(파일이 잠김 등) 반만 바뀐 채로 두지 않음
    rollback(false);
    throw e;
  }
  writeInfo({ version: remote.version, at: Date.now() });
  return { status: 'updated', from: local.version, to: remote.version, note: remote.note || '', files: todo.map(f => f.rel) };
}

// 방금 한 업데이트를 되돌림. skip = 그 판은 다시 받지 않음 (고친 다음 판을 기다림)
function rollback(skip = true){
  let u;
  try { u = JSON.parse(fs.readFileSync(path.join(BACKUP, UNDO), 'utf8')); } catch { return false; }
  for (const rel of [...u.changed, 'manifest.json']){
    const p = path.join(DIR, ...rel.split('/'));
    try { fs.copyFileSync(path.join(BACKUP, ...rel.split('/')), p); } catch (e) { console.log('  [!] 되돌리지 못한 파일: ' + rel + ' ' + e.message); }
  }
  for (const rel of u.added) fs.rmSync(path.join(DIR, ...rel.split('/')), { force: true });
  for (const rel of [...u.changed, ...u.added]) fs.rmSync(path.join(DIR, ...rel.split('/')) + '.new', { force: true });
  writeInfo({ version: u.from, at: u.at, ...(skip ? { skip: u.to } : {}) });
  return true;
}

// 방송 중에 새 버전이 나왔는지만 살짝 확인 (바꾸지는 않음)
async function peek(){
  if (!enabled()) return null;
  const { m } = await remoteManifest();   // 인터넷이 안 되면 오류를 그대로 던짐 (부르는 쪽이 '확인 못 함'으로 알려 줌)
  return m.version > localManifest().version && m.version !== skipped() ? { version: m.version, date: m.date || '', note: m.note || '' } : null;
}

module.exports = { update, peek, rollback, localManifest, lastUpdate, skipped, enabled };

if (require.main === module){
  (async () => {
    if (!enabled()) return;
    console.log('  새 버전이 있는지 확인하는 중...');
    try {
      const r = await update();
      if (r.status === 'updated'){
        console.log(`  ★ 새 버전으로 바꿨습니다 (${r.from} → ${r.to}판)`);
        if (r.note) console.log('    바뀐 점: ' + r.note);
      } else if (r.status === 'latest') console.log(`  최신 버전입니다 (${r.version}판)`);
      else console.log('  새 버전 확인을 못 해서 지금 버전으로 켭니다.');
    } catch (e) {
      console.log('  [!] 업데이트 중 문제가 생겨서 지금 버전으로 켭니다: ' + e.message);
    }
    console.log('');
  })().finally(() => process.exit(0));
}
