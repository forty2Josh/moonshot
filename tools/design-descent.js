// Search for the powered-descent start point and duration that use the least fuel.
import '../src/load.js';
const M=globalThis.Moonshot,L=M.lander,flat={height:()=>0,slope:()=>0,flattest:s=>s};
const fly=(t,o,dt=.1)=>{const l=L.create(t,o);let sat=0,gate;while(!l.landed&&l.t<1500){const p=l.phase;L.step(l,dt);if(l.phase==='braking'&&l.want.throttle>1)sat+=dt;if(p==='braking'&&l.phase!=='braking')gate={s:l.s,h:l.h,vs:l.vs,vh:l.vh,t:l.t}}return{l,sat,gate}};
const out=[];for(let tgo=420;tgo<=640;tgo+=10)for(let range=300e3;range<=600e3;range+=10e3){const r=fly(flat,{tgo,range},.5);if(r.l.landed?.safe&&r.gate&&Math.abs(r.gate.vs-150)<60&&r.sat<30)out.push({tgo,range,fuel:r.l.landed.fuel,sat:r.sat,t:r.l.t,g:r.gate})}
out.sort((a,b)=>b.fuel-a.fuel);console.log(out.length,'feasible');for(const o of out.slice(0,8))console.log(o.tgo,o.range,o.fuel.toFixed(0),'sat',o.sat,'time',o.t.toFixed(0),Object.entries(o.g).map(([k,v])=>k+' '+v.toFixed(0)).join(' '));
if(out[0]){let ok=0,why={},fuel=[];const N=150;for(let i=0;i<N;i++){const {l}=fly(M.createTerrain(i+1),out[0]);if(l.landed?.safe){ok++;fuel.push(l.landed.fuel)}else (why[l.landed?l.landed.faults.join('; '):`no landing ${l.phase} s${l.s.toFixed(0)} h${l.h.toFixed(0)}`]=1)}console.log('safe',ok,'of',N,'fuel min',Math.min(...fuel).toFixed(0));console.log(Object.keys(why).slice(0,14).join('\n'))}
