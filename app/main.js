// 뿌뿌_방송도우미 앱 (Electron)
// - 안에서 뽑기판 서버(board/server.js)를 켜고, 관리 화면을 앱 창으로 보여 줌
// - 창을 닫아도 오른쪽 아래 알림 영역(트레이)에서 계속 돌아감
// - GitHub Releases 에 새 버전이 올라오면 받아 두었다가, 앱을 완전히 끌 때 설치
const { app, BrowserWindow, Tray, Menu, shell, dialog, clipboard, nativeImage, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');

let autoUpdater = null;
try { ({ autoUpdater } = require('electron-updater')); } catch {}

const PORT = 7777;
const HOME_URL = `http://127.0.0.1:${PORT}/`;
const OVERLAY_URL = `http://127.0.0.1:${PORT}/overlay`;
const ICON = path.join(__dirname, 'build', 'icon.png');
const TRAY_ICON = path.join(__dirname, 'build', 'tray.png');
const LOGIN_ARGS = ['--hidden'];
const startHidden = process.argv.includes('--hidden');

let win = null, tray = null, quitting = false, updateReady = null, installing = false, dataDir = '';

// 기록 폴더는 예전 이름('빵부기 뽑기판') 그대로 씀. 앱 이름을 바꿔도 경품·뽑기권·명단이 사라지지 않게 (바꾸지 말 것)
app.setPath('userData', process.env.PPOPGI_USER_DIR || path.join(app.getPath('appData'), '빵부기 뽑기판'));
app.setAppUserModelId('com.bbangbbang6666.ppopgiboard');

// ---- 기록 남기기 (문제가 생겼을 때 보려고) ----
function log(...a) {
  try { fs.appendFileSync(path.join(dataDir || app.getPath('userData'), 'app.log'), new Date().toISOString() + ' ' + a.join(' ') + '\n'); } catch {}
}
process.on('uncaughtException', (e) => { log('오류', e && e.stack || e); });

// ---- 설정 (처음 한 번 안내 등) ----
function readPrefs() { try { return JSON.parse(fs.readFileSync(path.join(dataDir, 'app.json'), 'utf8')); } catch { return {}; } }
function writePrefs(p) { try { fs.writeFileSync(path.join(dataDir, 'app.json'), JSON.stringify(p)); } catch {} }

// ---- 예전 폴더판(시작.bat)의 기록 가져오기: 처음 켤 때 한 번 ----
function importOldState() {
  const target = path.join(dataDir, 'state.json');
  if (fs.existsSync(target)) return null;
  const home = os.homedir();
  const bases = process.env.PPOPGI_IMPORT_BASES
    ? process.env.PPOPGI_IMPORT_BASES.split(';')
    : [path.join(home, 'Desktop'), path.join(home, 'OneDrive', 'Desktop'), path.join(home, 'OneDrive', '바탕 화면'),
       path.join(home, 'Downloads'), path.join(home, 'Documents'), path.join(home, 'OneDrive', 'Documents')];
  const names = ['뽑기판', path.join('빵부기뽑기판', '뽑기판'), '빵부기뽑기판'];
  let best = null;
  for (const b of bases) for (const n of names) {
    const f = path.join(b, n, 'state.json');
    try { const st = fs.statSync(f); if (!best || st.mtimeMs > best.t) best = { f, t: st.mtimeMs }; } catch {}
  }
  if (!best) return null;
  try { JSON.parse(fs.readFileSync(best.f, 'utf8')); fs.copyFileSync(best.f, target); log('예전 기록 가져옴', best.f); return best.f; }
  catch (e) { log('예전 기록 못 가져옴', best.f, e.message); return null; }
}

function notify(title, body) {
  try { if (Notification.isSupported()) new Notification({ title, body, icon: ICON }).show(); } catch {}
}

// ---- 관리 화면 창 ----
function showWindow() {
  if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); return; }
  win = new BrowserWindow({
    width: 1320, height: 900, minWidth: 900, minHeight: 600,
    title: '뿌뿌_방송도우미', icon: ICON, backgroundColor: '#fdf3ea', show: false, autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false }
  });
  win.removeMenu();
  win.loadURL(HOME_URL);
  win.once('ready-to-show', () => win.show());
  if (process.env.PPOPGI_SHOT) {   // 만드는 사람 확인용: 창 화면을 그림으로 저장
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      try { fs.writeFileSync(process.env.PPOPGI_SHOT, (await win.webContents.capturePage()).toPNG()); log('화면 저장', process.env.PPOPGI_SHOT); } catch (e) { log('화면 저장 실패', e.message); }
    }, 2500));
  }
  // 바깥 주소는 앱 안에서 열지 않고 인터넷 브라우저로
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(HOME_URL)) { e.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
  });
  win.on('close', (e) => {
    if (quitting) return;
    e.preventDefault(); win.hide();
    const p = readPrefs();
    if (!p.trayHintShown) {
      notify('뿌뿌_방송도우미는 계속 켜져 있어요', '오른쪽 아래 알림 영역의 빵부기 아이콘에서 다시 열거나 완전히 끌 수 있어요.');
      p.trayHintShown = true; writePrefs(p);
    }
  });
  win.on('closed', () => { win = null; });
}

// ---- 트레이 (오른쪽 아래 알림 영역) ----
function loginOn() { try { return app.getLoginItemSettings({ args: LOGIN_ARGS }).openAtLogin; } catch { return false; } }
function refreshMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: '관리 화면 열기', click: showWindow },
    { label: '방송 화면 주소 복사', click: () => { clipboard.writeText(OVERLAY_URL); notify('방송 화면 주소를 복사했어요', OVERLAY_URL + '\n프릭샷플러스 브라우저 소스에 붙여 넣으세요.'); } },
    { type: 'separator' },
    { label: 'Windows 켤 때 같이 켜기', type: 'checkbox', checked: loginOn(),
      click: (mi) => { app.setLoginItemSettings({ openAtLogin: mi.checked, args: LOGIN_ARGS }); refreshMenu(); } },
    ...(updateReady ? [{ label: `${updateReady}으로 업데이트`, click: installUpdate }] : []),
    { type: 'separator' },
    { label: `뿌뿌_방송도우미 v${app.getVersion()}`, enabled: false },
    { label: '완전히 끄기', click: () => { quitting = true; app.quit(); } }
  ]));
}
function createTray() {
  tray = new Tray(nativeImage.createFromPath(TRAY_ICON));
  tray.setToolTip('뿌뿌_방송도우미 (켜져 있음)');
  tray.on('click', showWindow);
  refreshMenu();
}

// ---- 자동 업데이트 (GitHub Releases) ----
function plainNotes(n) {
  if (!n) return '';
  const t = (Array.isArray(n) ? n.map(x => x.note || '').join(' ') : String(n)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return t.length > 60 ? t.slice(0, 60) + '…' : t;
}
const dayOf = (info) => { const d = new Date(info.releaseDate || NaN); return isNaN(d) ? '' : d.toLocaleDateString('sv-SE'); };   // 2026-12-27
const dayName = (info) => { const d = dayOf(info); return d ? d.slice(2).replace(/-/g, '.') + ' 버전' : 'v' + info.version + ' 버전'; };   // 26.12.27 버전
function installUpdate() {   // 관리 화면 '업데이트' 버튼 · 트레이 메뉴에서. 설치가 끝나면 앱이 다시 켜짐
  if (!updateReady) return global.ppopgiHost.setUp({ step: 'fail', text: '아직 새 버전을 다 받지 못했어요.' });
  installing = true; quitting = true;
  log('업데이트 설치', updateReady);
  autoUpdater.quitAndInstall(true, true);
}
// 이 버전으로 언제 바뀌었는지 (설치가 끝나면 앱이 바로 켜지므로, 이 버전으로 처음 켠 때를 적음)
function updatedAt() {
  const p = readPrefs();
  if (p.ver !== app.getVersion()) { p.ver = app.getVersion(); p.verAt = Date.now(); writePrefs(p); }
  return p.verAt || 0;
}
function setupUpdater() {
  if (!autoUpdater || !app.isPackaged) return;
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  let told = '', lastCheck = 0;
  autoUpdater.on('update-available', (info) => {
    if (!updateReady) global.ppopgiHost.setNewer({ version: 'v' + info.version, date: dayOf(info), note: plainNotes(info.releaseNotes), ready: false });
  });
  autoUpdater.on('update-downloaded', (info) => {
    updateReady = dayName(info); refreshMenu();
    global.ppopgiHost.setNewer({
      version: 'v' + info.version, date: dayOf(info), note: plainNotes(info.releaseNotes), ready: true });
    if (told === info.version) return;   // 확인할 때마다 다시 불리므로 알림은 버전마다 한 번만
    told = info.version;
    notify('새 버전을 받아 두었어요', `${dayName(info)} — 관리 화면 맨 위 '업데이트' 버튼을 누르면 바뀌어요. 방송 중에는 그대로 써도 돼요.`);
    log('업데이트 받음', info.version);
  });
  autoUpdater.on('error', (e) => {
    log('업데이트 확인 실패', e && e.message);
    if (installing) {
      installing = false; quitting = false;
      global.ppopgiHost.setUp({ step: 'fail', text: '설치하지 못했어요. 앱을 완전히 껐다가 다시 켜 주세요.' });
    }
  });
  // 언제 확인할지는 board/server.js 가 정함 (켠 뒤 5초, 10분마다, 버튼을 누를 때). 실패는 위 'error' 에서 기록
  global.ppopgiHost.checkUpdate = async () => {
    if (updateReady && Date.now() - lastCheck < 55 * 60 * 1000) return false;   // 이미 받아 뒀으면 1시간에 한 번만 (큰 설치 파일을 또 검사하지 않게)
    const r = await autoUpdater.checkForUpdates();
    lastCheck = Date.now();
    if (r && r.downloadPromise) r.downloadPromise.catch(() => {});        // 받다가 끊기면 다음 확인 때 다시 받음
  };
}

// ---- 시작 ----
function start() {
  dataDir = process.env.PPOPGI_DATA_DIR || path.join(app.getPath('userData'), 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  const imported = importOldState();
  global.ppopgiHost = {
    version: app.getVersion(),
    dataDir,
    updatedAt: updatedAt(),
    installUpdate,
    setNewer: () => {},
    setUp: () => {},
    onReady: () => {
      log('켜짐', 'v' + app.getVersion());
      createTray();
      if (!startHidden) showWindow();
      if (imported) notify('예전 뽑기판 기록을 가져왔어요', '방송국 아이디·경품·뽑기권이 그대로 들어 있어요.');
      setupUpdater();
    },
    onServerError: (e) => {
      log('서버 오류', e.code, e.message);
      const busy = e.code === 'EADDRINUSE';
      dialog.showMessageBoxSync({
        type: 'warning', title: '뿌뿌_방송도우미', icon: ICON,
        message: busy ? '뿌뿌_방송도우미가 이미 켜져 있어요.' : '뿌뿌_방송도우미를 켜지 못했어요.',
        detail: busy
          ? '예전 방식(시작.bat 검은 창)이 켜져 있으면, 그 검은 창을 닫고 다시 켜 주세요.\n(다른 프로그램이 7777번 자리를 쓰고 있어요)'
          : String(e.message)
      });
      quitting = true; app.quit();
    }
  };
  require('./board/server.js');
}

if (!app.requestSingleInstanceLock()) {
  app.quit();   // 이미 켜져 있으면 그 창을 앞으로
} else {
  app.on('second-instance', () => showWindow());
  app.on('window-all-closed', () => {});   // 창을 닫아도 트레이에서 계속
  app.on('before-quit', () => { quitting = true; });
  app.whenReady().then(start);
}
