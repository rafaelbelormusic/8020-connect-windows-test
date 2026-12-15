// Visual peak hold/release only; never modifies audio samples or measured levels.
export class PeakMeter {
 constructor({holdMs=300,releaseDbPerSecond=24,floorDb=-60}={}){Object.assign(this,{holdMs,releaseDbPerSecond,floorDb});this.reset();}
 reset(){this.db=-Infinity;this.holdUntil=0;this.at=null;return 0;}
 update(peak,now){const db=Number.isFinite(peak)&&peak>0?Math.min(0,20*Math.log10(peak)):-Infinity;const previous=this.at??now;const released=Math.max(0,now-Math.max(previous,this.holdUntil));if(db>=this.db){this.db=db;this.holdUntil=now+this.holdMs;}else if(released)this.db=Math.max(db,this.db-released*this.releaseDbPerSecond/1000);this.at=now;return Math.max(0,Math.min(1,(this.db-this.floorDb)/-this.floorDb));}
}
