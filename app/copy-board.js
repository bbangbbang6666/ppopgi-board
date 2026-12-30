// 앱을 만들기 전에 뽑기판 파일(바깥 폴더)을 app/board 로 복사
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, '..');
const dst = path.join(__dirname, 'board');
fs.rmSync(dst, { recursive: true, force: true });
fs.mkdirSync(dst, { recursive: true });
for (const f of ['server.js', 'soop.js', 'overlay.html', 'control.html', 'admin.css', 'wall.js', 'wall.html', 'wall-admin.js', 'catch.js', 'catch.html', 'catch-admin.js']) fs.copyFileSync(path.join(src, f), path.join(dst, f));
fs.cpSync(path.join(src, 'assets'), path.join(dst, 'assets'), { recursive: true });
// 관리 화면에 보여 줄 '나온 날·바뀐 점' (판 목록에서 가져옴)
const { date, note } = JSON.parse(fs.readFileSync(path.join(src, 'manifest.json'), 'utf8'));
fs.writeFileSync(path.join(dst, 'about.json'), JSON.stringify({ date, note }));
console.log('뽑기판 파일을 app/board 로 복사했어요');
