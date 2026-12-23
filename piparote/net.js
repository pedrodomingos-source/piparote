// Ligação direta entre os dois telemóveis (WebRTC). O serviço público do PeerJS só os apresenta um ao outro.
const PREFIX = 'piparote-v1-';
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const LOST_MS = 5000;
const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => ABC[v % ABC.length]).join('');

// cb: code(c) · up() · down() · data(m) · fail(texto)
export function connect(joinCode, cb) {
  const me = rnd(12);                    // distingue uma religação de um intruso
  let peer, conn = null, partner = null, up = false, closed = false, seen = 0, trying = 0;

  const setUp = v => { if (v !== up) { up = v; v ? cb.up() : cb.down(); } };
  const send = m => { if (conn && conn.open) conn.send(m); };

  function adopt(c) { if (conn && conn !== c) conn.close(); conn = c; seen = Date.now(); setUp(true); }

  function openHost() {
    const code = rnd(5);
    peer = new Peer(PREFIX + code);
    peer.on('open', () => cb.code(code));
    peer.on('connection', c => {
      c.on('data', m => {
        if (m && m.t === 'hi') {
          if (up && partner !== m.id) { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); return; }
          partner = m.id; adopt(c); return;
        }
        if (c === conn) { seen = Date.now(); cb.data(m); }
      });
      c.on('close', () => { if (c === conn) setUp(false); });
    });
    common(() => openHost());
  }

  function openGuest() {
    peer = new Peer();
    peer.on('open', dial);
    common(() => cb.fail('Não encontrei essa partida. Confirma o código.'));
  }
  function dial() {
    if (closed || !peer || peer.destroyed || peer.disconnected) return;
    trying = Date.now();
    const c = peer.connect(PREFIX + joinCode, { reliable: true });
    if (!c) return;
    c.on('open', () => { adopt(c); c.send({ t: 'hi', id: me }); });
    c.on('data', m => {
      if (m && m.t === 'full') { cb.fail('Essa partida já tem dois jogadores.'); return; }
      if (c === conn) { seen = Date.now(); cb.data(m); }
    });
    c.on('close', () => { if (c === conn) setUp(false); });
  }

  function common(onId) {
    const p = peer;
    p.on('disconnected', () => setTimeout(() => { if (!closed && !p.destroyed && p.disconnected) p.reconnect(); }, 1500));
    p.on('error', e => {
      if (closed) return;
      if (e.type === 'unavailable-id' && !partner) { p.destroy(); onId(); }
      else if (e.type === 'peer-unavailable') { if (!partner && !seen) onId(); }
      else if (e.type === 'browser-incompatible') cb.fail('Este browser não permite ligações diretas.');
      else if (!seen && ['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) cb.fail('Sem ligação à internet. Tenta outra vez.');
    });
  }

  const beat = setInterval(() => {
    send({ t: 'ping' });
    if (up && Date.now() - seen > LOST_MS) setUp(false);
    if (joinCode && !up && peer.open) {
      if (!seen && Date.now() - trying > 15000 && trying) cb.fail('Não consegui ligar os dois telemóveis. Tenta com ambos na mesma rede Wi-Fi.');
      else if (seen && Date.now() - trying > 4000) dial();
    }
  }, 1000);

  joinCode ? openGuest() : openHost();
  return { send, close() { closed = true; clearInterval(beat); send({ t: 'bye' }); const p = peer; setTimeout(() => p.destroy(), 200); } };
}
