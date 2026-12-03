// Runner load sampler for e2e.mjs: every 5 s one "LAST" line (CPU busy %, load average, top processes),
// plus a summary per phase, so a failing lane shows whether the runner VM was saturated at that moment.
import os from 'node:os';import {execFile} from 'node:child_process';
const snap=()=>os.cpus().reduce((a,c)=>{const t=c.times;a.idle+=t.idle;a.all+=t.user+t.nice+t.sys+t.idle+t.irq;return a;},{idle:0,all:0});
const top=()=>new Promise(r=>{if(process.platform==='win32')return r('');const args=process.platform==='darwin'?['-Ao','pcpu=,comm=','-r']:['-eo','pcpu=,comm=','--sort=-pcpu'];
 execFile('ps',args,{timeout:3000},(e,out)=>r(e?'':String(out).trim().split('\n').slice(0,4).map(l=>{const m=/^\s*([\d.]+)\s+(.*)$/.exec(l);return m?m[2].split('/').pop().slice(0,28)+' '+Math.round(+m[1])+'%':'';}).filter(Boolean).join(', ')));});
export function startLoad(say,ms=5000){let prev=snap(),phase='start';const S={};const cores=os.cpus().length;
 const iv=setInterval(async()=>{const now=snap(),busy=Math.round(100*(1-(now.idle-prev.idle)/Math.max(1,now.all-prev.all)));prev=now;const l1=os.loadavg()[0];
  (S[phase]??=[]).push(busy);say('LAST',phase,JSON.stringify({cpuBusy:busy,load1:+l1.toFixed(1),cores,top:await top()}));},ms);iv.unref?.();
 return {phase:p=>{phase=p;},stop:()=>clearInterval(iv),summary:()=>Object.fromEntries(Object.entries(S).map(([k,v])=>[k,{avg:Math.round(v.reduce((a,b)=>a+b,0)/v.length),max:Math.max(...v),n:v.length}])),cores};}
