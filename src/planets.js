// Getting to the other planets: real orbits, the best launch window, and how big a rocket it takes.
(function (root) {
  'use strict';
  const M = root.Moonshot, RAD = Math.PI / 180, TAU = 2 * Math.PI, DAY = 86400;
  const AU = 149597870.7, MU_S = 1.32712440018e11, G0 = 9.80665, J2000 = 946728000;
  const wrap = (a) => ((a % TAU) + TAU) % TAU, len = (a) => Math.hypot(a[0], a[1], a[2]);

  // JPL "Approximate Positions of the Planets", table 1 (fitted to 1800–2050): value, then change per century
  // semi-major axis (au), eccentricity, inclination, mean longitude, longitude of perihelion, longitude of node (degrees)
  const ORBITS = {
    mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
    venus: [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
    earth: [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
    mars: [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
    jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
    saturn: [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
    uranus: [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
    neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
  };

  function kepler(m, e) {
    let E = e < 0.8 ? m : Math.PI;
    for (let i = 0; i < 30; i++) { const d = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-13) break; }
    return E;
  }
  // Position (km) and velocity (km/s) around the Sun, in the ecliptic frame of J2000
  function planetState(id, unix) {
    const T = (unix - J2000) / DAY / 36525, [k0, k1] = ORBITS[id], [a0, e, i0, L, wbar, O0] = k0.map((x, i) => x + k1[i] * T);
    const a = a0 * AU, w = (wbar - O0) * RAD, i = i0 * RAD, O = O0 * RAD, E = kepler(((((L - wbar) * RAD + Math.PI) % TAU) + TAU) % TAU - Math.PI, e);
    const b = Math.sqrt(1 - e * e), n = Math.sqrt(MU_S / a ** 3), rd = 1 - e * Math.cos(E);
    const x = a * (Math.cos(E) - e), y = a * b * Math.sin(E), vx = (-a * n * Math.sin(E)) / rd, vy = (a * n * b * Math.cos(E)) / rd;
    const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i);
    const P = [cw * cO - sw * sO * ci, cw * sO + sw * cO * ci, sw * si], Q = [-sw * cO - cw * sO * ci, -sw * sO + cw * cO * ci, cw * si];
    return { r: P.map((p, j) => p * x + Q[j] * y), v: P.map((p, j) => p * vx + Q[j] * vy) };
  }

  const stumpC = (z) => (z > 1e-6 ? (1 - Math.cos(Math.sqrt(z))) / z : z < -1e-6 ? (Math.cosh(Math.sqrt(-z)) - 1) / -z : 0.5 - z / 24);
  const stumpS = (z) => { if (z > 1e-6) { const q = Math.sqrt(z); return (q - Math.sin(q)) / q ** 3; } if (z < -1e-6) { const q = Math.sqrt(-z); return (Math.sinh(q) - q) / q ** 3; } return 1 / 6 - z / 120; };

  // Lambert's problem: which orbit joins these two places in exactly this time? (counter-clockwise, under one turn)
  function lambert(r1, r2, dt, mu = MU_S) {
    const m1 = len(r1), m2 = len(r2), c = (r1[0] * r2[0] + r1[1] * r2[1] + r1[2] * r2[2]) / m1 / m2;
    let th = Math.acos(Math.max(-1, Math.min(1, c)));
    if (r1[0] * r2[1] - r1[1] * r2[0] < 0) th = TAU - th;
    const A = Math.sin(th) * Math.sqrt((m1 * m2) / (1 - Math.cos(th)));
    if (Math.abs(A) < 1) return null;
    const y = (z) => m1 + m2 + (A * (z * stumpS(z) - 1)) / Math.sqrt(stumpC(z));
    const time = (z) => { const q = y(z); return q < 0 ? -1 : ((q / stumpC(z)) ** 1.5 * stumpS(z) + A * Math.sqrt(q)) / Math.sqrt(mu); };
    let lo = -60, hi = 4 * Math.PI ** 2 - 1e-6;
    for (let i = 0; i < 60; i++) { const z = (lo + hi) / 2; if (time(z) < dt) lo = z; else hi = z; }
    const z = (lo + hi) / 2, q = y(z);
    if (Math.abs(time(z) - dt) > dt * 1e-5) return null;
    const f = 1 - q / m1, g = A * Math.sqrt(q / mu), gd = 1 - q / m2;
    return { v1: r2.map((x, i) => (x - f * r1[i]) / g), v2: r2.map((x, i) => (gd * x - r1[i]) / g) };
  }

  // Coast around the Sun: where does this position and velocity lead after dt?
  function coast(r0, v0, dt, mu = MU_S) {
    const m = len(r0), vr = (r0[0] * v0[0] + r0[1] * v0[1] + r0[2] * v0[2]) / m, al = 2 / m - len(v0) ** 2 / mu, sm = Math.sqrt(mu);
    let x = al < 0 ? (Math.sign(dt) * Math.asinh(Math.sqrt(mu * (-al) ** 3) * Math.abs(dt))) / Math.sqrt(-al) : sm * al * dt;
    for (let i = 0; i < 60; i++) {
      const z = al * x * x, C = stumpC(z), S = stumpS(z);
      const F = ((m * vr) / sm) * x * x * C + (1 - al * m) * x ** 3 * S + m * x - sm * dt, D = ((m * vr) / sm) * x * (1 - z * S) + (1 - al * m) * x * x * C + m, d = F / D;
      x -= d;
      if (Math.abs(d) < 1e-8 * Math.max(1, Math.abs(x))) break;
    }
    const z = al * x * x, f = 1 - ((x * x) / m) * stumpC(z), g = dt - (x ** 3 / sm) * stumpS(z), r = r0.map((q, i) => f * q + g * v0[i]), R = len(r);
    const fd = (sm / R / m) * (z * stumpS(z) - 1) * x, gd = 1 - ((x * x) / R) * stumpC(z);
    return { r, v: r0.map((q, i) => fd * q + gd * v0[i]) };
  }

  const leaveEarth = (vinf) => Math.sqrt(vinf ** 2 + (2 * M.MU_E) / M.PARK) - Math.sqrt(M.MU_E / M.PARK);

  function trip(world, leave, days) {
    const a = planetState('earth', leave), b = planetState(world.id, leave + days * DAY), s = lambert(a.r, b.r, days * DAY);
    if (!s) return null;
    const out = s.v1.map((x, i) => x - a.v[i]), inn = s.v2.map((x, i) => x - b.v[i]), vOut = len(out), vIn = len(inn), dv = leaveEarth(vOut);
    // With air to brake against, arriving fast costs heat shield rather than fuel
    const low = world.R + 100, brake = world.airless ? Math.sqrt(vIn ** 2 + (2 * world.mu) / low) - Math.sqrt(world.mu / low) : 0;
    return { leave, days, from: a, to: b, v1: s.v1, v2: s.v2, out, inn, vOut, vIn, dv, brake, cost: dv + brake + (world.airless ? 0 : 0.04 * vIn) };
  }

  // Try every departure over the next `span` days against every flight time, then polish the best one.
  function bestTrip(world, from, span = 800, nx = 80, ny = 48) {
    const a = ORBITS[world.id][0][0], hohmann = (Math.PI * Math.sqrt((((1 + a) / 2) * AU) ** 3 / MU_S)) / DAY;
    const d0 = hohmann * 0.45, d1 = hohmann * (a > 3 ? 1.15 : 1.9), grid = [];
    let best = null;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const s = trip(world, from + ((i + 0.5) / nx) * span * DAY, d0 + ((j + 0.5) / ny) * (d1 - d0));
      grid.push(s ? s.cost : Infinity);
      if (s && (!best || s.cost < best.cost)) best = s;
    }
    if (!best) return null;
    let sx = (span / nx) * DAY, sy = (d1 - d0) / ny, tries = nx * ny;
    while (sx > 600) {
      let moved = false;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const s = best.leave + dx * sx < from ? null : trip(world, best.leave + dx * sx, best.days + dy * sy);
        tries++;
        if (s && s.cost < best.cost) { best = s; moved = true; }
      }
      if (!moved) { sx /= 2; sy /= 2; }
    }
    return { ...best, tries, hohmann, grid: { nx, ny, from, span, d0, d1, cost: grid } };
  }

  // Stack of equal-effort stages. Tanks and engines weigh `dead` of each stage's propellant. Masses in tonnes.
  function rocket(payload, dv, isp, dead = 0.08, most = 5) {
    let best = null;
    for (let n = 1; n <= most; n++) {
      const ratio = Math.exp((dv * 1000) / n / (isp * G0));
      let m = payload, ok = true;
      for (let i = 0; i < n; i++) { const k = 1 - dead * (ratio - 1); if (k <= 0.02) { ok = false; break; } m += ((ratio - 1) * m * (1 + dead)) / k; }
      if (ok && (!best || m < best.mass * 0.93)) best = { mass: m, stages: n };
    }
    return best;
  }

  Object.assign(M, { AU, MU_S, ORBITS, planetState, lambert, coast, bestTrip, trip, rocket, leaveEarth });
})(globalThis);
