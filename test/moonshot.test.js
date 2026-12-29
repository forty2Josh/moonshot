import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../src/load.js';
const L = M.lander, DAY = 86400, START = Date.UTC(2026, 11, 29) / 1000;
const near = (a, b, tol, what = '') => assert.ok(Math.abs(a - b) <= tol, `${what} ${a} is not within ${tol} of ${b}`);
const land = (l, dt = 0.05) => { while (!l.landed && l.t < 1500) L.step(l, dt); return l.landed; };

test('Moon position matches the worked example in Meeus (1992 April 12)', () => {
  const p = M.moonPolar(Date.UTC(1992, 3, 12) / 1000);
  near(p.lon, 133.162655, 0.01, 'longitude');
  near(p.dist, 368409.7, 60, 'distance');
});

test('moon phases match known dates', () => {
  near(M.moonPhase(Date.UTC(2024, 3, 8, 18, 21) / 1000).lit, 0, 0.002, 'solar eclipse of 8 April 2024');
  near(M.moonPhase(Date.UTC(2025, 2, 14, 6, 55) / 1000).lit, 1, 0.002, 'lunar eclipse of 14 March 2025');
});

test('the interpolated Moon track is good to 100 m', () => {
  const f = M.track(START, 200);
  for (let t = 700; t < 190 * 3600; t += 7777) {
    const p = M.moonPolar(START + t), q = f(t), a = (p.lon * Math.PI) / 180;
    near(Math.hypot(q[0] - p.dist * Math.cos(a), q[1] - p.dist * Math.sin(a)), 0, 0.1);
  }
});

test('integrator: a parking orbit closes on itself', () => {
  const env = { moon: (t, o = [0, 0, 0, 0]) => { o[0] = 1e12; o[1] = o[2] = o[3] = 0; return o; }, sun: null };
  const v = Math.sqrt(M.MU_E / M.PARK), T = 2 * Math.PI * Math.sqrt(M.PARK ** 3 / M.MU_E);
  const r = M.propagate(env, 0, [M.PARK, 0, 0, v], 10 * T, { tol: 1e-11 });
  near(Math.hypot(r.y[0] - M.PARK, r.y[1]), 0, 0.01, 'drift after 10 orbits, km');
});

test('free-return paths are found through a whole month, and hit both targets', () => {
  for (let d = 0; d < 30; d += 1) {
    const s = M.solve(START + d * DAY + d * 3333);
    assert.ok(s.ok, `day ${d}`);
    near(s.perilune.alt, 110, 0.1, `day ${d} perilune`);
    near(s.home.alt, 45, 1, `day ${d} return`);
    assert.equal(s.perilune.spin, -1);
    assert.equal(s.home.spin, 1);
    assert.ok(s.tliDv > 3.1 && s.tliDv < 3.2 && s.loiDv > 0.85 && s.loiDv < 1, `day ${d} burns`);
    assert.ok(s.perilune.t > 55 * 3600 && s.perilune.t < 80 * 3600);
  }
});

test('the solved path survives a much stricter integration', () => {
  const s = M.solve(START), r = M.propagate(s.env, 0, M.depart(s.phi, s.v), 100 * 3600, { tol: 1e-12, stop: (t, y) => (t < 50 * 3600 ? -1 : M.relMoon(s.env, t, y).rv) });
  near(M.relMoon(s.env, r.t, r.y).r - M.R_M, 110, 0.5, 'perilune');
});

test('the timeline has no jumps', () => {
  const m = M.createMission(START, 3);
  for (const t of [0, m.tLoi, m.tDoi]) {
    const a = m.state(t - 0.01).y, b = m.state(t + 0.01).y;
    near(Math.hypot(a[0] - b[0], a[1] - b[1]), 0, 0.5, `position at ${t}`);
  }
  const l = m.newLander(), a = m.state(m.tPdi).y, b = m.state(m.tPdi, false, l).y;
  near(Math.hypot(a[0] - b[0], a[1] - b[1]), 0, 0.5, 'handover to the lander');
  near(Math.hypot(a[2] - b[2], a[3] - b[3]), 0, 0.005, 'speed at handover');
});

test('landing sites are on the near side and lit when they claim to be', () => {
  for (let d = 0; d < 30; d++) {
    const s = M.lighting(START + d * DAY);
    assert.ok(Math.abs(s.deg) <= 60);
    assert.equal(s.dark, s.sun < 3);
  }
  const good = M.lighting(M.nextWindow(START) + 70 * 3600);
  assert.ok(good.sun > 10 && good.sun < 26);
});

test('the computer lands safely on 300 different terrains', () => {
  for (let seed = 1000; seed < 1300; seed++) {
    const r = land(L.create(M.createTerrain(seed)), 0.1);
    assert.ok(r?.safe, `seed ${seed}: ${r ? r.faults.join('; ') : 'never landed'}`);
    assert.ok(r.fuel > 500, `seed ${seed}: ${r.fuel} kg left`);
  }
});

test('the computer can take back control from an awkward place', () => {
  let safe = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const l = L.create(M.createTerrain(seed));
    while (l.phase === 'braking') L.step(l, 0.1);
    for (let i = 0; i < seed * 8; i++) L.step(l, 0.1);
    assert.ok(L.takeOver(l));
    l.want.tilt = seed % 2 ? 0.25 : -0.25;
    for (let i = 0; i < 80 && !l.landed; i++) L.step(l, 0.1);
    if (!l.landed) L.engage(l);
    if (land(l, 0.1)?.safe) safe++;
  }
  assert.ok(safe >= 57, `${safe} of 60`);
});

test('a pilot who does nothing useful crashes, and is told why', () => {
  const l = L.create(M.createTerrain(5));
  while (l.phase === 'braking') L.step(l, 0.1);
  assert.equal(L.canFly(l), true);
  L.takeOver(l);
  l.rate = -30;
  const r = land(l);
  assert.equal(r.safe, false);
  assert.ok(r.faults.length);
});

test('fuel use obeys the rocket equation', () => {
  const l = L.create(M.createTerrain(1)), m0 = l.mass;
  let dv = 0;
  while (!l.landed) { const a = (l.throttle * L.LM.thrust) / l.mass; L.step(l, 0.02); dv += a * 0.02; }
  near(dv, L.LM.isp * 9.80665 * Math.log(m0 / l.mass), 12, 'delta-v');
});
