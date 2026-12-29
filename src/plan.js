// Finds the burn that leaves Earth orbit, swings behind the Moon at the right height and, if nothing else
// is done, falls back to Earth at the right height too: a free-return trajectory.
(function (root) {
  'use strict';
  const M = root.Moonshot, { MU_E, MU_M, R_E, R_M } = M;
  const PARK = R_E + 185, PERILUNE = R_M + 110, RETURN = R_E + 45;
  const HOUR = 3600;

  const depart = (phi, v) => [PARK * Math.cos(phi), PARK * Math.sin(phi), -v * Math.sin(phi), v * Math.cos(phi)];

  // Signed closest approach to the Moon: negative when passing in front of it, against its spin (the way we want).
  function flyby(env, phi, v, tol, keep) {
    const near = 40000;
    const a = M.propagate(env, 0, depart(phi, v), 130 * HOUR, { tol, keep, stop: (t, y) => near - M.relMoon(env, t, y).r });
    const q = M.relMoon(env, a.t, a.y);
    if (!a.stopped) return { rp: NaN, miss: q.r };
    const energy = (q.v * q.v) / 2 - MU_M / q.r, e = Math.sqrt(1 + (2 * energy * q.h * q.h) / (MU_M * MU_M));
    return { rp: ((q.h * q.h) / (MU_M * (1 + e))) * Math.sign(q.h), at: a, b: q.h / Math.sqrt(2 * energy) };
  }

  function toPerilune(env, at, tol, keep) {
    return M.propagate(env, at.t, at.y, at.t + 60 * HOUR, { tol, keep, stop: (t, y) => M.relMoon(env, t, y).rv });
  }

  function solveFree(f, a, b, fa, fb, eps, max = 60) {
    // Bisection sharpened by false position (Illinois). Needs a sign change.
    let side = 0;
    for (let i = 0; i < max; i++) {
      let c = (a * fb - b * fa) / (fb - fa);
      if (!(c > Math.min(a, b) && c < Math.max(a, b)) || i % 6 === 5) c = (a + b) / 2;
      const fc = f(c);
      if (Math.abs(fc) < eps || Math.abs(b - a) < 1e-14) return c;
      if (fc * fb < 0) { a = b; fa = fb; b = c; fb = fc; side = 0; }
      else { b = c; fb = fc; if (side) fa /= 2; side = 1; }
    }
    return b;
  }

  // For one departure speed, find the departure angle with the right perilune.
  function aim(env, v, guess, tries, tol) {
    const target = (phi) => {
      const f = flyby(env, phi, v, tol);
      tries?.push({ phi, v });
      return Number.isFinite(f.rp) ? f.rp + PERILUNE : NaN;
    };
    let last = NaN, lastPhi = 0;
    const span = guess.width, n = guess.steps;
    for (let i = 0; i <= n; i++) {
      const phi = guess.phi - span + (2 * span * i) / n, g = target(phi);
      if (Number.isFinite(g) && Number.isFinite(last) && g * last <= 0 && Math.abs(g - last) < 80000) {
        return solveFree(target, lastPhi, phi, last, g, 0.05);
      }
      last = g; lastPhi = phi;
    }
    return NaN;
  }

  function flyHome(env, phi, v, tol, keep) {
    const f = flyby(env, phi, v, tol, keep);
    if (!f.at) return null;
    const lune = toPerilune(env, f.at, tol, keep);
    const home = M.propagate(env, lune.t, lune.y, lune.t + 110 * HOUR, { tol, keep, stop: (t, y) => (t - lune.t < 20 * HOUR ? -1 : y[0] * y[2] + y[1] * y[3]) });
    const h = home.y[0] * home.y[3] - home.y[1] * home.y[2];
    return { lune, home, h, perigee: Math.hypot(home.y[0], home.y[1]) };
  }

  function solve(epoch) {
    const env = M.environment(epoch), tries = [];
    const vEsc = Math.sqrt((2 * MU_E) / PARK);
    const angleAt = (hours) => { const q = env.moon(hours * HOUR); return Math.atan2(q[1], q[0]); };
    const samples = [];
    let guess = null, best = null;
    // Return height depends on speed far more sharply than on angle, so step through speeds and look for a sign change.
    const wanted = Math.sqrt(2 * MU_E * RETURN);
    const error = (v, tol) => {
      const phi = aim(env, v, guess ?? { phi: angleAt(72) + Math.PI - 0.12, width: 0.6, steps: 40 }, tries, tol);
      if (!Number.isFinite(phi)) return { e: NaN };
      const r = flyHome(env, phi, v, tol);
      return { e: r.h - wanted, phi, r };
    };
    for (let i = 0; i <= 26; i++) {
      const v = vEsc - 0.115 + i * 0.0035, s = error(v, 1e-7);
      if (Number.isFinite(s.e)) {
        guess = { phi: s.phi, width: 0.25, steps: 16 };
        const p = samples.at(-1);
        if (p && p.e * s.e < 0 && Math.abs(p.e - s.e) < 120000) { best = [p, { v, ...s }]; break; }
        samples.push({ v, ...s });
      }
    }
    if (!best) return { env, tries, samples, ok: false };
    let phi = best[1].phi;
    guess = { phi, width: 0.02, steps: 4 };
    let v = solveFree((x) => { const s = error(x, 1e-9); if (Number.isFinite(s.phi)) phi = s.phi; return s.e; }, best[0].v, best[1].v, best[0].e, best[1].e, 8);
    // The search above used two-body shortcuts. Finish with Newton steps on the full simulation.
    const miss = (f, s) => {
      const g = flyHome(env, f, s, 1e-10);
      return g && [M.relMoon(env, g.lune.t, g.lune.y).r - PERILUNE, g.perigee - RETURN];
    };
    for (let i = 0; i < 12; i++) {
      const m0 = miss(phi, v);
      if (!m0) return { env, tries, samples, ok: false };
      tries.push({ phi, v });
      if (Math.abs(m0[0]) < 0.01 && Math.abs(m0[1]) < 0.05) break;
      const dp = 1e-7, dv = 1e-7, a = miss(phi + dp, v), b = miss(phi, v + dv);
      const [j00, j10] = a.map((x, k) => (x - m0[k]) / dp), [j01, j11] = b.map((x, k) => (x - m0[k]) / dv);
      const det = j00 * j11 - j01 * j10, sp = (j01 * m0[1] - j11 * m0[0]) / det, sv = (j10 * m0[0] - j00 * m0[1]) / det;
      const k = Math.min(1, 3e-3 / Math.abs(sp), 3e-4 / Math.abs(sv));
      phi += k * sp;
      v += k * sv;
    }
    const path = [], r = flyHome(env, phi, v, 1e-10, path);
    const q = M.relMoon(env, r.lune.t, r.lune.y);
    return {
      ok: Math.abs(r.perigee - RETURN) < 5, env, tries, phi, v, path, epoch,
      tliDv: v - Math.sqrt(MU_E / PARK),
      perilune: { t: r.lune.t, alt: q.r - R_M, speed: q.v, angle: Math.atan2(q.y, q.x), spin: Math.sign(q.h) },
      loiDv: q.v - Math.sqrt(MU_M / q.r),
      home: { t: r.home.t, alt: r.perigee - R_E, spin: Math.sign(r.h), speed: Math.hypot(r.home.y[2], r.home.y[3]) },
    };
  }

  root.Moonshot = Object.assign(root.Moonshot, { solve, depart, PARK });
})(globalThis);
