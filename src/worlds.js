// The planets: what they are like, what lands there, and what is missing.
(function (root) {
  'use strict';
  const M = root.Moonshot;
  // air: [height km, density kg/m³]. spin: speed of the turning air at the equator, km/s. airK: Sutton–Graves constant.
  // For the giants, height 0 is where the pressure is one bar.
  const lander = { payload: 20 };
  const worlds = [
    { id: 'mercury', name: 'Mercury', kind: 9, tint: [0.92, 0.86, 0.78], R: 2439.7, mu: 22032, g: 3.70, airless: true, day: 1407.6 * 3600, top: 20, thrust: 450e3, isp: 370, reach: [0.4, 0.43, 0.46, 0.48, 0.5, 0.52, 0.54, 0.57, 0.6], burns: [420, 450, 480, 510, 540, 570, 600, 640, 680, 720, 780, 840, 900], burnMass: 80000, dryMass: 28000, approach: 45 },
    { id: 'venus', name: 'Venus', kind: 2, tint: [0.93, 0.85, 0.66], R: 6051.8, mu: 324859, g: 8.87, sinks: true, spin: 0, H: 5, day: -5832.5 * 3600, top: 135, airK: 1.9e-4,
      air: [[0, 64.8], [10, 37.7], [20, 20.4], [30, 10.2], [40, 4.40], [50, 1.59], [60, 0.469], [70, 0.0839], [80, 0.0119], [90, 1.15e-3], [100, 7.9e-5], [110, 5e-6], [130, 3e-8]],
      shape: 110, nose: 5, ld: 0.3, holdG: 4, angles: [4, 14, 0.5], entryEnd: 260, chute: 900, chuteLow: 48, plate: 230, entryMass: 45000, dryMass: 45000 },
    { id: 'mars', name: 'Mars', kind: 3, R: 3389.5, mu: 42828.4, g: 3.71, spin: 0.241, H: 9, day: 88642.7, top: 125, airK: 1.9e-4,
      air: [[0, 0.0170], [10, 0.0072], [20, 0.0030], [30, 0.0012], [50, 1.5e-4], [70, 1.3e-5], [100, 3e-7], [125, 1.2e-8]],
      shape: 400, nose: 8, ld: 0.25, holdG: 3.5, angles: [9, 16, 0.5], entryEnd: 1100, entryMass: 60000, burnMass: 55000, dryMass: 32000, thrust: 1100e3, isp: 360, burns: [16, 20, 24, 28, 32, 36, 42, 50, 60, 75, 90], approach: 14 },
    { id: 'jupiter', name: 'Jupiter', kind: 4, R: 71492, mu: 1.26686534e8, g: 24.79, floats: true, spin: 12.6, H: 27, day: 35730, top: 450, airT: 165, air: [[0, 0.167]] },
    { id: 'saturn', name: 'Saturn', kind: 5, R: 60268, mu: 3.7931187e7, g: 10.44, floats: true, spin: 9.87, H: 50, day: 38362, top: 900, airT: 134, air: [[0, 0.19]] },
    { id: 'uranus', name: 'Uranus', kind: 6, tint: [0.62, 0.83, 0.86], R: 25559, mu: 5793939, g: 8.87, floats: true, spin: 2.59, H: 27.7, day: -62064, top: 500, airT: 76, air: [[0, 0.42]] },
    { id: 'neptune', name: 'Neptune', kind: 7, tint: [0.32, 0.5, 0.86], R: 24764, mu: 6836529, g: 11.15, floats: true, spin: 2.68, H: 20, day: 57996, top: 370, airT: 72, air: [[0, 0.45]] },
  ];
  for (const w of worlds) if (w.floats) Object.assign(w, { airK: 6.35e-5, shape: 160, nose: 6, ld: 0.5, holdG: 4, angles: [4, 14, 0.5], entryEnd: 450, chute: 1800, fillAt: 12, fillTime: 400, gasT: 400, entryMass: 80000, dryMass: 80000 });
  Object.assign(worlds[3], { holdG: 5, ld: 0.8 });
  // Fill in what depends on the trip: how fast the ship meets the air (or orbits, where there is none)
  function arrive(w, t) {
    if (w.airless) { const lo = w.R + 20, a = w.R + 60; w.entrySpeed = Math.sqrt(w.mu * (2 / lo - 1 / a)); } // low point of a 20 x 100 km orbit
    else w.entrySpeed = Math.sqrt(t.vIn ** 2 + (2 * w.mu) / (w.R + w.top)) - (w.spin ?? 0);
    if (w.floats) w.volume = (1.35 * w.entryMass) / (w.air[0][1] * (1 - w.airT / w.gasT)); // m³ of hot gas, with 35% to spare
    w.plan = undefined;
    return w;
  }
  M.arrive = arrive; M.worlds = worlds; M.PAYLOAD = lander.payload;
})(globalThis);
