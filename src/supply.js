// Says, planet by planet, whether more launches or supplies sent ahead would solve anything.
(function (root) {
  'use strict';
  const M = root.Moonshot, DAY = 86400;
  const num = (x, d = 0) => x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });
  const t = (x) => (Number.isFinite(x) ? `${num(x > 1000 ? Math.round(x / 100) * 100 : Math.round(x))} t` : 'no practical size');
  const day = (u) => new Date(u * 1000).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  const years = (d) => (d > 540 ? `${(d / 365.25).toFixed(1)} years` : `${Math.round(d / 30.4)} months`);
  const SHORT = { mercury: 'Yes, enormously', venus: 'No', mars: 'Yes: it gets you home', jupiter: 'No', saturn: 'Only as a rehearsal', uranus: 'Only as a rehearsal', neptune: 'Only as a rehearsal' };
  const CARGO = { mercury: 'The lander', venus: '20 t of ice', mars: 'The way home', jupiter: 'A ship with no crew', saturn: 'A ship with no crew', uranus: 'A ship with no crew', neptune: 'A ship with no crew' };

  function rehearsal(w, p) {
    const r = Math.cbrt((3 * w.volume) / 4 / Math.PI) * 2, heat = (Math.PI * r * r * (w.gasT - w.airT)) / 1e6;
    return [
      ['What it solves', `Not the missing balloon or reactor, but the gamble. An empty ship goes first, and has to be found floating before anyone leaves. The price is time: the crew arrives ${years(p.later)} later.${p.crew.trip.days > p.one.trip.days * 1.3 ? ` Part of that is a slower route, ${years(p.crew.trip.days)} instead of ${years(p.one.trip.days)}, because it’s the cheapest one by then.` : ''}`],
      ['Splitting the load', `Balloons get easier as they get smaller. One ship needs a balloon ${num(r)} m across and ${num(heat)} MW of heat. Four ships a quarter of the weight need ${num(r / Math.cbrt(4))} m and ${num(heat / 4 ** (2 / 3))} MW each. That’s ${Math.round((4 ** (1 / 3) - 1) * 100)}% more heat in all, but each piece is closer to something you could build, and losing one isn’t the end.`],
    ];
  }

  const WHY = {
    mercury: (w, p) => [
      ['What it solves', `Most of the fuel. The crew’s ship no longer has to stop an ${num(p.full)} t lander at Mercury, only a ${M.fleet.CABIN} t cabin. The lander is already waiting in orbit, so the crew’s ship shrinks from ${t(p.one.mass)} to ${t(p.crew.mass)}. Part of that is luck with dates: one big ship leaving in ${day(p.crew.trip.leave)} would weigh ${t(p.crew.whole)}. The rest, a factor of ${num(p.crew.whole / p.crew.mass)}, is the lander.`],
      ['Why it works', `Not because the lander goes first, but because it goes slowly. Sent ahead with ordinary engines, it would save nothing at all. An ion tug gets about seven times as much push from each kilogram of fuel, but takes ${years(p.supply.days)}.`],
      ['What it can’t do', `Fuel waiting at Mercury can’t help you stop there. To reach the tank you’d have to match its speed first, and that is the whole ${p.crew.burns.stop.dv.toFixed(1)} km/s. The crew must bring that much themselves.`],
      ['Is it real?', 'BepiColombo reached Mercury orbit in November 2026, using ion engines and nine planet flybys. This tug would need 1 MW of solar power, several times what the Space Station makes. That is the thing to build.']],
    mars: (w, p) => { const h = p.home; return [
      ['What it solves', `Coming home. A full rocket on Mars weighs ${t(h.full)}, and you can land about 20 t at a time. So land it empty and fill it there: ${t(h.oxygen)} of its ${t(h.fuel)} of propellant is oxygen, which can be made from the carbon dioxide in the air.`],
      ['Does it add up?', `Methane, empty tanks, a cabin and a 10 t oxygen plant come to ${t(h.land)}, so ${h.landers} cargo landers. The plant has ${years((p.crew.trip.leave - p.supply.arrive) / DAY)} to work before the crew leaves Earth, which means ${h.rate.toFixed(0)} kg an hour. NASA’s MOXIE, which made oxygen on Mars, was built for about 10 g an hour: this is roughly ${num(Math.round((h.rate * 100) / 50) * 50)} times bigger. If the tanks aren’t full, the crew stays on Earth.`],
      ['What it can’t do', 'The crew’s cabin can’t be split up, so somebody still has to learn to land 20 t in one piece. But the cargo landers get to practise first, with nobody aboard. NASA’s own Mars plan sends cargo ahead too.']]; },
    venus: (w, p) => { const per = (M.camp().ice * M.fleet.CABIN) / 5; return [
      ['What it solves', `Very little. Ice is a coolant that works today, and a whole lander full of it, ${M.fleet.CABIN} t, buys about ${num(per)} days. Staying a year would take ${Math.ceil(365 / per)} landers, one after another, and the next year the same again.`],
      ['What it can’t do', 'Ice left waiting on the ground melts, so supplies can’t be stockpiled there. They could float instead: about 50 km up, the pressure is like Earth’s at sea level. A cooler that runs hot is still what has to be invented.']]; },
    jupiter: (w, p) => [
      ['What it solves', `Nothing that matters. Fuel sent ahead can’t slow you down, because you’d pass it at tens of kilometres a second. Bringing more fuel instead doesn’t work either: halving the entry speed takes about ${num(w.entrySpeed / 2)} km/s of burning at the last moment, far beyond any chemical rocket.`],
      ['What it’s good for', `Finding out. A ship with no crew can test the heat shield in the real thing. The crew leaves only if it survives, and gets there ${years(p.later)} later.`]],
    saturn: rehearsal, uranus: rehearsal, neptune: rehearsal,
  };

  const icons = (n, kind) => `<span class="rockets ${kind}" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 120))}</span>`;
  function section(w, p, ahead) {
    const one = p.one, build = (b) => (b ? `${b.launches}` : 'never');
    const single = one.mass < 140 ? `For scale, a Saturn V lifted about 140 t. At ${t(one.mass)}, this ship could just about go up in one piece.` : `For scale, a Saturn V lifted about 140 t. This ship is ${t(one.mass)}, so it has to go up in pieces.`;
    const boil = one.build ? `At ${M.fleet.LIFT} t a launch and one a week, it takes ${one.build.launches} launches${one.build.days > 60 ? ` over ${years(one.build.days)}` : ''}${one.build.lost ? `, ${one.build.lost} of them just to replace fuel that boils away while it waits` : ''}. ` : '';
    const rows = [['Launches', build(one.build), `${p.launches ?? 'never'}`], ['Heaviest ship', t(one.mass), t(Math.max(p.crew.mass, p.supply.each))], ['Everything together', t(one.mass), t(p.total)], ['Supplies leave', '—', day(p.supply.leave)], ['Crew leaves', day(one.trip.leave), day(p.crew.trip.leave)], ['Crew arrives', day(one.trip.leave + one.trip.days * DAY), day(p.crew.trip.leave + p.crew.trip.days * DAY)]];
    return `<section class="fleet"><h2>Would more ships help?</h2>
      <h3>More launches: ${one.mass < 140 ? 'useful' : 'there’s no other way'}</h3><p>${single} ${boil}Splitting it up doesn’t make it any lighter. It just makes it possible.</p>
      <h3>Supplies sent ahead: ${SHORT[w.id].charAt(0).toLowerCase()}${SHORT[w.id].slice(1)}</h3>
      <table class="compare"><thead><tr><td></td><th scope="col"${ahead ? '' : ' class="on"'}>One ship</th><th scope="col"${ahead ? ' class="on"' : ''}>Supplies first</th></tr></thead><tbody>${rows.map(([a, b, c]) => `<tr><th scope="row">${a}</th><td>${b}</td><td>${c}</td></tr>`).join('')}</tbody></table>
      <p class="stack">One ship${icons(one.build?.launches ?? 120, 'crew')}</p><p class="stack">Supplies first${icons((p.supply.build?.launches ?? 0) * p.supply.count, 'cargo')}${icons(p.crew.build?.launches ?? 0, 'crew')}</p><p class="small">Each mark is one launch. Green ones carry supplies.</p>
      <button type="button" data-plan="${ahead ? 'one' : 'ahead'}">${ahead ? 'Plan it in one ship instead' : 'Plan it with supplies first'}</button>
      ${WHY[w.id](w, p).map(([a, x]) => `<h3>${a}</h3><p>${x}</p>`).join('')}
      <p class="small">Assumed: 100 t a launch, one a week, and 0.1% of the ship’s weight boiling away each day, which would take better tanks than today’s. At that rate no ship could ever grow past about ${t(100 / (1 - 0.999 ** 7))}: fuel would boil off as fast as it arrived.</p></section>`;
  }

  // The Moon, where one launch was enough
  function moon(leave, brake) {
    const mass = M.fleet.moonCargo(leave, brake), people = 4, daily = 10;
    return `<section class="fleet"><h2>Would more ships help?</h2><p>To visit, no. In 1969 one Saturn V carried everything, and this flight is the same kind of trip.</p><p>To stay, yes. A single 100 t launch with nobody aboard could put about ${num(mass)} t of supplies on the ground, because nothing has to come back. At ${daily} kg each a day of food, water and air, that keeps ${people} people going for about ${num((mass * 1000) / people / daily / 30.4)} months. And it can land first: if it doesn’t make it, nobody goes.</p><p class="small">Assumed: 2 km/s to land from orbit, ordinary engines, and nothing recycled.</p></section>`;
  }
  M.supply = { section, moon, SHORT, CARGO, day };
})(globalThis);
