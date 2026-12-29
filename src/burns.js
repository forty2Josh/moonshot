// Long engine burns, flown second by second instead of assumed to be instant. Kilometres and seconds.
(function (root) {
  'use strict';
  const M = root.Moonshot, G0 = 9.80665;
  // From a circular orbit, push along the direction of travel until fast enough to coast away at vinf.
  // `push(dv)` gives the acceleration in g after dv km/s of burning.
  function spiral(r0, vinf, mu, push, dt = 1) {
    let x = r0, y = 0, u = 0, v = Math.sqrt(mu / r0), t = 0, dv = 0;
    const path = [], energy = () => (u * u + v * v) / 2 - mu / Math.hypot(x, y), goal = (vinf * vinf) / 2;
    const acc = (x, y, u, v, a) => { const r = Math.hypot(x, y), s = Math.hypot(u, v); return [(-mu * x) / r ** 3 + (a * u) / s, (-mu * y) / r ** 3 + (a * v) / s]; };
    while (energy() < goal && t < 20000) {
      const g = push(dv), a = (g * G0) / 1000;
      path.push([t, x, y, u, v, g]);
      const speed = Math.hypot(u, v), h = Math.min(dt, Math.max(1e-6, (goal - energy()) / (a * speed)));
      const [ax, ay] = acc(x, y, u, v, a), xm = x + (u * h) / 2, ym = y + (v * h) / 2, um = u + (ax * h) / 2, vm = v + (ay * h) / 2, [bx, by] = acc(xm, ym, um, vm, a);
      x += um * h; y += vm * h; u += bx * h; v += by * h; t += h; dv += a * h;
      if (goal - energy() < 1e-7) break;
    }
    path.push([t, x, y, u, v, push(dv)]);
    return { path, time: t, dv };
  }
  // The ship gets lighter as it burns, so the push grows until the engines are throttled back
  const engine = (isp, start = 0.5, most = 1.5) => (dv) => Math.min(most, start * Math.exp((dv * 1000) / (isp * G0)));
  const finish = (b) => ({ ...b, peak: Math.max(...b.path.map((p) => p[5])), start: b.path[0], end: b.path.at(-1) });

  const burnAway = (r0, vinf, mu, isp) => finish(spiral(r0, vinf, mu, engine(isp)));
  // Braking into orbit is the same burn run backwards, except that the ship is lightest at the end
  function burnInto(r0, vinf, mu, isp) {
    const e = engine(isp);
    let total = Math.sqrt(vinf ** 2 + (2 * mu) / r0) - Math.sqrt(mu / r0), b;
    for (let i = 0; i < 6; i++) { const whole = total; b = spiral(r0, vinf, mu, (dv) => e(Math.max(0, whole - dv))); total = b.dv; }
    return finish({ ...b, path: b.path.map(([t, x, y, u, v, g]) => [b.time - t, x, -y, -u, v, g]).reverse() });
  }
  function during(b, t) {
    let i = Math.min(b.path.length - 1, Math.max(1, Math.ceil(t)));
    while (i < b.path.length - 1 && b.path[i][0] < t) i++;
    while (i > 1 && b.path[i - 1][0] > t) i--;
    const p = b.path[i - 1], q = b.path[i], k = Math.max(0, Math.min(1, (t - p[0]) / (q[0] - p[0] || 1)));
    return p.map((a, j) => a + (q[j] - a) * k);
  }
  // Colours shared by the map, the legend and the flight plan
  const mix = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));
  const ramp = (stops, k) => { const f = Math.max(0, Math.min(1, k)) * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(f)); return `rgb(${mix(stops[i], stops[i + 1], f - i).join(',')})`; };
  const ENGINE = [[255, 214, 102], [255, 140, 40], [255, 62, 38]], AIR = [[112, 92, 255], [214, 72, 236], [255, 190, 236]];
  const phaseColor = (kind, g = 0) => (kind === 'engine' ? ramp(ENGINE, g / 1.6) : kind === 'air' ? ramp(AIR, g / 5) : kind === 'drift' ? 'rgb(84,204,150)' : 'rgb(88,172,250)');
  Object.assign(M, { burnAway, burnInto, during, phaseColor });
})(globalThis);
