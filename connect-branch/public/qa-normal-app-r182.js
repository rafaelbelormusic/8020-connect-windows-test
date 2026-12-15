import {configureAudioRedundancy,preferOrdinaryAudio,audioRedundancyDescription} from './audio-redundancy.js';
import {AdaptiveAudioRed} from './adaptive-audio-red.js';
import {observeQAIce} from './qa-ice-diagnostics.js';
const qaOpusRed=new URLSearchParams(location.search).get('qa-opus-red')==='1';
const qaAdaptiveRed=!qaOpusRed&&new URLSearchParams(location.search).get('qa-adaptive-red')==='1';
import{directProbeConfig}from'./qa-direct-config-r155.js';
import{qaStorage}from'./qa-normal-route-r182.js';
import{mountNormalRouteQA}from'./qa-normal-ui-r182.js';
if(!location.pathname.endsWith('/qa-normal-audio-r182.html'))throw Error('Nur eigene Prüfansicht');
const qaMobile=new URLSearchParams(location.search).get('qa-mobile')==='1';
const qaProxyPort=new URLSearchParams(location.search).get('turn-proxy'),qaWeak=new URLSearchParams(location.search).get('qa-weak')==='1';
const qaRelay=new URLSearchParams(location.search).get('qa-relay')==='1',qaSteady=qaWeak||new URLSearchParams(location.search).get('qa-steady')==='1';
const qaLossless=qaSteady&&new URLSearchParams(location.search).get('qa-hd')==='1';
const qaLocalStorage=qaStorage(window.localStorage,'8020-qa-r182-'),qaSessionStorage=qaStorage(window.sessionStorage,'8020-qa-r182-');
import {diagnosticDevices} from './device-diagnostics.js';
import {mountGuestControlLock} from './guest-control-lock.js';
import {mobileAudioDevices,mobileAudioId,singleAudioChoice} from './mobile-audio-devices.js';
import {BugArchive} from './bug-archive.js';
import {SessionActivity,annotateActivityTimeline,mergeRecoveredActivity,bugContext} from './session-activity.js';
import {observeActivityControls} from './activity-controls.js';
import {mountBugReport} from './bug-report.js';
import {audioRoutingSnapshot} from './audio-routing-snapshot.js';
import {outputDeviceLabel} from './output-targets.js';
import {mountHostPasswordEntry} from './host-password-entry.js';
import {videoLinkReport} from './video-link.js';
import {audioReportExport,mountAudioReportMenu} from './audio-report-export.js';
import {recordingStop} from './recording-stop.js';
import {mountAppUpdates} from './app-updates-ui.js';
import {permissionSourceSelection,permissionSourcesReady} from './permission-source-recovery.js';
import {finishHostEnded,consumeHostEndedNotice,showHostEndedPrompt} from './host-ended.js';
import {setCompatibleLocalDescription} from './bundled-extmaps.js';
import {reconcileRestoredStage} from './restored-stage.js';
import {VideoSourceRemoval} from './video-source-removal.js';
import {recoverableNegotiationFailure} from './negotiation-failure.js';
import {ScreenSenders} from './screen-senders.js';
import {screenMenuSources,availableScreenMenuRows} from './screen-menu-sources.js';
import {joinRequirementMessage,isJoinRequirementMessage,showJoinRequirementPrompt} from './join-requirements.js';
import {mountMobileCallBar} from './mobile-call-bar.js';
import {OwnedWaitingConnection,mountOwnedWaiting} from './owned-waiting.js';
import {mountRoomCopy,publicRoomLink} from './room-invitation-controls.js';
import {policyWriter} from './policy-writer.js';
import {settingLabel} from './setting-option.js';
import {AudioPriority,mountAudioPrioritySetting} from './audio-priority.js';
import {mountStartWindowFit} from './start-window-fit.js';
import {mountScreenSourcePicker,mountBrowserScreenReload} from './screen-source-picker.js';
import {mountWaitingSoundSetting} from './waiting-sound-setting.js';
import {decorateVolumeFader} from './volume-fader.js';
import {mountVideoControlOverlays} from './video-control-overlay.js';
import {PeerMediaRequests} from './peer-media-requests.js';
import {ParticipantControlRequests} from './participant-control-requests.js';
import {ParticipantRemoval} from './participant-removal.js';
import {ChatUnread} from './chat-unread.js';
import {mountOrientationReset} from './orientation-reset.js';
import {isMobileClient} from './client-platform.js';
import {fillChannelOptions,parseChannelSelection} from './channel-selection.js';
import {ScreenMemory} from './screen-memory.js';
import {stageShows} from './guest-stage.js';
import {nativeAudioInputs,nativeInputFor,inputDeviceId,inputSourceKey,captureSelection,captureAudioInput} from './native-audio-input.js';
import {mountSourceOverview} from './source-overview.js';
import {captureCamera} from './camera-capture.js';
import {ExtraScreens} from './extra-screens.js';
import {mountCallMenus} from './call-menus.js';
import {GuestSetup,deviceSetupReadiness} from './guest-setup.js';
import {ExtraCameras} from './extra-cameras.js';
import {ScreenPreview} from './screen-preview.js';
import {RoomBookmarks} from './room-bookmarks.js';
import {mountSavedRoomSettings} from './saved-room-settings.js';
import {reconcilePeerMembership,sameMediaPage} from './peer-membership.js';
import {SavedRooms,mountSavedRooms} from './saved-rooms.js';
import {PictureInPicture} from './picture-in-picture.js';
import {readPreferences,writePreferences} from './device-preferences.js';
import {setControlIcon} from './control-icons.js';
import {mountRoomChat} from './room-chat.js';
import {VideoFullscreen} from './video-fullscreen.js';
import {mountGuestVideoControls} from './guest-video-controls.js';
import {RecordingHistoryLifecycle,mountRoomRecordingHistory} from './recording-history.js';
import {mountRecordingFolder} from './recording-folder.js';
import {renderRecordingToggle} from './recording-toggle.js';
import {SpeechOutput} from './peak-guard.js';
import {recordingContainer,recordingPickerType} from './recording-format.js';
import {configureVideoCodec} from './video-codecs.js';
import {videoSendSnapshot,videoSendLabel} from './video-stats.js';
import {requestCameraFormat as normalCameraFormat} from './camera-format.js';
const qaEncoderOnly=new URLSearchParams(location.search).get('qa-encoder-only')==='1';
async function requestCameraFormat(track,options){if(!qaEncoderOnly)return normalCameraFormat(track,options);await track.applyConstraints({width:{exact:1920},height:{exact:1080},frameRate:{ideal:30}});return{actual:track.getSettings(),warning:''};}
import {requestMediaStream} from './media-request.js';
import {observeGuestPolicy} from './policy-observer.js';
import {mountLatencyIndicator} from './latency-indicator.js';
import {mountSessionWorkspace} from './session-workspace.js';
import {mountRecordingSave} from './recording-save.js';
import {mountRoomNameEditor} from './room-name-editor.js';
import {RecordingAccess} from './recording-access.js';
import {NativeRecordingSink} from './native-recording-sink.js';
import {BrowserRecordingSink} from './browser-recording-sink.js';
import {SessionRecorder} from './session-recorder.js';
import {GuestPolicy,presentationAllowed} from './room-policy.js';
import {mountPolicyUI} from './room-policy-ui.js';
import {VideoLayout} from './video-layout.js';
import {ArrivalSound,mountWaitingRoom} from './waiting-room.js';
import {parseRoomTarget} from './room-target.js';
import {normalizeRoomName} from './room-name.js';
import {invitationAction,copyBrowserText} from './invitation.js';
import {mountRoomEntry} from './room-entry.js';
import {mountDeviceCheck} from './device-check-ui.js';
import {RepairTransport} from './pcm-repair.js';
import {PeerRecovery} from './peer-recovery.js';
import {MediaRecovery} from './media-recovery.js';
import {SourceSwitch} from './source-switch.js';
import {RoomActions,roomActionStatus} from './room-actions.js';
import {PCMSendMetrics,pcmSendLabel} from './pcm-send-metrics.js';
import {AudioTimeline} from './audio-timeline.js';
import {AudioTimelineJournal} from './audio-timeline-journal.js';
import {audioDiagnosticReport} from './audio-diagnostic-report.js';
import {SpeechMetrics,speechQualityLabel} from './speech-metrics.js';
import {captureClockLabel} from './capture-clock.js';
import {RemoteMix,sourceCatalog} from './remote-mix.js';
import {AccessRequest} from './access-request.js';
import {RoomConfig} from './room-config.js';
import {updatePeerIce} from './ice-config.js';
import {iceRoute,iceRouteLabel,iceCandidateSummary,countSignaledCandidate} from './ice-route.js';
import {MediaScope,captureEnded,closeMediaTasks} from './media-scope.js';
import {SignalingSession} from './signaling-session.js';
import {RoomHealth,roomStatus,peerMediaHealth} from './room-health.js';
import {SpeechSources,updateSpeechStream} from './speech-sources.js';
import {SourceProtocol,RevisionReceiver,audioState} from './realtime-audio.js';
import {createMusicChannels,musicChannelPolicy} from './audio-channels.js';
import {PlayoutMetrics} from './playout-metrics.js';
import {createCaptureGraph} from './capture-graph.js';
import {AudioModeController,configureAudioMode,audioModes} from './audio-mode.js';
import {SessionAudioMode,participantAudioMode} from './session-audio-mode.js';
import {ScreenControl,normalizedPoint} from './screen-control.js';
import {preserveVideoResolution,readVideoDescription,resolutionLabel,replaceVideoSource,RemoteVideoRegistry} from './qa-video-policy-r192.js';
import {channelEvent,controlChannelRecovery} from './channel-lifecycle.js';
import {ChannelProbe} from './channel-probe.js';
import { encodePCM } from './pcm.js';
import { pcmQueueBudget } from './transport-budget.js';
import { ChannelBridge } from './channel-bridge.js';
import {OutputActivation} from './output-activation.js';
import { AudioSession } from './audio-session.js';
import * as endpointConfig from './service-config.js';
const serviceOrigin = endpointConfig.SERVICE_ORIGIN ?? location.origin;
const invitationOrigin=endpointConfig.INVITATION_ORIGIN??serviceOrigin,appHome=endpointConfig.APP_HOME??'/';
const savedRooms = new SavedRooms(qaLocalStorage,serviceOrigin);let savedRoomsUI;
const serviceURL = path => new URL(path, serviceOrigin).href;
const audio = new AudioSession();
let audioOutput=null,latencyIndicator=null,sessionActivity=null;
const channelBridge = new URLSearchParams(location.search).get('audio-worker') === '0' ? null : new ChannelBridge({
  packetDetails:new URLSearchParams(location.search).get('audio-report')==='1',
  allowChannelTransfer:new URLSearchParams(location.search).get('audio-channel-main')!=='1',
  onFailure:error=>{
    captureClocks=[];rawCaptureDelay=0;
    for(const source of sources.values())if(source.captureInWorker){source.capture.port.postMessage({unbind:true});source.captureInWorker=false;source.revisionBase=++graphRevision*1048576;publishSource(source.id,mode==='lossless'&&!source.muted);}
    notice('Audio-Hintergrundprozess beendet. Die Raumverbindung wird neu aufgebaut.'+(testMode?' Diagnose: '+error.message+' (Zeile '+error.line+').':''));
    if (session && !closed) connection?.restart('Audio transport restart');
  },
  onSource: data => { for(const p of peers.values()) if(!p.background && p.pcm?.readyState==='open') p.pcm.send(data); },
  onCapture: ({packet,budget}) => {
    for(const p of peers.values()) if(!p.background && p.pcm?.readyState==='open') {
      p.peakBuffered=Math.max(p.peakBuffered,p.pcm.bufferedAmount);
      p.protocol?.progress(packet);
      if(p.pcm.bufferedAmount>budget) { p.skipped++;p.sendMetrics?.record(packet,'backlog'); recordBacklog(p); continue; }
      p.pcm.send(packet,budget);
    }
  },
  onCaptureStats: value => { if(value.error) { recordIssue('capture-error'); return; } captureStatsAt=performance.now();captureExpiredRanges=value.expiredRanges??[];captureClocks=value.clocks??[];$('metrics').dataset.captureEvents=JSON.stringify(value.events??[]);$('metrics').dataset.captureSnapshot=JSON.stringify(value);rawCaptureDelay=value.rawMaxDelay??0;workerCaptureExpiredPackets=value.expiredPackets??0;workerCaptureExpiredMs=value.expiredMs??0; showMetrics(); }
});
const $ = id => document.getElementById(id);
const testMode = (['127.0.0.1','localhost'].includes(location.hostname)||location.hostname.endsWith('.trycloudflare.com'))&&new URLSearchParams(location.search).get('test') === '1';
if(testMode)document.title='80/20 Connect · PRÜFUNG';
const preferTestRecordingH264=testMode&&new URLSearchParams(location.search).get('record-codec')==='h264';
const preferredTestVideoCodec=testMode&&new URLSearchParams(location.search).get('video-codec')==='h264'?'video/H264':null;
const repairExperiment=testMode&&new URLSearchParams(location.search).get('pcm-repair')==='1';
const noRetry=testMode&&new URLSearchParams(location.search).get('pcm-no-retry')==='1';
const requestedLifetime=Number(new URLSearchParams(location.search).get('pcm-lifetime')??60);
const lifetime=testMode&&!noRetry&&[120,250,500].includes(requestedLifetime)?requestedLifetime:60;
const smallPackets=testMode&&new URLSearchParams(location.search).get('pcm-small-packets')==='1';
let session, connection, configLoader, context, config, closed = false, cameraStream, cameraSelectionId=null, screenStream, mode = 'lossless', cameraChanging=false, cameraSerial=0, pendingCamera=null, cameraOwned=null, pendingCameraOwned=null, screenOwned=null, pendingScreenOwned=null, screenSerial=0, screenChanging=false, screenPaused=false, screenHistory=[], ending=null, cleanupReport=null;
let peers = new Map(), sources = new Map(), players = new Map(), issues = 0, packets = 0, waitingOutput = 0, prerollDiscarded=0;
const guestPolicy=new GuestPolicy();const guestSetup=new GuestSetup({storage:qaSessionStorage});let callMenus=null,extraScreens=null,microphoneToggleVersion=0,waitingMembers=[];
const hostMediaAuthority=Symbol('host-audio-operation');
const mayPresentation=()=>!closed&&presentationAllowed(guestPolicy.state,session);
const may=feature=>!session||session.role==='host'||guestSetup.allows(feature)||guestPolicy.allowed(feature,session);
const roomNameEditor=mountRoomNameEditor({title:$('room-title'),status:$('room-name-status'),current:()=>session?.slug,allowed:()=>session?.role==='host'&&!closed,save:input=>roomPost('/api/room-name',input),changed:applyRoomName});
function applyRoomName(value){if(!session||closed||!value.slug)return;session={...session,slug:value.slug,...(value.ownerKey?{ownerKey:value.ownerKey}:{})};qaSessionStorage.setItem('8020-session',JSON.stringify(session));$('room-title').textContent=value.slug;updateOwnerLink();try{savedRooms.touch(session);savedRoomsUI?.render();}catch(error){notice('Raumänderung konnte nicht lokal gespeichert werden: '+error.message);}history.replaceState(null,'','/room/'+value.slug+location.search);roomNameEditor.refresh();}
let guestVideoControls=null;
const videoLayout=new VideoLayout({hiddenRoot:$('hidden-videos'),allowed:()=>may('layout'),presentation:mayPresentation,fullscreen:card=>videoFullscreen.enter(card),pictureInPicture:element=>openPictureInPicture(element),guestControls:view=>guestVideoControls?.toggle(view),participantControls:view=>videoControls.toggle(view.card),beforeHide:card=>guestVideoControls?.retire(card),crownAction:hostCrownAction,removeAction:view=>removeVideoAction(view),onError:error=>reportError(error)});
let inputDevices=[];
let deviceListSerial=0,audioAdding=false;
let deviceCheck,appliedCameraProfile,extraCameras,screenPreview;let prejoinCameras=[];
let restoringSavedSession=false;try{const saved=JSON.parse(qaSessionStorage.getItem('8020-session')),target=location.pathname.split('/')[2];restoringSavedSession=!!saved&&saved.expires>Date.now()&&(saved.room===target||saved.slug?.toLowerCase()===target?.toLowerCase());}catch{}
let preferredDevices=readPreferences(qaLocalStorage,{restoring:restoringSavedSession}),restoringDevices=false,deviceApply=Promise.resolve();
mode=preferredDevices.mode;$('mode').value=mode;
function rememberDevices(){
 if(closed||restoringDevices)return;
 if(sources.size)preferredDevices.microphoneEnabled=[...sources.values()].some(source=>!source.muted);
 const current=[...sources.values()].filter(s=>!s.synthetic).map(s=>({deviceId:s.deviceId??s.stream.getAudioTracks()[0]?.getSettings().deviceId??'',name:s.name,muted:s.muted,gainDb:s.gainDb}));
 const retained=(preferredDevices.sources??[]).filter(saved=>(preferredDevices.inputs??[]).includes(saved.deviceId)&&!current.some(source=>source.deviceId===saved.deviceId));
 preferredDevices={...preferredDevices,mode,sources:[...retained,...current]};
 writePreferences(qaLocalStorage,preferredDevices);
}
async function applySelectedDevices({inputs=true,cameras=true,outputs=true}={}){
 if(!mediaScope.active||closed)return;
 restoringDevices=true;
 try{
  if(inputs||cameras)await devices();
  const retained=cameras?prejoinCameras:[];if(cameras)prejoinCameras=[];for(const entry of retained){if(!may('camera')||!preferredDevices.cameraEnabled){entry.stream.getTracks().forEach(track=>track.stop());continue;}try{if(entry.id===preferredDevices.camera){await installCamera(entry.stream,()=>{},undefined,undefined,()=>true,entry.id);appliedCameraProfile=preferredDevices.videoProfile;}else if((preferredDevices.cameras??[]).includes(entry.id))extraCameras.adopt(entry.id,entry.stream,{profile:preferredDevices.videoProfile});else entry.stream.getTracks().forEach(track=>track.stop());}catch(error){entry.stream.getTracks().forEach(track=>track.stop());reportError(error);}}
  if(inputs)await restoreSelectedAudioInputs();
  if(cameras&&may('camera')){
   extraCameras?.remove(preferredDevices.camera);
   if(!preferredDevices.camera||!preferredDevices.cameraEnabled)stopCamera();
   else if(!cameraStream||(cameraStream.getVideoTracks()[0]?.getSettings().deviceId||cameraSelectionId)!==preferredDevices.camera||appliedCameraProfile!==preferredDevices.videoProfile)await $('start-camera').onclick(preferredDevices.camera);
  }
  if(cameras&&extraCameras&&may('camera')&&preferredDevices.cameraEnabled)await extraCameras.sync((preferredDevices.cameras??[]).filter(id=>id!==preferredDevices.camera),{profile:preferredDevices.videoProfile});
  if(outputs&&audio.running)await audio.selectOutput(audio.context);
 }finally{restoringDevices=false;rememberDevices();refreshQuickMedia();}
}
async function restoreSelectedAudioInputs(authority){
 if(!mediaScope.active||closed||!audioAllowed('sources',authority)||!audioAllowed('microphone',authority))return;
 for(const source of [...sources.values()])if(!source.synthetic&&!(preferredDevices.inputs??[]).includes(source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId))removeSource(source.id);
 for(const id of preferredDevices.inputs??[]){
  const retained=[...sources.values()].find(source=>!source.synthetic&&(source.deviceId===id||source.stream.getAudioTracks()[0]?.getSettings().deviceId===id));
  try{if(retained?.unavailable)await replaceAudioSource(retained.id,()=>acquireAudioSource(id),{authority});else if(!retained)await addSource(id,{authority});}catch(error){reportError(error);}
 }
 for(const source of [...sources.values()])if(!source.synthetic&&!source.unavailable&&source.graph){const channel=preferredDevices.inputChannels?.[source.deviceId]??null;if(source.graph.channel!==channel)try{await selectSourceChannel(source,channel,{authority});}catch(error){reportError(error);}}
}
function audioAllowed(feature,authority){return authority!==undefined&&authority===hostMediaAuthority&&['sources','microphone'].includes(feature)||may(feature);}
function queueSelectedDevices(changes){deviceApply=deviceApply.catch(()=>{}).then(()=>applySelectedDevices(changes)).catch(reportError);return deviceApply;}
let connectionEvents=0;let graphRevision=0;const mainAudioStates=new Map();
const connectionKinds=new Map();
let captureExpiredRanges=[],captureClocks=[],rawCaptureDelay=0,captureStatsAt=-Infinity,captureExpiredPackets=0,captureExpiredMs=0,workerCaptureExpiredPackets=0,workerCaptureExpiredMs=0;
let metricsTimer = null, maxCaptureDelay = 0, lateCaptureBlocks = 0;
const issueKinds = new Map();
const health=new RoomHealth();
const audioTimelineJournal=new AudioTimelineJournal();
const bugArchive=new BugArchive();
const activityJournal=new AudioTimelineJournal({name:'8020-session-activity-v1',run:audioTimelineJournal.run,now:()=>audioTimelineJournal.startedAt,batch:10,chunks:7200});
const audioTimeline=new AudioTimeline({dropDetails:new URLSearchParams(location.search).get('audio-report')==='1',packetDetails:!!window.connectDesktop||new URLSearchParams(location.search).get('audio-report')==='1',onSample:row=>{audioTimelineJournal.append(row);sessionActivity?.observe(row);}});
sessionActivity=new SessionActivity({journal:activityJournal,started:audioTimeline.started,session:()=>closed?null:session,slot:id=>id===session?.id?0:audioTimeline.slot(id),send:value=>command(value),persistBug:row=>bugArchive.save(bugContext({row,run:activityJournal.run,startedAt:activityJournal.startedAt,timeline:audioTimeline.snapshot(),activity:sessionActivity.snapshot()}))});
sessionActivity.record({kind:'environment',action:'environment',phase:'observed',environment:sessionActivity.environment});
observeActivityControls({record:value=>sessionActivity.record(value)});
window.addEventListener('connect-permission-diagnostic',event=>{if(['microphone','camera'].includes(event.detail?.kind))sessionActivity.record({kind:'permission',action:event.detail.kind,phase:'observed',permission:event.detail.state});});
let diagnosticDevicesKey='';
async function recordDiagnosticDevices(){try{const access=closed?null:session,devices=await navigator.mediaDevices.enumerateDevices();if(access!==(closed?null:session))return;const inventory=diagnosticDevices(devices,{audioinput:preferredDevices.inputs??[],audiooutput:preferredDevices.outputs??[],videoinput:preferredDevices.cameras??[preferredDevices.camera]}),key=(access?.id??'')+JSON.stringify(inventory);if(key===diagnosticDevicesKey)return;diagnosticDevicesKey=key;sessionActivity.record({kind:'environment',action:'devices',phase:'observed',deviceInventory:inventory});}catch{}}
navigator.mediaDevices?.addEventListener?.('devicechange',()=>void recordDiagnosticDevices());
const activityFlush=setInterval(()=>{void activityJournal.flush();sessionActivity.flushRemote();},1000);
addEventListener('pagehide',()=>{void audioTimelineJournal.flush();void activityJournal.flush();});
document.addEventListener('visibilitychange',()=>sessionActivity.record({kind:'session',action:'visibility',phase:'observed',hidden:document.visibilityState==='hidden'}));
for(const type of ['play','pause','ended'])document.addEventListener(type,event=>{if(event.target?.matches?.('video,audio')&&event.target.closest('#recording-panel,#browser-recordings,#room-recording-history'))sessionActivity.record({kind:'media',action:'record-play',phase:'observed',active:type==='play',result:type==='play'?'playing':type==='pause'?'paused':'ended'});},true);
const peerRecovery=new PeerRecovery({self:()=>session?.id,ready:()=>!closed&&connection?.state==='ready',get:id=>peers.get(id),send:(peer,payload)=>signal(peer,payload),rebuild:(peer,link)=>{const member=peer.member;removePeer(peer.id);createPeer(member,link);},onEvent:event=>{audioTimeline.event(event);if(['failed','limited'].includes(event.kind))notice('Eine Gegenstelle konnte nicht erneut verbunden werden. Bitte ihre Verbindung prüfen.');}});
const mediaRecovery=new MediaRecovery({onRecover:(reason,ids=[])=>{
 if(closed||connection?.state!=='ready')return false;
 if(reason==='manual'){connection.restart('Manual room transport recovery',{preserveMedia:false});return connection.state==='reconnecting';}
 let accepted=false;for(const id of ids)accepted=peerRecovery.request(id,'audio-stalled')||accepted;return accepted;
}});
const mediaScope=new MediaScope();
const sourceSwitch=new SourceSwitch({scope:mediaScope,sources,validate:validateSourceInput,
 prepare:async(previous,stream,owned,captured)=>{
  const ctx=await audioContext();mediaScope.assert(owned.ticket);captured.assertAllowed?.();
  const selection=captureSelection(stream,captured,preferredDevices.inputChannels,previous.deviceId);
  const source={...previous,stream,owned,...selection,synthetic:!!captured.synthetic,sequence:0,captureInWorker:false,graph:null,meter:null,levelMeter:null,levelText:null,deviceSelect:null,captureFailed:false,unavailable:false};
  if(!source.synthetic)delete source.testChannels;
  stream.getAudioTracks()[0].enabled=!source.muted;owned.addCleanup(()=>source.graph?.dispose());prepareCaptureGraph(source,ctx);await source.graph.waitForInput();source.muted=previous.muted;source.name=previous.name;source.gainDb=previous.gainDb;source.graph.setGainDb(source.gainDb??0);stream.getAudioTracks()[0].enabled=!source.muted;return source;
 },activate:source=>{activateCaptureGraph(source,source.graph.context);watchSourceTrack(source);},
 unavailable:source=>markSourceUnavailable(source),sync:()=>Promise.all([...peers.values()].map(peer=>peer.speech.sync())),onChange:()=>renderSources()
});
function recordBacklog(peer,count=1){issues+=count;issueKinds.set('send-backlog',(issueKinds.get('send-backlog')??0)+count);health.noteBacklog(peer.id);refreshMediaStatus();showMetrics();}
function recordIssue(kind) { issues++; issueKinds.set(kind, (issueKinds.get(kind) ?? 0) + 1); showMetrics(); }
function recordConnection(peer,event) {
  if(peers.get(peer.id)!==peer||peer.removing)return;
  if(event.kind==='closed' && peer.closeCounted) return;
  if(event.kind==='closed') peer.closeCounted=true;
  connectionEvents++; connectionKinds.set(event.kind,(connectionKinds.get(event.kind)??0)+1);
  peer.connectionNote=event.detail;
  refreshMediaStatus();
  if(testMode) notice(event.detail); showMetrics(); renderParticipants();
}
const notice = text => { $('notice').textContent = text; };
const signal=(peer,payload)=>{if(peers.get(peer.id)!==peer||peer.removing)return false;return connection?.send({type:'signal',to:peer.id,payload:{...payload,link:payload.link??peer.link??'initial'}})??false;};
const command=data=>connection?.send(data);
const participantRemoval=new ParticipantRemoval({current:()=>closed?null:session,target:id=>peers.get(id)?.member,send:id=>command({type:'remove',id}),onStatus:text=>notice(text)});
const reportError=error=>{if(error?.code==='MEDIA_SCOPE_ENDED'||closed&&ending)return;sessionActivity?.record({kind:'error',action:'operation',phase:'failed',error:typeof error.code==='string'?error.code:error.name});notice(error.message??String(error));};
const audioPriority=new AudioPriority({tracks:()=>qaEncoderOnly?[]:[cameraStream,...(extraCameras?.streams()??[]),screenStream,...(extraScreens?.streams()??[])].filter(Boolean).flatMap(stream=>stream.getVideoTracks()),onError:error=>{if(error.code!=='video-priority-unconfirmed')reportError(error);}});
let screenControllable=false;
const native=window.connectDesktop;
const mobileClient=qaMobile||isMobileClient();document.body.classList.toggle('mobile-client',mobileClient);if(mobileClient){if(preferredDevices.inputs)preferredDevices.inputs=preferredDevices.inputs.slice(0,1);if(preferredDevices.outputs)preferredDevices.outputs=preferredDevices.outputs.slice(0,1);}
if(mobileClient){const releaseOrientation=mountOrientationReset();window.addEventListener('pagehide',releaseOrientation,{once:true});}
const screenMemory=new ScreenMemory({native,media:navigator.mediaDevices});
const participantControls=new ParticipantControlRequests({current:()=>closed?null:session,peer:id=>peers.get(id),post:input=>roomPost('/api/participant-control',input)});
const peerMediaRequests=new PeerMediaRequests({current:()=>closed?null:session,peer:id=>peers.get(id),perform:performPeerMediaRequest,send:(id,value)=>{const peer=peers.get(id);if(peer?.pc.connectionState!=='connected'||peer.removing||peer.control?.readyState!=='open'||peer.control.bufferedAmount>4096)return false;peer.control.send(JSON.stringify(value));return true;}});
const remoteControl=new ScreenControl({native,send:(id,value)=>{
  const peer=peers.get(id),channel=peer?.control;
  if(peer?.pc.connectionState!=='connected'||peer.removing)return false;
  if(channel?.readyState!=='open' || channel.bufferedAmount>4096)return false;
  channel.send(JSON.stringify(value));return true;
},onState:value=>{
  const status=$('control-status');status.textContent=value.kind==='owner'?`${value.name} steuert diesen Computer. Lokaler Notstopp: Ctrl + Alt + Escape.`:value.kind==='controller'?`Du steuerst ${value.name}. Bild anklicken; Escape oder Fensterwechsel beendet die Steuerung.`:value.kind==='requesting'?'Steuerung angefragt · Zustimmung der Gegenstelle ausstehend':value.kind==='denied'?value.reason:value.reason??'Steuerung beendet.';
  $('stop-control').hidden=!remoteControl.owner&&!remoteControl.remote.size&&!remoteControl.requested;
  for(const peer of peers.values())for(const [id,view] of peer.videoViews)enableScreenInput(peer,id,view);
  if(session)renderParticipants();
}});
function announceControl(){for(const peer of peers.values())if(peer.control?.readyState==='open')peer.control.send(JSON.stringify({type:'control-share',active:screenControllable}));}
function enableScreenInput(peer,id,view){
  const expected=peer.videoState.sources.get(view.card.dataset.mid),element=view.element;
  const active=remoteControl.remote.has(peer.id)&&expected?.kind==='screen';
  element.tabIndex=active?0:-1;element.classList.toggle('controlled-screen',active);
  if(!active || element.dataset.controlBound)return;
  element.dataset.controlBound='1';let lastMove=0;
  const point=event=>normalizedPoint(element.getBoundingClientRect(),element.videoWidth,element.videoHeight,event.clientX,event.clientY);
  const enabled=()=>remoteControl.remote.has(peer.id)&&peer.videoState.sources.get(view.card.dataset.mid)?.kind==='screen';
  const emit=value=>{if(enabled()&&!remoteControl.input(peer.id,value)){remoteControl.stopRemote(peer.id);notice('Steuerung unterbrochen. Bitte erneut anfragen.');}};
  element.addEventListener('pointerdown',event=>{if(!enabled())return;const p=point(event);if(!p)return;event.preventDefault();element.focus();element.setPointerCapture(event.pointerId);emit({kind:'pointer',action:'down',button:event.button,...p});});
  element.addEventListener('pointermove',event=>{if(!enabled()||performance.now()-lastMove<30)return;const p=point(event);if(!p)return;lastMove=performance.now();emit({kind:'pointer',action:'move',button:0,...p});});
  element.addEventListener('pointerup',event=>{if(!enabled())return;const p=point(event);if(!p){remoteControl.stopRemote(peer.id);return;}emit({kind:'pointer',action:'up',button:event.button,...p});});
  element.addEventListener('pointercancel',()=>remoteControl.stopRemote(peer.id));
  element.addEventListener('contextmenu',event=>{if(enabled())event.preventDefault();});
  element.addEventListener('wheel',event=>{if(!enabled())return;event.preventDefault();emit({kind:'wheel',dx:Math.max(-100,Math.min(100,event.deltaX)),dy:Math.max(-100,Math.min(100,event.deltaY))});},{passive:false});
  for(const type of ['keydown','keyup'])element.addEventListener(type,event=>{if(!enabled())return;event.preventDefault();if(event.code==='Escape'){remoteControl.stopRemote(peer.id);return;}emit({kind:'key',code:event.code,down:type==='keydown'});});
  element.addEventListener('blur',()=>{if(enabled())remoteControl.stopRemote(peer.id);});
}
$('stop-control').onclick=async()=>{for(const id of [...remoteControl.remote.keys()])remoteControl.stopRemote(id);if(remoteControl.requested)remoteControl.stopRemote(remoteControl.requested);await remoteControl.revoke();$('stop-control').hidden=true;};
if(native){native.onControl(value=>{remoteControl.nativeState(value);if(value.reason)notice(value.reason);});native.capabilities().catch(reportError);}
const controlPulse=setInterval(()=>{void remoteControl.pulse();if(closed)return;for(const peer of peers.values())if(!peer.background&&peer.pc.connectionState==='connected'&&peer.pcm?.readyState==='open')peer.probe?.tick();
 mediaRecovery.update({ready:connection?.state==='ready',enabled:document.visibilityState!=='hidden'&&mode==='lossless'&&context?.state==='running',peers:[...peers.values()].map(peer=>({id:peer.id,...peerMediaHealth(peer),backlog:health.recentBacklog(peer.id),expectedAudio:[...sources.values()].some(source=>!source.muted&&!source.unavailable)||remoteMix.sources(peer.id).some(source=>source.mode==='lossless'&&!source.muted)}))});
 refreshMediaStatus();},500);
// Browser history restoration resumes this same interval. Clearing it on
// pagehide permanently disabled media health checks after a cached return.
window.addEventListener('pagehide',()=>{void nativeAudioInputs.setMediaActive(false).catch(()=>{});void remoteControl.revoke();for(const id of [...remoteControl.remote.keys()])remoteControl.stopRemote(id);});
window.addEventListener('blur',()=>{for(const id of [...remoteControl.remote.keys()])remoteControl.stopRemote(id);});
const deviceConstraints = (deviceId,requestedMode=mode) => ({ deviceId: deviceId ? { exact: deviceId } : undefined, echoCancellation: requestedMode === 'speech', noiseSuppression: requestedMode === 'speech', autoGainControl: requestedMode === 'speech', channelCount: { ideal: 32 } });
async function audioContext(){
  const ticket=mediaScope.ticket(),next=await audio.activate();mediaScope.assert(ticket);const previous=context;context=next;
  if(previous && previous!==next){
    channelBridge?.setAudioActive(false);
    for(const key of [...players.keys()])clearPlayer(key);
  }
  let rebound=false;
  for(const source of sources.values())if(!source.unavailable&&source.graph?.context!==next){if(!source.captureInWorker)publishSource(source.id,false);source.graph?.dispose();installCaptureGraph(source,next);rebound=true;}
  if(rebound)await Promise.all([...peers.values()].map(peer=>peer.speech.sync()));
  mediaScope.assert(ticket);
  context.onstatechange=()=>{
    if(context!==next)return;
    const active=audio.running;channelBridge?.resetCaptureClocks(active);channelBridge?.setAudioActive(active);
    if(!active){for(const key of [...players.keys()])clearPlayer(key);}
    audioOutput?.refresh();showMetrics();
  };
  for(const peer of peers.values())for(const source of remoteMix.sources(peer.id))if(source.mode==='speech')applyRemoteMix(peer,source.id);
  channelBridge?.setAudioActive(audio.running);showMetrics();return context;
}
async function devices() {
  const serial=++deviceListSerial;let list;
  try{list=await nativeAudioInputs.devices(await navigator.mediaDevices.enumerateDevices(),{onError:error=>{if(serial===deviceListSerial)notice('Audioeingänge konnten nicht aktualisiert werden: '+error.message);}});}catch(error){if(serial!==deviceListSerial)return;throw error;}
  if(serial!==deviceListSerial)return;
  inputDevices=list.filter(device=>device.kind==='audioinput');
  const outputChanged=audio.setOutputCatalog?.(list);if(outputChanged&&audio.running)await audio.selectOutput(audio.context);if(serial!==deviceListSerial)return;
  for (const [select, kind] of [['microphone', 'audioinput'], ['camera', 'videoinput']]) {
    const chosen = (select==='microphone'?preferredDevices.inputs?.[0]:preferredDevices.camera)||$(select).value; $(select).replaceChildren();
    for (const device of list.filter(d => d.kind === kind)) { const option = document.createElement('option'); option.value = device.deviceId; option.textContent = device.label || `${kind === 'audioinput' ? 'Audioquelle' : 'Kamera'} ${$(select).length + 1}`; $(select).append(option); }
    if(chosen&&![...$(select).options].some(o=>o.value===chosen)){const missing=document.createElement('option');missing.value=chosen;missing.textContent='Ausgewähltes Gerät · nicht verfügbar';missing.disabled=true;$(select).append(missing);}
    if ([...$(select).options].some(o => o.value === chosen)) $(select).value = chosen;
  }
  for(const source of sources.values())populateSourceDevices(source);
}
function disposeMedia(key) {
  const card=document.getElementById(key);if(!card)return;guestVideoControls?.retire(card);card.pipCleanup?.();videoLayout.remove(key);
  for(const element of card.querySelectorAll('video,audio')){element.pause();element.srcObject=null;}
  card.audioGraph?.dispose();card.remove();
}
function video(stream, key, name, muted = false, participantName = '') {
  const retained=videoLayout.views.get(key);
  if(retained?.card.isConnected&&stream.getVideoTracks().length&&retained.element.tagName==='VIDEO'){
    const {card,element}=retained,label=card.querySelector('p');
    if(element.srcObject!==stream)element.srcObject=stream;
    element.muted=muted||stream.getAudioTracks().length===0;if(label)label.textContent=name;
    if(key.startsWith('local-')){card.dataset.member=session?.id??'';card.dataset.source=stream.getVideoTracks()[0]?.id??'';}
    if(element.paused)void element.play().catch(reportError);
    return{element,label,card};
  }
  disposeMedia(key);
  const card = document.createElement('div'); card.id = key; card.className = 'video-card';if(key.startsWith('local-')){card.dataset.member=session?.id??'';card.dataset.source=stream.getVideoTracks()[0]?.id??'';}
  const element = document.createElement(stream.getVideoTracks().length?'video':'audio');if(element.tagName==='AUDIO'){card.className='audio-source-card';card.hidden=true;} if(element.tagName==='AUDIO')element.controls=false; element.autoplay = true; element.playsInline = true; element.muted = muted || stream.getAudioTracks().length===0; element.srcObject = stream;if(stream.getAudioTracks().length&&!muted&&element.setSinkId)void element.setSinkId(audio.outputDevice==='default'?'':audio.outputDevice).catch(reportError);
  const label = document.createElement('p'); label.textContent = name; card.append(element, label); $('videos').append(card);
  if(element.tagName==='VIDEO'){card.pipCleanup=pictureInPicture.prepare(element);videoLayout.attach(key,{card,element,participantName},name);videoLayout.setStage(guestPolicy.state.stage,session);if(key.startsWith('local-'))void audioPriority.sync(guestPolicy.state.audioPriority===true);}
  element.play().catch(() => notice('Zum Start der Wiedergabe bitte die Seite antippen.'));
  return {element,label,card};
}
function refreshMediaStatus() {
  latencyIndicator?.update({active:!!session&&!closed&&!session.waiting,role:session?.role,peers:peers.values(),now:performance.now()});
  void nativeAudioInputs.setMediaActive(!!session&&!closed&&mediaScope.active).catch(reportError);
  audioOutput?.refresh();
  const backlog=health.hasBacklog(peers.keys())&&mode==='lossless'&&[...sources.values()].some(source=>!source.muted&&!source.unavailable);
  const state=['loading','waiting'].includes(configLoader?.state)?'config-'+configLoader.state:connection?.state;
  const text=roomStatus({state,closed,backlog,peers:[...peers.values()].map(peer=>peerMediaHealth(peer))});
  if($('connection').textContent!==text)$('connection').textContent=text;
  $('connection').classList.toggle('waiting-state',!closed&&session?.waiting===true);
  $('waiting-message').hidden=true;
  const recovery=mediaRecovery.snapshot();$('repair-connection').disabled=closed||connection?.state!=='ready'||!recovery.active||recovery.waitMs>0;
  const recoveryText=recovery.failed?'Der Neuaufbau konnte nicht gestartet werden. Bitte erneut versuchen.':recovery.waitMs>0?(connection?.state==='ready'?'Neuaufbau angefordert. Erneuter Versuch in '+Math.ceil(recovery.waitMs/1000)+' Sekunden möglich.':'Verbindung wird neu aufgebaut. Bitte Ton und Bild am Empfang prüfen.'):recovery.automaticLimited?'Automatische Neuaufbauten sind vorübergehend begrenzt. Du kannst die Verbindung bei Bedarf selbst erneuern.':recovery.lastReason?'Neuaufbau angefordert. Bitte Ton und Bild am Empfang prüfen.':'';
  $('recovery-status').textContent=recoveryText;$('recovery-status').dataset.attempts=String(recovery.attempts);
}
$('repair-connection').onclick=()=>{mediaRecovery.request({ready:connection?.state==='ready'});refreshMediaStatus();};
function acceptVideoInfo(peer,value) {peer.videoState.describe(value);}
function refreshVideoSenders(peer) {
  if(peer.videoRefreshing)return peer.videoQueue;
  peer.videoRefreshing=true;
  peer.videoQueue=(peer.videoQueue??Promise.resolve()).then(async()=>{
    if(peer.pc.signalingState==='closed') return;
    peer.videoStage='Sender prüfen';
    const active=new Set();
    for(const transceiver of peer.pc.getTransceivers()) {
      const sender=transceiver.sender,track=sender.track,mid=transceiver.mid;
      peer.videoStage=`Spur ${track?.kind??'leer'}, mid ${String(mid)} (${typeof mid})`;
      if(track?.kind!=='video' || track.readyState==='ended' || mid===null) continue;
      const profile='auto',scale=1,policyKey=track.id+':'+profile+':'+scale,sendVideo=peer.member?.role!=='guest'||stageShows(guestPolicy.state.stage,session.id,track.id);
      const current=sender.getParameters?.(),protectedNow=current?.degradationPreference===(profile==='fluid'||profile==='auto'?'maintain-framerate':'maintain-resolution')&&current.encodings?.length>0&&current.encodings.every(e=>e.scaleResolutionDownBy===scale&&(e.active!==false)===sendVideo);
      if((peer.videoPolicy.get(sender)!==policyKey||!protectedNow)&&peer.pc.signalingState==='stable') {
        try { peer.videoStage='Video-Parameter anwenden'; const policy=await preserveVideoResolution(sender,{profile,active:sendVideo}); if(policy.state==='requested'&&policy.confirmed)peer.videoPolicy.set(sender,policyKey); if(policy.state==='timed-out')notice('Der Browser bestätigt den Auflösungsschutz noch nicht. Tatsächliche Empfangsgröße prüfen.');else if(policy.state==='requested' && !policy.confirmed)notice('Auflösungsschutz vom Browser nicht bestätigt. Empfangsmaße prüfen.'); }
        catch { notice('Auflösungsschutz konnte nicht gesetzt werden. Empfangsmaße prüfen.'); }
      }
      if(sender.track!==track||track.readyState==='ended')continue;
      active.add(mid);
      const settings=track.getSettings();peer.videoStage=`Aufnahme ${settings.width}×${settings.height}, Steuerkanal ${peer.control?.readyState??'fehlt'}`;
      if(!settings.width || !settings.height || peer.control?.readyState!=='open') continue;
      const selectedScreen=[screenStream,...[...(extraScreens?.entries?.values()??[])].map(entry=>entry.stream)].find(stream=>stream?.getTracks().includes(track));
      const value={type:'video-source',mid,kind:screenStream?.getTracks().includes(track)||extraScreens?.streams().some(stream=>stream.getTracks().includes(track))?'screen':'camera',active:true,source:track.id,label:(selectedScreen?(screenMemory.name?.(selectedScreen)||track.label||'Bildschirm'):(track.label||'')).slice(0,128).replace(/[\u0000-\u001f\u007f]/g,''),width:settings.width,height:settings.height};
      const encoded=JSON.stringify(value);
      if(peer.videoSent.get(mid)!==encoded) {peer.control.send(encoded);peer.videoSent.set(mid,encoded);peer.videoStage=`Metadaten gesendet: mid ${String(mid)}, ${settings.width}×${settings.height}`;}
    }
    for(const [mid,encoded] of peer.videoSent) if(!active.has(mid) && peer.control?.readyState==='open') {
      peer.control.send(JSON.stringify({...JSON.parse(encoded),active:false})); peer.videoSent.delete(mid);
    }
  }).catch(reportError).finally(()=>{peer.videoRefreshing=false;});
  return peer.videoQueue;
}
async function installCamera(stream,cleanup=()=>{},serial,ticket,valid=()=>true,selectionId) {
  const owned=mediaScope.own(stream,cleanup,ticket);
  if(cameraChanging){owned.dispose();throw new Error('Ein Kamerawechsel läuft bereits.');}
  if(serial===undefined)serial=++cameraSerial;
  cameraChanging=true;pendingCamera=stream;pendingCameraOwned=owned;$('stop-camera').hidden=false;
  try{
    const previous=cameraStream,previousOwned=cameraOwned;
    await replaceVideoSource(peers.values(),previous,stream,()=>valid()&&serial===cameraSerial&&mediaScope.current(owned.ticket));
    mediaScope.assert(owned.ticket);if(stream.getVideoTracks()[0]?.readyState==='ended')throw new Error('Das neue Kamerabild wurde beendet.');cameraStream=stream;cameraOwned=owned;cameraSelectionId=selectionId??stream.getVideoTracks()[0]?.getSettings?.()?.deviceId??null;
    stream.getVideoTracks()[0].onended=()=>cameraEnded(stream,owned);
    previousOwned?.dispose();video(stream,'local-camera','Du · Kamera',true);refreshQuickMedia();
    for(const peer of peers.values())void refreshVideoSenders(peer);
    notice('');
  }catch(error){owned.dispose();if(cameraStream?.getVideoTracks()[0]?.readyState==='ended')cameraEnded(cameraStream,cameraOwned);if(error.rollbackIncomplete&&!closed)notice('Kamerawechsel und Rücknahme nicht vollständig. Bildquellen prüfen.');throw error;}
  finally{cameraChanging=false;if(pendingCameraOwned===owned){pendingCamera=null;pendingCameraOwned=null;}$('stop-camera').hidden=!cameraStream;}
}
function cameraEnded(stream,owned,{silent=false}={}){
  if(cameraStream!==stream||cameraOwned!==owned)return;
  const tracks=new Set(stream.getTracks());cameraStream=null;cameraOwned=null;cameraSelectionId=null;owned?.dispose();
  for(const peer of peers.values())for(const sender of peer.pc.getSenders())if(tracks.has(sender.track))try{peer.pc.removeTrack(sender);}catch(error){reportError(error);}
  disposeMedia('local-camera');refreshQuickMedia();$('stop-camera').hidden=!pendingCamera&&!$('start-camera').disabled;
  for(const peer of peers.values())void refreshVideoSenders(peer);
  if(!closed&&!silent)notice('Kamera wurde getrennt. Bitte ein verfügbares Kameragerät wählen und einschalten.');
}
function stopCamera() {
  extraCameras?.stop();cameraSerial++;
  const tracks=new Set([cameraStream,pendingCamera].filter(Boolean).flatMap(stream=>stream.getTracks())),owned=new Set([cameraOwned,pendingCameraOwned].filter(Boolean));
  cameraStream=null;cameraOwned=null;cameraSelectionId=null;pendingCamera=null;pendingCameraOwned=null;
  for(const owner of owned)owner.dispose();
  for(const peer of peers.values())for(const sender of peer.pc.getSenders())if(tracks.has(sender.track))try{peer.pc.removeTrack(sender);}catch(error){reportError(error);}
  disposeMedia('local-camera');$('stop-camera').hidden=true;refreshQuickMedia();
  for(const peer of peers.values())void refreshVideoSenders(peer);
}
function publishSource(id,enabled){
 const source=sources.get(id);enabled=enabled&&!source?.unavailable;if(source?.captureInWorker){source.capture.port.postMessage({enabled});return;}
 const previous=mainAudioStates.get(id);let state=previous;
 if(!previous || previous.enabled!==enabled || source?.revisionBase!==undefined&&Math.floor(previous.revision/1048576)*1048576!==source.revisionBase){
  const base=source?.revisionBase??Math.floor((previous?.revision??0)/1048576)*1048576;
  const revision=previous&&Math.floor(previous.revision/1048576)*1048576===base?previous.revision+1:base+1;
  state=audioState(id,enabled,revision);mainAudioStates.set(id,state);
 }
 if(source)source.revision=state.revision;
 for(const peer of peers.values())if(peer.pcm?.readyState==='open')peer.pcm.send(JSON.stringify(state));
 if(mainAudioStates.size>128)for(const [key,item]of mainAudioStates)if(!item.enabled){mainAudioStates.delete(key);if(mainAudioStates.size<=64)break;}
}
function clearPlayer(key) { const p = players.get(key); if (p) {p.peer?.playoutMetrics.retire(key); p.node.port.onmessage = null;p.node.onprocessorerror=null; p.node.port.postMessage({dispose:true}); p.node.disconnect(); p.gain.disconnect(); players.delete(key); showMetrics(); } }
function createWorkerPlayer(peer,request) {
  if(!audio.running) { channelBridge?.setAudioActive(false); return; }
  const key=peer.id+':'+request.source;
  try {
    clearPlayer(key);
    const node=new AudioWorkletNode(context,'pcm-playback',{numberOfInputs:0,outputChannelCount:[request.channels]}),gain=context.createGain();
    node.onprocessorerror=()=>{recordIssue('processor-error');clearPlayer(key);channelBridge?.setAudioActive(false);audioOutput?.fail(Error('Audio-Prozessor ausgefallen.'));};
    node.connect(gain).connect(audio.destination);
    players.set(key,{node,gain,peer,rate:request.rate,channels:request.channels,request:request.request});applyRemoteMix(peer,request.source);
    if(!channelBridge.bindPlayback(request.id,request.source,request.request,node.port)) { clearPlayer(key); channelBridge.setAudioActive(false); audioOutput?.fail(Error('Audiowiedergabe konnte nicht verbunden werden.')); }
    showMetrics();
  } catch(error) { channelBridge?.setAudioActive(false); audioOutput?.fail(error);reportError(error); }
}
function receivePCM(peer, packet) {
  if(peers.get(peer.id)!==peer||peer.removing)return;
  try {
    if(peer.playbackFailed){waitingOutput++;showMetrics();return;}
    const key = peer.id + ':' + packet.source;
    if (!audio.running) { waitingOutput++; showMetrics(); return; }
    let player = players.get(key);
    if(player && (player.rate!==packet.rate || player.channels!==packet.channels)){clearPlayer(key);player=null;}
    if (!player) {
      const ctx = context;
      if (!peers.has(peer.id)) return;
      player = players.get(key);
      if (!player) {
        const node = new AudioWorkletNode(ctx, 'pcm-playback', { numberOfInputs: 0, outputChannelCount: [packet.channels] });
        const gain = ctx.createGain(); node.connect(gain).connect(audio.destination);
        player = { node, gain, peer,rate: packet.rate,channels:packet.channels }; players.set(key, player);applyRemoteMix(peer,packet.source);
        node.onprocessorerror=()=>{peer.playbackFailed=true;clearPlayer(key);recordIssue('processor-error');audioOutput?.fail(Error('Audio-Prozessor ausgefallen.'));};
        node.port.onmessage = ({ data }) => {if(data.type==='player-fault'){peer.playbackFailed=true;clearPlayer(key);recordIssue('processor-error');audioOutput?.fail(Error('Audio-Prozessor ausgefallen: '+data.error));}else if(data.type==='playout-stats'){peer.playoutMetrics.update(key,data);showMetrics();}else if(data.kind)recordIssue(data.kind);};
      }
    }
    player.node.port.postMessage(packet, [packet.samples.buffer]); packets++; showMetrics();
  } catch (error) { recordIssue('invalid-packet'); reportError(error); }
}
function showMetrics() {
  if (metricsTimer) return;
  metricsTimer = setTimeout(() => {
    metricsTimer = null;refreshMediaStatus();
    $('metrics').dataset.nativeCapture=JSON.stringify([...sources.values()].map(source=>({source:source.id,stats:nativeInputFor(source.stream)?.stats})).filter(source=>source.stats));
    const totalPackets=packets+[...peers.values()].reduce((n,p)=>n+(p.workerReceived??0),0);
    const waiting=waitingOutput+[...peers.values()].reduce((n,p)=>n+(p.workerWaiting??0),0);
    const preroll=prerollDiscarded+[...peers.values()].reduce((n,p)=>n+(p.workerPreroll??0),0);
    const captureDetail = sources.size ? ` ${captureClockLabel(captureClocks,performance.now()-captureStatsAt)} Vor dem Senden wegen Aufnahmealter verworfen: ${captureExpiredPackets+workerCaptureExpiredPackets} Blöcke / ${Math.round(captureExpiredMs+workerCaptureExpiredMs)} ms.${[...sources.values()].some(source=>!source.captureInWorker)?' Audiouhr-Abstand im Hauptpfad maximal '+Math.round(maxCaptureDelay)+' ms; '+lateCaptureBlocks+' Blöcke über 100 ms.':''}${testMode&&captureClocks.length?' Alte Startzuordnung (ohne Nachkalibrierung): maximal '+Math.round(rawCaptureDelay)+' ms.':''}` : '';
    const cleanupDetail=cleanupReport?` Lokale Bereinigung: ${cleanupReport.liveTracks} laufende Spuren, ${cleanupReport.errors} Fehler.`:'';
    const speechTracks=[...peers.values()].reduce((n,peer)=>n+[...(peer.speechViews?.values()??[])].filter(entry=>remoteMix.sources(peer.id).some(source=>source.mode==='speech'&&!source.unavailable&&source.stream===entry.stream)).length,0);
    const detail = [...issueKinds].map(([kind, count]) => `${kind}: ${count}`).join(', ');
    $('metrics').textContent = `${peers.size} Gegenstellen · ${players.size} aktive PCM-Wiedergaben · ${speechTracks} empfangene Sprachspuren · ${totalPackets} PCM-Pakete empfangen · ${issues} Audio-/Pufferereignisse${detail ? ` (${detail})` : ''}. ${waiting ? `${waiting} Pakete bei inaktiver Tonausgabe verworfen. ` : ''}${connectionEvents} Verbindungsereignisse${connectionEvents ? ` (beendet: ${connectionKinds.get('closed')??0}, Fehler: ${connectionKinds.get('error')??0})` : ''}. ${context ? `Wiedergabe ${context.sampleRate} Hz (${context.state}).` : ''}${preroll ? ` ${preroll} Pakete während der Ausgabevorbereitung verworfen.` : ''}${captureDetail}${cleanupDetail}`;
    updateSpeechQualityRows();$('peer-metrics').replaceChildren(...[...peers.values()].map(p => { const row=document.createElement('p'); row.className='muted'; row.textContent=`${p.member.name}: ${p.background ? 'Hintergrundübertragung' : 'Kompatibilitätspfad'} · Sendepuffer ${Math.round((p.pcm?.bufferedAmount ?? 0)/1024)} KB, maximal ${Math.round(p.peakBuffered/1024)} KB · ${p.skipped} Pakete wegen Sendestau ausgelassen · ${p.pc.connectionState==='connected'?'Netz-Rundlauf':'Letzter Netz-Rundlauf'} ${p.rtt === undefined ? 'noch nicht gemessen' : Math.round(p.rtt)+' ms'}`; row.textContent+=' · '+iceRouteLabel(p.iceRoute,{connected:p.pc.connectionState==='connected'}); const measured=p.background?p.probeMetrics:p.probe?.metrics();
      const probe=document.createElement('span'); probe.textContent=measured?.samples ? ` · Datenkanal-Rundlauf ${Math.round(measured.rtt)} ms, p95 ${Math.round(measured.p95)} ms, Maximum ${Math.round(measured.max)} ms · ${measured.timeouts} Zeitüberschreitungen${measured.unresponsive?' · Antwort fehlt aktuell':''}` : ' · Datenkanal-Rundlauf noch nicht gemessen';
      if((native||testMode||['127.0.0.1','localhost'].includes(location.hostname))&&p.signalStage){const trace={link:p.link,rejected:p.rejectedSignals??[],stage:p.signalStage,signaling:p.pc.signalingState,ice:p.pc.iceConnectionState,local:p.pc.localDescription?.type??null,remote:p.pc.remoteDescription?.type??null,gathering:p.pc.iceGatheringState,candidates:p.iceInventory??null,signaled:p.iceSignaled??null,queuedCandidates:p.candidates.length,steps:p.signalSteps};row.dataset.negotiation=JSON.stringify(trace);row.textContent=p.member.name+': Lokale Aufbaudiagnose '+trace.stage+' · Signal '+trace.signaling+' · ICE '+trace.ice+' · lokal '+(trace.local??'fehlt')+' / entfernt '+(trace.remote??'fehlt')+' · Sammeln '+trace.gathering+' · Kandidaten '+JSON.stringify(trace.candidates)+' · Signal-Kandidaten '+JSON.stringify(trace.signaled)+' · '+row.textContent;}row.append(probe);const sending=document.createElement('span'),sendValue=p.background?p.sendSnapshot:p.sendMetrics?.snapshot();sending.dataset.pcmPeer=p.member.name;sending.dataset.pcmSend=JSON.stringify(sendValue??null);sending.textContent=' · '+pcmSendLabel(sendValue);row.append(sending);
      const playout=p.background?p.playout:p.playoutMetrics.snapshot();row.dataset.playoutEvents=JSON.stringify(playout?.events??[]);row.dataset.playoutSnapshot=JSON.stringify(playout??null);
      if(playout){const queue=document.createElement('span');queue.textContent=` · Wiedergabepuffer gemeldet ${Math.round(playout.queuedMs)} ms, Spitze ${Math.round(playout.peakMs)} ms · ${Math.round(playout.discardedMs)} ms überaltertes/überzähliges Audio verworfen · Startreserve ${Math.round(playout.reserveMs??20)} ms (passt sich zwischen 20 und 60 ms an) · Pufferziel nach Paketankunft ${playout.targetMs==null?'?':Math.round(playout.targetMs)} ms`;row.append(queue);if(playout.formats?.length){const formats=document.createElement('span');formats.textContent=' · Audiopfad gemeldet: '+playout.formats.map(f=>`${f.sourceChannels}→${f.outputChannels} Kanäle, ${f.sourceRate}→${f.outputRate} Hz`).join('; ');row.append(formats);}}
      if(playout){
        const detail=document.createElement('span');
        detail.textContent=` · Ausgabediagnose (Summe der Quellen): ${Math.round(playout.underrunMs??0)} ms Leerwiedergabe (${playout.underrunEpisodes==null?'Anzahl noch nicht gemeldet':playout.underrunEpisodes+' Leerphasen insgesamt'}), ${Math.round(playout.renderedGapMs??0)} ms Ersatzstille, ${Math.round(playout.gapCoveredByUnderrunMs??0)} ms Quellenlücke bereits durch Leerwiedergabe abgedeckt, ${Math.round(playout.startupWaitMs??0)} ms Startwarten · Eingangsqueue-Spitze ${Math.round(playout.peakArrivalMs??0)} ms vor Begrenzung · Verworfen wegen Überfüllung ${Math.round(playout.overflowDiscardedMs??0)} ms, wegen Alter ${Math.round(playout.staleDiscardedMs??0)} ms, zum Aufholen nach Aussetzern ${Math.round(playout.catchupDiscardedMs??0)} ms`;
        if(p.background)detail.textContent+=` · Vor Ausgabeaufbau abgelaufen: ${playout.setupExpiredPackets??0} Pakete / ${Math.round(playout.setupExpiredMs??0)} ms`;
        row.append(detail);
      }
      const protocol=p.background?p.protocolStats:p.protocol?{blocked:p.protocol.blocked,late:p.receiver.late,wrongRevision:p.receiver.wrongRevision,gaps:p.receiver.gaps,reordered:p.receiver.reordered,reorderExpired:p.receiver.reorderExpired,reorderPressure:p.receiver.reorderPressure,reorderStale:p.receiver.reorderStale,reorderStaleMs:p.receiver.reorderStaleMs,...p.receiver.flow(),originalPackets:p.receiver.originalPackets,originalSourceMs:p.receiver.originalSourceMs,sourceStale:p.receiver.sourceStale,sourceStaleMs:p.receiver.sourceStaleMs,repairParityReceived:p.receiver.repairParityReceived,reconstructed:p.receiver.reconstructed,repairedDelivered:p.receiver.repairedDelivered}:null;
      const repair=p.background?p.repairSnapshot:p.repairTx?.snapshot();if(protocol?.repairParityReceived||repair?.generated){const info=document.createElement('span');info.textContent=` · Paketrekonstruktion: ${protocol?.reconstructed??0} Originalpakete wiederhergestellt, ${protocol?.repairedDelivered??0} im Audioempfang eingeordnet; ${repair?.sent??0} Prüfpakete / ${repair?.bytes??0} Zusatzbytes gesendet, ${repair?.skipped??0} ausgelassen, ${repair?.errors??0} Prüfsendefehler. Keine Hörbestätigung.`;row.append(info);}
      if(protocol){const details=document.createElement('span');details.dataset.pcmReceive=JSON.stringify(protocol);details.dataset.pcmPeer=p.member.name;details.textContent=` · Echtzeit-PCM (${p.audioPolicy?.mode==='no-retry'?'keine Wiederholungsversuche':'Sende-Frist '+(p.audioPolicy?.lifetime??'?')+' ms'}) · ${protocol.originalPackets??0} gültige Originalpakete am Kanal angekommen · ${protocol.interruptedSources?.length??0} Quellen mit jüngsten Paketlücken · ${protocol.stalledSources?.length??0} Quellen ohne frischen Musikempfang trotz Aufnahmefortschritt · ${protocol.sourceStale??0} durch Quellenfortschritt überholte Pakete / ${Math.round(protocol.sourceStaleMs??0)} ms verworfen · ${protocol.blocked} Startpakete verworfen · ${protocol.late} verspätete/doppelte Pakete · ${protocol.wrongRevision} Pakete alter/inaktiver Quellen · ${protocol.gaps} fehlende Sequenzpakete · ${protocol.reordered??0} Pakete im 8-ms-Fenster sortiert · ${protocol.reorderExpired??0} abgelaufene Sortierfenster · ${protocol.reorderPressure??0} vorzeitig wegen Speichergrenze freigegeben · ${protocol.reorderStale??0} überalterte Sortierpakete / ${Math.round(protocol.reorderStaleMs??0)} ms verworfen`;row.append(details);}
      if(p.videoSendStats?.length){const video=document.createElement('span');video.dataset.videoSend=JSON.stringify(p.videoSendStats);video.textContent=' · '+videoSendLabel(p.videoSendStats);row.append(video);}
      if(p.speechCodecs?.length){const voice=document.createElement('span');voice.textContent=` · Sprachpfad empfangen: ${p.speechCodecs.join(', ')}, ${p.speechPackets??'nicht verfügbar'} RTP-Pakete`;row.append(voice);} if(testMode&&(p.videoStage||p.controlError)){const debug=document.createElement('span');debug.textContent=` · Videodiagnose: ${p.videoStage??''}, Beschreibungen gesendet ${p.videoSent.size}, empfangen ${p.videoState.sources.size} ${p.controlError??''}${preferredTestVideoCodec?' · Testcodec '+JSON.stringify(p.codecPreference??null):''}`;row.append(debug);} return row; }));
  }, 200);
}
function renderParticipants() {
  $('participants').replaceChildren();
  for (const member of [session, ...[...peers.values()].map(p => p.member)]) {
    const row = document.createElement('div'); row.className = 'participant'; const name = document.createElement('span'); name.textContent = member.name + (member.id === session.id ? ' (du)' : ` · ${peers.get(member.id)?.pcm?.readyState==='closed'?'Audiokanal beendet':peers.get(member.id)?.pc.connectionState ?? 'new'}`); row.append(name);
    if (session.role === 'host' && member.id !== session.id) { const button = document.createElement('button'); button.className = 'secondary remove-participant'; setControlIcon(button,'leave','Teilnehmer entfernen: '+member.name); button.onclick = event => void participantRemoval.confirm(member.id,event); row.append(button); }
    if(member.id!==session.id && peers.get(member.id)?.controllable){const button=document.createElement('button');button.className='secondary';button.textContent='Steuerung anfragen';button.dataset.guestFeature='screenControl';button.disabled=!!remoteControl.requested || remoteControl.remote.size>0;button.onclick=()=>remoteControl.request(member.id);row.append(button);}
    if(testMode&&member.id!==session.id){const button=document.createElement('button');button.className='secondary';button.dataset.guestFeature='connection';button.textContent='✕ Audiokanal für '+member.name+' testweise schließen';button.onclick=()=>{const peer=peers.get(member.id);if(peer?.pcm?.readyState==='open'){peer.pcm.close();notice('Prüfung: Nur der Audiokanal dieser Gegenstelle wurde geschlossen.');}else notice('Kein offener Audiokanal dieser Gegenstelle.');};row.append(button);}
    $('participants').append(row);
  }
  showMetrics();if(typeof policyUI!=='undefined')policyUI.refresh(policyPeers());callMenus?.refresh();
}
const remoteMix=new RemoteMix();let catalogSerial=0;
function announceSources(){
 if(closed)return;
 const catalog=sourceCatalog(++catalogSerial,[...sources.values()].map(source=>({id:source.id,name:source.name.slice(0,64).replace(/[\u0000-\u001f\u007f]/g,''),gainDb:source.gainDb,muted:source.muted||!!source.unavailable,unavailable:!!source.unavailable,mode:mode==='lossless'?'lossless':'speech',stream:source.speechStream?.id??''})));
 for(const peer of peers.values())sendAudioControl(peer,JSON.stringify(catalog));
}
function applyRemoteMix(peer,id){
 const gain=remoteMix.gain(peer.id,id),player=players.get(peer.id+':'+id);if(player){if(player.gain.gain.setTargetAtTime)player.gain.gain.setTargetAtTime(gain,context.currentTime,.01);else player.gain.gain.value=gain;}
 for(const entry of peer.speechViews?.values()??[]){const source=remoteMix.sources(peer.id).find(source=>source.stream===entry.stream);
  if(!source){entry.view.element.muted=true;entry.view.card.audioGraph?.dispose();continue;}entry.view.label.textContent=peer.member.name+' · '+source.name+' · Sprache';entry.view.element.controls=false;
  if(source.id===id){entry.view.element.muted=true;const graph=entry.view.card.audioGraph??=new SpeechOutput();if(context&&audio.running)try{graph.set(context,entry.view.element.srcObject,audio.destination,gain);}catch(error){audioOutput?.fail(error);}}
 }
}
function acceptSourceCatalog(peer,value){
 if(peers.get(peer.id)!==peer||peer.removing)return false;
 const previous=new Set(remoteMix.sources(peer.id).filter(source=>source.mode==='speech'&&!source.unavailable).map(source=>source.stream));
 if(!remoteMix.update(peer.id,value))return false;
 const all=new Set(remoteMix.sources(peer.id).filter(source=>!source.unavailable).map(source=>source.stream)),current=new Set(remoteMix.sources(peer.id).filter(source=>source.mode==='speech'&&!source.unavailable).map(source=>source.stream));peer.retiredSpeechStreams??=new Set();
 for(const stream of current)peer.retiredSpeechStreams.delete(stream);
 for(const stream of previous)if(!current.has(stream))peer.retiredSpeechStreams.add(stream);
 while(peer.retiredSpeechStreams.size>128)peer.retiredSpeechStreams.delete(peer.retiredSpeechStreams.values().next().value);
 for(const [id,entry]of peer.speechViews)if(previous.has(entry.stream)&&!current.has(entry.stream)){disposeMedia(entry.view.card.id);peer.speechViews.delete(id);peer.speechMetrics?.forget(id);}
 for(const [id,entry]of peer.speechMounts??[]){if(previous.has(entry.stream)&&!all.has(entry.stream))peer.speechMounts.delete(id);else if(current.has(entry.stream)&&!peer.speechViews.has(id)&&entry.track.readyState!=='ended'&&entry.track.muted!==true)entry.mount();}
 if(peer.speechMetrics)Object.assign(peer,peer.speechMetrics.summary());renderRemoteSources();return true;
}
function sourceSpeechQuality(peer,source){
 if(source.unavailable)return 'Gerät beim Sender nicht verfügbar.';
 const view=[...(peer.speechViews?.entries()??[])].find(([,entry])=>entry.stream===source.stream);
 if(!view)return source.muted?'Quelle vom Sender stummgeschaltet.':'Sprachdiagnose: noch keine aktive Empfangsspur.';
 return (view[1].trackMuted?'Sprachspur vorübergehend unterbrochen. ':'')+speechQualityLabel(peer.speechMetrics?.snapshot().find(row=>row.trackId===view[0]));
}
function updateSpeechQualityRows(){for(const peer of peers.values())for(const [sourceId,element]of peer.speechQualityRows??[]){const source=remoteMix.sources(peer.id).find(source=>source.id===sourceId);if(source)element.textContent=sourceSpeechQuality(peer,source);}}
function mayMixPeer(peer){return may('receiveMix')&&!(session?.role==='guest'&&peer.member.role==='host');}
function renderRemoteSources(){
 $('remote-sources').replaceChildren();let count=0;for(const peer of peers.values())peer.speechQualityRows=new Map();
 for(const peer of peers.values())for(const source of remoteMix.sources(peer.id)){
  if(session?.role==='guest'&&peer.member.role==='host'){applyRemoteMix(peer,source.id);continue;}
  count++;const row=document.createElement('div');row.className='source mixer-strip receiver-strip';
  const title=document.createElement('p');title.textContent=peer.member.name+' · '+source.name;
  const status=document.createElement('p');status.className='muted';status.textContent=(source.mode==='lossless'?'Musik · PCM':'Sprache · komprimiert')+(source.unavailable?' · Gerät beim Sender nicht verfügbar':source.muted?' · vom Sender stummgeschaltet':'');
  const label=document.createElement('label'),text=document.createElement('span'),volume=document.createElement('input');volume.type='range';volume.min='-60';volume.max='20';volume.step='1';volume.value=remoteMix.settings(peer.id,source.id).db;volume.setAttribute('aria-label','Empfangslautstärke '+peer.member.name+' '+source.name);
  label.dataset.guestFeature='receiveMix';const mute=document.createElement('button');mute.className='secondary';mute.dataset.guestFeature='receiveMute';
  const refresh=()=>{const setting=remoteMix.settings(peer.id,source.id);text.textContent='Für dich: '+setting.db+' dB';mute.textContent=setting.muted?'Für mich einschalten':'Für mich stummschalten';};
  volume.oninput=()=>{if(peers.get(peer.id)!==peer||!mayMixPeer(peer))return;const setting=remoteMix.settings(peer.id,source.id);remoteMix.set(peer.id,source.id,{...setting,db:Number(volume.value)});applyRemoteMix(peer,source.id);refresh();};
  mute.onclick=()=>{if(peers.get(peer.id)!==peer||!may('receiveMute'))return;const setting=remoteMix.settings(peer.id,source.id);remoteMix.set(peer.id,source.id,{...setting,muted:!setting.muted});applyRemoteMix(peer,source.id);refresh();};
  text.hidden=true;label.append(text,volume);decorateVolumeFader(volume);row.append(title,status,label,mute);if(source.mode==='speech'){const quality=document.createElement('p');quality.className='source-level';quality.textContent=sourceSpeechQuality(peer,source);peer.speechQualityRows.set(source.id,quality);row.append(quality);}refresh();$('remote-sources').append(row);applyRemoteMix(peer,source.id);
 }
 for(const peer of peers.values())for(const entry of peer.speechViews?.values()??[])if(!remoteMix.sources(peer.id).some(source=>source.stream===entry.stream))entry.view.element.muted=true;
 if(!count)$('remote-sources').textContent='';
 if(typeof policyUI!=='undefined')policyUI.refresh(policyPeers());
}
function sendAudioControl(peer,data,optional=false){if(!peer.removing&&peer.control?.readyState==='open'&&(!optional||peer.control.bufferedAmount<=4096)){peer.control.send(data);return true;}return false;}
function receiveAudioControl(peer,data){
 if(peer.removing)return;
 if(!peer.pcm){peer.earlyAudioControl??=[];if(peer.earlyAudioControl.length>=64)throw new Error('Audio-Steuerwarteschlange voll');peer.earlyAudioControl.push(data);return;}
 if(peer.background)channelBridge.audioControl(peer.pcm.id,data);else peer.protocol.receive(data);
}
function audioControlOpened(peer){
 announceSources();if(!peer.pcm)return;
 if(peer.background)channelBridge.controlOpen(peer.pcm.id);else peer.protocol.announce();
 for(const source of sources.values())if(!source.captureInWorker){const state=mainAudioStates.get(source.id);if(state)peer.pcm.send(JSON.stringify(state));}
}
function attachChannel(peer, channel) {
  if(channel.label==='pcm-v3') {
    if(!musicChannelPolicy(channel,{allowNoRetry:noRetry,lifetime})){channel.close();notice('Der Browser bestätigt den Echtzeit-Audiokanal nicht. Verbindung nicht freigegeben.');return;}
    peer.audioPolicy=musicChannelPolicy(channel,{allowNoRetry:noRetry,lifetime});
    const callbacks = {
      open:()=>{if(peer.background)peer.workerStatsAt=performance.now();if(peer.probeSupported){if(peer.background)channelBridge.enableProbe(peer.pcm.id);else peer.probe?.enable();}for(const source of sources.values())if(!source.captureInWorker){const state=mainAudioStates.get(source.id);if(state)peer.pcm.send(JSON.stringify(state));}channelBridge?.setFallbackNeeded([...peers.values()].some(p=>p.pcm&&!p.background),true);audioControlOpened(peer);refreshMediaStatus();renderParticipants();},
      message:data=>{try{if(!peer.probe?.receive(data)){if(typeof data==='string')throw new Error('Audio-Steuerdaten auf falschem Kanal');peer.receiver.receive(data);}} catch (error) { recordIssue('invalid-packet'); reportError(error); } },
      close: () => {if(peers.get(peer.id)!==peer||peer.removing)return;peer.receiver.clear();recordConnection(peer,{kind:'closed',detail:'Audiokanal beendet'});peer.controlRecovery?.closed();},
      stats: value => {
        if (peers.get(peer.id) !== peer) return;
        const delta=value.skipped-peer.skipped;
        peer.workerStatsAt=performance.now();peer.sendSnapshot=value.send;peer.repairSnapshot=value.repair;peer.protocolStats=value.protocol;peer.probeMetrics=value.probe;peer.playout=value.playout; peer.workerReceived=value.received; peer.workerWaiting=value.waiting; peer.workerPreroll=value.prerollDropped;
        peer.peakBuffered=value.peak; peer.skipped=value.skipped;
        if(delta>0)recordBacklog(peer,delta);
        showMetrics();
      },
      controlSend:(data,optional)=>sendAudioControl(peer,data,optional),
      playerNeeded: request=>createWorkerPlayer(peer,request),
      playerRemoved: request=>{ const key=peer.id+':'+request.source; if(players.get(key)?.request===request.request) clearPlayer(key); },
      playerIssue: kind=>recordIssue(kind),
      playerFault: value=>{recordIssue('processor-error');audioOutput?.fail(Error('Audio-Prozessor ausgefallen: '+value.error));notice('Audio-Prozessor ausgefallen: '+value.error);},
      connection: event=>recordConnection(peer,event),
      packetError: error=>{ recordIssue('invalid-packet'); if(testMode)notice(error); }
    };
    const transferred=channelBridge?.attach(channel,callbacks,{realtime:true});
    peer.background=!!transferred;peer.pcm=transferred;if(transferred)channelBridge.enableRepairSend(transferred.id,repairExperiment&&peer.repairSupported===true);
    if(!transferred){peer.protocol=new SourceProtocol((data,optional)=>sendAudioControl(peer,data,optional),data=>peer.receiver.receive(data));peer.repairTx??=new RepairTransport();peer.repairTx.setEnabled(repairExperiment&&peer.repairSupported===true);peer.pcm={get readyState(){return channel.readyState;},get bufferedAmount(){return channel.bufferedAmount;},send(data,budget){if(typeof data==='string'){const state=JSON.parse(data);peer.repairTx?.forget(state.source);peer.protocol.publish(state);}else if(peer.protocol.canSend(data)){try{channel.send(data);peer.sendMetrics.record(data,'accepted');peer.repairTx?.afterSend(data,channel,budget);}catch(error){peer.sendMetrics.record(data,'error');throw error;}}else peer.sendMetrics.record(data,'blocked');},close:()=>channel.close()};}
    channelBridge?.setFallbackNeeded([...peers.values()].some(p=>p.pcm && !p.background),true);
    if(!transferred) {
      peer.probe=new ChannelProbe(data=>{if(channel.readyState==='open')channel.send(data);});
      channel.binaryType='arraybuffer'; channel.onopen=callbacks.open;
      channel.onmessage=e=>callbacks.message(e.data); channel.onclose=callbacks.close; channel.onerror=event=>callbacks.connection(channelEvent(event));
      if(channel.readyState==='open')callbacks.open();
    }
    for(const data of peer.earlyAudioControl??[])receiveAudioControl(peer,data);peer.earlyAudioControl=[];if(peer.control?.readyState==='open')audioControlOpened(peer);
  } else if (channel.label === 'control-v1') {
    peer.control = channel;
    const current=()=>peers.get(peer.id)===peer&&!peer.removing&&peer.control===channel;
    const announce=()=>{if(!current())return;channel.send(JSON.stringify({type:'capabilities',channelProbe:1,pcmRepair:1,mediaRequests:1,mobile:mobileClient,screenShare:!mobileClient&&typeof navigator.mediaDevices.getDisplayMedia==='function',nativeControl:!!native}));channel.send(JSON.stringify({type:'control-share',active:screenControllable}));audioControlOpened(peer);refreshMediaStatus();void refreshVideoSenders(peer);};
    channel.onclose=()=>{
      if(!current())return;
      remoteControl.disconnected(peer.id);peerMediaRequests.disconnected(peer.id);participantControls.disconnected(peer.id);peer.receiver.clear();peer.pcm?.close();
      for(const key of [...players.keys()])if(key.startsWith(peer.id+':'))clearPlayer(key);
      peer.controlRecovery.closed();
    };
    channel.onopen=announce;
    if(channel.readyState==='open') announce();
    channel.onmessage=({data})=>{
      try {
        if(!current()||typeof data!=='string' || data.length>4096) return;
        const value=JSON.parse(data);
        if(value.type==='audio-sources')acceptSourceCatalog(peer,value);
        else if(['source-state','source-ack'].includes(value.type))receiveAudioControl(peer,data);
        else if(value.type?.startsWith('control-') && value.type!=='control-share'){if(peer.pc.connectionState==='connected'||value.type==='control-revoke')void remoteControl.receive(peer.member,value).catch(reportError);}
        else if(value.type==='control-share' && typeof value.active==='boolean'){peer.controllable=value.active;if(!value.active)remoteControl.stopRemote(peer.id);renderParticipants();}
        else if(['host-media-request','host-media-result','host-media-cancel'].includes(value.type)){if(value.type!=='host-media-request'||peer.pc.connectionState==='connected')peerMediaRequests.receive(peer,value);}
        else if(value.type==='video-source') acceptVideoInfo(peer,value);
        else if(value.type==='capabilities') {
          peer.mediaRequests=value.mediaRequests===1;peer.mobile=value.mobile===true;peer.screenShareSupported=value.screenShare===true;peer.nativeControl=value.nativeControl===true;
          peer.repairSupported=value.pcmRepair===1;peer.repairTx?.setEnabled(repairExperiment&&peer.repairSupported);if(peer.background)channelBridge.enableRepairSend(peer.pcm.id,repairExperiment&&peer.repairSupported);
          if(value.channelProbe!==1)return;peer.probeSupported=true;
          if(peer.pcm?.readyState==='open') { if(peer.background)channelBridge.enableProbe(peer.pcm.id); else peer.probe?.enable(); }
        }
      } catch(error) { if(testMode) {peer.controlError=error.message;showMetrics();} }
    };
  }else{channel.close();if(channel.label==='pcm-v2')notice('Eine Gegenstelle verwendet eine alte Entwicklungsfassung. Bitte alle Clients neu laden.');}
}

function markNegotiation(peer,stage){peer.signalStage=stage;peer.signalSteps??=[];peer.signalSteps.push({stage,at:performance.now(),signaling:peer.pc.signalingState,ice:peer.pc.iceConnectionState});if(peer.signalSteps.length>32)peer.signalSteps.shift();showMetrics();}
function applyAdaptiveAudioPreference(peer){
  if(!peer.adaptiveRed)return;
  const phase=peer.adaptiveRed.phase;
  if(phase==='red'||phase==='rollback'){
    const result=phase==='red'?configureAudioRedundancy(peer.pc,true):preferOrdinaryAudio(peer.pc);
    peer.audioRedundancy=result;
    if(['unavailable','unsupported','failed','partial'].includes(result.state))peer.adaptiveRed.unavailable();
  }
}

function createPeer(member,link='initial') {
  if (peers.has(member.id)) return peers.get(member.id);
  const pc = new RTCPeerConnection({ bundlePolicy:'max-bundle',iceServers: config.iceServers,iceTransportPolicy:qaRelay?'relay':config.iceTransportPolicy??'all' });
  observeQAIce(pc);
  const peer = { id: member.id, member, pc, link, polite: session.id > member.id, makingOffer: false, ignoreOffer: false, signalStage:'created', signalSteps:[], iceSignaled:{}, candidates: [], skipped: 0, peakBuffered: 0, speechViews:new Map(),videoViews:new Map(),videoMounts:new Map(),videoSent:new Map(),videoPolicy:new WeakMap(),chain: Promise.resolve() };
  peer.sendMetrics=new PCMSendMetrics();peer.playoutMetrics=new PlayoutMetrics();peer.speechMetrics=new SpeechMetrics();
  if(qaAdaptiveRed)peer.adaptiveRed=new AdaptiveAudioRed();
  peer.speech=new SpeechSources(pc,()=>mode!=='lossless'?[...sources.values()].filter(source=>!source.unavailable).map(source=>({id:source.id,stream:source.speechStream})):[]);
  peer.videoState=new RemoteVideoRegistry((id,expected)=>peer.videoMounts.get(id)?.(expected),id=>{const view=peer.videoViews.get(id);if(view)disposeMedia(view.card.id);peer.videoViews.delete(id);});
  peer.receiver = new RevisionReceiver(packet => receivePCM(peer, packet), id => clearPlayer(peer.id + ':' + id),8,{onError:error=>{recordIssue('invalid-packet');reportError(error);}});
  peer.receiver.enableRepair(true);
  peers.set(member.id, peer);
  peer.controlRecovery=controlChannelRecovery(()=>!closed&&!peer.removing&&peers.get(peer.id)===peer,()=>peerRecovery.request(peer.id,'channel-closed'));
  pc.ondatachannel = e => {if(peers.get(peer.id)!==peer||peer.removing){e.channel.close();return;}attachChannel(peer,e.channel);};
  if(session.id<member.id)createMusicChannels(pc,channel=>attachChannel(peer,channel),{noRetry,lifetime});
  pc.onicecandidate = e => { if (e.candidate){const candidate=e.candidate.toJSON();countSignaledCandidate(peer.iceSignaled,'local',candidate);signal(peer, { kind: 'candidate', candidate });} };
  pc.onnegotiationneeded = () => {
    // Local offers and incoming descriptions share one RTC operation queue.
    peer.chain = peer.chain.then(async () => {
      if(closed||peers.get(peer.id)!==peer||peer.removing)return;
      try { peer.makingOffer = true; peer.codecPreference=configureVideoCodec(pc,preferredTestVideoCodec);peer.audioRedundancy=configureAudioRedundancy(pc,qaOpusRed);applyAdaptiveAudioPreference(peer);markNegotiation(peer,'local-description-start'); if(!await setCompatibleLocalDescription(pc,{opusStereo:true,current:()=>!closed&&peers.get(peer.id)===peer&&!peer.removing,onRepair:()=>markNegotiation(peer,'local-extmap-repaired')}))return;markNegotiation(peer,'local-description-ready'); const sent=signal(peer, { kind: pc.localDescription.type, description: pc.localDescription });markNegotiation(peer,sent?'local-description-sent':'local-description-not-sent'); void refreshVideoSenders(peer); }
      catch (e) {markNegotiation(peer,'local-description-error'); if(!closed&&peers.get(peer.id)===peer&&!peer.removing)reportError(e); } finally { peer.makingOffer = false; }
    });
    return peer.chain;
  };
  pc.ontrack = e => {
    if(peers.get(member.id)!==peer||peer.removing)return;
    const id=e.track.id,key='remote-'+member.id+'-'+id;
    if(e.track.kind!=='video') {
      const streamId=e.streams?.[0]?.id??'';
      if(streamId)for(const [oldId,entry]of peer.speechMounts??[])if(oldId!==id&&entry.stream===streamId){const old=peer.speechViews.get(oldId);if(old)disposeMedia(old.view.card.id);peer.speechViews.delete(oldId);peer.speechMetrics?.forget(oldId);peer.speechMounts.delete(oldId);}
      const clear=()=>{if(peers.get(peer.id)!==peer||peer.removing)return;disposeMedia(key);peer.speechViews.delete(id);peer.speechMetrics?.forget(id);if(peer.speechMetrics)Object.assign(peer,peer.speechMetrics.summary());};
      const mount=()=>{if(peers.get(peer.id)!==peer||peer.removing||peer.speechMounts?.get(id)?.mount!==mount||peer.retiredSpeechStreams?.has(e.streams?.[0]?.id))return;let entry=peer.speechViews.get(id);if(!entry){const view=video(new MediaStream([e.track]),key,member.name+' · Sprache',true);view.element.controls=false;entry={stream:e.streams?.[0]?.id??'',view,transceiver:e.transceiver};peer.speechViews.set(id,entry);}entry.trackMuted=false;for(const source of remoteMix.sources(peer.id))applyRemoteMix(peer,source.id);updateSpeechQualityRows();};
      peer.speechMounts??=new Map();peer.speechMounts.set(id,{stream:e.streams?.[0]?.id??'',track:e.track,mount});
      e.track.onunmute=mount;e.track.onmute=()=>{const entry=peer.speechViews.get(id);if(entry){entry.trackMuted=true;updateSpeechQualityRows();}};e.track.onended=()=>{clear();peer.speechMounts.delete(id);};mount();return;
    }
    const mount=expected=>{
      if(!peer.videoViews.has(id)) {
        const view=video(new MediaStream([e.track]),key,member.name,false,member.role==='guest'?member.name:'');
        peer.videoViews.set(id,view);view.element.onloadedmetadata=()=>peer.videoState.refresh(id);view.element.onresize=()=>peer.videoState.refresh(id);
      }
      const view=peer.videoViews.get(id);view.card.dataset.mid=e.transceiver.mid??'pending';view.card.dataset.member=member.id;view.card.dataset.source=expected?.source??'';videoLayout.setStage(guestPolicy.state.stage,session);
      view.label.textContent=member.name+' · '+(expected?.label||(expected?.kind==='screen'?'Bildschirm':'Kamera'));const layout=videoLayout.views.get(key);if(layout?.sourceNameLabel)layout.sourceNameLabel.textContent=view.label.textContent;view.label.title=resolutionLabel(expected,view.element.videoWidth,view.element.videoHeight);enableScreenInput(peer,id,view);
    };
    peer.videoMounts.set(id,mount);peer.videoState.register(id,e.transceiver);
    e.track.onunmute=()=>peer.videoState.refresh(id);e.track.onended=()=>{peer.videoState.remove(id);peer.videoMounts.delete(id);};
  };
  pc.onsignalingstatechange=()=>peer.videoState.refreshAll();
  pc.onconnectionstatechange = () => {
    if(peers.get(member.id)!==peer||peer.removing)return;
    refreshMediaStatus(); if(pc.connectionState==='connected')void refreshVideoSenders(peer);
    renderParticipants();
    if (['disconnected','failed','closed'].includes(pc.connectionState))remoteControl.disconnected(member.id);
    if (pc.connectionState === 'failed') pc.restartIce();
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') for (const [key, player] of players) if (key.startsWith(member.id + ':')) player.node.port.postMessage({ reset: true });
  };
  void peer.speech.sync().catch(reportError);
  for (const stream of [cameraStream, screenPaused?null:screenStream,...(extraCameras?.streams()??[]),...(extraScreens?.streams()??[])]) if (stream) for (const track of stream.getTracks()) pc.addTrack(track, stream);
  renderParticipants(); return peer;
}
function removePeer(id) {
  const existing=peers.get(id);if(existing){existing.removing=true;existing.controlRecovery?.dispose();}
  remoteControl.disconnected(id);peerMediaRequests.disconnected(id);participantControls.disconnected(id);existing?.speech.close();health.forget(id);
  const peer=peers.get(id); packets+=peer?.workerReceived??0; waitingOutput+=peer?.workerWaiting??0; prerollDiscarded+=peer?.workerPreroll??0; if(peer?.background) peer.pcm.close();
  peer?.repairTx?.clear();peer?.protocol?.clear();peer?.probe?.close(); peer?.videoState.clear(); peer?.receiver.clear(); peer?.pc.close(); peers.delete(id);remoteMix.forget(id);renderRemoteSources();
  channelBridge?.setFallbackNeeded([...peers.values()].some(p=>p.pcm && !p.background),true);
  for (const key of [...players.keys()]) if (key.startsWith(id + ':')) clearPlayer(key);
  for (const card of document.querySelectorAll('.video-card')) if (card.id.startsWith('remote-' + id + '-')) disposeMedia(card.id);
  renderParticipants();
}
function setSessionEnabled(enabled){for(const element of document.querySelectorAll('#session button,#session input,#session select,#session-tools button,#session-tools input,#session-tools select'))if(element.id!=='leave')element.disabled=!enabled;audioOutput?.refresh();}
function endSession() {
  if(ending)return ending;
  ending=(async()=>{
    rememberDevices();participantRemoval.cancel();for(const entry of prejoinCameras)entry.stream.getTracks().forEach(track=>track.stop());prejoinCameras=[];closed=true;peerRecovery.clear();renderRecordingState([]);mediaRecovery.stop();roomChat.reset();chatUnread.reset();const failures=[],attempt=fn=>{try{return fn();}catch(error){failures.push(error);}};
    attempt(()=>guestVideoControls?.close());attempt(()=>videoControls.close());attempt(()=>peerMediaRequests.close());attempt(()=>participantControls.close());for(const card of participantPlaceholders.values())card.remove();participantPlaceholders.clear();
    const recordingEnd=attempt(()=>stopRecording({strict:true}));
    attempt(()=>{waitingMembers=[];waitingUI.reset();arrivalSound.close();$('waiting-message').hidden=true;});attempt(()=>qaSessionStorage.removeItem('8020-session'));attempt(()=>setSessionEnabled(false));
    guestSetup.end();closeGuestSetup();callMenus?.close();
    const report=mediaScope.end();
    attempt(()=>remoteMix.clear());attempt(renderRemoteSources);attempt(()=>configLoader?.stop());attempt(()=>connection?.stop());attempt(()=>clearInterval(controlPulse));
    for(const id of [...peers.keys()])attempt(()=>removePeer(id));
    for(const id of [...sources.keys()])attempt(()=>removeSource(id));
    attempt(stopCamera);attempt(()=>screenPreview?.stop());
    const results=await closeMediaTasks([attempt(stopScreen),Promise.resolve(recordingEnd).then(()=>audio.close())],{milliseconds:37000});
    for(const result of results){if(result.status==='rejected')failures.push(result.reason);else if(Array.isArray(result.value))for(const child of result.value)if(child.status==='rejected')failures.push(child.reason);}
    attempt(()=>channelBridge?.close());context=null;
    cleanupReport={streams:report.streams,tracks:report.tracks,liveTracks:report.liveTracks,errors:report.errors.length+failures.length};
    notice(cleanupReport.liveTracks?'Raumzugang beendet. Lokale Spuren konnten nicht vollständig beendet werden. Bitte diese Seite oder App schließen.':cleanupReport.errors?'Raumzugang beendet. Lokale Aufnahmen gestoppt; Freigabe nicht vollständig bestätigt. Bitte diese Seite oder App schließen.':'Raumzugang beendet. Lokale Aufnahmen wurden beendet. Bitte erneut beitreten.');
    refreshMediaStatus();showMetrics();showAfterCall();return cleanupReport;
  })();return ending;
}
function showAfterCall(){
 if(!closed||!recordingURL&&!recordingSavedToFile&&!roomRecorder.stopping)return false;
 $('after-call-title').textContent=recordingSavedToFile?'Aufnahme':'Aufnahme sichern';$('after-call-note').hidden=recordingSavedToFile||$('record-status').dataset.browserStored==='true';$('session').hidden=true;$('entry').hidden=true;$('host-policy').hidden=true;$('after-call').hidden=false;$('recording-panel').hidden=false;$('record-preview').controls=true;$('record-file').disabled=false;refreshRecordingDownloadAccess();document.body.classList.remove('guest-locked');document.querySelector('header').inert=false;return true;
}
function loadConfiguration() {
  if(closed)return;
  configLoader?.stop();
  configLoader=new RoomConfig({url:serviceURL('/api/config'),onState:refreshMediaStatus,onError:reportError,
    onDenied:()=>endSession(),onReady:(value,{refresh=false}={})=>{if(closed)return;config=qaProxyPort===null?value:{...value,...directProbeConfig(value,qaProxyPort)};if(refresh){const result=updatePeerIce(peers.values(),config.iceServers,qaRelay?'relay':config.iceTransportPolicy);if(result.failed.length)connection?.restart('Relay credentials updated; peer rebuild required',{preserveMedia:false});}else{connect();void devices().catch(reportError);}}});
  configLoader.start(session);
}
function connect() {
  if(closed)return;
  connection?.stop();
  connection=new SignalingSession({
    url:serviceOrigin.replace(/^http/,'ws')+'/signal',token:()=>session.token,resume:true,
    onState:refreshMediaStatus,onError:reportError,
    onDisconnect:(event={})=>{if(!event.preserveMedia){recordingAccess.disconnect();if(roomRecorder.active)roomRecorder.render();for(const id of [...peers.keys()])removePeer(id);}refreshMediaStatus();},
    onResumeExpired:()=>{recordingAccess.disconnect();if(roomRecorder.active)roomRecorder.render();for(const id of [...peers.keys()])removePeer(id);refreshMediaStatus();},
    onEnded:event=>finishHostEnded({event,role:session?.role,end:endSession,settle:()=>recordingHistoryLifecycle.settle(),safeToNavigate:()=>!recordingURL||recordingSavedToFile||$('record-status').dataset.browserStored==='true',home:appHome,base:location.href,navigate:url=>{location.href=url;},prompt:()=>showHostEndedPrompt(document)}).then(({report,returned})=>{if(!returned&&event?.code===4006&&!report.liveTracks&&!report.errors)notice('Der Gastzugang wurde freigegeben. Lokale Aufnahmen wurden beendet.');return report;}),
    onMessage:data=>{
    if(data.type==='waiting'){session.waiting=true;qaSessionStorage.setItem('8020-session',JSON.stringify(session));$('waiting-message').hidden=true;setSessionEnabled(false);refreshMediaStatus();return;}
    if(data.type==='admitted'||data.type==='welcome'&&session.waiting){session.waiting=false;qaSessionStorage.setItem('8020-session',JSON.stringify(session));$('waiting-message').hidden=true;connection.stop();loadConfiguration();return;}
    if(data.type==='waiting-list'){if(session.role==='host'){const list=data.waiting??[];waitingMembers=list;waitingUI.update(list);callMenus?.refresh();$('show-waiting-room').hidden=!list.length;$('show-waiting-room').textContent='Warteraum öffnen ('+list.length+')';}return;}
    if (data.type === 'welcome') {
      if(typeof data.locked==='boolean'){$('lock').dataset.locked=String(data.locked);setControlIcon($('lock'),'lock',data.locked?'Raum entsperren':'Raum sperren');$('lock').setAttribute('aria-pressed',String(data.locked));}
      void roomChat.refresh();
      if(data.policy)guestPolicy.update(data.policy);
      session = { ...session, ...data.self };sessionActivity.connected();void recordDiagnosticDevices();if(data.roomInfo?.slug)applyRoomName(data.roomInfo);roomNameEditor.refresh();
      const firstAccess=!mediaScope.active;mediaScope.authorize(session.id);mediaRecovery.begin(session.id);if(firstAccess){const access=session,version=guestPolicy.state.version,setup=guestSetup.begin(session,guestPolicy);setSessionEnabled(true);const devicesReady=sessionAudioMode.reconcile().then(()=>queueSelectedDevices()).then(()=>{if(setup)showGuestSetup();}),screensReady=adoptPrejoinScreen();void Promise.allSettled([devicesReady,screensReady]).then(()=>reconcileRestoredStage({policy:guestPolicy,access,version,tracks:[cameraStream,screenStream,...(extraCameras?.streams()??[]),...(extraScreens?.streams()??[])].filter(Boolean).flatMap(stream=>stream.getVideoTracks()),save:savePolicy,current:()=>closed?null:session,changed:()=>{applyGuestPolicy();for(const peer of peers.values())void refreshVideoSenders(peer);}})).catch(reportError);}
      if(mediaRecovery.snapshot().lastReason)notice('Raumzugang erneut bestätigt. Ton und Bild am Empfang prüfen.');
      reconcilePeerMembership(peers,data.peers,data.resumed===true,{remove:removePeer,create:createPeer});
      for(const peer of peers.values())if(['failed','closed'].includes(peer.pc?.connectionState)||peer.control?.readyState==='closed'||peer.pcm?.readyState==='closed')peerRecovery.request(peer.id,'channel-closed');
      refreshMediaStatus();renderParticipants();$('recording-panel').hidden=false;$('record-start').disabled=!may('recording');applyGuestPolicy();renderRecordingState(data.recordings??[]);void roomRecordingHistory.refresh();void recordingAccess.connect({retained:data.resumed===true&&(data.recordings??[]).some(value=>value.id===session.id)}).catch(error=>{if(roomRecorder.active)$('record-status').textContent='Aufnahme läuft nur lokal: Erneute Aufnahmemeldung fehlgeschlagen. '+error.message;});
    } else if(data.type==='chat-changed')void roomChat.refresh();
    else if (data.type === 'peer-joined'){const old=peers.get(data.peer.id);if(old&&data.peer.mediaSession&&!sameMediaPage(old,data.peer))removePeer(data.peer.id);createPeer(data.peer);}
    else if (data.type === 'peer-left') removePeer(data.id);
    else if (data.type === 'locked') { $('lock').dataset.locked = String(data.locked); setControlIcon($('lock'),'lock',data.locked?'Raum entsperren':'Raum sperren');$('lock').setAttribute('aria-pressed',String(data.locked)); }
    else if(data.type==='room-name')applyRoomName(data);
    else if(data.type==='qa-activity'){if(session?.role==='host')void sessionActivity.receive(data.from,data.events,{stream:data.stream,receivedAt:data.receivedAt,role:data.role}).then(stored=>{if(stored)command({type:'qa-activity-received',from:data.from,stream:data.stream,sequence:data.events.at(-1)?.sequence});}).catch(reportError);}
    else if(data.type==='qa-activity-ack'){sessionActivity.acknowledge(data);}
    else if(data.type==='audio-mode-result'){if(session?.role==='host'&&data.version===guestPolicy.state.version&&data.desired===participantAudioMode(guestPolicy.state,data.id)){const peer=peers.get(data.id);if(peer){peer.audioModeState={phase:data.phase,actual:data.actual,desired:data.desired};if(data.phase==='failed')notice('Audiomodus bei '+peer.member.name+' nicht übernommen.');}}}
    else if(data.type==='room-policy'){guestPolicy.update(data.policy);applyGuestPolicy();for(const peer of peers.values())void refreshVideoSenders(peer);policyUI.refresh(policyPeers());}
    else if(data.type==='host-media')void receiveHostMedia(data);
    else if(data.type==='participant-result')confirmHostMedia(data);
    else if(data.type==='recording-history-changed')void roomRecordingHistory.refresh();
    else if(data.type==='recording-state')renderRecordingState(data.recordings??[]);
    else if(data.type==='recording-revoked'){void stopRecording();notice('Der Gastgeber hat die Aufnahmefreigabe beendet.');}
    else if (data.type === 'error') notice(data.error);
    else if (data.type === 'signal') {
      if(data.payload?.kind==='restart'){peerRecovery.receive(data.from,data.payload);return;}
      const peer = peers.get(data.from);if(!peer)return;if(!peerRecovery.accepts(peer,data.payload)){peer.rejectedSignals??=[];peer.rejectedSignals.push({kind:data.payload?.kind,link:typeof data.payload?.link==='string'?data.payload.link.slice(0,80):'initial'});if(peer.rejectedSignals.length>8)peer.rejectedSignals.shift();markNegotiation(peer,'stale-signal-ignored');return;}
      peer.chain = peer.chain.then(async () => {
        if(peers.get(peer.id)!==peer||peer.removing)return;
        const { pc } = peer, payload = data.payload;
        if (payload.kind === 'offer' || payload.kind === 'answer') {
          const collision = payload.kind === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
          peer.ignoreOffer = !peer.polite && collision; if (peer.ignoreOffer){markNegotiation(peer,'colliding-offer-ignored'); return;}
          markNegotiation(peer,'remote-'+payload.kind+'-start');await pc.setRemoteDescription(payload.description);markNegotiation(peer,'remote-'+payload.kind+'-applied'); void refreshVideoSenders(peer);
          for (const candidate of peer.candidates.splice(0)){markNegotiation(peer,'queued-candidate-start'); await pc.addIceCandidate(candidate);markNegotiation(peer,'queued-candidate-applied');}
          if (payload.kind === 'offer') { peer.codecPreference=configureVideoCodec(pc,preferredTestVideoCodec);peer.audioRedundancy=configureAudioRedundancy(pc,qaOpusRed);applyAdaptiveAudioPreference(peer);markNegotiation(peer,'local-answer-start'); if(!await setCompatibleLocalDescription(pc,{opusStereo:true,current:()=>!closed&&peers.get(peer.id)===peer&&!peer.removing}))return;markNegotiation(peer,'local-answer-ready'); const sent=signal(peer, { kind: 'answer', description: pc.localDescription });markNegotiation(peer,sent?'local-answer-sent':'local-answer-not-sent'); }
        } else if (payload.kind === 'candidate' && !peer.ignoreOffer) {
          countSignaledCandidate(peer.iceSignaled,'remote',payload.candidate);
          if (pc.remoteDescription){markNegotiation(peer,'candidate-start'); await pc.addIceCandidate(payload.candidate);markNegotiation(peer,'candidate-applied');} else {peer.candidates.push(payload.candidate);markNegotiation(peer,'candidate-queued');}
        }
      }).catch(error=>{markNegotiation(peer,'remote-signal-error');if(peers.get(peer.id)===peer&&!peer.removing){if(recoverableNegotiationFailure(error)&&peerRecovery.request(peer.id,'negotiation-failed'))return;reportError(error);}});
    }
    }
  });
  connection.start();
}
async function addSource(deviceId,{authority}={}) {
  if(!audioAllowed('sources',authority)||!audioAllowed('microphone',authority))throw Error('Mikrofonbedienung vom Gastgeber gesperrt.');
  const ticket=mediaScope.ticket();
  if (sources.size >= 8) throw new Error('Höchstens acht gleichzeitige Audioquellen.');
  const captured=await acquireAudioSource(deviceId),stream=captured.stream;
  if(!mediaScope.current(ticket)||!audioAllowed('sources',authority)||!audioAllowed('microphone',authority)||sources.size>=8||!stream.getAudioTracks()[0]){releaseAudioSource(captured);throw Error('Audioquelle nicht übernommen: Raumzugang, Freigabe oder Quellenanzahl hat sich geändert.');}
  const actualId = inputSourceKey(stream);
  if (actualId && [...sources.values()].some(s => !s.unavailable&&inputSourceKey(s.stream) === actualId)) {
    releaseAudioSource(captured); throw new Error('Diese Audioquelle ist bereits hinzugefügt.');
  }
  return registerSource(stream,captured.cleanup,{ticket,deviceId,initial:preferredDevices.sources?.find(s=>s.deviceId===deviceId),assertAllowed:()=>{if(!audioAllowed('sources',authority)||!audioAllowed('microphone',authority))throw Error('Audioauswahl wurde inzwischen gesperrt.');}});
}
function releaseAudioSource(captured){captured.cleanup?.();captured.stream.getTracks().forEach(track=>track.stop());}
async function acquireAudioSource(deviceId,channel=preferredDevices.inputChannels?.[deviceId]??null,requestedMode=mode){
 let captured;
 await requestMediaStream(async()=>{captured=await captureAudioInput(navigator.mediaDevices,deviceId,{audio:deviceConstraints(deviceId,requestedMode),channel});return captured.stream;},{release:()=>releaseAudioSource(captured)});
 if(requestedMode==='speech'&&captured.stream.getAudioTracks()[0]?.getSettings?.().echoCancellation!==true){releaseAudioSource(captured);throw Error('Echofilter vom Audiogerät nicht bestätigt.');}
 return captured;
}
function validateSourceInput(stream,id){
 const track=stream.getAudioTracks()[0];if(!track||track.readyState!=='live')throw new Error('Das neue Gerät liefert keine aktive Audiospur.');
 const actual=inputSourceKey(stream);if(actual&&[...sources.values()].some(source=>source.id!==id&&!source.unavailable&&inputSourceKey(source.stream)===actual))throw new Error('Dieses Gerät wird bereits von einer anderen Audioquelle verwendet.');
}
async function replaceAudioSource(id,acquire,{authority}={}){
 if(!audioAllowed('sources',authority))throw Error('Gerätewechsel vom Gastgeber gesperrt.');
 try{
  const previous=sources.get(id)?.deviceId,result=await sourceSwitch.replace(id,async()=>({...await acquire(),assertAllowed:()=>{if(!audioAllowed('sources',authority))throw Error('Audioauswahl wurde inzwischen gesperrt.');}}));result.source.deviceId=inputDeviceId(result.source.stream)??result.source.deviceId;preferredDevices.inputs=(preferredDevices.inputs??[]).map(value=>value===previous?result.source.deviceId:value);preferredDevices.inputChannels??={};if(result.source.selectedChannel!==null&&result.source.selectedChannel!==undefined)preferredDevices.inputChannels[result.source.deviceId]=result.source.selectedChannel;else delete preferredDevices.inputChannels[result.source.deviceId];rememberDevices();
  notice(result.cleanupErrors.length?'Audioquelle gewechselt; das Beenden des alten Geräts konnte nicht vollständig bestätigt werden.':'Audioquelle gewechselt. Name, Lautstärke und Stummschaltung bleiben erhalten. Empfang bitte prüfen.');
  void devices().catch(()=>notice('Audioquelle gewechselt; die Geräteliste konnte nicht aktualisiert werden.'));return result.source;
 }catch(error){if(error.code==='SOURCE_SWITCH_CANCELLED'||error.code==='MEDIA_SCOPE_ENDED'||closed&&ending)return;if(sources.get(id)?.unavailable)notice('Quelle derzeit nicht verfügbar. Deine Einstellungen bleiben erhalten. Bitte ein verfügbares Gerät wählen.');else if(error.rollbackIncomplete)notice('Gerätewechsel und Rücknahme nicht vollständig. Die betroffene Quelle wurde beendet; bitte erneut hinzufügen.');else notice('Gerätewechsel fehlgeschlagen. Die bisherige Auswahl bleibt erhalten. '+(error.message??''));}
}
function populateSourceDevices(source){
 const select=source.deviceSelect;if(!select)return;const wanted=source.deviceChoice??source.stream.getAudioTracks()[0].getSettings().deviceId;
 select.replaceChildren();for(const [index,device]of inputDevices.entries()){const option=document.createElement('option');option.value=device.deviceId;option.textContent=device.label||'Audioquelle '+(index+1);select.append(option);}
 if(wanted&&![...select.options].some(option=>option.value===wanted)){const missing=new Option('Ausgewähltes Gerät · nicht verfügbar',wanted);missing.disabled=true;select.append(missing);}if([...select.options].some(option=>option.value===wanted))select.value=wanted;
 const disabled=sourceSwitch.pending.has(source.id)||!inputDevices.length;select.disabled=disabled;if(source.deviceButton)source.deviceButton.disabled=disabled;
}
async function makeSyntheticInput(ticket=mediaScope.ticket(),separateChannels=false){
 const ctx=await audioContext();mediaScope.assert(ticket);const oscillator=ctx.createOscillator(),gain=ctx.createGain(),output=ctx.createMediaStreamDestination();
 gain.gain.value=.015;oscillator.frequency.value=440+sources.size*110;
 let second,merger;if(separateChannels){merger=ctx.createChannelMerger(2);second=ctx.createOscillator();oscillator.frequency.value=440;second.frequency.value=880;oscillator.connect(merger,0,0);second.connect(merger,0,1);merger.connect(gain).connect(output);second.start();}else oscillator.connect(gain).connect(output);oscillator.start();
 return{stream:output.stream,synthetic:true,cleanup:()=>{oscillator.stop();oscillator.disconnect();second?.stop();second?.disconnect();merger?.disconnect();gain.disconnect();}};
}
function installCaptureGraph(source,ctx){
  prepareCaptureGraph(source,ctx);activateCaptureGraph(source,ctx);
}
function prepareCaptureGraph(source,ctx){
  const graph=createCaptureGraph(ctx,source.stream,data=>{
      // Frames already queued on the main port before Worklet binding must not
      // race the Worker's source state or use an uninitialised main revision.
      if(source.captureInWorker || source.graph!==graph || mode!=='lossless' || source.muted || source.unavailable || sources.get(source.id)!==source)return;
      const delay = Math.max(0, (ctx.currentTime - (data.frame + data.samples.length / data.channels) / data.rate) * 1000);
      maxCaptureDelay = Math.max(maxCaptureDelay, delay); if (delay > 100) lateCaptureBlocks++; showMetrics();
      source.channels = data.channels;const sequence=source.sequence++;
      // Both values use this same AudioContext render clock, including pauses.
      if(delay>80){captureExpiredPackets++;captureExpiredMs+=data.samples.length/data.channels/data.rate*1000;return;}
      const packet = encodePCM({ ...data, source: source.id, sequence,revision:source.revision });
      for (const p of peers.values()) if (p.pcm?.readyState === 'open') {
        const maxQueue = pcmQueueBudget(sources.values(), data.rate);
        if(p.background) { p.pcm.send(packet,maxQueue); continue; }
        p.protocol?.progress(packet);
        p.peakBuffered = Math.max(p.peakBuffered, p.pcm.bufferedAmount);
        if (p.pcm.bufferedAmount > maxQueue) { p.skipped++;p.sendMetrics?.record(packet,'backlog'); recordBacklog(p); continue; }
        p.pcm.send(packet,maxQueue);
      }

  },{gainDb:source.gainDb??0,channel:source.selectedChannel??null,smallPackets,onMeter:data=>{if(source.graph===graph&&sources.get(source.id)===source)updateSourceMeter(source,data);},onIssue:value=>{
    if(sources.get(source.id)!==source||source.unavailable)return;
    recordIssue('native-input-'+value.kind);
    if(performance.now()-(source.nativeNoticeAt??-Infinity)>10000){source.nativeNoticeAt=performance.now();notice(value.kind==='expired'?'Audioeingang verzögert; veraltete Daten ausgelassen.':'Audioeingang meldet fehlende Daten.');}
  },onFault:()=>{source.captureFailed=true;if(sources.get(source.id)!==source)return;markSourceUnavailable(source);recordIssue('capture-processor-error');notice('Audioaufnahme ausgefallen. Einstellungen bleiben erhalten; bitte Gerät wechseln.');}});
  source.graph=graph;source.captureFailed=false;source.input=graph.input;source.capture=graph.capture;source.silent=graph.silent;source.owned.observe(graph.voice.stream);
  if(source.testChannels){source.capture.channelCountMode='explicit';source.capture.channelCount=source.testChannels;}
}
async function selectSourceChannel(source,channel,{authority}={}){
 if(!audioAllowed('sources',authority)||!audioAllowed('microphone',authority))throw Error('Kanalwahl vom Gastgeber gesperrt.');
 if(source.unavailable||!source.graph)throw Error('Audioquelle nicht verfügbar.');
 if(nativeInputFor(source.stream)){const result=await replaceAudioSource(source.id,()=>acquireAudioSource(source.deviceId,channel),{authority});if(!result)throw Error('Eingangskanal konnte nicht gewechselt werden.');source=result;}
 else{source.graph.setChannel(channel);source.selectedChannel=channel;activateCaptureGraph(source,source.graph.context);}
 if(!source.synthetic&&source.deviceId){preferredDevices.inputChannels??={};if(channel===null)delete preferredDevices.inputChannels[source.deviceId];else preferredDevices.inputChannels[source.deviceId]=channel;writePreferences(qaLocalStorage,preferredDevices);deviceCheck?.channel(source.deviceId,channel,source.graph.channelCount);}
}
function activateCaptureGraph(source,ctx){
  if(source.captureFailed)throw new Error('Der neue Aufnahmeweg ist ausgefallen.');
  updateSpeechStream(source);
  if(++graphRevision>=4294967296)throw new Error('Audioquellen-Version erschöpft');source.revisionBase=graphRevision*1048576;
  source.captureInWorker=!!channelBridge?.bindCapture(source.id,source.capture.port,mode==='lossless'&&!source.muted,performance.timeOrigin+performance.now()-ctx.currentTime*1000,source.revisionBase);
  publishSource(source.id,mode==='lossless'&&!source.muted);announceSources();
}
function markSourceUnavailable(source){
 if(sources.get(source.id)!==source)return;
 source.unavailable=true;source.meter=null;
 // A rollback can restore an unavailable row while the failed candidate still
 // owns the Worker binding for this ID. Detach by ID even on the main path.
 channelBridge?.detachCapture(source.id);source.captureInWorker=false;source.revisionBase=++graphRevision*1048576;
 publishSource(source.id,false);const errors=source.owned.dispose();
 for(const peer of peers.values())void peer.speech.sync().catch(reportError);
 renderSources();if(errors.length)notice('Aufnahme beendet; vollständige Gerätefreigabe bitte prüfen.');
}
function watchSourceTrack(source){source.stream.getAudioTracks()[0].onended=()=>{if(sources.get(source.id)!==source)return;markSourceUnavailable(source);notice('Eine Audioquelle wurde getrennt. Einstellungen bleiben erhalten; bitte ein verfügbares Gerät wählen.');};}
async function registerSource(stream, cleanup = () => {}, {synthetic=false,ticket,deviceId,initial,assertAllowed}={}) {
  const owned=mediaScope.own(stream,cleanup,ticket);let source;
  try {
    const ctx = await audioContext();mediaScope.assert(owned.ticket);assertAllowed?.();
    if (sources.size >= 8) throw new Error('Höchstens acht gleichzeitige Audioquellen.');
    const track = stream.getAudioTracks()[0], id = crypto.getRandomValues(new Uint32Array(1))[0];
    source={id,stream,owned,synthetic,deviceId,selectedChannel:nativeInputFor(stream)?nativeInputFor(stream).channel:preferredDevices.inputChannels?.[deviceId]??null,sequence:0,muted:initial?.muted===true||preferredDevices.microphoneEnabled===false,gainDb:initial?.gainDb??0,name:synthetic?'Prüfton '+(sources.size+1):nativeInputFor(stream)?.name||track.label||'Audioquelle '+(sources.size+1)};if(initial?.name)source.name=initial.name;track.enabled=!source.muted;sources.set(id,source);owned.addCleanup(()=>source.graph?.dispose());installCaptureGraph(source,ctx);
    if(mode!=='lossless')await Promise.all([...peers.values()].map(peer=>peer.speech.sync()));
    mediaScope.assert(owned.ticket);
    watchSourceTrack(source);
    if(!synthetic&&!restoringDevices)preferredDevices.inputs=[...new Set([...(preferredDevices.inputs??[]),deviceId??track.getSettings().deviceId])].filter(Boolean);
    renderSources();
    // A device-list refresh is secondary to an already working capture graph.
    await devices().catch(()=>{if(mediaScope.current(owned.ticket))notice('Audioquelle aktiv. Die Geräteliste konnte nicht aktualisiert werden.');});
  }catch(error){if(source&&sources.has(source.id))removeSource(source.id);else owned.dispose();throw error;}
}
function removeSource(id) {
  const source = sources.get(id); if (!source) return;
  sources.delete(id);if(!closed&&!restoringDevices&&!source.synthetic)preferredDevices.inputs=(preferredDevices.inputs??[]).filter(value=>value!==(source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId));const errors=[...sourceSwitch.cancel(id),...source.owned.dispose()];if(errors.length&&!closed)notice('Audioquelle wurde beendet; Freigabe bitte prüfen.');
  for(const peer of peers.values())void peer.speech.sync().catch(reportError);
  if(!source.captureInWorker)publishSource(id,false); renderSources();
}
function updateSourceMeter(source,data){
  if(data&&[data.peak,data.rms].every(value=>Number.isFinite(value)&&value>=0)){source.meter=data;source.meterAt=performance.now();}
  const value=source.muted||source.unavailable?{peak:0,rms:0,clipped:0}:source.meter;
  deviceCheck?.level(source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId,{channelCount:source.graph?.channelCount,peak:value?.peak??0,rms:value?.rms??0,db:value?.peak>0?20*Math.log10(value.peak):-Infinity});
  if(!source.levelMeter||!source.levelText)return;
  const db=value?.peak>0?20*Math.log10(value.peak):-Infinity,rms=value?.rms>0?20*Math.log10(value.rms):-Infinity;
  source.levelMeter.value=Number.isFinite(db)?Math.max(-60,Math.min(0,db)):-60;
  source.levelText.textContent=value?`Signal nach Regler: Spitze ${Number.isFinite(db)?db.toFixed(1):'−∞'} dBFS · Mittel ${Number.isFinite(rms)?rms.toFixed(1):'−∞'} dBFS`:'Signalpegel wird gemessen.';
}
function renderSources() {
  rememberDevices();refreshQuickMedia();
  $('sources').replaceChildren();
  for (const source of sources.values()) {
    const track = source.stream.getAudioTracks()[0], settings = track.getSettings();
    const row = document.createElement('div'); row.className = 'source mixer-strip';row.dataset.sourceId=String(source.id);row.dataset.sourceRevision=String(source.revisionBase); const label = document.createElement('p');
    label.textContent = `${track.label || 'Audioquelle'} · ${settings.sampleRate ?? '?'} Hz · ${settings.channelCount ?? '?'} Kanäle`;
    if(source.unavailable){const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Gerät nicht verfügbar. Name, Lautstärke und Stummschaltung bleiben gespeichert. Bitte ein verfügbares Gerät wählen.';row.append(status);}
    const mute = document.createElement('button');mute.dataset.guestFeature='microphone'; mute.className = 'secondary'; mute.textContent = source.muted ? 'Ton einschalten' : 'Stummschalten';
    mute.onclick = () => { source.muted = !source.muted; track.enabled = !source.muted&&!source.unavailable; publishSource(source.id, mode === 'lossless' && !source.muted); renderSources(); };
    const remove = document.createElement('button'); remove.className = 'secondary'; remove.textContent = 'Entfernen';remove.dataset.guestFeature='sources'; remove.onclick = () => removeSource(source.id);
    const deviceLabel=document.createElement('label'),deviceSelect=document.createElement('select'),deviceButton=document.createElement('button');deviceLabel.textContent='Neues Gerät';deviceLabel.dataset.guestFeature='sources';deviceButton.dataset.guestFeature='sources';deviceSelect.setAttribute('aria-label','Neues Gerät für '+source.name);deviceLabel.append(deviceSelect);source.deviceSelect=deviceSelect;source.deviceButton=deviceButton;
    deviceSelect.onchange=()=>{source.deviceChoice=deviceSelect.value;};deviceButton.className='secondary';deviceButton.textContent='Gerät wechseln';deviceButton.setAttribute('aria-label','Gerät wechseln für '+source.name);
    deviceButton.onclick=()=>{const deviceId=deviceSelect.value;void replaceAudioSource(source.id,()=>acquireAudioSource(deviceId));};
    const nameLabel=document.createElement('label');nameLabel.textContent='Quellenname';nameLabel.dataset.guestFeature='sources';
    const name=document.createElement('input');name.value=source.name;name.maxLength=64;name.setAttribute('aria-label','Quellenname '+source.name);
    name.oninput=()=>{source.name=name.value.slice(0,64);volume.setAttribute('aria-label','Sendelautstärke '+source.name);source.levelMeter?.setAttribute('aria-label','Signalpegel '+source.name);deviceSelect.setAttribute('aria-label','Neues Gerät für '+source.name);deviceButton.setAttribute('aria-label','Gerät wechseln für '+source.name);source.switchTestButton?.setAttribute('aria-label','Prüfquelle ersetzen für '+source.name);announceSources();};name.onchange=announceSources;nameLabel.append(name);
    const volumeLabel=document.createElement('label'),volumeText=document.createElement('span'),volume=document.createElement('input');
    volume.type='range';volume.min='-60';volume.max='20';volume.step='1';volume.value=source.gainDb;volume.setAttribute('aria-label','Sendelautstärke '+source.name);
    const gainLabel=()=>volumeText.textContent=`Sendelautstärke: ${source.gainDb>0?'+':''}${source.gainDb} dB`;
    gainLabel();volume.oninput=()=>{try{const db=Number(volume.value);if(!source.unavailable)source.graph.setGainDb(db);source.gainDb=db;gainLabel();}catch(error){reportError(error);}};volume.onchange=announceSources;volumeLabel.dataset.guestFeature='sourceMix';volumeText.hidden=true;volumeLabel.append(volumeText,volume);decorateVolumeFader(volume);
    const unity=document.createElement('button');unity.className='secondary';unity.textContent='0 dB';unity.dataset.guestFeature='sourceMix';unity.onclick=()=>{if(!source.unavailable)source.graph.setGainDb(0);source.gainDb=0;volume.value=0;gainLabel();decorateVolumeFader(volume).refresh();announceSources();};
    const meter=document.createElement('meter');meter.min=-60;meter.max=0;meter.low=-12;meter.high=-3;meter.optimum=-60;meter.setAttribute('aria-label','Signalpegel '+source.name);
    const meterText=document.createElement('p');meterText.className='muted source-level';source.levelMeter=meter;source.levelText=meterText;
    const heading=document.createElement('strong');heading.className='source-name';heading.textContent=source.name;
    const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Quelle einstellen';details.dataset.guestFeature='sources';details.append(summary,nameLabel,label,deviceLabel,deviceButton,unity,remove);
    name.addEventListener('input',()=>{heading.textContent=source.name;});
    if(source.graph?.channelCount>1){const channelSelect=document.createElement('select');channelSelect.setAttribute('aria-label','Kanal für '+source.name);channelSelect.dataset.guestFeature='sources microphone';fillChannelOptions(channelSelect,source.graph.channelCount,{limit:nativeInputFor(source.stream)?64:32});channelSelect.value=source.selectedChannel===null||source.selectedChannel===undefined?'':String(source.selectedChannel);channelSelect.onchange=async()=>{channelSelect.disabled=true;try{await selectSourceChannel(source,parseChannelSelection(channelSelect.value));notice('Kanal übernommen.');}catch(error){channelSelect.value=source.selectedChannel===null||source.selectedChannel===undefined?'':String(source.selectedChannel);reportError(error);}finally{channelSelect.disabled=false;}};details.append(channelSelect);}
    row.append(heading,meter,volumeLabel,mute,meterText,details);populateSourceDevices(source);updateSourceMeter(source,source.meter);

    if(testMode && source.synthetic&&!source.unavailable){const channels=document.createElement('button');channels.dataset.guestFeature='sources';channels.className='secondary';channels.textContent=source.testChannels===1?'Stereo prüfen':'Mono prüfen';channels.onclick=()=>{source.testChannels=source.testChannels===1?2:1;source.capture.channelCountMode='explicit';source.capture.channelCount=source.testChannels;renderSources();notice(`Synthetischer Aufnahmeweg auf ${source.testChannels} Kanäle gestellt. Tatsächliche Empfangsausgabe getrennt ablesen.`);};row.append(channels);}
    if(testMode&&source.synthetic){const swap=document.createElement('button');swap.dataset.guestFeature='sources';swap.className='secondary';swap.textContent='Prüfquelle ersetzen';swap.setAttribute('aria-label','Prüfquelle ersetzen für '+source.name);swap.onclick=()=>void replaceAudioSource(source.id,()=>makeSyntheticInput());source.switchTestButton=swap;row.append(swap);}
    if(testMode&&source.synthetic&&!source.unavailable){const lost=document.createElement('button');lost.dataset.guestFeature='sources';lost.className='secondary';lost.textContent='Quelle testweise trennen';lost.setAttribute('aria-label','Quelle testweise trennen für '+source.name);lost.onclick=()=>markSourceUnavailable(source);row.append(lost);}
    if(sourceSwitch.pending.has(source.id)){for(const element of row.querySelectorAll('input,button,select'))if(element!==remove)element.disabled=true;const pending=document.createElement('p');pending.setAttribute('role','status');pending.textContent='Audioquelle wird geprüft …';row.append(pending);}
    $('sources').append(row);
  }
  announceSources();refreshMediaStatus();
  if(typeof policyUI!=='undefined')policyUI.refresh(policyPeers());
  if(typeof hdToggle!=='undefined')hdToggle.value=session?.role==='host'?(guestPolicy.state.audioMode??mode):mode;
  $('quality').textContent = mode === 'lossless' ? 'Float32-PCM ohne verlustbehafteten Codec. Musikpakete haben für geringe Verzögerung eine kurze Sende-Frist. Paketverluste und Verwerfungen werden angezeigt; vollständige Zustellung und Geräte-Bitgenauigkeit sind nicht zugesagt.' : mode==='speech'?'Opus mit bestätigter Echounterdrückung.':'Opus ohne Audiofilter.';
  if(lifetime!==60)$('quality').textContent+=' Entwicklungsprüfung: Sende-Frist '+lifetime+' ms. Frische und Ende-zu-Ende-Latenz sind nicht bestätigt.';
  if(noRetry)$('quality').textContent+=' Entwicklungsprüfung: keine Wiederholungsversuche; bessere Netzstabilität ist nicht nachgewiesen.';
  if(smallPackets)$('quality').textContent+=' Entwicklungsprüfung: kleine PCM-Nachrichten; bessere Netzstabilität ist nicht nachgewiesen.';
}
let recordingStopping=false,recordingBusy=false,recordingURL=null,reviewURL=null,recordingSavedToFile=false;
const recordingSave=mountRecordingSave({link:$('record-download'),status:$('record-download-status'),pickerButton:$('record-save-as'),pickFile:window.showSaveFilePicker?.bind(window),subscribeNative:native?.onRecordingDownload,allowed:()=>closed||session?.role!=='guest'||may('recording'),onState:result=>sessionActivity?.record({kind:'media',action:'record-save',phase:result==='error'?'failed':result==='saved'?'confirmed':'observed',result})});
const recordingAccess=new RecordingAccess({announce:active=>roomPost('/api/recording',{active,...(active&&recordingHistoryLifecycle.intent?{recordingId:recordingHistoryLifecycle.intent.id}:{})}),allowed:()=>!closed&&may('recording'),onChange:remote=>{if(roomRecorder.active){roomRecorder.render();$('record-status').textContent=remote?'Aufnahme läuft · Raumfreigabe erneut bestätigt · '+recordingContainer(roomRecorder.mime).label+' mit komprimiertem Ton.':'Aufnahme läuft nur lokal · Raumverbindung und Aufnahmemeldung werden erneut geprüft. Fremde Bild- und Tonquellen fehlen bis zur Bestätigung.';}}});
const recordingSize=bytes=>bytes<1024*1024?Math.ceil(bytes/1024)+' KB':Math.round(bytes/1024/1024)+' MB';
async function postRecordingHistory(access,input,{owned=false}={}){const response=await fetch(serviceURL(owned?'/api/owned-recordings':'/api/recording-history'),{method:'POST',headers:{'Content-Type':'application/json',...(!owned?{Authorization:'Bearer '+access.token}:{})},body:JSON.stringify({...input,...(owned?{room:access.room,ownerKey:access.ownerKey}:{})}),signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok)throw Error(value.error??'Aufnahmeindex nicht erreichbar.');return value;}
const recordingHistoryLifecycle=new RecordingHistoryLifecycle({post:postRecordingHistory,onError:error=>{const status=$('record-history-status');if(status)status.textContent='Raumliste nicht synchronisiert: '+error.message;},changed:()=>void roomRecordingHistory?.refresh()});
const roomRecorder=new SessionRecorder({audioPriority:()=>guestPolicy.state.audioPriority===true,preferH264:preferTestRecordingH264,context:()=>context,canvas:document.createElement('canvas'),onStopped:()=>{void recordingHistoryLifecycle.finish({bytes:roomRecorder.bytes,state:'interrupted'});void roomRecordingHistory?.refresh();if(session)void recordingAccess.stop().catch(()=>{});syncRecordingButton();if(!closed)workspace.open('record');},onState:(_state,message)=>{$('record-status').textContent=message;syncRecordingButton();},onFinished:result=>{
 if(!result.historyReplay)void recordingHistoryLifecycle.finish({bytes:result.bytes,state:result.incomplete?'interrupted':'complete',durationMs:result.durationMs});
 if(recordingURL){URL.revokeObjectURL(recordingURL);recordingURL=null;}syncRecordingButton();
 if(result.file?.exportRequired)queueMicrotask(()=>void roomRecordingHistory?.refresh());recordingSavedToFile=result.savedToFile===true;$('record-status').dataset.browserStored=String(result.file?.exportRequired===true);
 if(result.savedToFile){$('record-status').dataset.saved='true';$('record-status').textContent='Gespeichert · '+recordingSize(result.bytes);$('record-status').title=result.file?.path??'';if(closed)showAfterCall();return;}
 recordingURL=URL.createObjectURL(result.blob);const download=$('record-download');download.href=recordingURL;download.download=result.file?.name??'8020-Connect-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+recordingContainer(result.mime).extension;download.hidden=false;recordingSave.set({blob:result.blob,name:download.download});const preview=$('record-preview');preview.src=recordingURL;preview.hidden=false;$('record-preview-status').textContent='Wiedergabeprüfung ausstehend. Bitte Aufnahme abspielen und Bild sowie Ton prüfen.';$('record-status').textContent=(result.incomplete?'Unterbrochene Aufnahme · ':result.file?.exportRequired?'Im Browser gesichert · ':'Aufnahme beendet · ')+recordingSize(result.bytes)+' · bitte Datei speichern.';refreshRecordingDownloadAccess();if(closed)showAfterCall();
}});
const recordingHistoryRoot=document.createElement('div');recordingHistoryRoot.id='room-recording-history';$('browser-recordings').before(recordingHistoryRoot);
const recordingTrash=new Map();
const trashLocalRecording=entry=>{const key=(entry.native?'native:':'browser:')+entry.id;if(recordingTrash.has(key))return recordingTrash.get(key);const task=(async()=>{const result=entry.native?await native.trashHistoryRecording(entry.id):await BrowserRecordingSink.inspect('trash',{id:entry.id});if(result?.trashed!==true)throw Error('Löschen nicht bestätigt.');$('record-preview').pause();})().catch(error=>{recordingTrash.delete(key);throw error;});recordingTrash.set(key,task);return task;};
const roomRecordingHistory=mountRoomRecordingHistory({root:recordingHistoryRoot,current:()=>session,read:(access,before)=>postRecordingHistory(access,{action:'list',...(before?{before}:{})},{owned:closed&&access.role==='host'&&!!access.ownerKey}),local:async access=>{if(native?.recordingHistory){const [roomFiles,recoveries]=await Promise.all([native.recordingHistory(access.room),native.recordingRecoveries()]);return [...roomFiles.entries,...recoveries.entries.filter(entry=>!entry.context)].map(entry=>({...entry,native:true}));}return BrowserRecordingSink.available()?(await BrowserRecordingSink.inspect('list')).filter(entry=>!entry.context||entry.context.room===access.room):[];},open:async entry=>{if(!closed&&!may('recording'))throw Error('Aufnahme vom Gastgeber gesperrt.');if(entry.native){const result=await native.previewHistoryRecording(entry.id);if(!result?.url?.startsWith('connect-recording://'))throw Error('Aufnahme nicht geöffnet.');const preview=$('record-preview');preview.pause();preview.srcObject=null;preview.src=result.url;preview.hidden=false;$('record-download').hidden=true;$('record-save-as').hidden=true;$('record-status').textContent='';await preview.play();}else{const result=await BrowserRecordingSink.inspect('load',{id:entry.id});if(!closed&&!may('recording'))throw Error('Aufnahme vom Gastgeber gesperrt.');roomRecorder.onFinished({savedToFile:false,historyReplay:true,incomplete:result.state==='interrupted',blob:result.blob,bytes:result.bytes,mime:result.mime,file:result});await $('record-preview').play();}},trashLocal:trashLocalRecording,restoreRecording:async entry=>{if(entry.local.native)return;if(entry.local.context?.recordingId&&(!closed||session.role==='host')){const result=await postRecordingHistory(session,{action:'restore',id:entry.local.context.recordingId},{owned:closed&&session.role==='host'&&!!session.ownerKey});if(!result.restored)throw Error('Wiederherstellung nicht bestätigt.');}const result=await BrowserRecordingSink.inspect('restore',{id:entry.local.id});if(!result.restored)throw Error('Wiederherstellung nicht bestätigt.');recordingTrash.delete('browser:'+entry.local.id);},removeRecording:async entry=>{const access=session;if(entry.local.context?.recordingId&&(!closed||access.role==='host')){const result=await postRecordingHistory(access,{action:'delete',id:entry.local.context.recordingId},{owned:closed&&access.role==='host'&&!!access.ownerKey});if(result?.deleted!==true)throw Error('Löschen nicht bestätigt.');}await trashLocalRecording(entry.local);},clear:access=>postRecordingHistory(access,{action:'delete-all'},{owned:closed&&access.role==='host'&&!!access.ownerKey}),allowed:()=>!recordingBusy&&!roomRecorder.active&&(!session||closed||may('recording'))});
function syncRecordingButton(){renderRecordingToggle($('record-start'),{active:roomRecorder.active,busy:recordingBusy,stopping:recordingStopping||!!roomRecorder.stopping,allowed:!closed&&!!session&&connection?.state==='ready'&&may('recording')});}
mountRecordingFolder({root:$('recording-folder'),status:$('recording-folder-status'),button:$('recording-folder-choose'),native,allowed:()=>closed||session?.role!=='guest'||may('recording')});
function refreshRecordingDownloadAccess(){recordingSave.refresh();}

function renderRecordingState(recordings){$('recording-state').textContent=recordings.length?'Aufnahme läuft bei: '+recordings.map(item=>item.name).join(', '):'';}
async function startRecording(){
 if(recordingBusy||roomRecorder.active){$('record-status').textContent=roomRecorder.active?'Eine Aufnahme läuft bereits.':'Aufnahmestart wird noch vorbereitet …';return;}if(!session||connection?.state!=='ready'){$('record-status').textContent='Aufnahme noch nicht gestartet: Bitte die bestätigte Raumverbindung abwarten und erneut starten.';return;}if(!may('recording')){notice('Aufnahme vom Gastgeber gesperrt.');return;}recordingBusy=true;$('record-status').dataset.saved='false';$('record-status').dataset.browserStored='false';syncRecordingButton();let sink;
 try{
  const ticket=mediaScope.ticket();
  const format=roomRecorder.chooseFormat(),fileName='8020-Connect-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+format.extension;
  const recordingContext=await recordingHistoryLifecycle.begin(session,{fileName,mime:format.mime});mediaScope.assert(ticket);
  if(NativeRecordingSink.available(native)){sink=await NativeRecordingSink.open(native,fileName,format.mime,recordingContext);}
  else if($('record-direct').checked){if(!window.showSaveFilePicker)throw Error('Direktes Speichern wird hier nicht angeboten. Bitte diese Option ausschalten.');const file=await window.showSaveFilePicker({suggestedName:'8020-Connect-Aufnahme.'+format.extension,types:[recordingPickerType(format.mime)]});sink=await file.createWritable();}
  else if(BrowserRecordingSink.available()){sink=await BrowserRecordingSink.open(fileName,format.mime,recordingContext);}
  mediaScope.assert(ticket);await audioContext();mediaScope.assert(ticket);await recordingAccess.start();mediaScope.assert(ticket);if(!may('recording'))throw Error('Aufnahme wurde inzwischen gesperrt.');
  await roomRecorder.start({sink,format,videos:()=>[...videoLayout.views.values()].filter(({card})=>(recordingAccess.remote||card.id.startsWith('local-'))&&(session.role!=='guest'||stageShows(guestPolicy.state.stage,card.dataset.member,card.dataset.source))).map(view=>view.element),audioNodes:()=>[...[...sources.values()].filter(source=>!source.unavailable&&source.graph?.context===context).map(source=>({key:'local:'+source.id,node:source.graph.recordingNode??source.graph.guard})),...(recordingAccess.remote?[...players].map(([key,player])=>({key:'pcm:'+key,node:player.node})):[])],speechStreams:()=>{if(!recordingAccess.remote)return [];const all=new Map();for(const peer of peers.values())for(const entry of peer.speechViews.values()){const stream=entry.view.element.srcObject;if(stream)all.set(peer.id+':'+stream.id,{key:'speech:'+peer.id+':'+stream.id,stream});}return [...all.values()];}});
  $('record-download').hidden=true;recordingSave.set(null);recordingSavedToFile=false;const previousPreview=$('record-preview');previousPreview.pause();previousPreview.removeAttribute('src');previousPreview.load();previousPreview.hidden=true;$('record-file').value='';$('record-preview-status').textContent='';
 }catch(error){void recordingHistoryLifecycle.finish({bytes:sink?.bytes??0,state:'interrupted'});void recordingAccess.stop().catch(()=>{});if(sink&&!roomRecorder.active)await sink.abort?.().catch(()=>{});$('record-status').textContent='Aufnahme nicht gestartet: '+error.message;workspace.open('record');}
 finally{recordingBusy=false;syncRecordingButton();}
}
const stopRecording=recordingStop({recorder:roomRecorder,
 before:()=>{if(session)void recordingAccess.stop().catch(()=>{});},
 started:()=>{recordingStopping=true;syncRecordingButton();$('record-status').textContent='Aufnahme wird beendet und gespeichert …';},
 failed:error=>{$('record-status').textContent='Aufnahme konnte nicht vollständig gespeichert werden: '+error.message;},
 finished:()=>{recordingStopping=false;syncRecordingButton();if(!closed)workspace.open('record');}
});
$('record-start').onclick=()=>{if(roomRecorder.active)void stopRecording();else void startRecording();};$('record-direct').disabled=!window.showSaveFilePicker;$('record-direct').closest('label').hidden=!window.showSaveFilePicker||NativeRecordingSink.available(native);
$('record-preview').onplaying=()=>{$('record-preview-status').textContent='Aufnahmedatei wird abgespielt · '+$('record-preview').videoWidth+' × '+$('record-preview').videoHeight+'. Bildinhalt und hörbaren Ton bitte prüfen.';};
$('record-preview').onpause=()=>{if($('record-preview').readyState>=2)$('record-preview-status').textContent='Wiedergabe angehalten · '+$('record-preview').videoWidth+' × '+$('record-preview').videoHeight+'.';};
$('record-preview').onerror=()=>{$('record-preview-status').textContent='Die Aufnahmedatei konnte nicht abgespielt werden. Bitte die gespeicherte Datei separat prüfen.';};
$('record-file').onchange=()=>{const file=$('record-file').files?.[0];if(!file||!closed&&!may('recording'))return;const preview=$('record-preview');preview.pause();if(reviewURL)URL.revokeObjectURL(reviewURL);reviewURL=URL.createObjectURL(file);preview.src=reviewURL;preview.hidden=false;recordingSave.verify(file);$('record-preview-status').textContent='Datei geladen. Bitte abspielen und Bild sowie Ton prüfen.';};
function findLocalVideoSource(source){
 if(cameraStream?.getVideoTracks().some(track=>track.id===source))return {kind:'camera',stream:cameraStream};
 if(screenStream?.getVideoTracks().some(track=>track.id===source))return {kind:'screen',stream:screenStream};
 for(const [id,entry]of extraCameras?.entries??[])if(entry.stream.getVideoTracks().some(track=>track.id===source))return {kind:'extra-camera',id,stream:entry.stream};
 for(const [id,entry]of extraScreens?.entries??[])if(entry.stream.getVideoTracks().some(track=>track.id===source))return {kind:'extra-screen',id,stream:entry.stream};
 return null;
}
async function removeLocalVideoSource(source){
 const entry=findLocalVideoSource(source);if(!entry)throw Error('Videoquelle ist nicht mehr aktiv.');
 if(entry.kind==='camera'){
  const id=cameraSelectionId;cameraSerial++;cameraEnded(entry.stream,cameraOwned,{silent:true});preferredDevices.cameras=(preferredDevices.cameras??[]).filter(value=>value!==id);preferredDevices.camera=preferredDevices.cameras[0]??'';preferredDevices.cameraEnabled=!!extraCameras?.entries.size;
 }else if(entry.kind==='extra-camera'){extraCameras.remove(entry.id);preferredDevices.cameras=(preferredDevices.cameras??[]).filter(value=>value!==entry.id);}
 else {await screenMemory.forget([entry.stream]);if(entry.kind==='screen')await stopPrimaryScreen();else extraScreens.remove(entry.id);}
 writePreferences(qaLocalStorage,preferredDevices);refreshQuickMedia();callMenus?.refresh();
}
function removeVideoAction(view){return new VideoSourceRemoval({current:()=>closed?null:session,allowed:may,local:findLocalVideoSource,removeLocal:removeLocalVideoSource,peer:id=>peers.get(id),request:(...args)=>participantControls.request(...args)}).action(view);}
async function setGuestStage(stage){if(session?.role!=='host')throw Error('Nur der Gastgeber steuert die Gästeansicht.');const token=session.token;const result=await savePolicy({stage});if(closed||session?.token!==token)throw Error('Der Raumzugang wurde inzwischen beendet.');guestPolicy.update(result.policy);applyGuestPolicy();for(const peer of peers.values())void refreshVideoSenders(peer);notice(stage.locked?'Gästeansicht fixiert ✓':'Gästeansicht freigegeben ✓');}
function hostCrownAction(view){if(closed||session?.role!=='host'||view.card.dataset.member!==session.id||!view.card.dataset.source)return null;const {member,source}=view.card.dataset,value=guestPolicy.state.stage,active=value?.locked&&value.sources.length===1&&value.sources[0].member===member&&value.sources[0].source===source;return{active:!!active,run:async()=>{if(closed||session?.role!=='host'||session.id!==member||!view.card.isConnected||view.card.dataset.source!==source)throw Error('Videoquelle ist nicht mehr aktiv.');await setGuestStage(active?{locked:false,sources:[]}:{locked:true,sources:[{member,source}]});}};}
async function fixGuestSource(card){try{const member=card.dataset.member,source=card.dataset.source;if(!member||!source)throw Error('Quellenbeschreibung wird noch vorbereitet.');await setGuestStage({locked:true,sources:[{member,source}]});}catch(error){reportError(error);}}
async function toggleGuestSource(card){try{const member=card.dataset.member,source=card.dataset.source;if(!member||!source)throw Error('Quellenbeschreibung wird noch vorbereitet.');const current=guestPolicy.state.stage?.locked?guestPolicy.state.stage.sources:[];const selected=current.some(entry=>entry.member===member&&entry.source===source);const sources=selected?current.filter(entry=>entry.member!==member||entry.source!==source):[...current,{member,source}];if(!sources.length)throw Error('Mindestens ein Video behalten oder Gästeansicht freigeben.');await setGuestStage({locked:true,sources});}catch(error){reportError(error);}}
async function releaseGuestStage(){try{await setGuestStage({locked:false,sources:[]});}catch(error){reportError(error);}}
async function promptScreenStage(stream){if(session?.role!=='host')return;const source=stream.getVideoTracks()[0]?.id;if(!source)return;const dialog=document.createElement('dialog');dialog.className='panel';dialog.setAttribute('aria-label','Gästeansicht bei Bildschirmfreigabe');const title=document.createElement('h2');title.textContent='Gäste sehen nur Screenshare?';const only=document.createElement('button'),keep=document.createElement('button'),status=document.createElement('p');only.textContent='Nur Screenshare';keep.textContent='Alle Videos behalten';keep.className='secondary';status.setAttribute('role','status');dialog.append(title,only,keep,status);document.body.append(dialog);await new Promise(resolve=>{const done=()=>{dialog.close();dialog.remove();resolve();};keep.onclick=done;dialog.addEventListener('cancel',event=>{event.preventDefault();done();});only.onclick=async()=>{only.disabled=true;keep.disabled=true;try{await setGuestStage({locked:true,sources:[{member:session.id,source}]});done();}catch(error){status.textContent=error.message;only.disabled=false;keep.disabled=false;}};dialog.showModal();});}
function policyPeers(){return [...peers.values()].map(peer=>({id:peer.id,name:peer.member.name,sources:remoteMix.sources(peer.id)}));}
async function roomPost(path,input){
 const action=({'/api/policy':'policy','/api/participant-control':'control','/api/admit':'admitted','/api/room-name':'settings','/api/recording':'record','/api/recording-history':'record-delete'})[path]??'operation';
 sessionActivity?.record({kind:'session',action,phase:'intent'});
 try{const response=await fetch(serviceURL(path),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},body:JSON.stringify(input),signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok)throw Error(value.error??'Aktion abgelehnt.');sessionActivity?.record({kind:'session',action,phase:'confirmed'});return value;}
 catch(error){sessionActivity?.record({kind:'session',action,phase:'failed',error:typeof error.code==='string'?error.code:error.name});throw error;}
}
const mediaReceipts=new Set();
const savePolicy=policyWriter({policy:guestPolicy,identity:()=>closed?null:session?.token,save:input=>roomPost('/api/policy',input)});
const sessionAudioMode=new SessionAudioMode({session:()=>closed?null:session,policy:guestPolicy,mode:()=>mode,apply:value=>audioModeController.set(value),save:savePolicy,saveOverride:policyWriter({policy:guestPolicy,identity:()=>closed?null:session?.token,save:input=>roomPost('/api/audio-mode',input)}),allowed:()=>guestPolicy.state.controlsLocked!==true&&may('audioMode'),changed:()=>{callMenus?.refresh();if(typeof hdToggle!=='undefined')hdToggle.value=session?.role==='host'?(guestPolicy.state.audioMode??mode):mode;},failed:error=>{reportError(error);},observed:state=>{sessionActivity?.record({kind:'media',action:'audio-mode',phase:state.phase==='applied'?'confirmed':state.phase==='failed'?'failed':'observed',mode:state.actual,requestedMode:state.desired,policyVersion:state.version});if(session?.role==='guest')command({type:'audio-mode-result',...state});}});
const policyUI=mountPolicyUI({root:$('host-policy'),policy:guestPolicy,member:()=>session,save:savePolicy,media:async input=>{policyUI.status.textContent='Medienaktion wird angefragt …';try{const result=await roomPost('/api/participant-control',input);if(!mediaReceipts.has(result.operation))policyUI.status.textContent='Anfrage zugestellt; Ausführung beim Gast noch nicht bestätigt.';setTimeout(()=>{if(!mediaReceipts.has(result.operation))policyUI.status.textContent='Die Ausführung beim Gast konnte nicht bestätigt werden.';},10000);}catch(error){policyUI.status.textContent=error.message;}}});
function confirmHostMedia(data){participantControls.receive(data);mediaReceipts.add(data.operation);if(mediaReceipts.size>128)mediaReceipts.delete(mediaReceipts.values().next().value);policyUI.status.textContent=data.ok?'Medienaktion vom Gast als ausgeführt bestätigt.':'Medienaktion fehlgeschlagen: '+data.reason;callMenus?.refresh();}
async function receiveHostMedia(data){let ok=false,reason='';try{if(data.action==='microphone-on'||data.action==='microphone-off'){await setMicrophoneEnabled(data.action==='microphone-on',{authority:hostMediaAuthority});}else if(data.action==='camera-off'){$('stop-camera').onclick();}else if(data.action==='screen-off')await stopScreen();else if(data.action==='video-source-remove')await removeLocalVideoSource(data.videoSource);else{const source=sources.get(data.source);if(!source||source.unavailable)throw Error('Audioquelle ist nicht aktiv.');if(data.action==='gain'){source.graph.setGainDb(data.gain);source.gainDb=data.gain;}else{source.muted=data.action==='mute';source.stream.getAudioTracks()[0].enabled=!source.muted;publishSource(source.id,mode==='lossless'&&!source.muted);}renderSources();}ok=true;notice('Der Gastgeber hat deine Medienbedienung geändert.');}catch(error){reason=error.message;}finally{command({type:'control-result',operation:data.operation,ok,reason});}}
async function performPeerMediaRequest(action,{peer,signal}){
 const ticket=mediaScope.ticket(),valid=()=>!closed&&!signal.aborted&&mediaScope.current(ticket)&&peers.get(peer.id)===peer&&peer.member.role==='host'&&session?.role==='guest';
 if(!valid())throw captureEnded();
 if(action==='camera-on'){
  if([cameraStream,...(extraCameras?.streams()??[])].some(stream=>stream?.getVideoTracks().some(track=>track.readyState==='live'&&track.enabled)))return true;
  const deviceId=preferredDevices.camera||$('camera').value;if(!deviceId)throw Error('Bitte beim Gast zuerst eine Videoquelle auswählen.');
  const result=await $('start-camera').onclick(deviceId,{valid});if(!valid())throw captureEnded();if(result?.ok===false)throw Error(result.error);
  if(!cameraStream?.getVideoTracks().some(track=>track.readyState==='live'&&track.enabled))throw Error('Kamera wurde beim Gast nicht aktiviert.');return true;
 }
 if(action!=='screen-request'||mobileClient||!navigator.mediaDevices.getDisplayMedia)throw Error('Bildschirmfreigabe wird auf diesem Gerät nicht angeboten.');
 if(screenStream?.getVideoTracks().some(track=>track.readyState==='live'))return true;
 return new Promise(resolve=>{
  const dialog=document.createElement('dialog'),title=document.createElement('p'),share=document.createElement('button'),cancel=document.createElement('button'),buttons=document.createElement('div'),status=document.createElement('p');dialog.className='participant-share-request';dialog.setAttribute('aria-label','Bildschirmfreigabe angefragt');title.textContent=peer.member.name+': Bildschirm teilen?';setControlIcon(share,'screen','Bildschirm auswählen');setControlIcon(cancel,'leave','Ablehnen');cancel.className='secondary icon-control';buttons.className='buttons';status.setAttribute('role','alert');buttons.append(share,cancel);dialog.append(title,buttons,status);let finished=false;
  const done=value=>{if(finished)return;finished=true;signal.removeEventListener('abort',aborted);if(dialog.open)dialog.close();dialog.remove();resolve(value);},aborted=()=>done(false);signal.addEventListener('abort',aborted,{once:true});cancel.onclick=()=>done(false);dialog.addEventListener('cancel',event=>{event.preventDefault();done(false);});
  share.onclick=async()=>{if(!valid()){done(false);return;}share.disabled=true;share.setAttribute('aria-busy','true');try{if(native?.screenSources){dialog.close();const selected=await callMenus.choose('screen',{signal,valid:()=>valid()&&!finished,confirmed:()=>!!screenStream?.getVideoTracks().some(track=>track.readyState==='live'&&track.enabled)});done(selected);}else{await $('screen').onclick(null,{signal,valid:()=>valid()&&!finished});done(valid()&&!!screenStream?.getVideoTracks().some(track=>track.readyState==='live'));}}catch(error){status.textContent=error.message;}finally{share.disabled=false;share.setAttribute('aria-busy','false');}};
  document.body.append(dialog);if(!valid()){done(false);return;}dialog.showModal();cancel.focus();
 });
}
function blockedFeature(element){let target=element.closest?.('[data-guest-feature]');while(target){for(const feature of target.dataset.guestFeature.split(' '))if(!may(feature))return feature;target=target.parentElement?.closest('[data-guest-feature]');}return null;}
function applyGuestPolicy(){
 if(closed)return;
 void sessionAudioMode.reconcile();audioPrioritySetting.refresh();hdToggle.value=session?.role==='host'?(guestPolicy.state.audioMode??mode):mode;void audioPriority.sync(guestPolicy.state.audioPriority===true);
 waitingSound.sync();$('quick-output').disabled=!may('receiveMute');refreshRecordingDownloadAccess();
 const guest=session?.role==='guest';$('quick-room-settings').hidden=guest;$('guest-lock-message').hidden=!guest||guestPolicy.state.participants[session.id]?.locked!==true;
 const fullyLocked=guest&&!guestSetup.active&&guestPolicy.state.participants[session.id]?.locked===true;document.body.classList.toggle('guest-locked',fullyLocked);document.body.classList.toggle('mobile-guest',guest&&mobileClient);document.querySelector('header').inert=false;
 for(const element of document.querySelectorAll('[data-guest-feature] button,[data-guest-feature] input,[data-guest-feature] select,button[data-guest-feature],input[data-guest-feature],select[data-guest-feature]')){const blocked=blockedFeature(element);if(guest&&blocked){if(element.dataset.policyDisabled!=='1'){element.dataset.policyWasDisabled=String(element.disabled);element.dataset.policyDisabled='1';}if(!element.disabled)element.disabled=true;}else if(element.dataset.policyDisabled==='1'){element.disabled=element.dataset.policyWasDisabled==='true';delete element.dataset.policyDisabled;}}
 $('device-check').inert=guest&&!may('devices');if(guest&&!may('devices'))$('device-check').open=false;
 $('arrival-sound-setting').hidden=guest;
 $('record-preview').controls=!guest||may('recording');if(guest&&!may('recording'))$('record-preview').pause();
 syncRecordingButton();roomChat.render();
 $('add-audio').disabled=audioAdding||closed||!may('sources')||!may('microphone');
 $('record-direct').disabled=!window.showSaveFilePicker||!may('recording');$('record-file').disabled=!may('recording');
 if(guest&&!may('layout'))videoLayout.reset();if(guest&&videoFullscreen.card&&!stageShows(guestPolicy.state.stage,videoFullscreen.card.dataset.member,videoFullscreen.card.dataset.source))void videoFullscreen.exit();if(guest&&!mayPresentation()){void videoFullscreen.exit();void pictureInPicture.exit().catch(reportError);}for(const view of videoLayout.views.values()){const blocked=guest&&!mayPresentation();view.element.disablePictureInPicture=blocked;if(blocked)view.element.removeAttribute('autopictureinpicture');else view.element.setAttribute('autopictureinpicture','');}videoLayout.setStage(guestPolicy.state.stage,session);if(guest&&!may('screenControl')&&(remoteControl.owner||remoteControl.requested||remoteControl.remote.size))void remoteControl.revoke();
 if(guest&&!may('recording')&&roomRecorder?.active)void stopRecording();policyUI.refresh(policyPeers());callMenus?.refresh();guestControlLock.refresh();
}
for(const type of ['click','input','change','keydown'])document.addEventListener(type,event=>{if(session?.role!=='guest'||closed)return;const control=event.target.closest?.('[data-guest-feature]');if(control&&blockedFeature(event.target)){event.preventDefault();event.stopImmediatePropagation();notice('Diese Bedienung steuert gerade dein Gastgeber.');}},true);
const policyObserver=observeGuestPolicy({root:$('session'),apply:applyGuestPolicy,enabled:()=>session?.role==='guest'});
const workspace=mountSessionWorkspace();
mountBugReport({button:$('report-bug'),save:text=>{if(closed||session?.role!=='host')throw Error('Nur im eigenen Raum verfügbar.');return sessionActivity.bug(text,[session?.name,...[...peers.values()].map(peer=>peer.member.name)]);}});
latencyIndicator=mountLatencyIndicator({anchor:$('permissions')});
const audioPrioritySetting=mountAudioPrioritySetting({root:policyUI.options,toolbar:$('session-tools'),onError:reportError,policy:guestPolicy,member:()=>session,save:savePolicy,onChanged:()=>applyGuestPolicy()});
function remoteSourceState(peer,source){const setting=remoteMix.settings(peer.id,source.id),player=players.get(peer.id+':'+source.id),speech=[...(peer.speechViews?.values()??[])].find(entry=>entry.stream===source.stream),node=source.mode==='speech'?speech?.view.card.audioGraph?.gain:player?.gain;const owner=source.mode==='speech'?speech?.view.card.audioGraph:player;let peak=0;if(node&&context&&owner){if(owner.overviewMeter?.node!==node){owner.overviewMeter?.analyser.disconnect();const analyser=context.createAnalyser();analyser.fftSize=256;node.connect(analyser);owner.overviewMeter={node,analyser,samples:new Float32Array(256)};}const meter=owner.overviewMeter;meter.analyser.getFloatTimeDomainData(meter.samples);for(const sample of meter.samples)peak=Math.max(peak,Math.abs(sample));}return {...setting,peak,allowed:may('receiveMix'),muteAllowed:may('receiveMute')};}
const sourceOverviewRoot=document.createElement('div');sourceOverviewRoot.id='source-overview';sourceOverviewRoot.setAttribute('aria-label','Video- und Audioquellen');$('gallery-stage').append(sourceOverviewRoot);
const sourceOverview=mountSourceOverview({root:sourceOverviewRoot,onError:reportError,rows:()=>{
 const rows=[];for(const view of videoLayout.views.values()){if(session?.role==='guest'&&guestPolicy.state.stage?.locked&&!guestPolicy.state.stage.sources.some(source=>source.member===view.card.dataset.member&&source.source===view.card.dataset.source))continue;rows.push({id:'video-'+view.card.id,name:view.card.querySelector('p')?.textContent??view.name,kind:'video'});}
 for(const source of sources.values())rows.push({id:'own-'+source.id,name:'Du · '+source.name,kind:'audio',state:()=>({db:source.gainDb??0,muted:source.muted,peak:source.muted?0:source.meter?.peak??0,allowed:may('sourceMix'),muteAllowed:may('microphone')}),gain:db=>{if(!may('sourceMix'))return;source.graph?.setGainDb(db);source.gainDb=db;renderSources();announceSources();},mute:()=>{if(!may('microphone'))return;source.muted=!source.muted;source.stream.getAudioTracks()[0].enabled=!source.muted&&!source.unavailable;publishSource(source.id,mode==='lossless'&&!source.muted);renderSources();announceSources();refreshQuickMedia();}});
 for(const peer of peers.values())if(!(session?.role==='guest'&&peer.member.role==='host'))for(const source of remoteMix.sources(peer.id))rows.push({id:peer.id+':'+source.id,name:peer.member.name+' · '+source.name,kind:'audio',state:()=>remoteSourceState(peer,source),gain:db=>{if(!may('receiveMix'))return;remoteMix.set(peer.id,source.id,{...remoteMix.settings(peer.id,source.id),db});applyRemoteMix(peer,source.id);renderRemoteSources();},mute:()=>{if(!may('receiveMute'))return;const setting=remoteMix.settings(peer.id,source.id);remoteMix.set(peer.id,source.id,{...setting,muted:!setting.muted});applyRemoteMix(peer,source.id);renderRemoteSources();}});
 return rows;
}});setInterval(()=>{if(!closed&&session&&!$('session').hidden){sourceOverview.refresh();videoControls.refresh();guestVideoControls?.refresh();}},100);

const participantPlaceholders=new Map();
function participantModeControl(id){return{id:'participant-audio-mode',mode:{label:'Audiomodus dieses Teilnehmers',value:participantAudioMode(guestPolicy.state,id)??'lossless',choose:value=>{sessionActivity?.record({kind:'interaction',action:'audio-mode',phase:'intent',mode:value,targetMember:id});return sessionAudioMode.choose(value,{target:id});}}};}
function participantControlViews(){
 const result=[],wanted=new Set();
 if(closed||session?.role!=='host'){for(const card of participantPlaceholders.values())card.remove();participantPlaceholders.clear();return result;}
 for(const peer of peers.values()){
  if(peer.removing||peer.member.role!=='guest')continue;
  let cards=[...peer.videoViews.values()].filter(view=>view.card.isConnected);
  if(!cards.length){wanted.add(peer.id);let card=participantPlaceholders.get(peer.id);if(!card){card=document.createElement('div');card.id='guest-placeholder-'+peer.id;card.className='video-card participant-placeholder';card.dataset.member=peer.id;const name=document.createElement('span');name.textContent=peer.member.name;card.append(name);$('videos').append(card);participantPlaceholders.set(peer.id,card);}card.hidden=[...videoLayout.views.values()].some(view=>view.pinned&&!view.hidden);cards=[{card,element:card}];}
  for(const view of cards)result.push({key:view.card.id,card:view.card,element:view.element,peer,name:peer.member.name,presentation:()=>[...videoLayout.views.values()].find(value=>value.card===view.card),controls:()=>{
   if(closed||session?.role!=='host'||peers.get(peer.id)!==peer||peer.removing)return [];
   const sources=remoteMix.sources(peer.id),audible=sources.some(source=>!source.muted&&!source.unavailable),camera=[...peer.videoState.sources.values()].some(source=>source.active!==false&&source.kind==='camera'),screen=[...peer.videoState.sources.values()].some(source=>source.active!==false&&source.kind==='screen'),muted=sources.length>0&&sources.every(source=>remoteMix.settings(peer.id,source.id).muted),controlling=remoteControl.remote.has(peer.id);
   return [participantModeControl(peer.id),{id:'microphone',icon:'microphone',label:audible?'Gastmikrofon ausschalten':'Gastmikrofon einschalten',pressed:audible,off:!audible,run:()=>participantControls.request(peer.id,audible?'microphone-off':'microphone-on')},
    {id:'receive',icon:'speaker',label:muted?'Gast nur bei mir einschalten':'Gast nur bei mir stummschalten',pressed:!muted,off:muted,disabled:!sources.length,run:()=>{for(const source of remoteMix.sources(peer.id)){remoteMix.set(peer.id,source.id,{...remoteMix.settings(peer.id,source.id),muted:!muted});applyRemoteMix(peer,source.id);}renderRemoteSources();}},
    {id:'camera',icon:'camera',label:camera?'Gastvideo ausschalten':'Gastvideo einschalten',pressed:camera,off:!camera,disabled:!camera&&!peer.mediaRequests,run:()=>camera?participantControls.request(peer.id,'camera-off'):peerMediaRequests.request(peer.id,'camera-on')},
    ...(!peer.mobile&&(screen||peer.screenShareSupported)?[{id:'screen',icon:'screen',label:screen?'Gast-Bildschirmfreigabe beenden':'Bildschirmfreigabe beim Gast anfragen',pressed:screen,disabled:!screen&&!peer.mediaRequests,run:()=>screen?participantControls.request(peer.id,'screen-off'):peerMediaRequests.request(peer.id,'screen-request')}]:[]),
    ...(!peer.mobile&&(peer.nativeControl||peer.controllable)?[{id:'control',icon:'control',label:controlling?'Bildschirmsteuerung beenden':remoteControl.requested===peer.id?'Bildschirmsteuerung angefragt':'Bildschirmsteuerung anfragen',pressed:controlling,disabled:!controlling&&(!peer.controllable||!!remoteControl.requested),run:()=>{if(controlling)remoteControl.stopRemote(peer.id);else if(!remoteControl.request(peer.id))throw Error('Bildschirmsteuerung konnte nicht angefragt werden.');}}]:[]),
    {id:'hide',icon:'hide',label:'Video verbergen',run:()=>videoLayout.hideSource(view.card)},
    {id:'remove',icon:'leave',label:'Teilnehmer entfernen: '+peer.member.name,run:event=>participantRemoval.confirm(peer.id,event)},...(removeVideoAction(view)?[removeVideoAction(view)]:[])];
  },mix:()=>peers.get(peer.id)!==peer?[]:remoteMix.sources(peer.id).map(source=>({id:source.id,name:source.name,...remoteSourceState(peer,source),send:{db:source.gainDb,muted:source.muted,allowed:!source.unavailable,gain:db=>participantControls.request(peer.id,'gain',{source:source.id,gain:db}),mute:()=>participantControls.request(peer.id,source.muted?'unmute':'mute',{source:source.id})},gain:db=>{remoteMix.set(peer.id,source.id,{...remoteMix.settings(peer.id,source.id),db});applyRemoteMix(peer,source.id);renderRemoteSources();},mute:()=>{const setting=remoteMix.settings(peer.id,source.id);remoteMix.set(peer.id,source.id,{...setting,muted:!setting.muted});applyRemoteMix(peer,source.id);renderRemoteSources();}}))});
 }
 for(const view of videoLayout.views.values())if(view.card.dataset.member===session.id&&view.card.isConnected)result.push({key:view.card.id,card:view.card,element:view.element,peer:session.id,name:'Du',presentation:()=>[...videoLayout.views.values()].find(value=>value.card===view.card),controls:()=>[participantModeControl(session.id),...[['microphone','microphone','quick-microphone'],['receive','speaker','quick-output'],['camera','camera','quick-camera'],...(!mobileClient?[['screen','screen','quick-screen']]:[])].map(([id,icon,key])=>{const button=$(key),pressed=button.getAttribute('aria-pressed')==='true';return{id,icon,label:button.getAttribute('aria-label'),pressed,off:!pressed,disabled:button.disabled,run:()=>button.onclick()};}),{id:'chat',icon:'chat',label:'Chat',workspacePane:'chat',run:()=>$('quick-chat').onclick()},{id:'hide',icon:'hide',label:'Video verbergen',run:()=>videoLayout.hideSource(view.card)},...(removeVideoAction(view)?[removeVideoAction(view)]:[])]});
 for(const [id,card]of participantPlaceholders)if(!wanted.has(id)){card.remove();participantPlaceholders.delete(id);}
 return result;
}
const videoControls=mountVideoControlOverlays({views:participantControlViews});

const chatBadge=document.createElement('span');chatBadge.className='chat-unread';chatBadge.hidden=true;$('quick-chat').append(chatBadge);
const chatSound=new ArrivalSound(),chatSoundSetting=document.createElement('label'),chatSoundToggle=document.createElement('input');chatSoundToggle.type='checkbox';chatSoundSetting.className='setting-switch';chatSoundToggle.setAttribute('role','switch');chatSoundToggle.setAttribute('aria-label','Chat-Hinweiston');settingLabel(chatSoundSetting,'chatSound','Chat-Hinweiston');chatSoundSetting.append(chatSoundToggle);policyUI.options.append(chatSoundSetting);
const chatSoundKey=()=> '8020-chat-sound:'+session?.room;
function syncChatSound(){try{chatSoundToggle.checked=qaLocalStorage.getItem(chatSoundKey())!=='off';}catch{chatSoundToggle.checked=true;}}
chatSoundToggle.onchange=()=>{try{qaLocalStorage.setItem(chatSoundKey(),chatSoundToggle.checked?'on':'off');}catch(error){reportError(error);}};
window.addEventListener('pointerdown',()=>{if(!closed)void chatSound.arm().catch(()=>{});},{capture:true});
const chatUnread=new ChatUnread({onChange:count=>{chatBadge.textContent=String(count);chatBadge.hidden=count===0;$('quick-chat').setAttribute('aria-label',count?'Chat: '+count+' ungelesene '+(count===1?'Nachricht':'Nachrichten'):'Chat');},onIncoming:()=>{syncChatSound();if(chatSoundToggle.checked)void chatSound.play().catch(()=>{});}});
const chatVisible=()=>!document.hidden&&!$('settings-dock').hidden&&!$('chat-settings').hidden;
const roomChat=mountRoomChat({root:$('chat-settings'),access:()=>closed?null:session,allowed:()=>mediaScope.active&&!closed&&may('chat'),url:serviceURL('/api/chat'),onMessages:(messages,options)=>{syncChatSound();chatUnread.update(messages,{...options,visible:chatVisible()});}});
new MutationObserver(()=>{if(chatVisible())chatUnread.read();}).observe($('settings-dock'),{attributes:true,subtree:true,attributeFilter:['hidden']});document.addEventListener('visibilitychange',()=>{if(chatVisible())chatUnread.read();});

const pictureInPicture=new PictureInPicture({onState:(_,active)=>{if(active)notice('Bild-in-Bild aktiv.');else if($('notice').textContent==='Bild-in-Bild aktiv.')notice('Bild-in-Bild beendet.');}});
async function openPictureInPicture(element){if(!mayPresentation())return;try{await pictureInPicture.toggle(element);if(pictureInPicture.active(element))await videoFullscreen.exit();}catch(error){notice(error.message);}}
const videoFullscreen=new VideoFullscreen({onPictureInPicture:element=>pictureInPicture.enter(element),onError:error=>notice(error.message),controls:()=>mobileClient?(session?.role==='guest'?[mobileCallBar]:[$('session-tools'),...(mobileCallBar.isConnected?[mobileCallBar]:[])]):[$('quick-microphone'),$('quick-camera'),$('quick-chat')],dock:$('settings-dock'),hideSettings:()=>workspace.hide()});
function refreshQuickMedia(){
 const microphone=$('quick-microphone'),camera=$('quick-camera');if(!microphone||!camera)return;const screen=$('quick-screen');if(screen){const shared=!!screenStream&&!screenPaused||!!extraScreens?.streams().length;setControlIcon(screen,'screen',shared?'Bildschirmfreigaben beenden':'Bildschirm teilen');screen.setAttribute('aria-pressed',String(shared));}
 const audible=[...sources.values()].some(source=>!source.muted&&!source.unavailable);
 setControlIcon(microphone,'microphone',audible?'Mikrofon ausschalten':'Mikrofon einschalten',{off:!audible});microphone.setAttribute('aria-pressed',String(audible));callMenus?.refresh();
 setControlIcon(camera,'camera',cameraStream||extraCameras?.entries.size?'Kameras ausschalten':'Kameras einschalten',{off:!cameraStream&&!extraCameras?.entries.size});camera.setAttribute('aria-pressed',String(!!cameraStream||!!extraCameras?.entries.size));
}
async function setMicrophoneEnabled(enabled,{authority}={}){
 const serial=++microphoneToggleVersion,ticket=mediaScope.ticket();preferredDevices.microphoneEnabled=enabled;
 if(enabled){await devices();await restoreSelectedAudioInputs(authority);}
 mediaScope.assert(ticket);if(serial!==microphoneToggleVersion)throw Error('Eine neuere Mikrofonänderung hat Vorrang.');if(!audioAllowed('microphone',authority))throw Error('Mikrofonbedienung wurde inzwischen gesperrt.');
 if(enabled&&![...sources.values()].some(source=>!source.unavailable&&source.stream.getAudioTracks().some(track=>track.readyState==='live')))throw Error('Kein aktiver Audioeingang. Bitte ein verfügbares Mikrofon auswählen.');
 for(const source of sources.values()){source.muted=!enabled;source.stream.getAudioTracks()[0].enabled=enabled&&!source.unavailable;publishSource(source.id,mode==='lossless'&&enabled&&!source.unavailable);}
 renderSources();announceSources();refreshQuickMedia();
}
$('quick-microphone').onclick=async()=>{
 if(!may('microphone'))return;
 if(!sources.size){callMenus?.open('microphone');return;}
 const enabled=![...sources.values()].some(source=>!source.muted&&!source.unavailable);
 try{await setMicrophoneEnabled(enabled);notice(enabled?'Mikrofone eingeschaltet.':'Mikrofone ausgeschaltet.');}catch(error){reportError(error);refreshQuickMedia();}
};
$('quick-camera').onclick=async()=>{if(!may('camera'))return;if(cameraStream||extraCameras?.entries.size)$('stop-camera').onclick();else{preferredDevices.cameraEnabled=true;await queueSelectedDevices({inputs:false,cameras:true,outputs:false});}refreshQuickMedia();};
refreshQuickMedia();
const arrivalSound=new ArrivalSound();
const waitingSound=mountWaitingSoundSetting({button:$('enable-arrival-sound'),root:policyUI.options,status:$('arrival-sound-status'),sound:arrivalSound,room:()=>session?.room,storage:qaLocalStorage});
const hdSetting=document.createElement('label'),hdToggle=document.createElement('select');hdSetting.className='setting-switch';settingLabel(hdSetting,'hd','Audiomodus');hdToggle.setAttribute('aria-label','Audiomodus');for(const item of audioModes){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;hdToggle.append(option);}hdSetting.append(hdToggle);policyUI.options.append(hdSetting);hdToggle.onchange=async()=>{hdToggle.disabled=true;try{await sessionAudioMode.choose(hdToggle.value);}catch(error){reportError(error);}finally{hdToggle.value=session?.role==='host'?(guestPolicy.state.audioMode??mode):mode;hdToggle.disabled=false;}};hdToggle.value=session?.role==='host'?(guestPolicy.state.audioMode??mode):mode;
policyUI.group();
async function admitWaiting(input){const response=await fetch(serviceURL('/api/admit'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},body:JSON.stringify(input),signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok)throw Error(value.error??'Anfrage abgelehnt.');notice(value.admitted.length+' Teilnehmer hereingelassen.');return value;}
const waitingUI=mountWaitingRoom({root:$('waiting-dialog'),sound:waitingSound,admit:admitWaiting});
$('show-waiting-room').onclick=()=>waitingUI.show();

const roomActions=new RoomActions({url:action=>serviceURL('/api/'+action),storage:qaSessionStorage,onState:value=>{$('room-action-status').textContent=roomActionStatus(value);$('room-action-status').hidden=!$('session').hidden&&!value.pending;}});roomActions.start();
const accessRequest=new AccessRequest({url:action=>serviceURL(action==='enter'?'/api/enter':action==='create'?'/api/rooms':action==='owner'?'/api/owner':action==='host-password'?'/api/host-password':'/api/join'),storage:qaSessionStorage,onState:state=>notice(state==='waiting'?'Antwort noch nicht angekommen. Derselbe Zugangsversuch wird automatisch wiederholt.':'Raumzugang wird angefordert …')});
let joinPreparation=null,hostPasswordEntry=null;
$('cancel-access').onclick=()=>{joinPreparation?.abort();accessRequest.stop();};
$('room-form').onsubmit = async event => {
  event.preventDefault();if(joinPreparation)return; notice('');deviceCheck.pauseForJoin();void audio.activate().catch(()=>{});void waitingSound.arm().catch(()=>{}); let action = event.submitter?.value??(roomId?'join':'enter');let joinTarget=$('room').value.trim();
  if(action==='join'||action==='owner'||action==='enter'&&joinTarget){try{joinTarget=parseRoomTarget(joinTarget,{origins:[serviceOrigin,invitationOrigin]});}catch(error){deviceCheck.resume();notice(error.message);return;}}
  const remembered=savedRooms.find(joinTarget);const ownerKey=pendingOwnerKey||remembered?.ownerKey;if(ownerKey&&['enter','join','owner'].includes(action))action='owner';
  const buttons = [...event.target.querySelectorAll('input,button,select')].filter(element=>element.id!=='cancel-access'); buttons.forEach(b => b.disabled = true);$('cancel-access').hidden=false;const preparation=joinPreparation=new AbortController();
  try {
    const selectedDevices=deviceCheck.selectedDevices();if(joinTarget&&action!=='create'){roomEntry.pending('Raum wird geprüft …');const target=await roomEntry.check();const message=joinRequirementMessage(target?.joinRequirements,selectedDevices);if(message)throw Error(message);if(preparation.signal.aborted)throw Error('Beitritt abgebrochen.');}
    roomEntry.pending('Kamera wird vorbereitet …');await deviceCheck.prepareForJoin({signal:preparation.signal});if(preparation.signal.aborted)throw Error('Beitritt abgebrochen.');roomEntry.pending('Raum wird geöffnet …');
    const value=await accessRequest.run(action,{name:$('name').value,password:$('use-password').checked?$('password').value:'',room:joinTarget,selectedDevices,...(action==='owner'?{ownerKey}:action==='host-password'?{hostPassword:hostPasswordEntry?.takeCredential(),password:''}:{})});notice('');hostPasswordEntry?.complete();
    prejoinCameras=deviceCheck.takeCameras();deviceCheck.stop();session = { ...value, name: $('name').value }; $('password').value = '';
    qaSessionStorage.setItem('8020-session', JSON.stringify(session));qaSessionStorage.removeItem('8020-pending-access');updateOwnerLink();try{savedRooms.touch(session);savedRoomsUI?.render();}catch(error){notice('Raumauswahl konnte nicht gespeichert werden: '+error.message);}
    $('entry').hidden = true; $('session').hidden = false; $('lock').hidden = session.role !== 'host'; $('end-room').hidden = session.role !== 'host'; $('room-action-status').hidden=!roomActions.jobs.length; $('room-title').textContent = session.slug??($('name').value + 's Musikraum');roomNameEditor.refresh();
    setSessionEnabled(false);
    history.replaceState(null, '', '/room/' + (session.slug??session.room) + (testMode ? '?test=1' + (channelBridge ? '' : '&audio-worker=0') + (new URLSearchParams(location.search).get('audio-channel-main')==='1'?'&audio-channel-main=1':'')+(smallPackets?'&pcm-small-packets=1':'')+(noRetry?'&pcm-no-retry=1':'')+(repairExperiment?'&pcm-repair=1':'')+(preferredTestVideoCodec?'&video-codec=h264':'')+(preferTestRecordingH264?'&record-codec=h264':'')+(lifetime!==60?'&pcm-lifetime='+lifetime:'') : '')); closed = false;if(session.waiting)connect();else loadConfiguration();
  } catch (e) { if(action==='host-password')hostPasswordEntry?.fail(e);deviceCheck.resume();if(isJoinRequirementMessage(e.message)){notice('');showJoinRequirementPrompt(document,e.message);}else if(action!=='host-password')reportError(e); } finally {if(joinPreparation===preparation)joinPreparation=null;buttons.forEach(b => b.disabled = false);roomEntry.pending(null);$('password').disabled=!$('use-password').checked;$('cancel-access').hidden=true; }
};
$('use-password').onchange=()=>{const enabled=$('use-password').checked;$('password-field').hidden=!enabled;$('password').disabled=!enabled;$('password').required=false;if(!enabled)$('password').value='';};
$('add-audio').onclick = async()=>{
 if(audioAdding){$('source-request-status').textContent='Die Mikrofonanfrage läuft bereits. Bitte den Freigabedialog prüfen.';return;}
 audioAdding=true;$('add-audio').disabled=true;$('add-audio').textContent='Mikrofon wird angefragt …';$('source-request-status').textContent='Mikrofonzugriff wird angefragt. Bitte einen möglichen Browser- oder Systemdialog beachten.';
 try{await addSource($('microphone').value);$('source-request-status').textContent='Audioquelle hinzugefügt. Pegel und Empfang bitte prüfen.';}
 catch(error){$('source-request-status').textContent='Audioquelle nicht hinzugefügt: '+error.message;}
 finally{audioAdding=false;$('add-audio').textContent='Quelle hinzufügen';$('add-audio').disabled=closed||!may('sources')||!may('microphone');}
};
const audioModeController = new AudioModeController({mode:()=>mode,current:()=>!closed,
 apply:async requestedMode=>{
  for(const source of [...sources.values()]){
   if(source.synthetic||source.unavailable)continue;
   if(nativeInputFor(source.stream)){if(requestedMode==='speech')throw Error('Echofilter für diesen Audioeingang nicht verfügbar. Anderen Eingang wählen.');continue;}
   const deviceId=source.deviceId??source.stream.getAudioTracks()[0].getSettings().deviceId;if(!deviceId)throw Error('Audioquelle konnte nicht eindeutig zugeordnet werden.');
   await configureAudioMode({source,constraints:deviceConstraints(deviceId,requestedMode),supported:navigator.mediaDevices.getSupportedConstraints?.()??{},current:()=>!closed&&sources.has(source.id)&&audioAllowed('sources',hostMediaAuthority)&&audioAllowed('microphone',hostMediaAuthority),acquire:()=>acquireAudioSource(deviceId,source.selectedChannel??null,requestedMode),replace:acquire=>sourceSwitch.replace(source.id,acquire)});
  }
 },commit:async requestedMode=>{
  const previous=mode;mode=requestedMode;
  try{for(const source of sources.values())publishSource(source.id,mode==='lossless'&&!source.muted);await Promise.all([...peers.values()].map(peer=>peer.speech.sync()));}
  catch(error){mode=previous;for(const source of sources.values())publishSource(source.id,mode==='lossless'&&!source.muted);throw error;}
  $('mode').value=mode;preferredDevices.mode=mode;rememberDevices();renderSources();
 }
});
$('mode').onchange = async event=>{try{if(typeof session!=='undefined'&&session&&!closed)await sessionAudioMode.choose($('mode').value);else await audioModeController.set($('mode').value);}catch(error){$('mode').value=mode;renderSources();if(event)reportError(error);else throw error;}};
$('start-camera').onclick = async (requested,{valid=()=>true}={}) => {
  const deviceId=typeof requested==='string'?requested:$('camera').value,previousCameraPreference={camera:preferredDevices.camera,enabled:preferredDevices.cameraEnabled};
  preferredDevices.cameraEnabled=true;preferredDevices.camera=deviceId;writePreferences(qaLocalStorage,preferredDevices);
  const serial=++cameraSerial;$('start-camera').disabled=true;$('stop-camera').hidden=false;notice('Kamera wird geöffnet …');
  try {
    const ticket=mediaScope.ticket();
    const {stream,format}=await captureCamera({media:navigator.mediaDevices,deviceId,current:()=>valid()&&serial===cameraSerial&&mediaScope.current(ticket),format:track=>requestCameraFormat(track,{profile:preferredDevices.videoProfile})});
    if(!valid()||serial!==cameraSerial||!mediaScope.current(ticket)||preferredDevices.camera!==deviceId){stream.getTracks().forEach(t=>t.stop());return;}
    await installCamera(stream,()=>{},serial,ticket,valid,deviceId);
    if(cameraStream===stream)appliedCameraProfile=preferredDevices.videoProfile;
    const cameraCard=$('local-camera');if(cameraCard?.dataset)cameraCard.dataset.captureFormat=JSON.stringify({baseline:format.baseline,requested:format.requested,actual:{width:format.actual.width,height:format.actual.height}});
    if(format.warning)notice(`${format.warning} Tatsächliche Aufnahme: ${format.actual.width ?? '?'} × ${format.actual.height ?? '?'}.`);
    await devices();
  } catch (e) { reportError(e);return {ok:false,error:e.message}; } finally { if(!valid()&&serial===cameraSerial&&preferredDevices.camera===deviceId){preferredDevices.camera=previousCameraPreference.camera;preferredDevices.cameraEnabled=previousCameraPreference.enabled;writePreferences(qaLocalStorage,preferredDevices);} $('start-camera').disabled=closed;$('stop-camera').hidden=!cameraStream;refreshQuickMedia(); }
};
$('stop-camera').onclick=()=>{preferredDevices.cameraEnabled=false;stopCamera();rememberDevices();refreshQuickMedia();};
$('camera').onchange=()=>{const previous=preferredDevices.camera;preferredDevices.camera=$('camera').value;if(preferredDevices.cameras)preferredDevices.cameras=[preferredDevices.camera,...preferredDevices.cameras.filter(id=>id!==previous&&id!==preferredDevices.camera)].filter(Boolean);writePreferences(qaLocalStorage,preferredDevices);if(mediaScope.active)void queueSelectedDevices({inputs:false,cameras:true,outputs:false});};
$('screen').onclick=async(event,{valid=()=>true,signal,handled=false}={})=>{
  if(screenChanging)return;
  if(native?.screenSources&&!screenStream){return callMenus.choose('screen',{valid,confirmed:()=>!!screenStream?.getVideoTracks().some(track=>track.readyState==='live'&&track.enabled)});}
  if(screenStream){screenChanging=true;$('screen').disabled=true;try{await screenMemory.forget([screenStream,...(extraScreens?.streams()??[])]);await stopScreen();}finally{screenChanging=false;$('screen').disabled=closed;}return;}
  const serial=++screenSerial;let owned;
  try{
    const ticket=mediaScope.ticket();screenChanging=true;$('screen').disabled=true;
    if(!navigator.mediaDevices.getDisplayMedia)throw new Error('Bildschirmfreigabe wird auf diesem Gerät nicht angeboten.');
    if(native){const capability=await native.capabilities();if(!capability.screen){await native.permissions?.();throw new Error('Bitte Bildschirmaufnahme in der geöffneten Berechtigungseinrichtung freigeben und danach erneut teilen.');}}
    mediaScope.assert(ticket);if(serial!==screenSerial)throw captureEnded();
    const stream=await screenMemory.capture({signal});
    owned=await installScreenStream(stream,ticket,serial,valid);
 }catch(error){owned?.dispose();if(serial===screenSerial&&(screenOwned||pendingScreenOwned))await stopPrimaryScreen();if(error.name!=='AbortError'&&!handled)reportError(error);return{ok:false,error:error.message,cancelled:error.name==='AbortError'};}
  finally{screenChanging=false;if(pendingScreenOwned===owned)pendingScreenOwned=null;$('screen').disabled=closed;}
};

async function installScreenStream(stream,ticket,serial,valid=()=>true){
 const owned=mediaScope.own(stream,()=>{},ticket);pendingScreenOwned=owned;
    if(!stream.getVideoTracks()[0]||stream.getVideoTracks()[0].readyState==='ended')throw new Error('Die Bildschirmfreigabe wurde beendet.');
    if(!valid()||serial!==screenSerial)throw captureEnded();
    const sharing=await screenMemory.ready(stream);
    mediaScope.assert(ticket);if(!valid()||serial!==screenSerial)throw captureEnded();
    if(stream.getVideoTracks()[0].readyState==='ended')throw new Error('Die Bildschirmfreigabe wurde beendet.');
    screenPaused=false;screenStream=stream;screenOwned=owned;pendingScreenOwned=null;screenControllable=!!sharing.controllable;
    watchScreenTrack(stream,owned,serial);
    await remoteControl.setShare(screenControllable);mediaScope.assert(ticket);if(!valid()||serial!==screenSerial)throw captureEnded();if(stream.getVideoTracks()[0].readyState==='ended')throw new Error('Die Bildschirmfreigabe wurde beendet.');announceControl();
    for(const peer of peers.values())for(const track of stream.getTracks())peer.pc.addTrack(track,stream);
    video(stream,'local-screen',screenMemory.name?.(stream)??'Bildschirm',true);void promptScreenStage(stream);$('screen').textContent='Freigabe beenden';refreshQuickMedia();for(const peer of peers.values())void refreshVideoSenders(peer);
 return owned;
}
async function adoptPrejoinScreen(){if(!screenPreview?.stream)return;if(!mediaScope.active||closed||!may('screenShare')){screenPreview.stop();void native?.stopShare();return;}const [stream,...additional]=screenPreview.takeAll(),serial=++screenSerial;screenChanging=true;try{await installScreenStream(stream,mediaScope.ticket(),serial);for(const extra of additional)extraScreens.adopt(extra);}catch(error){await stopScreen();reportError(error);}finally{screenChanging=false;$('screen').disabled=closed;}}
function watchScreenTrack(stream,owned,serial){stream.getVideoTracks()[0].onended=()=>{if(screenStream===stream&&screenOwned===owned&&screenSerial===serial){screenHistory.push({id:stream.id,label:screenMemory.name?.(stream)||stream.getVideoTracks()[0]?.label||'Bildschirm'});void stopPrimaryScreen();}};}
function syncScreenSenders(peer,stream,enabled){peer.screenSenders??=new ScreenSenders(peer.pc,()=>peers.get(peer.id)===peer&&!peer.removing&&peer.pc.signalingState!=='closed');return peer.screenSenders.sync(stream,enabled);}
async function togglePrimaryScreen(){
 if(!screenStream||screenStream.getVideoTracks()[0]?.readyState!=='live')throw Error('Bildschirmfreigabe beendet. Bitte Quelle erneut wählen.');
 const tracks=screenStream.getTracks();const nextPaused=!screenPaused;await screenMemory.active(screenStream,!nextPaused);screenPaused=nextPaused;
 if(screenPaused){for(const track of tracks)track.enabled=false;await Promise.all([...peers.values()].map(peer=>syncScreenSenders(peer,screenStream,false)));disposeMedia('local-screen');await remoteControl.setShare(false);}
 else{for(const track of tracks)track.enabled=true;await Promise.all([...peers.values()].map(peer=>syncScreenSenders(peer,screenStream,true)));video(screenStream,'local-screen',screenMemory.name?.(screenStream)??'Bildschirm',true);await remoteControl.setShare(screenControllable);}
 announceControl();refreshQuickMedia();for(const peer of peers.values())void refreshVideoSenders(peer);
}
function stopScreen(){screenHistory=[];extraScreens?.stop();return stopPrimaryScreen();}
function stopPrimaryScreen(){
  screenSerial++;screenControllable=false;
  const tasks=[];try{tasks.push(remoteControl.setShare(false));}catch(error){tasks.push(Promise.reject(error));}try{tasks.push(native?.stopShare());}catch(error){tasks.push(Promise.reject(error));}
  const tracks=new Set([screenOwned,pendingScreenOwned].filter(Boolean).flatMap(owner=>owner.stream.getTracks())),owners=new Set([screenOwned,pendingScreenOwned].filter(Boolean));
  screenPaused=false;screenStream=null;screenOwned=null;pendingScreenOwned=null;for(const owner of owners)owner.dispose();
  for(const peer of peers.values())for(const sender of peer.pc.getSenders())if(tracks.has(sender.track))try{peer.pc.removeTrack(sender);}catch(error){reportError(error);}
  announceControl();disposeMedia('local-screen');$('screen').textContent='Bildschirm teilen';refreshQuickMedia();for(const peer of peers.values())void refreshVideoSenders(peer);
  return Promise.allSettled(tasks).then(results=>{if(!closed&&results.some(result=>result.status==='rejected'))notice('Bildschirm beendet; Steuerungsfreigabe konnte nicht vollständig bestätigt werden.');return results;});
}
$('lock').onclick = () => command({ type: 'lock', locked: $('lock').dataset.locked !== 'true' });
$('invite').onclick=invitationAction({button:$('invite'),status:$('invite-status'),field:$('invite-link'),link:()=>invitationOrigin+'/room/'+(session.slug??session.room),copy:async value=>{if(native?.copyInvitation){const result=await native.copyInvitation(session.slug??session.room);if(!result?.ok||result.link!==value)throw Error('Zwischenablage nicht bestätigt.');}else{await copyBrowserText(value);}}});
function updateOwnerLink(){const saved=savedRooms.find(session?.room);$('save-room').textContent=saved?'✓ Raum gespeichert':'☆ Raum speichern';$('save-room').disabled=!!saved;
const root=$('owner-link-panel');if(!root)return;root.hidden=!session?.ownerKey;if(!root.hidden)$('owner-link').value=invitationOrigin+'/room/'+(session.slug??session.room)+'#owner='+session.ownerKey;const named=$('named-room-url');if(named){named.value=invitationOrigin+'/room/'+(session.slug??session.room);$('fixed-room-url').value=invitationOrigin+'/room/'+session.room;$('invite').textContent=session.slug?'Namenslink kopieren':'Einladungslink kopieren';}}
$('invite-id').onclick=invitationAction({button:$('invite-id'),status:$('invite-id-status'),field:$('invite-id-fallback'),link:()=>invitationOrigin+'/room/'+session.room,copy:async value=>{if(native?.copyInvitation){const result=await native.copyInvitation(session.room);if(!result?.ok||result.link!==value)throw Error('Zwischenablage nicht bestätigt.');}else{await copyBrowserText(value);}}});
$('copy-owner').onclick=invitationAction({button:$('copy-owner'),privateOwner:true,status:$('owner-status'),field:$('owner-link'),link:()=>invitationOrigin+'/room/'+(session.slug??session.room)+'#owner='+session.ownerKey,copy:async value=>{if(native?.copyOwnerInvitation){const result=await native.copyOwnerInvitation(session.slug??session.room,session.ownerKey);if(!result?.ok||result.link!==value)throw Error('Zwischenablage nicht bestätigt.');}else{await copyBrowserText(value);}}});
if($('permissions')){
 const button=$('permissions');button.hidden=!native;
 const refresh=async()=>{if(!native?.permissionStatus)return;try{const state=await native.permissionStatus(),count=['microphone','camera','screen','control'].filter(kind=>state[kind]==='granted').length;button.textContent=(count===4?'✓ ':'')+count+'/4';button.classList.toggle('permissions-granted',count===4);button.setAttribute('aria-label','Berechtigungen: '+count+' von 4 freigegeben');}catch{button.classList.remove('permissions-granted');}};
 button.onclick=()=>native.permissions().then(refresh).catch(reportError);window.addEventListener('focus',()=>void refresh());void refresh();
}
audio.onOutputError=error=>reportError(error);audio.onOutputState=(id,state,error)=>deviceCheck?.outputState(id,state,error);
deviceCheck=mountDeviceCheck($('device-check'),{initial:preferredDevices,current:()=>preferredDevices,onSelection:value=>{queueMicrotask(()=>void recordDiagnosticDevices());sessionActivity?.record({kind:'media',action:'selection',phase:'observed',inputs:value.inputs?.length??0,outputs:value.outputs?.length??0,cameras:(value.cameras??[]).length||Number(!!value.camera),active:value.cameraEnabled===true});const changed=keys=>keys.some(key=>JSON.stringify(preferredDevices[key])!==JSON.stringify(value[key]));const changes={inputs:changed(['inputs','inputChannels']),cameras:changed(['camera','cameras','cameraEnabled','videoProfile']),outputs:changed(['outputs','outputChannels'])};preferredDevices={...preferredDevices,...value};writePreferences(qaLocalStorage,preferredDevices);for(const [id,chosen] of [['microphone',value.inputs[0]],['camera',value.camera]])if(chosen&&[...$(id).options].some(option=>option.value===chosen))$(id).value=chosen;audio.setOutputs(value.outputs,value.outputChannels);if(mediaScope.active&&!closed&&Object.values(changes).some(Boolean))void queueSelectedDevices(changes);}});
function callMenuAllowed(kind){if(closed||!mediaScope.active)return false;if(kind==='screen'&&mobileClient)return false;if(kind==='invite')return may('invite');if(kind==='people')return session?.role==='host'||guestPolicy.state.participants[session?.id]?.locked!==true;if(kind==='mode')return session?.role==='host'||guestPolicy.state.controlsLocked!==true&&may('audioMode');if(kind==='microphone')return may('sources')&&may('microphone');return may(kind==='camera'?'camera':kind==='screen'?'screenShare':'devices');}
const callScreenSources=screenMenuSources(screenMemory);
async function callMenuItems(kind){
 if(kind==='invite')return [{id:'named',label:invitationOrigin+'/room/'+(session.slug??session.room),target:session.slug??session.room},{id:'fixed',label:invitationOrigin+'/room/'+session.room,target:session.room},{id:'name',label:session.slug??session.room},{id:'id',label:session.room}].map(item=>{const run=async()=>{if(item.target&&native?.copyInvitation){const result=await native.copyInvitation(item.target);if(!result?.ok||result.link!==item.label)throw Error('Zwischenablage nicht bestätigt.');}else await copyBrowserText(item.label);};return{...item,action:true,confirm:true,run,controls:[{icon:'copy',confirm:true,label:'Kopieren: '+item.label,run}]};});
 if(kind==='people')return [...(session.role==='host'&&waitingMembers.length?[{id:'admit-all',label:'Warteraum',action:true,disabled:true,controls:[{text:'✓ Alle hereinlassen',label:'Alle hereinlassen',run:()=>admitWaiting({all:true})}]},...waitingMembers.map(member=>({id:'waiting-'+member.id,label:member.name+' · wartet',action:true,disabled:true,controls:[{text:'✓ Hereinlassen',label:member.name+' hereinlassen',run:()=>admitWaiting({id:member.id})}]}))]:[]),...[session,...[...peers.values()].map(peer=>peer.member)].filter(Boolean).map(member=>{const own=member.id===session.id,remote=remoteMix.sources(member.id),audible=own?[...sources.values()].some(s=>!s.muted&&!s.unavailable):remote.some(s=>!s.muted&&!s.unavailable);return{id:member.id,label:member.name+(own?' (du)':''),action:true,disabled:true,controls:session.role==='host'?[{icon:'microphone',label:(audible?'Mikrofon ausschalten: ':'Mikrofon einschalten: ')+member.name,off:!audible,disabled:!own&&!peers.has(member.id),run:async()=>{if(own){await $('quick-microphone').onclick();return;}const result=await roomPost('/api/participant-control',{id:member.id,action:audible?'microphone-off':'microphone-on'});notice(result.accepted?'Mikrofonänderung angefragt; Bestätigung ausstehend.':'Mikrofonänderung nicht bestätigt.');}},{icon:'leave',label:'Teilnehmer entfernen: '+member.name,disabled:own,run:event=>participantRemoval.confirm(member.id,event)}]:[]};})];
 if(kind==='screen')return [...(screenStream?[{id:'primary',label:screenMemory.name?.(screenStream)||screenStream.getVideoTracks()[0]?.label||'Bildschirm',checked:!screenPaused}]:[]),...[...(extraScreens?.entries?.values()??[])].map(entry=>({id:entry.stream.id,label:(screenMemory.name?.(entry.stream)||entry.stream.getVideoTracks()[0]?.label||'Bildschirm')+(entry.stream.getVideoTracks()[0]?.readyState==='ended'?' · Freigabe beendet':''),checked:entry.active,disabled:entry.stream.getVideoTracks()[0]?.readyState==='ended'})),...screenHistory.map(entry=>({...entry,label:entry.label+' · Freigabe beendet',checked:false,disabled:true})),...screenMemory.entries.filter(source=>![screenStream,...(extraScreens?.entries?.values()??[])].some(value=>screenMemory.id(value?.stream??value)===source.id)).map(source=>({id:'saved:'+source.id,label:source.name,checked:false,controls:[{text:'×',label:'Bildschirmquelle entfernen: '+source.name,run:()=>screenMemory.forgetSource(source.id)}]})),...(native?.screenSources?availableScreenMenuRows(await callScreenSources(),screenMemory.entries):[{id:'add',label:'Quelle wählen',action:true,add:true}])];
 const browserDevices=await navigator.mediaDevices.enumerateDevices(),devices=kind==='microphone'?await nativeAudioInputs.devices(browserDevices):browserDevices,type={microphone:'audioinput',camera:'videoinput',output:'audiooutput'}[kind];const found=mobileClient&&kind!=='camera'?mobileAudioDevices(devices,type):devices.filter(d=>d.kind===type&&d.deviceId);if(kind==='output'){const outputChanged=audio.setOutputCatalog?.(devices);if(outputChanged&&audio.running)await audio.selectOutput(audio.context);}if(kind==='output'&&(!mobileClient||!found.length)&&!found.some(d=>d.deviceId==='default'))found.unshift({deviceId:'default',label:'Systemausgabe'});if(kind==='output'&&!mobileClient)for(const id of preferredDevices.outputs??[])if(!found.some(device=>device.deviceId===id))found.push({deviceId:id,label:'Ausgewähltes Gerät · nicht verfügbar',unavailable:true});
 return found.map(device=>{const id=device.deviceId;let checked=false;if(kind==='camera')checked=[cameraStream,...(extraCameras?.streams()??[])].filter(Boolean).some(stream=>{const track=stream.getVideoTracks()[0];return track?.readyState==='live'&&track.getSettings().deviceId===id;});else if(kind==='microphone')checked=[...sources.values()].some(s=>!s.unavailable&&s.stream.getAudioTracks()[0]?.readyState==='live'&&(mobileClient?mobileAudioId(s.deviceId??s.stream.getAudioTracks()[0]?.getSettings().deviceId,devices,type)===id:s.deviceId===id||s.stream.getAudioTracks()[0]?.getSettings().deviceId===id));else checked=mobileClient?(audio.outputPlan?.().fallback===true?mobileAudioId('default',devices,type):mobileAudioId((preferredDevices.outputs??['default'])[0],devices,type))===id:(preferredDevices.outputs??['default']).includes(id)||id==='default'&&audio.outputPlan?.().fallback===true;const item={id,label:(kind==='output'?outputDeviceLabel(device,devices):device.label)||{camera:'Kamera',microphone:'Audioeingang',output:'Audioausgang'}[kind],checked,disabled:kind==='output'&&checked&&((preferredDevices.outputs??['default']).length<=1||id==='default'&&audio.outputPlan?.().fallback===true)};if(checked&&kind==='microphone'){const source=[...sources.values()].find(source=>source.deviceId===id&&!source.unavailable);if(source?.graph?.channelCount>1)item.channel={count:source.graph.channelCount,value:source.selectedChannel??null,change:value=>selectSourceChannel(source,value)};}if(checked&&kind==='output'&&!device.unavailable){const route=audio.outputContext?audio.outputContext(id):id===(audio.outputDevice??'default')?(audio.primaryRoute?audio.primaryRoute.context:audio.context):audio.extraOutputs.get(id==='default'?'':id)?.context,count=route?.destination?.maxChannelCount??1;if(count>1)item.channel={count:Math.min(count,32),value:preferredDevices.outputChannels?.[id]??null,change:async value=>{const previous=preferredDevices.outputChannels?.[id]??null;preferredDevices.outputChannels??={};preferredDevices.outputChannels[id]=value;audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);try{await audio.selectOutput(audio.context);if(audio.outputErrors?.has(id==='default'?'':id))throw Error('Ausgangskanäle nicht verbunden.');writePreferences(qaLocalStorage,preferredDevices);}catch(error){preferredDevices.outputChannels[id]=previous;audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);await audio.selectOutput(audio.context).catch(()=>{});throw error;}}};}return item;});
}
async function changeCallSource(kind,item,{valid=()=>true}={}){
 if(!callMenuAllowed(kind))throw Error('Diese Bedienung steuert dein Gastgeber.');
 if(kind==='screen'){if(item.id.startsWith('available:')||item.id.startsWith('saved:')){const ticket=mediaScope.ticket(),stream=await(item.id.startsWith('available:')?screenMemory.select(item.id.slice(10)):screenMemory.reopen(item.id.slice(6)));try{mediaScope.assert(ticket);if(!valid())throw captureEnded();if(!screenStream)await installScreenStream(stream,ticket,++screenSerial,valid);else extraScreens.adopt(stream);}catch(error){stream.getTracks().forEach(track=>track.stop());throw error;}}else if(item.id==='add'){if(!screenStream){const result=await $('screen').onclick(null,{handled:true});if(result?.ok===false){if(result.cancelled)return;throw Error(result.error);}}else await extraScreens.add({handled:true});}else if(item.id==='primary')await togglePrimaryScreen();else if(item.checked){await screenMemory.active(extraScreens.entries.get(item.id).stream,false);extraScreens.pause(item.id);}else{await screenMemory.active(extraScreens.entries.get(item.id).stream,true);extraScreens.resume(item.id);}notice('Bildschirmquellen aktualisiert.');return;}
 const key={camera:'cameras',microphone:'inputs',output:'outputs'}[kind],previous={...preferredDevices},selected=new Set(kind==='camera'&&!preferredDevices.cameraEnabled?[]:preferredDevices[key]??(kind==='camera'?[preferredDevices.camera].filter(Boolean):[]));if(mobileClient&&kind!=='camera'){const catalog=await navigator.mediaDevices.enumerateDevices(),type=kind==='microphone'?'audioinput':'audiooutput',previousIds=[...selected].map(id=>mobileAudioId(id,catalog,type));if(!valid()||!callMenuAllowed(kind))throw captureEnded();selected.clear();for(const id of singleAudioChoice(previousIds,item.id,item.checked))selected.add(id);}else if(item.checked)selected.delete(item.id);else selected.add(item.id);preferredDevices={...preferredDevices,[key]:[...selected]};if(kind==='camera'){preferredDevices.camera=preferredDevices.cameras[0]??'';preferredDevices.cameraEnabled=selected.size>0;}if(kind==='microphone'&&!item.checked)preferredDevices.microphoneEnabled=true;
 try{if(kind==='output'){audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);await audio.selectOutput(audio.context);const id=item.id==='default'?'':item.id;if(!item.checked&&(audio.hasOutput?!audio.hasOutput(item.id):audio.outputErrors?.has(id)||!((audio.outputApplied??'')===id||audio.extraOutputs.has(id))))throw Error('Diese Audioausgabe konnte nicht verbunden werden.');}else await queueSelectedDevices({inputs:kind==='microphone',cameras:kind==='camera',outputs:false});const actual=await callMenuItems(kind);if(actual.find(row=>row.id===item.id)?.checked===item.checked)throw Error('Die Quelle konnte nicht umgeschaltet werden.');writePreferences(qaLocalStorage,preferredDevices);notice(item.checked?'Quelle entfernt.':'Quelle hinzugefügt.');}catch(error){preferredDevices=previous;audio.setOutputs(previous.outputs,previous.outputChannels);if(kind==='output')await audio.selectOutput(audio.context).catch(()=>{});else await queueSelectedDevices({inputs:kind==='microphone',cameras:kind==='camera',outputs:false});throw error;}
}
extraScreens=new ExtraScreens({media:{getDisplayMedia:()=>screenMemory.capture()},scope:mediaScope,onAdd:(_,stream,{resumed=false}={})=>{video(stream,'local-screen-extra-'+stream.id,screenMemory.name?.(stream)??'Bildschirm',true);if(!resumed)void promptScreenStage(stream);refreshQuickMedia();for(const peer of peers.values())void syncScreenSenders(peer,stream,true).then(()=>refreshVideoSenders(peer)).catch(reportError);callMenus?.refresh();},onRemove:(_,stream)=>{for(const peer of peers.values())void syncScreenSenders(peer,stream,false).then(()=>refreshVideoSenders(peer)).catch(reportError);disposeMedia('local-screen-extra-'+stream.id);refreshQuickMedia();},onError:reportError});
callMenus=mountCallMenus({toolbar:$('session-tools'),items:callMenuItems,allowed:callMenuAllowed,changed:changeCallSource,mode:()=>session?.role==='host'?(guestPolicy.state.audioMode??mode):mode,onDiagnostic:(kind,error)=>sessionActivity?.record({kind:'error',action:kind==='mode'?'audio-mode':kind==='microphone'?'microphone-choice':kind==='output'?'output-choice':kind==='camera'?'camera-choice':kind==='screen'?'screen-choice':'operation',phase:'failed',error:typeof error.code==='string'?error.code:error.name}),onMode:async requested=>{await sessionAudioMode.choose(requested);},onError:reportError});
const guestControlLock=mountGuestControlLock({root:document.body,toolbar:$('session-tools'),recording:$('record-start').parentElement,session:()=>closed?null:session,policy:guestPolicy,setup:()=>guestSetup.active,save:savePolicy,changed:()=>{sessionActivity?.record({kind:'session',action:'controlsLocked',phase:'confirmed',active:guestPolicy.state.controlsLocked===true});applyGuestPolicy();},onError:reportError});
const mobileCallBar=mountMobileCallBar({root:$('session'),enabled:mobileClient});
guestVideoControls=mountGuestVideoControls({mobileBar:mobileClient?mobileCallBar:null,ownMix:()=>[...sources.values()].map(source=>({id:source.id,name:source.name,db:source.gainDb??0,allowed:may('sourceMix'),gain:db=>{if(!may('sourceMix'))return;source.graph?.setGainDb(db);source.gainDb=db;renderSources();announceSources();}})),owns:view=>view.card.dataset.member===session?.id,removeAction:removeVideoAction,mix:view=>{const peer=peers.get(view.card.dataset.member);return peer?remoteMix.sources(peer.id).map(source=>({...remoteSourceState(peer,source),id:source.id,name:source.name,gain:db=>{if(!may('receiveMix'))return;remoteMix.set(peer.id,source.id,{...remoteMix.settings(peer.id,source.id),db});applyRemoteMix(peer,source.id);renderRemoteSources();}})):[];},toolbar:$('session-tools'),dock:$('settings-dock'),extras:[$('leave'),$('permissions')],onError:reportError,views:()=>[...videoLayout.views.values()].filter(view=>view.card.isConnected),current:()=>session,allowed:mayPresentation,canHide:()=>may('layout'),stage:()=>guestPolicy.state.stage,closeMenus:()=>callMenus?.close(),hideSettings:()=>workspace.hide(),beforeRestore:()=>{if(videoFullscreen.card)void videoFullscreen.exit();},beforeFocus:view=>{if(videoFullscreen.card&&videoFullscreen.card!==view.card)void videoFullscreen.exit();}});
setControlIcon($('quick-output'),'speaker','Lautsprecher ausschalten');$('quick-output').setAttribute('aria-pressed',String(!audio.outputMuted));
$('quick-output').onclick=()=>{if(!may('receiveMute'))return;const muted=audio.setOutputMuted(!audio.outputMuted);setControlIcon($('quick-output'),'speaker',muted?'Lautsprecher einschalten':'Lautsprecher ausschalten',{off:muted});$('quick-output').setAttribute('aria-pressed',String(!muted));};
$('quick-screen').onclick=async()=>{if(!may('screenShare'))return;if(screenStream&&!screenPaused||extraScreens.streams().length){if(screenStream&&!screenPaused)await togglePrimaryScreen();for(const [id,entry]of extraScreens.entries)if(entry.active){await screenMemory.active(entry.stream,false);extraScreens.pause(id);}}else if(screenStream||[...extraScreens.entries.values()].some(entry=>entry.stream.getVideoTracks()[0]?.readyState==='live')){if(screenStream)await togglePrimaryScreen();for(const [id,entry]of extraScreens.entries)if(!entry.active&&entry.stream.getVideoTracks()[0]?.readyState==='live'){await screenMemory.active(entry.stream,true);extraScreens.resume(id);}}else{callMenus.open('screen');return;}callMenus.refresh();};
let guestSetupDialog=null,guestSetupTimer=null,guestDeviceHome=null;
function closeGuestSetup(){clearInterval(guestSetupTimer);guestSetupTimer=null;if(!guestSetupDialog)return;const check=$('device-check');if(guestDeviceHome?.isConnected)guestDeviceHome.append(check);guestSetupDialog.close();guestSetupDialog.remove();guestSetupDialog=null;}
function showGuestSetup(){
 if(!guestSetup.active||closed)return;const dialog=document.createElement('dialog'),title=document.createElement('h2'),preview=document.createElement('div'),confirm=document.createElement('button'),leave=document.createElement('button'),status=document.createElement('p'),check=$('device-check');dialog.className='panel guest-device-setup';dialog.setAttribute('aria-label','Geräte bestätigen');title.textContent='Geräte prüfen';preview.className='setup-video-previews';confirm.textContent='✓ Geräte bestätigen';leave.textContent='↪ Raum verlassen';leave.className='secondary';status.setAttribute('role','status');guestDeviceHome=check.parentElement;dialog.append(title,check,preview,status,confirm,leave);document.body.append(dialog);guestSetupDialog=dialog;const previews=new Map();
 const readiness=()=>deviceSetupReadiness({inputs:preferredDevices.inputs??[],cameras:preferredDevices.cameras??[preferredDevices.camera].filter(Boolean),sources:[...sources.values()],streams:[cameraStream,...(extraCameras?.streams()??[])].filter(Boolean),microphoneEnabled:preferredDevices.microphoneEnabled,cameraEnabled:preferredDevices.cameraEnabled});
 const update=()=>{if(!guestSetup.active||closed)return;const streams=[cameraStream,...(extraCameras?.streams()??[])].filter(Boolean),ids=new Set(streams.map(s=>s.id));for(const [id,node]of previews)if(!ids.has(id)){node.srcObject=null;node.remove();previews.delete(id);}for(const stream of streams)if(!previews.has(stream.id)){const node=document.createElement('video');node.muted=true;node.playsInline=true;node.autoplay=true;node.srcObject=stream;node.setAttribute('aria-label',stream.getVideoTracks()[0]?.label||'Kameraprüfung');preview.append(node);previews.set(stream.id,node);void node.play().catch(reportError);}let ready=readiness();if(ready.ok&&preferredDevices.cameraEnabled&&[...previews.values()].some(node=>node.readyState<2||!node.videoWidth))ready={ok:false,reason:'Kamerabild wird noch geprüft.'};confirm.disabled=false;status.textContent='';confirm.textContent=ready.ok?'Geräte bestätigen':'Weiter';};
 confirm.onclick=()=>{try{guestSetup.confirm(()=>({ok:true}));for(const node of previews.values()){node.pause();node.srcObject=null;}closeGuestSetup();applyGuestPolicy();notice('');}catch(error){status.textContent=error.message;}};leave.onclick=()=>showLeaveChoice();dialog.addEventListener('cancel',event=>event.preventDefault());dialog.showModal();guestSetupTimer=setInterval(update,250);applyGuestPolicy();update();
}
function showLeaveChoice(){
 const dialog=document.createElement('dialog'),title=document.createElement('h2'),actions=document.createElement('div'),status=document.createElement('p');dialog.className='panel leave-choice';dialog.setAttribute('aria-label','Raum verlassen');title.textContent=session?.role==='host'?'Raum verlassen oder für alle beenden?':'Raum wirklich verlassen?';actions.className='buttons';status.setAttribute('role','status');dialog.append(title,actions,status);
 for(const [label,end]of [['↪ Verlassen',false],...(session?.role==='host'?[['■ Für alle beenden',true]]:[])]){const button=document.createElement('button');button.textContent=label;button.onclick=async()=>{for(const control of actions.children)control.disabled=true;status.textContent=end?'Raum wird beendet …':'Raum wird verlassen …';try{await leaveRoom(end);dialog.close();dialog.remove();}catch(error){status.textContent=error.message;for(const control of actions.children)control.disabled=false;}};actions.append(button);}const cancel=document.createElement('button');cancel.className='secondary';cancel.textContent='× Abbrechen';cancel.onclick=()=>{dialog.close();dialog.remove();};actions.append(cancel);dialog.addEventListener('cancel',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}

const saveAudioReport=audioReportExport({history:async()=>mergeRecoveredActivity(await audioTimelineJournal.snapshot(),await activityJournal.snapshot()),snapshot:async()=>({...audioDiagnosticReport(document),qaAudioRedundancy:{enabled:qaOpusRed,scope:'Codec preference and SDP only; wire protection and continuity unproven',peers:[...peers.values()].map(peer=>({preference:peer.audioRedundancy??{state:'pending'},local:audioRedundancyDescription(peer.pc?.localDescription?.sdp),remote:audioRedundancyDescription(peer.pc?.remoteDescription?.sdp)}))},videoLinks:videoLinkReport(peers.values(),[cameraStream,screenStream,...(extraCameras?.streams()??[]),...(extraScreens?.streams()??[])]),timeline:annotateActivityTimeline(audioTimeline.snapshot(),sessionActivity.snapshot()),activity:{...sessionActivity.snapshot(),retained:await activityJournal.snapshot(),bugReports:await bugArchive.list()}}),onState:state=>notice(state==='preparing'?'Audio-Prüfbericht wird vorbereitet.':'Download des lokalen Audio-Prüfberichts angefordert. Bitte die gespeicherte JSON-Datei prüfen.'),onError:reportError,download:value=>{
 let url,link;try{const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});url=URL.createObjectURL(blob);link=document.createElement('a');link.href=url;link.download='8020-Audio-Pruefung-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';link.hidden=true;document.body.append(link);link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(error){if(url)URL.revokeObjectURL(url);throw error;}finally{link?.remove();}
}});
mountAudioReportMenu({native,save:saveAudioReport,onError:reportError});
if(native||testMode||['127.0.0.1','localhost'].includes(location.hostname)||new URLSearchParams(location.search).get('audio-report')==='1'){
 const report=document.createElement('button');report.className='secondary';report.dataset.guestFeature='connection';report.textContent='⇩ Audio-Prüfbericht speichern';report.onclick=saveAudioReport;
 $('peer-metrics').after(report);if(new URLSearchParams(location.search).get('audio-report')==='1')document.querySelector('main').prepend(report);const afterReport=report.cloneNode(true);afterReport.onclick=saveAudioReport;$('after-call').append(afterReport);
}

if(testMode){const restart=document.createElement('button');restart.className='secondary';restart.dataset.guestFeature='connection';restart.textContent='⟳ Serververbindung testweise neu verbinden';restart.onclick=()=>{if(!connection||closed)return;notice('Serververbindung wird für die Prüfung neu verbunden.');connection.restart('Signalisierungstest');};$('peer-metrics').after(restart);}
let roomExitIntent=null;
async function leaveRoom(endForAll=false){
  if(endForAll&&session?.role!=='host')return;
  if(roomRecorder.active||roomRecorder.stopping)await stopRecording();
  await recordingHistoryLifecycle.settle();
  let queued=true;
  if(!roomExitIntent&&!closed&&session&&(endForAll||session.role==='guest'||session.hostAccess==='password'))roomExitIntent={action:endForAll?'end-room':'leave',access:session};
  try{if(roomExitIntent){roomActions.enqueue(roomExitIntent.action,roomExitIntent.access);roomExitIntent=null;}}catch(error){queued=false;reportError(error);}
  rememberDevices();
  await endSession();$('record-start').disabled=true;
  if(queued&&showAfterCall()){notice('Raum verlassen. Deine Aufnahme bleibt zum Speichern und Prüfen geöffnet.');}
  else if(queued)location.href=appHome;else notice('Lokale Aufnahmen wurden beendet. Der Serverabschluss konnte nicht gespeichert werden. Bitte „Raum verlassen“ erneut versuchen.');
}
$('leave').onclick=()=>showLeaveChoice();
$('end-room').onclick=()=>{$('end-room-confirm').hidden=false;};
$('cancel-end-room').onclick=()=>{$('end-room-confirm').hidden=true;};
$('confirm-end-room').onclick=()=>leaveRoom(true);
const permissionSourceRestores=new Map();
const livePermissionStream=stream=>stream?.getTracks().some(track=>track.readyState==='live'&&!track.muted);
window.addEventListener('connect-permission-check',event=>{event.detail.active=event.detail.active||!closed&&mediaScope.active&&(event.detail.kind==='microphone'?[...sources.values()].some(source=>!source.unavailable&&livePermissionStream(source.stream)):[cameraStream,...(extraCameras?.streams()??[])].some(livePermissionStream));});
window.addEventListener('connect-permission-state',event=>{
 const kind=event.detail?.kind;if(!mobileClient||closed||!mediaScope.active||session?.waiting||!['microphone','camera'].includes(kind)||event.detail.state!=='granted'||permissionSourceRestores.has(kind))return;
 if(kind==='microphone'&&(!may('sources')||!may('microphone'))||kind==='camera'&&!may('camera'))return;
 const intent=JSON.stringify(kind==='microphone'?[preferredDevices.inputs,preferredDevices.microphoneEnabled]:[preferredDevices.camera,preferredDevices.cameras,preferredDevices.cameraEnabled]);
 const ticket=mediaScope.ticket();const task=(async()=>{
  const found=await navigator.mediaDevices.enumerateDevices();
  if(closed||!mediaScope.current(ticket)||intent!==JSON.stringify(kind==='microphone'?[preferredDevices.inputs,preferredDevices.microphoneEnabled]:[preferredDevices.camera,preferredDevices.cameras,preferredDevices.cameraEnabled]))return;
  const selected=permissionSourceSelection(kind,preferredDevices,found);if(!selected)return;
  const current=kind==='microphone'?[...sources.values()].filter(source=>!source.synthetic).map(source=>({id:source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId,stream:source.stream,unavailable:source.unavailable})):[{id:cameraSelectionId??cameraStream?.getVideoTracks()[0]?.getSettings().deviceId,stream:cameraStream},...[...(extraCameras?.entries??[])].map(([id,value])=>({id,stream:value.stream}))];
  if(permissionSourcesReady(kind,selected,current))return;
  preferredDevices={...preferredDevices,...selected};writePreferences(qaLocalStorage,preferredDevices);
  if(kind==='microphone')for(const source of sources.values())if(!livePermissionStream(source.stream))source.unavailable=true;
  if(kind==='camera'&&cameraStream&&!livePermissionStream(cameraStream))stopCamera();
  await queueSelectedDevices({inputs:kind==='microphone',cameras:kind==='camera',outputs:false});
 })();permissionSourceRestores.set(kind,task);void task.catch(reportError).finally(()=>permissionSourceRestores.delete(kind));
});
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', () => devices().catch(reportError));
else notice('Kamera und Mikrofon benötigen HTTPS oder einen lokalen Browser.');
extraCameras=new ExtraCameras({media:navigator.mediaDevices,scope:mediaScope,format:requestCameraFormat,onAdd:(id,stream)=>{const key='local-camera-extra-'+stream.id;video(stream,key,'Du · '+(stream.getVideoTracks()[0].label||'Kamera'),true);for(const peer of peers.values()){for(const track of stream.getTracks())peer.pc.addTrack(track,stream);void refreshVideoSenders(peer);}refreshQuickMedia();},onRemove:(_,stream)=>{const tracks=new Set(stream.getTracks());for(const peer of peers.values()){for(const sender of peer.pc.getSenders())if(tracks.has(sender.track))peer.pc.removeTrack(sender);void refreshVideoSenders(peer);}disposeMedia('local-camera-extra-'+stream.id);refreshQuickMedia();},onError:reportError});
const screenPreviewButton=$('prejoin-share'),screenPreviewStatus=$('prejoin-screen-status'),savedScreenList=document.createElement('div');savedScreenList.className='saved-screen-list';$('prejoin-screen').append(savedScreenList);let screenListBusy=false,screenPicker,browserScreenReload;
function renderSavedScreens(){if(screenPicker){screenPicker.refresh();return;}savedScreenList.replaceChildren();for(const source of screenMemory.entries){const row=document.createElement('div'),toggle=document.createElement('button'),remove=document.createElement('button'),active=()=>screenPreview.streams().find(stream=>screenMemory.id(stream)===source.id);row.className='saved-screen-row';toggle.type=remove.type='button';toggle.className=remove.className='secondary';toggle.textContent=(active()?'✓ ':'')+source.name;toggle.setAttribute('aria-pressed',String(!!active()));setControlIcon(remove,'trash','Bildschirmquelle entfernen: '+source.name);toggle.disabled=remove.disabled=screenListBusy;toggle.onclick=async()=>{if(screenListBusy)return;screenListBusy=true;renderSavedScreens();try{const current=active();if(current){await screenMemory.active(current,false);const retained=screenPreview.takeAll().filter(stream=>stream!==current);current.getTracks().forEach(track=>track.stop());await screenPreview.restore(retained);}else{const stream=await screenMemory.reopen(source.id);await screenPreview.restore([...screenPreview.takeAll(),stream]);}screenPreviewStatus.textContent='';}catch(error){screenPreviewStatus.textContent=error.message;}finally{screenListBusy=false;renderSavedScreens();}};remove.onclick=async()=>{if(screenListBusy)return;screenListBusy=true;renderSavedScreens();try{const current=active();await screenMemory.forgetSource(source.id);if(current){const retained=screenPreview.takeAll().filter(stream=>stream!==current);current.getTracks().forEach(track=>track.stop());await screenPreview.restore(retained);}}catch(error){screenPreviewStatus.textContent=error.message;}finally{screenListBusy=false;renderSavedScreens();}};row.append(toggle,remove);savedScreenList.append(row);}}
screenPreview=new ScreenPreview({media:{getDisplayMedia:()=>screenMemory.capture()},video:$('prejoin-screen-preview'),onState:(state,text)=>{screenPreviewStatus.textContent=text;screenPreviewButton.disabled=state==='loading';setControlIcon(screenPreviewButton,'screen',state==='ready'?'Bildschirmfreigabe beenden':'Bildschirmquelle wählen');browserScreenReload?.sync();screenPreviewButton.setAttribute('aria-pressed',String(state==='ready'));renderSavedScreens();}});
async function togglePrejoinScreen(){if(screenListBusy)return;if(screenPreview.stream){await screenMemory.forget(screenPreview.streams());screenPreview.stop();await native?.stopShare();return;}if(native){const capability=await native.capabilities();if(!capability.screen){await native.permissions?.();screenPreviewStatus.textContent='Bildschirmfreigabe noch nicht vorhanden.';return;}}await screenPreview.start();}
screenPreviewButton.onclick=()=>togglePrejoinScreen().catch(error=>{screenPreviewStatus.textContent=error.message;});
if(native?.screenSources){screenPreviewButton.hidden=true;savedScreenList.hidden=true;screenPicker=mountScreenSourcePicker({root:$('prejoin-screen'),preview:screenPreview,memory:screenMemory,allowed:()=>$('session').hidden!==false,onSuccess:()=>{screenPreviewStatus.textContent='';},onError:error=>{screenPreviewStatus.textContent=error.message;}});}else{setControlIcon(screenPreviewButton,'screen','Bildschirmquelle wählen');browserScreenReload=mountBrowserScreenReload({root:$('prejoin-screen'),preview:screenPreview,toggle:screenPreviewButton,allowed:()=>$('session').hidden!==false,onError:error=>{screenPreviewStatus.textContent=error.message;}});}
window.addEventListener('pagehide',()=>{screenMemory.cancel();screenPreview.stop();});
mountStartWindowFit({native,root:$('prejoin-layout'),main:document.querySelector('main'),session:$('session'),afterCall:$('after-call'),header:document.querySelector('header')});
if(native?.savedScreens)void screenMemory.restore().then(async value=>{if(screenPreview.stream){value.streams.forEach(stream=>stream.getTracks().forEach(track=>track.stop()));return;}await screenPreview.restore(value.streams);if(mediaScope.active&&!closed)await adoptPrejoinScreen();if(value.errors.length)screenPreviewStatus.textContent=value.errors.join(' · ');}).catch(error=>{screenPreviewStatus.textContent=error.message;});

$('save-room').onclick=async()=>{const button=$('save-room');button.disabled=true;button.textContent='… Raum speichern';try{if(!session.permanent){const response=await fetch(serviceURL('/api/permanent-room'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},body:'{}',signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok||value.permanent!==true)throw Error(value.error??'Nur der Gastgeber kann diesen Raum dauerhaft machen.');session={...session,...value};qaSessionStorage.setItem('8020-session',JSON.stringify(session));}savedRooms.save(session);savedRoomsUI?.render();button.textContent='✓ Raum gespeichert';notice('Raum gespeichert.');}catch(error){button.disabled=false;button.textContent='☆ Raum speichern';notice('Raum nicht gespeichert: '+error.message);}};
const roomId = location.pathname.split('/')[2]; if (roomId) $('room').value = roomId;
if(roomId)$('use-password').closest('label').hidden=true;
const roomEntry=mountRoomEntry({fixed:!!roomId,onTarget:result=>{if(roomId){const needed=result.passwordRequired===true&&!pendingOwnerKey;$('use-password').checked=needed;$('use-password').onchange();}},input:$('room'),button:$('enter-room'),status:$('room-target-status'),origin:serviceOrigin,invitationOrigin,url:target=>serviceURL('/api/room-target?room='+encodeURIComponent(target))});
hostPasswordEntry=mountHostPasswordEntry({input:$('room'),form:$('room-form'),button:$('enter-room'),fixed:!!roomId,url:target=>serviceURL('/api/room-target?room='+encodeURIComponent(target)),visible:()=>$('session').hidden,onCancel:()=>{joinPreparation?.abort();accessRequest.stop();}});
const savedSettings=mountSavedRoomSettings({hostAccessURL:serviceURL('/api/host-password-settings'),dialog:$('saved-room-settings'),url:serviceURL('/api/saved-room-settings'),invitationOrigin,copy:copyPublicRoomLink});
const roomBookmarks=new RoomBookmarks({store:savedRooms,pendingStorage:qaLocalStorage,url:serviceURL('/api/bookmark')});
async function copyPublicRoomLink(value){if(native?.copyInvitation){const target=parseRoomTarget(value,{origins:[serviceOrigin,invitationOrigin]}),result=await native.copyInvitation(target);if(!result?.ok||result.link!==value)throw Error('Zwischenablage nicht bestätigt.');}else await copyBrowserText(value);}
const prejoinCopy=mountRoomCopy({button:$('copy-room-link'),field:$('prejoin-copy-fallback'),manualField:true,status:$('prejoin-copy-status'),copy:copyPublicRoomLink,value:async()=>{
 const target=parseRoomTarget($('room').value,{origins:[serviceOrigin,invitationOrigin]});let room=savedRooms.find(target);
 if(!room){room=await roomBookmarks.save({target,name:$('name').value,password:$('use-password').checked?$('password').value:'',ownerKey:pendingOwnerKey??undefined});savedRoomsUI.render();}
 return publicRoomLink(invitationOrigin,room.slug??room.room);
}});
$('room').addEventListener('input',()=>{prejoinCopy.reset();$('prejoin-copy-fallback').hidden=true;$('prejoin-copy-status').textContent='';});

savedRoomsUI=mountSavedRooms({store:savedRooms,list:$('saved-rooms'),add:$('new-room'),star:$('bookmark-room'),onSettings:room=>void savedSettings.open(room).catch(error=>notice(error.message)),input:$('room'),name:$('name'),onChange:()=>void roomEntry.check(),onError:error=>notice('Raum konnte nicht aus der Liste entfernt werden: '+error.message)});if(!roomId)savedRoomsUI.choose();else $('permanent-rooms').hidden=true;
let pendingOwnerKey=new URLSearchParams(location.hash.slice(1)).get('owner');
$('bookmark-room').onclick=async()=>{const button=$('bookmark-room'),status=$('bookmark-status'),target=$('room').value;button.dataset.busy='true';button.disabled=true;button.textContent='…';status.dataset.saved='false';status.textContent='Wird gespeichert …';try{const normalized=parseRoomTarget(target,{origins:[serviceOrigin,invitationOrigin]}),remembered=savedRooms.find(normalized);const room=await roomBookmarks.save({target:normalized,name:$('name').value,password:$('use-password').checked?$('password').value:'',ownerKey:remembered?.ownerKey??pendingOwnerKey??undefined});savedRoomsUI.render();let same=false;try{same=parseRoomTarget($('room').value,{origins:[serviceOrigin,invitationOrigin]})===normalized;}catch{}if(same)savedRoomsUI.choose(room.room);status.dataset.saved='true';status.textContent='✓ Raum gespeichert.';}catch(error){status.textContent='Nicht gespeichert: '+error.message;}finally{button.dataset.busy='false';savedRoomsUI.refresh();}};
if(roomId&&!$('name').value){const remembered=savedRooms.find(roomId.toLowerCase());if(remembered)$('name').value=remembered.name;}
if(pendingOwnerKey){history.replaceState(null,'',location.pathname+location.search);notice('Privater Gastgeberzugang erkannt.');}
try {
  const saved = JSON.parse(qaSessionStorage.getItem('8020-session'));
  if (saved && (saved.room === roomId||saved.slug?.toLowerCase()===roomId?.toLowerCase()) && saved.expires > Date.now()) {
    session = saved;updateOwnerLink();setSessionEnabled(false); $('entry').hidden = true; $('session').hidden = false; $('lock').hidden = session.role !== 'host'; $('end-room').hidden = session.role !== 'host'; $('room-action-status').hidden=!roomActions.jobs.length;
    $('room-title').textContent = session.slug??(session.name + 's Musikraum');roomNameEditor.refresh();
    if(session.waiting)connect();else loadConfiguration();
  }
} catch { qaSessionStorage.removeItem('8020-session'); }
function foregroundRoom(){roomActions.online();if(session&&!closed){configLoader?.online();connection?.foreground();refreshMediaStatus();}}
window.addEventListener('online',foregroundRoom);
window.addEventListener('pageshow',foregroundRoom);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')foregroundRoom();});

const soundButton = document.createElement('button');soundButton.className='secondary';soundButton.hidden=true;soundButton.disabled=!mediaScope.active;soundButton.textContent='🔊 Ton wiederherstellen';soundButton.setAttribute('aria-label','Ton wiederherstellen');
const outputStatus=document.createElement('p');outputStatus.setAttribute('role','status');outputStatus.setAttribute('aria-live','polite');outputStatus.hidden=true;$('quality').after(soundButton,outputStatus);
audioOutput=new OutputActivation({allowed:()=>mediaScope.active&&!closed,snapshot:()=>{const blockedSpeech=[...document.querySelectorAll('#videos audio')].some(element=>!element.muted&&element.srcObject?.getAudioTracks().some(track=>track.readyState!=='ended')&&element.paused);return{ready:context===audio.context&&audio.running&&!blockedSpeech,state:blockedSpeech&&audio.running?'media-blocked':audio.context?.state};},activate:async()=>{for(const peer of peers.values())peer.playbackFailed=false;await audioContext();await Promise.all([...document.querySelectorAll('#videos audio')].filter(element=>!element.muted).map(element=>element.play()));},onState:value=>{soundButton.hidden=!value.visible;soundButton.disabled=!value.allowed;outputStatus.hidden=!value.visible;outputStatus.textContent=value.state==='blocked'?'Der Browser hat die Tonausgabe angehalten. Einmal „Ton wiederherstellen“ anklicken.':value.state==='failed'?'Tonausgabe nicht gestartet: '+value.error:'';}});
soundButton.onclick=()=>audioOutput.start(true);audioOutput.refresh();

if (testMode) {
 const debugMedia=document.createElement('button');debugMedia.className='secondary';debugMedia.dataset.guestFeature='sources';setControlIcon(debugMedia,'media','PRÜFUNG · Audioquellen');debugMedia.onclick=()=>workspace.open('media');$('session-tools').append(debugMedia);
  const stopWorker=document.createElement('button');stopWorker.className='secondary';stopWorker.dataset.guestFeature='connection';stopWorker.textContent='Audio-Hintergrundprozess testweise beenden';stopWorker.disabled=!channelBridge||channelBridge.failed;stopWorker.onclick=()=>{stopWorker.disabled=true;if(channelBridge&&!channelBridge.failed)channelBridge.fail({message:'Kontrollierter Audio-Worker-Abbruch',line:0});else notice('Kein aktiver Audio-Hintergrundprozess für diese Prüfung.');};$('sources').before(stopWorker);
  const reconnect=document.createElement('button');reconnect.dataset.guestFeature='connection';reconnect.className='secondary';reconnect.textContent='Raumverbindung testweise neu aufbauen';reconnect.onclick=()=>connection?.restart('Controlled local reconnect probe');$('sources').before(reconnect);
  const closePCM=document.createElement('button');closePCM.dataset.guestFeature='connection';closePCM.className='secondary';closePCM.textContent='Audiokanal testweise schließen';closePCM.onclick=()=>{const peer=[...peers.values()].find(peer=>peer.pcm?.readyState==='open');if(peer)peer.pcm.close();else notice('Kein offener Audiokanal für diese Prüfung.');};$('sources').before(closePCM);
  const pauseAudio=document.createElement('button');pauseAudio.dataset.guestFeature='receiveMix';pauseAudio.className='secondary';pauseAudio.textContent='Audiouhr testweise pausieren';pauseAudio.onclick=async()=>{if(!context){notice('Noch keine Tonausgabe geöffnet.');return;}await context.suspend();notice('Audiouhr für Prüfung pausiert. Automatische Wiederaufnahme wird versucht.');};$('sources').before(pauseAudio);
  const closeAudio=document.createElement('button');closeAudio.dataset.guestFeature='receiveMix';closeAudio.className='secondary';closeAudio.textContent='Tonausgabe testweise schließen';closeAudio.onclick=async()=>{if(!context){notice('Noch keine Tonausgabe geöffnet.');return;}await context.close();notice('Tonausgabe für Prüfung geschlossen. Automatischer Neuaufbau wird versucht.');};$('sources').before(closeAudio);
  const probeVideo=document.createElement('button');probeVideo.dataset.guestFeature='camera';probeVideo.className='secondary';probeVideo.textContent='Videoprüfbild 1920 × 1080 senden';
  probeVideo.onclick=async()=>{
    let timer;
    try {
      const ticket=mediaScope.ticket();notice('Videoprüfbild wird vorbereitet.');
      const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const drawing=canvas.getContext('2d');let frame=0;
      if(!drawing || !canvas.captureStream)throw new Error('Canvas-Videoprüfung ist in diesem Browser nicht verfügbar.');
      const paint=()=>{drawing.fillStyle='#142f2a';drawing.fillRect(0,0,1920,1080);drawing.strokeStyle='#d8f18c';for(let x=0;x<1920;x+=80){drawing.beginPath();drawing.moveTo(x,0);drawing.lineTo(x,1080);drawing.stroke();}drawing.fillStyle='#f4f5ec';drawing.font='72px sans-serif';drawing.fillText('80/20 · 1920 × 1080 · Prüfbild',80,200);drawing.fillText('Bild '+frame++,80,320);};
      paint();timer=setInterval(paint,200);
      await installCamera(canvas.captureStream(5),()=>clearInterval(timer),undefined,ticket);
    } catch(error) {clearInterval(timer);reportError(error);}
  };
  $('sources').before(probeVideo);
  const loseCamera=document.createElement('button');loseCamera.dataset.guestFeature='camera';loseCamera.className='secondary';loseCamera.textContent='Kameraausfall testweise auslösen';loseCamera.onclick=()=>{if(cameraStream)cameraEnded(cameraStream,cameraOwned);else notice('Keine aktive Kamera für diese Prüfung.');};$('sources').before(loseCamera);
  const stall=document.createElement('button'); stall.dataset.guestFeature='connection';stall.className='secondary'; stall.textContent='Oberfläche 200 ms anhalten';
  stall.onclick=()=>{const end=performance.now()+200; while(performance.now()<end) {} notice('Nur die Oberfläche wurde für 200 ms angehalten. Empfangswerte zum Vergleich ablesen.');};
  $('sources').before(stall);
  const tone = document.createElement('button'); tone.dataset.guestFeature='microphone sources'; tone.className = 'secondary'; tone.textContent = 'Synthetischen Prüfton senden';
  tone.onclick = async () => {
    try {
      const ticket=mediaScope.ticket(),input=await makeSyntheticInput(ticket);
      await registerSource(input.stream,input.cleanup,{synthetic:true,ticket});
      notice('Synthetischer Prüfton; kein Mikrofon und keine Hardwareprüfung.');
    } catch (e) { reportError(e); }
  };
  $('sources').before(tone);
  const channelTone=document.createElement('button');channelTone.dataset.guestFeature='microphone sources';channelTone.className='secondary';channelTone.textContent='Kanal-Prüfquelle 440 / 880 Hz';channelTone.onclick=async()=>{try{const ticket=mediaScope.ticket(),input=await makeSyntheticInput(ticket,true);await registerSource(input.stream,input.cleanup,{synthetic:true,ticket});notice('Kanal 1: 440 Hz · Kanal 2: 880 Hz · keine Hardwareprüfung.');}catch(error){reportError(error);}};$('sources').before(channelTone);
}

function applyPeerStats(p,stats){
 if(closed||peers.get(p.id)!==p||p.removing)return;
 p.iceRoute=iceRoute(stats);p.iceInventory=iceCandidateSummary(stats);
 p.videoSendStats=videoSendSnapshot(stats,p.pc?.getTransceivers?.()??[]);
 p.speechMetrics.update(stats,[...p.speechViews.entries()].filter(([,entry])=>remoteMix.sources(p.id).some(source=>source.mode==='speech'&&!source.unavailable&&source.stream===entry.stream)).map(([trackId,entry])=>({trackId,mid:entry.transceiver?.mid})),performance.now());
 Object.assign(p,p.speechMetrics.summary());
 if(p.adaptiveRed?.update(stats,performance.now(),{active:mode!=='lossless',connected:p.pc.connectionState==='connected'})){markNegotiation(p,'adaptive-audio-'+p.adaptiveRed.phase);void p.pc.onnegotiationneeded();}
      const transport=[...stats.values()].find(s=>s.type==='transport' && s.selectedCandidatePairId);
      const pair=transport ? stats.get(transport.selectedCandidatePairId) : [...stats.values()].find(s=>s.type==='candidate-pair' && s.nominated && s.state==='succeeded');
      if (Number.isFinite(pair?.currentRoundTripTime)) p.rtt=pair.currentRoundTripTime*1000;
      showMetrics();
}

setInterval(() => {
  for (const p of peers.values()) {
    if (p.pc.connectionState === 'closed') continue;
    if(p.pc.connectionState==='connected'){if(!p.background && p.pcm?.readyState==='open')p.probe?.tick();
    if(cameraStream || extraCameras?.entries.size || screenStream || p.videoSent.size)void refreshVideoSenders(p);}
    p.pc.getStats().then(stats=>applyPeerStats(p,stats)).catch(()=>{});
  }
},3000);

// One lightweight sample per second; preserve the bounded history after room end.
setInterval(()=>{
 if(!session||closed)return;const now=performance.now();
 audioTimeline.capture({routing:audioRoutingSnapshot(audio,[...sources.values()],mode),captureExpiredRanges,audioTimeMs:context?.currentTime*1000,audioRate:context?.sampleRate,localCapture:[...sources.values()].map(source=>{const track=source.stream?.getAudioTracks?.()[0],meter=source.meter;return{source:String(source.id),revision:source.revisionBase,frame:meter?.frame,rate:meter?.rate,inputFrames:meter?.inputFrames,missingFrames:meter?.missingFrames,meterAgeMs:source.meterAt===undefined?undefined:Math.max(0,now-source.meterAt),peak:meter?.peak,rms:meter?.rms,enabled:track?.enabled,muted:track?.muted,ready:track?.readyState,graphCurrent:source.graph?.context===context};}),connection:connection?.state,audio:context?.state,recording:roomRecorder.active,recordingRemote:recordingAccess.remote,recordingInputs:roomRecorder.inputs.size,players:players.size,sources:sources.size,nativeCapture:[...sources.values()].map(source=>({source:source.id,stats:nativeInputFor(source.stream)?.stats})).filter(source=>source.stats),captureExpiredPackets:captureExpiredPackets+workerCaptureExpiredPackets,peers:[...peers.values()].map(p=>({id:p.id,speech:p.speechMetrics?.snapshot()??[],videoSend:p.videoSendStats??[],worker:p.background,connection:p.pc.connectionState,channel:p.pcm?.readyState,workerAgeMs:p.background?now-p.workerStatsAt:undefined,flow:p.background?p.protocolStats:{...p.receiver.flow(),originalPackets:p.receiver.originalPackets,sourceStale:p.receiver.sourceStale,gaps:p.receiver.gaps},playout:p.background?p.playout:p.playoutMetrics.snapshot(),send:p.background?p.sendSnapshot:p.sendMetrics?.snapshot(),probe:p.background?p.probeMetrics:p.probe?.metrics()}))});
},1000);

// Owner presence watch is separate from call membership and cannot admit guests.
const ownedWaitingPopup=mountOwnedWaiting({root:$('owned-waiting-dialog'),rooms:()=>new SavedRooms(qaLocalStorage,serviceOrigin).list(),currentRoom:()=>session&&!closed?session.room:null,start:async room=>{
 if(session&&!closed)throw Error('Bitte zuerst den aktuellen Raum verlassen.');
 const refreshed=new SavedRooms(qaLocalStorage,serviceOrigin),owned=refreshed.find(room.room);if(!owned?.ownerKey)throw Error('Dieser Raum ist nicht mehr als eigener Raum gespeichert.');savedRooms.data=refreshed.data;savedRoomsUI.render();savedRoomsUI.choose(room.room);if(!$('name').value.trim()){$('name').focus();throw Error('Bitte deinen Namen eingeben.');}
 const previousOwnerKey=pendingOwnerKey;pendingOwnerKey=owned.ownerKey;try{await $('room-form').onsubmit({preventDefault(){},target:$('room-form'),submitter:$('enter-room')});}finally{pendingOwnerKey=previousOwnerKey;}
 if(session?.room!==room.room||closed){const error=$('notice').textContent||'Raumstart nicht bestätigt.';notice('');throw Error(error);}
},play:async room=>{if(qaLocalStorage.getItem('8020-waiting-sound:'+room)!=='off')await arrivalSound.play();}});
const ownedWaitingConnection=new OwnedWaitingConnection({url:serviceURL('/signal').replace(/^http/,'ws'),rooms:()=>new SavedRooms(qaLocalStorage,serviceOrigin).list(),onMessage:message=>ownedWaitingPopup.update(message)});
let ownedWaitingContext='';function refreshOwnedWaiting(){const signature=JSON.stringify([session&&!closed?session.room:null,new SavedRooms(qaLocalStorage,serviceOrigin).list().map(({room,ownerKey})=>[room,!!ownerKey])]);ownedWaitingConnection.refresh();if(signature!==ownedWaitingContext){ownedWaitingContext=signature;ownedWaitingPopup.refresh();}}
refreshOwnedWaiting();let ownedWaitingTimer=setInterval(refreshOwnedWaiting,2000);
window.addEventListener('pointerdown',()=>{void arrivalSound.arm().catch(()=>{});},{once:true});
window.addEventListener('pagehide',()=>{clearInterval(ownedWaitingTimer);ownedWaitingConnection.stop();});
window.addEventListener('pageshow',event=>{if(event.persisted){ownedWaitingConnection.start();refreshOwnedWaiting();ownedWaitingTimer=setInterval(refreshOwnedWaiting,2000);}});

consumeHostEndedNotice({location,history,document});

mountAppUpdates({root:document.querySelector('header'),native});
native?.onUpdatePrepare?.(({id})=>{void(async()=>{let ok=false;try{if(recordingBusy)return;const report=await endSession();await recordingHistoryLifecycle.settle();ok=!recordingBusy&&!recordingStopping&&!roomRecorder.active&&!roomRecorder.stopping&&!report.liveTracks&&!report.errors&&(!recordingURL||recordingSavedToFile||$('record-status').dataset.browserStored==='true');}finally{await native.updateReady({id,ok});}})().catch(reportError);});

if(!qaMobile)mountNormalRouteQA({weak:qaWeak,steady:qaSteady,lossless:qaLossless,relay:qaRelay||qaProxyPort!==null,sources:()=>[...sources.values()],peers:()=>[...peers.values()],allowed:()=>!closed&&session?.role==='guest'&&(session?.slug==='dauerraumpruefung24'||/^qa-native254-[a-f0-9]{16}$/.test(session?.slug??''))&&!session.waiting&&mode===(qaLossless?'lossless':'opus')&&connection?.state==='ready'&&guestPolicy.state.controlsLocked!==true&&may('sources')&&may('microphone')&&may('sourceMix'),announce:announceSources,recover:()=>/^qa-native254-[a-f0-9]{16}$/.test(session?.slug??'')&&peers.size===1&&peerRecovery.request(peers.keys().next().value,'manual')});
