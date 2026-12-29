#!/usr/bin/env node
// Fly a whole mission in the terminal: npm run fly -- [ISO date] [terrain seed]
import M from '../src/load.js';
const [, , when, seed] = process.argv;
const epoch = (when ? Date.parse(when) : Date.now()) / 1000;
if (!Number.isFinite(epoch) || Math.abs(epoch) > 4e9) { console.error('usage: npm run fly -- [ISO date] [terrain seed]'); process.exit(1); }
const m = M.createMission(epoch, seed ? Number(seed) : undefined);
if (!m.ok) { console.error('No free-return path found for that date.'); process.exit(1); }
const log = (t, s) => console.log(`${M.formatGet(t)}  ${s}`);
console.log(`Leaving ${new Date(epoch * 1000).toUTCString()}\nMoon on arrival: ${m.phase.name}, ${Math.round(m.distance).toLocaleString('en-US')} km away\n`);
log(0, `Leave Earth orbit: +${m.plan.tliDv.toFixed(3)} km/s (${m.plan.tries.length} trial paths flown to find it)`);
log(m.tLoi, `${m.plan.perilune.alt.toFixed(1)} km above the far side. Brake into orbit: -${m.plan.loiDv.toFixed(3)} km/s`);
console.log(`            (or do nothing, and reach Earth at ${M.formatGet(m.tHome)}, ${m.plan.home.alt.toFixed(0)} km up)`);
log(m.tDoi, `Lower the orbit to 15 km: -${(m.doiDv * 1000).toFixed(0)} m/s`);
log(m.tPdi, `Start powered descent at ${m.vPdi.toFixed(0)} m/s. Sun ${m.site.sun.toFixed(0)}° up at the site${m.site.dark ? ' (landing by Earthlight)' : ''}`);
const l = m.newLander();
let phase = l.phase;
while (!l.landed && l.t < 1500) {
  M.lander.step(l, 0.05);
  if (l.phase !== phase) { phase = l.phase; log(m.tPdi + l.t, `${phase === 'approach' ? 'Approach' : 'Final descent'}: ${M.lander.above(l).toFixed(0)} m up, ${l.vs.toFixed(0)} m/s forward, ${(-l.vh).toFixed(0)} m/s down`); }
}
const r = l.landed;
if (!r) { console.log('Never reached the ground.'); process.exit(1); }
log(m.tPdi + l.t, `${r.safe ? 'Landed' : 'Crashed'} at ${r.down.toFixed(1)} m/s on a ${Math.abs(r.slope).toFixed(1)}° slope, ${Math.abs(r.s).toFixed(0)} m from the target point`);
console.log(r.safe ? `            ${r.fuel.toFixed(0)} kg of fuel left, enough to hover for ${r.hover.toFixed(0)} s` : `            ${r.faults.join('; ')}`);
process.exit(r.safe ? 0 : 1);
