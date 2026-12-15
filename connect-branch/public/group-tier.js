// Many guests in one room (Free up to 5, Pro up to 7). The media run peer to peer: every
// participant encodes and sends its picture and its sound to every other one. Cloud measurement
// 6.12.2026 (4 vCPU runners, VP8 in software, 720p25 camera, HD sound; gaestegrenze-2026-12-06.md):
//  - 1–3 guests fine; from 4 guests one guest freezes in every run, from 5 two to three, at 7 the
//    picture is unusable. Cause: N encoders per participant (CPU 99–100 % from 4 guests) and N
//    uplink streams of ≈ 5.4 Mbit/s each (video 2.3 + HD 3.1).
//  - Crown on the host camera (guests send their picture to the host only): guest CPU 16–35 %
//    independent of N; with Opus as well the guest uplink fell to 4.7 Mbit/s at 7 guests.
//    Then only the host picture limits: 7 × 720p in software is about twice what the host manages.
// So, automatically and per link, from 3 guests on:
//  1. guest → guest picture small (GUEST_PREVIEW); guest → host stays full;
//  2. guest ↔ guest sound Opus; HD stays between the host and each guest;
//  3. the host camera to each guest in steps (HOST_STEPS).
// 1–2 guests: no tier, nothing is written, everything exactly as before.
//
// The steps never thin the bits below a floor: MIN_BITS_PER_PIXEL. Measured reference: 720p25 at
// ≈ 2.3 Mbit/s is 0.10 bit per pixel and frame and looked clean. Each step keeps ≥ 0.08 (at least
// 80 % of that density); for fewer bits the size and the frame rate go down first. A smaller
// picture enlarged on screen looks soft, a starved one looks blocky; soft is the lesser evil.
// Host encoder budget, software (VP8 in Chrome, no hardware): today's 3 × 720p25 = 69 Mpx/s ran at
// ≈ 80 % of 4 vCPU, 4 × 720p25 = 92 Mpx/s at 99 % with freezes. Every software step stays at or
// under ≈ 66 Mpx/s in total (3 × 720p24 = 66, 5 × 540p24 = 62, 7 × 360p24 = 39).
// Re-measured with this code 6.12.2026: 5 guests put the host at 56–96 % (median) with 24 fps and with 20 fps alike, so the
// spread is the runner, not the frame rate: the step keeps 24 fps.
// Hardware H.264 (Mac app, VideoToolbox; video-h264.js) is not short of CPU: one step larger, the
// limit is the uplink (7 × 540p24 ≈ 7 Mbit/s). The hardware column is not yet measured.
// A screen share is not stepped (text needs its pixels; a mostly still picture costs little), an
// HQ wish of one receiver and the weak-link steps of link-adapt.js win over the tier.
export const MIN_BITS_PER_PIXEL=.08;
// Long side, frame cap, bitrate cap of the host camera to each guest; index = tier.
export const HOST_STEPS=[
 null,
 {guests:3,software:{long:1280,fps:24,maxBitrate:1_800_000},hardware:{long:1280,fps:30,maxBitrate:2_300_000}},
 {guests:4,software:{long:960,fps:24,maxBitrate:1_000_000},hardware:{long:1280,fps:24,maxBitrate:1_800_000}},
 {guests:6,software:{long:640,fps:24,maxBitrate:450_000},hardware:{long:960,fps:24,maxBitrate:1_000_000}},
 // 8+ guests (rooms above 8 seats, ROOM_MAX_SEATS; cloud measurement 6.12.2026, gaestegrenze-hoch-2026-12-06.md): with 10
 // guests the software host sat at 100 % CPU, mostly decoding 10 full 720p25 guest pictures, and sent its own 360p at 3–21 fps.
 // So from 8 guests the host sends 360p15 (13 × 640×360×15 = 45 Mpx/s) and the guests send it 360p20 (GUEST_TO_HOST).
 {guests:8,software:{long:640,fps:15,maxBitrate:300_000},hardware:{long:640,fps:24,maxBitrate:450_000}}];
// Guest camera to another guest from tier 1 on: a preview tile, 360p15 at 0.3 Mbit/s (0.087 bit/pixel).
export const GUEST_PREVIEW={long:640,fps:15,maxBitrate:300_000};
// From tier 4 (8+ guests) the previews among guests shrink (12 decodes of 270p10 instead of 360p15) and the guest picture to the
// host is capped: the host shows 8+ tiles, a 360p tile fills a grid cell, and 13 × 360p20 decodes stay at 60 Mpx/s.
export const GUEST_PREVIEW_MANY={long:480,fps:10,maxBitrate:110_000},GUEST_TO_HOST={long:640,fps:20,maxBitrate:400_000},MANY_TIER=4;
// Bits per pixel and frame of a 16:9 picture with this long side, frame rate and bitrate.
export function bitsPerPixel({long,fps,maxBitrate}){const short=Math.round(long*9/16);return maxBitrate/(long*short*fps);}
export function tierFor(guests){
 if(!Number.isInteger(guests)||guests<HOST_STEPS[1].guests)return 0;
 let tier=0;for(let i=1;i<HOST_STEPS.length;i++)if(guests>=HOST_STEPS[i].guests)tier=i;return tier;
}
// More guests tighten at once (the load arrives with them). Fewer guests relax only after the count
// stayed low for holdMs: a guest whose page reloads, or a peer that is rebuilt (removed and created
// again), must not switch the whole room back and forth.
export class GroupTier{
 constructor({now=()=>performance.now(),holdMs=20000}={}){this.now=now;this.holdMs=holdMs;this.tier=0;this.guests=0;this.lowSince=null;}
 reset(){const from=this.tier;this.tier=0;this.guests=0;this.lowSince=null;return from?{tier:0,from,guests:0,reason:'left'}:null;}
 // guests: guests in the room now (this client included when it is a guest). Returns the change or null.
 update(guests){
  if(!Number.isInteger(guests)||guests<0)return null;
  this.guests=guests;const target=tierFor(guests),now=this.now();
  if(target>this.tier){this.lowSince=null;return this.set(target,'more-guests');}
  if(target===this.tier){this.lowSince=null;return null;}
  this.lowSince??=now;
  return now-this.lowSince>=this.holdMs?this.set(target,'fewer-guests'):null;
 }
 set(tier,reason){const from=this.tier;this.tier=tier;this.lowSince=null;return{tier,from,guests:this.guests,reason};}
}
// Video limit of one sender to one peer: {long,fps,maxBitrate} or null (no limit from the tier).
// self/peer: the roles of this client and of the receiving peer.
export function groupVideoLimit(tier,{self,peer,hardware=false}={}){
 if(Number.isInteger(tier)&&tier>=MANY_TIER&&self==='guest'&&peer==='host')return{...GUEST_TO_HOST};
 if(!Number.isInteger(tier)||tier<=0||peer!=='guest')return null;
 const step=HOST_STEPS[Math.min(tier,HOST_STEPS.length-1)];
 if(self==='host')return{...step[hardware?'hardware':'software']};
 if(self==='guest')return{...(tier>=MANY_TIER?GUEST_PREVIEW_MANY:GUEST_PREVIEW)};
 return null;
}
// True: this link carries Opus instead of HD: guest to guest from tier 1 on, and from tier 4 (8+ guests) every link,
// host to guest included. HD costs ≈ 3.1 Mbit/s per guest and direction (gaestegrenze-hoch-2026-12-06.md): 13 guests
// were 48 Mbit/s host upload, more than most homes have (VDSL 100: 40), and one guest heard no HD for 55 s; Opus is
// ≈ 0.2 Mbit/s per guest. The rule is the guest count alone: availableOutgoingBitrate is an estimate per peer
// connection, low while little is sent, and says nothing about the sum of the host's upload. 1–7 guests: unchanged.
export const groupOpusLink=(tier,{self,peer}={})=>Number.isInteger(tier)&&tier>0&&(self==='guest'&&peer==='guest'||tier>=MANY_TIER&&(self==='host'&&peer==='guest'||self==='guest'&&peer==='host'));
// One line for the status strip while a tier holds (no silent downscaling).
export function groupTierText(tier,{role,guests,long}={}){
 if(!Number.isInteger(tier)||tier<=0)return '';
 const count=Number.isInteger(guests)&&guests>0?' ('+guests+')':'';
 if(role==='host'){const p=Number.isFinite(long)&&long>0?Math.round(long*9/16)+'p':'kleiner';return 'Viele Gäste'+count+': Dein Kamerabild geht mit höchstens '+p+' an jeden Gast. Gäste sehen sich gegenseitig klein, '+(tier>=MANY_TIER?'Ton mit allen Gästen über Opus (HD bräuchte ≈ 3 Mbit/s Upload je Gast). Die Gäste senden dir ihr Bild mit 360p.':'HD-Ton nur zwischen dir und jedem Gast.');}
 return 'Viele Gäste'+count+': Die anderen Gäste siehst du klein und hörst sie über Opus. '+(tier>=MANY_TIER?'Auch der Ton mit dem Gastgeber läuft über Opus. Dein Bild geht mit 360p zum Gastgeber.':'Ton zum Gastgeber bleibt HD.');
}
