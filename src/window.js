// The view out of the window: worlds, air and stars, traced per pixel on the graphics card, seen through a window or a telescope.
(function (root) {
  'use strict';
  const vec = {
    add: (a, b) => a.map((x, i) => x + b[i]), sub: (a, b) => a.map((x, i) => x - b[i]), scale: (a, k) => a.map((x) => x * k),
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    // Columns of a matrix from a pole and a rotation angle
    spin: (pole, angle) => {
      const z = vec.norm(pole), x0 = vec.norm(Math.abs(z[2]) > 0.999 ? [1, 0, 0] : vec.cross([0, 0, 1], z)), y0 = vec.cross(z, x0), c = Math.cos(angle), k = Math.sin(angle);
      const x = x0.map((v, i) => v * c + y0[i] * k);
      return [...x, ...vec.cross(z, x), ...z];
    },
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); },
  };
  // Kinds the shader knows
  const KIND = { moon: 0, earth: 1, venus: 2, mars: 3, jupiter: 4, saturn: 5, uranus: 6, neptune: 7, titan: 8, rock: 9 };
  // Light each kind throws into the cabin
  const SHINE = [[0.5, 0.49, 0.47], [0.3, 0.42, 0.6], [0.8, 0.72, 0.52], [0.62, 0.36, 0.22], [0.6, 0.5, 0.4], [0.62, 0.55, 0.4], [0.42, 0.6, 0.63], [0.25, 0.4, 0.75], [0.6, 0.42, 0.2], [0.5, 0.46, 0.4]];
  const still = root.matchMedia?.('(prefers-reduced-motion: reduce)');

  function createWindow(canvas) {
    const M = root.Moonshot, S = M.shaders, gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return null;
    let P, ready = false, stars = 0, scene = '', since = -1e9, quality = 1, slow = 0, lastAt = 0;
    const program = (vs, fs, names) => {
      const p = gl.createProgram(), add = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; }, a = add(gl.VERTEX_SHADER, vs), b = add(gl.FRAGMENT_SHADER, fs);
      names.forEach((n, i) => gl.bindAttribLocation(p, i, n)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(a) || gl.getShaderInfoLog(b) || gl.getProgramInfoLog(p));
      const at = {}; return { p, u: (n) => (n in at ? at[n] : (at[n] = gl.getUniformLocation(p, n))) };
    };
    const quad = () => { gl.bindVertexArray(P.quadShape); gl.drawArrays(gl.TRIANGLES, 0, 3); };

    function setup() {
      const linear = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
      P = { view: program(S.QUAD, S.VIEW, ['a']), star: program(S.STAR_V, S.STAR_F, ['dir', 'look']), glass: program(S.QUAD, S.GLASS, ['a']), bake: program(S.QUAD, S.BAKE, ['a']) };
      P.quadShape = gl.createVertexArray(); gl.bindVertexArray(P.quadShape);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const field = M.maps.starField(3200); stars = field.length / 5;
      P.starShape = gl.createVertexArray(); gl.bindVertexArray(P.starShape);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, field, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
      const texture = (unit, wrapY) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrapY); return t; };
      [M.maps.earthLand(), M.maps.earthLife()].forEach((c, i) => { texture(i, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); });
      const size = 1024, frame = gl.createFramebuffer();
      [0, 1].forEach((which) => {
        const t = texture(2 + which, gl.REPEAT), wide = linear && which === 0;
        gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
        for (const deep of wide ? [true, false] : [false]) { gl.texImage2D(gl.TEXTURE_2D, 0, deep ? gl.RGBA16F : gl.RGBA8, size, size, 0, gl.RGBA, deep ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE) break; }
        gl.viewport(0, 0, size, size); gl.useProgram(P.bake.p); gl.uniform1f(P.bake.u('uWhich'), which); gl.uniform2f(P.bake.u('uSize'), size, size); quad();
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.generateMipmap(gl.TEXTURE_2D);
      });
      gl.useProgram(P.view.p); ['uLand', 'uLife', 'uRock', 'uNoise'].forEach((n, i) => gl.uniform1i(P.view.u(n), i));
      gl.useProgram(P.glass.p); gl.uniform1i(P.glass.u('uNoise'), 3);
      ready = true;
    }
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ready = false; });
    canvas.addEventListener('webglcontextrestored', setup);
    setup();

    // view: { fwd, up, fov, sun, bodies, clouds, stars, glow, gas, burn, shake, fog, scene, zoom, sunAt }. sill: height of the controls along the bottom, in CSS pixels
    function draw(v, sill = 0) {
      if (!ready) return;
      const now = performance.now(), { cross, norm, dot, add, scale } = vec, slowPhone = canvas.clientWidth < 1100 && root.matchMedia?.('(pointer: coarse)').matches;
      // Draw fewer pixels if this machine can't keep up
      if (lastAt) { const gap = now - lastAt; slow = gap > 300 ? slow : slow * 0.96 + (gap > 30 ? 0.04 : 0); if (slow > 0.6 && quality > 0.45) { quality *= 0.82; slow = 0; } } lastAt = now;
      const rough = v.bodies.some((b) => (b.kind < 0.5 || b.kind === 3 || b.kind > 8.5) && Math.hypot(...b.c) < 1.12); // terrain costs the most
      const dpr = Math.min(devicePixelRatio || 1, slowPhone ? 1.5 : 2), most = slowPhone ? (rough ? 0.45e6 : 0.75e6) : rough ? 1.2e6 : 1.9e6, cw = Math.max(1, canvas.clientWidth), ch = Math.max(1, canvas.clientHeight), k = Math.min(dpr, Math.sqrt((most * quality) / (cw * ch)));
      const W = Math.max(1, Math.round(cw * k)), H = Math.max(1, Math.round(ch * k)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const time = (now / 1000) % 1000, unit = Math.min(H, W * 1.15), scope = (v.zoom ?? 0) > 1.6, tan = Math.tan(v.fov / 2);
      // Nobody holds perfectly still, and engines rattle
      let fwd = v.fwd; const right0 = norm(cross(v.fwd, v.up)), up0 = cross(right0, v.fwd), calm = still?.matches;
      if (!calm) { const s = v.shake ?? 0, w = time, a = tan * (0.006 * Math.sin(w * 0.23) + 0.004 * Math.sin(w * 0.61 + 1) + s * 0.010 * (Math.sin(w * 61) + Math.sin(w * 87 + 2))), b = tan * (0.006 * Math.sin(w * 0.19 + 2) + 0.004 * Math.sin(w * 0.47) + s * 0.012 * (Math.sin(w * 73 + 1) + Math.sin(w * 97))); fwd = norm(add(v.fwd, add(scale(right0, a), scale(up0, b)))); }
      const right = norm(cross(fwd, v.up)), up = cross(right, fwd);
      if ((v.scene ?? '') !== scene) { if (scene) since = now; scene = v.scene ?? ''; }
      // bodies: { kind, c: centre relative to us in its own radii, radius, axes, tint }, farthest first
      const far = [...v.bodies].sort((a, b) => Math.hypot(...b.c) * b.radius - Math.hypot(...a.c) * a.radius), near = far.at(-1);
      // How much of the Sun gets through, and how bright the sky around us is
      let sunSeen = 1, sky = 0;
      for (const b of far) { const along = dot(v.sun, b.c), o = Math.sqrt(Math.max(0, dot(b.c, b.c) - along * along)), aired = b.kind > 0.5 && b.kind < 8.5; if (along > 0) sunSeen *= Math.max(0, Math.min(1, (o - 1) / (aired ? 0.012 : 0.002))); }
      if (near) { const r = Math.hypot(...near.c), up1 = -dot(v.sun, near.c) / r, H1 = { 1: 0.00132, 2: 0.001, 3: 0.0032 }[near.kind]; if (H1) sky = Math.exp(-Math.max(0, r - 1) / H1) * Math.max(0, Math.min(1, up1 * 6 + 0.6)) * (near.kind === 3 ? 4 : 8); }
      const haze = (v.stars ?? 1) * Math.exp(-sky * 3) * (1 - 0.85 * (v.glow ?? 0)) * (1 - (v.fog ?? 0)), z = dot(v.sun, fwd), sx = dot(v.sun, right) / Math.max(z, 1e-3) / tan, sy = dot(v.sun, up) / Math.max(z, 1e-3) / tan;
      const inFrame = z > 0 ? Math.max(0, 1 - Math.max(Math.abs(sx) * unit / W, Math.abs(sy) * unit / H) ** 4 * 0.6) : 0, flare = sunSeen * Math.max(0, Math.min(1, inFrame)) / Math.max(1, (v.sunAt ?? 1) ** 0.8);
      const lit = near ? Math.max(0, 0.5 + 0.5 * -dot(norm(near.c), v.sun)) * Math.min(1, 1.2 / Math.hypot(...near.c) ** 2) : 0, cabin = scale(SHINE[near?.kind ?? 0], lit);

      gl.viewport(0, 0, W, H); gl.disable(gl.BLEND);
      const share = (p) => {
        gl.useProgram(p.p); gl.uniform2f(p.u('uSize'), W, H); gl.uniform1f(p.u('uTan'), tan); gl.uniform1f(p.u('uUnit'), unit); gl.uniform1f(p.u('uDpr'), k); gl.uniform1f(p.u('uTime'), time); gl.uniform1f(p.u('uHaze'), haze);
        gl.uniform3fv(p.u('uRight'), right); gl.uniform3fv(p.u('uUp'), up); gl.uniform3fv(p.u('uFwd'), fwd);
        for (let i = 0; i < 2; i++) { const b = far[i]; gl.uniform1f(p.u(`uKind${i}`), b ? b.kind : -1); if (b) gl.uniform3fv(p.u(`uC${i}`), b.c); }
      };
      share(P.view);
      for (let i = 0; i < 2; i++) if (far[i]) { gl.uniform3fv(P.view.u(`uTint${i}`), far[i].tint ?? [1, 0.975, 0.93]); gl.uniformMatrix3fv(P.view.u(`uAxes${i}`), false, far[i].axes); }
      P.galaxy ??= M.maps.galaxy();
      gl.uniform3fv(P.view.u('uSun'), v.sun); gl.uniform1f(P.view.u('uSunSize'), 0.00465 / (v.sunAt ?? 1)); gl.uniform1f(P.view.u('uClouds'), v.clouds); gl.uniform1f(P.view.u('uFlat'), near ? Math.min(1, Math.max(1e-4, Math.hypot(...near.c) - 1) / 0.006) : 1); // lower ground when we are low, so no peak is ever above us
      gl.uniform1f(P.view.u('uSteps'), slowPhone || quality < 0.7 ? 36 : 60);
      gl.uniform3fv(P.view.u('uGalaxy'), P.galaxy.pole); gl.uniform3fv(P.view.u('uCore'), P.galaxy.core);
      quad();
      gl.enable(gl.BLEND);
      if (haze > 0.01) { share(P.star); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(P.starShape); gl.drawArrays(gl.POINTS, 0, stars); }
      share(P.glass); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      const g = P.glass; gl.uniform1f(g.u('uGlow'), v.glow ?? 0); gl.uniform3fv(g.u('uGas'), v.gas ?? [0.95, 0.42, 0.75]); gl.uniform1f(g.u('uBurn'), v.burn ?? 0); gl.uniform1f(g.u('uFlare'), flare); gl.uniform2f(g.u('uSunXY'), z > 0 ? sx : Math.sign(sx) * 3, z > 0 ? sy : 3);
      gl.uniform1f(g.u('uScope'), v.bare ? -1 : scope ? 1 : 0); gl.uniform1f(g.u('uSill'), sill * k); gl.uniform3fv(g.u('uCabin'), cabin); gl.uniform1f(g.u('uFog'), v.fog ?? 0); gl.uniform3fv(g.u('uFogColor'), v.fogColor ?? [0.6, 0.5, 0.35]);
      gl.uniform1f(g.u('uFade'), calm ? 0 : Math.max(0, 1 - (now - since) / 450)); quad();
    }
    return { draw, get quality() { return quality; } };
  }
  root.Moonshot = Object.assign(root.Moonshot, { createWindow, KIND, vec });
})(globalThis);
