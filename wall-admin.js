// 관리 화면의 '풍벽지' 칸 (control.html 에서 불러 씀. $, api, say 는 control.html 에 있음)
(() => {
const WALL = location.origin + '/wall';
$('wallMain').innerHTML = `
  <div class="col">
    <section>
      <h2>풍벽지 미리 보기</h2>
      <iframe id="wpv" title="풍벽지 미리 보기"></iframe>
      <div class="row" style="margin-top:10px">
        <button id="wundo">되돌리기</button>
        <button id="wauto">자동 정렬</button>
        <button id="wshow">방송에서 숨기기</button>
        <button class="danger" id="wclear">모두 비우기</button>
      </div>
      <p class="hint">카드를 <b>끌면</b> 원하는 곳으로 옮겨지고 방송 화면도 바로 바뀝니다. 카드에 마우스를 올리면 지우는 버튼이 나옵니다.<br>
        '자동 정렬'을 누르면 손으로 옮긴 카드가 제자리로 돌아갑니다.</p>
      <div class="msg" id="wmsg"></div>
    </section>
    <section>
      <h2>방송에 넣기</h2>
      <div class="row"><code id="wurl" style="font-size:17px"></code><button id="wcopy">복사</button></div>
      <p class="hint">프릭샷플러스에 '웹 페이지' 소스를 하나 더 만들고 이 주소를 넣으세요. 크기는 <b>가로 1920, 세로 1080</b>으로 하고 화면에 꽉 채우면 됩니다. 배경은 투명합니다.</p>
    </section>
    <section>
      <h2>카드 직접 추가</h2>
      <div class="row">
        <input id="wnick" placeholder="닉네임" style="width:160px" list="wnames">
        <label><input id="wcount" type="number" min="1" value="22" style="width:90px"> 개</label>
        <label class="chk"><input type="checkbox" id="wmis"> 도전미션</label>
        <button id="wadd">카드 추가</button>
      </div>
      <p class="hint">놓친 후원을 넣거나 방송 전에 모양을 볼 때 쓰세요. 여기서 추가한 카드로는 뽑기권이 생기지 않습니다.</p>
      <div class="msg" id="wmsg2"></div>
    </section>
  </div>
  <div class="col">
    <section>
      <h2>카드 그림 <span id="wsaved" style="font-size:15px;color:var(--ok)"></span></h2>
      <div id="wdrop" tabindex="0" role="button">그림을 여기에 끌어다 놓거나 눌러서 고르세요</div>
      <input type="file" id="wfile" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
      <p class="hint">위플랩에 올린 <b>원본 그림</b>이 가장 선명합니다. 위플랩 '후원 관리'에서 저장한 카드를 넣으면 개수를 읽고 이름표를 잘라 냅니다.<br>
        등록하지 않은 개수는 SOOP 그림이 나옵니다. 위플랩에서 그림을 바꾸면 여기에도 다시 넣어 주세요.</p>
      <div class="msg" id="wmsg3" role="status"></div>
      <div id="wrules"></div>
    </section>
    <section>
      <h2>모양 설정</h2>
      <div class="wset">
        <label>쌓는 자리 <select id="wcorner"><option value="lb">왼쪽 아래</option><option value="rb">오른쪽 아래</option><option value="lt">왼쪽 위</option><option value="rt">오른쪽 위</option></select></label>
        <label>카드 크기 <input id="wsize" type="range" min="40" max="250" step="5"><output></output></label>
        <label>최대 높이 <input id="wmaxH" type="range" min="20" max="100" step="5"><output></output></label>
        <label>최대 너비 <input id="wmaxW" type="range" min="10" max="100" step="5"><output></output></label>
        <label><span>한 사람 이름표 <input id="wrows" type="number" min="1" max="30" style="width:75px"> 줄까지 (넘으면 ×15처럼 묶기)</span></label>
        <label><span>별풍선 <input id="wmin" type="number" min="1" style="width:90px"> 개 이상만 보이기</span></label>
      </div>
      <p class="hint">자리가 모자라면 긴 더미부터 저절로 묶이고, 그래도 모자라면 카드가 작아집니다.</p>
      <div class="msg" id="wmsg4"></div>
    </section>
    <section>
      <h2>카드 목록 <span id="wtotal" style="font-size:15px;color:var(--sub)"></span></h2>
      <ul class="log" id="wlist"></ul>
    </section>
  </div>
  <datalist id="wnames"></datalist>`;

let wall = null;
const call = (name, body, box = 'wmsg') => { say(box); return api('/api/wall/' + name, body).catch(e => say(box, e.message)); };

$('wurl').textContent = WALL;
$('wcopy').onclick = async () => { try { await navigator.clipboard.writeText(WALL); $('wcopy').textContent = '복사됨!'; setTimeout(() => $('wcopy').textContent = '복사', 1500); } catch {} };
$('wundo').onclick = () => call('undo');
$('wauto').onclick = () => call('unpin');
$('wshow').onclick = () => wall && call('cfg', {show: !wall.cfg.show});
$('wclear').onclick = () => { if (wall && confirm(`카드 ${wall.cards.length}장을 모두 비울까요?\n\n잘못 눌렀으면 '되돌리기'로 살릴 수 있어요.`)) call('clear'); };
$('wadd').onclick = () => call('add', {nick: $('wnick').value, count: $('wcount').value, mission: $('wmis').checked}, 'wmsg2');

// ---- 모양 설정 ----
const NUM = ['size', 'maxH', 'maxW', 'rows', 'min'];
const timers = {};
for (const k of NUM){
  const el = $('w' + k), out = el.parentElement.querySelector('output');
  el.oninput = () => {
    if (out) out.textContent = el.value + '%';
    clearTimeout(timers[k]);
    timers[k] = setTimeout(() => { timers[k] = 0; if (Number(el.value) > 0) call('cfg', {[k]: Number(el.value)}, 'wmsg4'); }, el.type === 'range' ? 80 : 500);
  };
}
$('wcorner').onchange = () => call('cfg', {corner: $('wcorner').value}, 'wmsg4');

// ---- 그림 올리기 ----
// 위플랩이 저장한 카드 이름: donation_아이디_개수_날짜시각.png
function readName(name){
  const w = /^donation_.*_(\d{1,8})_\d{14}/.exec(name);
  if (w) return {min: Number(w[1]), card: true};
  const r = /^(\d{1,7})\s*[~\-]\s*(\d{1,7})(?!\d)/.exec(name);
  if (r && Number(r[1]) && Number(r[2]) >= Number(r[1])) return {min: Number(r[1]), max: Number(r[2])};
  const n = /^(\d{1,7})(?!\d)/.exec(name);
  return {min: n ? Number(n[1]) : 0};
}
// 위플랩 카드 아래쪽의 흰 이름표를 찾아서 그 위의 그림만 남김
async function cutLabel(file){
  const bmp = await createImageBitmap(file), W = bmp.width, H = bmp.height;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(bmp, 0, 0);
  const d = g.getImageData(0, 0, W, H).data;
  const white = y => {   // 글자가 없는 양쪽 끝만 봄
    let n = 0, ok = 0;
    for (const [a, b] of [[.05, .12], [.88, .95]]) for (let x = Math.floor(W * a); x < W * b; x++){
      const i = (y * W + x) * 4; n++;
      if (d[i + 3] > 200 && d[i] > 232 && d[i + 1] > 232 && d[i + 2] > 232) ok++;
    }
    return ok / n > .9;
  };
  let y = H - 1; while (y > H * .85 && !white(y)) y--;
  const bottom = y; while (y >= 0 && white(y)) y--;
  const cut = y + 1, part = (bottom - y) / H;
  if (part < .12 || part > .5) return null;            // 이름표처럼 생긴 곳이 없음
  const o = document.createElement('canvas'); o.width = W; o.height = cut;
  o.getContext('2d').drawImage(c, 0, 0);
  return new Promise(r => o.toBlob(r, 'image/png'));
}
async function upload(files){
  const list = [...files]; if (!list.length) return;
  say('wmsg3'); $('wsaved').textContent = '올리는 중…';
  const done = [], bad = [], ask = [], uncut = [];
  for (const f of list){
    try {
      if (f.size > 10 * 1024 * 1024) throw new Error('10MB보다 커요');
      const n = readName(f.name); let body = f;
      if (n.card){ const cutted = await cutLabel(f).catch(() => null); if (cutted) body = cutted; else uncut.push(f.name); }
      const q = new URLSearchParams({min: n.min || '', max: n.max || ''});
      const r = await fetch('/api/wall/image?' + q, {method: 'POST', headers: {'Content-Type': 'application/octet-stream'}, body});
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || '올리지 못했어요');
      done.push(n.min ? `${n.min}${n.max ? '~' + n.max : ''}개` : f.name);
      if (!n.min) ask.push(f.name);
    } catch (e) { bad.push(`${f.name}: ${e.message}`); }
  }
  $('wsaved').textContent = done.length ? `✓ ${done.length}개 넣었어요` : '';
  const t = [];
  if (ask.length) t.push(`개수를 알 수 없는 그림이 ${ask.length}개 있어요. 아래 노란 칸에 개수를 적어 주세요.`);
  if (uncut.length) t.push(`이름표를 찾지 못해 그대로 넣은 그림: ${uncut.join(', ')}`);
  if (bad.length) t.push('못 넣은 그림 — ' + bad.join(' / '));
  say('wmsg3', t.join(' '));
}
const drop = $('wdrop');
drop.onclick = () => $('wfile').click();
drop.onkeydown = e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); $('wfile').click(); } };
$('wfile').onchange = () => { const f = [...$('wfile').files]; $('wfile').value = ''; upload(f); };
for (const t of ['dragenter', 'dragover']) drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); });
for (const t of ['dragleave', 'drop']) drop.addEventListener(t, () => drop.classList.remove('over'));
drop.addEventListener('drop', e => { e.preventDefault(); upload(e.dataTransfer.files); });
// 칸 밖에 잘못 놓아도 화면이 그림으로 바뀌지 않게
for (const t of ['dragover', 'drop']) addEventListener(t, e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });

let ruleSig = '';
function renderRules(){
  const box = $('wrules'), sig = JSON.stringify(wall.rules);
  if (sig === ruleSig || box.contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return;
  ruleSig = sig; box.textContent = '';
  if (!wall.rules.length){ box.innerHTML = '<p class="hint">아직 등록한 그림이 없습니다. 지금은 모두 SOOP 그림으로 나옵니다.</p>'; return; }
  for (const r of [...wall.rules].sort((a, b) => (!!a.min - !!b.min) || (!!b.who - !!a.who) || a.min - b.min)){
    const d = document.createElement('div'); d.className = 'wrule' + (r.min || r.who ? '' : ' need');
    d.innerHTML = `<img alt=""><div class="row"><input class="a" type="number" min="1" placeholder="개수" aria-label="개수"><span>~</span><input class="b" type="number" min="1" placeholder="같음" aria-label="여기까지"><span>개</span>
      <input class="w" maxlength="30" placeholder="모든 시청자" list="wnames" aria-label="이 시청자에게만"></div><button aria-label="그림 지우기" title="그림 지우기">✕</button>`;
    d.querySelector('img').src = '/wall/img/' + r.file;
    const [a, b, w] = ['.a', '.b', '.w'].map(q => d.querySelector(q));
    a.value = r.min || ''; b.value = r.max > r.min ? r.max : ''; w.value = r.who || '';
    for (const i of [a, b, w]){
      i.onchange = () => call('rule', {id: r.id, min: a.value, max: b.value, who: w.value}, 'wmsg3');
      i.onblur = () => setTimeout(renderRules, 200);
      i.onkeydown = e => { if (e.key === 'Enter') i.blur(); };
    }
    d.querySelector('button').onclick = () => { if (confirm('이 그림을 지울까요? 지운 그림은 되돌릴 수 없어요.')) call('delrule', {id: r.id}, 'wmsg3'); };
    box.appendChild(d);
  }
}

function render(){
  const c = wall.cfg;
  $('wundo').disabled = !wall.canUndo;
  $('wauto').disabled = !Object.keys(wall.pins).length;
  $('wclear').disabled = !wall.cards.length;
  $('wshow').textContent = c.show ? '방송에서 숨기기' : '방송에 다시 보이기';
  for (const k of NUM){
    const el = $('w' + k); if (timers[k] || document.activeElement === el && el.type === 'number') continue;
    el.value = c[k]; const o = el.parentElement.querySelector('output'); if (o) o.textContent = c[k] + '%';
  }
  $('wcorner').value = c.corner;
  renderRules();
  const sum = wall.cards.reduce((s, x) => s + x.count, 0);
  $('wtotal').textContent = wall.cards.length ? `${wall.cards.length}장, 별풍선 ${sum.toLocaleString()}개` : '';
  const ul = $('wlist'), top = ul.scrollTop; ul.textContent = '';
  if (!wall.cards.length) ul.innerHTML = '<li style="color:var(--sub)">아직 카드가 없습니다.</li>';
  for (const x of [...wall.cards].reverse()){
    const li = document.createElement('li');
    li.innerHTML = '<span class="t"></span><span style="flex:1;min-width:0;overflow-wrap:anywhere"></span><button style="padding:2px 9px;font-size:15px">지우기</button>';
    li.children[0].textContent = new Date(x.t).toTimeString().slice(0, 5);
    li.children[1].textContent = `${x.nick} · ${x.mission ? '도전미션 ' : ''}별풍선 ${x.count.toLocaleString()}개`;
    li.children[2].onclick = () => call('del', {id: x.id});
    ul.appendChild(li);
  }
  ul.scrollTop = top;
  const names = [...new Set(wall.cards.map(x => x.nick))].slice(-80).join('\n');
  if ($('wnames').dataset.v !== names){
    $('wnames').dataset.v = names; $('wnames').textContent = '';
    for (const n of names.split('\n')) if (n){ const o = document.createElement('option'); o.value = n; $('wnames').appendChild(o); }
  }
}
window.renderWall = w => { wall = w; render(); };
})();
