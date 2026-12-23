import * as E from './engine.js';
import { connect } from './net.js';
import { createScene } from './scene.js';

const $ = id => document.getElementById(id);
const { W, H, R } = E;
const NAMES = ['Vermelhos', 'Azuis'];
const PULL = 120;                        // píxeis de puxão para a força máxima

let hostCode = '';
let mode = null;                         // 'host' | 'guest' | 'local'
let me = 0, game = null, view = null, net = null, linked = true;
let far = false, follow = true, spin = 0, aim = null;
const gkVal = [0, 0];
let seenEv = -1, seenHits = 0, sentAt = 0, last = 0, wake = null, toastT = 0;

/* ---------- Menu e ligação ---------- */

function showMenu(text) {
  if (net) net.close();
  net = null; mode = null; game = view = aim = null;
  if (wake) { wake.release().catch(() => {}); wake = null; }
  $('menu').hidden = false; $('game').hidden = true;
  $('home').hidden = false; $('lobby').hidden = true;
  if (text) { $('home').hidden = true; $('lobby').hidden = false; lobby(text); }
}
function lobby(text, code = '') {
  $('home').hidden = true; $('lobby').hidden = false;
  $('lobbyText').textContent = text; $('bigcode').textContent = code;
  $('share').hidden = !code; $('cancel').textContent = net ? 'Cancelar' : 'Voltar';
}

function link(joinCode) {
  if (net) net.close();
  mode = joinCode ? 'guest' : 'host';
  me = joinCode ? 1 : 0;
  net = connect(joinCode, {
    code: c => { hostCode = c; if (!game) lobby('Envia este código ao teu adversário:', c); },
    up: () => { linked = true; if (mode === 'host' && !game) begin(); if (mode === 'guest' && !view) lobby('Ligado. A entrar em campo…'); },
    down: () => { linked = false; aim = null; },
    data: onData,
    fail: text => { const n = net; net = null; if (n) n.close(); showMenu(text); },
  });
  lobby(joinCode ? 'A procurar a partida…' : 'A preparar a partida…');
}

function onData(m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'bye') { showMenu('O adversário saiu da partida.'); return; }
  if (mode === 'guest') { if (m.t === 's') receive(m); return; }
  if (!game) return;
  if (m.t === 'flick') E.flick(game, 1, m.i, m.vx, m.vy, m.spin);
  else if (m.t === 'pass') E.pass(game, 1);
  else if (m.t === 'gk') E.setKeeper(game, 1, m.x);
  else if (m.t === 'again' && game.phase === 'over') begin();
}

function receive(m) {
  if (!view) { view = m; view.r = m.p.slice(); enter(); }
  else { const r = view.r; view = m; view.r = r; }
}

function begin() { game = E.createGame(); view = E.snapshot(game); view.r = view.p; linked = true; enter(); }

function enter() {
  $('menu').hidden = true; $('game').hidden = false;
  $('n0').textContent = NAMES[0]; $('n1').textContent = NAMES[1];
  seenEv = view.ev.n; seenHits = view.hits; gkVal[0] = gkVal[1] = 0; $('gk').value = 0;
  if (!scene) {
    try { scene = createScene(canvas); } catch { showMenu('Este telemóvel não consegue mostrar gráficos 3D.'); return; }
  }
  setSpin(0); fingers.clear(); aim = null; resize(); resetCam();
  let known = false; try { known = localStorage.vista; localStorage.vista = 1; } catch { /* sem memória */ }
  if (!known) toast('Dois dedos: afasta para aproximar, torce para rodar', '', 4500);
  keepAwake();
}
async function keepAwake() { try { wake = await navigator.wakeLock.request('screen'); } catch { /* sem suporte */ } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && view) keepAwake(); });

$('create').onclick = () => { audio(); link(null); };
$('join').onsubmit = e => {
  e.preventDefault(); audio();
  const c = $('code').value.trim().toUpperCase();
  if (/^[A-Z0-9]{5}$/.test(c)) link(c); else $('code').focus();
};
$('local').onclick = () => { audio(); mode = 'local'; me = 0; begin(); };
$('cancel').onclick = () => showMenu();
$('quit').onclick = () => { if (confirm('Sair da partida?')) showMenu(); };
$('again').onclick = () => { if (mode === 'guest') net.send({ t: 'again' }); else begin(); };
$('share').onclick = async () => {
  const code = $('bigcode').textContent, url = location.href.split('#')[0] + '#' + code;
  const text = `Joga Piparote comigo! Código: ${code}`;
  try {
    if (navigator.share) await navigator.share({ title: 'Piparote', text, url });
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('lobbyText').textContent = 'Convite copiado. O código é:'; }
  } catch { /* partilha cancelada */ }
};

/* ---------- Instalação ---------- */

let prompt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('install').hidden = false; });
$('install').onclick = async () => { if (prompt) { prompt.prompt(); await prompt.userChoice; prompt = null; $('install').hidden = true; } };
if (/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone) $('ios').hidden = false;
if ('serviceWorker' in navigator && location.hostname !== 'localhost') navigator.serviceWorker.register('sw.js');

/* ---------- Vista: cada telemóvel tem a sua câmara ---------- */

const canvas = $('pitch');
let scene = null, cw = 0, ch = 0;
function resize() {
  const r = $('stage').getBoundingClientRect();
  if (!r.width || !r.height) return;
  cw = r.width; ch = r.height; scene.resize(cw, ch);
}
new ResizeObserver(() => { if (view) resize(); }).observe($('stage'));

const TILT = 0.9, MIN_DIST = 32;
const cam = { x: 0, z: 0, yaw: 0, pitch: TILT, dist: 120 };     // onde a câmara está
const want = { yaw: 0, pitch: TILT, dist: 120 };                // para onde vai
const homeYaw = () => (me === 1 ? Math.PI : 0);                 // cada um começa atrás da sua baliza
const ballAt = () => ({ x: view.r[44], y: view.r[45] });
const clampPitch = p => Math.max(0.3, Math.min(1.53, p));

function resetCam() {
  far = false; follow = true;
  want.yaw = cam.yaw = homeYaw(); want.pitch = cam.pitch = TILT; want.dist = scene.nearDist();
  const b = ballAt(); cam.x = b.x - W / 2; cam.z = b.y - H / 2;
  cam.dist = scene.fit(cam.yaw, cam.pitch).dist;                // entra com o campo todo e aproxima
}
function levelCam() {                                           // repõe a rotação pelo caminho mais curto
  const turn = 2 * Math.PI;
  want.yaw = homeYaw() + Math.round((want.yaw - homeYaw()) / turn) * turn; want.pitch = TILT;
}
function clampPan() { cam.x = Math.max(-W / 2, Math.min(W / 2, cam.x)); cam.z = Math.max(-H / 2, Math.min(H / 2, cam.z)); }
function panBy(dx, dy) {
  const u = scene.unitsPerPixel(cam.dist), f = dy * u / Math.max(0.35, Math.sin(cam.pitch)), r = dx * u, s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  cam.x -= r * c + f * s; cam.z -= -r * s + f * c; clampPan();
}
function rotateBy(yaw, pitch) { want.yaw += yaw; want.pitch = clampPitch(want.pitch + pitch); }
function zoomBy(k) {
  const max = scene.fit(want.yaw, want.pitch).dist;
  if (far) { if (k >= 1) return; far = false; follow = true; want.dist = cam.dist; }
  want.dist = Math.max(MIN_DIST, want.dist * k);
  if (want.dist >= max) { far = true; want.dist = scene.nearDist(); }
}
function moveCam(dt) {
  if (aim) return;                       // não mexer o campo debaixo do dedo
  twoFingers();
  const k = 1 - Math.exp(-dt * 6), q = 1 - Math.exp(-dt * 20);
  cam.yaw += (want.yaw - cam.yaw) * q; cam.pitch += (want.pitch - cam.pitch) * q;
  if (far) {
    const f = scene.fit(cam.yaw, cam.pitch);
    cam.dist += (f.dist - cam.dist) * k; cam.x += (f.x - cam.x) * k; cam.z += (f.z - cam.z) * k;
    return;
  }
  cam.dist += (want.dist - cam.dist) * q * 0.6;
  if (follow) { const b = ballAt(); cam.x += (b.x - W / 2 - cam.x) * k; cam.z += (b.y - H / 2 - cam.z) * k; clampPan(); }
}
$('view').onclick = () => {
  if (!far && !follow) follow = true;
  else { far = !far; follow = true; }
};

// Botão de rodar: arrastar roda e inclina; um toque repõe a vista.
let dial = null;
$('rotate').addEventListener('pointerdown', e => { dial = { x: e.clientX, y: e.clientY, moved: 0 }; $('rotate').setPointerCapture(e.pointerId); });
$('rotate').addEventListener('pointermove', e => {
  if (!dial) return;
  const dx = e.clientX - dial.x, dy = e.clientY - dial.y;
  dial.moved += Math.hypot(dx, dy); dial.x = e.clientX; dial.y = e.clientY;
  if (dial.moved > 5) rotateBy(-dx * 0.012, dy * 0.008);
});
$('rotate').addEventListener('pointerup', () => { if (dial && dial.moved <= 5) levelCam(); dial = null; });
$('rotate').addEventListener('pointercancel', () => { dial = null; });
$('rotate').addEventListener('keydown', e => {
  const a = { ArrowLeft: [0.2, 0], ArrowRight: [-0.2, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] }[e.key];
  if (a) { e.preventDefault(); rotateBy(...a); } else if (e.key === 'Enter' || e.key === ' ') levelCam();
});

/* ---------- Toque ---------- */

const controls = () => {                 // equipa que este ecrã pode jogar agora
  const s = E.activeSide(view);
  return linked && (mode === 'local' || s === me) ? s : -1;
};
const keeperSide = () => (mode === 'local' ? 1 - view.turn : me);

const fingers = new Map();               // dedos no campo, sem contar o que faz pontaria
let pinch = null, slid = false;
const pos = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
const segDist = (x, y, [ax, ay], [bx, by]) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy);
};
function pick(x, y) {
  const side = controls();
  let best = -1, bd = Math.max(24, R / scene.unitsPerPixel(cam.dist) * 1.2);
  if (side >= 0) for (let i = 0; i < 22; i++) {
    if (!E.canFlick(view, side, i)) continue;
    const d = segDist(x, y, scene.screen(view.r[2 * i], view.r[2 * i + 1], 0.5), scene.screen(view.r[2 * i], view.r[2 * i + 1], 8.5));
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}
canvas.addEventListener('pointerdown', e => {
  if (!view) return;
  canvas.setPointerCapture(e.pointerId);
  const [x, y] = pos(e);
  if (aim) { fingers.set(aim.id, { x: aim.x + aim.dx, y: aim.y + aim.dy }); aim = null; }   // segundo dedo cancela a pontaria
  else if (!fingers.size && e.button === 0) {
    const i = pick(x, y);
    if (i >= 0) { aim = { id: e.pointerId, i, x, y, dx: 0, dy: 0 }; return; }
  }
  if (fingers.size < 2) fingers.set(e.pointerId, { x, y, turn: e.button === 2 });
  pinch = null; slid = false;
});
canvas.addEventListener('pointermove', e => {
  const [x, y] = pos(e);
  if (aim && e.pointerId === aim.id) { aim.dx = x - aim.x; aim.dy = y - aim.y; return; }
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const dx = x - f.x, dy = y - f.y;
  if (fingers.size === 1) {
    if (!slid && Math.hypot(dx, dy) < 6) return;
    slid = true;
    if (f.turn || far) rotateBy(-dx * 0.008, dy * 0.006);       // com o campo todo à vista, um dedo roda
    else { follow = false; panBy(dx, dy); }
  }
  f.x = x; f.y = y;
});
const lift = e => { if (fingers.delete(e.pointerId)) { pinch = null; slid = false; } };
canvas.addEventListener('pointerup', e => {
  if (aim && e.pointerId === aim.id) { const v = aimVel(), i = aim.i; aim = null; if (v) doFlick(i, v[0], v[1]); }
  lift(e);
});
canvas.addEventListener('pointercancel', e => { if (aim && e.pointerId === aim.id) aim = null; lift(e); });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('wheel', e => { e.preventDefault(); if (view) zoomBy(Math.exp(e.deltaY * 0.0012)); }, { passive: false });

// Dois dedos: afastar aproxima, torcer roda, deslizar os dois na vertical inclina.
function twoFingers() {
  if (fingers.size !== 2) return;
  const [a, b] = [...fingers.values()].map(f => ({ x: f.x, y: f.y }));
  const now = { a, b, d: Math.hypot(a.x - b.x, a.y - b.y), t: Math.atan2(b.y - a.y, b.x - a.x) };
  if (pinch) {
    let turn = now.t - pinch.t;
    if (turn > Math.PI) turn -= 2 * Math.PI; if (turn < -Math.PI) turn += 2 * Math.PI;
    const ya = a.y - pinch.a.y, yb = b.y - pinch.b.y;
    rotateBy(turn, ya * yb > 0 ? Math.sign(ya) * Math.min(Math.abs(ya), Math.abs(yb)) * 0.007 : 0);
    if (now.d > 20 && pinch.d > 20 && Math.abs(now.d - pinch.d) > 0.3) zoomBy(pinch.d / now.d);
  }
  pinch = now;
}

function aimVel() {
  const d = Math.hypot(aim.dx, aim.dy);
  if (d < 14) return null;
  const v = Math.max(8, Math.min(1, (d - 14) / PULL) * E.VMAX);
  // do ecrã para o campo, descontando a inclinação da câmara
  const r = aim.dx, f = aim.dy / Math.max(0.35, Math.sin(cam.pitch)), s = Math.sin(cam.yaw), c = Math.cos(cam.yaw);
  const wx = r * c + f * s, wy = -r * s + f * c, l = Math.hypot(wx, wy);
  return [-wx / l * v, -wy / l * v, v / E.VMAX];
}
function aimPath() {                     // previsão: só parte do caminho
  const v = aim && aimVel();
  if (!v) return null;
  const p = { x: view.r[2 * aim.i], y: view.r[2 * aim.i + 1], vx: v[0], vy: v[1], w: spin }, path = [];
  const reach = v[2] * v[2] * E.VMAX * E.VMAX / 120 * 0.65;
  let run = 0, mark = R + 2.5;
  while (run < reach) {
    const x = p.x, y = p.y;
    E.slide(p, 1 / 240);
    const d = Math.hypot(p.x - x, p.y - y);
    if (!d) break;
    run += d;
    if (run >= mark) { path.push([p.x, p.y]); mark += 2.4; }
  }
  return { i: aim.i, path, power: v[2] };
}
function doFlick(i, vx, vy) {
  const side = controls();
  if (side < 0) return;
  if (mode === 'guest') net.send({ t: 'flick', i, vx, vy, spin }); else E.flick(game, side, i, vx, vy, spin);
  setSpin(0); follow = true;
}
function setSpin(s) { spin = s; for (const b of $('spin').children) b.setAttribute('aria-pressed', String(+b.dataset.s === s)); }
$('spin').onclick = e => { if (e.target.dataset.s) setSpin(+e.target.dataset.s); };
$('pass').onclick = () => { if (mode === 'guest') net.send({ t: 'pass' }); else E.pass(game, controls()); };
// A barra segue sempre a direita e a esquerda do ecrã, mesmo com a vista rodada.
let gkDrag = 0;
const gkSign = () => gkDrag || (Math.cos(cam.yaw) >= 0 ? 1 : -1);
$('gk').addEventListener('pointerdown', () => { gkDrag = gkSign(); });
for (const t of ['pointerup', 'pointercancel']) $('gk').addEventListener(t, () => { gkDrag = 0; });
$('gk').oninput = () => {
  const s = keeperSide(), x = W / 2 + gkSign() * $('gk').value / 100 * E.GK_RANGE;
  gkVal[s] = gkSign() * $('gk').value;
  if (mode === 'guest') net.send({ t: 'gk', x }); else E.setKeeper(game, s, x);
};

/* ---------- Som ---------- */

let ac = null;
function audio() { try { ac = ac || new AudioContext(); ac.resume(); } catch { /* sem som */ } }
function tone(f, len, vol, type = 'triangle') {
  if (!ac) return;
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len);
}

/* ---------- Mensagens ---------- */

function toast(text, cls, ms) {
  $('toast').textContent = text; $('toast').className = 'on' + cls;
  clearTimeout(toastT); toastT = setTimeout(() => { $('toast').className = ''; }, ms);
}
function announce(ev) {
  const mine = ev.s === me, n = NAMES[ev.s], duo = mode === 'local';
  const say = (a, b, c) => (duo ? c : mine ? a : b);
  const text = {
    goal: 'GOLO!',
    far: 'Não vale: remate fora da zona',
    miss: say('Falhaste a bola', 'O adversário falhou a bola', `${n} falharam a bola`),
    lost: say('Perdeste a bola', 'Ganhaste a bola', `${n} perderam a bola`),
    timeout: say('Acabou o teu tempo', 'O adversário demorou demais', `${n} sem tempo`),
    foul: 'Bloqueio irregular: volta tudo atrás',
    free: say('Falta! Livre para ti', 'Falta! Livre para o adversário', `Falta! Livre: ${n}`),
    pen: say('Penálti para ti!', 'Penálti para o adversário!', `Penálti: ${n}!`),
    corner: say('Canto para ti', 'Canto para o adversário', `Canto: ${n}`),
    goalkick: say('Pontapé de baliza para ti', 'Pontapé de baliza do adversário', `Pontapé de baliza: ${n}`),
    throw: say('Lançamento para ti', 'Lançamento do adversário', `Lançamento: ${n}`),
    half: 'Segunda parte',
  }[ev.k];
  if (!text) return;
  toast(text, ev.k === 'goal' ? ' big' : '', ev.k === 'goal' ? 2600 : 1900);
  if (ev.k === 'goal') { [440, 554, 659].forEach((f, i) => setTimeout(() => tone(f, 0.5, 0.2, 'square'), i * 130)); navigator.vibrate?.([80, 60, 160]); }
}

const setText = (id, t) => { if ($(id).textContent !== t) $(id).textContent = t; };
function hud() {
  const side = E.activeSide(view), act = controls(), duo = mode === 'local';
  setText('s0', String(view.score[0])); setText('s1', String(view.score[1]));
  const c = Math.ceil(view.clock);
  setText('clock', `${view.half}.ª ${Math.floor(c / 60)}:${String(c % 60).padStart(2, '0')}`);
  let what = '';
  if (!linked) what = mode === 'host' ? `Ligação perdida. Código para voltar: ${hostCode}` : 'Ligação perdida. A tentar de novo…';
  else if (view.phase === 'moving') what = 'Bola a rolar…';
  else if (view.phase === 'goal') what = 'Golo!';
  else if (view.phase === 'over') what = 'Fim do jogo';
  else if (view.phase === 'attack') {
    const zone = E.inShotZone({ b: { 22: ballAt() } }, side);
    what = duo ? `${NAMES[side]} atacam` : act >= 0 ? 'A tua vez' : 'O adversário ataca';
    if (zone) what += duo || act >= 0 ? ': podes rematar!' : ': atenção à baliza!';
  } else what = duo ? `${NAMES[side]} podem bloquear` : act >= 0 ? 'Podes bloquear' : 'O adversário pode bloquear';
  setText('what', what);
  setText('timer', side >= 0 && linked ? `${Math.ceil(view.timer)} s` : '');
  $('status').classList.toggle('mine', act >= 0);

  const attacking = view.phase === 'attack' && act >= 0;
  $('spin').hidden = !attacking; $('defend').hidden = attacking;
  $('pass').hidden = !(view.phase === 'block' && act >= 0);
  if (!attacking && !gkDrag) $('gk').value = gkSign() * gkVal[keeperSide()];
  setText('view', !far && !follow ? 'Ir para a bola' : far ? 'Ver de perto' : 'Campo todo');

  const over = view.phase === 'over';
  $('overlay').hidden = !over;
  if (over) {
    const [a, b] = view.score;
    setText('overText', `${a === b ? 'Empate' : duo ? `Ganharam os ${NAMES[a > b ? 0 : 1]}` : (a > b ? 0 : 1) === me ? 'Ganhaste!' : 'Perdeste'} ${a}:${b}`);
  }
}

/* ---------- Ciclo ---------- */

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (!view) return;
  if (mode !== 'guest') {
    if (linked) E.update(game, dt);
    view = E.snapshot(game); view.r = view.p;
    if (mode === 'host' && now - sentAt > (view.phase === 'moving' ? 32 : 90)) { sentAt = now; net.send(E.snapshot(game)); }
  } else {
    const k = 1 - Math.exp(-dt * 25);
    for (let i = 0; i < 46; i++) view.r[i] += (view.p[i] - view.r[i]) * k;
  }
  if (aim && !E.canFlick(view, controls(), aim.i)) aim = null;
  if (view.ev.n < seenEv) { seenEv = view.ev.n; seenHits = view.hits; }   // jogo novo
  if (view.ev.n !== seenEv) { seenEv = view.ev.n; announce(view.ev); }
  if (view.hits > seenHits) tone(520, 0.07, 0.25);
  seenHits = view.hits;
  moveCam(dt); hud();
  const act = controls();
  scene.update(view.r, dt, i => act >= 0 && E.canFlick(view, act, i), aimPath());
  scene.render(cam);
}
requestAnimationFrame(frame);

const invite = location.hash.slice(1).toUpperCase();
if (/^[A-Z0-9]{5}$/.test(invite)) { history.replaceState(null, '', location.pathname + location.search); $('code').value = invite; link(invite); }
if (location.hostname === 'localhost') window.piparote = { get view() { return view; }, get game() { return game; }, get scene() { return scene; }, cam, want };
