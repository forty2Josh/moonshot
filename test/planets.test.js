import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../src/load.js';

const DAY = 86400, now = Date.UTC(2026, 11, 29) / 1000;
const trips = Object.fromEntries(M.worlds.map((w) => [w.id, M.bestTrip(w, now)]));
const size = (a) => Math.hypot(...a);

function fly(w, seed, dt) {
  const l = M.descent.create(w, seed);
  assert.ok(l, `${w.name}: no descent found`);
  let low = Infinity;
  while (!l.landed && l.t < 40000) {
    M.descent.step(l, dt); low = Math.min(low, l.h);
    assert.ok(Number.isFinite(l.h + l.vs + l.vh + l.mass), `${w.name}: numbers broke down at ${l.t} s`);
  }
  return { l, low };
}

test('Earth is at the right distance from the Sun in January and July', () => {
  assert.ok(Math.abs(size(M.planetState('earth', Date.UTC(2027, 0, 3) / 1000).r) / M.AU - 0.9833) < 0.0005);
  assert.ok(Math.abs(size(M.planetState('earth', Date.UTC(2027, 6, 5) / 1000).r) / M.AU - 1.0167) < 0.0005);
});

for (const w of M.worlds) test(`${w.name}: the planned route arrives at the planet`, () => {
  const t = trips[w.id], end = M.coast(t.from.r, t.v1, t.days * DAY);
  assert.ok(size(end.r.map((x, i) => x - t.to.r[i])) < 1);
  assert.ok(t.leave >= now);
});

test('the rocket equation matches a single stage worked by hand', () => {
  const r = M.rocket(20, 3, 450, 0.08, 1), k = Math.exp(3000 / (450 * 9.80665));
  assert.ok(Math.abs(r.mass - (20 * k * 1) / (1 - 0.08 * (k - 1))) < 0.01);
});

for (const w of M.worlds) test(`${w.name}: comes down safely on different ground and at different time steps`, () => {
  M.arrive(w, trips[w.id]);
  for (let seed = 1; seed <= (w.floats ? 4 : 40); seed++) {
    const dt = [0.1, 0.05, 1 / 60, 0.1][seed % 4];
    const { l, low } = fly(w, seed, dt);
    assert.ok(l.landed, `seed ${seed}: never came to rest (h ${l.h}, vh ${l.vh})`);
    assert.ok(l.landed.safe, `seed ${seed}, dt ${dt}: ${l.landed.faults.join('; ')}`);
    if (w.floats) assert.ok(low > -40000 && Math.abs(l.h) < 40000, `floats at ${l.h / 1000} km, lowest ${low / 1000}`);
    if (seed === 1) console.log(w.id, 'g', l.peakG.toFixed(1), 'rest h km', (l.h / 1000).toFixed(1), 'lowest', (low / 1000).toFixed(1), 'down', l.landed.down.toFixed(2), 'fuel t', (l.landed.fuel / 1000).toFixed(1));
  }
});

test('the burn leaving Earth ends at the right speed, and costs a little more than an instant one', () => {
  for (const w of M.worlds) {
    const t = trips[w.id], b = M.burnAway(M.PARK, t.vOut, M.MU_E, 450), [, x, y, u, v] = b.end;
    assert.ok(Math.abs(Math.sqrt(u * u + v * v - (2 * M.MU_E) / Math.hypot(x, y)) - t.vOut) < 0.002, w.name);
    assert.ok(b.dv > t.dv && b.dv < t.dv * 1.25, `${w.name}: ${b.dv} against ${t.dv}`);
  }
});

test('braking at Mercury starts on the arrival path and ends in a circular orbit', () => {
  const w = M.worlds[0], t = trips.mercury, r = w.R + 100, b = M.burnInto(r, t.vIn, w.mu, 370), [, x, y, u, v] = b.start, e = b.end;
  assert.ok(Math.abs(Math.sqrt(u * u + v * v - (2 * w.mu) / Math.hypot(x, y)) - t.vIn) < 0.002);
  assert.ok(Math.hypot(e[1], e[2]) - r < 1 && Math.abs(Math.hypot(e[3], e[4]) - Math.sqrt(w.mu / r)) < 0.001);
  assert.ok(Math.min(...b.path.map((p) => Math.hypot(p[1], p[2]))) > w.R + 20, 'stays above the ground');
  // Fly the recorded burn forwards: gravity and thrust must reproduce it
  let s = b.start.slice(1, 5);
  for (let q = 0; q < b.time - 1e-6; q += 0.5) { const h = Math.min(0.5, b.time - q), g = (M.during(b, q + h / 2)[5] * 9.80665) / 1000, f = ([x, y, u, v]) => { const d = Math.hypot(x, y) ** 3, m = Math.hypot(u, v); return [u, v, (-w.mu * x) / d - (g * u) / m, (-w.mu * y) / d - (g * v) / m]; }, k = f(s), m = f(s.map((a, i) => a + (k[i] * h) / 2)); s = s.map((a, i) => a + m[i] * h); }
  assert.ok(Math.hypot(s[0] - e[1], s[1] - e[2]) < 25, `off by ${Math.hypot(s[0] - e[1], s[1] - e[2])} km`);
});
