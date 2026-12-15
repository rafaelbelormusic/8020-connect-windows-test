// QA candidate, not a measured universal policy. RTCP remote-inbound timestamps
// identify fresh receiver reports (W3C webrtc-stats8.6). Do not count the same
// loss report repeatedly just because getStats is polled more often.
export class AdaptiveAudioRed {
  constructor(){this.phase='opus';this.history=new Map();this.changedAt=0;this.reason='initial';this.highDelay=0;this.changes=0;this.sentHistory=new Map();this.capacityBadSince=null;this.capacityLastAt=null;}
  snapshot(){return {phase:this.phase,reason:this.reason,changes:this.changes};}
  update(stats,now,{active=true,connected=true}={}){
    if(!active||!connected){this.history.clear();this.sentHistory.clear();this.capacityBadSince=null;this.capacityLastAt=null;return null;}
    if(!Number.isFinite(now)||this.phase==='rollback'||this.phase==='unavailable')return null;
    const rows=[...stats.values()],next=new Map();let lossTrigger=false,delayRise=false,fresh=false;
    let totalRate=0,audioRate=0,measured=0,packetOverheadRate=0,packetMeasured=0;const sends=new Map(),outbound=rows.filter(row=>row.type==='outbound-rtp'&&row.active!==false);
    for(const sent of outbound){
      if(!Number.isSafeInteger(sent.bytesSent)||sent.bytesSent<0)continue;
      const prior=this.sentHistory.get(sent.id);
      if(prior&&now>prior.at&&now-prior.at<=12000&&sent.bytesSent>=prior.bytes){
        const rate=8000*(sent.bytesSent-prior.bytes)/(now-prior.at);totalRate+=rate;
        if((sent.kind??sent.mediaType)==='audio')audioRate+=rate;measured++;
        // QA estimate only: 40 bytes per RTP/UDP/IP packet; actual overhead varies.
        if(Number.isSafeInteger(sent.packetsSent)&&Number.isSafeInteger(prior.packets)&&sent.packetsSent>=prior.packets){packetOverheadRate+=8000*40*(sent.packetsSent-prior.packets)/(now-prior.at);packetMeasured++;}
      }
      sends.set(sent.id,{bytes:sent.bytesSent,packets:sent.packetsSent,at:now});
    }
    this.sentHistory=sends;
    const transport=rows.find(row=>row.type==='transport'&&row.selectedCandidatePairId);
    const pair=transport?stats.get(transport.selectedCandidatePairId):rows.find(row=>row.type==='candidate-pair'&&row.nominated&&row.state==='succeeded');
    // When a bandwidth estimate exists, reserve headroom for an additional
    // complete audio copy as well as existing video. Unknown is not zero.
    const projectedRate=totalRate+(this.phase==='opus'?audioRate:0);
    const capacityKnown=Number.isFinite(pair?.availableOutgoingBitrate)&&pair.availableOutgoingBitrate>=0;
    const incompleteCapacity=capacityKnown&&measured<outbound.length;
    const constrained=measured>0&&capacityKnown&&pair.availableOutgoingBitrate<1.2*projectedRate;
    // RTCP receiver reports can arrive seconds apart. A continuously measured
    // capacity deficit is actionable without counting repeated RTCP polls.
    // Reset on missing data or a long observation gap; never infer congestion.
    const estimatedWireConstrained=capacityKnown&&measured>0&&packetMeasured===outbound.length&&pair.availableOutgoingBitrate<1.2*(totalRate+packetOverheadRate);
    if(this.phase==='red'&&(constrained||estimatedWireConstrained)&&!incompleteCapacity){
      if(this.capacityBadSince===null||this.capacityLastAt===null||now<=this.capacityLastAt||now-this.capacityLastAt>1500)this.capacityBadSince=now;
      this.capacityLastAt=now;
      if(now-this.changedAt>=3000&&now-this.capacityBadSince>=2000){this.phase='rollback';this.reason='sustained-capacity-deficit';this.changes++;return 'opus';}
    }else{this.capacityBadSince=null;this.capacityLastAt=null;}
    for(const report of rows){
      if(report.type!=='remote-inbound-rtp')continue;
      const sent=stats.get(report.localId),codec=sent&&stats.get(sent.codecId);
      if(sent?.type!=='outbound-rtp'||(sent.kind??sent.mediaType)!=='audio'||!/^audio\/(opus|red)$/i.test(codec?.mimeType??''))continue;
      const prior=this.history.get(report.id),timestamp=report.timestamp,rtt=report.roundTripTime,sentPackets=sent.packetsSent;
      if(!Number.isFinite(timestamp)||!Number.isFinite(rtt)||rtt<0||!Number.isSafeInteger(sentPackets)||sentPackets<0)continue;
      if(prior&&timestamp<=prior.timestamp){next.set(report.id,prior);continue;}
      fresh=true;
      const valid=prior&&sentPackets>=prior.sentPackets&&now>prior.at&&now-prior.at<=12000;
      const minimum=valid?Math.min(prior.minimum,rtt):rtt;
      const loss=report.fractionLost;
      const impaired=valid&&sentPackets-prior.sentPackets>=50&&Number.isFinite(loss)&&loss>=.03&&loss<=.20&&rtt-minimum<=.040;
      const streak=impaired?prior.streak+1:0,first=impaired&&prior.streak?prior.first:now;
      if(streak>=3&&now-first>=6000)lossTrigger=true;
      if(this.phase==='red'&&valid&&rtt-prior.minimum>=.100)delayRise=true;
      next.set(report.id,{timestamp,sentPackets,minimum,at:now,streak,first});
    }
    this.history=next;
    if(this.phase==='opus'&&lossTrigger&&!constrained&&!incompleteCapacity){this.phase='red';this.changedAt=now;this.reason='sustained-remote-loss';this.changes++;return 'red';}
    if(this.phase==='red'&&fresh&&now-this.changedAt>=15000){
      this.highDelay=delayRise||constrained?this.highDelay+1:0;
      if(this.highDelay>=3){this.phase='rollback';this.reason='delay-or-capacity-regression';this.changes++;return 'opus';}
    }
    return null;
  }
  unavailable(){this.phase='unavailable';this.reason='codec-preference-unavailable';}
}
