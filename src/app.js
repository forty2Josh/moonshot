(function () {
  'use strict';
  const M = globalThis.Moonshot, $ = (id) => document.getElementById(id);
  const win = M.createWindow($('space')), ground = M.createGround($('ground')), map = M.createMap($('map'));
  const DESTS = M.destinations ?? [];
  let flight = null, l = null, t = 0, running = false, paused = false, shown = 0, last = performance.now(), logState = '', textAt = 0, landMode = false;
  const held = new Set(), touchy = matchMedia('(pointer: coarse)'), howTo = () => (touchy.matches ? 'Drag to turn, pinch to zoom.' : 'Drag to turn, scroll to zoom.');
  // plan, fly or done: small screens arrange themselves differently for each
  const stage = (s) => { document.body.dataset.stage = s; };

  const pad = (n) => String(n).padStart(2, '0');
  const toInput = (unix) => { const d = new Date(unix * 1000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const when = () => new Date($('when').value).getTime() / 1000;
  const dest = () => DESTS.find((d) => d.id === $('dest').value);
  $('dest').innerHTML = `<option value="moon">The Moon</option>${DESTS.map((d) => `<option value="${d.id}">${d.name}</option>`).join('')}`;
  $('when').value = toInput(Math.floor(Date.now() / 60000) * 60);

  function hint() {
    const e = when(), d = dest();
    $('go').disabled = !Number.isFinite(e);
    $('better').hidden = !!d; $('how').hidden = $('howbox').hidden = !d;
    if (!Number.isFinite(e)) { $('hint').textContent = 'Pick a date.'; return; }
    if (d) { $('hint').textContent = $('how').value === 'ahead' ? `Supplies leave on the first good date after the one you pick. The crew follows once they’ve arrived.${d.hint.split('.').slice(1).join('.')}` : d.hint; return; }
    const s = M.lighting(e + 70 * 3600), p = M.moonPhase(e + 70 * 3600);
    $('hint').textContent = `${p.name} on arrival. ${s.dark ? 'The near side will be dark, so you would land by Earthlight.' : `The Sun would be ${Math.round(s.sun)}° up at the landing site${s.sun > 10 && s.sun < 26 ? ', which gives good shadows.' : '.'}`}`;
  }
  $('when').addEventListener('input', hint);
  $('dest').addEventListener('change', hint);
  $('how').addEventListener('change', hint);
  $('better').addEventListener('click', () => { const e = when(); $('when').value = toInput(M.nextWindow((Number.isFinite(e) ? e : Date.now() / 1000) + 86400)); hint(); });

  $('setup').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    reset();
    $('go').disabled = true;
    $('status').textContent = 'Working out the path…';
    await new Promise((r) => setTimeout(r, 30));
    const d = dest();
    try {
      flight = d ? await M.planetFlight(d, when(), (text) => { $('status').textContent = text; }, $('how').value === 'ahead') : M.moonFlight(when());
    } catch (err) { console.error(err); flight = null; }
    $('go').disabled = false;
    if (!flight?.ok) { flight = null; cards(); $('status').textContent = 'No path found for that date. Try another one.'; return; }
    t = flight.t0;
    fill($('summary'), flight.summary);
    $('math').hidden = false;
    $('math').querySelector('div').innerHTML = flight.math.map(([a, b, c]) => `<h3>${a}</h3><code>${b}</code><p>${c}</p>`).join('');
    $('extra').innerHTML = flight.extra ?? '';
    legs();
    $('chart').hidden = false;
    $('look').innerHTML = (flight.looks ?? [['auto', 'Best view'], ['earth', 'Earth'], ['moon', 'The Moon'], ['ahead', 'Out of the window']]).map(([v, n]) => `<option value="${v}">${n}</option>`).join('');
    $('status').textContent = flight.found ?? `Tried ${flight.tries.length} paths. This one gets there, and comes home by itself if the engine fails.`;
  });

  // The trip, stretch by stretch, coloured as on the map
  function legs() {
    $('legs').innerHTML = (flight?.legs ?? []).map((x) => `<li><i data-c="${x.color}" data-w="${Math.min(100, 12 + x.g * 15)}"></i><span>${x.name}</span><span>${x.time}</span><span>${x.g ? `up to ${x.g.toFixed(1)} g` : 'no push'}</span></li>`).join('');
    for (const i of $('legs').querySelectorAll('i')) { i.style.background = i.dataset.c; i.style.width = `${i.dataset.w}%`; }
  }
  // Before a trip is planned: where you could go, and what stands in the way
  const CARDS = [['moon', 'The Moon', 'Been there. Twelve people have walked on it'], ['mercury', 'Mercury', 'Fuel'], ['venus', 'Venus', 'Heat on the ground'], ['mars', 'Mars', 'Weight you can land'], ['jupiter', 'Jupiter', 'Entry speed'], ['saturn', 'Saturn', 'Staying up'], ['uranus', 'Uranus', 'Staying up'], ['neptune', 'Neptune', 'Staying up']];
  function cards() {
    $('extra').innerHTML = `<h2>Where to?</h2><p>Real positions, real physics. Under each planet is the thing that most limits going there today.</p><button type="button" id="all">Watch all seven routes</button><div class="cards">${CARDS.map(([id, name, why]) => `<button type="button" data-go="${id}"><b class="ball ${id}"></b><strong>${name}</strong><span>${why}</span></button>`).join('')}</div>`;
  }
  const toTop = () => { document.querySelector('.sheet').scrollTo({ top: 0 }); scrollTo({ top: 0 }); };
  // All seven trips at once, each on its own best dates
  let tour = null;
  async function showAll() {
    const from = Number.isFinite(when()) ? when() : Date.now() / 1000;
    reset(); $('go').disabled = true;
    const list = [], ticket = (showAll.n = (showAll.n ?? 0) + 1);
    try { for (const d of DESTS) { const f = await M.planetFlight(d, from, () => { $('status').textContent = `Planning ${list.length + 1} of ${DESTS.length}: ${d.name}…`; }); if (f.ok) list.push(f); } }
    finally { $('go').disabled = false; }
    if (ticket !== showAll.n || flight || !list.length) return;
    tour = { list, at: 0, from: Math.min(...list.map((f) => f.trip.leave)) - 30 * 86400, to: Math.max(...list.map((f) => f.trip.leave + f.trip.days * 86400)) + 200 * 86400, still: matchMedia('(prefers-reduced-motion: reduce)').matches };
    const day = (u) => new Date(u * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    $('status').textContent = 'Every ship leaves on its own cheapest date. Orange flares are engine burns, purple ones are braking in the air.';
    $('extra').innerHTML = `<table class="routes"><thead><tr><th>To</th><th>Leave</th><th>Arrive</th><th>Burn</th><th>Limited by</th></tr></thead><tbody>${list.map((f) => `<tr><td><button type="button" data-go="${f.world.id}">${f.name}</button></td><td>${day(f.trip.leave)}</td><td>${day(f.trip.leave + f.trip.days * 86400)}</td><td>${(f.leaveBurn.dv + (f.stopBurn?.dv ?? 0)).toFixed(1)}</td><td>${f.limit[0]}</td></tr>`).join('')}</tbody></table><p>Burn is km/s from Earth orbit until arrival, landing not included.</p><h2>Would more ships help?</h2><table class="routes"><thead><tr><th>To</th><th>Launches, one ship</th><th>Launches, supplies first</th><th>Does it help?</th></tr></thead><tbody>${list.map((f) => `<tr><td>${f.name}</td><td>${f.fleet.one.build?.launches ?? '—'}</td><td>${f.fleet.launches ?? '—'}</td><td>${M.supply.SHORT[f.world.id]}</td></tr>`).join('')}</tbody></table>`;
    $('map').hidden = false; $('space').hidden = true;
  }
  $('extra').addEventListener('click', (e) => { if (e.target.id === 'all') { showAll(); return; } if (e.target.dataset.plan) { $('how').value = e.target.dataset.plan; hint(); $('setup').requestSubmit(); toTop(); return; } const b = e.target.closest('[data-go]'); if (!b) return; $('dest').value = b.dataset.go; hint(); $('setup').requestSubmit(); toTop(); });

  function reset() {
    tour = null;
    flight = l = null; running = paused = landMode = false; shown = 0; logState = '';
    held.clear(); stage('plan');
    ground.reset();
    for (const id of ['bar', 'launch', 'fly', 'ground', 'math', 'skip', 'take', 'map', 'chart']) $(id).hidden = true;
    $('space').hidden = false;
    $('log').innerHTML = $('summary').innerHTML = $('extra').innerHTML = $('readouts').innerHTML = $('legs').innerHTML = '';
    $('pause').textContent = 'Pause';
  }
  const fill = (el, rows) => { el.innerHTML = rows.map(([a, b, warn]) => `<div${el.id === 'readouts' ? '' : ' class="flat"'}><dt>${a}</dt><dd${warn ? ' class="warn"' : ''}>${b}</dd></div>`).join(''); };

  $('launch').addEventListener('click', () => { running = true; stage('fly'); scrollTo({ top: 0 }); $('launch').hidden = true; $('bar').hidden = false; $('status').textContent = ''; $('next').focus({ preventScroll: true }); });
  $('pause').addEventListener('click', () => { paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; });
  $('skip').addEventListener('click', () => { flight.skipLanding(); logState = ''; });
  $('next').addEventListener('click', next);
  function next() {
    if (!flight || !running) return;
    if (l) {
      const p = l.phase;
      for (let i = 0; i < 40000 && l.phase === p && !l.landed && l.auto; i++) flight.model.step(l, 0.05);
      t = flight.tDescent + l.t;
      if (l.landed) report();
      return;
    }
    const e = flight.events.find((x) => x.t > t + 8);
    if (e) t = e.t - 4; else if (flight.tEnd) t = flight.tEnd;
  }
  $('take').addEventListener('click', toggleAuto);
  function toggleAuto() {
    if (!l || l.landed) return;
    if (l.auto) flight.model.takeOver(l); else flight.model.engage(l);
    held.clear();
  }

  const ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };
  addEventListener('keydown', (e) => {
    if (/^(SELECT|INPUT)$/.test(e.target.tagName)) return;
    if (l && !l.auto && ARROWS[e.code]) { held.add(ARROWS[e.code]); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => held.delete(ARROWS[e.code]));
  addEventListener('blur', () => held.clear());
  for (const b of document.querySelectorAll('[data-hold]')) {
    b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); held.add(b.dataset.hold); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, () => held.delete(b.dataset.hold));
  }

  // Slow down around events, hurry in between
  function rate() {
    const before = flight.events.filter((e) => e.t <= t).at(-1)?.t ?? flight.t0, after = flight.events.find((e) => e.t > t)?.t ?? flight.tEnd ?? t + 1;
    const cap = flight.cap ? flight.cap(t) : t > flight.m?.tLoi && !flight.goingHome ? 420 : 9000;
    return Math.min(cap, 14 + (t - before) * 0.55, 6 + (after - t) * 0.55) * Number($('pace').value);
  }

  function advance(dt) {
    if (!l) {
      let left = dt;
      while (left > 0) { const h = Math.min(left, 0.02); t += rate() * h; left -= h; }
      if (flight.tEnd && t >= flight.tEnd) { t = flight.tEnd; finish(flight.homeText ?? 'Home without landing. The path was chosen so this would work with no engine at all.'); }
      if (t >= flight.tDescent) { l = flight.newLander(); t = flight.tDescent; }
      return;
    }
    if (l.landed) return;
    if (!l.auto) {
      const lean = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0), sink = (held.has('up') ? 1 : 0) - (held.has('down') ? 1 : 0);
      if (lean) l.want.tilt = Math.max(-1.2, Math.min(1.2, l.want.tilt + lean * 0.35 * dt)); else if (Math.abs(l.want.tilt) < 0.05) l.want.tilt = 0;
      l.rate = Math.max(-60, Math.min(6, l.rate + sink * Math.max(2, Math.abs(l.rate) * 0.6) * dt));
    }
    const speed = l.auto ? (flight.pace ? flight.pace(l) : { braking: 14, approach: 3, landing: 1 }[l.phase]) * Number($('pace').value) : 1;
    let left = dt * speed;
    while (left > 1e-6 && !l.landed) { const h = Math.min(left, 0.05); flight.model.step(l, h); left -= h; }
    t = flight.tDescent + l.t;
    if (l.landed) report();
  }

  function report() {
    const r = l.landed;
    held.clear();
    finish(flight.report?.(r, l) ?? (r.safe
      ? `Landed on ${flight.name} at ${r.down.toFixed(1)} m/s with ${Math.round(r.hover)} seconds of hovering fuel left.`
      : `Crashed: ${r.faults.join(', ')}.`));
    const [label, detail] = flight.rest?.(r, l) ?? [r.safe ? 'Touchdown' : 'Crash', `${r.down.toFixed(1)} m/s, ${Math.abs(r.slope).toFixed(0)}° slope`];
    flight.events.push({ t, label, detail, clock: flight.formatClock ? 'End' : undefined });
  }
  function finish(text) { running = false; stage('done'); $('status').textContent = text; $('bar').hidden = true; $('fly').hidden = true; }

  function words() {
    const caption = l ? flight.phaseText?.(l) ?? { entry: 'Entering the atmosphere', chute: 'Under parachutes', float: 'Inflating the balloon', braking: 'Braking burn', approach: 'Approach', landing: 'Final descent' }[l.phase] : flight.caption(t);
    $('clock').textContent = flight.formatClock ? flight.formatClock(t) : M.formatGet(t);
    if (running) $('status').textContent = l && !l.auto ? 'You have control: ◀ ▶ lean, ▲ ▼ set how fast you drop' : caption;
    if (l) {
      const agl = flight.model.above(l), deg = Math.round((l.tilt * 180) / Math.PI), fuel = flight.model.fuelLeft(l), air = l.phase === 'entry' || l.phase === 'chute' || l.phase === 'float' || (l.world && !l.world.thrust);
      fill($('readouts'), air ? [
        ['Height', Math.abs(agl) > 3000 ? `${(agl / 1000).toFixed(1)} km` : `${agl.toFixed(0)} m`], ['Speed', Math.hypot(l.vs, l.vh) > 2000 ? `${(Math.hypot(l.vs, l.vh) / 1000).toFixed(1)} km/s` : `${Math.hypot(l.vs, l.vh).toFixed(1)} m/s`],
        ['Braking', `${(l.felt / 9.80665).toFixed(1)} g`, l.felt > 60], ['Heating', `${Math.round(l.heat).toLocaleString('en-US')} W/cm²`],
      ] : [
        ['Height', agl > 3000 ? `${(agl / 1000).toFixed(1)} km` : `${Math.max(0, agl).toFixed(0)} m`], ['Down', `${Math.max(0, -l.vh).toFixed(1)} m/s`, agl < 60 && -l.vh > 4],
        ['Forward', `${l.vs.toFixed(l.vs > 100 ? 0 : 1)} m/s`, agl < 25 && Math.abs(l.vs) > 1.2], ['Lean', `${deg}°`], ['Fuel', `${Math.round(fuel).toLocaleString('en-US')} kg`, fuel < 250],
      ]);
    } else fill($('readouts'), flight.readouts(t));
    const done = flight.events.filter((e) => e.t <= t).length, state = `${done}/${flight.events.length}/${running}`;
    if (state !== logState) {
      logState = state;
      $('log').innerHTML = flight.events.map((e, i) => `<li class="${i < done ? (i === done - 1 && running ? 'now' : 'done') : ''}"><time>${e.clock ?? M.formatGet(e.t)}</time><span>${e.label}<span>${e.detail}</span></span></li>`).join('');
    }
    $('skip').hidden = !flight.canSkip?.(t);
    const canFly = l && !l.landed && flight.model.canFly(l);
    $('take').hidden = !l || (l.auto && !canFly);
    $('take').textContent = l && !l.auto ? 'Give it back to the computer' : 'Fly it myself';
    $('fly').hidden = !l || l.auto || !!l.landed;
    $('next').hidden = !!l && !l.auto;
    $('lookbox').hidden = false;
  }

  function drawChart() {
    const el = $('chart'), d = Math.min(devicePixelRatio || 1, 2), w = el.clientWidth, h = el.clientHeight;
    if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d); }
    const c = el.getContext('2d');
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    flight?.chart(c, w, h, t, l, shown);
  }

  // The controls form the sill of the window
  let sill = 0;
  const measure = () => { const bar = $('bar'); sill = bar.hidden ? 0 : bar.offsetHeight; document.querySelector('.view').style.setProperty('--sill', `${sill}px`); };
  new ResizeObserver(measure).observe($('bar'));

  const idle = { epoch: Date.now() / 1000 };
  function drawIdle(now) {
    // Before planning: tonight's Earth and Moon
    const a = now / 90000, r = 2.7, pos = [r * Math.cos(a), r * Math.sin(a), 0.35], sun = M.sunLongitude(idle.epoch) * (Math.PI / 180), q = M.moonPolar(idle.epoch), ml = q.lon * (Math.PI / 180);
    const c = M.vec.scale(pos, -1), mrel = [q.dist * Math.cos(ml) - pos[0] * M.R_E, q.dist * Math.sin(ml) - pos[1] * M.R_E, 0];
    win?.draw({ scene: 'idle', fwd: M.vec.norm(M.vec.add(c, [0.35 * Math.sin(a), -0.35 * Math.cos(a), 0])), up: [0, 0, 1], fov: 0.95, sun: [Math.cos(sun), Math.sin(sun), 0], clouds: (idle.epoch / 400000) % 50,
      bodies: [{ kind: 1, c, radius: M.R_E, axes: M.earthAxes(idle.epoch) }, { kind: 0, c: M.vec.scale(mrel, 1 / M.R_M), radius: M.R_M, axes: [1, 0, 0, 0, 1, 0, 0, 0, 1] }] });
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (flight) {
      if (shown < 40) { shown = Math.min(40, shown + dt * 18); if (shown >= 40 && !running) { $('launch').hidden = false; if (getComputedStyle(document.querySelector('.sheet')).display === 'flex') $('launch').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } }
      if (running && !paused) advance(dt);
      const low = !!l && (!!l.landed || (l.phase !== 'braking' && l.phase !== 'entry' && !l.high)), look = $('look').value || 'auto', outside = look === 'ahead' && low && !l.landed && !flight.world?.floats && !flight.world?.sinks && flight.model.above(l) > 1000, // the last kilometre is seen from the side
        chart = !!flight.track && (look === 'map' || (look === 'auto' && !l && flight.wantsMap(t)));
      landMode = low;
      $('readouts').classList.toggle('over', chart); $('map').hidden = !chart; $('ground').hidden = chart || !low || outside; $('space').hidden = chart || (low && !outside);
      if (chart) { map.draw(flight, t, l, dt); $('label').textContent = innerWidth < 700 ? '' : `To ${flight.name}${flight.trip.hohmann > 700 ? ', distances squeezed' : ', to scale'}. ${howTo()}`; }
      else if (low && !outside) { ground.draw(l, flight, now / 1000, paused ? 0 : dt); $('label').textContent = ''; }
      else { const v = flight.look(t, l, look === 'map' ? 'auto' : look); win?.draw(v, sill); $('label').textContent = v.label ?? ''; }
      if (now - textAt > 90) { textAt = now; words(); drawChart(); }
    } else if (tour) {
      if (!document.hidden) tour.at = tour.still ? 1 : (tour.at + dt / 45) % 1.08;
      const clock = tour.from + (tour.to - tour.from) * Math.min(1, tour.at) ** 2.2;
      map.drawAll(tour.list, clock, dt); $('label').textContent = `Distances squeezed. ${howTo()}`;
      $('clock').textContent = new Date(clock * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    } else { drawIdle(now); $('label').textContent = ''; }
    requestAnimationFrame(frame);
  }
  if (!win) $('label').textContent = 'This browser can’t draw the 3D view, but the flight still works.';
  hint();
  cards();
  requestAnimationFrame(frame);
  // For tests and tinkering in the console
  M.app = { get flight() { return flight; }, get lander() { return l; }, get t() { return t; }, set t(v) { t = v; }, next };
})();
