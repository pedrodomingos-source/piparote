import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../piparote/engine.js';

const teamOf = E.teamOf;
const run = (g, cond, max = 15) => { for (let t = 0; t < max && !cond(g); t += 1 / 60) E.update(g, 1 / 60); assert.ok(cond(g), 'não chegou ao estado esperado: ' + g.phase); };
const done = g => g.phase !== 'moving';
// Campo vazio à volta da jogada: arruma toda a gente nas laterais.
function clear(g) {
  for (let i = 0; i < 22; i++) if (!E.isKeeper(i)) { g.b[i].x = i < 11 ? 3 : E.W - 3; g.b[i].y = 10 + (i % 11) * 11; }
}
function setup(bx, by, fx, fy) {
  const g = E.createGame(); clear(g);
  g.b[22].x = bx; g.b[22].y = by; g.b[9].x = fx; g.b[9].y = fy;
  return g;
}

test('acertar na bola mantém a posse e dá um bloqueio à defesa', () => {
  const g = E.createGame();
  assert.ok(E.flick(g, 0, 9, 0, -30, 0)); run(g, done);
  assert.equal(g.phase, 'block'); assert.equal(g.turn, 0); assert.equal(g.touches, 1);
  assert.ok(!E.flick(g, 0, 9, 0, -30, 0), 'o atacante não joga durante o bloqueio');
  assert.ok(E.pass(g, 1)); assert.equal(g.phase, 'attack');
});
test('falhar a bola perde a posse', () => {
  const g = E.createGame(); E.flick(g, 0, 9, 0, 30, 0); run(g, done);
  assert.equal(g.turn, 1); assert.equal(g.ev.k, 'miss');
});
test('só se joga com as próprias figuras, na própria vez, com valores válidos', () => {
  const g = E.createGame();
  assert.ok(!E.flick(g, 1, 12, 0, 30, 0)); assert.ok(!E.flick(g, 0, 12, 0, 30, 0));
  assert.ok(!E.flick(g, 0, 0, 0, 30, 0)); assert.ok(!E.flick(g, 0, 9, NaN, 30, 0));
  E.flick(g, 0, 9, 0, -1e6, 0); assert.ok(Math.hypot(g.b[9].vx, g.b[9].vy) <= E.VMAX + 1e-6);
});
test('limite de três toques seguidos', () => {
  const g = setup(45, 100, 45, 106);
  for (let n = 0; n < 3; n++) {
    g.b[9].x = g.b[22].x; g.b[9].y = g.b[22].y + 6;
    assert.ok(E.flick(g, 0, 9, 0, -20, 0)); run(g, done); assert.equal(g.phase, 'block'); E.pass(g, 1);
  }
  assert.ok(!E.canFlick(g, 0, 9)); assert.ok(E.canFlick(g, 0, 8));
});
test('remate na zona é golo; de longe não conta', () => {
  let g = setup(45, 30, 45, 36); g.b[11].x = 57; g.gk[1] = 57;
  E.flick(g, 0, 9, 0, -100, 0); run(g, done);
  assert.deepEqual(g.score, [1, 0]);
  run(g, g => g.phase === 'attack'); assert.equal(g.turn, 1);
  g = setup(45, 60, 45, 66); g.b[11].x = 57; g.gk[1] = 57;
  E.flick(g, 0, 9, 0, -115, 0); run(g, done);
  assert.deepEqual(g.score, [0, 0]); assert.equal(g.ev.k, 'far');
});
test('o guarda-redes defende', () => {
  const g = setup(45, 30, 45, 36); E.flick(g, 0, 9, 0, -100, 0); run(g, done);
  assert.deepEqual(g.score, [0, 0]); assert.equal(g.turn, 1);
});
test('bloqueio que toca na bola é anulado', () => {
  const g = E.createGame(); E.flick(g, 0, 9, 0, -25, 0); run(g, done);
  const ball = g.b[22], bx = ball.x, by = ball.y;
  g.b[20].x = bx; g.b[20].y = by - 8;
  E.flick(g, 1, 20, 0, 60, 0); run(g, done);
  assert.equal(g.ev.k, 'foul'); assert.equal(g.phase, 'attack'); assert.equal(g.turn, 0);
  assert.equal(ball.x, bx); assert.equal(ball.y, by); assert.equal(g.b[20].y, by - 8);
});
test('o efeito curva a trajetória para lados opostos', () => {
  const end = w => { const p = { x: 0, y: 0, vx: 0, vy: -90, w }; for (let i = 0; i < 600; i++) E.slide(p, 1 / 240); return p.x; };
  assert.ok(end(1) > 10); assert.ok(end(-1) < -10); assert.ok(Math.abs(end(0)) < 1e-6);
});
test('o tempo esgota-se: bloqueio, posse, intervalo e fim', () => {
  const g = E.createGame(); run(g, g => g.turn === 1, 30); assert.equal(g.ev.k, 'timeout');
  run(g, g => g.half === 2, 310); run(g, g => g.phase === 'over', 310);
});
const overlaps = g => { let n = 0; for (let i = 0; i < 23; i++) for (let j = i + 1; j < 23; j++) if (Math.hypot(g.b[i].x - g.b[j].x, g.b[i].y - g.b[j].y) < g.b[i].r + g.b[j].r - 0.01) n++; return n; };
test('falta no ataque: livre para o adversário no local', () => {
  const g = setup(45, 60, 45, 80); g.b[20].x = 45; g.b[20].y = 70;
  E.flick(g, 0, 9, 0, -80, 0); run(g, done);
  assert.equal(g.ev.k, 'free'); assert.equal(g.turn, 1); assert.equal(g.phase, 'attack');
  assert.ok(Math.abs(g.b[22].x - 45) < 1 && Math.abs(g.b[22].y - 73) < 1.5, 'local errado'); assert.equal(overlaps(g), 0);
});
test('tocar primeiro na bola não é falta', () => {
  const g = setup(45, 74, 45, 80); g.b[20].x = 45; g.b[20].y = 62;
  E.flick(g, 0, 9, 0, -110, 0); run(g, done); assert.ok(g.ev.k !== 'free' && g.ev.k !== 'pen');
});
test('falta na área adversária é livre para quem defende', () => {
  const g = setup(60, 30, 45, 28); g.b[20].x = 45; g.b[20].y = 12;
  E.flick(g, 0, 9, 0, -80, 0); run(g, done);
  assert.equal(g.ev.k, 'free'); assert.equal(g.turn, 1); assert.equal(overlaps(g), 0);
});
test('falta na própria área é penálti, a atacar ou a bloquear', () => {
  let g = setup(60, 100, 45, 134); g.b[9].x = 40; g.b[20].x = 40; g.b[20].y = 124;
  E.flick(g, 0, 9, 0, -80, 0); run(g, done);
  assert.equal(g.ev.k, 'pen'); assert.equal(g.turn, 1); assert.equal(g.b[22].y, 125); assert.equal(overlaps(g), 0);
  // bloqueio da equipa 1 na sua área, com o tempo esgotado: ainda se bate
  g = setup(60, 30, 40, 16); g.phase = 'block'; g.turn = 0; g.b[20].x = 40; g.b[20].y = 5;
  E.flick(g, 1, 20, 0, 60, 0); g.clock = 0.01; run(g, done);
  assert.equal(g.ev.k, 'pen'); assert.equal(g.turn, 0); assert.equal(g.b[22].y, 15);
  for (let i = 0; i < 22; i++) if (!E.isKeeper(i) && g.b[i].y < 22 && Math.abs(g.b[i].x - 45) < 25) assert.equal(teamOf(i), 0);
  assert.equal(overlaps(g), 0);
  for (let i = 0; i < 60; i++) E.update(g, 1 / 60);
  assert.equal(g.half, 1); assert.equal(g.phase, 'attack');
  const k = [...Array(11).keys()].find(i => i && Math.abs(g.b[i].y - 21) < 0.1 && g.b[i].x === 45);
  E.setKeeper(g, 1, 58); for (let i = 0; i < 60; i++) E.update(g, 1 / 60);
  E.flick(g, 0, k, -15, -100, 0); run(g, done); assert.deepEqual(g.score, [1, 0]);
  run(g, g => g.half === 2);
});
test('200 partidas ao acaso não partem o motor', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const seen = {}; let goals = 0;
  for (let n = 0; n < 200; n++) {
    const g = E.createGame();
    for (let m = 0; m < 60 && g.phase !== 'over'; m++) {
      const side = E.activeSide(g);
      if (side < 0) { run(g, g => E.activeSide(g) >= 0 || g.phase === 'over', 20); continue; }
      if (g.phase === 'block' && rnd() < .5) { E.pass(g, side); continue; }
      let best = -1, bd = 1e9; const ball = g.b[22];
      for (let i = 0; i < 22; i++) if (E.canFlick(g, side, i)) { const d = Math.hypot(g.b[i].x - ball.x, g.b[i].y - ball.y); if (d < bd) { bd = d; best = i; } }
      const p = g.b[best], a = Math.atan2(ball.y - p.y, ball.x - p.x) + (rnd() - .5) * .2, v = 30 + rnd() * 85;
      E.setKeeper(g, 1 - side, ball.x);
      E.flick(g, side, best, Math.cos(a) * v, Math.sin(a) * v, rnd() * 2 - 1);
      run(g, done);
      seen[g.ev.k] = (seen[g.ev.k] || 0) + 1;
      if (g.ev.k === 'free' || g.ev.k === 'pen') { seen.sobrepostas = (seen.sobrepostas || 0) + (overlaps(g) > 0 ? 1 : 0); }
      for (const o of g.b) assert.ok(Number.isFinite(o.x + o.y) && o.x > -10 && o.x < 100 && o.y > -10 && o.y < 150, 'fora do campo');
      if (g.phase !== 'goal') assert.ok(ball.x >= -2 && ball.x <= 92 && ball.y >= -2 && ball.y <= 142, 'bola fora');
    }
    goals += g.score[0] + g.score[1];
  }
  console.log('golos:', goals, 'eventos:', JSON.stringify(seen));
});
