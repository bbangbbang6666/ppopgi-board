// 올리기 전에 실행: 받는 분들이 받아 갈 파일 목록(manifest.json)을 만들고 판 번호를 1 올림
// 사용: node tools/make-manifest.js "바뀐 점 한 줄"
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = path.join(__dirname, '..');
// 받는 분 컴퓨터로 보내지 않는 것
const SKIP_TOP = new Set(['.git', 'tools', '이전버전', 'manifest.json', 'state.json', 'update.json', '시작.bat', '.gitignore', '.gitattributes', 'README.md', 'app', 'custom']);
const SKIP_PATH = new Set(['node/node.exe']);

function walk(rel = ''){
  const out = [];
  for (const e of fs.readdirSync(path.join(DIR, rel), { withFileTypes: true })){
    const r = rel ? rel + '/' + e.name : e.name;
    if (!rel && SKIP_TOP.has(e.name)) continue;
    if (SKIP_PATH.has(r) || e.name.endsWith('.new')) continue;
    if (e.isDirectory()) out.push(...walk(r)); else out.push(r);
  }
  return out;
}

const note = (process.argv[2] || '').trim();
let old = 0;
try { old = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8')).version || 0; } catch {}
const files = {};
for (const r of walk().sort()){
  const buf = fs.readFileSync(path.join(DIR, ...r.split('/')));
  files[r] = { sha256: crypto.createHash('sha256').update(buf).digest('hex'), size: buf.length };
}
const m = { version: old + 1, date: new Date().toLocaleDateString('sv-SE'), note, files };
fs.writeFileSync(path.join(DIR, 'manifest.json'), JSON.stringify(m, null, 1) + '\n');
console.log(`${m.version}판 목록을 만들었어요 (파일 ${Object.keys(files).length}개)`);
for (const r of Object.keys(files)) console.log('  ' + r);
