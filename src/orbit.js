// Spaceflight in the Earth–Moon system. Geocentric frame, km and seconds.
(function (root) {
  'use strict';
  const MU_E = 398600.4418, MU_M = 4902.8, R_E = 6378.137, R_M = 1737.4;
  const MU_S_AU3 = 132712440018 / 149597870.7 ** 3; // Sun's tide per km
  const m = [0, 0, 0, 0];

  function accel(t, y, moon, sun, out) {
    moon(t, m);
    const dx = y[0] - m[0], dy = y[1] - m[1];
    const re3 = Math.hypot(y[0], y[1]) ** 3, rm3 = Math.hypot(dx, dy) ** 3, m3 = Math.hypot(m[0], m[1]) ** 3;
    const tide = sun ? MU_S_AU3 : 0, along = sun ? 3 * (y[0] * sun[0] + y[1] * sun[1]) : 0, sx = sun ? sun[0] : 0, sy = sun ? sun[1] : 0;
    out[0] = y[2];
    out[1] = y[3];
    // Moon's pull, minus its pull on the Earth (the frame falls with the Earth), plus the Sun's tide
    out[2] = (-MU_E * y[0]) / re3 - MU_M * (dx / rm3 + m[0] / m3) + tide * (along * sx - y[0]);
    out[3] = (-MU_E * y[1]) / re3 - MU_M * (dy / rm3 + m[1] / m3) + tide * (along * sy - y[1]);
  }

  // Dormand–Prince 5(4)
  const A = [[1 / 5], [3 / 40, 9 / 40], [44 / 45, -56 / 15, 32 / 9], [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
    [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656], [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84]];
  const C = [1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
  const ERR = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

  function tryStep(f, t, y, h, k) {
    const z = [0, 0, 0, 0];
    f(t, y, k[0]);
    for (let s = 0; s < 6; s++) {
      for (let i = 0; i < 4; i++) { let a = 0; for (let j = 0; j <= s; j++) a += A[s][j] * k[j][i]; z[i] = y[i] + h * a; }
      f(t + C[s] * h, z, k[s + 1]);
    }
    return z;
  }

  // Integrate until stop(t, y) changes from negative to positive (refined by bisection), or tEnd.
  function propagate(env, t, y, tEnd, { stop, tol = 1e-9, keep } = {}) {
    const f = (tt, yy, out) => accel(tt, yy, env.moon, env.sun, out);
    const k = Array.from({ length: 7 }, () => [0, 0, 0, 0]);
    let h = 10, g = stop ? stop(t, y) : 0;
    keep?.push([t, ...y]);
    for (let n = 0; n < 200000 && t < tEnd; n++) {
      h = Math.min(h, tEnd - t);
      const z = tryStep(f, t, y, h, k);
      let e = 0;
      for (let i = 0; i < 4; i++) {
        let d = 0;
        for (let j = 0; j < 7; j++) d += ERR[j] * k[j][i];
        const scale = i < 2 ? Math.hypot(z[0], z[1]) : Math.hypot(z[2], z[3]);
        e = Math.max(e, Math.abs(h * d) / (tol * scale));
      }
      if (e > 1) { h *= Math.max(0.2, 0.9 * e ** -0.2); continue; }
      if (stop) {
        const gz = stop(t + h, z);
        if (g < 0 && gz >= 0) {
          let lo = 0, hi = h;
          for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (stop(t + mid, tryStep(f, t, y, mid, k)) >= 0) hi = mid; else lo = mid; }
          y = tryStep(f, t, y, hi, k); t += hi;
          keep?.push([t, ...y]);
          return { t, y, stopped: true };
        }
        g = gz;
      }
      t += h; y = z;
      keep?.push([t, ...y]);
      h *= Math.min(4, 0.9 * Math.max(e, 1e-6) ** -0.2);
    }
    return { t, y, stopped: false };
  }

  function relMoon(env, t, y) {
    const q = env.moon(t), x = y[0] - q[0], w = y[1] - q[1], vx = y[2] - q[2], vy = y[3] - q[3];
    return { x, y: w, vx, vy, r: Math.hypot(x, w), v: Math.hypot(vx, vy), h: x * vy - w * vx, rv: x * vx + w * vy };
  }

  function environment(epoch, hours = 240) {
    const s = root.Moonshot.sunLongitude(epoch + 3.5 * 86400) * (Math.PI / 180);
    return { epoch, moon: root.Moonshot.track(epoch, hours), sun: [Math.cos(s), Math.sin(s)] };
  }

  root.Moonshot = Object.assign(root.Moonshot || {}, { MU_E, MU_M, R_E, R_M, accel, propagate, relMoon, environment });
})(globalThis);
