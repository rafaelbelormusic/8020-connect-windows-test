// SCTP cause 12 is User-Initiated Abort (RFC 9260, section 3.3.10.12).
// Preserve the event; classify it separately from sample delivery/playout faults.
export function channelEvent(input) {
  const error=input?.error ?? input;
  const detail=typeof error==='string'?error:(error?.message ?? 'Audiokanalfehler');
  const cause=input?.cause ?? error?.sctpCauseCode;
  const explicitlyClosed=cause===12 || detail==='User-Initiated Abort, reason=Close called';
  return {kind:explicitlyClosed?'closed':'error',detail,cause};
}

// RTC close and signaling membership use different transports. Give peer-left
// time to arrive; only restart signaling if the closed peer is still a member.
export function controlChannelRecovery(isPresent,recover,{schedule=setTimeout,cancel=clearTimeout}={}) {
  let timer=null,disposed=false;
  return {
    closed(){
      if(disposed||timer!==null)return;
      timer=schedule(()=>{timer=null;if(!disposed&&isPresent())recover();},750);
    },
    dispose(){disposed=true;if(timer!==null)cancel(timer);timer=null;}
  };
}
