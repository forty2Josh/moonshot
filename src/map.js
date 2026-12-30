// The solar system in three dimensions, with the whole trip drawn through it. Drag to turn, scroll or pinch to zoom.
(function (root) {
  'use strict';
  const M = root.Moonshot, DAY = 86400, TAU = 2 * Math.PI, still = root.matchMedia?.('(prefers-reduced-motion: reduce)');
  const DOT = { mercury: [4, '#b9aa98'], venus: [6, '#ecd6a4'], earth: [6, '#5b9be0'], mars: [5, '#d9764a'], jupiter: [12, '#dbb48c'], saturn: [10, '#e5cf9c'], uranus: [8, '#a5dde3'], neptune: [8, '#5a86e6'] };
  const NAMES = { mercury: 'Mercury', venus: 'Venus', earth: 'Earth', mars: 'Mars', jupiter: 'Jupiter', saturn: 'Saturn', uranus: 'Uranus', neptune: 'Neptune' };
  const FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif', PALE = '#ece8dc', DIM = 'rgba(236,232,220,.62)', GOODS = 'rgb(150,214,120)';
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

  function createMap(canvas) {
    const c = canvas.getContext('2d'), touch = new Map();
    let yaw = 0, pitch = 0.62, zoom = 1, drift = true, owner = null, gap = 0;
    canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]); drift = false; gap = 0; });
    canvas.addEventListener('pointermove', (e) => {
      const was = touch.get(e.pointerId);
      if (!was) return;
      touch.set(e.pointerId, [e.clientX, e.clientY]);
      if (touch.size === 1) { yaw += (e.clientX - was[0]) * 0.006; pitch = Math.max(0.05, Math.min(Math.PI / 2, pitch + (e.clientY - was[1]) * 0.005)); return; }
      const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (gap) grow(d / gap);
      gap = d;
    });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, (e) => { touch.delete(e.pointerId); gap = 0; });
    canvas.addEventListener('wheel', (e) => { e.preventDefault(); grow(Math.exp(-e.deltaY * 0.0014)); }, { passive: false });
    canvas.addEventListener('dblclick', () => { owner = null; });
    canvas.addEventListener('keydown', (e) => {
      const k = { ArrowLeft: [-0.08, 0], ArrowRight: [0.08, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] }[e.code];
      if (k) { yaw += k[0]; pitch = Math.max(0.05, Math.min(Math.PI / 2, pitch + k[1])); drift = false; e.preventDefault(); }
      if (e.code === 'Equal') grow(1.2);
      if (e.code === 'Minus') grow(1 / 1.2);
    });
    function grow(k) { zoom = Math.max(0.02, Math.min(30, zoom * k)); drift = false; }
    const text = (s, x, y, size = 12, color = PALE, align = 'left', weight = '') => { c.font = `${weight} ${size}px ${FONT}`; c.textAlign = align; c.fillStyle = color; c.fillText(s, x, y); };

    const sky = Array.from({ length: 420 }, (_, i) => { const q = (k) => { const v = Math.sin(i * k + k) * 43758.5453; return v - Math.floor(v); }, z = q(12.9) * 2 - 1, a = q(78.2) * TAU, r = Math.sqrt(1 - z * z); return [r * Math.cos(a), r * Math.sin(a), z, 0.15 + 0.7 * q(37.7) ** 3, q(5.1)]; });

    function globe(x, y, r, id, sx, sy) {
      const color = DOT[id][1], d = Math.hypot(sx - x, sy - y) || 1, lx = ((sx - x) / d) * r * 0.55, ly = ((sy - y) / d) * r * 0.55;
      const halo = c.createRadialGradient(x, y, r * 0.8, x, y, r * 2.6); halo.addColorStop(0, `${color}55`); halo.addColorStop(1, `${color}00`); c.fillStyle = halo; c.beginPath(); c.arc(x, y, r * 2.6, 0, 7); c.fill();
      const ring = (from, to) => { c.strokeStyle = 'rgba(226,204,156,.85)'; c.lineWidth = r * 0.28; c.beginPath(); c.ellipse(x, y, r * 1.95, r * 0.6, -0.35, from, to); c.stroke(); };
      if (id === 'saturn') ring(Math.PI, TAU);
      const g = c.createRadialGradient(x + lx, y + ly, r * 0.1, x + lx * 0.4, y + ly * 0.4, r * 1.45); g.addColorStop(0, '#fffaf0'); g.addColorStop(0.25, color); g.addColorStop(1, '#07080c');
      c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      if (id === 'jupiter') { c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip(); c.fillStyle = 'rgba(120,66,36,.35)'; for (const b of [-0.45, 0.1, 0.5]) c.fillRect(x - r, y + b * r, r * 2, r * 0.18); c.restore(); }
      if (id === 'saturn') ring(0, Math.PI);
    }
    // A run of points in one colour each: [x, y, colour]
    function trace(pts, width, glow) {
      c.lineCap = 'round';
      for (const [w, a] of glow ? [[width * 3.4, 0.22], [width, 1]] : [[width, 1]]) {
        c.lineWidth = w; c.globalAlpha = a;
        let i = 1;
        while (i < pts.length) { const color = pts[i][2]; c.strokeStyle = color; c.beginPath(); c.moveTo(pts[i - 1][0], pts[i - 1][1]); while (i < pts.length && pts[i][2] === color) { c.lineTo(pts[i][0], pts[i][1]); i++; } c.stroke(); }
      }
      c.globalAlpha = 1;
    }
    const tag = (n, x, y) => { c.fillStyle = PALE; c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); text(n, x, y + 4, 11, '#0a0b10', 'center', 'bold'); };
    const thin = (list, n) => { const k = Math.max(1, Math.floor(list.length / n)); return list.filter((_, i) => i % k === 0 || i === list.length - 1); };

    // Strength against time, one block per burn
    function strip(x, y, w, h, blocks) {
      const most = Math.max(1, ...blocks.flatMap((b) => b.pts.map((p) => p[1]))), all = blocks.reduce((q, b) => q + b.time, 0), space = 12, wide = w - space * (blocks.length - 1);
      let at = x;
      for (const b of blocks) {
        const bw = (wide * b.time) / all, step = Math.max(1, b.pts.length / bw);
        for (let i = 0; i < bw; i++) { const p = b.pts[Math.min(b.pts.length - 1, Math.floor(i * step))] ?? b.pts[0], tall = (h * p[1]) / most; c.fillStyle = M.phaseColor(p[2] ?? b.kind, p[1]); c.fillRect(at + i, y + h - tall, 1.1, tall); }
        c.fillStyle = 'rgba(236,232,220,.35)'; c.fillRect(at, y + h, bw, 1);
        if (bw > 40) text(mmss(b.time), at + bw, y + h + 12, 10, DIM, 'right');
        at += bw + space;
      }
      text(`peak ${most.toFixed(1)} g`, x, y + h + 12, 10, DIM);
    }
    function panel(x, y, w, h, n, title) {
      c.fillStyle = 'rgba(9,11,18,.82)'; c.strokeStyle = 'rgba(236,232,220,.22)'; c.lineWidth = 1; c.beginPath(); c.roundRect(x, y, w, h, 6); c.fill(); c.stroke();
      tag(n, x + 15, y + 15); text(title, x + 29, y + 19, 12, PALE);
    }
    // Close-up of an orbit burn: planet in the middle, everything to scale
    function orbitView(x, y, w, h, R, id, runs, ship) {
      const all = runs.filter((r) => r.fit).flatMap((r) => r.pts), xs = all.map((p) => p[0]).concat(-R, R), ys = all.map((p) => p[1]).concat(-R, R);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), k = Math.min((w - 16) / (x1 - x0), (h - 12) / (y1 - y0)), X = (p) => [x + w / 2 + (p[0] - (x0 + x1) / 2) * k, y + h / 2 - (p[1] - (y0 + y1) / 2) * k];
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      const [px, py] = X([0, 0]), r = R * k, color = DOT[id][1], g = c.createRadialGradient(px - r * 0.4, py - r * 0.4, r * 0.1, px, py, r); g.addColorStop(0, color); g.addColorStop(1, '#10131c'); c.fillStyle = g; c.beginPath(); c.arc(px, py, r, 0, 7); c.fill();
      for (const run of runs) trace(run.pts.map((p) => [...X(p), M.phaseColor(run.kind, p[2])]), run.kind === 'engine' ? 3 : 1.3, run.kind === 'engine');
      if (ship) pip(...X(ship));
      c.restore();
    }
    const pip = (x, y) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 3.4, 0, 7); c.fill(); c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 7, 0, 7); c.stroke(); };
    // Close-up of an entry: distance across, height up (stretched)
    function airView(x, y, w, h, f, l) {
      const w0 = f.world, top = w0.top * 1000, from = f.track[0][1], X = (s) => x + 10 + ((s - from) / Math.max(1, -from)) * (w - 30), base = y + h - 14, drop = (s) => 10 * ((X(s) - x) / w - 0.5) ** 2 * 4, Y = (s, z) => base + drop(s) - (Math.max(z, -top * 0.05) / top) * (h - 28);
      c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
      const g = c.createLinearGradient(0, y, 0, base); g.addColorStop(0, `${DOT[w0.id][1]}00`); g.addColorStop(1, `${DOT[w0.id][1]}66`); c.fillStyle = g; c.fillRect(x, y, w, h);
      c.fillStyle = w0.floats ? `${DOT[w0.id][1]}88` : DOT[w0.id][1]; c.beginPath(); c.moveTo(x, y + h); for (let i = 0; i <= w; i += 6) c.lineTo(x + i, base + 40 * (i / w - 0.5) ** 2); c.lineTo(x + w, y + h); c.fill();
      trace(f.thinTrack.map((p) => [X(p[1]), Y(p[1], p[2]), M.phaseColor(p[4], Math.round(p[3] * 8) / 8)]), 3, true);
      if (l) pip(X(l.s), Y(l.s, l.h));
      text(`${w0.top} km up`, x + 6, y + 11, 10, DIM);
      c.restore();
    }

    function space(W, H, x0, y0, turn) {
      const bg = c.createRadialGradient(x0, y0, 0, x0, y0, Math.max(W, H) * 0.8); bg.addColorStop(0, '#141725'); bg.addColorStop(0.5, '#0a0c15'); bg.addColorStop(1, '#050609'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
      for (const q of sky) { const [x, y, z] = turn(q); if (z < 0) continue; c.globalAlpha = q[3]; c.fillStyle = q[4] > 0.6 ? '#ffe2c4' : '#d5e2ff'; const r = 0.9 + q[3]; c.fillRect(W / 2 + x * W * 0.75, H / 2 - y * W * 0.75, r, r); }
      c.globalAlpha = 1;
    }
    function sunAt(x, y, r) { const g = c.createRadialGradient(x, y, r * 0.03, x, y, r); g.addColorStop(0, '#fffbe8'); g.addColorStop(0.1, '#ffe39a'); g.addColorStop(0.24, 'rgba(255,176,64,.42)'); g.addColorStop(1, 'rgba(255,140,40,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
    function flare(p, kind, g, k = 1) {
      const r = (13 + 5 * Math.min(g, 6)) * k, color = M.phaseColor(kind, g), fade = (a) => color.replace('rgb', 'rgba').replace(')', `,${a})`), h = c.createRadialGradient(p[0], p[1], 0, p[0], p[1], r); h.addColorStop(0, color); h.addColorStop(0.35, fade(0.5)); h.addColorStop(1, fade(0));
      c.fillStyle = h; c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.fill();
    }

    // The supply ships: their route, then where they wait
    function supplies(f, clock, place, small) {
      const s = f.supply, T = s.arrive - s.leave, at = clock - s.leave, k = Math.max(0, Math.min(1, at / T));
      const line = (s.path ??= Array.from({ length: 361 }, (_, i) => s.helio((i / 360) * T))).map(place), cut = Math.floor(k * 360);
      c.setLineDash([2, 5]); c.globalAlpha = k < 1 ? 0.5 : 0.38; c.strokeStyle = GOODS; c.lineWidth = 1.6; c.beginPath(); for (let i = k < 1 ? cut : 0; i <= 360; i++) c.lineTo(line[i][0], line[i][1]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      if (k < 1 && cut > 0) trace(line.slice(0, cut + 1).map((p) => [p[0], p[1], GOODS]), 2, true);
      const p = place(k < 1 ? s.helio(Math.max(0, at)) : M.planetState(f.world.id, clock).r), r = k < 1 ? 0 : DOT[f.world.id][0] * 1.2 + 9;
      for (let i = 0; i < s.count; i++) { const x = p[0] - r + (k < 1 ? i * 7 : 0), y = p[1] - r + (k < 1 ? 0 : i * 8); c.fillStyle = GOODS; c.strokeStyle = '#0a0b10'; c.lineWidth = 1; c.beginPath(); c.rect(x - 3, y - 3, 6, 6); c.fill(); c.stroke(); }
      if (!small) text(k < 1 ? 'Supplies' : 'Supplies waiting', p[0] - r, p[1] - r - 8, 11, GOODS, 'center');
    }

    // Every route at once. `clock` is a date; each ship sets off and arrives on its own best dates
    function drawAll(flights, clock, dt) {
      const d = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight, small = W < 640 || H < 430;
      if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
      c.setTransform(d, 0, 0, d, 0, 0);
      if (owner !== flights) { owner = flights; zoom = 1; pitch = 0.75; yaw = 0.6; drift = !still?.matches; }
      if (drift) yaw += dt * 0.012;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), turn = (p) => { const x = p[0] * cy - p[1] * sy, y = p[0] * sy + p[1] * cy; return [x, y * sp + p[2] * cp, y * cp - p[2] * sp]; };
      const cx = W / 2, cyy = H * 0.5, most = 30.5 * M.AU, k = Math.min(cx - 20, H * 0.62) * zoom;
      const place = (p) => { const r = Math.hypot(...p), q = Math.sqrt(r / most) / (r || 1), [x, y, z] = turn(p), s = 1 / (1 + 0.22 * z * q); return [cx + x * q * k * s, cyy - y * q * k * s, z * q]; };
      space(W, H, cx, cyy, turn);
      flights.orbits ??= Object.keys(M.ORBITS).map((id) => { const year = 365.25 * DAY * M.ORBITS[id][0][0] ** 1.5; return { id, pts: Array.from({ length: 181 }, (_, i) => M.planetState(id, flights[0].epoch + (i / 180) * year).r) }; });
      c.lineWidth = 1; for (const o of flights.orbits) { c.globalAlpha = 0.34; c.strokeStyle = DOT[o.id][1]; c.beginPath(); for (const p of o.pts) c.lineTo(...place(p).slice(0, 2)); c.stroke(); }
      c.globalAlpha = 1;
      const [sx, syy] = place([0, 0, 0]); sunAt(sx, syy, 44);
      const coast = M.phaseColor('coast'), ships = [];
      for (const f of flights) {
        const T = f.trip.days * DAY, t = clock - f.trip.leave, line = (f.path3 ??= Array.from({ length: 241 }, (_, i) => f.helio((i / 240) * T).r)).map(place), cut = Math.max(0, Math.min(240, (t / T) * 240));
        c.setLineDash([4, 5]); c.globalAlpha = 0.42; c.strokeStyle = coast; c.lineWidth = 1.3; c.beginPath(); for (const p of line) c.lineTo(p[0], p[1]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
        if (cut > 0) { const now = place(f.helio(Math.min(t, T)).r); trace([...line.slice(0, Math.floor(cut) + 1), now].map((p) => [p[0], p[1], coast]), 2, true); flare(line[0], 'engine', f.leaveBurn.peak, 0.8); if (cut < 240) ships.push(now); }
        if (cut >= 240) flare(line[240], f.stopBurn ? 'engine' : 'air', f.stopBurn?.peak ?? f.budget.g, 0.9);
      }
      for (const id of Object.keys(DOT)) { const p = place(M.planetState(id, clock).r), r = DOT[id][0] * (small ? 0.7 : 0.95); globe(p[0], p[1], r, id, sx, syy); text(NAMES[id], p[0], p[1] + r + 13, small ? 10 : 12, PALE, 'center'); }
      for (const p of ships) pip(p[0], p[1]);
    }

    function draw(f, t, l, dt) {
      const d = Math.min(devicePixelRatio || 1, 2), W = canvas.clientWidth, H = canvas.clientHeight, small = W < 640 || H < 430;
      if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) { canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); }
      c.setTransform(d, 0, 0, d, 0, 0);
      const { trip, world: w } = f, tArr = trip.days * DAY, before = f.supply && t <= -900 ? (f.pre = still?.matches ? 1 : Math.min(1, f.pre + dt / 9)) : 1, now = before < 1 ? (f.supply.leave - trip.leave) * (1 - before) : Math.max(0, Math.min(t, tArr)), outer = trip.hohmann > 700;
      f.path3 ??= Array.from({ length: 241 }, (_, i) => f.helio((i / 240) * tArr).r);
      f.thinTrack ??= thin(f.track, 260);
      if (owner !== f) { const m = f.path3[120]; owner = f; zoom = 1; pitch = 0.62; drift = !still?.matches; yaw = -Math.PI / 2 - Math.atan2(m[1], m[0]); }
      if (drift) yaw += dt * 0.012;
      const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), turn = (p) => { const x = p[0] * cy - p[1] * sy, y = p[0] * sy + p[1] * cy; return [x, y * sp + p[2] * cp, y * cp - p[2] * sp]; };
      const side = H < 430 && W > 600, pw = side ? Math.min(210, W * 0.25) : small ? (W - 36) / 2 : Math.min(262, W * 0.3), ph = side ? Math.min(140, H * 0.5) : small ? 128 : Math.min(214, (H - 130) / 2), cx = small ? W / 2 : (W - pw) / 2, cyy = side ? H * 0.5 : small ? ph + 34 + (H - ph - 150) / 2 : H * 0.47;
      const [size, ecc] = M.ORBITS[w.id][0], most = Math.max(...f.path3.map((p) => Math.hypot(...p)), Math.max(1, size * (1 + ecc)) * M.AU) * 1.04, k = Math.min(cx - 24 - (side ? pw : 0), (small ? 0.62 : 0.72) * H) * zoom;
      // For the outer planets distances are squeezed (square root), or Earth's orbit would vanish into the Sun
      const place = (p) => { const r = Math.hypot(...p), q = (outer ? Math.sqrt(r / most) : r / most) / (r || 1), [x, y, z] = turn(p), s = 1 / (1 + 0.22 * Math.max(-3, Math.min(3, z * q))); return [cx + x * q * k * s, cyy - y * q * k * s, z * q]; };

      space(W, H, cx, cyy, turn);

      // Orbits, brightest just behind each planet
      f.orbits ??= Object.keys(M.ORBITS).map((id) => { const year = 365.25 * DAY * M.ORBITS[id][0][0] ** 1.5; return { id, year, pts: Array.from({ length: 181 }, (_, i) => M.planetState(id, trip.leave + (i / 180) * year).r) }; });
      const spots = [];
      for (const o of f.orbits) {
        const mine = o.id === 'earth' || o.id === w.id, where = (now / o.year) % 1, pts = o.pts.map(place);
        c.strokeStyle = DOT[o.id][1]; c.lineWidth = mine ? 1.5 : 1;
        for (let b = 0; b < 15; b++) { const mid = (b * 12 + 6) / 180, behind = (((where - mid) % 1) + 1) % 1; c.globalAlpha = (mine ? 0.22 : 0.1) + (mine ? 0.6 : 0.32) * Math.exp(-behind * 3.5); c.beginPath(); for (let i = b * 12; i <= b * 12 + 12; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }
        spots.push({ id: o.id, mine, p: place(M.planetState(o.id, trip.leave + now).r) });
      }
      c.globalAlpha = 1;
      const [sx, syy] = place([0, 0, 0]); sunAt(sx, syy, 62);

      // How far the path rises above or dips below the plane of Earth's orbit
      const line = f.path3.map(place), cut = (Math.max(0, now) / tArr) * 240, coast = M.phaseColor('coast');
      c.lineWidth = 1; c.strokeStyle = 'rgba(88,172,250,.2)'; c.beginPath();
      for (let i = 0; i <= 240; i += 8) { const foot = place([f.path3[i][0], f.path3[i][1], 0]); c.moveTo(line[i][0], line[i][1]); c.lineTo(foot[0], foot[1]); } c.stroke();
      c.setLineDash([5, 5]); c.globalAlpha = 0.75; c.strokeStyle = coast; c.lineWidth = 2; c.beginPath(); for (let i = Math.floor(cut); i <= 240; i++) c.lineTo(line[i][0], line[i][1]); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
      if (f.supply) supplies(f, trip.leave + now, place, small);
      const here = place(f.helio(Math.max(0, now)).r);
      if (cut > 0) trace([...line.slice(0, Math.floor(cut) + 1), here].map((p) => [p[0], p[1], coast]), 2.6, true);
      const step = [10, 20, 50, 100, 365.25, 730.5, 1461].find((q) => trip.days / q < 7.5) ?? 1461;
      for (let q = step; q < trip.days - step * 0.3; q += step) { const p = place(f.helio(q * DAY).r); c.fillStyle = PALE; c.beginPath(); c.arc(p[0], p[1], 2.2, 0, 7); c.fill(); if (!small) text(step >= 365 ? `${Math.round(q / 365.25)} yr` : `${q} d`, p[0] + 6, p[1] + 13, 10, DIM); }

      for (const s of spots.sort((a, b) => b.p[2] - a.p[2])) {
        const r = DOT[s.id][0] * (small ? 0.75 : 1) * Math.max(0.55, Math.min(2.2, Math.sqrt(zoom))) * (s.mine ? 1.2 : 0.9);
        globe(s.p[0], s.p[1], r, s.id, sx, syy);
        if (s.mine || !small) text(NAMES[s.id], s.p[0], s.p[1] + r + 14, s.mine ? 12 : 10, s.mine ? PALE : DIM, 'center', s.mine ? 'bold' : '');
      }
      // Where the burns happen: far too short to see at this scale, so they get a flare and a close-up
      for (const [n, p, kind, g] of [['1', line[0], 'engine', f.leaveBurn.peak], ['2', line[240], f.stopBurn ? 'engine' : 'air', f.stopBurn?.peak ?? f.budget.g]]) {
        flare(p, kind, g); tag(n, p[0] + 13, p[1] - 13);
      }
      if (t > 0 && t < tArr) pip(here[0], here[1]);

      // Close-ups
      const ax = small ? 12 : W - pw - 16, ay = small ? 34 : 16, bx = side ? W - pw - 12 : small ? 24 + pw : ax, by = small ? 34 : 28 + ph, sh = small ? 16 : 26, vh = ph - 26 - sh - 20, dep = f.leaveBurn;
      const flat = (path) => thin(path, 90).map((p) => [p[1], p[2], p[5]]);
      f.runs1 ??= [{ kind: 'coast', pts: ring(M.PARK) }, { kind: 'coast', pts: Array.from({ length: 30 }, (_, i) => { const s = M.coast([dep.end[1], dep.end[2], 0], [dep.end[3], dep.end[4], 0], i * 60, M.MU_E).r; return [s[0], s[1], 0]; }) }, { kind: 'engine', fit: true, pts: flat(dep.path) }];
      panel(ax, ay, pw, ph, '1', small ? 'Leaving Earth' : `Leaving Earth: ${dep.dv.toFixed(2)} km/s burn`);
      orbitView(ax + 1, ay + 26, pw - 2, vh, M.R_E, 'earth', f.runs1, t < 7200 && t > -900 ? f.flatEarth(t) : null);
      strip(ax + 10, ay + ph - sh - 17, pw - 20, sh, [{ kind: 'engine', time: dep.time, pts: (f.g1 ??= dep.path.map((p) => [p[0], p[5]])) }]);
      if (f.stopBurn) {
        const s = f.stopBurn, land = f.track, arc = (p) => { const a = f.arc0 + (p[1] - land[0][1]) / 1000 / w.R, r = w.R + p[2] / 1000; return [r * Math.cos(a), r * Math.sin(a), p[3]]; };
        f.runs2 ??= [{ kind: 'coast', pts: ring(w.R + 100) }, { kind: 'engine', fit: true, pts: flat(s.path) }, { kind: 'engine', fit: true, pts: thin(land, 90).map(arc) }];
        panel(bx, by, pw, ph, '2', small ? `Into orbit, down` : `Stop: ${s.dv.toFixed(2)} km/s, then land`);
        orbitView(bx + 1, by + 26, pw - 2, vh, w.R, w.id, f.runs2, l ? arc([0, l.s, l.h, 0]) : t > tArr ? f.flatPlanet(t) : null);
        strip(bx + 10, by + ph - sh - 17, pw - 20, sh, (f.g2 ??= [{ kind: 'engine', time: s.time, pts: s.path.map((p) => [p[0], p[5]]) }, { kind: 'engine', time: land.at(-1)[0], pts: land.map((p) => [p[0], p[3]]) }]));
      } else {
        panel(bx, by, pw, ph, '2', small ? `Arriving` : `Hitting ${w.name}’s air at ${w.entrySpeed.toFixed(1)} km/s`);
        airView(bx + 1, by + 26, pw - 2, vh, f, l);
        f.g2 ??= (() => { const end = w.thrust ? Infinity : f.budget.entryTime * 1.08, q = f.track.filter((p) => p[0] <= end); return [{ time: q.at(-1)[0], pts: q.map((p) => [p[0], p[3], p[4]]) }]; })();
        strip(bx + 10, by + ph - sh - 17, pw - 20, sh, f.g2);
      }
      // Legend
      if (f.supply && !small) { const y = 76 + (w.airless ? 0 : 16) + (w.floats || w.sinks ? 16 : 0); c.setLineDash([2, 5]); c.strokeStyle = GOODS; c.lineWidth = 2.5; c.beginPath(); c.moveTo(20, y + 4); c.lineTo(110, y + 4); c.stroke(); c.setLineDash([]); text(f.supply.ion ? 'Supplies on an ion tug, always pushing' : 'Supplies, sent ahead', 120, y + 8, 11, DIM); }
      if (!small) {
        const bar = (x, y, kind, most, name) => { for (let i = 0; i < 90; i++) { c.fillStyle = M.phaseColor(kind, (i / 90) * most); c.fillRect(x + i, y, 1.2, 7); } text(`${name}, 0 to ${most}+ g`, x + 100, y + 8, 11, DIM); };
        bar(20, 44, 'engine', 1.6, 'Engine burn'); if (!w.airless) bar(20, 60, 'air', 5, 'Braking in the air');
        const y = w.airless ? 60 : 76; c.fillStyle = coast; c.fillRect(20, y + 2, 90, 3); text('Coasting, engines off', 120, y + 8, 11, DIM);
        if (w.floats || w.sinks) { c.fillStyle = M.phaseColor('drift'); c.fillRect(20, y + 18, 90, 3); text(w.floats ? 'Parachute and balloon' : 'Parachute and drag plate', 120, y + 24, 11, DIM); }
      }
    }
    const ring = (r) => Array.from({ length: 73 }, (_, i) => [r * Math.cos((i / 72) * TAU), r * Math.sin((i / 72) * TAU), 0]);
    return { draw, drawAll };
  }
  M.createMap = createMap;
})(globalThis);
