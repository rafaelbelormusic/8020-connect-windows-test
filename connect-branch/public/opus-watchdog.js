// QA-only evidence gate. A sender heartbeat must be fresh and advancing while
// an independently sampled receiver counter remains unchanged throughout.
export class OpusCounterWatchdog {
 constructor({now=()=>performance.now(),recover,thresholdMs=15000}={}){this.now=now;this.recover=recover;this.thresholdMs=thresholdMs;this.state=null;}
 observe({active,connected,controlOpen,sourceEligible,sent,received,senderAgeMs}){
  const now=this.now(),valid=active&&connected&&controlOpen&&sourceEligible&&Number.isFinite(now)&&Number.isSafeInteger(sent)&&sent>=0&&Number.isSafeInteger(received)&&received>=0&&Number.isFinite(senderAgeMs)&&senderAgeMs>=0&&senderAgeMs<=8000;
  if(!valid){this.state=null;return false;}
  let s=this.state;if(!s||now<s.at||now-s.at>8000||sent<s.sent||received<s.received){this.state={at:now,since:now,sent,received,originSent:sent,attempts:0,lastAttempt:-Infinity};return false;}
  if(received>s.received){s.since=now;s.originSent=sent;s.attempts=0;s.lastAttempt=-Infinity;}
  s.at=now;s.sent=sent;s.received=received;
  if(s.attempts<3&&now-s.lastAttempt>=36000&&now-s.since>=this.thresholdMs&&sent-s.originSent>=50){const sentRequest=this.recover()===true;if(sentRequest){s.attempts++;s.lastAttempt=now;}return sentRequest;}
  return false;
 }
}
