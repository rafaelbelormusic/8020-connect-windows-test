// One compact picture of the audio route for the session log ('audio-route', app.js logAudioRoute).
// Per microphone: direkt (raw track to the Opus sender), nativ-opus (Mac helper sends itself),
// graph (through the app's capture graph) and, for graph, every reason the direct way is closed.
// Per link: HD out or Opus, the HD wire format (f32, s16, opus) once negotiated, the Opus packet time.
export function sourceRoute({direct,pair,nativeOpus,native}={}){
 if(nativeOpus)return 'nativ-opus';
 if(direct)return pair?'direkt-paar':native?'direkt-nativ':'direkt';
 return 'graph';
}
export function audioRouteSummary({blitz=false,mode=null,autoLevel=false,sources=[],peers=[]}={}){
 return{blitz:blitz===true,mode,autoLevel:autoLevel===true,
  // the native Opus sender serves only native peers; browser guests still get the browser track: 'browser' names it
  src:sources.map(s=>{const route=sourceRoute(s);return{slot:s.slot,route,...(route==='nativ-opus'?{browser:sourceRoute({...s,nativeOpus:false})}:{}),...(s.program?{program:true}:{}),...(route==='graph'&&Array.isArray(s.why)&&s.why.length?{why:s.why.slice(0,6)}:{})};}),
  peers:peers.map(p=>({slot:p.slot,audio:p.hdOut?'hd':'opus',...(p.wire?{wire:p.wire}:{}),...(p.lossHold?{lossHold:true}:{}),...(Number.isFinite(p.ptime)?{ptime:p.ptime}:{})}))};
}
