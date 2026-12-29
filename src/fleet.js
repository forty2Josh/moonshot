// More than one ship: launching a trip in pieces, and sending supplies ahead of the crew. Tonnes, km/s and days.
(function (root) {
  'use strict';
  const M = root.Moonshot, DAY = 86400, TAU = 2 * Math.PI, G0 = 9.80665, CHEM = 450, KEEP = 370;
  const LIFT = 100, BOIL = 0.001, EVERY = 7; // tonnes per launch; share of the stock that boils away each day; days between launches
  const CABIN = M.PAYLOAD; // what the crew can't do without: 20 t

  // Fill a ship in Earth orbit, one launch at a time, while some of the fuel boils away
  function campaign(mass) {
    const keep = (1 - BOIL) ** EVERY, limit = LIFT / (1 - keep);
    if (!(mass < limit)) return null;
    let stock = LIFT, launches = 1;
    while (stock < mass) { stock = stock * keep + LIFT; launches++; }
    return { launches, days: (launches - 1) * EVERY, lost: Math.max(0, launches - Math.ceil(mass / LIFT)), limit };
  }

  const burns = (w, trip) => ({ go: M.burnAway(M.PARK, trip.vOut, M.MU_E, CHEM), stop: w.airless ? M.burnInto(w.R + 100, trip.vIn, w.mu, KEEP) : null });
  // What has to leave Earth orbit so that `arriving` tonnes get there
  function shipMass(b, arriving, isp = CHEM) {
    const there = b.stop ? M.rocket(arriving, b.stop.dv, isp === CHEM ? KEEP : isp)?.mass : arriving;
    return there ? M.rocket(there, b.go.dv, isp)?.mass ?? Infinity : Infinity;
  }

  // ---- Ion tugs: a very gentle push for years, on a tenth of the fuel -------
  const TUG = { isp: 3000, power: 1e6, eff: 0.6, dry: 15, tank: 0.05 };
  function tug(w, cargo) {
    const a = M.ORBITS[w.id][0], v0 = Math.sqrt(M.MU_S / M.AU), v1 = Math.sqrt(M.MU_S / (a[0] * M.AU)), tilt = (a[2] * Math.PI) / 180;
    const out = Math.sqrt(M.MU_E / M.PARK), across = Math.sqrt(v0 * v0 + v1 * v1 - 2 * v0 * v1 * Math.cos((Math.PI / 2) * tilt)), down = Math.sqrt(w.mu / (w.R + 100)); // Edelbaum's low-thrust formula
    const dv = out + across + down, k = Math.exp((dv * 1000) / (TUG.isp * G0)) - 1, fuel = (k * (cargo + TUG.dry)) / (1 - k * TUG.tank);
    const days = (fuel * 1000 * (TUG.isp * G0) ** 2) / 2 / TUG.eff / TUG.power / DAY;
    return { cargo, dv, out, across, down, fuel, mass: cargo + TUG.dry + fuel * (1 + TUG.tank), days, v0, v1 };
  }
  // Its long spiral round the Sun: pick the start date that ends where the planet is
  function tugRoute(w, cargo, from) {
    const g = tug(w, cargo), wait = (g.days * g.out) / g.dv, cross = (g.days * g.across) / g.dv, N = 720, swept = [0];
    const speed = (k) => g.v0 + (g.v1 - g.v0) * k, wide = (k) => M.MU_S / speed(k) ** 2;
    for (let i = 1; i <= N; i++) { const k = (i - 0.5) / N; swept.push(swept[i - 1] + (speed(k) / wide(k)) * ((cross * DAY) / N)); }
    const lon = (r) => Math.atan2(r[1], r[0]), near = (x) => x - TAU * Math.round(x / TAU);
    let best = null;
    for (let d = 0; d < 420; d++) {
      const at = from + (d + wait) * DAY, e = M.planetState('earth', at).r, p = M.planetState(w.id, at + cross * DAY).r, miss = near(lon(p) - lon(e) - swept[N]);
      if (!best || Math.abs(miss) < Math.abs(best.miss)) best = { d, at, e, p, miss };
      if (Math.abs(best.miss) < 0.03) break; // the first good date will do
    }
    const { e, p, miss, at } = best, leave = from + best.d * DAY, size = (r) => Math.hypot(...r), fix0 = size(e) / wide(0), fix1 = size(p) / wide(1), lat = Math.asin(p[2] / size(p)), end = lon(p);
    const node = (M.ORBITS[w.id][0][5] * Math.PI) / 180, lift = lat / (Math.sin(end - node) || 1);
    function helio(t) {
      const s = leave + t - at, k = s / DAY / cross;
      if (k <= 0) return M.planetState('earth', leave + t).r;
      if (k >= 1) return M.planetState(w.id, leave + t).r;
      const i = Math.min(N - 1, Math.floor(k * N)), a = lon(e) + swept[i] + (swept[i + 1] - swept[i]) * (k * N - i) + miss * k, r = wide(k) * fix0 ** (1 - k) * fix1 ** k, z = k * lift * Math.sin(a - node);
      return [r * Math.cos(z) * Math.cos(a), r * Math.cos(z) * Math.sin(a), r * Math.sin(z)];
    }
    return { ...g, leave, arrive: leave + g.days * DAY, helio, miss };
  }

  // ---- The rocket home from Mars, filled on the spot --------------------------
  function marsReturn(w, trip, days) {
    const up = Math.sqrt(trip.vIn ** 2 + (2 * w.mu) / w.R) - w.spin, full = M.rocket(CABIN, up, KEEP), fuel = (full.mass - CABIN) / 1.08;
    const oxygen = fuel * 0.78, methane = fuel - oxygen, tanks = fuel * 0.08, plant = 10, land = CABIN + methane + tanks + plant;
    return { up, full: full.mass, fuel, oxygen, methane, tanks, plant, land, landers: Math.ceil(land / CABIN), rate: (oxygen * 1000) / days / 24 };
  }

  // The same trip two ways: everything in one ship, or supplies first and the crew once they have arrived
  function plan(w, solo, epoch) {
    const full = (w.airless ? w.burnMass : w.entryMass) / 1000, one = { trip: solo, burns: burns(w, solo) };
    one.mass = shipMass(one.burns, full); one.build = campaign(one.mass);
    let supply;
    if (w.airless) {
      const r = tugRoute(w, full - CABIN, epoch);
      supply = { ...r, count: 1, each: r.mass, ion: true };
    } else {
      const each = one.mass;
      supply = { leave: solo.leave, arrive: solo.leave + solo.days * DAY, days: solo.days, each, count: 1, helio: (t) => (t < 0 ? M.planetState('earth', solo.leave + t).r : t > solo.days * DAY ? M.planetState(w.id, solo.leave + t).r : M.coast(solo.from.r, solo.v1, t).r) };
    }
    const trip = M.bestTrip(w, supply.arrive + 30 * DAY);
    if (!trip) return null;
    const crew = { trip, burns: burns(w, trip) };
    crew.mass = shipMass(crew.burns, w.airless ? CABIN : full);
    crew.whole = shipMass(crew.burns, full); // the one-ship plan, but on the crew's dates
    let home = null;
    if (w.id === 'mars') { home = marsReturn(w, trip, (trip.leave - supply.arrive) / DAY); supply.count = home.landers; }
    supply.mass = supply.each * supply.count;
    supply.build = campaign(supply.each); crew.build = campaign(crew.mass);
    const total = supply.mass + crew.mass, launches = supply.build && crew.build ? supply.build.launches * supply.count + crew.build.launches : null;
    return { one, supply, crew, home, total, launches, full, later: (trip.leave + trip.days * DAY - solo.leave - solo.days * DAY) / DAY };
  }

  // Trip to the Moon: what one launch can put on the ground when nobody is aboard
  function moonCargo(leave, brake, land = 2) {
    const after = (m, dv, isp) => { const left = m / Math.exp((dv * 1000) / (isp * G0)); return left - 0.08 * (m - left); };
    return after(after(LIFT, leave, CHEM), brake + land, KEEP);
  }
  M.fleet = { plan, campaign, tug, tugRoute, shipMass, burns, marsReturn, moonCargo, LIFT, BOIL, EVERY, TUG, CABIN };
})(globalThis);
