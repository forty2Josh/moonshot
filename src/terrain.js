// A repeatable strip of lunar ground. Metres; s = distance along the track, 0 = the planned landing point.
(function (root) {
  'use strict';
  const hash = (seed, n) => {
    let t = (Math.imul(n | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b)) >>> 0;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  function createTerrain(seed) {
    const noise = (x, k) => {
      const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      return (hash(seed + k * 101, i) * (1 - u) + hash(seed + k * 101, i + 1) * u) * 2 - 1;
    };
    const ROLL = [[2600, 70], [700, 14], [160, 2.2], [34, 0.5], [9, 0.12]];
    const SIZES = [[1400, 230], [420, 80], [130, 26], [42, 8]]; // cell spacing, largest crater radius

    // Bowl inside, raised rim, thin blanket of debris outside
    const crater = (d, radius) => {
      const q = d / radius;
      if (q > 2.4) return 0;
      const depth = radius * 0.34;
      return q < 1 ? depth * (q * q * 1.22 - 1) : depth * 0.22 * ((2.4 - q) / 1.4) ** 3;
    };

    function height(s) {
      let h = 0;
      ROLL.forEach(([w, a], k) => { h += a * noise(s / w, k); });
      SIZES.forEach(([cell, max], k) => {
        const c = Math.floor(s / cell);
        for (let i = c - 1; i <= c + 1; i++) {
          if (hash(seed + 7000 + k, i) < 0.45) continue;
          const radius = max * (0.25 + 0.75 * hash(seed + 8000 + k, i) ** 2);
          h += crater(Math.abs(s - (i + 0.2 + 0.6 * hash(seed + 9000 + k, i)) * cell), radius);
        }
      });
      return h;
    }
    // Slope in degrees between footpads 9 m apart
    const slope = (s) => (Math.atan2(height(s + 4.5) - height(s - 4.5), 9) * 180) / Math.PI;

    function roughness(s) {
      const base = height(s);
      let worst = Math.abs(slope(s));
      for (let d = -9; d <= 9; d += 3) worst = Math.max(worst, Math.abs(height(s + d) - base - (d * (height(s + 9) - height(s - 9))) / 18) * 8, Math.abs(slope(s + d)));
      return worst;
    }
    // The flattest spot near `at`, with a mild preference for not going far
    function flattest(at, back = 300, ahead = 500) {
      let best = { s: at, score: Infinity };
      for (let d = -back; d <= ahead; d += 4) {
        const score = roughness(at + d) + Math.abs(d) / 220;
        if (score < best.score) best = { s: at + d, score };
      }
      return best.s;
    }
    return { seed, height, slope, roughness, flattest };
  }
  root.Moonshot = Object.assign(root.Moonshot || {}, { createTerrain });
})(globalThis);
