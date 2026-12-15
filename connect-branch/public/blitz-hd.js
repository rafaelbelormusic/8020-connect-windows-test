// Blitz prefers the fast HD way (6.12.2026, latenz-hd-weg). Decision only; switch localStorage 8020-blitz-hd = 1,
// default off. Measured (connect-probe/latenz-hd-weg-2026-12-06.md): the HD way (data channel into the own playback
// worklet) is ~80 ms shorter round trip than Opus over RTP, Blitz on RTP saves only 10-15 ms. So with Blitz a link
// should carry HD (or the Opus-over-data-channel wire, pcm-opus.js) wherever it can, and fall back where it cannot.
//
// Rules, in this order:
//  1. Off unless the switch is on and Blitz (audioPriority) is on.
//  2. The group tiers win (group-tier.js): from 3 guests on (tier > 0) or above maxGuests nothing is pushed to HD.
//  3. Per link: the receiver must be able to (HD channel open, `capable`), the route short enough (rtt < maxRttMs,
//     hd-degrade.js starts at 150), no local overload (hd-overload.js), no degradation of that link (hd-degrade.js,
//     auto-opus.js), and enough upload: the PCM sender queue must not back up (backlogShare < maxBacklogShare).
//     availableOutgoingBitrate is not used: it is an estimate per peer connection and low while little is sent.
//  4. A link that fell back (any of 3 failing while in HD) stays on Opus for a quiet phase: quietMs without any new
//     fault. Only then one new try. This differs on purpose from auto-opus.js ("once per person, never back"): there the
//     user's HD mode failed; here HD is only a preference of Blitz, and Opus remains a correct state.
export const BLITZ_HD_DEFAULTS=Object.freeze({maxGuests:2,maxRttMs:100,maxBacklogShare:.02,quietMs:120000});
export class BlitzHdPreference{
 constructor({now=()=>performance.now(),...options}={}){Object.assign(this,BLITZ_HD_DEFAULTS,options,{now});this.links=new Map();}
 reset(){this.links.clear();}
 // links: [{id, capable, rtt, overload, degraded, backlogShare, hd (link carries HD now)}]
 // Returns Map id -> {want:'hd'|'opus', why} ; why names the deciding rule.
 decide({enabled=false,blitz=false,guests=0,tier=0,links=[]}={}){
  const now=this.now(),out=new Map(),seen=new Set();
  for(const link of links.slice(0,16)){
   if(typeof link?.id!=='string')continue;seen.add(link.id);
   let s=this.links.get(link.id);if(!s){s={quietSince:null,fallbacks:0};this.links.set(link.id,s);}
   const set=(want,why)=>out.set(link.id,{want,why});
   if(!enabled||!blitz){set('opus',enabled?'blitz-aus':'schalter-aus');continue;}
   if(tier>0||guests>this.maxGuests){set('opus','gruppe');continue;}
   const fault=link.overload===true?'ueberlast':link.degraded===true?'abbau':!(Number.isFinite(link.backlogShare)?link.backlogShare<this.maxBacklogShare:true)?'upload':null;
   if(fault){if(link.hd===true)s.fallbacks++;s.quietSince=now;set('opus',fault);continue;}
   if(s.quietSince!==null&&now-s.quietSince<this.quietMs){set('opus','ruhephase');continue;}
   if(link.capable!==true){set('opus','nicht-faehig');continue;}
   if(!Number.isFinite(link.rtt)||link.rtt>=this.maxRttMs){set('opus','rtt');continue;}
   s.quietSince=null;set('hd',s.fallbacks?'neuer-versuch':'schnell');
  }
  for(const id of this.links.keys())if(!seen.has(id))this.links.delete(id);
  return out;
 }
}
export const blitzHdEnabled=(storage=globalThis.localStorage)=>{try{return storage?.getItem('8020-blitz-hd')==='1';}catch{return false;}};
