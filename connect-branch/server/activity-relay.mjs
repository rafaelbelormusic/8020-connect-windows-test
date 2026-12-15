import {cleanActivity} from '../public/activity-schema.js';
export class ActivityRelay {
 constructor({now=()=>Date.now()}={}){this.now=now;this.clients=new WeakMap();}
 accept(socket,value,{subject=()=>null}={}){
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value?.stream??'')||!Array.isArray(value.events)||value.events.length<1||value.events.length>16)return null;
  const now=this.now();let budget=this.clients.get(socket);if(!budget){budget={at:now,tokens:64};this.clients.set(socket,budget);}budget.tokens=Math.min(64,budget.tokens+Math.max(0,now-budget.at)*.016);budget.at=now;if(budget.tokens<value.events.length)return null;budget.tokens-=value.events.length;
  const events=value.events.map(row=>{const clean=cleanActivity(row);if(!clean)return null;const target=subject(row.subject);return{...clean,...(target?{subject:target}:{})};}).filter(Boolean);return events.length?{stream:value.stream,events,receivedAt:now}:null;
 }
}
