import test from 'node:test';
import assert from 'node:assert/strict';
import M from '../src/load.js';
for (const f of ['window', 'supply', 'moon-flight', 'planet-flight']) await import(`../src/${f}.js`);

const DAY = 86400, now = Date.UTC(2026, 11, 29) / 1000, F = M.fleet, size = (a) => Math.hypot(...a), gap = (a, b) => size(a.map((x, i) => x - b[i]));
const plans = Object.fromEntries(M.worlds.map((w) => [w.id, F.plan(w, M.bestTrip(w, now), now)]));

test('filling a ship in orbit: small ships lose nothing, huge ones can never be filled', () => {
  assert.equal(F.campaign(90).launches, 1);
  assert.equal(F.campaign(150).launches, 2);
  const big = F.campaign(5000); // against the smooth version, dm/dt = 100/7 − 0.001 m
  assert.ok(Math.abs(big.days - -Math.log(1 - 5000 / 14286) / 0.001) < 21, `${big.days}`);
  assert.equal(F.campaign(15000), null);
});
test('sending the same load ahead with ordinary engines saves nothing', () => {
  const b = plans.mercury.one.burns;
  assert.ok(Math.abs(F.shipMass(b, 20) + F.shipMass(b, 60) - F.shipMass(b, 80)) < 1e-6 * F.shipMass(b, 80));
});
test('the ion tug obeys the rocket equation and its spiral joins Earth to Mercury', () => {
  const s = plans.mercury.supply, end = s.mass - s.fuel, w = M.worlds[0];
  assert.ok(Math.abs(3000 * 9.80665 * Math.log(s.each / end) - s.dv * 1000) < 1);
  assert.ok(Math.abs(s.miss) < 0.05);
  assert.ok(gap(s.helio(0), M.planetState('earth', s.leave).r) < 1);
  assert.ok(gap(s.helio(s.days * DAY), M.planetState(w.id, s.arrive).r) < 1);
  let far = 0; // no jumps along the way
  for (let d = 0; d < s.days; d++) far = Math.max(far, gap(s.helio(d * DAY), s.helio((d + 1) * DAY)) / DAY);
  assert.ok(far < 62, `fastest ${far} km/s`);
});
for (const w of M.worlds) test(`${w.name}: supplies arrive before the crew leaves, and the crew's route works`, () => {
  const p = plans[w.id], t = p.crew.trip;
  assert.ok(p.supply.leave >= now && p.supply.arrive + 29 * DAY < t.leave);
  assert.ok(gap(M.coast(t.from.r, t.v1, t.days * DAY).r, t.to.r) < 1);
  assert.ok(gap(p.supply.helio(p.supply.arrive - p.supply.leave), M.planetState(w.id, p.supply.arrive).r) < 5);
});
test('Mars: the cargo landers carry everything but the oxygen', () => {
  const h = plans.mars.home;
  assert.ok(h.land <= h.landers * F.CABIN);
  assert.ok(Math.abs(h.full - (F.CABIN + h.tanks + h.oxygen + h.methane)) < 0.01);
});
for (const ahead of [false, true]) test(`every planet can be planned ${ahead ? 'with supplies first' : 'in one ship'}`, async () => {
  for (const d of M.destinations) {
    const f = await M.planetFlight(d, now, () => {}, ahead);
    assert.ok(f.ok, d.id);
    const words = JSON.stringify([f.extra, f.math, f.events, f.summary, f.found, f.limit, f.legs]);
    assert.doesNotMatch(words, /NaN|undefined|Infinity|\[object/, d.id);
    assert.ok(f.events.every((e, i) => !i || e.t >= f.events[i - 1].t), `${d.id}: events in order`);
    const l = f.newLander(); while (!l.landed && l.t < 40000) M.descent.step(l, 0.1);
    assert.ok(l.landed?.safe, `${d.id} lands`);
  }
});
