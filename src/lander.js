// The lunar module: powered descent, guidance and touchdown. Metres and seconds, over a round, airless Moon.
(function (root) {
  'use strict';
  const { MU_M, R_M } = root.Moonshot;
  const R = R_M * 1000, MU = MU_M * 1e9, G0 = 9.80665, DEG = Math.PI / 180;
  const LM = { dry: 7000, fuel: 8200, thrust: 45040, isp: 311, minThrottle: 0.1, turn: 10 * DEG };
  const LIMIT = { down: 3, side: 1.2, tilt: 10, slope: 12 };
  const PDI = { h: 15240, range: 560000, tgo: 550 }; // least fuel in tools/design-descent.js

  const perilune = R + PDI.h, apolune = R + 110000;
  const vPdi = Math.sqrt((2 * MU * apolune) / (perilune * (perilune + apolune)));
  const HIGH_GATE = { h: 2300, s: -7300, vh: -42, vs: 118, ah: 0.1, as: -2.6 };

  function create(terrain, { range = PDI.range, tgo = PDI.tgo } = {}) {
    return {
      terrain, t: 0, s: -range, h: PDI.h, vs: vPdi, vh: 0,
      tilt: -88 * DEG, // from vertical; negative leans the engine against forward motion
      mass: LM.dry + LM.fuel, throttle: 0, phase: 'braking', tgo, auto: true, rate: 0, spot: null, want: { tilt: -88 * DEG, throttle: 1 }, landed: null, burned: 0,
    };
  }
  const gravity = (l) => MU / (R + l.h) ** 2;
  const above = (l) => l.h - l.terrain.height(l.s);
  const fuelLeft = (l) => l.mass - LM.dry;

  // Quadratic guidance, as Apollo used: the smooth acceleration that meets position, speed
  // and acceleration targets all at once when tgo runs out.
  const quadratic = (x, v, X, V, A, tgo) => (12 * (X - x)) / (tgo * tgo) - (6 * (V + v)) / tgo + A;

  function guide(l, dt) {
    const agl = above(l);
    let as, ah, maxTilt = 90 * DEG;
    if (l.phase === 'braking') {
      l.tgo -= dt;
      const T = Math.max(l.tgo, 12);
      as = quadratic(l.s, l.vs, HIGH_GATE.s, HIGH_GATE.vs, HIGH_GATE.as, T);
      ah = quadratic(l.h, l.vh, HIGH_GATE.h, HIGH_GATE.vh, HIGH_GATE.ah, T);
      if (l.tgo <= 12) approach(l);
    }
    if (l.phase === 'approach') {
      l.tgo -= dt;
      const T = Math.max(l.tgo, 8), floor = l.terrain.height(l.spot);
      as = quadratic(l.s, l.vs, l.spot, 0, 0, T);
      ah = quadratic(l.h, l.vh, floor + 32, -2, 0.05, T);
      maxTilt = 55 * DEG;
      if (l.tgo <= 8 || agl < 28) l.phase = 'landing';
    }
    if (l.phase === 'landing') {
      const off = l.spot - l.s, sink = agl > 12 || Math.abs(off) < 4 ? -Math.max(0.9, Math.min(4, agl * 0.09)) : 0;
      as = 0.05 * off - 0.42 * l.vs;
      ah = 0.9 * (sink - l.vh);
      maxTilt = 16 * DEG;
    }
    const up = ah + gravity(l) - (l.vs * l.vs) / (R + l.h), side = as + (l.vs * l.vh) / (R + l.h);
    let tilt = Math.atan2(side, Math.max(up, 0.05));
    tilt = Math.max(-maxTilt, Math.min(maxTilt, tilt));
    const force = l.phase === 'landing' ? Math.max(up, 0) / Math.cos(l.tilt) : Math.hypot(up, side);
    l.want.tilt = tilt;
    l.want.throttle = (force * l.mass) / LM.thrust;
  }

  // Pilot's mode, after Apollo's P66: you set the lean and the rate of descent, the computer works the throttle.
  function assist(l) {
    const up = 0.9 * (l.rate - l.vh) + gravity(l) - (l.vs * l.vs) / (R + l.h);
    l.want.throttle = (Math.max(up, 0) * l.mass) / (LM.thrust * Math.max(0.35, Math.cos(l.tilt)));
  }
  const canFly = (l) => !l.landed && above(l) < 3200 && l.phase !== 'braking';
  function takeOver(l) {
    if (!canFly(l)) return false;
    l.auto = false;
    l.rate = Math.max(-45, Math.min(0, l.vh));
    return true;
  }

  function approach(l) {
    l.phase = 'approach';
    l.spot = l.terrain.flattest(Math.max(0, l.s + 250));
    const d = Math.abs(l.spot - l.s), v = Math.max(20, Math.hypot(l.vs, l.vh));
    l.tgo = Math.max(24, Math.min(170, (2.1 * d) / v), Math.sqrt(above(l)) * 2.2);
  }

  // Hand control back to the computer from wherever the pilot left things.
  function engage(l) {
    l.auto = true;
    if (above(l) < 60) { l.phase = 'landing'; l.spot = l.terrain.flattest(l.s + l.vs * 6, 40, 40); } else approach(l);
  }

  function step(l, dt) {
    if (l.landed) return l;
    if (l.auto) guide(l, dt); else assist(l);
    const dTilt = l.want.tilt - l.tilt;
    l.tilt += Math.max(-LM.turn * dt, Math.min(LM.turn * dt, dTilt));
    l.throttle = fuelLeft(l) <= 0 || l.want.throttle <= 0 ? 0 : Math.max(LM.minThrottle, Math.min(1, l.want.throttle));
    const push = (l.throttle * LM.thrust) / l.mass, r = R + l.h;
    const ah = push * Math.cos(l.tilt) - gravity(l) + (l.vs * l.vs) / r, as = push * Math.sin(l.tilt) - (l.vs * l.vh) / r;
    l.h += l.vh * dt + 0.5 * ah * dt * dt;
    l.s += ((l.vs * dt + 0.5 * as * dt * dt) * R) / r;
    l.vh += ah * dt;
    l.vs += as * dt;
    const used = Math.min(fuelLeft(l), (l.throttle * LM.thrust * dt) / (LM.isp * G0));
    l.mass -= used;
    l.burned += used;
    l.t += dt;
    if (above(l) <= 0) touchdown(l);
    return l;
  }

  function touchdown(l) {
    const slope = l.terrain.slope(l.s), tilt = Math.abs(l.tilt / DEG);
    const faults = [];
    if (-l.vh > LIMIT.down) faults.push(`came down at ${(-l.vh).toFixed(1)} m/s (limit ${LIMIT.down})`);
    if (Math.abs(l.vs) > LIMIT.side) faults.push(`sliding sideways at ${Math.abs(l.vs).toFixed(1)} m/s (limit ${LIMIT.side})`);
    if (tilt > LIMIT.tilt) faults.push(`leaning ${tilt.toFixed(0)}° (limit ${LIMIT.tilt}°)`);
    if (Math.abs(slope) > LIMIT.slope) faults.push(`on a ${Math.abs(slope).toFixed(0)}° slope (limit ${LIMIT.slope}°)`);
    const weight = l.mass * gravity(l);
    l.landed = { safe: !faults.length, faults, down: -l.vh, side: l.vs, slope, fuel: fuelLeft(l), hover: (fuelLeft(l) * LM.isp * G0) / weight, s: l.s, t: l.t };
    l.h = l.terrain.height(l.s);
    l.throttle = l.want.throttle = l.vh = l.vs = 0;
    l.tilt = l.want.tilt = Math.atan(Math.tan(-slope * DEG));
  }

  root.Moonshot = Object.assign(root.Moonshot, { lander: { create, step, engage, takeOver, canFly, above, fuelLeft, gravity, LM, LIMIT, PDI, HIGH_GATE, vPdi } });
})(globalThis);
