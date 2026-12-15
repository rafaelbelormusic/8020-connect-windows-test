const lifetimes=[60,120,250,500];
export function createMusicChannels(pc,attach,{noRetry=false,lifetime=60,reliable=false}={}){
 if(!lifetimes.includes(lifetime)||noRetry&&lifetime!==60||reliable&&(noRetry||lifetime!==60))throw new Error('Ungültige Audio-Nachrichtenfrist');
 attach(pc.createDataChannel('pcm-v3',reliable===true?{ordered:false}:noRetry===true?{ordered:false,maxRetransmits:0}:{ordered:false,maxPacketLifeTime:lifetime}));
 attach(pc.createDataChannel('control-v1',{ordered:true}));
}
// HD on a long route (150 ms one way) needs a longer message lifetime: with 250 ms a call on that route
// carried full HD with all tones after 1.2-1.3 s of start-up gaps (latency harness 4.12.2026, runs
// 47228148294, 47229841354); with 60 ms the playout ran empty for 3.5-6.2 s after a step to 150 ms
// (47209894654) and calls starting on that route were moved to Opus after 3 s (47205831731). Clients up to 0.2.81
// reject any PCM channel above 60 ms, and the mobile apps carry their own copy of these files. So a
// client announces in its signalling hello that it accepts the long lifetime, and the creating side
// uses 250 ms only for a peer that announced it; every other peer gets 60 ms as before.
export const LONG_PCM_LIFETIME=250;
export function pcmLifetimeFor(member,{override=60,noRetry=false,reliable=false}={}){
 if(override!==60||noRetry||reliable)return override;
 return member?.pcmLifetime===LONG_PCM_LIFETIME?LONG_PCM_LIFETIME:60;
}
// What this client announces it accepts (nothing in the explicit experiments, which accept one policy only).
export function pcmLifetimeHello({override=60,noRetry=false,reliable=false}={}){return override===60&&!noRetry&&!reliable?{pcmLifetime:LONG_PCM_LIFETIME}:{};}
export function musicChannelPolicy(channel,{allowNoRetry=false,lifetime=60,allowReliable=false,acceptLong=false}={}){
 if(channel.ordered!==false||!lifetimes.includes(lifetime)||allowNoRetry&&lifetime!==60||allowReliable&&(allowNoRetry||lifetime!==60))return null;
 if(allowReliable===true)return channel.maxPacketLifeTime===null&&channel.maxRetransmits===null?{ordered:false,lifetime:null,retries:null,mode:'reliable-test'}:null;
 const confirmed=Number.isInteger(channel.maxPacketLifeTime)&&channel.maxPacketLifeTime>=1&&(lifetime===60?channel.maxPacketLifeTime<=(acceptLong===true&&!allowNoRetry?LONG_PCM_LIFETIME:60):channel.maxPacketLifeTime===lifetime);
 if(confirmed&&channel.maxRetransmits==null)return{ordered:false,lifetime:channel.maxPacketLifeTime,retries:null,mode:'timed'};
 if(allowNoRetry===true&&channel.maxRetransmits===0&&channel.maxPacketLifeTime==null)return{ordered:false,lifetime:null,retries:0,mode:'no-retry'};
 return null;
}
