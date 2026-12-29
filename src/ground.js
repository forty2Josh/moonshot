// The landing, seen from the side.
(function (root) {
  'use strict';
  const { createTerrain } = root.Moonshot, DEG = Math.PI / 180;
  // sky: top and horizon; hills; ground: near the horizon and below; tone: the lit surface. No entry means airless and grey.
  const LOOK = {
    mercury: { hills: '#1f1b18', ground: ['#544a41', '#1c1815'], tone: [226, 206, 184] },
    venus: { sky: ['#a9681f', '#e2a94f'], hills: '#a8641f', ground: ['#7c4519', '#2f1a0b'], tone: [214, 138, 66], haze: 1 },
    mars: { sky: ['#8f6a4e', '#dcb48c'], hills: '#a8694a', ground: ['#8b4a2f', '#3a1d13'], tone: [226, 146, 104], haze: 1 },
    jupiter: { sky: ['#6b7f9c', '#e8cfa6'], cloud: ['#fff4de', '#d9a876', '#a8653f'] },
    saturn: { sky: ['#8c8a78', '#efdcae'], cloud: ['#fff8e2', '#e3c98f', '#bd9a5f'] },
    uranus: { sky: ['#2f6f86', '#a9dbe0'], cloud: ['#f1ffff', '#b5e2e6', '#79b7c2'] },
    neptune: { sky: ['#14306f', '#6f9fe0'], cloud: ['#ffffff', '#a9c8f2', '#4d79c4'] },
  };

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

    // Afloat above a giant: no ground, only cloud decks sliding past
    function adrift(l, W, H, time, look) {
      const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, look.sky[0]); g.addColorStop(1, look.sky[1]); c.fillStyle = g; c.fillRect(0, 0, W, H);
      look.cloud.forEach((color, i) => {
        const depth = 0.35 + i * 0.5, px = 0.02 * depth, y0 = H * (0.62 + i * 0.13) + Math.max(-H, Math.min(H, l.h * px * 0.5));
        const f = c.createLinearGradient(0, y0 - 40, 0, y0 + H * 0.3); f.addColorStop(0, color); f.addColorStop(1, look.cloud[Math.min(2, i + 1)]);
        c.globalAlpha = 0.85; c.fillStyle = f; c.beginPath(); c.moveTo(0, H);
        for (let x = 0; x <= W + 8; x += 8) { const q = x / (70 + i * 60) + time * 0.03 * depth + i * 9; c.lineTo(x, y0 - (12 + i * 9) * (Math.sin(q) + 0.55 * Math.sin(q * 2.3 + 1) + 0.3 * Math.sin(q * 5.1))); }
        c.lineTo(W, H); c.fill();
      });
      c.globalAlpha = 1;
      const full = Math.cbrt((3 * l.world.volume) / 4 / Math.PI), k = (H * 0.72) / (full * 2 + 45), r = Math.max(5, full * Math.cbrt(l.fill)), sway = Math.sin(time * 0.6) * 0.015;
      c.save(); c.translate(W / 2, H * 0.86); c.rotate(sway); c.scale(k, -k);
      const top = 26 + r;
      c.strokeStyle = 'rgba(30,34,44,.7)'; c.lineWidth = 0.35; c.beginPath(); for (let i = -3; i <= 3; i++) { c.moveTo(i * 0.7, 6); c.lineTo((i / 3) * r * 0.62, top - r * 0.78); } c.stroke();
      const s = c.createRadialGradient(-r * 0.35, top + r * 0.4, r * 0.1, 0, top, r); s.addColorStop(0, '#fbf7ee'); s.addColorStop(0.7, '#d5cfc3'); s.addColorStop(1, '#8f8a86');
      c.fillStyle = s; c.beginPath(); c.ellipse(0, top, r * Math.min(1, 0.45 + l.fill), r, 0, 0, 7); c.fill();
      c.strokeStyle = 'rgba(80,74,70,.35)'; c.lineWidth = 0.3; for (const q of [0.25, 0.6]) { c.beginPath(); c.ellipse(0, top, r * q * Math.min(1, 0.45 + l.fill), r, 0, 0, 7); c.stroke(); }
      c.fillStyle = '#e9e5da'; c.beginPath(); c.roundRect(-4, -2, 8, 8, 2); c.fill(); c.fillStyle = '#b8382a'; c.fillRect(-4, 1, 8, 0.8); c.fillStyle = '#20252e'; for (const x of [-2.4, 0, 2.4]) { c.beginPath(); c.arc(x, 3.6, 0.7, 0, 7); c.fill(); }
      c.restore();
    }

    // The planet lander: a squat 20-tonne cargo ship on four legs. Metres, y up, origin at the footpads
    function ship(l, X, Y, k, time) {
      c.save(); c.translate(X(l.s), Y(l.h)); c.rotate(l.tilt); c.scale(k, -k);
      if (l.throttle > 0) for (const x of [-1.9, 0, 1.9]) {
        const len = 6 + 17 * l.throttle + Math.sin(time * 47 + x) * 1.1, g = c.createLinearGradient(0, 1.5, 0, 1.5 - len); g.addColorStop(0, 'rgba(255,250,235,.95)'); g.addColorStop(0.18, 'rgba(150,190,255,.6)'); g.addColorStop(0.6, 'rgba(255,150,90,.22)'); g.addColorStop(1, 'rgba(255,120,60,0)');
        c.fillStyle = g; c.beginPath(); c.moveTo(x - 0.5, 1.5); c.lineTo(x + 0.5, 1.5); c.quadraticCurveTo(x + 1.5, 1.5 - len * 0.4, x + 0.5, 1.5 - len); c.lineTo(x - 0.5, 1.5 - len); c.quadraticCurveTo(x - 1.5, 1.5 - len * 0.4, x - 0.5, 1.5); c.fill();
        c.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 1; i < 4; i++) { c.beginPath(); c.ellipse(x, 1.5 - len * 0.13 * i, 0.28, 0.45, 0, 0, 7); c.fill(); }
      }
      c.lineCap = 'round';
      const line = (pts, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); for (const p of pts) c.lineTo(...p); c.stroke(); };
      for (const m of [-1, 1]) { line([[m * 3.2, 4.6], [m * 6.2, 0.3]], 0.38, '#8c8f94'); line([[m * 3.2, 2.4], [m * 5.1, 1.7]], 0.22, '#63666c'); line([[m * 5.4, 0.1], [m * 7, 0.1]], 0.36, '#c4c6c8'); line([[m * 1.5, 3], [m * 2.3, 0.6]], 0.22, '#55585e'); }
      for (const x of [-1.9, 0, 1.9]) { c.fillStyle = '#3a3c42'; c.beginPath(); c.moveTo(x - 0.35, 2.6); c.lineTo(x + 0.35, 2.6); c.lineTo(x + 0.75, 1.4); c.lineTo(x - 0.75, 1.4); c.fill(); }
      const hull = c.createLinearGradient(-3.8, 0, 3.8, 0); hull.addColorStop(0, '#f4f1ea'); hull.addColorStop(0.45, '#d4d2cd'); hull.addColorStop(1, '#75767b');
      c.fillStyle = hull; c.beginPath(); c.moveTo(-3.6, 2.6); c.lineTo(3.6, 2.6); c.lineTo(3.6, 8.6); c.quadraticCurveTo(3.3, 12.4, 1.1, 13.6); c.lineTo(-1.1, 13.6); c.quadraticCurveTo(-3.3, 12.4, -3.6, 8.6); c.fill();
      const soot = c.createLinearGradient(0, 2.6, 0, 5.4); soot.addColorStop(0, 'rgba(40,26,20,.75)'); soot.addColorStop(1, 'rgba(40,26,20,0)'); c.fillStyle = soot; c.fillRect(-3.6, 2.6, 7.2, 2.8);
      c.fillStyle = '#b8382a'; c.fillRect(-3.6, 8, 7.2, 0.35); line([[-3.6, 5.5], [3.6, 5.5]], 0.07, 'rgba(40,42,48,.55)'); line([[-0.9, 2.7], [-0.9, 8]], 0.07, 'rgba(40,42,48,.4)');
      c.fillStyle = '#4b4e55'; c.fillRect(0.4, 3.2, 1.7, 2.9); c.fillStyle = '#ffd98a'; for (const x of [-2.1, -0.2, 1.7]) { c.beginPath(); c.arc(x, 9.8, 0.42, 0, 7); c.fill(); }
      c.fillStyle = '#20232b'; for (const m of [-1, 1]) c.fillRect(m * 3.7 - 0.2, 7, 0.4, 0.8);
      line([[0.5, 13.6], [0.5, 15.2]], 0.1, '#c8c9cb'); line([[-0.6, 13.6], [-0.9, 14.5]], 0.1, '#c8c9cb'); c.strokeStyle = '#e4e3de'; c.lineWidth = 0.16; c.beginPath(); c.arc(-1.2, 14.8, 0.7, -0.5, 2.2); c.stroke();
      c.restore();
    }
    const chance = (n) => { const q = Math.sin(n * 127.1) * 43758.5453; return q - Math.floor(q); };
    // Boulders: the same ones every time for a given place
    function rocks(l, X, Y, W, scale, lit, sunLeft) {
      if (scale < 1.6) return;
      const cell = 3.5, from = Math.floor((-W / 2 / scale + l.s - W * 0.15 / scale) / cell), to = from + Math.ceil((W * 1.3) / scale / cell);
      for (let i = from; i <= to; i++) {
        if (chance(i) > 0.4) continue;
        const s = (i + chance(i + 0.3)) * cell, r = 0.12 + 0.75 * chance(i + 0.7) ** 4 + 0.12, x = X(s), y = Y(l.terrain.height(s)), q = r * scale;
        c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.ellipse(x + (sunLeft ? q : -q), y + 1, q * 1.5, q * 0.25, 0, 0, 7); c.fill();
        c.fillStyle = lit(0.32); c.beginPath(); for (let a = 0; a < 7; a++) { const v = (a / 6) * Math.PI, e = q * (0.8 + 0.4 * chance(i + a)); c.lineTo(x + Math.cos(v) * e, y - Math.sin(v) * e * 0.8 + 1); } c.fill();
        c.fillStyle = lit(0.95); c.beginPath(); const m = sunLeft ? -1 : 1; c.moveTo(x + m * q * 0.85, y - q * 0.15); c.lineTo(x + m * q * 0.5, y - q * 0.62); c.lineTo(x, y - q * 0.75); c.lineTo(x + m * q * 0.2, y - q * 0.3); c.fill();
      }
    }

    // Venus: a pressure hull standing on its drag plate
    function bell(l, X, Y, k) {
      c.save(); c.translate(X(l.s), Y(l.h)); c.rotate(l.tilt + (l.landed && !l.landed.safe ? 1.2 : 0)); c.scale(k, -k);
      c.strokeStyle = '#5a5148'; c.lineWidth = 0.35; c.beginPath(); for (const m of [-1, 1]) { c.moveTo(m * 1.6, 2.6); c.lineTo(m * 3.2, 0.2); c.moveTo(m * 2.6, 5); c.lineTo(m * 6.5, 8.2); } c.stroke();
      c.fillStyle = '#6f655a'; c.fillRect(-8.5, 8.1, 17, 0.5); c.fillRect(-3.8, 0, 7.6, 0.4);
      const g = c.createRadialGradient(-0.9, 5, 0.3, 0, 4.2, 2.7); g.addColorStop(0, '#f3e6cf'); g.addColorStop(1, '#8d7a62'); c.fillStyle = g; c.beginPath(); c.arc(0, 4.2, 2.6, 0, 7); c.fill();
      c.fillStyle = '#1c1a18'; c.beginPath(); c.arc(0.9, 4.6, 0.5, 0, 7); c.fill(); c.restore();
    }

    function draw(l, m, time, dt) {
      const d = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight;
      if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
      c.setTransform(d, 0, 0, d, 0, 0);
      const look = LOOK[l.world?.id] ?? {}, L = m.model, g0 = l.world?.g ?? 1.62;
      if (l.world?.floats) { adrift(l, W, H, time, look); if (m.site.dark) { c.fillStyle = 'rgba(6,8,20,.6)'; c.fillRect(0, 0, W, H); } return; }
      far ??= createTerrain(l.terrain.seed + 5);
      const agl = Math.max(0, L.above(l)), want = Math.min(H / 62, (H * 0.6) / Math.max(38, agl * 1.25 + 14)), ease = 1 - Math.exp(-dt * 1.6);
      if (camS === null) { scale = want; camS = l.s; camH = l.h; }
      scale *= (want / scale) ** ease;
      camS = l.s + Math.max(-0.12 * W, Math.min(0.12 * W, l.vs * 1.2 * scale)) / scale;
      const floor = l.terrain.height(l.s), aim = floor + (H * 0.3) / scale;
      camH += (Math.max(aim, l.h - (H * 0.28) / scale) - camH) * Math.min(1, ease * 3);
      const X = (s) => W / 2 + (s - camS) * scale, Y = (h) => H / 2 - (h - camH) * scale;

      if (look.sky) { const a = c.createLinearGradient(0, 0, 0, H * 0.75); a.addColorStop(0, look.sky[0]); a.addColorStop(1, look.sky[1]); c.fillStyle = a; } else c.fillStyle = '#050506';
      c.fillRect(0, 0, W, H);
      if (m.site.dark && look.sky) { c.fillStyle = l.world.id === 'venus' ? 'rgba(28,8,3,.8)' : 'rgba(6,7,14,.86)'; c.fillRect(0, 0, W, H); } // night; Venus is hot enough to glow a dull red
      const sun = m.site.sun, dark = m.site.dark, sunLeft = m.site.sunBehind;
      if (dark && !look.sky) { c.fillStyle = '#c9ced8'; for (let i = 0; i < 90; i++) { const q = Math.sin(i * 91.7) * 43758.5, p = Math.sin(i * 47.3) * 24634.6; c.globalAlpha = 0.25 + 0.7 * Math.abs(Math.sin(i)); c.fillRect((q - Math.floor(q)) * W, (p - Math.floor(p)) * H * 0.7, 1.3, 1.3); } c.globalAlpha = 1; }
      const lean = m.site.deg / 90; // where Earth stands in the sky: 0 = overhead, forward is to the right
      if (look.sky && !dark && l.world.id === 'mars') { // a small Sun in a dusty sky, with the blue halo Mars really has
        const x = W * (sunLeft ? 0.2 : 0.8), y = H * (0.75 - 0.6 * Math.min(1, sun / 60)), a = c.createRadialGradient(x, y, 2, x, y, H * 0.3); a.addColorStop(0, 'rgba(255,255,255,1)'); a.addColorStop(0.035, 'rgba(236,244,255,.75)'); a.addColorStop(0.3, 'rgba(190,205,225,.22)'); a.addColorStop(1, 'rgba(190,205,225,0)'); c.fillStyle = a; c.fillRect(0, 0, W, H);
      }
      if (l.world?.id === 'venus') { c.globalAlpha = dark ? 0.16 : 0.45; for (let i = 0; i < 7; i++) { const tint = i % 2 ? '255,208,132' : '122,68,18', b = c.createRadialGradient(0, 0, 0, 0, 0, 1); b.addColorStop(0, `rgba(${tint},.8)`); b.addColorStop(1, `rgba(${tint},0)`); c.save(); c.translate(W * (0.5 + 0.45 * Math.sin(time * 0.012 + i * 2)), H * (0.04 + i * 0.075)); c.scale(W * 0.55, H * 0.075); c.fillStyle = b; c.beginPath(); c.arc(0, 0, 1, 0, 7); c.fill(); c.restore(); } c.globalAlpha = 1; }
      if (!l.world) earth(W * (0.5 + lean * 0.62), H * (0.13 + 0.42 * Math.abs(lean)), Math.max(9, H * 0.022), 1 - m.phase.lit, sunLeft);

      // A farther, fainter ridge, then nearer hills
      if (look.sky) { c.globalAlpha = 0.45; c.fillStyle = dark ? '#160a07' : look.hills; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 6) c.lineTo(x, Y(floor) - 6 - H * 0.075 - far.height(camS * 0.05 + x * 1.3 + 900) * 0.5); c.lineTo(W, H); c.fill(); c.globalAlpha = 1; }
      c.fillStyle = look.hills && !dark ? look.hills : dark ? '#0d0f13' : '#1d1c1b'; c.beginPath(); c.moveTo(0, H);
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
      g.addColorStop(0, dark ? (l.world?.id === 'venus' ? '#2a120b' : '#1a1d24') : look.ground?.[0] ?? '#4b4844'); g.addColorStop(1, dark ? (l.world?.id === 'venus' ? '#120705' : '#0a0b0e') : look.ground?.[1] ?? '#191817');
      c.fillStyle = g; c.beginPath(); c.moveTo(0, H);
      for (let i = 0; i < n; i++) c.lineTo(i * 3, Y(hs[i]));
      c.lineTo(W, H); c.fill();
      for (const [depth, alpha] of [[26, 0.16], [12, 0.32], [4, 0.9]]) for (let i = 0; i < n - 1; i++) {
        const v = shade[i], tone = dark ? (l.world?.id === 'venus' ? [v * 520, v * 150, v * 60] : [v * 170, v * 190, v * 230]) : (look.tone ?? [232, 224, 210]).map((q) => q * (look.haze ? 0.45 + 0.55 * v : v));
        c.fillStyle = `rgba(${tone.map(Math.round).join(',')},${alpha})`; c.fillRect(i * 3, Y(hs[i]) - 0.5, 3.2, depth);
      }

      rocks(l, X, Y, W, scale, (v) => { const q = (look.tone ?? [232, 224, 210]).map((z) => Math.round(z * (dark ? v * 0.3 : v * 0.85))); return `rgb(${q.join(',')})`; }, sunLeft);
      if (l.spot !== null && !l.landed) {
        const x = X(l.spot), y = Y(l.terrain.height(l.spot));
        c.strokeStyle = '#e8574a'; c.lineWidth = 2; c.beginPath(); c.moveTo(x - 9, y - 22); c.lineTo(x, y - 8); c.lineTo(x + 9, y - 22); c.stroke();
      }
      // Dust: with no air it flies flat and straight; with air it slows and hangs
      if (l.throttle > 0 && agl < 35 && !l.landed) for (let i = 0; i < 6 * l.throttle * (1 - agl / 35) + 0.5; i++) {
        const side = Math.random() < 0.5 ? -1 : 1, s = l.s + side * (1 + Math.random() * 5);
        dust.push({ s, h: l.terrain.height(s) + 0.2, vs: side * (22 + Math.random() * 45), vh: 1 + Math.random() * 7, life: look.haze ? 2 : 1.1 });
      }
      c.strokeStyle = dark ? '#8d96a8' : '#d8d0c2'; c.lineWidth = 1;
      for (let i = dust.length - 1; i >= 0; i--) {
        const p = dust[i]; p.s += p.vs * dt; p.h += p.vh * dt; p.vh -= g0 * dt; if (look.haze) { p.vs *= Math.exp(-2.5 * dt); p.vh *= Math.exp(-2.5 * dt); } p.life -= dt;
        if (p.life <= 0) { dust.splice(i, 1); continue; }
        c.globalAlpha = p.life * 0.28; c.beginPath(); c.moveTo(X(p.s), Y(p.h)); c.lineTo(X(p.s - p.vs * 0.05), Y(p.h - p.vh * 0.05)); c.stroke();
      }
      c.globalAlpha = 1;
      const k = Math.max(scale, 2.6);
      if (l.world?.sinks) bell(l, X, Y, k);
      else if (l.landed && !l.landed.safe) { c.save(); c.globalAlpha = 0.9; l = { ...l, tilt: l.tilt + 1.2 * (l.landed.side < 0 ? -1 : 1) }; (l.world ? ship : craft)(l, X, Y, k, time); c.restore(); } else (l.world ? ship : craft)(l, X, Y, k, time);
      if (scale < 2.6) { c.strokeStyle = 'rgba(232,227,214,.4)'; c.setLineDash([3, 5]); c.lineWidth = 1; c.beginPath(); c.moveTo(X(l.s), Y(l.h) + 6); c.lineTo(X(l.s), Y(floor)); c.stroke(); c.setLineDash([]); }
    }
    return { draw, reset() { camS = null; dust.length = 0; far = null; } };
  }
  root.Moonshot.createGround = createGround;
})(globalThis);
