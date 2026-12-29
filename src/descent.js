// From the edge of space to the ground (or to a floating altitude) on any world. Metres, seconds, kilograms.
(function (root) {
  'use strict';
  const M = root.Moonshot, G0 = 9.80665, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  function density(w, h) {
    const a = w.air;
    if (!a) return 0;
    const z = h / 1000;
    if (z <= a[0][0]) return a[0][1] * Math.exp((a[0][0] - z) / w.H);
    for (let i = 1; i < a.length; i++) if (z <= a[i][0]) { const u = (z - a[i - 1][0]) / (a[i][0] - a[i - 1][0]); return a[i - 1][1] * (a[i][1] / a[i - 1][1]) ** u; }
    const p = a.at(-1), q = a.at(-2), k = p[0] === q?.[0] || !q ? w.H : (p[0] - q[0]) / Math.log(q[1] / p[1]);
    return p[1] * Math.exp((p[0] - z) / k);
  }
  const grav = (w, h) => w.g * (w.R / (w.R + h / 1000)) ** 2;
  const above = (l) => l.h - (l.world.floats ? 0 : l.terrain.height(l.s));

  // One small time step under gravity, curvature, air and engine. Speeds are relative to the turning air.
  function move(l, dt, lift, shape) {
    const w = l.world, v = Math.hypot(l.vs, l.vh) || 1e-9, rho = density(w, l.h), q = 0.5 * rho * v * v, D = (q * shape) / l.mass, L = D * lift, R = w.R * 1000 + l.h;
    const T = (l.throttle * (w.thrust ?? 0)) / l.mass, spin = (w.spin ?? 0) * 1000, abs = l.vs + spin * l.co; // turning air helps carry us
    const as = (-D * l.vs - L * l.vh) / v + T * Math.sin(l.tilt), ah = (-D * l.vh + L * l.vs) / v + T * Math.cos(l.tilt);
    l.felt = Math.hypot(as, ah);
    l.heat = w.airK ? w.airK * Math.sqrt(rho / w.nose) * v ** 3 / 1e4 : 0; // Sutton–Graves, W/cm²
    l.soak += l.heat * dt;
    l.vs += as * dt - (l.vs * l.vh / R) * dt;
    l.vh += (ah - grav(w, l.h) + (abs * abs) / R) * dt;
    l.s += (l.vs * dt * w.R * 1000) / R;
    l.h += l.vh * dt;
    if (w.thrust) l.mass -= (l.throttle * w.thrust * dt) / (w.isp * G0);
    l.t += dt;
    l.peakG = Math.max(l.peakG, l.felt / G0);
    l.peakHeat = Math.max(l.peakHeat, l.heat);
  }

  // Steering through the air: tip the lift up or down to hold a chosen braking force
  function steer(l) {
    const w = l.world, v = Math.hypot(l.vs, l.vh), want = w.holdG * G0, rho = Math.max(1e-12, density(w, l.h)), D = (0.5 * rho * v * v * w.shape) / l.mass;
    const goal = (2 * want * l.mass) / (w.shape * v * v), H = w.H * 1000, target = l.h + H * Math.log(rho / goal), abs = l.vs + (w.spin ?? 0) * 1000 * l.co;
    const R = w.R * 1000 + l.h, rate = clamp((target - l.h) / 25, -0.12 * v, 0.05 * v), need = (rate - l.vh) / 8 + grav(w, l.h) - (abs * abs) / R;
    return D * w.ld < 0.02 ? 0 : clamp(need / (D * w.ld), -1, 1) * w.ld;
  }

  function begin(w, terrain, angle) {
    const v = w.entrySpeed, a = (angle * Math.PI) / 180, co = 1;
    return { world: w, terrain, s: 0, h: w.top * 1000, vs: v * Math.cos(a) * 1000, vh: -v * Math.sin(a) * 1000, tilt: 0, mass: w.entryMass, throttle: 0, phase: w.air ? 'entry' : 'braking', t: 0, auto: true, rate: 0,
      want: { tilt: 0, throttle: 0 }, spot: null, landed: null, felt: 0, heat: 0, soak: 0, peakG: 0, peakHeat: 0, co, fill: 0, high: true, tgo: 0 };
  }

  const note = (l) => [l.t, l.s, l.h, l.vs, l.vh, l.felt, l.heat, l.soak, l.peakG, l.peakHeat];
  // Follow a recorded path, so the live flight ends exactly where the plan did whatever its time step
  function replay(l, dt) {
    const tr = l.plan.trail, t = Math.min(l.t + dt, tr.at(-1)[0]);
    let i = l.mark ?? 1;
    while (i < tr.length - 1 && tr[i][0] < t) i++;
    l.mark = i;
    const a = tr[i - 1], b = tr[i], u = clamp((t - a[0]) / (b[0] - a[0]), 0, 1), x = a.map((q, j) => q + (b[j] - q) * u);
    [, l.s, l.h, l.vs, l.vh, l.felt, l.heat, l.soak, l.peakG, l.peakHeat] = x;
    l.s += l.plan.start + (l.aim ?? 0); l.t = t;
    return t >= tr.at(-1)[0] - 1e-9;
  }

  // Fly the entry only, to see where it leads
  function entry(w, angle, dt = 0.25) {
    const l = begin(w, null, angle), trail = [note(l)];
    while (l.t < 6000) {
      const v = Math.hypot(l.vs, l.vh);
      move(l, dt, steer(l), w.shape);
      trail.push(note(l));
      if (l.h < 0 || (l.h > w.top * 1000 * 1.3 && l.vh > 0)) return null;
      if (v < w.entryEnd && l.h < (w.entryLow ?? 1e9)) return { angle, l, trail, g: l.peakG, heat: l.peakHeat };
    }
    return null;
  }

  // The smooth push that brings position and speed to their targets together in `T` seconds
  function push(l, T, hT, vhT, sT) {
    const w = l.world, g = grav(w, l.h) - (l.vs * l.vs) / (w.R * 1000 + l.h);
    return [(6 * (sT - l.s - l.vs * T)) / T ** 2 - (2 * (0 - l.vs)) / T, (6 * (hT - l.h - l.vh * T)) / T ** 2 - (2 * (vhT - l.vh)) / T + g];
  }
  function aim(l, a, dt) {
    const w = l.world, mag = Math.hypot(a[0], a[1]);
    l.want.tilt = Math.atan2(a[0], Math.max(a[1], 0.02 * mag));
    l.want.throttle = (mag * l.mass) / w.thrust;
  }
  const FINAL = 60;
  // Choose a flat spot, and a height above it that also clears the ground on the way in
  function choose(l, from) {
    l.spot = l.terrain.flattest(from, 90, 160);
    l.gate = l.terrain.height(l.spot) + FINAL;
    for (let x = 0; x <= 500; x += 5) l.gate = Math.max(l.gate, l.terrain.height(l.spot - x) + 35 + x * 0.05);
  }

  // Find when to light the engine, and for how long, on the least fuel
  function planBurn(w, starts) {
    let best = null;
    for (const p of starts) for (const T of w.burns) {
      const range = Math.abs(p.vs) * T * (p.k ?? 1 / 2.2);
      const l = { ...begin(w, null, 0), s: -range, h: p.h, vs: p.vs, vh: p.vh, mass: w.burnMass, phase: 'braking' };
      let ok = true, left = T;
      while (left > 0.6) {
        aim(l, push(l, Math.max(left, 1), FINAL, -2, 0)); l.tilt = l.want.tilt; l.throttle = l.want.throttle;
        if (l.throttle > 0.97 || l.h < 25) { ok = false; break; }
        l.throttle = Math.max(l.throttle, 0.05);
        const h = Math.min(0.4, left); move(l, h, 0, w.air ? w.shape * 0.25 : 0); left -= h;
      }
      if (ok && (!best || l.mass > best.left)) best = { ...p, T, range, left: l.mass };
    }
    return best;
  }

  // Work out the whole descent once, so that it can be replayed with the landing site at s = 0
  function planDescent(w) {
    let into = null, burn = null, start = null, trail = null;
    if (w.air) {
      for (let a = w.angles[0]; a <= w.angles[1]; a += w.angles[2]) { const e = entry(w, a); if (e && (!into || e.g < into.g - 0.05)) into = e; }
      if (!into) return null;
      trail = into.trail;
      if (w.floats || w.sinks) {
        const l = { ...into.l }; // coast down under parachutes to find where it ends
        l.phase = 'chute'; l.terrain = { height: () => 0 };
        while (!done(l) && l.t < 40000) { fall(l, 0.5); }
        start = -l.s;
      } else {
        const l = { ...into.l }, starts = [], more = [];
        for (let i = 0; i < 4000 && l.h > 500; i++) { if (i % 8 === 0) starts.push({ t: l.t, s: l.s, h: l.h, vs: l.vs, vh: l.vh }); move(l, 0.25, 0, w.shape); more.push(note(l)); }
        burn = planBurn(w, starts);
        if (!burn) return null;
        trail = trail.concat(more.filter((n) => n[0] <= burn.t + 1e-6));
        start = -(burn.s + burn.range);
      }
    } else {
      burn = planBurn(w, w.reach.map((k) => ({ h: w.top * 1000, vs: w.entrySpeed * 1000, vh: 0, k })));
      if (!burn) return null;
      start = -burn.range;
    }
    return { into, burn, start, trail };
  }

  const done = (l) => (l.world.floats ? l.fill >= 1 && Math.abs(l.vh) < 0.4 && l.phase === 'float' : above(l) <= 0);
  // Parachutes, then a balloon or a drag plate
  function fall(l, dt) {
    const w = l.world;
    let area = w.shape;
    if (l.phase === 'chute') { area = w.chute * clamp((l.t - (l.opened ??= l.t)) / 12, 0.02, 1); if (l.h < (w.chuteLow ?? -1e9) * 1000) area = w.plate; if (w.floats && l.h < w.fillAt * 1000) l.phase = 'float'; }
    if (l.phase === 'float') {
      l.fill = Math.min(1, l.fill + dt / w.fillTime); area = w.chute + 2500 * l.fill;
      // Lift grows with the volume of hot gas; the burner trims it to hold the floating level
      const rho = density(w, l.h), full = rho * w.volume * (1 - w.airT / w.gasT), trim = clamp(1 - (l.h / 1000) / 40 - l.vh / 40, 0, 1.6), up = Math.min(full * l.fill ** 2, l.mass * grav(w, l.h) / grav(w, l.h) * trim) / l.mass;
      l.vh += up * grav(w, l.h) * dt;
    }
    move(l, dt, 0, area);
    l.vs *= Math.exp(-dt / 400);
  }

  function create(w, seed) {
    const plan = (w.plan ??= planDescent(w));
    if (!plan) return null;
    const terrain = M.createTerrain(seed), l = begin(w, terrain, plan.into?.angle ?? 0);
    l.s = plan.start; l.plan = plan; l.from = { range: -plan.start, h: w.top * 1000 };
    if (w.sinks) { l.spot = terrain.flattest(0, 90, 160); l.s += l.spot; l.aim = l.spot; }
    if (!w.air) { l.tgo = plan.burn.T; l.mass = w.burnMass; }
    return l;
  }

  function step(l, dt) {
    if (l.landed) return;
    const w = l.world;
    if (l.phase === 'entry') {
      l.throttle = 0; l.tilt = -Math.PI / 2;
      if (!replay(l, dt)) return;
      if (w.floats || w.sinks) { l.phase = 'chute'; l.high = true; l.tilt = 0; }
      else { l.phase = 'braking'; l.tgo = l.plan.burn.T; l.mass = w.burnMass; l.tilt = Math.atan2(-l.vs, -l.vh); l.lit = l.t; }
      return;
    }
    if (l.phase === 'chute' || l.phase === 'float') {
      fall(l, dt);
      if (w.sinks && above(l) < 8000) l.s += clamp(l.spot - l.s, -2, 2) * dt; // steerable plate: a gentle glide to the chosen spot
      l.high = above(l) > 2500 && !w.floats ? true : w.floats && l.phase !== 'float';
      if (done(l)) touch(l);
      return;
    }
    if (l.auto) {
      if (l.phase !== 'landing') {
        l.tgo -= dt;
        if (l.spot === null) choose(l, 0);
        aim(l, push(l, Math.max(l.tgo, 1), l.gate, -2, l.spot));
        l.phase = l.tgo < w.approach ? 'approach' : 'braking';
        if (l.tgo < 0.8) l.phase = 'landing';
      } else {
        const off = l.spot - l.s, agl = above(l), vs = clamp(off * 0.12, -3, 3);
        l.want.tilt = clamp((vs - l.vs) * 0.5 / grav(w, l.h), -0.2, 0.2);
        if (agl < 6) l.want.tilt = clamp(-l.vs * 0.25, -0.08, 0.08);
        l.rate = -clamp(agl * 0.14, 0.9, 12) * (Math.abs(off) > 12 && agl < 25 ? 0.2 : 1);
        hold(l);
      }
    } else hold(l);
    l.high = l.phase === 'braking';
    const turn = 0.5 * dt; // 29° a second
    l.tilt += clamp(clamp(l.want.tilt, -1.75, 1.75) - l.tilt, -turn, turn);
    l.throttle = l.mass > w.dryMass ? clamp(l.want.throttle, 0.05, 1) : 0;
    move(l, dt, 0, w.air ? w.shape * (l.phase === 'braking' ? 0.25 : 0.1) : 0);
    if (above(l) <= 0) touch(l);
  }
  function hold(l) {
    const w = l.world, up = 0.9 * (l.rate - l.vh) + grav(w, l.h) - (l.vs * l.vs) / (w.R * 1000 + l.h);
    l.want.throttle = (Math.max(up, 0) * l.mass) / (w.thrust * Math.max(0.35, Math.cos(l.tilt)));
  }
  function touch(l) {
    const w = l.world, faults = [], down = -l.vh, side = l.vs, slope = w.floats ? 0 : l.terrain.slope(l.s), lim = w.sinks ? 8 : 3, lean = Math.abs((l.tilt * 180) / Math.PI);
    if (!w.floats) {
      if (down > lim) faults.push(`came down at ${down.toFixed(1)} m/s (limit ${lim})`);
      if (Math.abs(side) > 1.5) faults.push(`sliding sideways at ${Math.abs(side).toFixed(1)} m/s (limit 1.5)`);
      if (lean > 10) faults.push(`leaning ${lean.toFixed(0)}° (limit 10°)`);
      if (Math.abs(slope) > 12) faults.push(`on a ${Math.abs(slope).toFixed(0)}° slope (limit 12°)`);
      l.h = l.terrain.height(l.s);
    }
    l.landed = { safe: !faults.length, faults, down, side, slope, fuel: fuelLeft(l), hover: w.thrust ? (fuelLeft(l) * w.isp * G0) / (l.mass * grav(w, l.h)) : 0, s: l.s, t: l.t };
    l.vs = l.vh = 0; l.throttle = 0; l.high = false;
  }
  const fuelLeft = (l) => Math.max(0, l.mass - (l.world.dryMass ?? l.mass));
  const canFly = (l) => !l.landed && (l.phase === 'approach' || l.phase === 'landing');
  function takeOver(l) { if (!canFly(l)) return false; l.auto = false; l.phase = 'landing'; l.rate = clamp(l.vh, -45, 0); return true; }
  function engage(l) {
    l.auto = true; l.phase = 'approach';
    choose(l, l.s + l.vs * 8);
    l.tgo = clamp(Math.max(Math.sqrt(above(l)) * 1.6, Math.abs(l.vs) * 0.8, Math.abs(l.spot - l.s) / 12), 12, 90);
  }
  M.descent = { create, step, above, fuelLeft, canFly, takeOver, engage, density, planDescent, entry };
})(globalThis);
