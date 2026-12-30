// Dresses the lunar mission for the display: events, camera, charts and readouts.
(function (root) {
  'use strict';
  const M = root.Moonshot, { R_E, R_M, vec, KIND } = M, { add, scale, norm, sub, dot } = vec;
  const TAU = 2 * Math.PI, km = (x) => `${Math.round(x).toLocaleString('en-US')} km`;
  const TILT = 23.4393 * (Math.PI / 180), EARTH_POLE = [0, Math.sin(TILT), Math.cos(TILT)];
  // Which way Earth is facing at a given time, from sidereal time
  const earthAxes = (unix) => vec.spin(EARTH_POLE, TAU * ((0.7783 + (unix / 86400) * 1.00273791) % 1));

  // Camera low over a world, looking ahead at the horizon
  function horizonView(up, ahead, r, R) {
    const p = Math.acos(Math.min(1, R / r)) + 0.1;
    return { fwd: norm(add(scale(ahead, Math.cos(p)), scale(up, -Math.sin(p)))), up, fov: 0.95 };
  }
  // Telescope pointed at a world, zoomed so that it fills `fill` of the height
  function trackView(c, fill = 0.62) {
    const half = Math.asin(Math.min(1, 1 / Math.hypot(...c))), fov = Math.min(1.1, (2 * half) / fill);
    return { fwd: norm(c), up: [0, 0, 1], fov, zoom: 0.95 / fov };
  }

  function moonFlight(epoch, seed) {
    const m = M.createMission(epoch, seed);
    if (!m.ok) return m;
    const { plan } = m;
    let home = false;
    const flight = {
      ok: true, name: 'the Moon', m, epoch, t0: -900, tDescent: m.tPdi, site: m.site, phase: m.phase, tries: plan.tries,
      newLander: m.newLander, model: M.lander,
      get goingHome() { return home; },
      canSkip: (t) => !home && t > 0 && t < m.tLoi - 60,
      skipLanding() {
        home = true;
        flight.events = flight.events.filter((e) => e.t < m.tLoi - 1).concat([
          { t: m.tLoi, label: 'No braking burn', detail: 'The Moon bends the path back towards Earth' },
          { t: m.tHome, label: 'Back at Earth', detail: `${plan.home.alt.toFixed(0)} km up at ${plan.home.speed.toFixed(1)} km/s, ready to re-enter` }]);
        flight.tDescent = Infinity; flight.tEnd = m.tHome;
      },
      events: [
        { t: 0, label: 'Leave Earth orbit', detail: `+${plan.tliDv.toFixed(3)} km/s` },
        { t: m.tLoi, label: 'Brake into lunar orbit', detail: `−${plan.loiDv.toFixed(3)} km/s, behind the Moon` },
        { t: m.tDoi, label: 'Lower the orbit to 15 km', detail: `−${(m.doiDv * 1000).toFixed(0)} m/s` },
        { t: m.tPdi, label: 'Start powered descent', detail: `${m.vPdi.toFixed(0)} m/s to lose` },
      ],
      extra: M.supply.moon(plan.tliDv, plan.loiDv),
      summary: [
        ['Moon on arrival', `${m.phase.name}, ${km(m.distance)} away`],
        ['Landing site', `${Math.abs(m.site.deg)}° ${m.site.deg < 0 ? 'west' : 'east'}, ${m.site.dark ? 'in the dark, by Earthlight' : `Sun ${Math.round(m.site.sun)}° up`}`],
        ['If the engine fails', `Falls back to Earth after ${(m.tHome / 86400).toFixed(1)} days`],
      ],
      math: [
        ['Gravity', 'a = −μ⊕ r/r³ − μ☾ [(r−m)/|r−m|³ + m/m³] + Sun’s tide', 'Earth and Moon both pull all the way. The Moon follows its real motion, from the lunar theory.'],
        ['Finding the path', '[∂(perilune, return)/∂(angle, speed)] · Δ = −miss', `Two unknowns, two targets: pass 110 km behind the Moon, and come home to 45 km. ${plan.tries.length} trial flights, finished with Newton’s method.`],
        ['Leaving', `Δv = ${plan.v.toFixed(3)} − √(μ⊕/r) = ${plan.tliDv.toFixed(3)} km/s`, ''],
        ['Braking', `Δv = ${plan.perilune.speed.toFixed(3)} − √(μ☾/r) = ${plan.loiDv.toFixed(3)} km/s`, ''],
        ['Landing', 'a = 12(r_T−r)/T² − 6(v_T+v)/T + a_T', 'The kind of guidance law Apollo used: a smooth push that reaches the right place, speed and acceleration together at time T.'],
      ],
      caption(t) {
        if (t < 0) return 'Circling Earth';
        if (home && t > m.tLoi) return 'Falling back to Earth';
        if (t < m.tLoi) return 'Coasting to the Moon';
        return t < m.tDoi ? 'Orbiting the Moon at 110 km' : t < m.tPdi ? 'Dropping towards 15 km' : 'Powered descent';
      },
      look(t, l, mode) {
        const s = m.state(t, home, l), q = m.env.moon(t), pos = [s.y[0], s.y[1], 0], rel = [q[0] - pos[0], q[1] - pos[1], 0];
        const toE = Math.atan2(-q[1], -q[0]), day = (epoch + t) / 86400, rE = Math.hypot(...pos), rM = Math.hypot(...rel);
        const bodies = [
          { kind: KIND.earth, c: scale(pos, -1 / R_E), radius: R_E, axes: earthAxes(epoch + t) },
          { kind: KIND.moon, c: scale(rel, 1 / R_M), radius: R_M, axes: [Math.cos(toE), Math.sin(toE), 0, -Math.sin(toE), Math.cos(toE), 0, 0, 0, 1] },
        ];
        const base = { bodies, sun: [Math.cos(m.toSun), Math.sin(m.toSun), 0], clouds: ((epoch + t) / 400000) % 50, burn: l ? (l.throttle ?? 0) * 0.45 : 0, shake: l ? (l.throttle ?? 0) * 0.16 : 0 };
        const over = (r, R, out, v) => { const u = norm(out); return horizonView(u, norm(sub(v, scale(u, dot(v, u)))), r, R); };
        let what = mode;
        if (mode === 'auto') what = rE < R_E + 2500 ? 'low earth' : rM < R_M + 1500 ? 'low moon' : t < m.tLoi * 0.3 || (home && t > m.tLoi * 1.35) ? 'earth' : 'moon';
        if (what === 'ahead') what = rE < rM ? 'low earth' : 'low moon';
        base.scene = what;
        if (what === 'low earth') return { ...base, ...over(rE, R_E, pos, [s.y[2], s.y[3], 0]), label: `${km(rE - R_E)} above Earth` };
        if (what === 'low moon') return { ...base, ...over(rM, R_M, scale(rel, -1), [s.y[2] - q[2], s.y[3] - q[3], 0]), label: `${km(rM - R_M)} above the Moon` };
        const earth = what === 'earth', v = trackView(bodies[earth ? 0 : 1].c);
        return { ...base, ...v, label: `${earth ? 'Earth' : 'The Moon'}, ${km(earth ? rE - R_E : rM - R_M)} away${v.zoom > 1.6 ? `, through a ×${Math.round(v.zoom)} telescope` : ''}` };
      },
      readouts(t) {
        const s = m.state(t, home), q = m.env.moon(t), atMoon = t > m.tLoi && !home;
        return [['Speed', `${(atMoon ? s.orbit.v : Math.hypot(s.y[2], s.y[3])).toFixed(2)} km/s`], ['From Earth', km(Math.hypot(s.y[0], s.y[1]) - R_E)], ['From the Moon', km(Math.hypot(s.y[0] - q[0], s.y[1] - q[1]) - R_M)]];
      },
      chart(c, w, h, t, l, shown) {
        const P = M.paper;
        if (t >= m.tPdi && l) return P.descent(c, w, h, l, M.lander.PDI);
        if (t > m.tLoi + 600 && !home) {
          const k = Math.min(w, h) / 2 / 2050, X = (r, a) => [w / 2 + r * k * Math.cos(a), h / 2 - r * k * Math.sin(a)];
          P.disc(c, w / 2, h / 2, R_M * k, m.toSun);
          c.strokeStyle = P.INK; c.lineWidth = 1.2; c.beginPath(); c.arc(w / 2, h / 2, (R_M + 110) * k, 0, TAU); c.stroke();
          c.strokeStyle = P.RED; c.beginPath();
          for (let i = 0; i <= 60; i++) { const o = m.lunar(m.tDoi + ((m.tPdi - m.tDoi) * i) / 60); c.lineTo(...X(o.r, o.angle)); }
          c.stroke();
          const o = m.lunar(t), [sx, sy] = X(R_M, m.site.angle), right = sx > w / 2;
          P.cross(c, sx, sy); P.label(c, 'landing site', sx + (right ? -9 : 9), sy + 4, right ? 'right' : 'left', '#a93224'); P.dot(c, ...X(o.r, o.angle));
          return;
        }
        // Earth–Moon map, turned so that the arrival is to the right
        const at = m.env.moon(m.tLoi), turn = -Math.atan2(at[1], at[0]), ct = Math.cos(turn), st = Math.sin(turn), D = m.distance;
        const k = Math.min((w - 40) / (D * 1.14), (h - 24) / (D * 0.86)), ox = 24, oy = h * 0.42;
        const X = (x, y) => [ox + (x * ct - y * st) * k, oy - (x * st + y * ct) * k];
        c.lineWidth = 0.6; c.strokeStyle = 'rgba(60,72,96,.22)';
        for (const path of (flight.sketches ??= P.sketch(m)).slice(0, shown)) { c.beginPath(); for (const p of path) c.lineTo(...X(p[1], p[2])); c.stroke(); }
        c.setLineDash([2, 4]); c.strokeStyle = P.FAINT; c.lineWidth = 1; c.beginPath(); for (let i = 0; i <= 30; i++) { const q = m.env.moon((m.tLoi * i) / 30); c.lineTo(...X(q[0], q[1])); } c.stroke(); c.setLineDash([]);
        P.disc(c, ...X(0, 0), Math.max(5, R_E * k), m.toSun + turn);
        if (shown >= 40) {
          const line = (from, to, color, dash) => { c.strokeStyle = color; c.lineWidth = 1.5; c.setLineDash(dash); c.beginPath(); for (const p of plan.path) if (p[0] >= from && p[0] <= to) c.lineTo(...X(p[1], p[2])); c.stroke(); c.setLineDash([]); };
          line(0, m.tLoi, P.INK, []); line(m.tLoi, m.tHome, home ? P.INK : P.BLUE, home ? [] : [4, 3]);
          const mid = plan.path.find((p) => p[0] > (m.tLoi + m.tHome) / 2), q = X(mid[1], mid[2]);
          P.label(c, 'home, if we don’t brake', q[0], q[1] + (q[1] > oy ? 15 : -9), 'center');
        }
        const q = m.env.moon(Math.max(0, Math.min(t, home ? m.tHome : m.tLoi))), [mx, my] = X(q[0], q[1]);
        P.disc(c, mx, my, 5, m.toSun + turn); P.label(c, 'Moon', mx, my - 9, 'center'); P.label(c, 'Earth', X(0, 0)[0], X(0, 0)[1] + 20, 'center');
        const s = m.state(t, home).y; P.dot(c, ...X(s[0], s[1]));
      },
    };
    return flight;
  }
  Object.assign(M, { moonFlight, horizonView, trackView, EARTH_POLE, earthAxes });
})(globalThis);
