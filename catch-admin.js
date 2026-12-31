// 관리 화면의 '캐치캐치' 칸 (control.html 에서 불러 씀. $, api, say 는 control.html 에 있음)
(() => {
const URL_ = location.origin + '/catch';
$('catchMain').innerHTML = `
  <div class="col ca">
    <section>
      <h2>캐치캐치 <span id="cstate" class="cst"></span></h2>
      <div class="wset">
        <label class="fld"><span class="lab">모을 채팅</span><span class="ctl"><input id="cword" class="grow" maxlength="20" placeholder="예: !참여"></span></label>
        <label class="chk"><input type="checkbox" id="ccontains"> 이 글자가 들어 있기만 해도 모으기</label>
        <label class="fld"><span class="lab">최대 인원</span><span class="ctl"><input id="cmax" class="w130" type="number" min="1" max="10000" placeholder="제한 없음"> 명 <small>다 차면 저절로 마감</small></span></label>
        <div class="fld"><span class="lab">제한 시간</span><span class="ctl"><input id="clm" class="tmr" type="number" min="0" max="180" placeholder="0" aria-label="제한 시간 분"> 분 <input id="cls" class="tmr" type="number" min="0" max="59" placeholder="0" aria-label="제한 시간 초"> 초 <small>0이면 제한 없음</small></span></div>
      </div>
      <div class="row">
        <button class="main" id="cgo">모으기 시작</button>
        <button id="cshow">방송에서 숨기기</button>
        <b id="cleftt" class="cst"></b>
      </div>
      <p class="hint">채팅이 정한 글자와 똑같을 때만 모읍니다. 한 사람은 여러 번 쳐도 한 번만 들어갑니다. 앞뒤 빈칸과 영어 대문자·소문자는 따지지 않습니다.</p>
      <p class="hint" id="clink"></p>
      <div class="msg" id="cmsg" role="status"></div>
    </section>
    <section>
      <h2>추첨</h2>
      <ul class="log" id="cprizes"></ul>
      <div class="row">
        <button id="cpadd">상품 추가</button>
        <button class="main" id="cdrawall">모두 이어서 추첨</button>
      </div>
      <div class="row" id="cplain">
        <label class="chk"><input id="cn" class="num" type="number" min="1" max="50" value="1"> 명 뽑기</label>
        <button class="main" id="cdraw">추첨하기</button>
        <span class="hint">상품을 적지 않고 뽑을 때</span>
      </div>
      <p class="hint" id="cleft"></p>
      <div class="row" role="radiogroup" aria-label="발표 방법">
        <label class="chk"><input type="radio" name="ctog" id="cone"> 한 명씩 발표</label>
        <label class="chk"><input type="radio" name="ctog" id="cmany"> 한꺼번에 발표</label>
      </div>
      <label class="chk gap"><input type="checkbox" id="cagain"> 당첨자도 다시 넣기</label>
      <p class="hint">누르면 모으기가 마감되고 방송 화면에서 추첨합니다. 모두 같은 확률로 뽑힙니다. '모두 이어서 추첨'은 맨 아래 상품부터 뽑고, 맨 위 상품을 마지막에 뽑습니다.</p>
      <div class="msg" id="cmsg2" role="status"></div>
      <div class="row chead"><b id="cwt">당첨자</b><button id="cwcopy">당첨자 복사</button></div>
      <ul class="log" id="cwins"></ul>
      <p class="hint">당첨자가 자리에 없으면 <b>다시 뽑기</b>를 누르세요. 그 당첨은 취소되고 다른 사람이 뽑힙니다.</p>
    </section>
    <section>
      <h2>당첨 기록 <span id="chn" class="cst"></span></h2>
      <div class="row">
        <label class="chk"><input type="checkbox" id="chtodo"> 아직 안 준 것만 보기</label>
        <button id="chcopy">기록 복사</button>
      </div>
      <div class="msg" id="cmsg5" role="status"></div>
      <ul class="log" id="chist"></ul>
      <p class="hint">'모두 비우기'를 눌러도 여기에는 남습니다. 상품을 준 분은 <b>지급</b>에 체크해 두세요. 시험용 가짜 시청자는 비울 때 같이 지워집니다.</p>
    </section>
    <section>
      <h2>방송에 넣기</h2>
      <div class="row"><code id="curl"></code><button id="ccopy">복사</button></div>
      <p class="hint">프릭샷플러스에 '웹 페이지' 소스를 하나 더 만들고 이 주소를 넣으세요. 크기는 <b class="nb">가로 900, 세로 900</b>을 추천합니다. 배경은 투명합니다.</p>
    </section>
  </div>
  <div class="col cs">
    <section>
      <h2>방송 화면 미리 보기</h2>
      <iframe id="cpv" title="캐치캐치 미리 보기"></iframe>
    </section>
  </div>
  <div class="col cc">
    <section>
      <h2>모인 사람 <span id="ctotal" class="cst"></span></h2>
      <div class="row">
        <button id="cncopy">명단 복사</button>
        <button class="danger" id="cclear">모두 비우기</button>
      </div>
      <div class="msg" id="cmsg3" role="status"></div>
      <ul class="log" id="cpeople"></ul>
    </section>
    <section>
      <h2>시험해 보기</h2>
      <button id="cfake">가짜 시청자 10명 넣기</button>
      <p class="hint">모으기를 시작한 뒤에 누르세요. 시험이 끝나면 '모두 비우기'로 지우면 됩니다.</p>
      <div class="msg" id="cmsg4" role="status"></div>
    </section>
  </div>`;

let c = null, hist = [], endAt = 0;
const call = (name, body, box = 'cmsg') => { say(box); return api('/api/catch/' + name, body).catch(e => { say(box, e.message); render(); }); };
async function copy(btn, text, box){
  const old = btn.dataset.t || (btn.dataset.t = btn.textContent);
  try { await navigator.clipboard.writeText(text); btn.textContent = '복사됨!'; setTimeout(() => btn.textContent = old, 1500); }
  catch { say(box, '복사하지 못했어요. 이 창을 한 번 누른 뒤 다시 해 주세요.'); }
}
const people = () => c.people.filter(p => !p.out);
const limit = () => Math.min(180 * 60, Math.max(0, (Number($('clm').value) || 0) * 60 + (Number($('cls').value) || 0)));
const rule = () => ({word: $('cword').value, contains: $('ccontains').checked, max: Number($('cmax').value) || 0, limit: limit()});

$('curl').textContent = URL_;
$('ccopy').onclick = () => copy($('ccopy'), URL_, 'cmsg');
$('cgo').onclick = () => c && (c.open ? call('stop') : call('start', rule()));
$('cword').onkeydown = e => { if (e.key === 'Enter' && c && !c.open && !$('cgo').disabled) call('start', rule()); };
$('cword').onchange = () => call('cfg', {word: $('cword').value});
$('ccontains').onchange = () => call('cfg', {contains: $('ccontains').checked});
$('cmax').onchange = () => call('cfg', {max: Number($('cmax').value) || 0});
for (const k of ['clm', 'cls']) $(k).onchange = () => call('cfg', {limit: limit()});
$('cshow').onclick = () => c && call('cfg', {show: !c.show});
$('cn').onchange = () => call('cfg', {n: Number($('cn').value) || 1}, 'cmsg2');
$('cagain').onchange = () => call('cfg', {again: $('cagain').checked}, 'cmsg2');
$('cdraw').onclick = () => call('draw', {n: Number($('cn').value) || 1}, 'cmsg2');
$('cone').onchange = $('cmany').onchange = () => call('cfg', {together: $('cmany').checked}, 'cmsg2');
$('cwcopy').onclick = () => copy($('cwcopy'), c.wins.map(w => w.prize ? `${w.prize}: ${w.nick}` : w.nick).join('\n'), 'cmsg2');
// 상품 목록: 적거나 고치면 바로 저장
const prizeList = () => [...$('cprizes').querySelectorAll('li[data-id]')].map(li => ({id: li.dataset.id, name: li.querySelector('.pn').value, n: Number(li.querySelector('.num').value) || 1}));
let sending = Promise.resolve();
const savePrizes = list => sending = sending.then(() => call('prizes', {list}, 'cmsg2'));
$('cpadd').onclick = async () => {
  const n = c.prizes.length; await savePrizes([...prizeList(), {name: '', n: 1}]);
  for (let i = 0; i < 20 && c.prizes.length <= n; i++) await new Promise(r => setTimeout(r, 25));
  const last = $('cprizes').querySelector('li:last-child .pn'); if (last) last.focus();
};
const drawPrize = async b => { await savePrizes(prizeList()); if (!$('cmsg2').textContent) call('draw', b, 'cmsg2'); };   // 적던 이름까지 저장한 뒤 추첨
$('cdrawall').onclick = () => drawPrize({all: true});
$('chtodo').onchange = () => drawHist(true);
$('chcopy').onclick = () => copy($('chcopy'), records().map(w => [day(w.t) + ' ' + clock(w.t), w.nick, w.id, w.prize || '', w.paid ? '지급' : '안 줌'].join('\t')).join('\n'), 'cmsg5');
$('cncopy').onclick = () => copy($('cncopy'), people().map(p => p.nick).join('\n'), 'cmsg3');
$('cclear').onclick = () => { if (c && confirm(`모인 사람 ${people().length}명과 당첨자 ${c.wins.length}명을 모두 비울까요?\n\n비운 명단은 되돌릴 수 없어요. 당첨 기록은 남아요.`)) call('clear', {}, 'cmsg3'); };
const A = ['복숭아', '달빛', '구름', '딸기', '초코', '별빛', '바닐라', '민트', '햇살', '솜사탕'], B = ['단골', '여우', '빵', '토끼', '고양이', '지기', '요정', '다람쥐', '펭귄', '곰돌이'];
$('cfake').onclick = async () => {
  if (!c.open) return say('cmsg4', "먼저 '모으기 시작'을 눌러 주세요.");
  say('cmsg4'); const at = c.people.length;
  for (let i = 0; i < 10; i++){
    const k = at + i, nick = A[k % 10] + B[(k + Math.floor(k / 10)) % 10] + (k >= 100 ? k : '');
    try { await api('/api/fake', {id: 'fake-' + Date.now() + '-' + i, nick, kind: 'chat', msg: c.word}); } catch (e) { return say('cmsg4', e.message); }
    await new Promise(r => setTimeout(r, 130));
  }
};

const row = (left, mid, btn, fn, dis) => {
  const li = document.createElement('li');
  li.innerHTML = '<span class="t"></span><span class="tx"></span><button></button>';
  li.children[0].textContent = left; li.children[1].textContent = mid;
  li.children[2].textContent = btn; li.children[2].onclick = fn; li.children[2].disabled = dis;
  return li;
};
const two = n => String(n).padStart(2, '0');
const day = t => { const d = new Date(t); return `${two(d.getFullYear() % 100)}.${two(d.getMonth() + 1)}.${two(d.getDate())}`; };
const clock = t => new Date(t).toTimeString().slice(0, 5);
function payBox(w, box){
  const l = document.createElement('label'); l.className = 'chk pay'; l.innerHTML = '<input type="checkbox"> 지급';
  l.firstChild.checked = !!w.paid; l.firstChild.setAttribute('aria-label', w.nick + ' 상품 지급'); l.firstChild.onchange = e => call('paid', {no: w.no, on: e.target.checked}, box);
  return l;
}
function winText(li, w, id){   // 상품 이름 · 닉네임 (아이디)
  const tx = li.querySelector('.tx'); tx.textContent = '';
  if (w.prize){ const b = document.createElement('b'); b.textContent = w.prize + ' '; tx.append(b); }
  tx.append(w.nick + (id && w.id !== w.nick ? ` (${w.id})` : ''));
}
function drawPrizes(busy){
  const ul = $('cprizes'), ids = c.prizes.map(p => p.id).join();
  if (ul.dataset.ids !== ids){
    const at = document.activeElement && document.activeElement.closest('#cprizes li'), keep = at && [at.dataset.id, document.activeElement.className];
    ul.dataset.ids = ids; ul.textContent = '';
    c.prizes.forEach((p, i) => {
      const li = document.createElement('li'); li.dataset.id = p.id; li.className = 'prz';
      li.innerHTML = '<input class="pn" maxlength="20" placeholder="상품 이름" aria-label="상품 이름"><span class="cnt"><input class="num" type="number" min="1" max="50" aria-label="뽑을 인원"> 명</span><button class="go"></button><button class="up" title="위로" aria-label="위로">↑</button><button class="rm" title="지우기" aria-label="상품 지우기">✕</button>';
      const [pn, cnt, go, up, rm] = li.children; pn.value = p.name; cnt.firstChild.value = p.n;
      pn.onchange = cnt.firstChild.onchange = () => savePrizes(prizeList());
      go.onclick = () => drawPrize({prize: p.id});
      up.style.visibility = i ? '' : 'hidden'; up.onclick = () => { const l = prizeList(); [l[i - 1], l[i]] = [l[i], l[i - 1]]; savePrizes(l); };
      rm.onclick = () => savePrizes(prizeList().filter(x => x.id !== p.id));
      ul.appendChild(li);
    });
    if (keep){ const e = ul.querySelector(`li[data-id="${keep[0]}"] .${keep[1]}`); if (e) e.focus(); }
  }
  c.prizes.forEach((p, i) => {
    const li = ul.children[i], go = li.querySelector('.go'), left = p.n - p.got;
    set(li.querySelector('.pn'), p.name); set(li.querySelector('.num'), p.n);
    go.textContent = left <= 0 ? '다 뽑음' : p.got ? `${left}명 더 추첨` : '추첨하기';
    go.disabled = busy || left <= 0 || !people().length;
    for (const e of li.querySelectorAll('input,.up,.rm')) e.disabled = busy;
  });
  $('cplain').hidden = !!c.prizes.length; $('cdrawall').hidden = c.prizes.length < 2;
  $('cdrawall').disabled = busy || !people().length || c.prizes.every(p => p.got >= p.n);
  $('cpadd').disabled = busy || c.prizes.length >= 20;
}
// 당첨 기록: 지난 기록 + 지금 당첨자
const records = () => [...hist, ...(c ? c.wins : [])].filter(w => !$('chtodo').checked || !w.paid);
let hsig = '';
function drawHist(force){
  const s = JSON.stringify([hist, c && c.wins]); if (s === hsig && !force) return; hsig = s;
  const all = records().reverse(), ul = $('chist'), top = ul.scrollTop, now = new Set(c ? c.wins.map(w => w.no) : []); ul.textContent = '';
  $('chn').textContent = all.length ? `${all.length.toLocaleString()}명` : ''; $('chcopy').disabled = !all.length;
  if (!all.length) ul.innerHTML = '<li class="none"></li>', ul.firstChild.textContent = $('chtodo').checked ? '모두 지급했습니다.' : '아직 기록이 없습니다.';
  let d = '';
  for (const w of all.slice(0, 500)){
    if (day(w.t) !== d){ d = day(w.t); const h = document.createElement('li'); h.className = 'hday'; h.textContent = d; ul.appendChild(h); }
    const li = document.createElement('li'); li.innerHTML = '<span class="t"></span><span class="tx"></span>'; li.firstChild.textContent = clock(w.t); winText(li, w, true); li.append(payBox(w, 'cmsg5'));
    if (!now.has(w.no)){ const b = document.createElement('button'); b.textContent = '지우기'; b.onclick = () => { if (confirm(`${w.nick}님의 당첨 기록을 지울까요?\n\n지운 기록은 되돌릴 수 없어요.`)) call('delhist', {no: w.no}, 'cmsg5'); }; li.append(b); }
    ul.appendChild(li);
  }
  if (all.length > 500){ const li = document.createElement('li'); li.className = 'none'; li.textContent = "최근 500명만 보여요. '기록 복사'에는 모두 들어 있어요."; ul.appendChild(li); }
  ul.scrollTop = top;
}
function tickLeft(){
  const s = endAt ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : -1;
  $('cleftt').textContent = s < 0 ? '' : `남은 시간 ${Math.floor(s / 60)}:${two(s % 60)}`;
}
setInterval(tickLeft, 250);
const set = (el, v, k = 'value') => { if (document.activeElement !== el || el.type !== 'text' && el.type !== 'number') el[k] = v; };
let sig = '';
function render(){
  if (!c) return;
  const live = people(), busy = !!c.draw;
  $('cstate').textContent = busy ? '추첨하는 중' : c.open ? '모으는 중' : live.length ? '마감됨' : '';
  $('cstate').style.color = c.open ? 'var(--ok)' : 'var(--sub)';
  set($('cword'), c.word); set($('ccontains'), c.contains, 'checked'); set($('cmax'), c.max || ''); set($('cn'), c.n); if (![$('clm'), $('cls')].includes(document.activeElement)){ $('clm').value = Math.floor(c.limit / 60) || ''; $('cls').value = c.limit % 60 || ''; } set($('cagain'), c.again, 'checked');
  for (const k of ['cword', 'ccontains', 'cmax', 'clm', 'cls']) $(k).disabled = c.open;
  endAt = c.remain === null ? 0 : Date.now() + c.remain; tickLeft();
  $('cone').checked = !c.together; $('cmany').checked = c.together; $('cone').disabled = $('cmany').disabled = busy;
  drawPrizes(busy); drawHist();
  $('cgo').textContent = c.open ? '마감' : live.length ? '이어서 모으기' : '모으기 시작';
  $('cgo').disabled = busy; $('cdraw').disabled = busy || !live.length;
  $('cclear').disabled = busy || !c.people.length && !c.wins.length;
  $('cncopy').disabled = !live.length; $('cwcopy').disabled = !c.wins.length;
  $('cshow').textContent = c.show ? '방송에서 숨기기' : '방송에 다시 보이기';
  $('cleft').textContent = live.length ? `뽑을 수 있는 사람 ${c.left.toLocaleString()}명` : '';
  $('ctotal').textContent = live.length ? `${live.length.toLocaleString()}명` : '';
  $('cwt').textContent = c.wins.length ? `당첨자 ${c.wins.length}명` : '당첨자';
  const s = JSON.stringify([c.people, c.wins, busy]);
  if (s === sig) return; sig = s;
  const wl = $('cwins'); wl.textContent = '';
  if (!c.wins.length) wl.innerHTML = '<li class="none">아직 당첨자가 없습니다.</li>';
  for (const w of [...c.wins].reverse()){
    const li = row(clock(w.t), w.nick, '다시 뽑기', () => { if (confirm(`${w.nick}님의 당첨을 취소하고 다른 사람을 뽑을까요?`)) call('redraw', {no: w.no}, 'cmsg2'); }, busy);
    winText(li, w); li.insertBefore(payBox(w, 'cmsg2'), li.lastChild); wl.appendChild(li);
  }
  const pl = $('cpeople'), top = pl.scrollTop, won = new Set(c.wins.map(w => w.id)), all = [...c.people].reverse(); pl.textContent = '';
  if (!all.length) pl.innerHTML = '<li class="none">아직 모인 사람이 없습니다.</li>';
  for (const p of all.slice(0, 500)){   // 목록이 길어도 화면이 느려지지 않게 최근 500명만
    const li = row(won.has(p.id) ? '당첨' : '', p.nick + (p.out ? ' (뺀 사람)' : ''), p.out ? '다시 넣기' : '빼기', () => call('out', {id: p.id, out: !p.out}, 'cmsg3'), busy);
    if (p.out) li.style.color = 'var(--sub)';
    pl.appendChild(li);
  }
  if (all.length > 500){ const li = document.createElement('li'); li.style.color = 'var(--sub)'; li.textContent = `최근에 들어온 500명만 보여요. '명단 복사'에는 모두 들어 있어요.`; pl.appendChild(li); }
  pl.scrollTop = top;
}
window.renderCatch = x => { c = x; render(); };
window.renderCatchHist = h => { hist = h; drawHist(); };
window.renderCatchLink = l => {
  $('clink').textContent = l.ok ? '채팅 연결: ' + l.status : `채팅 연결: ${l.status} — '뽑기판' 화면에서 방송국 아이디를 넣고 연결해야 진짜 채팅을 모을 수 있어요.`;
  $('clink').style.color = l.ok ? 'var(--ok)' : 'var(--bad)';
};
})();
