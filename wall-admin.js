// 관리 화면의 '풍벽지' 칸 (control.html 에서 불러 씀. $, api, say 는 control.html 에 있음)
(() => {
const WALL = location.origin + '/wall';
$('wallMain').innerHTML = `
  <div class="col cs">
    <section>
      <h2>풍벽지 미리 보기</h2>
      <iframe id="wpv" title="풍벽지 미리 보기"></iframe>
      <div class="fields">
        <label class="fld"><span class="lab">정렬 순서</span><span class="ctl"><select id="wsort"><option value="time">들어온 순</option><option value="up">개수 적은 순 (1, 2, 3…)</option><option value="down">개수 많은 순</option></select></span></label>
      </div>
      <div class="row">
        <button id="wundo">되돌리기</button>
        <button id="wauto">옮긴 카드 제자리로</button>
        <button id="wshow">방송에서 숨기기</button>
        <button class="danger" id="wclear">모두 비우기</button>
      </div>
      <p class="hint">카드를 끌어 <b>다른 카드의 왼쪽·오른쪽·위·아래에 놓으면</b> 놓은 쪽에 착 붙어서 한 그룹이 됩니다. 빈 곳에 놓으면 그 자리로 옮겨집니다.</p>
      <details class="help"><summary>자세히</summary><ul>
        <li>카드에 마우스를 올리면 떼는 버튼이 나옵니다.</li>
        <li>그룹의 파란 손잡이를 끌면 그룹이 한꺼번에 움직입니다. <b>그룹 풀기</b>를 누르면 모두 풀려서 제자리로 돌아갑니다.</li>
        <li>그룹 안의 카드도 끌어서 자리를 바꿀 수 있습니다. 멀리 끌면 그 카드만 빠집니다.</li>
        <li>그룹 손잡이의 <b>순서대로</b>를 누르면 그 그룹만 1, 2, 3… 순서로 다시 줄을 섭니다.</li>
        <li>묶지 않고 다른 카드 옆에 두려면 <b>Shift</b> 키를 누른 채 놓으세요.</li>
        <li>'옮긴 카드 제자리로'를 누르면 손으로 옮긴 카드와 그룹이 제자리로 돌아갑니다. 그룹은 풀리지 않습니다.</li>
      </ul></details>
      <div class="msg" id="wmsg"></div>
    </section>
  </div>
  <div class="col ca">
    <section>
      <h2>방송에 넣기</h2>
      <div class="row"><code id="wurl"></code><button id="wcopy">복사</button></div>
      <p class="hint">프릭샷플러스에 '웹 페이지' 소스를 하나 더 만들고 이 주소를 넣으세요. 크기는 <b class="nb">가로 1920, 세로 1080</b>으로 하고 화면에 꽉 채우면 됩니다. 배경은 투명합니다.</p>
    </section>
    <section>
      <h2>들어온 후원 <span id="wtotal"></span></h2>
      <p class="hint">후원이 오면 닉네임과 풍선 그림이 저절로 벽지에 붙습니다. <b>떼기</b>를 눌러도 여기에는 남아 있어서 다시 붙일 수 있습니다.</p>
      <ul class="log" id="wlist"></ul>
      <div class="msg" id="wmsg2" role="status"></div>
    </section>
  </div>
  <div class="col cc">
    <section>
      <h2>위플랩 그림 등록 <span id="wsaved" class="ok"></span></h2>
      <div id="wdrop" tabindex="0" role="button">그림을 여기에 끌어다 놓거나 눌러서 고르세요</div>
      <input type="file" id="wfile" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
      <p class="hint">위플랩에 올린 <b>원본 그림</b>이 가장 선명합니다.</p>
      <details class="help"><summary>자세히</summary><ul>
        <li>위플랩 '후원 관리'에서 저장한 카드를 넣으면 개수를 읽고 이름표를 잘라 냅니다.</li>
        <li>등록하지 않은 개수는 SOOP 시그니처나 일반 풍선 그림이 저절로 나옵니다.</li>
        <li>위플랩에서 그림을 바꾸면 여기에도 다시 넣어 주세요.</li>
      </ul></details>
      <div class="msg" id="wmsg3" role="status"></div>
      <div id="wrules"></div>
    </section>
    <section>
      <h2>모양 설정</h2>
      <div class="wset">
        <label class="fld"><span class="lab">쌓는 자리</span><span class="ctl"><select id="wcorner"><option value="lb">왼쪽 아래</option><option value="rb">오른쪽 아래</option><option value="lt">왼쪽 위</option><option value="rt">오른쪽 위</option></select></span></label>
        <label class="fld"><span class="lab">카드 크기</span><span class="ctl"><input id="wsize" type="range" min="40" max="250" step="5"><output></output></span></label>
        <label class="fld"><span class="lab">최대 높이</span><span class="ctl"><input id="wmaxH" type="range" min="20" max="100" step="5"><output></output></span></label>
        <label class="fld"><span class="lab">최대 너비</span><span class="ctl"><input id="wmaxW" type="range" min="10" max="100" step="5"><output></output></span></label>
        <label class="fld"><span class="lab">한 사람 이름표</span><span class="ctl"><input id="wrows" class="num" type="number" min="1" max="30"> 줄까지</span></label>
        <label class="fld"><span class="lab">별풍선</span><span class="ctl"><input id="wmin" class="num" type="number" min="1"> 개 이상만 보이기</span></label>
      </div>
      <p class="hint">이름표가 정한 줄을 넘으면 ×15처럼 묶입니다. 자리가 모자라면 긴 더미부터 저절로 묶이고, 그래도 모자라면 카드가 작아집니다.</p>
      <div class="msg" id="wmsg4"></div>
    </section>
    <section>
      <h2>내 SOOP 풍선 <span id="wsinfo"></span></h2>
      <p class="hint">후원이 오면 아래 그림이 저절로 붙습니다. 그림을 누르면 <b>시험용 카드</b>가 한 장 붙어서 방송 전에 모양을 볼 수 있습니다.</p>
      <div class="row"><button id="wsload">목록 다시 불러오기</button></div>
      <div class="msg" id="wmsg5" role="status"></div>
      <div id="wsoop"></div>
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
$('wclear').onclick = () => { if (wall && confirm(`들어온 후원 ${wall.cards.length + wall.off.length}개를 벽지와 목록에서 모두 비울까요?\n\n잘못 눌렀으면 '되돌리기'로 살릴 수 있어요.`)) call('clear'); };
$('wsload').onclick = () => call('soop', {}, 'wmsg5');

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
$('wsort').onchange = () => call('cfg', {sort: $('wsort').value});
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
  $('wauto').disabled = !Object.keys(wall.pins).length && !wall.groups.some(g => g.x !== undefined);
  $('wsort').value = c.sort;
  const all = [...wall.cards.map(x => ({...x, on: true})), ...wall.off].sort((a, b) => b.id - a.id);
  $('wclear').disabled = !all.length;
  $('wshow').textContent = c.show ? '방송에서 숨기기' : '방송에 다시 보이기';
  for (const k of NUM){
    const el = $('w' + k); if (timers[k] || document.activeElement === el && el.type === 'number') continue;
    el.value = c[k]; const o = el.parentElement.querySelector('output'); if (o) o.textContent = c[k] + '%';
  }
  $('wcorner').value = c.corner;
  renderRules();
  const sum = wall.cards.reduce((s, x) => s + x.count, 0);
  $('wtotal').textContent = all.length ? `벽지에 ${wall.cards.length}장, 별풍선 ${sum.toLocaleString()}개` : '';
  const ul = $('wlist'), top = ul.scrollTop; ul.textContent = '';
  if (!all.length) ul.innerHTML = '<li class="none">아직 들어온 후원이 없습니다.</li>';
  for (const x of all){
    const li = document.createElement('li'); if (!x.on) li.className = 'off';
    li.innerHTML = '<span class="t"></span><img alt="" loading="lazy"><span class="tx"></span><button></button>';
    const [t, im, tx, b] = li.children;
    t.textContent = new Date(x.t).toTimeString().slice(0, 5);
    im.src = x.src;
    tx.textContent = `${x.nick} · ${x.mission ? '도전미션 ' : ''}별풍선 ${x.count.toLocaleString()}개`;
    b.textContent = x.on ? '떼기' : '다시 붙이기';
    b.onclick = () => call(x.on ? 'off' : 'on', {id: x.id}, 'wmsg2');
    ul.appendChild(li);
  }
  ul.scrollTop = top;
  const names = [...new Set(all.map(x => x.nick))].slice(-80).join('\n');
  if ($('wnames').dataset.v !== names){
    $('wnames').dataset.v = names; $('wnames').textContent = '';
    for (const n of names.split('\n')) if (n){ const o = document.createElement('option'); o.value = n; $('wnames').appendChild(o); }
  }
}
// ---- 내 SOOP 풍선 (시그니처 → 종류별 → 기본) ----
const STEPS = [[5, '1~9개'], [30, '10~49개'], [70, '50~99개'], [300, '100~499개'], [700, '500~999개'], [2000, '1,000개 이상']];   // 그림이 따로 없는 개수에 나오는 기본 풍선
let soopSig = '';
function balloons(list){
  const g = document.createElement('div'); g.className = 'bgrid';
  for (const x of list){
    const b = document.createElement('button'), im = document.createElement('img');
    im.loading = 'lazy'; im.alt = ''; im.src = `/wall/soop/${encodeURIComponent(x.file)}?c=${x.n}${x.v ? '&v=' + encodeURIComponent(x.v) : ''}`;
    b.append(im, x.name || x.n.toLocaleString() + '개'); b.title = '눌러서 시험용 카드 붙이기';
    b.onclick = () => call('test', {file: x.file, n: x.n}, 'wmsg5');
    g.appendChild(b);
  }
  return g;
}
window.renderWallSoop = s => {
  $('wsinfo').textContent = s.loading ? '불러오는 중…' : s.t ? `${s.id} · 시그니처 ${s.sig.length}개` : '';
  $('wsload').disabled = s.loading;
  if (s.err) say('wmsg5', s.err); else if (!s.loading) say('wmsg5');
  const sig = JSON.stringify([s.id, s.sig, s.groups]);
  if (sig === soopSig || s.loading && !s.t) return; soopSig = sig;
  const box = $('wsoop'); box.textContent = '';
  const head = t => { const h = document.createElement('h3'); h.textContent = t; box.appendChild(h); };
  const hint = t => { const p = document.createElement('p'); p.className = 'hint'; p.textContent = t; box.appendChild(p); };
  if (!s.id) hint("'뽑기판' 화면에서 방송국 아이디를 넣고 연결하면 내 시그니처 풍선이 여기에 나옵니다.");
  else if (s.t){
    head('시그니처 풍선');
    if (s.sig.length) box.appendChild(balloons(s.sig)); else hint('SOOP에 등록한 시그니처 풍선이 없습니다.');
  }
  for (const [name, list] of [...s.groups.map(g => [g.name, g.items]), ['그 밖의 개수 (기본 풍선)', STEPS.map(([n, name]) => ({n, name, file: 'ba'}))]]){
    const d = document.createElement('details'), m = document.createElement('summary');
    m.textContent = `${name} ${list.length}개`; d.append(m, balloons(list)); box.appendChild(d);
  }
};
window.renderWall = w => { wall = w; render(); };
})();
