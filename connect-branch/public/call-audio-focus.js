// Optional platform hint, not permission to bypass OS background restrictions.
export class CallAudioFocus {
 constructor(navigator=globalThis.navigator){this.navigator=navigator;this.owned=false;}
 activate(){const session=this.navigator?.audioSession;if(!session)return false;try{if(!this.owned){this.previous=session.type;session.type='play-and-record';this.owned=session.type==='play-and-record';}return this.owned;}catch{return false;}}
 release(){const session=this.navigator?.audioSession;if(this.owned&&session?.type==='play-and-record')try{session.type=this.previous;}catch{}this.owned=false;}
}
