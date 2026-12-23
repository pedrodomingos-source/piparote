// Motor do jogo: física e regras. Sem ecrã nem rede, para poder ser testado à parte.
// Equipa 0 defende a baliza de baixo (y = H); equipa 1 defende a de cima (y = 0).

export const W = 90, H = 140;
export const R = 3, BR = 1.6;            // raio da base das figuras e da bola
export const GOAL = 12;                  // meia largura da baliza
export const ZONE = 38;                  // profundidade da zona de remate
export const VMAX = 115;                 // velocidade máxima de um piparote
export const GK_RANGE = GOAL + 1;        // até onde o guarda-redes desliza
export const AREA_W = 25, AREA_D = 22;    // grande área: meia largura e profundidade
const PEN_D = 15;                        // marca de penálti
export const MAX_TOUCHES = 3;
export const HALF_TIME = 300, ATTACK_TIME = 25, BLOCK_TIME = 10;

const DT = 1 / 240;
const FENCE = 8;                         // margem à volta do campo
const FIG_DECEL = 60, BALL_DECEL = 20, BALL_DRAG = 0.55;
const FIG_M = 1, BALL_M = 0.25;
const GK_SPEED = 75;
const POSTS = [[W / 2 - GOAL, 0], [W / 2 + GOAL, 0], [W / 2 - GOAL, H], [W / 2 + GOAL, H]];
const BALL = 22;                         // índice da bola em g.b

export const teamOf = i => (i < 11 ? 0 : 1);
export const isKeeper = i => i === 0 || i === 11;
const ownY = (side, d) => (side === 0 ? H - d : d);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createGame() {
  const g = {
    b: [], phase: 'attack', turn: 0, mode: null, score: [0, 0], half: 1,
    clock: HALF_TIME, timer: ATTACK_TIME, lastFig: -1, touches: 0,
    gk: [W / 2, W / 2], ev: { n: 0, k: 'start', s: 0 }, hits: 0,
    acc: 0, moveT: 0, shotOk: false, flicked: -1, own: false, last: -1, foul: false, saved: null,
    hitBall: false, fault: null, pen: false,
  };
  for (let i = 0; i < 23; i++) {
    g.b.push({ x: 0, y: 0, vx: 0, vy: 0, w: 0, r: i === BALL ? BR : R, m: i === BALL ? BALL_M : FIG_M });
  }
  kickoff(g, 0);
  return g;
}

const event = (g, k, s) => { g.ev = { n: g.ev.n + 1, k, s }; };

function stopAll(g) { for (const o of g.b) o.vx = o.vy = o.w = 0; }

function kickoff(g, side) {
  for (const s of [0, 1]) {
    const o = s * 11, at = (i, x, d) => { g.b[o + i].x = s === 0 ? x : W - x; g.b[o + i].y = ownY(s, d); };
    at(0, W / 2, 3.5);
    [14, 34, 56, 76].forEach((x, i) => { at(1 + i, x, 22); at(5 + i, x, 44); });
    if (s === side) { at(9, W / 2, 63.5); at(10, 60, 62); } else { at(9, 30, 55); at(10, 60, 55); }
  }
  g.b[BALL].x = W / 2; g.b[BALL].y = H / 2;
  stopAll(g);
  give(g, side);
}

// Entrega a posse a uma equipa.
function give(g, side) {
  g.phase = 'attack'; g.turn = side; g.timer = ATTACK_TIME;
  g.lastFig = -1; g.touches = 0; g.mode = null; g.pen = false;
}

// Reposição: bola parada, a figura mais próxima vai para trás dela e os adversários afastam-se.
function restart(g, side, x, y, tx, ty, pen = false) {
  stopAll(g);
  const ball = g.b[BALL];
  ball.x = x; ball.y = y;
  let k = -1, best = Infinity;
  for (let i = side * 11 + 1; i < side * 11 + 11; i++) {
    const d = Math.hypot(g.b[i].x - x, g.b[i].y - y);
    if (d < best) { best = d; k = i; }
  }
  const l = Math.hypot(x - tx, y - ty) || 1;
  g.b[k].x = x + (x - tx) / l * 6; g.b[k].y = y + (y - ty) / l * 6;
  for (let it = 0; it < 200; it++) {
    for (let i = 0; i < 22; i++) {
      const p = g.b[i];
      if (i === k || isKeeper(i)) continue;
      push(p, ball, teamOf(i) === side ? 7 : 13);
      for (let j = 0; j < 22; j++) if (j !== i) push(p, g.b[j], 2 * R + 0.3);
      if (pen) { // no penálti, só o marcador e o guarda-redes ficam na área
        const d = side === 0 ? p.y : H - p.y;
        if (d < AREA_D + R + 1 && Math.abs(p.x - W / 2) < AREA_W + R + 1) p.y = ownY(1 - side, AREA_D + R + 1);
      }
      p.x = clamp(p.x, R, W - R); p.y = clamp(p.y, R, H - R);
    }
  }
  give(g, side);
}

// Falta: livre no sítio do contacto, ou penálti se for na área de quem a fez.
function whistle(g, { by, x, y }) {
  const to = 1 - by, depth = by === 0 ? H - y : y;
  if (depth < AREA_D && Math.abs(x - W / 2) < AREA_W) {
    event(g, 'pen', to);
    restart(g, to, W / 2, ownY(by, PEN_D), W / 2, ownY(by, 0), true);
    g.pen = true;
    return;
  }
  event(g, 'free', to);
  // longe da própria linha de fundo, para o marcador caber atrás da bola
  const d = clamp(H - depth, 16.5, H - 3);
  restart(g, to, clamp(x, 3, W - 3), ownY(to, d), W / 2, ownY(by, 0));
}

function push(p, q, min) {
  const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
  if (d >= min) return;
  if (d < 1e-6) { p.x += min; return; }
  p.x = q.x + dx / d * min; p.y = q.y + dy / d * min;
}

// Quem pode dar um piparote agora (-1 = ninguém).
export function activeSide(g) {
  return g.phase === 'attack' ? g.turn : g.phase === 'block' ? 1 - g.turn : -1;
}
export function canFlick(g, side, i) {
  return Number.isInteger(i) && i >= 0 && i < 22 && activeSide(g) === side && teamOf(i) === side && !isKeeper(i)
    && !(g.phase === 'attack' && i === g.lastFig && g.touches >= MAX_TOUCHES);
}
export function inShotZone(g, side) {
  const y = g.b[BALL].y;
  return side === 0 ? y <= ZONE : y >= H - ZONE;
}

export function flick(g, side, i, vx, vy, spin) {
  if (!canFlick(g, side, i) || ![vx, vy, spin].every(Number.isFinite)) return false;
  const v = Math.hypot(vx, vy);
  if (v < 1) return false;
  const k = Math.min(1, VMAX / v), p = g.b[i];
  p.vx = vx * k; p.vy = vy * k; p.w = clamp(spin, -1, 1);
  g.mode = g.phase; g.phase = 'moving'; g.moveT = 0; g.flicked = i;
  g.own = false; g.last = -1; g.foul = false;
  g.hitBall = false; g.fault = null; g.pen = false;
  g.shotOk = inShotZone(g, side);
  g.saved = g.b.map(o => [o.x, o.y]);
  return true;
}

export function pass(g, side) {
  if (g.phase !== 'block' || side !== 1 - g.turn) return false;
  g.phase = 'attack'; g.timer = ATTACK_TIME;
  return true;
}

export function setKeeper(g, side, x) {
  if ((side === 0 || side === 1) && Number.isFinite(x)) g.gk[side] = clamp(x, W / 2 - GK_RANGE, W / 2 + GK_RANGE);
}

// Movimento de uma figura sozinha; também serve para desenhar a previsão da trajetória.
export function slide(p, dt) {
  const v = Math.hypot(p.vx, p.vy);
  if (v === 0) return;
  const nv = Math.max(0, v - FIG_DECEL * dt);
  const a = p.w * 1.9 * dt, c = Math.cos(a), s = Math.sin(a), k = nv / v;
  const vx = p.vx * k, vy = p.vy * k;
  p.vx = vx * c - vy * s; p.vy = vx * s + vy * c;
  p.x += p.vx * dt; p.y += p.vy * dt;
}

export function update(g, dt) {
  if (g.phase === 'over') return;
  g.acc += Math.min(dt, 0.1);
  while (g.acc >= DT) { g.acc -= DT; tick(g); if (g.phase === 'over') return; }
}

function tick(g) {
  if (g.phase === 'goal') {
    g.timer -= DT;
    if (g.timer <= 0) { if (g.clock <= 0) endHalf(g); else kickoff(g, g.turn); }
    return;
  }
  g.clock = Math.max(0, g.clock - DT);
  moveKeepers(g);
  if (g.phase === 'moving') { physics(g); return; }
  if (g.clock <= 0 && !g.pen) { endHalf(g); return; }   // um penálti marcado ainda se bate
  g.timer -= DT;
  if (g.timer > 0) return;
  if (g.phase === 'block') pass(g, 1 - g.turn);
  else { event(g, 'timeout', g.turn); give(g, 1 - g.turn); }
}

function endHalf(g) {
  if (g.half === 1) {
    g.half = 2; g.clock = HALF_TIME;
    event(g, 'half', 0);
    kickoff(g, 1);
  } else { g.phase = 'over'; event(g, 'over', 0); }
}

function moveKeepers(g) {
  const live = g.phase === 'moving' && g.mode === 'attack';
  for (const s of [0, 1]) {
    const k = g.b[s * 11], d = clamp(g.gk[s] - k.x, -GK_SPEED * DT, GK_SPEED * DT);
    k.vx = live ? d / DT : 0; k.vy = 0;
    if (d === 0) continue;
    const nx = k.x + d;
    // Com a bola parada o guarda-redes não pode empurrar nada.
    if (!live && g.b.some(o => o !== k && Math.hypot(o.x - nx, o.y - k.y) < o.r + R
      && Math.abs(o.x - nx) < Math.abs(o.x - k.x))) { k.vx = 0; continue; }
    k.x = nx;
  }
}

function physics(g) {
  const ball = g.b[BALL];
  g.moveT += DT;
  for (let i = 0; i < 22; i++) {
    if (isKeeper(i)) continue;
    const p = g.b[i];
    slide(p, DT);
    if (p.x < -FENCE + R) { p.x = -FENCE + R; p.vx = Math.abs(p.vx) * 0.4; }
    if (p.x > W + FENCE - R) { p.x = W + FENCE - R; p.vx = -Math.abs(p.vx) * 0.4; }
    if (p.y < -FENCE + R) { p.y = -FENCE + R; p.vy = Math.abs(p.vy) * 0.4; }
    if (p.y > H + FENCE - R) { p.y = H + FENCE - R; p.vy = -Math.abs(p.vy) * 0.4; }
  }
  const v = Math.hypot(ball.vx, ball.vy);
  if (v > 0) {
    const k = Math.max(0, v - (BALL_DECEL + BALL_DRAG * v) * DT) / v;
    ball.vx *= k; ball.vy *= k; ball.x += ball.vx * DT; ball.y += ball.vy * DT;
  }
  for (let i = 0; i < 23; i++) {
    for (let j = i + 1; j < 23; j++) collide(g, i, j);
    if (!isKeeper(i)) for (const [x, y] of POSTS) post(g.b[i], x, y);
  }

  if (g.fault) { whistle(g, g.fault); return; }
  if (g.foul) { // bloqueio irregular: volta tudo atrás e o ataque continua
    g.saved.forEach(([x, y], i) => { if (!isKeeper(i)) { g.b[i].x = x; g.b[i].y = y; } });
    stopAll(g);
    event(g, 'foul', 1 - g.turn);
    g.phase = 'attack'; g.timer = ATTACK_TIME;
    return;
  }
  if (g.mode === 'attack' && checkOut(g)) return;

  const still = g.b.every((o, i) => isKeeper(i) || Math.hypot(o.vx, o.vy) < 0.5);
  if (still || g.moveT > 9) settle(g);
}

function settle(g) {
  stopAll(g);
  if (g.mode === 'block') { g.phase = 'attack'; g.timer = ATTACK_TIME; return; }
  if (g.own && g.last === g.turn) {
    g.touches = g.flicked === g.lastFig ? g.touches + 1 : 1;
    g.lastFig = g.flicked;
    g.phase = 'block'; g.timer = BLOCK_TIME;
  } else {
    event(g, g.own ? 'lost' : 'miss', g.turn);
    give(g, 1 - g.turn);
  }
}

function collide(g, i, j) {
  const a = g.b[i], b = g.b[j];
  const dx = b.x - a.x, dy = b.y - a.y, min = a.r + b.r, d2 = dx * dx + dy * dy;
  if (d2 >= min * min || d2 === 0) return;
  const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
  const ia = isKeeper(i) ? 0 : 1 / a.m, ib = isKeeper(j) ? 0 : 1 / b.m, sum = ia + ib;
  if (sum === 0) return;
  const over = min - d;
  a.x -= nx * over * ia / sum; a.y -= ny * over * ia / sum;
  b.x += nx * over * ib / sum; b.y += ny * over * ib / sum;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const imp = -(1 + (j === BALL ? 0.6 : 0.5)) * rel / sum;
    a.vx -= imp * nx * ia; a.vy -= imp * ny * ia;
    b.vx += imp * nx * ib; b.vy += imp * ny * ib;
    a.w *= 0.4; b.w *= 0.4;
    if (rel < -3) g.hits++;
  }
  if (j === BALL && i === g.flicked) g.hitBall = true;
  if ((i === g.flicked || j === g.flicked) && j !== BALL && teamOf(i) !== teamOf(j) && !g.hitBall && !g.fault) {
    g.fault = { by: teamOf(g.flicked), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  if (j === BALL) {
    g.last = teamOf(i);
    if (g.last === g.turn) g.own = true;
  }
  if (g.mode === 'block' && (j === BALL || teamOf(i) !== teamOf(j))) g.foul = true;
}

function post(o, x, y) {
  const dx = o.x - x, dy = o.y - y, d = Math.hypot(dx, dy), min = o.r + 0.6;
  if (d >= min || d === 0) return;
  const nx = dx / d, ny = dy / d, v = o.vx * nx + o.vy * ny;
  o.x = x + nx * min; o.y = y + ny * min;
  if (v < 0) { o.vx -= 1.6 * v * nx; o.vy -= 1.6 * v * ny; }
}

function checkOut(g) {
  const { x, y } = g.b[BALL], last = g.last < 0 ? g.turn : g.last;
  if (y < -BR || y > H + BR) {
    const def = y < 0 ? 1 : 0, att = 1 - def, out = Math.sign(x - W / 2) || 1;
    if (Math.abs(x - W / 2) < GOAL) {
      if (last === def || (att === g.turn && g.shotOk)) {
        g.score[att]++;
        event(g, 'goal', att);
        stopAll(g);
        g.phase = 'goal'; g.timer = 3; g.turn = def;
        return true;
      }
      event(g, 'far', att);
    } else if (last === def) {
      event(g, 'corner', att);
      restart(g, att, out > 0 ? W - 2 : 2, ownY(def, 2), W / 2, ownY(def, 14));
      return true;
    } else event(g, 'goalkick', def);
    restart(g, def, W / 2 + out * 14, ownY(def, 14), W / 2 + out * 14, H / 2);
    return true;
  }
  if (x < -BR || x > W + BR) {
    event(g, 'throw', 1 - last);
    restart(g, 1 - last, x < 0 ? 1.5 : W - 1.5, clamp(y, 6, H - 6), W / 2, clamp(y, 6, H - 6));
    return true;
  }
  return false;
}

// Estado compacto para enviar ao outro telemóvel.
const r2 = v => Math.round(v * 100) / 100;
export function snapshot(g) {
  return {
    t: 's', p: g.b.flatMap(o => [r2(o.x), r2(o.y)]), phase: g.phase, turn: g.turn, mode: g.mode,
    score: g.score, half: g.half, clock: r2(g.clock), timer: r2(g.timer),
    lastFig: g.lastFig, touches: g.touches, ev: g.ev, hits: g.hits,
  };
}
