// Dresses a planetary mission for the display: events, camera, charts, readouts and an honest verdict.
(function (root) {
  'use strict';
  const M = root.Moonshot, { R_E, vec, KIND } = M, { add, scale, norm, dot, cross } = vec, DAY = 86400, TAU = 2 * Math.PI, RAD = Math.PI / 180, G0 = 9.80665, C = 299792.458;
  const size = (a) => Math.hypot(...a), diff = (a, b) => a.map((x, i) => x - b[i]);
  const num = (x, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
  const far = (km) => (km > 1e9 ? `${num(km / 1e9, 2)} billion km` : km > 1e6 ? `${num(km / 1e6, 1)} million km` : `${num(km)} km`);
  const date = (unix) => new Date(unix * 1000).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
  const span = (days) => (days > 730 ? `${(days / 365.25).toFixed(1)} years` : `${Math.round(days)} days`);
  const tonnes = (r) => (r ? `${num(r.mass > 1000 ? Math.round(r.mass / 100) * 100 : Math.round(r.mass))} t` : 'no practical size');
  // North poles: right ascension and declination, degrees (J2000)
  const POLES = { mercury: [281, 61.4], venus: [272.8, 67.2], mars: [317.7, 52.9], jupiter: [268.1, 64.5], saturn: [40.6, 83.5], uranus: [257.3, -15.2], neptune: [299.4, 43] };
  function pole(id) {
    const [a, d] = POLES[id].map((x) => x * RAD), e = 23.4393 * RAD, x = Math.cos(d) * Math.cos(a), y = Math.cos(d) * Math.sin(a), z = Math.sin(d);
    return [x, y * Math.cos(e) + z * Math.sin(e), z * Math.cos(e) - y * Math.sin(e)];
  }
  const CHEM = 450, KEEP = 370, NUKE = 900, FUSION = 10000; // specific impulse, s

  const link = (text, url) => `<a href="${url}" target="_blank" rel="noreferrer">${text}</a>`;
  const SRC = {
    mars20: ['NASA: landing 20 t on Mars', 'https://ntrs.nasa.gov/citations/20180001748'], marsEdl: ['NASA: human-scale Mars landing', 'https://ntrs.nasa.gov/citations/20230017347'],
    loftid: ['NASA: LOFTID inflatable heat shield', 'https://www.nasa.gov/missions/tech-demonstration/the-heat-is-on-nasas-flawless-heat-shield-demo-passes-the-test/'],
    sic: ['NASA: electronics in Venus conditions', 'https://science.nasa.gov/technology/technology-highlights/electronics-demonstrate-operability-in-simulated-venus-conditions'],
    galileo: ['NASA: the Galileo probe', 'https://science.nasa.gov/mission/galileo-jupiter-atmospheric-probe'], heeet: ['NASA: HEEET woven heat shield', 'https://ntrs.nasa.gov/api/citations/20190031968/downloads/20190031968.pdf'],
    water: ['ESA: liquid ventilation and water immersion', 'https://www.esa.int/gsp/ACT/projects/liquid_ventilation.html'], ntr: ['NASA: nuclear thermal rockets', 'https://ntrs.nasa.gov/citations/20230000621'],
    fusion: ['Direct Fusion Drive study', 'https://arxiv.org/abs/2009.12621'], balloon: ['NASA: balloons for hydrogen atmospheres', 'https://ntrs.nasa.gov/citations/20060034375'], orbits: ['JPL: planetary positions', 'https://ssd.jpl.nasa.gov/planets/approx_pos.html'],
  };

  // ---- What it would take -------------------------------------------------
  // The one thing that, with the crew asleep, most stands in the way
  const LIMITS = {
    mercury: (w, b) => ['Fuel', `No air to brake against, so every bit of speed must be burned off: ${(b.brake + 3).toFixed(0)} km/s after leaving Earth. The fuel for that takes fuel to carry.`],
    venus: () => ['Heat on the ground', 'Getting down is easy. Nothing yet built can keep a cabin cool for long in 460°C air.'],
    mars: () => ['Weight you can land', 'The thin air can’t slow a heavy ship. The most landed so far is about 1 t; people need about 20 t.'],
    jupiter: (w) => ['Entry speed', `Jupiter’s gravity pulls you in at ${w.entrySpeed.toFixed(0)} km/s. No heat shield is proven for a slow, survivable entry at that speed.`],
    saturn: (w) => ['Staying up', `There is no ground, so you need a ${num(balloon(w).r * 2)} m balloon and a flying reactor of about ${num(balloon(w).heat)} MW. Neither exists.`],
    uranus: (w) => ['Staying up', `No ground here either: it takes a balloon ${num(balloon(w).r * 2)} m across and a reactor of about ${num(balloon(w).heat)} MW. The runner-up is a ship that still works after 11 years.`],
    neptune: (w, b, trip) => ['Staying up', `The same missing balloon and reactor, about ${num(balloon(w).heat)} MW. The runner-up is a ship that still works after ${Math.round(trip.days / 365.25)} years.`],
  };
  function budget(w, trip, probe) {
    const lander = (w.airless ? w.burnMass : w.entryMass) / 1000;
    const start = (isp) => { const there = w.airless ? M.rocket(lander, w.stop.dv, isp === CHEM ? KEEP : isp) : { mass: lander }; return there && M.rocket(there.mass, w.go.dv, isp); };
    const up = Math.sqrt(trip.vIn ** 2 + (2 * w.mu) / w.R) - (w.spin ?? 0); // straight up and away, ignoring drag
    return { brake: w.stop?.dv ?? 0, lander, start, now: start(CHEM), nuke: start(NUKE), up, home: (isp) => M.rocket(M.PAYLOAD, up, isp), g: probe.peakG, heat: probe.peakHeat, soak: probe.soak };
  }
  const tankers = (r) => (r ? num(Math.ceil(r.mass / 100)) : '—');

  function venusCamp() {
    const r = 2.5, area = 4 * Math.PI * r * r, leak = (area * 440 * 0.05) / 0.2 / 1000, inside = 2, Q = leak + inside; // kW; 20 cm of insulation at 0.05 W/m·K
    const ice = (5000 * (334 + 4.186 * 22)) / Q / DAY, cop = 0.3 * (295 / (800 - 295));
    return { leak, Q, ice, power: Q / cop };
  }
  function balloon(w) {
    const r = Math.cbrt((3 * w.volume) / 4 / Math.PI), area = 4 * Math.PI * r * r;
    return { r, area, heat: (area * (w.gasT - w.airT)) / 1e6, skin: (area * 0.2) / 1000 }; // MW at 1 W/m²K; tonnes at 0.2 kg/m²
  }

  M.camp = venusCamp;

  function verdict(w, trip, b) {
    const comeHome = () => {
      const chem = b.home(KEEP), nuke = b.home(NUKE), fus = b.home(FUSION);
      return ['Coming home', `This is a one-way trip. Leaving again needs at least ${b.up.toFixed(1)} km/s. To send 20 t home, the rocket waiting there would weigh ${chem ? `${tonnes(chem)} with chemical engines` : 'more than any chemical design here can manage'}, ${nuke ? `${tonnes(nuke)} with nuclear thermal ones (900 s)` : 'and nuclear thermal engines fall short too'}, or ${tonnes(fus)} at a fusion drive’s 10,000 s. That last figure counts efficiency only: fusion drives on paper push far too gently to lift off.`];
    };
    const giant = (extra) => {
      const q = balloon(w);
      return [
        ['The obstacle', `There is no ground. The gas just gets thicker and hotter until it crushes the ship. ${extra}`],
        ['A way round it', `Don’t land: float. Where the pressure equals Earth’s at sea level, gravity is ${(w.g / G0).toFixed(1)} g and it is −${Math.round(273 - w.airT)}°C outside. Helium would sink, because the air is mostly hydrogen, which is lighter. So the balloon is filled with the planet’s own gas, heated to ${Math.round(w.gasT - 273)}°C by a small reactor.`],
        ['Does it add up?', `${num(b.lander)} t needs a balloon ${num(q.r * 2)} m across (${num(w.volume / 1e6, 2)} million m³, with 35% to spare). It loses about ${num(q.heat)} MW of heat, assuming a double wall that leaks 1 W/m² per degree. The skin would weigh ${num(q.skin)} t at 200 g/m². So the lift works; nobody has built the balloon, or a flying reactor that size.`],
      ];
    };
    const launch = `${tonnes(b.now)} leaving Earth orbit in one ship with chemical engines, or ${tankers(b.now)} launches of 100 t each.`;
    const V = {
      mercury: () => ({ level: 'Possible, but absurdly heavy', src: ['ntr', 'orbits'], rows: [
        ['The obstacle', `Fuel. There’s no air to brake against, so stopping takes ${b.brake.toFixed(1)} km/s of engine burn, and landing takes 3 more. That means ${launch}`],
        ['A way round it', `Nuclear thermal engines, which NASA ran on the ground decades ago, get about twice as much push from each kilogram: ${tonnes(b.nuke)} instead. Since the crew sleeps, the ship could also steal speed from repeated planet flybys, as robotic probes do. That isn’t modelled here.`],
        ['Does it add up?', `Yes. The nuclear version needs ${tankers(b.nuke)} launches. The landing itself works with ordinary engines, but only with ${num(b.left / 1000, 1)} t of fuel to spare.`]] }),
      venus: () => { const c = venusCamp(); return { level: 'You could land today. You couldn’t stay.', src: ['sic', 'orbits'], rows: [
        ['The obstacle', 'Landing is the easy part: the air is so thick that a metal plate is enough of a parachute. But the surface is about 460°C at 92 times Earth’s pressure, like being 900 m under the sea, in an oven. Past landers lasted about two hours.'],
        ['A way round it', 'A round pressure hull like a deep-sea submarine’s, thick insulation, and a cooler that pumps heat out at 530°C, hotter than the air, powered by a small reactor. Silicon-carbide chips have already run for 60 days in Venus-like conditions.'],
        ['Does it add up?', `A 5 m hull with 20 cm of insulation leaks about ${c.leak.toFixed(0)} kW inwards. Melting 5 t of ice would buy ${c.ice.toFixed(1)} days. Staying longer takes a cooler drawing about ${num(c.power)} kW, at 30% of the best efficiency physics allows. That cooler is what needs inventing.`]] }; },
      mars: () => { const small = { ...w, shape: 30 }; let slows = false; for (let a = 9; a <= 16; a += 0.5) slows ||= !!M.descent.entry(small, a);
        return { level: 'Yes: scaling up, not inventing', src: ['mars20', 'marsEdl', 'loftid'], rows: [
          ['The obstacle', `Mars has just enough air to burn you and not enough to stop you. The heaviest things landed so far weigh about 1 t; people need about 20 t. Parachutes don’t scale that far.${slows ? '' : ' With an ordinary 5 m heat shield, this 60 t ship hits the ground still doing over 1.1 km/s at every angle tried.'}`],
          ['A way round it', 'A much bigger heat shield that inflates in space, then firing the engines while still supersonic. NASA flew a 6 m inflatable shield back from orbit in 2022 and it came home in great shape.'],
          ['Does it add up?', `Yes. With a shield roughly 18 m across, entry peaks at ${b.g.toFixed(1)} g and the engines finish with ${num(b.left / 1000, 1)} t of fuel left. It takes ${launch}`]] }; },
      jupiter: () => ({ level: 'Not with anything we have', src: ['galileo', 'heeet', 'water', 'balloon', 'fusion'], rows: [
        ...giant(`Worse, you hit the air at ${w.entrySpeed.toFixed(0)} km/s. The Galileo probe did that in 1995 and peaked at 228 g.`),
        ['Surviving the entry', `A shallow, steered entry spreads the braking out to ${b.g.toFixed(1)} g here. The price is a very long roast: ${num(b.soak / 1000)} kJ/cm² in all, peaking at ${num(b.heat)} W/cm². And that leaves out the glow of the hot gas itself, which dominates at this speed, so the real figure is much worse. NASA’s newest woven shield was tested to about 3,600 W/cm², but only briefly. Lying in water would help a crew with the g-force; ESA puts the limit near 24 g.`],
        ['Still unsolved', `${(w.g / G0).toFixed(1)} g every minute for the rest of your life, and intense radiation belts on the way in.`]] }),
    };
    const ice = (extra, level) => () => ({ level, src: ['balloon', 'heeet', 'water', 'fusion'], rows: [...giant(extra), ['Surviving the entry', `At ${w.entrySpeed.toFixed(0)} km/s, holding a steady shallow path peaks at ${b.g.toFixed(1)} g and ${num(b.heat)} W/cm². NASA’s woven shield was tested to about 3,600, so the peak is within reach. What’s untested is ${num(b.soak / 1000)} kJ/cm² of soaking heat over ${Math.round(b.entryTime / 60)} minutes.`], ['Getting there', `${launch} Nuclear thermal engines cut that to ${tonnes(b.nuke)}.`]] });
    V.saturn = ice('The planet’s fast spin helps: arriving with it takes nearly 10 km/s off the entry.', 'Not yet, but the best of the giants');
    V.uranus = ice('It’s bitterly cold too: higher up, its air is the coldest measured on any planet, about −224°C.', 'Not yet, but nothing in physics forbids it');
    V.neptune = ice('Its winds are the fastest known in the solar system, but a balloon simply drifts along with them.', 'Not yet, but nothing in physics forbids it');
    const v = V[w.id]();
    v.rows.push(comeHome());
    return v;
  }

  // ---- The flight ---------------------------------------------------------
  async function planetFlight(dest, epoch, progress = () => {}, ahead = false) {
    const w = M.worlds.find((x) => x.id === dest.id), breathe = () => new Promise((r) => setTimeout(r, 20));
    progress(`Trying launch dates for ${w.name}…`); await breathe();
    const solo = M.bestTrip(w, epoch);
    if (!solo) return { ok: false };
    progress('Working out the supply ships…'); await breathe();
    const fleet = M.fleet.plan(w, solo, epoch);
    if (!fleet) return { ok: false };
    const trip = ahead ? fleet.crew.trip : solo, supply = ahead ? fleet.supply : null, crewMass = ahead ? fleet.crew.mass : fleet.one.mass;
    progress('Flying the descent…'); await breathe();
    M.arrive(w, trip);
    const seed = Math.floor(trip.leave / DAY) % 9973, probe = M.descent.create(w, seed);
    if (!probe) return { ok: false };
    // Fly the whole descent once in advance, for the flight plan
    const turns = [], track = [];
    const peaks = {}, kindOf = (p) => (p === 'entry' ? 'air' : p === 'chute' || p === 'float' ? 'drift' : 'engine');
    let mark = -1;
    let phase = '';
    while (!probe.landed && probe.t < 60000) { if (probe.phase !== phase) { phase = probe.phase; turns.push({ phase, t: probe.t, h: probe.h, v: Math.hypot(probe.vs, probe.vh) }); } if (probe.t >= mark) { track.push([probe.t, probe.s, probe.h, probe.felt / G0, kindOf(probe.phase)]); mark = probe.t + (kindOf(probe.phase) === 'drift' && probe.t - (probe.opened ?? probe.t) > 40 ? 8 : 1); } const kind = kindOf(probe.phase); M.descent.step(probe, 0.1); if (!probe.landed) peaks[kind] = Math.max(peaks[kind] ?? 0, probe.felt / G0); }
    const plan = w.plan, tArr = trip.days * DAY, R = w.R;

    const { go, stop } = Object.assign(w, (ahead ? fleet.crew : fleet.one).burns);
    // Arrival: work out the final hyperbola flat, then tilt it to match the direction we come from
    const r0 = R + (w.airless ? 100 : w.top), v0 = Math.sqrt(trip.vIn ** 2 + (2 * w.mu) / r0), dive = w.airless ? 0 : plan.into.angle * RAD;
    const flatR = stop ? [stop.start[1], stop.start[2], 0] : [r0, 0, 0], flatV = stop ? [stop.start[3], stop.start[4], 0] : [-v0 * Math.sin(dive), v0 * Math.cos(dive), 0], back = norm(M.coast(flatR, flatV, -60 * DAY, w.mu).v);
    const low = R + 100, period = TAU * Math.sqrt(low ** 3 / w.mu), tOrbit = tArr + (stop?.time ?? 0), tDescent = w.airless ? tOrbit + 1.5 * period : tArr, arc0 = w.airless ? 3 * Math.PI : 0;
    const siteArc = arc0 - plan.start / 1000 / R, o = norm(trip.inn), sun = norm(scale(trip.to.r, -1)), side0 = norm(cross(o, [0, 0, 1])), side1 = cross(o, side0);
    let frame = null;
    for (let i = 0; i < 48; i++) { // any approach plane costs the same, so take the one with good light at the site
      const a = (i / 48) * TAU, q = add(scale(side0, Math.cos(a)), scale(side1, Math.sin(a))), u = add(scale(o, back[0]), scale(q, -back[1])), v = add(scale(o, back[1]), scale(q, back[0]));
      const top = add(scale(u, Math.cos(siteArc)), scale(v, Math.sin(siteArc))), ahead = add(scale(u, -Math.sin(siteArc)), scale(v, Math.cos(siteArc))), up = Math.asin(dot(top, sun)) / RAD;
      if (!frame || Math.abs(up - 32) < Math.abs(frame.sun - 32)) frame = { u, v, sun: up, behind: dot(ahead, sun) < 0 };
    }
    const place = (p) => add(scale(frame.u, p[0]), scale(frame.v, p[1])), polar = (r, a) => place([r * Math.cos(a), r * Math.sin(a)]), along = (a) => place([-Math.sin(a), Math.cos(a)]);
    const axis = pole(w.id), site = { sun: frame.sun, dark: frame.sun < 1, sunBehind: frame.behind, deg: 0 };

    // Departure: the hyperbola whose far end points the way we need to go
    const goR = [go.end[1], go.end[2], 0], goV = [go.end[3], go.end[4], 0], away = norm(M.coast(goR, goV, 60 * DAY, M.MU_E).v), out = norm(trip.out), q0 = norm(cross(norm(cross(out, [0, 0, 1])), out));
    const eu = add(scale(out, away[0]), scale(q0, -away[1])), ev = add(scale(out, away[1]), scale(q0, away[0])), wE = Math.sqrt(M.MU_E / M.PARK ** 3);
    const helio = (t) => M.coast(trip.from.r, trip.v1, Math.max(0, Math.min(t, tArr))), NEAR = 2 * DAY;
    const gapE = (t) => diff(helio(t).r, M.planetState('earth', trip.leave + t).r), gapP = (t) => diff(helio(t).r, M.planetState(w.id, trip.leave + t).r);
    const flatEarth = (t) => { if (t <= 0) return [M.PARK * Math.cos(wE * t), M.PARK * Math.sin(wE * t), -Math.sin(wE * t), Math.cos(wE * t)]; if (t < go.time) return M.during(go, t).slice(1, 5); const s = M.coast(goR, goV, t - go.time, M.MU_E); return [s.r[0], s.r[1], s.v[0], s.v[1]]; };
    const leaving = (t) => { const p = flatEarth(t); return { r: add(scale(eu, p[0]), scale(ev, p[1])), v: add(scale(eu, p[2]), scale(ev, p[3])) }; }, coming = (t) => { const s = M.coast(flatR, flatV, t, w.mu); return { r: place(s.r), v: place(s.v) }; };
    const eEnd = diff(leaving(NEAR).r, gapE(NEAR)), pEnd = diff(coming(-NEAR).r, gapP(tArr - NEAR));
    // Where the ship is, seen from Earth and from the planet
    function fromEarth(t) {
      return t < NEAR ? leaving(t) : { r: add(gapE(t), eEnd), v: trip.out };
    }
    function fromPlanet(t, l) {
      if (l) { const a = arc0 + (l.s - plan.start) / 1000 / R; return { r: polar(R + Math.max(l.h / 1000, 0.05), a), v: along(a), h: l.h / 1000 }; }
      if (stop && t >= tArr && t < tOrbit) { const p = M.during(stop, t - tArr); return { r: place([p[1], p[2]]), v: place([p[3], p[4]]) }; }
      if (t >= tArr) { const a = (TAU * (t - tOrbit)) / period, k = Math.max(0, Math.min(1, (t - tDescent + period / 2) / (period / 2))), r = low - (100 - w.top) * k * k * (3 - 2 * k); return { r: polar(r, a), v: along(a) }; }
      return t > tArr - NEAR ? coming(t - tArr) : { r: add(gapP(t), pEnd), v: trip.inn };
    }

    const minutes = (s) => `+${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const events = [
      { t: 0, clock: date(trip.leave), label: 'Leave Earth orbit', detail: `${minutes(go.time).slice(1)} burn, +${go.dv.toFixed(2)} km/s, up to ${go.peak.toFixed(1)} g. Then stasis` },
      w.airless ? { t: tArr, clock: date(trip.leave + tArr), label: `Brake into orbit around ${w.name}`, detail: `${minutes(stop.time).slice(1)} burn, −${stop.dv.toFixed(2)} km/s, up to ${stop.peak.toFixed(1)} g` } : { t: tArr, clock: date(trip.leave + tArr), label: 'Hit the atmosphere', detail: `${w.entrySpeed.toFixed(1)} km/s, after ${span(trip.days)} asleep` },
    ];
    const says = { braking: ['Light the engines', (e) => `${num(e.v)} m/s to lose, ${num(e.h / 1000, 1)} km up`], chute: ['Open the parachutes', (e) => `${num(e.v)} m/s, ${num(e.h / 1000)} km up`], float: ['Fill the balloon', (e) => `Falling at ${num(e.v)} m/s`], approach: ['Pick a landing spot', (e) => `${num(e.h)} m up`] };
    if (w.airless) events.push({ t: tDescent - period / 2, clock: minutes(tDescent - period / 2 - tArr), label: 'Lower the orbit to 20 km', detail: 'Half an orbit before landing' });
    if (supply) {
      events.unshift({ t: -900, clock: date(supply.leave), label: supply.ion ? 'The ion tug sets off' : supply.count > 1 ? `${supply.count} supply ships set off` : 'The supply ship sets off', detail: `${M.supply.CARGO[w.id]}, ${tonnes({ mass: supply.each })}${supply.count > 1 ? ' each' : ''} leaving Earth orbit` },
        { t: -900, clock: date(supply.arrive), label: `Supplies reach ${w.name}`, detail: w.id === 'mars' ? 'The oxygen plant starts filling the rocket home' : supply.ion ? 'The lander waits in orbit' : 'Only if this works does the crew leave' });
      if (w.airless) events.push({ t: tOrbit + period * 0.5, clock: minutes(tOrbit + period * 0.5 - tArr), label: 'Meet the waiting lander', detail: 'The crew’s cabin moves across' });
    }
    if (w.airless) events.sort((p, q) => p.t - q.t);
    for (const e of turns) if (says[e.phase]) events.push({ t: tDescent + e.t, clock: minutes(tDescent + e.t - tArr), label: says[e.phase][0], detail: says[e.phase][1](e) });

    const b = budget(w, trip, probe);
    b.left = M.descent.fuelLeft(probe); b.g = peaks.air ?? b.g; b.entryTime = plan.into?.l.t ?? 0;
    const v = verdict(w, trip, b), limit = LIMITS[w.id](w, b, trip), late = trip.leave + tArr > Date.UTC(2050, 0, 1) / 1000, rest = probe.h / 1000;
    const extra = `${M.supply.section(w, fleet, ahead)}<section class="verdict"><h2>Could we really do this?</h2><p class="level">${v.level}</p><h3>Limiting factor: ${limit[0].toLowerCase()}</h3><p>${limit[1]}</p>${v.rows.map(([a, x]) => `<h3>${a}</h3><p>${x}</p>`).join('')}
      ${ahead ? '<p>These figures are for one ship on the crew’s dates. The section above has the ones with supplies sent first.</p>' : ''}<h3>What’s assumed</h3><p>Stasis, which doesn’t exist yet. 20 t delivered. There are no flybys, and the air and vehicles are approximate.${late ? ' Arrival is after 2050, past the range these orbit formulas were fitted to.' : ''}</p>
      <p class="sources">Sources: ${v.src.map((s) => link(...SRC[s])).join(' · ')}</p></section>`;
    const math = [
      ['Finding the date', 'r₁, r₂, Δt → v₁, v₂ (Lambert’s problem)', `${num(trip.tries)} combinations of launch date and flight time. The chart shows them all; dark is cheap.`],
      ['Leaving Earth', `Δv = √(v∞² + 2μ/r) − √(μ/r) = ${trip.dv.toFixed(2)} km/s`, `v∞ = ${trip.vOut.toFixed(2)} km/s is the speed left over once free of Earth. A real burn takes ${minutes(go.time).slice(1)} and climbs as it goes, which costs a little more: ${go.dv.toFixed(2)} km/s.`],
      ['How big a rocket', `m₀/m₁ = e^(Δv / g₀·Isp) → ${tonnes({ mass: crewMass })}`, ahead && w.airless ? `Hydrogen and oxygen at 450 s, tanks 8% of the fuel, carrying a ${M.fleet.CABIN} t cabin and the fuel to stop it. The lander is already there.` : `${b.now ? `${b.now.stages} stage${b.now.stages > 1 ? 's' : ''}, ` : ''}hydrogen and oxygen at 450 s, tanks 8% of the fuel, carrying a ${num(b.lander)} t lander.`],
      ['Arriving', `v = √(v∞² + 2μ/r) = ${v0.toFixed(1)} km/s`, w.spin ? `The air turns at ${w.spin.toFixed(1)} km/s. Arriving along with it leaves ${w.entrySpeed.toFixed(1)}.` : ''],
    ];
    if (supply?.ion) math.push(['The ion tug', `Δv = ${supply.out.toFixed(1)} + √(v₁² + v₂² − 2v₁v₂·cos(½πi)) + ${supply.down.toFixed(1)} = ${supply.dv.toFixed(1)} km/s`, `A gentle push needs far more speed change than a sharp one. But at 3,000 s of specific impulse, ${num(supply.fuel)} t of fuel moves ${num(supply.cargo)} t of cargo. One megawatt of electricity at 60% efficiency takes ${span(supply.days)} to use it up. The middle term is Edelbaum’s formula.`]);
    if (fleet.one.build) math.push(['Filling up in orbit', 'stock → stock × 0.999⁷ + 100 t, once a week', `${fleet.one.build.launches} launches to reach ${tonnes({ mass: fleet.one.mass })}.`]);
    if (w.air) math.push(['Braking in the air', 'D = ½ρv²·C_D·A,  q = k·√(ρ/r)·v³', `Peak ${b.g.toFixed(1)} g and ${num(b.heat)} W/cm². Entry angle ${plan.into.angle}°, the gentlest of those tried. Heating counts only hot gas flowing past, not its glow.`]);
    if (w.floats) math.push(['Floating', 'ρ·V·(1 − T_out/T_in) = m', `${w.air[0][1]} kg/m³ outside, ${w.airT} K against ${w.gasT} K inside: ${num(w.volume / 1e6, 2)} million m³.`]);
    else if (w.sinks) math.push(['Landing', `v = √(2mg / ρ·C_D·A) = ${probe.landed.down.toFixed(1)} m/s`, 'The surface air is 65 kg/m³, over fifty times Earth’s.']);
    else math.push(['Landing', 'a = 6(Δr − vT)/T² − 2(v_T − v)/T + g', 'The steering law that wastes the least effort: it brings position and speed to their targets together at time T.']);

    // Every stretch of the trip, for the coloured list on the flight plan
    const hms = (s) => (s < 5400 ? `${Math.max(1, Math.round(s / 60))} min` : s < 2 * DAY ? `${(s / 3600).toFixed(1)} h` : span(s / DAY)), legs = [['engine', 'Leave Earth', go.time, go.peak], ['coast', 'Coast round the Sun', tArr - go.time, 0]];
    if (stop) legs.push(['engine', 'Brake into orbit', stop.time, stop.peak], ['coast', `Orbit ${w.name}`, tDescent - tOrbit, 0]);
    const NAME = { air: 'Brake in the air', drift: w.floats ? 'Parachute, then balloon' : 'Parachute and drag plate', engine: 'Landing burn' };
    for (const kind of ['air', 'drift', 'engine']) { const q = track.filter((p) => p[4] === kind); if (q.length > 1) legs.push([kind, NAME[kind], q.at(-1)[0] - q[0][0], peaks[kind]]); }
    const looks = [['auto', 'Best view'], ['map', 'Solar system map'], ['planet', w.name], ['earth', 'Earth'], ['ahead', 'Out of the window']];
    const flight = {
      ok: true, name: w.name, world: w, trip, epoch: trip.leave, t0: -900, tDescent, site, phase: { lit: 0.5 }, events, math, extra, looks, model: M.descent, probe, budget: b, fleet, supply, ahead, pre: supply ? 0 : null,
      track, helio, flatEarth, flatPlanet: (t) => { if (t < tOrbit) return M.during(stop, t - tArr).slice(1, 3); const a = (TAU * (t - tOrbit)) / period; return [low * Math.cos(a), low * Math.sin(a)]; }, arc0, leaveBurn: go, stopBurn: stop, limit,
      legs: legs.map(([kind, name, s, g]) => ({ kind, name, time: hms(s), g, color: M.phaseColor(kind, g) })),
      wantsMap: (t) => t <= -900 || (t > DAY && t < tArr - DAY),
      found: supply ? `Supplies leave ${date(supply.leave)} and arrive ${date(supply.arrive)}. The crew leaves ${date(trip.leave)} and arrives ${date(trip.leave + tArr)}.` : `Best of ${num(trip.tries)} routes: leave ${date(trip.leave)}, arrive ${date(trip.leave + tArr)}.`,
      newLander: () => M.descent.create(w, seed),
      summary: [
        ['Verdict', v.level], ['Limiting factor', limit[0]], ['Travel time', span(trip.days)], [ahead ? 'Crew’s ship' : 'Ship leaving orbit', `${tonnes({ mass: crewMass })} (chemical)`], ['Launches', ahead ? `${fleet.launches ?? '—'}, supplies included` : `${fleet.one.build?.launches ?? 'More than possible'}`], ['Do supplies help?', M.supply.SHORT[w.id]], ['Hardest jolt', `${Math.max(probe.peakG, go.peak, stop?.peak ?? 0).toFixed(1)} g${(peaks.drift ?? 0) >= probe.peakG - 0.05 ? ', as the parachute opens' : ''}`],
        w.floats ? ['Ends', `Floating ${num(Math.abs(rest))} km ${rest < 0 ? 'below' : 'above'} the one-bar level`] : ['Landing site', site.dark ? 'In the dark' : `Sun ${Math.round(site.sun)}° up`],
      ],
      cap: () => Infinity,
      pace: (l) => ({ entry: 16, chute: l.high ? 60 : 8, float: l.fill < 1 ? 14 : 40, braking: w.airless ? 14 : 2, approach: w.airless ? 3 : 1, landing: 2 })[l.phase],
      phaseText: (l) => (w.sinks && l.phase === 'chute' && l.h < w.chuteLow * 1000 ? 'Sinking on the drag plate' : null),
      caption: (t) => (t < 0 ? 'Circling Earth' : t < tArr ? (t < go.time ? `Burning, ${M.during(go, t)[5].toFixed(1)} g` : t < DAY ? 'Leaving Earth' : t > tArr - DAY ? `Falling towards ${w.name}` : 'Coasting, crew in stasis') : t < tOrbit ? `Braking into orbit, ${M.during(stop, t - tArr)[5].toFixed(1)} g` : `Orbiting ${w.name}`),
      formatClock: (t) => (t <= -900 && supply && flight.pre < 1 ? date(supply.leave + (trip.leave - supply.leave) * flight.pre) : t < tArr ? `${date(trip.leave + t)}${t > 0 ? `, day ${num(Math.floor(t / DAY) + 1)}` : ''}` : `${minutes(t - tArr)} after arrival`),
      report(r, l) {
        if (w.floats) return `Floating ${num(Math.abs(l.h / 1000))} km ${l.h < 0 ? 'below' : 'above'} the one-bar level of ${w.name}. There’s nowhere further to go.`;
        if (r.safe && w.sinks) return `Landed on ${w.name} at ${r.down.toFixed(1)} m/s, on a drag plate and no engine at all.`;
        return undefined;
      },
      rest: w.floats ? (r, l) => ['Afloat', `${num(l.h / 1000, 1)} km from the one-bar level`] : null,
      look(t, l, mode) {
        const e = fromEarth(Math.min(t, tArr)), p = fromPlanet(t, l), dE = size(e.r), dP = size(p.r), day = (trip.leave + t) / DAY;
        let what = mode;
        if (l) what = 'low planet';
        else if (mode === 'auto') what = dE < R_E * 1.6 ? 'low earth' : dP < R * 2 ? 'low planet' : t < tArr * 0.25 ? 'earth' : 'planet';
        else if (mode === 'ahead') what = dE < R_E * 1.6 ? 'low earth' : 'low planet';
        if (what === 'low planet' && dP > R * 6) what = 'planet';
        const earth = what.includes('earth'), d = earth ? dE : dP, rad = earth ? R_E : R, s = earth ? e : p, here = scale(s.r, -1 / d);
        const shownAt = Math.min(d / rad, 120), c = scale(here, shownAt); // beyond 120 radii only the size on the sky matters, and the lens takes care of that
        const home = earth ? M.planetState('earth', trip.leave + t).r : M.planetState(w.id, trip.leave + t).r;
        const body = earth ? { kind: KIND.earth, c, radius: R_E, axes: M.earthAxes(trip.leave + t) } : { kind: w.kind, tint: w.tint, c, radius: R, axes: vec.spin(axis, TAU * (((trip.leave + t) / w.day) % 1)) };
        const bodies = [body];
        if (earth && dE < R_E * 110) { const q = M.moonPolar(trip.leave + t), a = q.lon * RAD, b2 = (q.lat ?? 0) * RAD, at = [q.dist * Math.cos(a) * Math.cos(b2), q.dist * Math.sin(a) * Math.cos(b2), q.dist * Math.sin(b2)]; bodies.push({ kind: KIND.moon, c: scale(diff(at, s.r), 1 / M.R_M), radius: M.R_M, axes: [-Math.cos(a), -Math.sin(a), 0, Math.sin(a), -Math.cos(a), 0, 0, 0, 1] }); }
        const push = l ? (l.throttle ?? 0) * 0.8 : t > 0 && t < go.time ? M.during(go, t)[5] : stop && t > tArr && t < tArr + stop.time ? M.during(stop, t - tArr)[5] : 0, km_ = l ? l.h / 1000 : Infinity;
        const base = { bodies, sun: norm(scale(home, -1)), sunAt: size(home) / M.AU, scene: what, clouds: ((trip.leave + t) / 400000) % 50, glow: l ? Math.min(1, l.heat / Math.max(1, probe.peakHeat)) : 0, gas: w.floats ? [0.62, 0.36, 1] : [1, 0.42, 0.62],
          burn: Math.min(1, push * 0.6), shake: Math.min(1, push * 0.25 + (l?.phase === 'entry' ? l.felt / 80 : 0)), fog: w.sinks ? Math.max(0, Math.min(1, (73 - km_) / 7)) : 0, fogColor: site.dark ? [0.05, 0.03, 0.015] : [0.62, 0.45, 0.2] };
        if (what.startsWith('low')) { const u = norm(s.r), f = norm(add(s.v, scale(u, -dot(s.v, u)))); return { ...base, ...M.horizonView(u, f, d, rad), label: d - rad < 3 ? '' : `${num(d - rad)} km above ${earth ? 'Earth' : w.name}` }; }
        const view = M.trackView(c, w.id === 'saturn' && !earth ? 0.3 : 0.62), zoom = (view.zoom * d) / rad / shownAt;
        return { ...base, ...view, label: `${earth ? 'Earth' : w.name}, ${far(d - rad)} away${zoom > 1.6 ? `, through a ×${num(zoom > 1000 ? Math.round(zoom / 100) * 100 : Math.round(zoom))} telescope` : ''}` };
      },
      readouts(t) {
        const s = helio(t), r = size(s.r), dE = size(fromEarth(Math.min(t, tArr)).r), dP = size(fromPlanet(t).r), delay = dE / C;
        return [['Speed round the Sun', `${size(s.v).toFixed(1)} km/s`], [`To ${w.name}`, far(Math.max(0, dP - R))], ['Radio delay', delay < 90 ? `${delay.toFixed(1)} s` : delay < 5400 ? `${Math.round(delay / 60)} min` : `${(delay / 3600).toFixed(1)} h`], ['Sunlight', `${num(100 * (M.AU / r) ** 2, r > 3 * M.AU ? 1 : 0)}% of Earth’s`]];
      },
      chart(c, W, H, t, l, shown) {
        const P = M.paper;
        if (l) return P.descent(c, W, H, l, l.from);
        if (t < 0) return porkchop(c, W, H, trip, shown);
        // The solar system from above. For the outer planets distances are squeezed (square root), or Earth would vanish
        const squeeze = trip.hohmann > 700, most = Math.max(size(trip.to.r), size(trip.from.r)) * 1.08, k = Math.min(W, H) / 2 - 14, X = (r) => { const d = Math.hypot(r[0], r[1]), q = squeeze ? Math.sqrt(d / most) : d / most; return [W / 2 + (r[0] / d) * q * k, H / 2 - (r[1] / d) * q * k]; };
        const ring = (id, color) => { c.strokeStyle = color; c.lineWidth = 1; c.beginPath(); const y = 365.25 * DAY * M.ORBITS[id][0][0] ** 1.5; for (let i = 0; i <= 120; i++) c.lineTo(...X(M.planetState(id, trip.leave + (i / 120) * y).r)); c.stroke(); };
        for (const id of Object.keys(M.ORBITS)) if (M.ORBITS[id][0][0] <= Math.max(1, M.ORBITS[w.id][0][0]) + 0.01) ring(id, id === 'earth' || id === w.id ? P.FAINT : 'rgba(60,72,96,.18)');
        c.fillStyle = '#d99a2b'; c.beginPath(); c.arc(W / 2, H / 2, 5, 0, 7); c.fill();
        flight.path ??= Array.from({ length: 161 }, (_, i) => helio((i / 160) * tArr).r);
        c.strokeStyle = P.INK; c.lineWidth = 1.5; c.beginPath(); for (const p of flight.path) c.lineTo(...X(p)); c.stroke();
        const now = Math.min(t, tArr);
        for (const [id, name] of [['earth', 'Earth'], [w.id, w.name]]) { const [x, y] = X(M.planetState(id, trip.leave + now).r); c.fillStyle = P.BLUE; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); P.label(c, name, x + (x > W * 0.75 ? -8 : 8), y - 7, x > W * 0.75 ? 'right' : 'left'); }
        P.dot(c, ...X(helio(now).r));
        if (squeeze) P.label(c, 'distances squeezed', 4, H - 5, 'left', P.FAINT);
      },
    };
    return flight;
  }

  // Launch date across, flight time up: the darker, the cheaper
  function porkchop(c, W, H, trip, shown) {
    const P = M.paper, g = trip.grid, x0 = 44, y0 = 8, w = W - x0 - 8, h = H - 34, lo = trip.cost, cw = w / g.nx, ch = h / g.ny, cols = Math.ceil((g.nx * Math.min(shown, 40)) / 40);
    for (let j = 0; j < g.ny; j++) for (let i = 0; i < cols; i++) {
      const v = g.cost[j * g.nx + i], q = Number.isFinite(v) ? Math.max(0, 1 - Math.log(v / lo) / 1.5) : 0;
      if (q > 0) { c.fillStyle = `rgba(35,52,92,${(0.9 * Math.ceil(q * 9) / 9) ** 1.6})`; c.fillRect(x0 + i * cw, y0 + h - (j + 1) * ch, cw + 0.4, ch + 0.4); }
    }
    c.strokeStyle = P.FAINT; c.lineWidth = 1; c.strokeRect(x0, y0, w, h);
    for (const f of [0, 0.5, 1]) {
      P.label(c, new Date((g.from + f * g.span * DAY) * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }), x0 + f * w, H - 10, f === 0 ? 'left' : f === 1 ? 'right' : 'center', P.FAINT);
      const d = g.d0 + f * (g.d1 - g.d0); P.label(c, d > 1500 ? `${(d / 365.25).toFixed(0)} yr` : `${Math.round(d)} d`, x0 - 4, y0 + h * (1 - f) + (f === 1 ? 9 : 3), 'right', P.FAINT);
    }
    if (shown >= 40) { const x = x0 + ((trip.leave - g.from) / DAY / g.span) * w, y = y0 + h * (1 - (trip.days - g.d0) / (g.d1 - g.d0)); P.cross(c, x, y); P.label(c, 'cheapest', x + (x > W * 0.7 ? -9 : 9), y - 6, x > W * 0.7 ? 'right' : 'left', P.RED); }
  }

  M.destinations = M.worlds.map((w) => ({ id: w.id, name: w.name, hint: `Finds the cheapest launch date in the 26 months after the one you pick.${w.floats ? ' There’s no ground there, so the trip ends afloat.' : ''}` }));
  M.planetFlight = planetFlight;
})(globalThis);
