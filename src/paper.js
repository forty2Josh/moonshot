// Drawing helpers for the charts on the flight plan.
(function (root) {
  'use strict';
  const M = root.Moonshot, INK = '#23262d', RED = '#b8382a', BLUE = '#3b5a86', FAINT = '#8f8a7c';
  const label = (c, text, x, y, align = 'left', color = INK) => { c.font = '11px Courier, "Courier New", monospace'; c.textAlign = align; c.fillStyle = color; c.fillText(text, x, y); };
  const dot = (c, x, y) => { c.fillStyle = RED; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); };
  const cross = (c, x, y) => { c.strokeStyle = RED; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 4, y - 4); c.lineTo(x + 4, y + 4); c.moveTo(x + 4, y - 4); c.lineTo(x - 4, y + 4); c.stroke(); };
  // A world, inked in on its night side
  function disc(c, x, y, r, sun) {
    c.fillStyle = '#f4f1e8'; c.strokeStyle = INK; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
    c.fillStyle = 'rgba(35,38,45,.72)'; c.beginPath(); c.arc(x, y, r, -sun + Math.PI / 2, -sun + Math.PI * 1.5); c.fill();
  }
  // A few dozen of the solver's trial flights, flown roughly for the chart
  function sketch(m, count = 40) {
    const { tries } = m.plan, out = [];
    for (let i = 0; i < count; i++) {
      const s = tries[Math.floor((i / count) ** 0.7 * (tries.length - 1))], keep = [];
      M.propagate(m.env, 0, M.depart(s.phi, s.v), 78 * 3600, { tol: 3e-6, keep, stop: (t, y) => 1800 - M.relMoon(m.env, t, y).r });
      out.push(keep);
    }
    return out;
  }
  // Height against distance to go, with the track flown so far
  function descent(c, w, h, l, start) {
    const w0 = l.world, agl = (w0 ? M.descent : M.lander).above(l), base = w0?.floats ? 0 : l.terrain.height(l.spot ?? l.s), close = l.phase !== 'braking' && l.phase !== 'entry';
    const spanS = close ? Math.max(500, Math.min(11000, Math.abs(l.s) * 1.25)) : start.range * 1.04, spanH = close ? Math.max(120, Math.min(w0 ? 1e6 : 3300, Math.max(Math.abs(agl), 1) * 1.5)) : start.h * 1.15;
    const X = (s) => w - 26 + (s / spanS) * (w - 60), Y = (z) => h - 22 - (z / spanH) * (h - 40), far = spanS > 3000;
    c.strokeStyle = FAINT; c.lineWidth = 1; c.beginPath(); c.moveTo(20, Y(0)); c.lineTo(w - 6, Y(0)); c.stroke();
    for (const f of [0.5, 1]) {
      const z = (spanH / 1.15) * f, s = spanS * f;
      label(c, far ? `${(z / 1000).toFixed(1)} km` : `${Math.round(z)} m`, 2, Y(z) + 3, 'left', FAINT);
      label(c, far ? `${Math.round(s / 1000)} km` : `${Math.round(s)} m`, X(-s) + (f === 1 ? 14 : 0), h - 6, 'center', FAINT);
    }
    cross(c, X(l.spot ?? 0), Y(0));
    l.track ??= [];
    const last = l.track.at(-1);
    if (!last || l.t - last[2] > 0.6) l.track.push([l.s, l.h, l.t]);
    c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
    c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); for (const p of l.track) c.lineTo(X(p[0]), Y(p[1] - base)); c.lineTo(X(l.s), Y(l.h - base)); c.stroke();
    dot(c, X(l.s), Y(Math.max(0, l.h - base))); c.restore();
  }
  M.paper = { INK, RED, BLUE, FAINT, label, dot, cross, disc, sketch, descent };
})(globalThis);
