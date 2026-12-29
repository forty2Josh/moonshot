// The landing, seen from the side.
(function (root) {
  'use strict';
  const { lander: L, createTerrain } = root.Moonshot, DEG = Math.PI / 180;

  function createGround(canvas) {
    const c = canvas.getContext('2d'), dust = [];
    let scale = 0.2, camS = null, camH = 0, far = null;

    function earth(x, y, r, lit, left) {
      c.save(); c.translate(x, y); c.scale(left ? -1 : 1, 1);
      c.fillStyle = '#0d1520'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
      const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, '#dfeaf2'); g.addColorStop(0.5, '#4f86bd'); g.addColorStop(1, '#2b5c93');
      c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
      c.ellipse(0, 0, r * Math.abs(1 - 2 * lit), r, 0, Math.PI / 2, -Math.PI / 2, lit < 0.5); c.fill();
      c.restore();
    }

    function craft(l, X, Y, k, time) {
      c.save(); c.translate(X(l.s), Y(l.h)); c.rotate(l.tilt); c.scale(k, -k); // metres, y up, origin at the footpads
      const line = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p))); c.stroke(); };
      const poly = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((p) => c.lineTo(...p)); c.closePath(); c.fill(); };
      if (l.throttle > 0) {
        const len = 5 + 13 * l.throttle + Math.sin(time * 41) * 0.8, g = c.createLinearGradient(0, 1.2, 0, 1.2 - len);
        g.addColorStop(0, 'rgba(210,225,255,.75)'); g.addColorStop(0.25, 'rgba(160,185,240,.28)'); g.addColorStop(1, 'rgba(140,160,230,0)');
        poly([[-0.7, 1.2], [0.7, 1.2], [1.2 + len * 0.16, 1.2 - len], [-1.2 - len * 0.16, 1.2 - len]], g);
      }
      for (const m of [-1, 1]) {
        line([[m * 2, 2.9], [m * 4.4, 0.1]], 0.22, '#c9a65a'); line([[m * 2, 1.7], [m * 3.7, 0.95]], 0.13, '#94783d'); line([[m * 3.9, 0], [m * 4.9, 0]], 0.26, '#b8b4a8');
      }
      line([[0, 1.6], [0, 0.2]], 0.16, '#94783d');
      poly([[-0.45, 1.7], [0.45, 1.7], [0.8, 0.7], [-0.8, 0.7]], '#4c4a47');
      poly([[-2.2, 1.6], [2.2, 1.6], [2.2, 3.2], [-2.2, 3.2]], '#b98b32'); poly([[-2.2, 1.6], [-0.5, 1.6], [-0.9, 3.2], [-2.2, 3.2]], '#d9ad4e');
      poly([[-1.9, 3.2], [1.9, 3.2], [2.3, 4.2], [1.7, 5.9], [0.7, 6.5], [-0.9, 6.5], [-1.9, 5.7], [-2.2, 4.3]], '#a5a6a4');
      poly([[-1.9, 3.2], [-0.4, 3.2], [-0.5, 6.5], [-0.9, 6.5], [-1.9, 5.7], [-2.2, 4.3]], '#cfd0cc');
      poly([[1, 4.9], [1.95, 4.9], [1.55, 5.8], [1, 5.6]], '#15181c');
      line([[0.2, 6.5], [0.2, 7.3]], 0.12, '#cfd0cc'); line([[-0.6, 7.3], [1, 7.6]], 0.2, '#cfd0cc');
      c.restore();
    }

    function draw(l, m, time, dt) {
      const d = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
      c.setTransform(d, 0, 0, d, 0, 0);
      far ??= createTerrain(l.terrain.seed + 5);
      const agl = Math.max(0, L.above(l)), want = Math.min(H / 62, (H * 0.6) / Math.max(38, agl * 1.25 + 14)), ease = 1 - Math.exp(-dt * 1.6);
      if (camS === null) { scale = want; camS = l.s; camH = l.h; }
      scale *= (want / scale) ** ease;
      camS = l.s + Math.max(-0.12 * W, Math.min(0.12 * W, l.vs * 1.2 * scale)) / scale;
      const floor = l.terrain.height(l.s), aim = floor + (H * 0.3) / scale;
      camH += (Math.max(aim, l.h - (H * 0.28) / scale) - camH) * Math.min(1, ease * 3);
      const X = (s) => W / 2 + (s - camS) * scale, Y = (h) => H / 2 - (h - camH) * scale;

      c.fillStyle = '#050506'; c.fillRect(0, 0, W, H);
      const sun = m.site.sun, dark = m.site.dark, sunLeft = m.site.sunBehind;
      if (dark) { c.fillStyle = '#c9ced8'; for (let i = 0; i < 90; i++) { const q = Math.sin(i * 91.7) * 43758.5, p = Math.sin(i * 47.3) * 24634.6; c.globalAlpha = 0.25 + 0.7 * Math.abs(Math.sin(i)); c.fillRect((q - Math.floor(q)) * W, (p - Math.floor(p)) * H * 0.7, 1.3, 1.3); } c.globalAlpha = 1; }
      const lean = m.site.deg / 90; // where Earth stands in the sky: 0 = overhead, forward is to the right
      earth(W * (0.5 + lean * 0.62), H * (0.13 + 0.42 * Math.abs(lean)), Math.max(9, H * 0.022), 1 - m.phase.lit, sunLeft);

      // Distant hills
      c.fillStyle = dark ? '#0d0f13' : '#1d1c1b'; c.beginPath(); c.moveTo(0, H);
      const base = Y(floor) - 6;
      for (let x = 0; x <= W; x += 5) c.lineTo(x, base - H * 0.035 - far.height(camS * 0.12 + x * 2.2) * 0.35);
      c.lineTo(W, H); c.fill();

      // Main ground: light each sample, cast shadows away from the Sun
      const n = Math.ceil(W / 3) + 1, ds = 3 / scale, hs = new Float64Array(n), shade = new Float64Array(n), s0 = camS - W / 2 / scale;
      for (let i = 0; i < n; i++) hs[i] = l.terrain.height(s0 + i * ds);
      const tan = Math.tan(Math.max(sun, 1) * DEG); let shadow = -Infinity;
      for (let j = 0; j < n; j++) {
        const i = sunLeft ? j : n - 1 - j;
        shadow = Math.max(hs[i], shadow - ds * tan);
        const a = hs[Math.max(0, i - 1)], b = hs[Math.min(n - 1, i + 1)], rise = Math.atan2(b - a, 2 * ds) * (sunLeft ? 1 : -1);
        shade[i] = dark ? 0.16 + 0.1 * Math.cos(rise) : shadow > hs[i] + 0.05 ? 0.05 : Math.max(0.05, Math.min(1, 0.2 + 1.7 * Math.sin(sun * DEG + rise)));
      }
      const g = c.createLinearGradient(0, base - 20, 0, Math.min(H, base + H * 0.5));
      g.addColorStop(0, dark ? '#1a1d24' : '#4b4844'); g.addColorStop(1, dark ? '#0a0b0e' : '#191817');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
      for (let i = 0; i < n; i++) c.lineTo(i * 3, Y(hs[i]));
      c.lineTo(W, H); c.fill();
      for (const [depth, alpha] of [[26, 0.16], [12, 0.32], [4, 0.9]]) for (let i = 0; i < n - 1; i++) {
        const v = shade[i], tone = dark ? [v * 170, v * 190, v * 230] : [v * 232, v * 224, v * 210];
        c.fillStyle = `rgba(${tone.map(Math.round).join(',')},${alpha})`; c.fillRect(i * 3, Y(hs[i]) - 0.5, 3.2, depth);
      }

      if (l.spot !== null && !l.landed) {
        const x = X(l.spot), y = Y(l.terrain.height(l.spot));
        c.strokeStyle = '#e8574a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 9, y - 22); c.lineTo(x, y - 8); c.lineTo(x + 9, y - 22); c.stroke();
      }
      // Dust: no air, so it flies flat and straight
      if (l.throttle > 0 && agl < 35 && !l.landed) for (let i = 0; i < 6 * l.throttle * (1 - agl / 35) + 0.5; i++) {
        const side = Math.random() < 0.5 ? -1 : 1, s = l.s + side * (1 + Math.random() * 5);
        dust.push({ s, h: l.terrain.height(s) + 0.2, vs: side * (22 + Math.random() * 45), vh: 1 + Math.random() * 7, life: 1.1 });
      }
      c.strokeStyle = dark ? '#8d96a8' : '#d8d0c2'; c.lineWidth = 1;
      for (let i = dust.length - 1; i >= 0; i--) {
        const p = dust[i]; p.s += p.vs * dt; p.h += p.vh * dt; p.vh -= 1.62 * dt; p.life -= dt;
        if (p.life <= 0) { dust.splice(i, 1); continue; }
        c.globalAlpha = p.life * 0.28; c.beginPath(); c.moveTo(X(p.s), Y(p.h)); c.lineTo(X(p.s - p.vs * 0.05), Y(p.h - p.vh * 0.05)); c.stroke();
      }
      c.globalAlpha = 1;
      const k = Math.max(scale, 2.6);
      if (l.landed && !l.landed.safe) { c.save(); c.globalAlpha = 0.9; l = { ...l, tilt: l.tilt + 1.2 * (l.landed.side < 0 ? -1 : 1) }; craft(l, X, Y, k, time); c.restore(); } else craft(l, X, Y, k, time);
      if (scale < 2.6) { c.strokeStyle = 'rgba(232,227,214,.4)'; c.setLineDash([3, 5]); c.lineWidth = 1; c.beginPath(); c.moveTo(X(l.s), Y(l.h) + 6); c.lineTo(X(l.s), Y(floor)); c.stroke(); c.setLineDash([]); }
    }
    return { draw, reset() { camS = null; dust.length = 0; far = null; } };
  }
  root.Moonshot.createGround = createGround;
})(globalThis);
