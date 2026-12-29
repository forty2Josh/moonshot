// The whole flight as one timeline. t = seconds after the burn that leaves Earth orbit.
(function (root) {
  'use strict';
  const M = root.Moonshot, { MU_E, MU_M, R_E, R_M, PARK } = M;
  const RAD = Math.PI / 180, TAU = 2 * Math.PI, LOW = R_M + 110;
  const wrap = (a) => ((a % TAU) + TAU) % TAU;
  const signed = (a) => wrap(a + Math.PI) - Math.PI;

  // Somewhere on the near side, preferably with the Sun about 18° up so that craters throw useful shadows.
  function chooseSite(toEarth, toSun) {
    let best = null;
    for (let deg = -60; deg <= 60; deg++) {
      const sun = 90 - Math.abs(signed(toEarth + deg * RAD - toSun)) / RAD;
      const score = Math.abs(sun - 18) + 0.12 * Math.abs(deg);
      if (!best || score < best.score) best = { deg, sun, score, angle: toEarth + deg * RAD };
    }
    best.dark = best.sun < 3;
    // Flight is towards decreasing angle, so the Sun is behind the crew if it lies at a larger angle
    best.sunBehind = signed(toSun - best.angle) > 0;
    return best;
  }
  function lighting(unixArrival) {
    const moon = M.moonPolar(unixArrival).lon * RAD, sun = M.sunLongitude(unixArrival) * RAD;
    return chooseSite(moon + Math.PI, sun);
  }

  function create(epoch, seed = Math.floor(epoch / 60)) {
    const plan = M.solve(epoch);
    if (!plan.ok) return { ok: false, plan };
    const { env, perilune } = plan, n = Math.sqrt(MU_M / LOW ** 3);
    const at = env.moon(perilune.t), toEarth = Math.atan2(-at[1], -at[0]);
    const toSun = M.sunLongitude(epoch + perilune.t) * RAD;
    const site = chooseSite(toEarth, toSun);
    const { PDI, vPdi } = M.lander;
    const pdiAngle = site.angle + PDI.range / (R_M * 1000), doiAngle = pdiAngle + Math.PI;
    const tLoi = perilune.t, tDoi = tLoi + (wrap(perilune.angle - doiAngle) + TAU) / n;
    const rp = R_M + PDI.h / 1000, a = (LOW + rp) / 2, half = Math.PI * Math.sqrt(a ** 3 / MU_M);
    const tPdi = tDoi + half;
    const doiDv = Math.sqrt(MU_M / LOW) - Math.sqrt(MU_M * (2 / LOW - 1 / a));
    const parkN = Math.sqrt(MU_E / PARK ** 3), path = plan.path;

    function onPath(t) {
      let lo = 0, hi = path.length - 1;
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (path[mid][0] <= t) lo = mid; else hi = mid; }
      const p = path[lo], q = path[hi], h = q[0] - p[0] || 1, u = Math.max(0, Math.min(1, (t - p[0]) / h)), w = 1 - u;
      return [1, 2, 3, 4].map((i) => {
        if (i > 2) return p[i] * w + q[i] * u;
        return (1 + 2 * u) * w * w * p[i] + u * w * w * h * p[i + 2] + u * u * (3 - 2 * u) * q[i] - u * u * w * h * q[i + 2];
      });
    }
    // Position around the Moon: { r, angle }
    function lunar(t) {
      if (t <= tDoi) return { r: LOW, angle: perilune.angle - n * (t - tLoi), v: Math.sqrt(MU_M / LOW), climb: 0 };
      const e = (LOW - rp) / (LOW + rp), m = Math.PI + (Math.PI * (Math.min(t, tPdi) - tDoi)) / half;
      let E = m;
      for (let i = 0; i < 12; i++) E -= (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E));
      const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2)), r = a * (1 - e * Math.cos(E));
      return { r, angle: doiAngle - (wrap(nu) - Math.PI), v: Math.sqrt(MU_M * (2 / r - 1 / a)), climb: 0 };
    }
    // Geocentric state [x, y, vx, vy] and how it relates to the Moon
    function state(t, goHome = false, landerNow = null) {
      if (t < 0) {
        const phi = plan.phi + parkN * t, v = Math.sqrt(MU_E / PARK);
        return { y: M.depart(phi, v), place: 'earth orbit' };
      }
      if (t < tLoi || goHome) return { y: onPath(Math.min(t, plan.home.t)), place: 'coast' };
      const q = env.moon(t);
      const o = landerNow ? { r: R_M + landerNow.h / 1000, angle: site.angle - landerNow.s / (R_M * 1000), v: landerNow.vs / 1000 } : lunar(t);
      const c = Math.cos(o.angle), s = Math.sin(o.angle);
      return { y: [q[0] + o.r * c, q[1] + o.r * s, q[2] + o.v * s, q[3] - o.v * c], place: 'lunar orbit', orbit: o };
    }

    return {
      ok: true, epoch, seed, plan, env, site, toEarth, toSun, state, lunar, tLoi, tDoi, tPdi, doiDv, tHome: plan.home.t, vPdi,
      phase: M.moonPhase(epoch + tLoi), distance: Math.hypot(at[0], at[1]),
      newLander: () => M.lander.create(M.createTerrain(seed)),
    };
  }

  // The next day whose arrival has good light
  function nextWindow(from) {
    for (let d = 0; d < 32; d++) { const s = lighting(from + d * 86400 + 70 * 3600); if (s.sun > 10 && s.sun < 26) return from + d * 86400; }
    return from;
  }

  const get = (t) => { const s = Math.abs(Math.round(t)), p = (x) => String(x).padStart(2, '0'); return `${t < 0 ? '-' : ''}${String(Math.floor(s / 3600)).padStart(3, '0')}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`; };
  root.Moonshot = Object.assign(root.Moonshot, { createMission: create, lighting, nextWindow, formatGet: get, R_EARTH: R_E });
})(globalThis);
