// SOOP 방송 채팅을 읽기만 하는 작은 연결기 (설치할 것 없음)
// - 별풍선(0018), 도전미션 별풍선(0121), 일반 채팅(0005)만 꺼내서 알려 줍니다.
// - 채팅을 보내지는 않습니다. 시청자처럼 이름 없이 들어가서 읽기만 합니다.
// - SOOP 공식 사양이 아니라 공개된 분석 자료를 따른 것이라, SOOP가 바꾸면 고쳐야 할 수 있습니다.
const tls = require('tls');
const crypto = require('crypto');
const { EventEmitter } = require('events');

const LIVE_API = 'https://live.sooplive.com/afreeca/player_live_api.php';
const ESC = 0x1b, TAB = 0x09, HEADER = 14;

// ---------- 아주 작은 WebSocket 클라이언트 ----------
// (Node 기본 WebSocket은 헤더 글자 모양 때문에 SOOP 서버가 받아 주지 않음)
function openSocket(url, protocol) {
  const ev = new EventEmitter();
  const u = new URL(url);
  const sock = tls.connect({ host: u.hostname, port: Number(u.port) || 443, servername: u.hostname });
  const key = crypto.randomBytes(16).toString('base64');
  let buf = Buffer.alloc(0), open = false, frags = [], closed = false;

  const finish = (why) => { if (closed) return; closed = true; sock.destroy(); ev.emit('close', why); };
  sock.setTimeout(30000, () => finish('응답 없음'));
  sock.on('secureConnect', () => {
    sock.write(
      `GET ${u.pathname}${u.search} HTTP/1.1\r\n` +
      `Host: ${u.host}\r\n` +
      'Upgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Key: ${key}\r\n` +
      'Sec-WebSocket-Version: 13\r\n' +
      `Sec-WebSocket-Protocol: ${protocol}\r\n\r\n`);
  });
  sock.on('error', (e) => finish(e.message));
  sock.on('close', () => finish('연결 끊김'));
  sock.on('data', (d) => {
    buf = Buffer.concat([buf, d]);
    if (!open) {
      const i = buf.indexOf('\r\n\r\n');
      if (i < 0) return;
      const status = buf.subarray(0, i).toString().split('\r\n')[0];
      if (!/^HTTP\/1\.1 101/.test(status)) return finish('채팅 서버가 거절함: ' + status);
      open = true; buf = buf.subarray(i + 4); sock.setTimeout(0);
      ev.emit('open');
    }
    for (;;) {
      if (buf.length < 2) return;
      const fin = buf[0] & 0x80, op = buf[0] & 0x0f, masked = buf[1] & 0x80;
      let len = buf[1] & 0x7f, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); off = 10; }
      const mask = masked ? buf.subarray(off, off + 4) : null; if (masked) off += 4;
      if (buf.length < off + len) return;
      let pay = Buffer.from(buf.subarray(off, off + len));
      if (mask) for (let k = 0; k < pay.length; k++) pay[k] ^= mask[k & 3];
      buf = buf.subarray(off + len);
      if (op === 8) { finish('서버가 연결을 닫음'); return; }
      if (op === 9) { sendFrame(10, pay); continue; }
      if (op === 10) continue;
      if (op === 0) frags.push(pay); else frags = [pay];
      if (fin) { ev.emit('message', Buffer.concat(frags)); frags = []; }
    }
  });
  function sendFrame(op, data) {
    if (closed) return;
    const len = data.length;
    const head = len < 126 ? Buffer.from([0x80 | op, 0x80 | len])
      : len < 65536 ? Buffer.from([0x80 | op, 0x80 | 126, len >> 8, len & 255])
      : (() => { const h = Buffer.alloc(10); h[0] = 0x80 | op; h[1] = 0x80 | 127; h.writeBigUInt64BE(BigInt(len), 2); return h; })();
    const mask = crypto.randomBytes(4);
    const body = Buffer.from(data);
    for (let k = 0; k < body.length; k++) body[k] ^= mask[k & 3];
    sock.write(Buffer.concat([head, mask, body]));
  }
  ev.send = (data) => sendFrame(2, data);
  ev.close = () => { if (!closed) { try { sendFrame(8, Buffer.from([0x03, 0xe8])); } catch {} finish('직접 끔'); } };
  return ev;
}

// ---------- SOOP 채팅 패킷 ----------
function packet(op, body) {
  const b = Buffer.from(body, 'utf8');
  return Buffer.concat([Buffer.from([ESC, TAB]), Buffer.from(op + String(b.length).padStart(6, '0') + '00', 'latin1'), b]);
}
function* readPackets(state, chunk) {
  state.buf = Buffer.concat([state.buf, chunk]);
  let b = state.buf;
  for (;;) {
    let s = 0;
    while (s < b.length - 1 && !(b[s] === ESC && b[s + 1] === TAB)) s++;
    b = b.subarray(s);
    if (b.length < HEADER) break;
    const head = b.subarray(2, HEADER).toString('latin1');
    if (!/^\d{12}$/.test(head)) { b = b.subarray(2); continue; }
    const op = head.slice(0, 4), len = Number(head.slice(4, 10));
    if (b.length < HEADER + len) break;
    const text = b.subarray(HEADER, HEADER + len).toString('utf8');
    b = b.subarray(HEADER + len);
    const i = text.indexOf('\f');
    yield { op, fields: (i >= 0 ? text.slice(i + 1) : text).split('\f') };
  }
  state.buf = Buffer.from(b);
}

async function lookup(bjid) {
  const body = new URLSearchParams({
    bid: bjid, type: 'live', player_type: 'html5', stream_type: 'common',
    quality: 'HD', mode: 'landing', from_api: '0', is_revive: 'false',
  });
  const r = await fetch(`${LIVE_API}?bjid=${encodeURIComponent(bjid)}`, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body,
    signal: AbortSignal.timeout(15000),
  });
  if (!r.ok) throw new Error('방송 정보 조회 실패 (HTTP ' + r.status + ')');
  const j = await r.json();
  const ch = j.CHANNEL || j;
  const result = Number(ch.RESULT);
  if (result === 0) return { offline: true };
  if (result !== 1) throw new Error('방송에 들어갈 수 없음 (코드 ' + ch.RESULT + ')');
  if (!ch.CHDOMAIN || !ch.CHATNO || !ch.CHPT) throw new Error('채팅 서버 정보가 비어 있음');
  return { domain: String(ch.CHDOMAIN).toLowerCase(), port: Number(ch.CHPT) + 1, chatNo: String(ch.CHATNO) };
}

// 아이디 뒤에 붙는 "(2)" 같은 다중 접속 표시 떼기
const cleanId = (id) => String(id || '').replace(/\(\d+\)$/, '');

// ---------- 바깥에서 쓰는 연결기 ----------
class SoopChat extends EventEmitter {
  constructor() { super(); this.bjid = ''; this.want = false; this.sock = null; this.timer = null; this.ping = null; this.status = '꺼짐'; }

  setStatus(text, ok = false) { this.status = text; this.ok = ok; this.emit('status', text, ok); }

  start(bjid) {
    this.stop(true);
    this.bjid = String(bjid || '').trim().toLowerCase();
    if (!this.bjid) return this.setStatus('방송국 아이디를 넣어 주세요');
    this.want = true;
    this.connect();
  }

  stop(silent) {
    this.want = false;
    clearTimeout(this.timer); clearInterval(this.ping);
    if (this.sock) { const s = this.sock; this.sock = null; s.close(); }
    if (!silent) this.setStatus('꺼짐');
  }

  retry(sec, why) {
    clearInterval(this.ping);
    if (!this.want) return;
    this.setStatus(`${why} — ${sec}초 뒤 다시 시도`);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.connect(), sec * 1000);
  }

  async connect() {
    if (!this.want) return;
    this.setStatus('방송 찾는 중…');
    let info;
    try { info = await lookup(this.bjid); } catch (e) { return this.retry(15, e.message); }
    if (!this.want) return;
    if (info.offline) return this.retry(30, '방송이 꺼져 있음');

    this.setStatus('채팅방 들어가는 중…');
    const sock = openSocket(`wss://${info.domain}:${info.port}/Websocket/${encodeURIComponent(this.bjid)}`, 'chat');
    this.sock = sock;
    const ps = { buf: Buffer.alloc(0) };
    let joined = false;
    sock.on('open', () => sock.send(packet('0001', '\f\f\f16\f')));
    sock.on('message', (data) => {
      for (const p of readPackets(ps, data)) {
        if (p.op === '0001' && !joined) sock.send(packet('0002', `\f${info.chatNo}\f\f\f\f\f`));
        else if (p.op === '0002' && !joined) {
          joined = true;
          this.setStatus(`연결됨 (${this.bjid})`, true);
          clearInterval(this.ping);
          this.ping = setInterval(() => sock.send(packet('0000', '\f')), 60000);
        } else if (p.op === '0005') {
          const f = p.fields;
          if (f.length >= 6) this.emit('chat', { id: cleanId(f[1]), nick: f[5] || f[1], msg: (f[0] || '').replace(/\r/g, '').trim() });
        } else if (p.op === '0018') {
          const f = p.fields;
          const count = Number(f[3]);
          // 풍벽지에서 씀: 8번째 칸 = 풍선 그림 이름, 9번째 칸이 1이면 그림 없는 기본 풍선, 14번째 칸 = 그림을 바꾼 표시
          if (f.length >= 4 && count > 0) this.emit('balloon', { id: cleanId(f[1]), nick: f[2] || f[1], count, file: f[7] || '', def: f[8] === '1' || !f[7], ver: f[13] || '' });
        } else if (p.op === '0121') { // 도전미션·대결미션 (안에 JSON이 들어 있음). 도전미션 후원만 씀
          const raw = p.fields.find((s) => s.trim().startsWith('{'));
          let j = null;
          try { j = raw && JSON.parse(raw); } catch {}
          const other = j && j.bj_id && cleanId(j.bj_id).toLowerCase() !== this.bjid;   // 합방 때 다른 방송인 쪽 미션은 무시
          if (j && !other && String(j.type).toUpperCase() === 'CHALLENGE_GIFT') {
            const count = Number(j.gift_count);
            if (j.user_id && count > 0) this.emit('balloon', { id: cleanId(j.user_id), nick: j.user_nick || j.user_id, count, mission: true });
          }
        } else if (p.op === '0088') {
          this.sock = null; sock.close();
          this.retry(30, '방송이 끝남');
          return;
        }
      }
    });
    sock.on('close', (why) => {
      if (this.sock !== sock) return;
      this.sock = null;
      this.retry(5, '채팅 연결 끊김 (' + why + ')');
    });
  }
}

module.exports = { SoopChat };
