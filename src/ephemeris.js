// Where the Moon and Sun are. Moon: main terms of the ELP-2000/82 series as given by Meeus,
// "Astronomical Algorithms", ch. 47. Latitude is ignored: the whole mission is flown in the ecliptic plane.
(function (root) {
  'use strict';
  const RAD = Math.PI / 180;
  // D, M, M', F, longitude (1e-6 deg), distance (m)
  const TERMS = [
    [0, 0, 1, 0, 6288774, -20905355], [2, 0, -1, 0, 1274027, -3699111], [2, 0, 0, 0, 658314, -2955968],
    [0, 0, 2, 0, 213618, -569925], [0, 1, 0, 0, -185116, 48888], [0, 0, 0, 2, -114332, -3149],
    [2, 0, -2, 0, 58793, 246158], [2, -1, -1, 0, 57066, -152138], [2, 0, 1, 0, 53322, -170733],
    [2, -1, 0, 0, 45758, -204586], [0, 1, -1, 0, -40923, -129620], [1, 0, 0, 0, -34720, 108743],
    [0, 1, 1, 0, -30383, 104755], [2, 0, 0, -2, 15327, 10321], [0, 0, 1, 2, -12528, 0],
    [0, 0, 1, -2, 10980, 79661], [4, 0, -1, 0, 10675, -34782], [0, 0, 3, 0, 10034, -23210],
    [4, 0, -2, 0, 8548, -21636], [2, 1, -1, 0, -7888, 24208], [2, 1, 0, 0, -6766, 30824],
    [1, 0, -1, 0, -5163, -8379], [1, 1, 0, 0, 4987, -16675], [2, -1, 1, 0, 4036, -12831],
    [2, 0, 2, 0, 3994, -10445], [4, 0, 0, 0, 3861, -11650], [2, 0, -3, 0, 3665, 14403],
    [0, 1, -2, 0, -2689, -7003], [2, 0, -1, 2, -2602, 0], [2, -1, -2, 0, 2390, 10056],
    [1, 0, 1, 0, -2348, 6322], [2, -2, 0, 0, 2236, -9884],
  ];
  const centuries = (unix) => (unix / 86400 + 2440587.5 - 2451545) / 36525;

  function moonPolar(unix) {
    const T = centuries(unix);
    const L = 218.3164477 + 481267.88123421 * T, D = 297.8501921 + 445267.1114034 * T;
    const M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T, F = 93.272095 + 483202.0175233 * T;
    const E = 1 - 0.002516 * T;
    let lon = 3958 * Math.sin((119.75 + 131.849 * T) * RAD) + 1962 * Math.sin((L - F) * RAD), dist = 0;
    for (const [d, m, mp, f, l, r] of TERMS) {
      const arg = (d * D + m * M + mp * Mp + f * F) * RAD, k = E ** Math.abs(m);
      lon += k * l * Math.sin(arg);
      dist += k * r * Math.cos(arg);
    }
    return { lon: (((L + lon * 1e-6) % 360) + 360) % 360, dist: 385000.56 + dist / 1000 };
  }

  function sunLongitude(unix) {
    const T = centuries(unix), M = (357.52911 + 35999.05029 * T) * RAD;
    const lon = 280.46646 + 36000.76983 * T + 1.914602 * Math.sin(M) + 0.019993 * Math.sin(2 * M);
    return ((lon % 360) + 360) % 360;
  }

  // Phase angle 0 = new, 180 = full, and the lit fraction.
  function moonPhase(unix) {
    const angle = (((moonPolar(unix).lon - sunLongitude(unix)) % 360) + 360) % 360;
    const names = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
    return { angle, lit: (1 - Math.cos(angle * RAD)) / 2, name: names[Math.round(angle / 45) % 8] };
  }

  // A fast interpolated track for the integrator: t in seconds after `epoch`.
  function track(epoch, hours, step = 1800) {
    const xy = (t) => { const p = moonPolar(epoch + t); return [p.dist * Math.cos(p.lon * RAD), p.dist * Math.sin(p.lon * RAD)]; };
    const n = Math.ceil((hours * 3600) / step) + 3, P = [], V = [];
    for (let i = -1; i < n; i++) P.push(xy(i * step));
    for (let i = 0; i < P.length; i++) {
      const a = P[i - 1] ?? xy((i - 2) * step), b = P[i + 1] ?? xy(i * step);
      V.push([(b[0] - a[0]) / (2 * step), (b[1] - a[1]) / (2 * step)]);
    }
    return function moon(t, out = [0, 0, 0, 0]) {
      const k = Math.max(0, Math.min(P.length - 2, Math.floor(t / step) + 1)), u = t / step + 1 - k, w = 1 - u;
      const h0 = (1 + 2 * u) * w * w, h1 = u * w * w * step, h2 = u * u * (3 - 2 * u), h3 = -u * u * w * step;
      const d0 = (-6 * u * w) / step, d1 = w * (1 - 3 * u), d3 = u * (3 * u - 2);
      for (let c = 0; c < 2; c++) {
        out[c] = h0 * P[k][c] + h1 * V[k][c] + h2 * P[k + 1][c] + h3 * V[k + 1][c];
        out[c + 2] = d0 * P[k][c] + d1 * V[k][c] - d0 * P[k + 1][c] + d3 * V[k + 1][c];
      }
      return out;
    };
  }

  root.Moonshot = Object.assign(root.Moonshot || {}, { moonPolar, sunLongitude, moonPhase, track });
})(globalThis);
