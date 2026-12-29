// 관리 화면의 '캐치캐치' 칸 (control.html 에서 불러 씀. $, api, say 는 control.html 에 있음)
(() => {
const URL_ = location.origin + '/catch';
$('catchMain').innerHTML = `
  <div class="col">
    <section>
      <h2>캐치캐치 <span id="cstate" class="cst"></span></h2>
      <div class="wset">
        <label>모을 채팅 <input id="cword" maxlength="20" placeholder="예: !참여" style="flex:1"></label>
        <label class="chk"><input type="checkbox" id="ccontains"> 이 글자가 들어 있기만 해도 모으기</label>
        <label><span>최대 <input id="cmax" type="number" min="1" max="10000" placeholder="제한 없음" style="width:130px"> 명 (다 차면 저절로 마감)</span></label>
      </div>
      <div class="row" style="margin-top:12px">
        <button class="main" id="cgo">모으기 시작</button>
        <button id="cshow">방송에서 숨기기</button>
      </div>
      <p class="hint">채팅이 정한 글자와 똑같을 때만 모읍니다. 한 사람은 여러 번 쳐도 한 번만 들어갑니다. 앞뒤 빈칸과 영어 대문자·소문자는 따지지 않습니다.</p>
      <p class="hint" id="clink"></p>
      <div class="msg" id="cmsg" role="status"></div>
    </section>
    <section>
      <h2>추첨</h2>
      <div class="row">
        <label><input id="cn" type="number" min="1" max="50" value="1" style="width:80px"> 명 뽑기</label>
        <button class="main" id="cdraw">추첨하기</button>
        <span class="hint" id="cleft" style="margin:0"></span>
      </div>
      <label class="chk" style="margin-top:10px"><input type="checkbox" id="cagain"> 당첨자도 다시 넣기</label>
      <p class="hint">누르면 모으기가 마감되고 방송 화면에서 추첨합니다. 모두 같은 확률로 뽑힙니다.</p>
      <div class="msg" id="cmsg2" role="status"></div>
      <div class="row chead"><b id="cwt">당첨자</b><button id="cwcopy">당첨자 복사</button></div>
      <ul class="log" id="cwins"></ul>
      <p class="hint">당첨자가 자리에 없으면 <b>다시 뽑기</b>를 누르세요. 그 당첨은 취소되고 다른 사람이 뽑힙니다.</p>
    </section>
    <section>
      <h2>방송에 넣기</h2>
      <div class="row"><code id="curl" style="font-size:17px"></code><button id="ccopy">복사</button></div>
      <p class="hint">프릭샷플러스에 '웹 페이지' 소스를 하나 더 만들고 이 주소를 넣으세요. 크기는 <b>가로 900, 세로 900</b>을 추천합니다. 배경은 투명합니다.</p>
    </section>
  </div>
  <div class="col">
    <section>
      <h2>방송 화면 미리 보기</h2>
      <iframe id="cpv" title="캐치캐치 미리 보기"></iframe>
    </section>
    <section>
      <h2>모인 사람 <span id="ctotal" class="cst"></span></h2>
      <div class="row">
        <button id="cncopy">명단 복사</button>
        <button class="danger" id="cclear">모두 비우기</button>
      </div>
      <div class="msg" id="cmsg3" role="status"></div>
      <ul class="log" id="cpeople" style="max-height:340px"></ul>
    </section>
    <section>
      <h2>시험해 보기</h2>
      <button id="cfake">가짜 시청자 10명 넣기</button>
      <p class="hint">모으기를 시작한 뒤에 누르세요. 시험이 끝나면 '모두 비우기'로 지우면 됩니다.</p>
      <div class="msg" id="cmsg4" role="status"></div>
    </section>
  </div>`;

let c = null;
const call = (name, body, box = 'cmsg') => { say(box); return api('/api/catch/' + name, body).catch(e => { say(box, e.message); render(); }); };
async function copy(btn, text, box){
  const old = btn.dataset.t || (btn.dataset.t = btn.textContent);
  try { await navigator.clipboard.writeText(text); btn.textContent = '복사됨!'; setTimeout(() => btn.textContent = old, 1500); }
  catch { say(box, '복사하지 못했어요. 이 창을 한 번 누른 뒤 다시 해 주세요.'); }
}
const people = () => c.people.filter(p => !p.out);
const rule = () => ({word: $('cword').value, contains: $('ccontains').checked, max: Number($('cmax').value) || 0});

$('curl').textContent = URL_;
$('ccopy').onclick = () => copy($('ccopy'), URL_, 'cmsg');
$('cgo').onclick = () => c && (c.open ? call('stop') : call('start', rule()));
$('cword').onkeydown = e => { if (e.key === 'Enter' && c && !c.open && !$('cgo').disabled) call('start', rule()); };
$('cword').onchange = () => call('cfg', {word: $('cword').value});
$('ccontains').onchange = () => call('cfg', {contains: $('ccontains').checked});
$('cmax').onchange = () => call('cfg', {max: Number($('cmax').value) || 0});
$('cshow').onclick = () => c && call('cfg', {show: !c.show});
$('cn').onchange = () => call('cfg', {n: Number($('cn').value) || 1}, 'cmsg2');
$('cagain').onchange = () => call('cfg', {again: $('cagain').checked}, 'cmsg2');
$('cdraw').onclick = () => call('draw', {n: Number($('cn').value) || 1}, 'cmsg2');
$('cwcopy').onclick = () => copy($('cwcopy'), c.wins.map(w => w.nick).join('\n'), 'cmsg2');
$('cncopy').onclick = () => copy($('cncopy'), people().map(p => p.nick).join('\n'), 'cmsg3');
$('cclear').onclick = () => { if (c && confirm(`모인 사람 ${people().length}명과 당첨자 ${c.wins.length}명을 모두 비울까요?\n\n비운 명단은 되돌릴 수 없어요.`)) call('clear', {}, 'cmsg3'); };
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
  li.innerHTML = '<span class="t"></span><span style="flex:1;min-width:0;overflow-wrap:anywhere"></span><button style="padding:2px 9px;font-size:15px"></button>';
  li.children[0].textContent = left; li.children[1].textContent = mid;
  li.children[2].textContent = btn; li.children[2].onclick = fn; li.children[2].disabled = dis;
  return li;
};
const set = (el, v, k = 'value') => { if (document.activeElement !== el || el.type === 'checkbox') el[k] = v; };
let sig = '';
function render(){
  if (!c) return;
  const live = people(), busy = !!c.draw;
  $('cstate').textContent = busy ? '추첨하는 중' : c.open ? '모으는 중' : live.length ? '마감됨' : '';
  $('cstate').style.color = c.open ? 'var(--ok)' : 'var(--sub)';
  set($('cword'), c.word); set($('ccontains'), c.contains, 'checked'); set($('cmax'), c.max || ''); set($('cn'), c.n); set($('cagain'), c.again, 'checked');
  for (const k of ['cword', 'ccontains', 'cmax']) $(k).disabled = c.open;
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
  if (!c.wins.length) wl.innerHTML = '<li style="color:var(--sub)">아직 당첨자가 없습니다.</li>';
  for (const w of [...c.wins].reverse()) wl.appendChild(row(new Date(w.t).toTimeString().slice(0, 5), w.nick, '다시 뽑기',
    () => { if (confirm(`${w.nick}님의 당첨을 취소하고 다른 사람을 뽑을까요?`)) call('redraw', {no: w.no}, 'cmsg2'); }, busy));
  const pl = $('cpeople'), top = pl.scrollTop, won = new Set(c.wins.map(w => w.id)), all = [...c.people].reverse(); pl.textContent = '';
  if (!all.length) pl.innerHTML = '<li style="color:var(--sub)">아직 모인 사람이 없습니다.</li>';
  for (const p of all.slice(0, 500)){   // 목록이 길어도 화면이 느려지지 않게 최근 500명만
    const li = row(won.has(p.id) ? '당첨' : '', p.nick + (p.out ? ' (뺀 사람)' : ''), p.out ? '다시 넣기' : '빼기', () => call('out', {id: p.id, out: !p.out}, 'cmsg3'), busy);
    if (p.out) li.style.color = 'var(--sub)';
    pl.appendChild(li);
  }
  if (all.length > 500){ const li = document.createElement('li'); li.style.color = 'var(--sub)'; li.textContent = `최근에 들어온 500명만 보여요. '명단 복사'에는 모두 들어 있어요.`; pl.appendChild(li); }
  pl.scrollTop = top;
}
window.renderCatch = x => { c = x; render(); };
window.renderCatchLink = l => {
  $('clink').textContent = l.ok ? '채팅 연결: ' + l.status : `채팅 연결: ${l.status} — '뽑기판' 화면에서 방송국 아이디를 넣고 연결해야 진짜 채팅을 모을 수 있어요.`;
  $('clink').style.color = l.ok ? 'var(--ok)' : 'var(--red)';
};
})();
