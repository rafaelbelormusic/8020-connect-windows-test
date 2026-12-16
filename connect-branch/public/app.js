import{mountChatLinks}from'./chat-links.js';
import{createAccountSession,renewRoomPass}from'./account-session.js';
import{mountRoomBranding}from'./room-branding.js';
import {cameraLimit,limitedCameras} from './mobile-camera-policy.js';
import{SharedBrowserAudio,createBrowserAudioBus,createLocalBrowserAudio,programAudioNeedsMix,ProgramPlaybackState,programAudioActive}from'./shared-browser-audio.js';
import{mountSharedBrowser}from'./shared-browser-controls.js';
import{openBrowserLobbyAudio}from'./browser-lobby-audio.js';
import{preparedNativeEntry,restoreEntryMedia}from'./entry-media-order.js';
import{CallOutputTest}from'./call-output-test.js';
import{RecordingDiagnostics}from'./recording-diagnostics.js';
import{desktopNativeAudioCapability}from'./native-audio-capability.js';
import {NativeSourceOwner} from './native-source-owner.js';
import {NativeCaptureProfile,nativeCaptureDevice} from './native-capture-profile.js';
import {browserAudioSendSnapshot,nativeTransportMeasurements} from './native-transport-diagnostics.js';
import {browserReceivePlayout} from './native-receive-diagnostics.js';
import {NativeOpusSender} from './native-opus-sender.js';
import {nativeCatalogSource,activeSpeechInputs,NativeSourceRoutes,nativeSenderGain,nativeOutputOwnsRoomSum} from './remote-audio-routes.js';
import {NativeOpusReceiver} from './native-opus-receiver.js';
import {NativeNotificationOutput} from './native-notification-output.js';
import {openNativeReceiveInput} from './native-receive-input.js';
import {NativeRoomOutput,NativeReceivePlayback,nativeSpeakerOutputSelected,nativeReceivePeak} from './native-receive-playback.js';
import{nativeOutputForPlan,resolveNativeOutputPlan}from'./native-output-plan.js';
import {OpusRecoveryCoordinator} from './opus-recovery.js';
import {AudioInputRecovery} from './audio-input-recovery.js';
import {SourceRepair as OpusSourceRepair} from './opus-source-repair.js';
import {autoLevelEnabled,syncSourceLevelers} from './auto-leveler.js';
import {mountAppNotices} from './app-notices.js';
import {mountControlLockSettings} from './control-lock-settings.js';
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
import {autoDiagnosticReports} from './auto-diagnostic-reports.js';
import {jamNetworkCheck,networkNotice} from './jam-network-check.js';
import {refreshScreenControlButton,screenControlState} from './screen-control-button.js';
import {SessionLog,ReceiveCounters,readGuestDiagnostics,VideoCounters,readGuestVideo,readGuestLink,sessionFlags,audioModeRow,leftRow} from './session-log.js';
import {SteppedDelay,SettledDelay} from './stepped-delay.js';
import {HostSyncMix,hostMixMicrophone,ownLoopMs} from './host-sync-mix.js';
import {measureSyncDelay,readSyncReceive,audioPathMs} from './browser-sync-delay.js';
import {audioReportExport,mountAudioReportMenu} from './audio-report-export.js';
import {recordingStop} from './recording-stop.js';
import {androidUpdateBridge,mountAppUpdates} from './app-updates-ui.js';
import {mobileLessonBrowserBridge,mountMobileLessonBrowser} from './mobile-lesson-browser.js';
import {permissionSourceSelection,permissionSourcesReady} from './permission-source-recovery.js';
import {mountReturnedRecordings} from './returned-recordings.js';
import {finishHostEnded,consumeHostEndedNotice,showHostEndedPrompt} from './host-ended.js';
import {setCompatibleLocalDescription} from './bundled-extmaps.js';
import {legacyAppleAudio,legacyAppleAudioDescription} from './audio-redundancy.js';
import {RenderSlip} from './render-slip.js';
import {SteadyLink} from './steady-link.js';
import {SilentTrackWatch} from './silent-track-watch.js';
import {OpusPacketPolicy} from './opus-packet-policy.js';
import {AudioJitterTarget} from './audio-jitter-target.js';
import {reconcileRestoredStage} from './restored-stage.js';
import {VideoSourceRemoval} from './video-source-removal.js';
import {recoverableNegotiationFailure,negotiationFailureKind} from './negotiation-failure.js';
import {ScreenSenders} from './screen-senders.js';
import {screenMenuSources,availableScreenMenuRows} from './screen-menu-sources.js';
import {joinRequirementMessage,isJoinRequirementMessage,showJoinRequirementPrompt} from './join-requirements.js';
import {mountMobileCallBar} from './mobile-call-bar.js';
import {OwnedWaitingConnection,mountOwnedWaiting} from './owned-waiting.js';
import {mountRoomCopy,publicRoomLink} from './room-invitation-controls.js';
import {AutoOpus} from './auto-opus.js';
import {HdDegrade} from './hd-degrade.js';
import {HdReceiveSender,HdReceiveReports} from './hd-receive-report.js';
import {HdOverload} from './hd-overload.js';
import {HdEmptyMeter} from './hd-empty.js';
import {policyWriter} from './policy-writer.js';
import {settingLabel} from './setting-option.js';
import {AudioPriority,mountAudioPrioritySetting} from './audio-priority.js';
import {mountStartWindowFit} from './start-window-fit.js';
import {mountScreenSourcePicker,mountBrowserScreenReload} from './screen-source-picker.js';
import {mountWaitingSoundSetting} from './waiting-sound-setting.js';
import {decorateVolumeFader} from './volume-fader.js';
import {mountVideoControlOverlays} from './video-control-overlay.js';
import {mountTileMeters} from './tile-meters.js';
import {mountTileAlign} from './tile-align.js';
import {mountPrejoinBrowser} from './prejoin-browser.js';
import {receiveVideoLimit,readVideoLimit,videoScale} from './video-limit.js';
import {LinkWatch,linkWatchText} from './link-watch.js';
import {LinkAdapt,linkLimit,linkAudioCap,reportedLink,linkAdaptText,linkAdaptPin} from './link-adapt.js';
import {GroupTier,groupVideoLimit,groupOpusLink,groupTierText,HOST_STEPS} from './group-tier.js';
import {PcmLinkGate} from './pcm-link-gate.js';
import {readHqRequest,hqSendPolicy,hqPolicyApplied,HqWishes} from './video-hq.js';
import {PeerMediaRequests} from './peer-media-requests.js';
import {VideoReceiveRecovery} from './video-receive-recovery.js';
import {VideoPlaybackRecovery,reconnectVideoPlayback} from './video-playback-recovery.js';
import {ParticipantControlRequests} from './participant-control-requests.js';
import {ParticipantRemoval} from './participant-removal.js';
import {ChatUnread} from './chat-unread.js';
import {mountOrientationReset} from './orientation-reset.js';
import {isMobileClient} from './client-platform.js';
import {fillChannelOptions,parseChannelSelection} from './channel-selection.js';
import {ScreenMemory} from './screen-memory.js';
import {stageShows} from './guest-stage.js';
import {nativeAudioInputs,nativeInputFor,inputDeviceId,inputSourceKey,captureSelection,captureVerifiedAudioInput} from './native-audio-input.js';
import {mountSourceOverview} from './source-overview.js';
import {captureCamera} from './camera-capture.js';
import {verifyCameraStream} from './video-readiness.js';
import {ExtraScreens} from './extra-screens.js';
import {mountCallMenus} from './call-menus.js';
import {GuestSetup,deviceSetupReadiness} from './guest-setup.js';
import {ExtraCameras} from './extra-cameras.js';
import {ScreenPreview} from './screen-preview.js';
import {renewOwnedScreen,replaceScreenPeers} from './screen-owned-renewal.js';
import {RoomBookmarks} from './room-bookmarks.js';
import {mountSavedRoomSettings} from './saved-room-settings.js';
import {reconcilePeerMembership,sameMediaPage} from './peer-membership.js';
import {SavedRooms,mountSavedRooms} from './saved-rooms.js';
import {AndroidPictureInPicture,PictureInPicture} from './picture-in-picture.js';
import {readPreferences,writePreferences} from './device-preferences.js';
import {setControlIcon} from './control-icons.js';
import {mountRoomChat} from './room-chat.js';
import {mountChatFab} from './chat-fab.js';
import {VideoFullscreen} from './video-fullscreen.js';
import {mountGuestVideoControls} from './guest-video-controls.js';
import {RecordingHistoryLifecycle,mountRoomRecordingHistory} from './recording-history.js';
import {RecordingShareClient,localRecordingSource,recordingDownloadURL,mountSharedRecordingDownloads} from './recording-sharing.js';
import {mountRecordingFolder} from './recording-folder.js';
import {renderRecordingToggle} from './recording-toggle.js';
import {SpeechOutput} from './peak-guard.js';
import {recordingContainer,recordingPickerType} from './recording-format.js';
import {configureVideoCodec} from './video-codecs.js';
import {H264Send,readH264Flag,h264Scope} from './video-h264.js';
import {VideoCeiling,readCeilingPin} from './video-ceiling.js';
import {VideoFloor,floorApplies} from './video-floor.js';
import {videoSendSnapshot,videoSendLabel,videoReceiveSnapshot} from './video-stats.js';
import {requestCameraFormat} from './camera-format.js';
import {requestMediaStream} from './media-request.js';
import {observeGuestPolicy} from './policy-observer.js';
import {mountLatencyIndicator} from './latency-indicator.js';
import {mountSessionWorkspace} from './session-workspace.js';
import {LayoutMemory} from './layout-memory.js';
import {mountVideoSplits} from './video-splits.js';
import {mountRecordingSave} from './recording-save.js';
import {mountRoomNameEditor} from './room-name-editor.js';
import {RecordingAccess} from './recording-access.js';
import {NativeRecordingSink} from './native-recording-sink.js';
import {BrowserRecordingSink} from './browser-recording-sink.js';
import {SessionRecorder} from './session-recorder.js';
import {GuestPolicy,presentationAllowed,effectivePermissions,controlLockAllows} from './room-policy.js';
import {mountPolicyUI} from './room-policy-ui.js';
import {VideoLayout} from './video-layout.js';
import {ArrivalSound,mountWaitingRoom} from './waiting-room.js';
import {joinAttemptId,joinFailureReason,reportJoinFailure} from './join-failure.js';
import {mountJoinFailureNotices} from './join-failure-notices.js';
import {parseRoomTarget} from './room-target.js';
import {normalizeRoomName} from './room-name.js';
import {invitationAction,copyBrowserText} from './invitation.js';
import {mountRoomEntry} from './room-entry.js';
import {mountDeviceCheck} from './device-check-ui.js';
import {enumerateWithRetry,nativeDeviceFallback} from './device-enumeration.js';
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
import {IceRestartCoordinator} from './ice-restart-coordinator.js';
import {IceDisconnectWatch,iceLinkState} from './ice-disconnect-watch.js';
import {IceConfigFreshness} from './ice-config-freshness.js';
import {refreshPeerIce} from './ice-config.js';
import {OpusMusicBitrate} from './opus-music-bitrate.js';
import {iceRoute,networkPath,iceRouteLabel,iceCandidateSummary,countSignaledCandidate} from './ice-route.js';
import {MediaScope,captureEnded,closeMediaTasks} from './media-scope.js';
import {SignalingSession} from './signaling-session.js';
import {RoomHealth,roomStatus,peerMediaHealth} from './room-health.js';
import {SpeechSources,updateSpeechStream,directSendEligible,directSendBase,firstPairSelection,pairTrack,directSendReasons} from './speech-sources.js';
import {audioRouteSummary} from './audio-route-log.js';
import {LinkHandover} from './link-handover.js';
import {SourceProtocol,RevisionReceiver,audioState} from './realtime-audio.js';
import {createMusicChannels,musicChannelPolicy,pcmLifetimeFor,pcmLifetimeHello} from './audio-channels.js';
import {mountVideoSendTrial} from './video-send-trial.js';
import {PlayoutMetrics} from './playout-metrics.js';
import {createCaptureGraph} from './capture-graph.js';
import {AudioModeController,configureAudioMode,audioModes} from './audio-mode.js';
import {captureAudioConstraints} from './audio-capture-policy.js';
import {SessionAudioMode,participantAudioMode} from './session-audio-mode.js';
import {ScreenControl,normalizedPoint} from './screen-control.js';
import {preserveVideoResolution,readVideoDescription,resolutionLabel,replaceVideoSource,RemoteVideoRegistry,videoSourceName} from './video-policy.js';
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
const savedRooms = new SavedRooms(localStorage,serviceOrigin);let savedRoomsUI;
const serviceURL = path => new URL(path, serviceOrigin).href;
const normalNativeAudio=await desktopNativeAudioCapability(window.connectDesktop);
const qaVirtualBrowserOutput=!!window.connectDesktop&&location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).get('qa-virtual-browser-output')==='1';
const qaSelectedMacOutput=!!window.connectDesktop&&location.hostname==='127.0.0.1'&&new URLSearchParams(location.search).get('qa-selected-mac-output')==='1';
const qaSilentContext=()=>{
 const ctx=new AudioContext({latencyHint:'interactive',sinkId:{type:'none'}});
 if(ctx.sinkId?.type!=='none'){void ctx.close();throw Error('Stummer Start des Prüfausgangs fehlt.');}
 return ctx;
};
const audio = new AudioSession((normalNativeAudio||qaVirtualBrowserOutput||qaSelectedMacOutput)?qaSilentContext:undefined);
audio.qaVirtualOnly=qaVirtualBrowserOutput;audio.qaSelectedMacOutput=qaSelectedMacOutput;audio.nativeSelectedOutput=normalNativeAudio;
const qaNativeMirrorRequested=(qaVirtualBrowserOutput||qaSelectedMacOutput)&&new URLSearchParams(location.search).get('native-receive')==='1'&&new URLSearchParams(location.search).get('qa-native-mirror-only')==='1';
const nativeMirrorRequested=normalNativeAudio||qaNativeMirrorRequested;
audio.qaNativeMirrorOnly=qaNativeMirrorRequested;
const qaAudioReceiverEntry=location.pathname==='/qa-audio-path-r284.html';
let browserPitchActive=false,sharedBrowser=null,audioOutput=null,latencyIndicator=null,sessionActivity=null;
const channelBridge = new URLSearchParams(location.search).get('audio-worker') === '0' ? null : new ChannelBridge({
  packetDetails:new URLSearchParams(location.search).get('audio-report')==='1',
  allowChannelTransfer:new URLSearchParams(location.search).get('audio-channel-main')!=='1',
  onFailure:error=>{
    captureClocks=[];rawCaptureDelay=0;
    for(const source of sources.values())if(source.captureInWorker){source.capture.port.postMessage({unbind:true});source.captureInWorker=false;source.revisionBase=++graphRevision*1048576;publishSource(source.id,mode==='lossless'&&!source.muted);}
    notice('Audio-Hintergrundprozess beendet. Die Raumverbindung wird neu aufgebaut.'+(testMode?' Diagnose: '+error.message+' (Zeile '+error.line+').':''),'audio');
    if (session && !closed) connection?.restart('Audio transport restart');
  },
  onSource: data => { for(const p of peers.values()) if(!p.background && p.pcm?.readyState==='open') p.pcm.send(data); },
  onCapture: ({packet:captured,budget}) => {
    for(const p of peers.values()) if(!p.background && p.pcm?.readyState==='open') {
      // HD held on this link (pcm-link-gate.js): nothing to send; otherwise this link's revision.
      const packet=p.pcmGate?p.pcmGate.packet(captured):captured;if(packet===null)continue;
      p.peakBuffered=Math.max(p.peakBuffered,p.pcm.bufferedAmount);
      p.protocol?.progress(packet);
      if(p.pcm.bufferedAmount>budget) { p.skipped++;p.sendMetrics?.record(packet,'backlog'); recordBacklog(p); continue; }
      p.pcm.send(packet,budget);
    }
  },
  onCaptureStats: value => { if(value.error) { recordIssue('capture-error'); return; } captureStatsAt=performance.now();captureExpiredRanges=value.expiredRanges??[];captureClocks=value.clocks??[];$('metrics').dataset.captureEvents=JSON.stringify(value.events??[]);$('metrics').dataset.captureSnapshot=JSON.stringify(value);rawCaptureDelay=value.rawMaxDelay??0;workerCaptureExpiredPackets=value.expiredPackets??0;workerCaptureExpiredMs=value.expiredMs??0; showMetrics(); }
});
// HD wire format (experiments A/B, 6.12.2026; pcm.js, pcm-opus.js): localStorage 8020-hd-wire = s16 | opus | opus5, default f32.
const hdWire=(()=>{try{const v=localStorage.getItem('8020-hd-wire');return v==='s16'?{want:'s16'}:v==='opus'?{want:'opus',frameMs:10}:v==='opus5'?{want:'opus',frameMs:5}:null;}catch{return null;}})();
// optional Opus bitrate for the experiment: localStorage 8020-hd-wire-kbit (16-256, default 128)
try{const k=Number(localStorage.getItem('8020-hd-wire-kbit'));if(hdWire&&Number.isInteger(k)&&k>=16&&k<=256)hdWire.bitrate=k*1000;}catch{}
// Fast way switch (8020-fast-way = 0 disables; default on for 1-2 guests on Blitz+Opus, explicit '1' forces it on all tiers):
// Opus over the HD channel with redundancy as the wish of this client and asked from the other ends; group tiers keep such links on it;
// Blitz on the host raises the room to HD (see syncFastBlitz).
const fastWayExplicit=(()=>{try{return localStorage.getItem('8020-fast-way')==='1';}catch{return false;}})();
const fastWay=(()=>{try{return localStorage.getItem('8020-fast-way')!=='0';}catch{return true;}})();
// measurement switches: 8020-hd-wire-red = 0 (no redundancy), 8020-fast-loss = 0 (no loss hold), 8020-fast-bitrate = 0 (no adaptive bitrate)
const fastExtras=(()=>{try{return{red:localStorage.getItem('8020-hd-wire-red')!=='0',lossGuard:localStorage.getItem('8020-fast-loss')!=='0',adapt:localStorage.getItem('8020-fast-bitrate')!=='0'};}catch{return{};}})();
let lastFastWireKey='';
// 96 kbit/s with redundancy (7.12.): same gaps and SNR (24.3-24.7 dB) as 128k, 350-360 instead of 415-430 kbit/s on the wire
if(fastWayExplicit&&!hdWire){channelBridge?.setWire({want:'opus',frameMs:10,fast:true,bitrate:96000,...fastExtras});lastFastWireKey='fast';}
else if(hdWire)channelBridge?.setWire({...hdWire,fast:fastWayExplicit,...fastExtras});
else lastFastWireKey='f32';
const $ = id => document.getElementById(id);
const testMode = (['127.0.0.1','localhost'].includes(location.hostname)||location.hostname.endsWith('.trycloudflare.com'))&&new URLSearchParams(location.search).get('test') === '1';
if(testMode)document.title='80/20 Connect · PRÜFUNG';
const preferTestRecordingH264=testMode&&new URLSearchParams(location.search).get('record-codec')==='h264';
const preferredTestVideoCodec=testMode&&new URLSearchParams(location.search).get('video-codec')==='h264'?'video/H264':null;
const repairExperiment=testMode&&new URLSearchParams(location.search).get('pcm-repair')==='1';
const noRetry=testMode&&new URLSearchParams(location.search).get('pcm-no-retry')==='1';
const reliableExperiment=testMode&&!noRetry&&new URLSearchParams(location.search).get('pcm-reliable')==='1';
const requestedLifetime=Number(new URLSearchParams(location.search).get('pcm-lifetime')??60);
const lifetime=testMode&&!noRetry&&!reliableExperiment&&[120,250,500].includes(requestedLifetime)?requestedLifetime:60;
const smallPackets=testMode&&new URLSearchParams(location.search).get('pcm-small-packets')==='1';
const captureTiming=testMode&&new URLSearchParams(location.search).get('capture-timing')==='1';
let session, connection, configLoader, iceConfigurationApplied, context, config, closed = false, cameraStream, cameraSelectionId=null, screenStream, mode = 'lossless', cameraChanging=false, cameraSerial=0, pendingCamera=null, cameraOwned=null, pendingCameraOwned=null, screenOwned=null, pendingScreenOwned=null, screenSerial=0, screenChanging=false, screenPaused=false, screenHistory=[], ending=null, cleanupReport=null;
const accountSession=createAccountSession();let roomPass=null;
// Connect Pro: the teacher's own name, colour and logo; the server sends it only for Pro rooms.
const roomBranding=mountRoomBranding({header:document.querySelector('header'),serviceURL:path=>new URL(path,serviceOrigin).href});
let videoSendTrial=null;
let peerJoinSerial=0;
let peers = new Map(), sources = new Map(), players = new Map(), issues = 0, packets = 0, waitingOutput = 0, prerollDiscarded=0;
const legacyAudio=legacyAppleAudio();
const opusPackets=new OpusPacketPolicy({request:queueOpusPacketOffer,ready:()=>connection?.state==='ready',current:peer=>!closed&&peers.get(peer.id)===peer&&!peer.removing,onError:error=>reportError(error)});
const audioJitterTarget=new AudioJitterTarget();
const effectiveSmallPackets=()=>smallPackets||(typeof guestPolicy==='object'&&guestPolicy.state?.audioPriority===true);
const guestPolicy=new GuestPolicy();const guestSetup=new GuestSetup({storage:sessionStorage});let callMenus=null,extraScreens=null,microphoneToggleVersion=0,waitingMembers=[];
const hostMediaAuthority=Symbol('host-audio-operation');
const mayPresentation=()=>!closed&&presentationAllowed(guestPolicy.state,session);
const may=feature=>!session||session.role==='host'||controlLockAllows(guestPolicy.state,feature)&&(guestSetup.allows(feature)||guestPolicy.allowed(feature,session));
const roomNameEditor=mountRoomNameEditor({title:$('room-title'),status:$('room-name-status'),current:()=>session?.slug,allowed:()=>session?.role==='host'&&!closed,save:input=>roomPost('/api/room-name',input),changed:applyRoomName});
function applyRoomName(value){if(!session||closed||!value.slug)return;session={...session,slug:value.slug,...(value.ownerKey?{ownerKey:value.ownerKey}:{})};sessionStorage.setItem('8020-session',JSON.stringify(session));$('room-title').textContent=value.slug;updateOwnerLink();try{savedRooms.touch(session);savedRoomsUI?.render();}catch(error){notice('Raumänderung konnte nicht lokal gespeichert werden: '+error.message);}history.replaceState(null,'','/room/'+value.slug+location.search);roomNameEditor.refresh();}
let guestVideoControls=null,videoSplits=null,chatFab=null;
// UX177: one named meter per audio source directly under each participant's tile.
mountTileAlign({root:$('videos')});
const effectiveVideoLimit=()=>receiveVideoLimit();
// Rafael 28.11.2026 (names from 28.11. evening): own sources = per-source level everyone hears, labelled with the source name;
// "Guest To All" = that guest's sending level (everyone), "Guest To Me" = only what reaches me, "Me To Guest" = how loud only
// this guest hears me. Guests only control their own sources.
// Read-only audio receive snapshot for diagnosis (no names, no tokens): which remote sources exist, whether a
// player exists, what it measures, and the audio context state (28.11.2026, silent HD receive).
// Measures each remote player's real output for 300 ms (independent of the tile meter).
globalThis.connectAudioPlayerPeaks=async()=>{const out=[];const taps=[];for(const [key,player] of players){try{const analyser=player.node.context.createAnalyser();analyser.fftSize=2048;player.gain.connect(analyser);taps.push({key:key.split(':')[1],player,analyser,max:0});}catch{}}for(let i=0;i<6;i++){await new Promise(r=>setTimeout(r,50));for(const tap of taps){const data=new Float32Array(tap.analyser.fftSize);tap.analyser.getFloatTimeDomainData(data);for(const v of data)tap.max=Math.max(tap.max,Math.abs(v));}}for(const tap of taps){try{tap.player.gain.disconnect(tap.analyser);}catch{}out.push({source:tap.key,peak:Math.round(tap.max*1000)/1000,gain:Math.round(tap.player.gain.gain.value*1000)/1000});}return out;};
globalThis.connectAudioDebug=()=>{try{return{mode,running:!!audio?.running,ctx:context?.state??null,ctxSame:context===audio?.context,waitingOutput:typeof waitingOutput==='number'?waitingOutput:null,output:audioOutput?.state??null,worker:!!channelBridge&&!channelBridge.failed,peers:[...peers.values()].map(peer=>({role:peer.member?.role,pc:peer.pc?.connectionState,pcm:peer.pcm?.readyState??null,lifetime:peer.audioPolicy?.lifetime??null,peerAccepts:peer.member?.pcmLifetime??null,wire:peer.pcm?.wire??null,fast:peer.pcm?{held:peer.pcm.held===true,loss:peer.pcm.fastLoss??null,bitrate:peer.pcm.fastBitrate??null,redRecovered:peer.pcm.redRecovered??0,peerWire:peer.pcm.peerWire??[],rx:peer.pcm.rxDiag??null,wire:peer.pcm.wire??null,linkOpus:typeof linkOpus==='function'?linkOpus(peer):null}:null,failed:!!peer.playbackFailed,tx:(()=>{try{const v=peer.background?peer.sendSnapshot:peer.sendMetrics?.snapshot?.();return{skipped:peer.background?peer.pcm?.skipped:peer.skipped,peakBuffered:peer.background?peer.pcm?.peakBuffered:peer.peakBuffered,buffered:peer.pcm?.bufferedAmount??null,rttMs:peer.rtt??null,accepted:v?.acceptedPackets??null,backlog:v?.backlogPackets??null,blocked:v?.blockedPackets??null,requested:v?.requestedPackets??null};}catch{return null;}})(),health:(()=>{try{const h=peerMediaHealth(peer),start=mediaRecovery.starts.get(peer.id),stall=mediaRecovery.stall.get(peer.id);return{...h,expectedAudio:[...sources.values()].some(source=>!source.muted&&!source.unavailable),start:start?{ageMs:Math.round(performance.now()-start.at),dead:Math.round(start.dead),far:start.far.size,done:start.done,hopeless:start.hopeless}:null,stall:stall?{ageMs:Math.round(performance.now()-stall.at),hopeless:stall.hopeless}:null,hopeless:mediaRecovery.hopeless().includes(peer.id),degraded:hdDegrade.snapshot(peer.id),autoOpus:typeof autoOpus==='object'&&autoOpus?autoOpus.message:null};}catch(error){return{error:String(error?.message??error).slice(0,80)};}})(),workerStats:(()=>{try{const v=peer.pcm?.lastStats;return v?{...v,ageMs:Date.now()-v.at,at:undefined}:null;}catch{return null;}})(),sources:remoteMix.sources(peer.id).map(source=>{const player=players.get(peer.id+':'+source.id);let state=null;try{const v=remoteSourceState(peer,source);state={peak:Math.round((v?.peak??0)*1000)/1000};}catch(error){state={error:String(error?.message??error).slice(0,80)};}return{id:source.id,mode:source.mode,muted:!!source.muted,unavailable:!!source.unavailable,player:!!player,playerCtxOk:player?player.node.context===context:null,...state};})}))};}catch(error){return{error:String(error?.message??error).slice(0,120)};}};
const hostListen=new Map();
function sendListenGain(peer){const db=hostListen.get(peer.id)??0;if(peer.control?.readyState==='open'&&peer.control.bufferedAmount<65536)peer.control.send(JSON.stringify({type:'listen-gain',db}));}
const tileMeters=mountTileMeters({root:$('videos'),onError:error=>reportError(error),listenFor:member=>{const peer=peers.get(member);if(session?.role!=='host'||!peer||peer.member.role!=='guest')return null;return{db:hostListen.get(member)??0,set:db=>{if(!Number.isFinite(db))return;hostListen.set(member,Math.max(-60,Math.min(20,db)));sendListenGain(peer);}};},sourcesFor:member=>{
 const controls=new Map(typeof audioSourceRows==='function'?audioSourceRows().map(row=>[row.id,row]):[]);
 const join=(id,base,send)=>{const row=controls.get(id);if(!row)return{...base,id};const state=row.state();return{...base,id,peak:base.peak??state.peak??0,db:state.db,allowed:state.allowed,muteAllowed:state.muteAllowed,controlMuted:state.muted,muted:base.muted||state.muted===true,gain:row.gain,mute:row.mute,...(send?{send}:{})};};
 if(member===session?.id)return [...sources.values()].map(source=>join('own-'+source.id,{caption:'',name:source.name,peak:source.meter?.peak??0,muted:source.muted||source.programPaused===true,unavailable:!!source.unavailable}));
 const peer=peers.get(member);if(!peer)return [];
 return remoteMix.sources(peer.id).map(source=>{const id=peer.id+':'+source.id;let peak;if(!controls.has(id))try{peak=remoteSourceState(peer,source).peak??0;}catch{peak=0;}
  const send=session?.role==='host'&&peer.member.role==='guest'?{db:source.gainDb,muted:source.muted,allowed:!source.unavailable,gain:db=>participantControls.request(peer.id,'gain',{source:source.id,gain:db}),mute:()=>participantControls.request(peer.id,source.muted?'unmute':'mute',{source:source.id})}:null;
  return join(id,{caption:peer.member.role==='guest'&&session?.role==='host'?'Guest To Me':session?.role==='guest'?'':'To Me',sendCaption:'Guest To All',name:source.name,peak,muted:!!source.muted,unavailable:!!source.unavailable,inputOverload:session?.role==='host'&&peer.member.role==='guest'&&source.inputOverload===true},send);});
}});
// UX25: HQ only for videos received from another participant, per receiver.
const hqWishes=new HqWishes((peer,value)=>{if(peers.get(peer.id)!==peer||peer.control?.readyState!=='open')return false;peer.control.send(JSON.stringify(value));return true;});
function videoHqAction(view){if(closed||!view?.card||view.card.id?.startsWith('local-'))return null;const peer=peers.get(view.card.dataset.member),mid=view.card.dataset.mid;if(!peer||peer.removing||!mid||mid==='pending')return null;return{active:hqWishes.has(peer,mid),run:()=>{hqWishes.toggle(peer,mid);}};}
const videoLayout=new VideoLayout({hiddenRoot:$('hidden-videos'),allowed:()=>may('layout'),presentation:mayPresentation,fullscreen:card=>videoFullscreen.enter(card),pictureInPicture:element=>openPictureInPicture(element),hqAction:view=>videoHqAction(view),guestControls:view=>guestVideoControls?.toggle(view),participantControls:view=>videoControls.toggle(view.card),beforeHide:card=>guestVideoControls?.retire(card),crownAction:hostCrownAction,removeAction:view=>removeVideoAction(view),onError:error=>reportError(error)});
let inputDevices=[];
let deviceListSerial=0,audioAdding=false;
let deviceCheck,appliedCameraProfile,appliedCameraCap,extraCameras,screenPreview;let prejoinCameras=[];let entryPreparedAudio=null;
let restoringSavedSession=false;try{const saved=JSON.parse(sessionStorage.getItem('8020-session')),target=location.pathname.split('/')[2];restoringSavedSession=!!saved&&saved.expires>Date.now()&&(saved.room===target||saved.slug?.toLowerCase()===target?.toLowerCase());}catch{}
let preferredDevices=readPreferences(localStorage,{restoring:restoringSavedSession}),restoringDevices=false,deviceApply=Promise.resolve();
audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);
mode=preferredDevices.mode;$('mode').value=mode;
function rememberDevices(){
 if(closed||restoringDevices)return;
 if([...sources.values()].some(source=>!source.program))preferredDevices.microphoneEnabled=[...sources.values()].some(source=>!source.program&&!source.muted);
 const current=[...sources.values()].filter(s=>!s.synthetic&&!s.program).map(s=>({deviceId:s.deviceId??s.stream.getAudioTracks()[0]?.getSettings().deviceId??'',name:s.name,muted:s.muted,gainDb:s.gainDb}));
 const retained=(preferredDevices.sources??[]).filter(saved=>(preferredDevices.inputs??[]).includes(saved.deviceId)&&!current.some(source=>source.deviceId===saved.deviceId));
 preferredDevices={...preferredDevices,mode,sources:[...retained,...current]};
 writePreferences(localStorage,preferredDevices);
}
async function applySelectedDevices({inputs=true,cameras=true,outputs=true}={}){
 if(!mediaScope.active||closed)return;
 restoringDevices=true;
 const preparedInputs=inputs?(entryPreparedAudio?.captures??[]):[];
 try{
  if(inputs&&entryPreparedAudio?.access!==session?.token)for(const capture of preparedInputs.splice(0))releaseAudioSource(capture);
  const prepared=inputs&&preparedNativeEntry({proof:entryPreparedAudio,access:session?.token,inputs:preferredDevices.inputs,catalog:nativeAudioInputs});if(inputs)entryPreparedAudio=null;
  // A live preview already owns its selected camera. Send it without waiting
  // for the full audio/video device catalog to refresh.
  if(cameras&&mobileClient)preferredDevices=limitedCameras(preferredDevices,cameraLimit(mobileClient,guestPolicy.state));
  const retained=cameras?prejoinCameras:[];if(cameras)prejoinCameras=[];for(const entry of retained){if(!may('camera')||!preferredDevices.cameraEnabled){entry.stream.getTracks().forEach(track=>track.stop());continue;}try{if(entry.id===preferredDevices.camera){await installCamera(entry.stream,()=>{},undefined,undefined,()=>true,entry.id);appliedCameraProfile=preferredDevices.videoProfile;appliedCameraCap=entry.cap??(preferredDevices.cameraCap1440!==false);}else if((preferredDevices.cameras??[]).includes(entry.id))extraCameras.adopt(entry.id,entry.stream,{profile:preferredDevices.videoProfile,cap:entry.cap??(preferredDevices.cameraCap1440!==false)});else entry.stream.getTracks().forEach(track=>track.stop());}catch(error){entry.stream.getTracks().forEach(track=>track.stop());reportError(error);}}
  if(!prepared&&(inputs||cameras))await devices();
  const restoreCameras=async()=>{
   if(cameras&&may('camera')){
    extraCameras?.remove(preferredDevices.camera);
    if(!preferredDevices.camera||!preferredDevices.cameraEnabled)stopCamera();
    else if(!cameraStream||(cameraStream.getVideoTracks()[0]?.getSettings().deviceId||cameraSelectionId)!==preferredDevices.camera||appliedCameraProfile!==preferredDevices.videoProfile||appliedCameraCap!==(preferredDevices.cameraCap1440!==false))await $('start-camera').onclick(preferredDevices.camera);
   }
   if(cameras&&extraCameras&&may('camera')&&preferredDevices.cameraEnabled)await extraCameras.sync((preferredDevices.cameras??[]).filter(id=>id!==preferredDevices.camera),{profile:preferredDevices.videoProfile,cap:(preferredDevices.cameraCap1440!==false)});
  };
  // A pending microphone permission or driver must not delay video startup.
  await restoreEntryMedia({prepared,refresh:()=>prepared?devices():Promise.resolve(),restoreAudio:()=>inputs?restoreSelectedAudioInputs(undefined,preparedInputs):null,restoreCameras:()=>cameras?restoreCameras():null,onRefreshError:reportError});
  if(outputs&&audio.running)await audio.selectOutput(audio.context);
 }finally{for(const capture of preparedInputs.splice(0))releaseAudioSource(capture);restoringDevices=false;rememberDevices();refreshQuickMedia();}
}
async function restoreSelectedAudioInputs(authority,preparedInputs=[]){
 const access=mediaScope.access;
 const allowed=()=>mediaScope.active&&!closed&&mediaScope.access===access&&audioAllowed('sources',authority)&&audioAllowed('microphone',authority);
 if(!allowed())return;
 for(const source of [...sources.values()])if(!source.synthetic&&!source.program&&!(preferredDevices.inputs??[]).includes(source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId))removeSource(source.id);
 for(const id of preferredDevices.inputs??[]){
  if(!allowed())return;
  const retained=[...sources.values()].find(source=>!source.synthetic&&!source.program&&(source.deviceId===id||source.stream.getAudioTracks()[0]?.getSettings().deviceId===id));
  try{if(retained?.unavailable)await replaceAudioSource(retained.id,()=>acquireAudioSource(id),{authority});else if(!retained){const index=preparedInputs.findIndex(capture=>capture.deviceId===id),captured=index<0?undefined:preparedInputs.splice(index,1)[0];await addSource(id,{authority,captured});}}catch(error){if(allowed())reportError(error);}
 }
 for(const source of [...sources.values()])if(allowed()&&!source.synthetic&&!source.program&&!source.unavailable&&source.graph){const channel=preferredDevices.inputChannels?.[source.deviceId]??null;if(source.graph.channel!==channel)try{await selectSourceChannel(source,channel,{authority});}catch(error){if(allowed())reportError(error);}}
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
nativeAudioInputs.onCatalogEvent=event=>sessionActivity.record({kind:'media',action:'devices',section:'audio',...event});
const browserCapturePermissions=new Map();
window.addEventListener('connect-permission-diagnostic',event=>{
 const {kind,state}=event.detail??{};
 if(['microphone','camera'].includes(kind))sessionActivity.record({kind:'permission',action:kind,phase:'observed',permission:state});
 if(['microphone','camera'].includes(kind)&&browserCapturePermissions.get(kind)!==state){
  browserCapturePermissions.set(kind,state);
  if(state==='granted'||state==='denied')callMenus?.refresh();
 }
});
let diagnosticDevicesKey='';
async function recordDiagnosticDevices(){try{const access=closed?null:session,devices=await navigator.mediaDevices.enumerateDevices();if(access!==(closed?null:session))return;const inventory=diagnosticDevices(devices,{audioinput:preferredDevices.inputs??[],audiooutput:preferredDevices.outputs??[],videoinput:preferredDevices.cameras??[preferredDevices.camera]}),key=(access?.id??'')+JSON.stringify(inventory);if(key===diagnosticDevicesKey)return;diagnosticDevicesKey=key;sessionActivity.record({kind:'environment',action:'devices',phase:'observed',deviceInventory:inventory});}catch{}}
navigator.mediaDevices?.addEventListener?.('devicechange',()=>void recordDiagnosticDevices());
const activityFlush=setInterval(()=>{void activityJournal.flush();sessionActivity.flushRemote();},3000);
addEventListener('pagehide',()=>{void audioTimelineJournal.flush();void activityJournal.flush();});
document.addEventListener('visibilitychange',()=>sessionActivity.record({kind:'session',action:'visibility',phase:'observed',hidden:document.visibilityState==='hidden'}));
for(const type of ['play','pause','ended'])document.addEventListener(type,event=>{if(event.target?.matches?.('video,audio')&&event.target.closest('#recording-panel,#browser-recordings,#room-recording-history'))sessionActivity.record({kind:'media',action:'record-play',phase:'observed',active:type==='play',result:type==='play'?'playing':type==='pause'?'paused':'ended'});},true);
const peerRecovery=new PeerRecovery({self:()=>session?.id,ready:()=>!closed&&connection?.state==='ready',get:id=>peers.get(id),send:(peer,payload)=>signal(peer,payload),rebuild:(peer,link)=>{const member=peer.member;removePeer(peer.id,'rebuild');createPeer(member,link);},onEvent:event=>{audioTimeline.event(event);if(['failed','limited'].includes(event.kind)&&event.reason!=='negotiation-failed')notice('Eine Gegenstelle konnte nicht erneut verbunden werden. Bitte ihre Verbindung prüfen.');}});
const iceRestarts=new IceRestartCoordinator({ready:()=>!closed&&connection?.state==='ready',get:id=>peers.get(id),send:(peer,payload)=>signal(peer,payload),refresh:async peer=>{const result=await reloadIceConfig();if(result.failed.includes(peer.id))throw Error('Verbindungsdaten nicht übernommen.');},onEvent:event=>audioTimeline.event(event)});
// One shared reload of the room's ICE access (TURN credentials): it joins a fetch that is already running instead of
// aborting it, respects the server's Retry-After and resolves once the new access is applied to the links.
let iceReload=null;const configSettled=[];
const reloadIceConfig=()=>iceReload??=(async()=>{const loader=configLoader,before=config;if(closed||!loader||loader.stopped||!loader.hasReady)throw Error('Raumzugang fehlt.');if(loader.state!=='refreshing'&&loader.now()<loader.serverUntil)throw Error('Raumzugang pausiert.');const settled=new Promise(resolve=>configSettled.push(resolve));if(loader.state!=='refreshing'){if(loader.retry!==null){loader.cancel(loader.retry);loader.retry=null;}void loader.load();}await settled;const applied=iceConfigurationApplied;if(closed||configLoader!==loader||loader.state!=='ready'||config===before||!applied||applied.value!==config)throw Error('Raumzugang nicht erneuert.');const result=await applied.task;if(closed||configLoader!==loader||iceConfigurationApplied!==applied)throw Error('Verbindungsdaten nicht übernommen.');return result;})().finally(()=>{iceReload=null;});
// An ICE restart reuses the link's current TURN access. Before an automatic restart, access older than half its lifetime
// (laptop sleep stops the regular renewal) is fetched anew once for all links, for at most 2 s; then the restart runs.
const iceFreshness=new IceConfigFreshness({load:reloadIceConfig,onEvent:row=>globalThis.connectSessionLog?.event('ice-config-refresh',row)});
const freshIceRestart=(peer,run)=>{const pc=peer.pc,route=peer.iceRoute;return iceFreshness.before(run,{current:()=>!closed&&peers.get(peer.id)===peer&&!peer.removing&&peer.pc===pc&&pc.signalingState!=='closed',needed:()=>iceLinkState(pc)==='down',relayRetry:(iceWatch.entries.get(peer.id)?.attempts??0)>0&&(config?.iceTransportPolicy==='relay'||!route||route.local==='relay'||route.remote==='relay')});};
// A link that stays 'disconnected' gets coordinated ICE restarts after 3 s, 7 s and 14 s, then one full rebuild.
const iceWatch=new IceDisconnectWatch({restart:id=>{const peer=peers.get(id);return !!peer&&iceRestarts.current(peer)&&freshIceRestart(peer,()=>iceRestarts.restart(peer)===true)===true;},escalate:id=>peerRecovery.request(id,'negotiation-failed'),active:(id,pc)=>{const peer=peers.get(id);return !closed&&!!peer&&!peer.removing&&peer.pc===pc&&pc.signalingState!=='closed';},onEvent:({id,...row})=>globalThis.connectSessionLog?.event('ice-auto-restart',{slot:audioTimeline.slot(id),...row})});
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
  delete source.nativeRtpSession;if(!source.synthetic)delete source.testChannels;
  stream.getAudioTracks()[0].enabled=!source.muted;owned.addCleanup(()=>source.graph?.dispose());prepareCaptureGraph(source,ctx);await source.graph.waitForInput();source.muted=previous.muted;source.name=previous.name;source.gainDb=previous.gainDb;source.graph.setGainDb(source.gainDb??0);stream.getAudioTracks()[0].enabled=!source.muted;return source;
 },activate:source=>{activateCaptureGraph(source,source.graph.context);watchSourceTrack(source);},
 unavailable:source=>markSourceUnavailable(source),sync:async()=>{await Promise.all([...peers.values()].map(peer=>peer.speech.sync()));if(nativeRtpReceiveEnabled)await nativeSourceOwner.settled();},onChange:()=>renderSources()
});
const audioInputRecovery=new AudioInputRecovery({sources,
 canRecover:source=>!closed&&!!session&&!sourceSwitch.pending.has(source.id),
 // This is restoration of the already selected device, not a user-initiated
 // device change: a host's control lock must not prevent recovery.
 recover:source=>sourceSwitch.replace(source.id,()=>acquireAudioSource(source.deviceId,source.selectedChannel)),
 onFailure:()=>notice('Audioquelle nicht verfügbar. Bitte Gerät prüfen.')
});
function recordBacklog(peer,count=1){issues+=count;issueKinds.set('send-backlog',(issueKinds.get('send-backlog')??0)+count);health.noteBacklog(peer.id);refreshMediaStatus();showMetrics();}
// 2.12.2026: native input trouble with its details, summed per source and 5 s (the bare kinds did not show whether the
// device, the page or late delivery was at fault). excess/queued in ms; missing blocks and frames from the device.
const nativeIssueBuckets=new Map();
// 2.12.2026: the guest reports what it receives from us per track (mid). Name the track (our microphone or the browser
// sound) and the share of concealed audio, so "the students heard me choppy" can be read straight from the log.
// Log only: name our sent picture behind a row (camera or screen) by its mid.
function sentVideoKind(track){
 if(!track)return null;const has=stream=>stream?.getVideoTracks?.().includes(track)===true;
 return has(cameraStream)?'camera':has(screenStream)?'screen':(extraCameras?.streams()??[]).some(has)?'camera-extra':(extraScreens?.streams()??[]).some(has)?'screen-extra':null;
}
function labelVideoRows(peer,rows){
 const list=peer?.pc?.getTransceivers?.()??[];
 return rows.map(row=>{const what=sentVideoKind(list.find(t=>t.mid!==null&&String(t.mid)===String(row.mid))?.sender?.track)??row.what;return what?{...row,what}:row;});
}
// What a newer guest adds to its report: the picture it receives from us and its view of the link.
function guestReportExtras(peer,value){
 try{const video=readGuestVideo(value),link=readGuestLink(value);return{...(video?{videoMs:video.videoMs,video:labelVideoRows(peer,video.video)}:{}),...(link??{})};}catch{return{};}
}
function labelGuestReceive(peer,rows){
 if(!Array.isArray(rows))return rows;let byMid=new Map();
 try{const tx=peer.pc?.getTransceivers?.()??[];for(const [id,entry] of peer.speech?.senders??[]){const t=tx.find(x=>x.sender===entry.sender);if(t?.mid!=null){const source=sources.get(id);byMid.set(String(t.mid),source?(source.program?'browser':'mikrofon'):'audio');}}}catch{byMid=new Map();}
 return rows.map(row=>({...row,what:byMid.get(String(row?.mid))??null,concealPct:Number(row?.samples)>0?Math.min(100,Math.round(1000*(Number(row.concealed)||0)/Number(row.samples))/10):null}));
}
function noteNativeIssue(source,value){
 let b=nativeIssueBuckets.get(source.id);
 if(!b){b={source:String(source.label??source.name??'').slice(0,40),kinds:{},maxExcessMs:0,maxQueuedMs:0,missingBlocks:0,missingFrames:0,queueDropped:0,droppedBlocks:0};nativeIssueBuckets.set(source.id,b);
  setTimeout(()=>{nativeIssueBuckets.delete(source.id);globalThis.connectSessionLog?.event('native-input',{...b,mode:typeof mode==='string'?mode:null,maxExcessMs:Math.round(b.maxExcessMs),maxQueuedMs:Math.round(b.maxQueuedMs)});},5000);}
 b.kinds[value.kind]=(b.kinds[value.kind]||0)+1;b.maxExcessMs=Math.max(b.maxExcessMs,Number(value.excessMs)||0);b.maxQueuedMs=Math.max(b.maxQueuedMs,Number(value.queuedMs)||0);
 b.missingBlocks+=Number(value.missingBlocks)||0;b.missingFrames+=Number(value.missingFrames)||0;b.queueDropped=Math.max(b.queueDropped,Number(value.queueDropped)||0);b.droppedBlocks=Math.max(b.droppedBlocks,Number(value.droppedBlocks)||0);
}
function recordIssue(kind) { globalThis.connectSessionLog?.event('issue',{kind:String(kind).slice(0,60)});try{hdOverload.issue(kind);}catch{}issues++; issueKinds.set(kind, (issueKinds.get(kind) ?? 0) + 1); showMetrics(); }
function recordConnection(peer,event) {
  if(peers.get(peer.id)!==peer||peer.removing)return;
  if(event.kind==='closed' && peer.closeCounted) return;
  if(event.kind==='closed') peer.closeCounted=true;
  connectionEvents++; connectionKinds.set(event.kind,(connectionKinds.get(event.kind)??0)+1);
  peer.connectionNote=event.detail;
  refreshMediaStatus();
  if(testMode) notice(event.detail); showMetrics(); renderParticipants();
}
const appNotices=mountAppNotices({node:$('notice'),role:()=>closed?null:session?.role});
const notice=(text,kind)=>appNotices.show(text,kind);
const signal=(peer,payload)=>{if(peers.get(peer.id)!==peer||peer.removing)return false;return connection?.send({type:'signal',to:peer.id,payload:{...payload,link:payload.link??peer.link??'initial'}})??false;};
const command=data=>connection?.send(data);
const participantRemoval=new ParticipantRemoval({current:()=>closed?null:session,target:id=>peers.get(id)?.member,send:id=>{const peer=peers.get(id);if(peer)peer.removeAskedAt=Date.now();return command({type:'remove',id});},onStatus:text=>notice(text)});
const gestureRefusal=error=>/user gesture|gesture is required|didn.t interact|user activation/i.test(String(error?.message??''));
const reportError=error=>{if(error?.code==='MEDIA_SCOPE_ENDED'||closed&&ending)return;if(gestureRefusal(error)){const where=String(error?.stack??'').split('\n').slice(0,4).join(' | ').slice(0,300);globalThis.connectSessionLog?.event('gesture-needed',{text:String(error.message).slice(0,80),where});console.warn('[connect-gesture]',error.message,where);// Only a waiting sound start becomes the tap panel; other gesture refusals (screen share, full screen) get a plain German hint.
if(typeof audioOutput!=='undefined'&&audioOutput&&audioOutput.state!=='ready'){audioOutput.needGesture();return;}notice('Der Browser verlangt dafür einen direkten Klick. Bitte noch einmal anklicken.');return;}globalThis.connectSessionLog?.event('error',{name:String(error?.name??'').slice(0,60),code:String(error?.code??'').slice(0,60),text:String(error?.message??'').slice(0,200)});sessionActivity?.record({kind:'error',action:'operation',phase:'failed',error:typeof error.code==='string'?error.code:error.name});notice(error.message??String(error),error.audioDiagnostic===true?'audio':undefined);};
const audioPriority=new AudioPriority({tracks:()=>[cameraStream,...(extraCameras?.streams()??[]),screenStream,...(extraScreens?.streams()??[])].filter(Boolean).flatMap(stream=>stream.getVideoTracks()),onError:error=>{if(error.code!=='video-priority-unconfirmed')reportError(error);}});
let screenControllable=false;
const native=window.connectDesktop;
const androidCallAudio=window.Capacitor?.getPlatform?.()==='android'?window.Capacitor.Plugins?.ConnectCallAudio:null;
let androidCallAudioState='idle';
function syncAndroidCallAudio(){
 if(!androidCallAudio)return;
 const active=!!session&&!closed&&!session.waiting&&mediaScope.active;
 // The Android microphone service must be enabled before the app leaves the foreground.
 if(active&&document.hidden)return;
 const microphone=active&&[...sources.values()].some(source=>!source.program&&!source.muted&&!source.unavailable);
 const state=active?(microphone?'duplex':'playback'):'idle';
 if(state===androidCallAudioState)return;
 androidCallAudioState=state;
 void androidCallAudio.setState({active,microphone}).catch(()=>{
  if(androidCallAudioState===state)androidCallAudioState=null;
 });
}

const androidChromium=/Android.*Chrome\//.test(navigator.userAgent);
const verifyCallCameraStream=androidChromium?stream=>verifyCameraStream(stream,document):undefined;
const mobileClient=isMobileClient();document.body.classList.toggle('mobile-client',mobileClient);if(mobileClient){if(preferredDevices.inputs)preferredDevices.inputs=preferredDevices.inputs.slice(0,1);if(preferredDevices.outputs)preferredDevices.outputs=preferredDevices.outputs.slice(0,1);}
if(mobileClient){const releaseOrientation=mountOrientationReset();window.addEventListener('pagehide',releaseOrientation,{once:true});}
const screenMemory=new ScreenMemory({native,media:navigator.mediaDevices});
const participantControls=new ParticipantControlRequests({current:()=>closed?null:session,peer:id=>peers.get(id),post:input=>roomPost('/api/participant-control',input)});
const peerMediaRequests=new PeerMediaRequests({current:()=>closed?null:session,peer:id=>peers.get(id),perform:performPeerMediaRequest,send:(id,value)=>{const peer=peers.get(id);if(peer?.pc.connectionState!=='connected'||peer.removing||peer.control?.readyState!=='open'||peer.control.bufferedAmount>4096)return false;peer.control.send(JSON.stringify(value));return true;}});
// The teacher's running screen controls per room and guest, so a reload or restart continues them without a new
// request. Only the grant id is kept; the guest checks it against the control it still runs (16.12.2026).
const controlMemory={
 key:peer=>session?.room?'8020-control:'+session.room+':'+peer:null,
 get(peer){const key=this.key(peer);try{const id=key&&localStorage.getItem(key);return /^[a-f0-9]{32}$/.test(id??'')?id:null;}catch{return null;}},
 set(peer,id){const key=this.key(peer);try{if(key)localStorage.setItem(key,id);}catch{}},
 delete(peer){const key=this.key(peer);try{if(key)localStorage.removeItem(key);}catch{}}
};
const remoteControl=new ScreenControl({native,memory:controlMemory,shareForControl:peer=>shareWholeScreenForControl(peer),unshareForControl:()=>unshareWholeScreenForControl(),send:(id,value)=>{
  const peer=peers.get(id),channel=peer?.control;
  if(peer?.pc.connectionState!=='connected'||peer.removing)return false;
  if(channel?.readyState!=='open' || channel.bufferedAmount>4096)return false;
  channel.send(JSON.stringify(value));return true;
},onState:value=>{
  /* While steering, Cmd+Q/W/H/M and other menu shortcuts go to the guest, not to this app (desktop host, 15.12.2026). */
  void native?.controlShortcuts?.(value.kind==='controller')?.catch?.(()=>{});
  const status=$('control-status');status.textContent=value.kind==='owner'?`${value.name} steuert diesen Computer, bis einer von euch sie beendet. Lokaler Notstopp: Ctrl + Alt + Escape.`:value.kind==='controller'?`${value.resumed?'Steuerung fortgesetzt. ':''}Du steuerst ${value.name}. Bild anklicken. Escape geht an den Gast; nur Shift + Escape oder „Kontrolle beenden“ beendet die Steuerung.`:value.kind==='paused'?`Steuerung von ${value.name} pausiert: ${value.reason}. Sie geht von selbst weiter.`:value.kind==='resuming'?`Laufende Steuerung von ${peers.get(value.peer)?.member?.name??'Gast'} wird fortgesetzt …`:value.kind==='requesting'?'Bildschirmkontrolle angefragt · Der Gast sieht jetzt ein Fenster zum Erlauben oder Ablehnen':value.kind==='denied'?value.reason:value.reason??'Steuerung beendet.';
  $('stop-control').hidden=!remoteControl.owner&&!remoteControl.remote.size&&!remoteControl.requested;
  for(const peer of peers.values())for(const [id,view] of peer.videoViews)enableScreenInput(peer,id,view);
  if(session)renderParticipants();
}});
// A participant who left (Wi-Fi gone for longer than the room's 15 s, page reloaded) and is back within two minutes
// continues the screen control; otherwise nobody is left to steer or be steered and it ends (16.12.2026).
const controlLeaving=new Map();
function controlLeft(id){
 remoteControl.withdraw(id);remoteControl.interrupted(id);clearTimeout(controlLeaving.get(id));
 controlLeaving.set(id,setTimeout(()=>{controlLeaving.delete(id);if(closed||!peers.has(id))remoteControl.disconnected(id);},120000));
}
function announceControl(){for(const peer of peers.values())if(peer.control?.readyState==='open')peer.control.send(JSON.stringify(controlShare()));}
// Name the shared screen: an extra window or screen must never receive clicks meant for this display.
function controlShare(){const source=screenControllable?screenMemory.trackId(screenStream?.getVideoTracks()[0]):null;return{type:'control-share',active:screenControllable,...(source?{source}:{})};}
function controlTarget(peer,view){return view.card.dataset.member===peer.id&&peer.videoState.sources.get(view.card.dataset.mid)?.kind==='screen'&&(!peer.controlSource||view.card.dataset.source===peer.controlSource);}
function refreshScreenControl(peer,view){
 const state=screenControlState({role:session?.role,peer,kind:peer.videoState.sources.get(view.card.dataset.mid)?.kind,source:view.card.dataset.source,requested:remoteControl.requested,controlling:[...remoteControl.remote.keys()][0]});
 refreshScreenControlButton(view.card,state,current=>{if(current.action==='stop')remoteControl.stopRemote(peer.id);else if(current.action==='explain')notice(current.reason);else if(!remoteControl.request(peer.id))notice('Bildschirmkontrolle konnte nicht angefragt werden. Bitte kurz warten und erneut versuchen.');});
}
function enableScreenInput(peer,id,view){
  refreshScreenControl(peer,view);const element=view.element;
  const active=remoteControl.remote.has(peer.id)&&controlTarget(peer,view);
  element.tabIndex=active?0:-1;element.classList.toggle('controlled-screen',active);
  if(!active || element.dataset.controlBound)return;
  element.dataset.controlBound='1';let lastMove=0,wheelAt=0,wheelX=0,wheelY=0,last={x:.5,y:.5},pausedAt=0;const held=new Set(),keys=new Set(),clamp=v=>Math.max(0,Math.min(1,v));
  const point=event=>normalizedPoint(element.getBoundingClientRect(),element.videoWidth,element.videoHeight,event.clientX,event.clientY);
  const enabled=()=>remoteControl.remote.has(peer.id)&&controlTarget(peer,view);
  // A network gap or a pause at the guest drops input, never the control (16.12.2026). A release that cannot be sent
  // is kept and sent with the next lease; the guest lets go of everything after one quiet second anyway.
  const emit=value=>{if(!enabled())return true;if(value.kind==='pointer')last={x:value.x,y:value.y};if(remoteControl.input(peer.id,value))return true;
   if(remoteControl.stalled(peer.id)&&performance.now()-pausedAt>5000){pausedAt=performance.now();notice('Steuerung pausiert, bis die Verbindung zum Gast wieder steht. Sie geht von selbst weiter.');}return false;};
  // Lets go of everything this side holds, without ending the control (window change, canceled pointer).
  const letGo=()=>{for(const button of [...held]){held.delete(button);emit({kind:'pointer',action:'up',button,...last});}for(const code of [...keys]){keys.delete(code);emit({kind:'key',code,down:false});}};
  // While controlling, the picture is the guest's desktop, not a tile to drag or open.
  for(const type of ['click','dblclick'])element.addEventListener(type,event=>{if(enabled()){event.preventDefault();event.stopPropagation();}});
  element.addEventListener('pointerdown',event=>{if(!enabled())return;const p=point(event);if(!p)return;event.preventDefault();event.stopPropagation();element.focus();if(event.button>2)return;element.setPointerCapture(event.pointerId);if(emit({kind:'pointer',action:'down',button:event.button,...p}))held.add(event.button);});
  element.addEventListener('pointermove',event=>{if(!enabled()||performance.now()-lastMove<30)return;const p=point(event);if(!p)return;lastMove=performance.now();emit({kind:'pointer',action:'move',button:0,...p});});
  // Releasing just outside the picture (dragging to an edge) ends the drag at that edge.
  const edge=event=>{const r=element.getBoundingClientRect(),w=element.videoWidth,h=element.videoHeight;if(!w||!h||!r.width||!r.height)return null;const s=Math.min(r.width/w,r.height/h);return{x:clamp((event.clientX-r.left-(r.width-w*s)/2)/(w*s)),y:clamp((event.clientY-r.top-(r.height-h*s)/2)/(h*s))};};
  element.addEventListener('pointerup',event=>{if(!enabled()){held.clear();return;}event.stopPropagation();if(!held.delete(event.button))return;const p=point(event)??edge(event)??last;emit({kind:'pointer',action:'up',button:event.button,...p});});
  element.addEventListener('pointercancel',()=>{if(enabled())letGo();});
  element.addEventListener('contextmenu',event=>{if(enabled())event.preventDefault();});
  element.addEventListener('wheel',event=>{if(!enabled())return;event.preventDefault();event.stopPropagation();wheelX+=event.deltaX;wheelY+=event.deltaY;if(performance.now()-wheelAt<30)return;wheelAt=performance.now();const dx=Math.max(-100,Math.min(100,wheelX)),dy=Math.max(-100,Math.min(100,wheelY));wheelX=wheelY=0;emit({kind:'wheel',dx,dy});},{passive:false});
  // Escape belongs to the guest's programs (cancel a dialog); Shift+Escape ends the control.
  // macOS sends no keyup for a key pressed while Cmd is held: such a key is released at once, so Cmd+C does not leave C held.
  const modifier=/^(Shift|Control|Alt|Meta)/,released=new Set();
  for(const type of ['keydown','keyup'])element.addEventListener(type,event=>{if(!enabled())return;event.preventDefault();event.stopPropagation();
   if(event.code==='Escape'&&event.shiftKey){if(type==='keydown')remoteControl.stopRemote(peer.id);return;}
   if(type==='keyup'&&released.delete(event.code))return;
   if(type==='keydown')keys.add(event.code);else keys.delete(event.code);
   if(!emit({kind:'key',code:event.code,down:type==='keydown'}))return;
   if(type==='keydown'&&event.metaKey&&!modifier.test(event.code)){released.add(event.code);keys.delete(event.code);emit({kind:'key',code:event.code,down:false});}});
  // Switching windows lets go of held keys and buttons; the control itself goes on (16.12.2026).
  element.addEventListener('blur',()=>{if(enabled())letGo();});
}
$('stop-control').onclick=async()=>{for(const id of [...remoteControl.remote.keys()])remoteControl.stopRemote(id);if(remoteControl.requested)remoteControl.stopRemote(remoteControl.requested);await remoteControl.revoke();$('stop-control').hidden=true;};
if(native){native.onControl(value=>{remoteControl.nativeState(value);if(value.reason)notice(value.reason);});native.capabilities().catch(reportError);}
var hdStartCheck=(()=>{try{return localStorage.getItem('8020-hd-start')!=='0';}catch{return true;}})();
var autoOpus=null; // var: the pulse below may tick before its setup further down
// HD that a far route stops carrying mid-call (hd-degrade.js): judged by the host from the HD playout of each guest.
const hdDegrade=new HdDegrade(),hdDegradeLogged=new Set(),hdReceiveSender=new HdReceiveSender(),hdReceiveReports=new HdReceiveReports(),hdOverload=new HdOverload(),hdEmpty=new HdEmptyMeter();
function hdDegradedPeers(){try{return hdDegradeCheck();}catch(error){console.warn('HD-Abbaupruefung',error);return[];}}
// The host judges what arrives from each guest; a guest judges what arrives from the host and reports it (hd-receive-report.js).
function hdLog(value,direction){const key=direction+':'+value.id;if(hdDegradeLogged.has(key))return;hdDegradeLogged.add(key);if(hdDegradeLogged.size>64)hdDegradeLogged.clear();globalThis.connectSessionLog?.event('hd-degraded',{slot:audioTimeline.slot(value.id),direction,reason:value.reason,emptyShare:value.emptyShare,windowMs:value.windowMs,rtt:value.rtt,...(value.guestRtt!==undefined?{guestRtt:value.guestRtt}:{}),...(value.slips?{slips:value.slips,staleMs:value.staleMs,...(value.issues?{issues:value.issues}:{})}:{}),lifetime:peers.get(value.id)?.audioPolicy?.lifetime??null});};
// This Mac itself overloaded while a guest is in HD (hd-overload.js): Opus right away for every guest still in HD, no rebuild.
function hdOverloadPeers(){
 const hdOf=id=>(participantAudioMode(guestPolicy.state,id)??'lossless')==='lossless';
 const hd=[...peers.values()].filter(peer=>peer.member?.role==='guest'&&!peer.removing&&peer.pcm?.readyState==='open'&&hdOf(peer.id));
 const staleMs=Math.max(0,...hd.map(peer=>peer.background&&Number.isFinite(peer.workerStatsAt)?performance.now()-peer.workerStatsAt:0));
 const overload=hdOverload.check({hd:hd.length>0,staleMs});if(!overload)return[];
 const out=hd.map(peer=>({id:peer.id,reason:overload.reason,rtt:Number.isFinite(peer.rtt)?Math.round(peer.rtt):null,slips:overload.slips,staleMs:overload.staleMs,...(overload.issues?{issues:overload.issues}:{})}));
 for(const value of out)hdLog(value,'local');
 return out;
}
function hdDegradeCheck(){
 const role=session?.role,log=hdLog;
 // Local overload first: it also hands the remaining guests in HD to Opus after this side already switched to Opus.
 const local=role==='host'&&connection?.state==='ready'&&context?.state==='running'?hdOverloadPeers():[];
 if(!['host','guest'].includes(role)||connection?.state!=='ready'||mode!=='lossless'||context?.state!=='running'){hdDegrade.reset();hdReceiveReports.reset();hdReceiveSender.reset();return local;}
 const other=role==='host'?'guest':'host',hdOf=id=>(participantAudioMode(guestPolicy.state,id)??'lossless')==='lossless';
 const watched=[...peers.values()].filter(peer=>peer.member?.role===other&&!peer.removing&&peer.pcm?.readyState==='open');
 const found=hdDegrade.update(watched.map(peer=>{
  const play=peer.background?peer.playout:peer.playoutMetrics?.snapshot?.(),health=peerMediaHealth(peer),stale=peer.background&&(!Number.isFinite(peer.workerStatsAt)||performance.now()-peer.workerStatsAt>2500);
  return{id:peer.id,fault:health.audioInterrupted||health.audioUnresponsive,stale,hd:hdOf(role==='host'?peer.id:session.id),sources:remoteMix.sources(peer.id).filter(source=>source.mode==='lossless'&&!source.muted&&!source.unavailable).length,audioMs:play?.renderedAudioMs,rtt:peer.rtt};}));
 if(role==='guest'){
  for(const value of found){log(value,'host-to-guest');const peer=peers.get(value.id),message=hdReceiveSender.message(value);if(message&&peer?.control?.readyState==='open'&&peer.control.bufferedAmount<65536)peer.control.send(JSON.stringify(message));}
  return[];
 }
 // Test switch 8020-hd-watch=reports: the host ignores its own finding, so only a guest report can switch (cloud check of the report path).
 const own=(()=>{try{return localStorage.getItem('8020-hd-watch')!=='reports';}catch{return true;}})()?found:[];
 for(const value of own)log(value,'guest-to-host');
 const reported=hdReceiveReports.fresh(watched.map(peer=>({id:peer.id,hd:hdOf(peer.id),rtt:peer.rtt}))).filter(value=>!own.some(item=>item.id===value.id));
 for(const value of reported)log(value,'host-to-guest');
 return[...own,...reported,...local.filter(value=>![...own,...reported].some(item=>item.id===value.id))];
}
// ?h264=… is kept from the address as loaded (entering a room rewrites it); the stored switch 8020-h264 is read again on every use.
var videoCeiling=new VideoCeiling();
// The host's camera to a guest never gets smaller than 360p: the frame rate gives way instead (video-floor.js).
var videoFloor=typeof VideoFloor==='function'?new VideoFloor():null;
var h264Send=(search=>new H264Send({flag:()=>readH264Flag(search,(()=>{try{return localStorage;}catch{return null;}})()),screen:()=>{try{return localStorage.getItem('8020-h264-screen')==='on';}catch{return false;}},scope:h264Scope(navigator,{desktopApp:!!window.connectDesktop}),source:()=>({stored:(()=>{try{return localStorage.getItem('8020-h264');}catch(error){return 'error:'+error?.name;}})(),query:new URLSearchParams(search).get('h264')}),changed:()=>{if(!closed)for(const peer of peers.values())if(!peer.removing)void refreshVideoSenders(peer);}}))(location.search);
// Weak-link steps are never silent: one line in the status strip while any link is held back.
const linkAdaptStatus=document.createElement('p');linkAdaptStatus.id='link-adapt-status';linkAdaptStatus.hidden=true;$('quality').after(linkAdaptStatus);appNotices.addSource(linkAdaptStatus);
function showLinkAdapt(){const text=closed?'':linkAdaptText([...peers.values()].filter(p=>!p.removing).map(p=>({name:p.member?.name,level:p.linkAdapt?.level??0})));if(linkAdaptStatus.textContent!==text){linkAdaptStatus.textContent=text;linkAdaptStatus.hidden=!text;}}
// Many guests (group-tier.js): from 3 guests the guest-to-guest picture is a small preview, guest-to-guest
// sound is Opus (HD stays between host and each guest) and the host camera steps down per guest count.
// 1-2 guests: tier 0, no limit is written and every link behaves as before. Never silent: one status line.
var groupTier=typeof GroupTier==='function'?new GroupTier():null;
const groupTierStatus=document.createElement('p');groupTierStatus.id='group-tier-status';groupTierStatus.hidden=true;$('quality').after(groupTierStatus);appNotices.addSource(groupTierStatus);
function groupGuests(){return[...peers.values()].filter(peer=>!peer.removing&&peer.member?.role==='guest').length+(session?.role==='guest'?1:0);}
// This link carries Opus instead of HD (guest to guest from tier 1, every link from 8 guests: group-tier.js).
// Fast way (switch 8020-fast-way, 6.12.2026): a link whose both ends can carry Opus over the HD channel keeps that
// channel instead of moving to RTP Opus for the group tier (≈ 0.25 Mbit/s like RTP Opus, about 60 ms shorter). Either end's
// switch is enough ('fast' in the offer), so both ends decide alike. Its receiver's loss guard (fast-loss.js) can still
// move it to RTP Opus ('hold' in the offer), on any tier.
// Only links with the host: in the group runs (6.12., 5 and 7 guests) one guest-to-guest pair over a relay was 77-94 % silent
// on the fast way each time, while RTP Opus carried it; guest to guest therefore stays on the tier's RTP Opus.
function hostOffersFast(){for(const peer of peers.values())if(!peer.removing&&peer.member?.role==='host'&&Array.isArray(peer.pcm?.peerWire)&&peer.pcm.peerWire.includes('fast'))return true;return false;}
function fastWayActive(){
 if(typeof fastWay!=='boolean'||!fastWay||(typeof closed==='boolean'&&closed)||!session)return false;
 if(typeof fastWayExplicit==='boolean'&&fastWayExplicit)return true;
 if(groupGuests()>2)return false;
 if(session.role==='host')return typeof fastBlitzRaised==='boolean'&&fastBlitzRaised===true&&(mode==='lossless'||typeof guestPolicy==='object'&&guestPolicy?.state?.audioMode==='lossless');
 return session.role==='guest'&&mode==='lossless'&&hostOffersFast();
}
function syncFastWayWire(){
 if(typeof channelBridge!=='object'||!channelBridge||(typeof hdWire==='object'&&hdWire)||typeof lastFastWireKey!=='string')return;
 const active=fastWayActive(),key=active?'fast':'f32';if(key===lastFastWireKey)return;
 lastFastWireKey=key;
 const extras=typeof fastExtras==='object'&&fastExtras?fastExtras:{};
 channelBridge.setWire({want:active?'opus':'f32',frameMs:10,fast:active,bitrate:96000,...extras});
}
function fastLink(peer){const w=peer?.pcm?.peerWire;return Array.isArray(w)&&w.includes('opus')&&(fastWayActive()||w.includes('fast'))&&(session?.role==='host'||peer?.member?.role==='host'||fastGuests);}
// diagnosis only (8020-fast-guests = 1): guest to guest on the fast way as well
const fastGuests=(()=>{try{return localStorage.getItem('8020-fast-guests')==='1';}catch{return false;}})();
// Only what the OTHER end asks for: each direction is judged by its receiver, a clean direction stays fast.
function lossHeld(peer){const w=peer?.pcm?.peerWire;return Array.isArray(w)&&w.includes('hold');}
function fastBlitzNonOpus(peer){const w=peer?.pcm?.peerWire;return typeof fastBlitzRaised==='boolean'&&fastBlitzRaised===true&&peer?.pcm?.readyState==='open'&&Array.isArray(w)&&w.length>0&&!w.includes('opus');}
function linkOpus(peer){return mode==='lossless'&&(typeof lossHeld==='function'&&lossHeld(peer)||typeof groupOpusLink==='function'&&typeof groupTier==='object'&&!!groupTier&&groupOpusLink(groupTier.tier,{self:session?.role,peer:peer?.member?.role})&&!(typeof fastLink==='function'&&fastLink(peer))||typeof fastBlitzNonOpus==='function'&&fastBlitzNonOpus(peer));}
// Re-apply holds and RTP senders when a link's fast-way state changed (offer arrived, loss hold, retry).
// link-handover.js: what this link sends and names right now (RTP on, catalog mode, HD held).
function linkHandover(peer){const w=peer?.pcm?.peerWire,gradual=Array.isArray(w)&&w.includes('opus')&&(fastWayActive()||w.includes('fast'));peer.handover??=new LinkHandover();return peer.handover.update({opus:linkOpus(peer),rtpFlowing:peer.rtpFlowing===true,gradual});}
async function probeRtpFlow(peer){if(peer.rtpProbe)return;peer.rtpProbe=true;try{let sent=0,live=0;for(const entry of peer.speech?.senders?.values?.()??[]){live++;let n=0;for(const row of (await entry.sender.getStats()).values())if(row.type==='outbound-rtp')n=Math.max(n,row.packetsSent??0);entry.flowBase??=n;if(n>=entry.flowBase+25)sent++;}
 // 25 packets (250-500 ms) really left; after 4 s go on anyway (a muted source may send next to nothing)
 peer.rtpFlowing=live>0&&sent===live||performance.now()-peer.handover.at>4000;}catch{}finally{peer.rtpProbe=false;}}
function syncFastLinks(){if(closed||!session)return;syncFastWayWire();let changed=false;for(const peer of peers.values()){if(peer.removing)continue;const before=peer.linkView,now=linkHandover(peer);
  if(peer.handover.state==='warming')void probeRtpFlow(peer);else if(peer.handover.state==='hd')peer.rtpFlowing=false;
  if(before?.speech===now.speech&&before?.catalog===now.catalog&&before?.hold===now.hold)continue;peer.linkView=now;
  if(before?.catalog!==now.catalog)changed=true;try{syncPcmHold(peer);}catch(error){reportError(error);}if(before?.speech!==now.speech)void peer.speech?.sync().catch(reportError);
  if(before)globalThis.connectSessionLog?.event('link-handover',{slot:audioTimeline.slot(peer.id),state:peer.handover.state,...now});}if(changed)announceSources();}
function linkAudioMode(peer){return mode==='lossless'&&typeof linkOpus==='function'&&linkHandover(peer).speech?'opus':mode;}
function linkCatalogMode(peer){return mode==='lossless'&&linkHandover(peer).catalog==='lossless'?'lossless':'speech';}
// HD held on this one link (pcm-link-gate.js). With 1-7 guests the host link is never held.
function syncPcmHold(peer){
 const hold=mode==='lossless'&&linkHandover(peer).hold,pcm=peer.pcm;if(!pcm||peer.pcmHoldKey?.pcm===pcm&&peer.pcmHoldKey.hold===hold)return;
 if(peer.background){if(!hold&&!peer.pcmHoldKey)return;channelBridge?.setPcmHold(pcm.id,hold);}
 else if(peer.pcmGate&&peer.protocol){for(const state of peer.pcmGate.setHold(hold)){peer.repairTx?.forget(state.source);if(pcm.readyState==='open')peer.protocol.publish(state);}}
 peer.pcmHoldKey={pcm,hold};
}
function showGroupTier(){
 const tier=closed||!groupTier?0:groupTier.tier,long=session?.role==='host'?(()=>{let hardware=false;try{for(const peer of peers.values())for(const sender of peer.pc?.getSenders?.()??[])if(sender.track?.kind==='video'&&h264Send?.hardwarePath(sender))hardware=true;}catch{}return groupVideoLimit(tier,{self:'host',peer:'guest',hardware})?.long;})():null;
 const text=groupTierText(tier,{role:session?.role,guests:groupTier?.guests,long});if(groupTierStatus.textContent!==text){groupTierStatus.textContent=text;groupTierStatus.hidden=!text;}
}
function refreshGroupTier(){
 if(!groupTier)return;
 const change=closed||!session||session.waiting?groupTier.reset():groupTier.update(groupGuests());if(!change){if(typeof syncFastBlitz==='function')syncFastBlitz();if(typeof syncFastWayWire==='function')syncFastWayWire();if(groupTier.tier)showGroupTier();return;}
 try{globalThis.connectSessionLog?.event('group-tier',{role:session?.role??null,guests:change.guests,tier:change.tier,from:change.from,reason:change.reason});}catch{}
 if(!closed&&session){if(typeof syncFastBlitz==='function')syncFastBlitz();if(typeof syncFastWayWire==='function')syncFastWayWire();for(const peer of peers.values()){if(peer.removing)continue;try{syncPcmHold(peer);}catch(error){reportError(error);}void peer.speech?.sync().catch(reportError);void refreshVideoSenders(peer);}}
 if(!closed&&session)announceSources();
 showGroupTier();
}
var linkWatch=new LinkWatch({rebuild:id=>peerRecovery.request(id,'negotiation-failed'),rejoin:()=>{if(!closed&&connection?.state==='ready')connection.restart('Medienverbindung kommt nicht zustande',{preserveMedia:false});},
 message:value=>{globalThis.connectSessionLog?.event('link-watch',{stage:value.stage,seconds:value.seconds});notice(linkWatchText(value));if(value.stage===2&&value.role==='host')void arrivalSound.play().catch(()=>{});},clear:()=>notice('')});
const controlPulse=setInterval(()=>{void remoteControl.pulse();if(closed)return;for(const peer of peers.values())if(!peer.background&&peer.pc.connectionState==='connected'&&peer.pcm?.readyState==='open')peer.probe?.tick();
 mediaRecovery.update({ready:connection?.state==='ready',enabled:document.visibilityState!=='hidden'&&mode==='lossless'&&context?.state==='running',watch:mode==='lossless'&&context?.state==='running',start:typeof hdStartCheck==='undefined'||hdStartCheck,peers:[...peers.values()].map(peer=>({id:peer.id,link:peer.link,rtt:peer.rtt,rttAt:peer.rttAt,longLifetime:(peer.audioPolicy?.lifetime??0)>60,engaged:remoteControl.engaged(peer.id),...peerMediaHealth(peer),backlog:health.recentBacklog(peer.id),expectedAudio:[...sources.values()].some(source=>!source.muted&&!source.unavailable)||remoteMix.sources(peer.id).some(source=>source.mode==='lossless'&&!source.muted)}))});
 const degradedNow=hdDegradedPeers();
 if(typeof autoOpus==='object'&&autoOpus){
  const slow=session?.role==='host'&&connection?.state==='ready'?mediaRecovery.hopeless().map(id=>peers.get(id)).filter(peer=>peer?.member?.role==='guest').map(peer=>({id:peer.id,name:peer.member.name,rtt:Number.isFinite(peer.rtt)?Math.round(peer.rtt):null,far:peerMediaHealth(peer).farRoute})):[];
  // A far route that stops carrying HD moves to Opus within seconds instead of after a full stall.
  for(const value of degradedNow){const peer=peers.get(value.id);if(peer&&!slow.some(item=>item.id===value.id))slow.push({id:peer.id,name:peer.member.name,rtt:value.rtt,far:value.reason!=='hd-local-overload',reason:value.reason,detail:value.slips?{slips:value.slips,staleMs:value.staleMs}:{emptyShare:value.emptyShare,windowMs:value.windowMs}});}
  autoOpus.update(slow);
 }
 if(typeof linkWatch==='object'){if(session&&!closed)linkWatch.update({ready:connection?.state==='ready',role:session.role,peers:[...peers.values()].filter(peer=>!peer.removing).map(peer=>({id:peer.id,name:peer.member?.name,role:peer.member?.role,connected:peer.pc?.connectionState==='connected'||peer.background===true}))});else linkWatch.reset();}
 if(typeof refreshGroupTier==='function')try{refreshGroupTier();}catch(error){console.warn('[group-tier]',error?.message??error);}
 refreshMediaStatus();},500);
// Browser history restoration resumes this same interval. Clearing it on
// pagehide permanently disabled media health checks after a cached return.
// Reload, closing the page or switching windows is no active stop: the screen control pauses and is picked up again
// after the reload (controlMemory); held keys are let go by the guest after one quiet second (16.12.2026).
window.addEventListener('pagehide',()=>{void nativeAudioInputs.setMediaActive(false).catch(()=>{});});
const deviceConstraints = (deviceId,requestedMode=mode) => captureAudioConstraints(deviceId,requestedMode,navigator.mediaDevices.getSupportedConstraints?.()??{});
async function audioContext(){
  const ticket=mediaScope.ticket();
  if(qaVirtualBrowserOutput&&!audio.outputPlan().ids.length){
   audio.setOutputCatalog(await navigator.mediaDevices.enumerateDevices());
   mediaScope.assert(ticket);
  }
  const next=await audio.activate();mediaScope.assert(ticket);const previous=context;context=next;
  arrivalSound.useSharedRoute();chatSound.useSharedRoute();
  if(previous && previous!==next){
    channelBridge?.setAudioActive(false);
    for(const key of [...players.keys()])clearPlayer(key);
  }
  let rebound=false;
  for(const source of sources.values())if(!source.unavailable&&source.graph?.context!==next){if(!source.captureInWorker)publishSource(source.id,false);source.graph?.dispose();installCaptureGraph(source,next);if(mode==='speech')await source.graph.waitForInput();rebound=true;}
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
  try{list=await nativeAudioInputs.devices(await enumerateWithRetry(navigator.mediaDevices,{fallback:nativeAudioInputs.supported?error=>nativeDeviceFallback(nativeAudioInputs,audio.outputCatalog??[],error):undefined}),{onError:error=>{if(serial===deviceListSerial)notice('Audioeingänge konnten nicht aktualisiert werden: '+error.message);}});}catch(error){if(serial!==deviceListSerial)return;throw error;}
  if(serial!==deviceListSerial)return;
  inputDevices=list.filter(device=>device.kind==='audioinput');
  await refreshNativeOutputDevices();if(serial!==deviceListSerial)return;
  const outputChanged=audio.setOutputCatalog?.(list);if(outputChanged&&audio.running)await audio.selectOutput(audio.context);if(serial!==deviceListSerial)return;
  for (const [select, kind] of [['microphone', 'audioinput'], ['camera', 'videoinput']]) {
    const chosen = (select==='microphone'?preferredDevices.inputs?.[0]:preferredDevices.camera)||$(select).value; $(select).replaceChildren();
    for (const device of list.filter(d => d.kind === kind)) { const option = document.createElement('option'); option.value = device.deviceId; option.textContent = device.label || `${kind === 'audioinput' ? 'Audioquelle' : 'Kamera'} ${$(select).length + 1}`; $(select).append(option); }
    if(chosen&&![...$(select).options].some(o=>o.value===chosen)){const missing=document.createElement('option');missing.value=chosen;missing.textContent='Ausgewähltes Gerät';missing.disabled=true;$(select).append(missing);}
    if ([...$(select).options].some(o => o.value === chosen)) $(select).value = chosen;
  }
  for(const source of sources.values())populateSourceDevices(source);
  if(nativeRtpReceiveEnabled&&!closed)void nativeCaptureProfile.sync().catch(reportError);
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
    if(key.startsWith('local-')){card.dataset.member=session?.id??'';card.dataset.source=screenMemory.trackId(stream.getVideoTracks()[0])??'';}
    if(element.paused)void element.play().catch(reportError);
    return{element,label,card};
  }
  disposeMedia(key);
  const card = document.createElement('div'); card.id = key; card.className = 'video-card';if(key.startsWith('local-')){card.dataset.member=session?.id??'';card.dataset.source=screenMemory.trackId(stream.getVideoTracks()[0])??'';}
  const element = document.createElement(stream.getVideoTracks().length?'video':'audio');if(element.tagName==='AUDIO'){card.className='audio-source-card';card.hidden=true;} if(element.tagName==='AUDIO')element.controls=false; element.autoplay = true; element.playsInline = true; element.muted = muted || stream.getAudioTracks().length===0; element.srcObject = stream;if(stream.getAudioTracks().length&&!muted&&element.setSinkId)void element.setSinkId(audio.outputDevice==='default'?'':audio.outputDevice).catch(reportError);
  const label = document.createElement('p'); label.textContent = name; card.append(element, label); $('videos').append(card);
  if(element.tagName==='VIDEO'){card.pipCleanup=pictureInPicture.prepare(element);videoLayout.attach(key,{card,element,participantName},name);videoLayout.setStage(guestPolicy.state.stage,session);if(key.startsWith('local-'))void audioPriority.sync(guestPolicy.state.audioPriority===true);}
  element.play().catch(error => {if(error?.name!=='NotAllowedError')return;if(audioOutput)audioOutput.needGesture();else notice('Bitte einmal antippen, um den Ton zu starten.');});
  return {element,label,card};
}
function refreshMediaStatus() {
  syncAndroidCallAudio();
  androidPictureInPicture.refresh();
  latencyIndicator?.update({active:!!session&&!closed&&!session.waiting,role:session?.role,peers:peers.values(),now:performance.now()});
  void nativeAudioInputs.setMediaActive(!!session&&!closed&&mediaScope.active).catch(reportError);
  audioOutput?.refresh();
  const backlog=health.hasBacklog(peers.keys())&&mode==='lossless'&&[...sources.values()].some(source=>!source.muted&&!source.unavailable);
  const state=['loading','waiting'].includes(configLoader?.state)?'config-'+configLoader.state:connection?.state;
  // The HD channel only matters while somebody on this link actually sends HD.
  const hdHealth=peer=>{const value=peerMediaHealth(peer);if(mode==='lossless'||typeof remoteMix==='object'&&remoteMix.sources(peer.id).some(source=>source.mode==='lossless'))return value;return{...value,audioUnresponsive:false,audioStarved:false,audioInterrupted:false};};
  const text=roomStatus({state,closed,backlog,peers:[...peers.values()].map(peer=>hdHealth(peer))});
  if($('connection').textContent!==text)$('connection').textContent=text;
  $('connection').classList.toggle('waiting-state',!closed&&session?.waiting===true);
  $('waiting-message').hidden=true;
  const recovery=mediaRecovery.snapshot();$('repair-connection').disabled=closed||connection?.state!=='ready'||!recovery.active||recovery.waitMs>0;
  const recoveryText=recovery.failed?'Der Neuaufbau konnte nicht gestartet werden. Bitte erneut versuchen.':typeof autoOpus==='object'&&autoOpus?.message?'':recovery.waitMs>0?(connection?.state==='ready'?'Neuaufbau angefordert. Erneuter Versuch in '+Math.ceil(recovery.waitMs/1000)+' Sekunden möglich.':'Verbindung wird neu aufgebaut. Bitte Ton und Bild am Empfang prüfen.'):recovery.automaticLimited?'Automatische Neuaufbauten sind vorübergehend begrenzt. Du kannst die Verbindung bei Bedarf selbst erneuern.':recovery.lastReason?'Neuaufbau angefordert. Bitte Ton und Bild am Empfang prüfen.':'';
  $('recovery-status').textContent=recoveryText;$('recovery-status').dataset.attempts=String(recovery.attempts);
}
$('repair-connection').onclick=()=>{mediaRecovery.request({ready:connection?.state==='ready'});refreshMediaStatus();};
function acceptVideoInfo(peer,value) {peer.videoState.describe(value);}
function refreshVideoSenders(peer) {
  if(testMode&&videoSendTrial?.hold())return Promise.resolve();
  if(peer.videoRefreshing){peer.videoRefreshAgain=true;return peer.videoQueue;}
  peer.videoRefreshing=true;
  peer.videoQueue=(peer.videoQueue??Promise.resolve()).then(async()=>{
    if(peer.pc.signalingState==='closed') return;
    peer.videoStage='Sender prüfen';
    const active=new Set();
    for(const transceiver of peer.pc.getTransceivers()) {
      const sender=transceiver.sender,track=sender.track,mid=transceiver.mid;
      peer.videoStage=`Spur ${track?.kind??'leer'}, mid ${String(mid)} (${typeof mid})`;
      if(track?.kind!=='video' || track.readyState==='ended' || mid===null) continue;
      const selectedScreen=[screenStream,...[...(extraScreens?.entries?.values()??[])].map(entry=>entry.stream)].find(stream=>stream?.getTracks().includes(track));
      // Weak link to this peer (link-adapt.js): its ceiling or pause wins over an HQ wish; the pause is announced like a stopped source.
      // A sender whose browser did not take the link's limit keeps its normal policy and is not asked again (peer.linkRefused).
      const link=typeof linkLimit==='function'&&!peer.linkRefused?.has(sender)?linkLimit(peer.linkAdapt?.level,selectedScreen?'screen':'camera'):null,linkKey=link?':'+(link.active===false?'off':link.maxBitrate):'';
      const hq=!link&&peer.videoHq?.has(mid)===true,policy=hqSendPolicy(hq),
        // Many guests (group-tier.js): camera only, after the weak link and an HQ wish; null with 1-2 guests.
        group=!link&&!hq&&!selectedScreen&&typeof groupVideoLimit==='function'&&typeof groupTier==='object'&&groupTier?groupVideoLimit(groupTier.tier,{self:session?.role,peer:peer.member?.role,hardware:typeof h264Send==='object'&&!!h264Send&&h264Send.hardwarePath(sender)}):null,
        maxBitrate=link?link.maxBitrate:group?group.maxBitrate:policy.maxBitrate,sendVideo=link?.active!==false&&(peer.member?.role!=='guest'||stageShows(guestPolicy.state.stage,session.id,screenMemory.trackId(track)));
      // Camera on hardware H.264 where this device has it (video-h264.js). Its own write, apart from the size and bitrate rules.
      // The hardware question is asked for the picture a hardware encoder would really send: capture within its ceiling and the receiver's limit.
      if(typeof h264Send==='object'&&h264Send&&sendVideo&&peer.pc.signalingState==='stable'){{const capture=track.getSettings?.()??{},fit=typeof videoScale==='function'&&typeof videoCeiling==='object'&&videoCeiling&&!selectedScreen?Math.max(hq?1:videoScale(track,peer.videoLimit),videoScale(track,videoCeiling.hardwareLimit(sender,{hq})),group?videoScale(track,group.long):1):1,even=value=>value>0?Math.max(2,2*Math.round(value/fit/2)):value,size={width:even(capture.width),height:even(capture.height),frameRate:capture.frameRate},note=data=>globalThis.connectSessionLog?.event('video-codec',{slot:typeof audioTimeline==='object'?audioTimeline.slot(peer.id):null,mid:String(mid).slice(0,8),...data});await h264Send.apply(sender,h264Send.want(sender,{kind:selectedScreen?'screen':'camera',level:peer.linkAdapt?.level??0,width:size.width,height:size.height,framerate:size.frameRate},note),note);if(sender.track!==track||peer.pc.signalingState==='closed')continue;}}
      // Camera only: ceiling from what the encoder really does (video-ceiling.js); the stricter of it and the receiver's own limit applies.
      const ceiling=!selectedScreen&&typeof videoCeiling==='object'&&videoCeiling&&typeof videoScale==='function'?videoCeiling.long(sender,{hq,expectHardware:typeof h264Send==='object'&&!!h264Send&&h264Send.hardwarePath(sender)}):null;
      // A frame cap of the tier or the 360p floor is ours; the cap the sender had before comes back with the tier (peer.groupFps).
      const groupKey=group?':g'+group.long+'/'+group.fps+'/'+group.maxBitrate:'',groupFps=peer.groupFps?.get(sender),asked=typeof videoScale!=='function'?1:Math.max(hq?1:videoScale(track,peer.videoLimit),ceiling?videoScale(track,ceiling):1,group?videoScale(track,group.long):1);
      // Host camera to a guest, from FLOOR_FROM_GUESTS guests on: not below 360p. Held = this size with 'maintain-resolution' and a frame rate that fits the bitrate.
      const floorOn=typeof videoFloor==='object'&&!!videoFloor&&typeof groupTier==='object'&&!!groupTier&&floorApplies(groupTier.guests,HOST_STEPS[groupTier.tier]?.guests);if(!floorOn&&typeof videoFloor==='object')videoFloor?.forget(sender);
      const floor=floorOn&&!selectedScreen&&!hq&&session?.role==='host'&&peer.member?.role==='guest'?videoFloor.limit(sender,track.getSettings?.()??{},asked,{level:link?peer.linkAdapt?.level??0:0,fresh:!peer.videoPolicy.has(sender)}):null,profile=floor?.hold?'original':policy.profile,scale=floor?.scale??asked,fpsCap=floor?.fps?Math.min(floor.fps,group?.fps??Infinity):group?.fps??null;
      const maxFramerate=fpsCap??(groupFps?(groupFps.before??null):undefined),policyKey=track.id+':'+profile+':'+scale+':'+hq+linkKey+groupKey+(floor?.hold?':f'+floor.fps:'');
      const current=sender.getParameters?.(),protectedNow=current?.degradationPreference===(profile==='fluid'||profile==='auto'?'maintain-framerate':'maintain-resolution')&&current.encodings?.length>0&&current.encodings.every(e=>e.scaleResolutionDownBy===scale&&(e.active!==false)===sendVideo)&&(link||group||floor?.hold?current.encodings.every(e=>(e.maxBitrate??null)===maxBitrate):hqPolicyApplied(current,hq))&&(maxFramerate===undefined||current.encodings.every(e=>(e.maxFramerate??null)===maxFramerate));
      const retry=peer.videoPolicyRetry?.get(sender);
      const waiting=sendVideo&&retry?.key===policyKey&&retry.active&&Date.now()<retry.after;
      if(!waiting&&(peer.videoPolicy.get(sender)!==policyKey||!protectedNow)&&peer.pc.signalingState==='stable') {
        peer.videoStage='Video-Parameter anwenden';
        let outcome;
        try{
          if(fpsCap!==null&&!groupFps){(peer.groupFps??=new WeakMap()).set(sender,{before:sender.getParameters?.().encodings?.[0]?.maxFramerate});}
          const policy=await preserveVideoResolution(sender,{profile,active:sendVideo,maxBitrate,scale,...(maxFramerate!==undefined?{maxFramerate}:{})});
          if(policy.state==='requested'&&policy.confirmed){
            peer.videoPolicy.set(sender,policyKey);if(fpsCap===null&&groupFps)peer.groupFps.delete(sender);
            peer.videoPolicyRetry?.delete(sender);
            peer.linkTimeouts?.delete(sender);
            if(testMode)peer.videoParameterOutcome=null;
          }else if(policy.state!=='pending')outcome=policy.state==='timed-out'?'timeout':'unconfirmed';
        }catch{outcome='rejected';}
        const linkTimeoutCount=outcome==='timeout'&&link?(peer.linkTimeouts?.get(sender)??0)+1:0;
        if(outcome&&link&&(outcome!=='timeout'||linkTimeoutCount>=3)){peer.linkTimeouts?.delete(sender);(peer.linkRefused??=new WeakSet()).add(sender);globalThis.connectSessionLog?.event('link-adapt',{slot:typeof audioTimeline==='object'?audioTimeline.slot(peer.id):null,level:peer.linkAdapt?.level??null,reason:'unsupported',kind:'video'});peer.videoRefreshAgain=true;}
        else if(outcome){
          if(outcome==='timeout'&&link){(peer.linkTimeouts??=new WeakMap()).set(sender,linkTimeoutCount);globalThis.connectSessionLog?.event('link-adapt',{slot:typeof audioTimeline==='object'?audioTimeline.slot(peer.id):null,level:peer.linkAdapt?.level??null,reason:'timeout',kind:'video'});}
          peer.videoPolicyRetry??=new WeakMap();
          peer.videoPolicyRetry.set(sender,{key:policyKey,active:sendVideo,after:Date.now()+10000});
          if(testMode)peer.videoParameterOutcome=outcome;
        }
      }
      if(sender.track!==track||track.readyState==='ended'||link?.active===false)continue;
      active.add(mid);
      const settings=track.getSettings();peer.videoStage=`Aufnahme ${settings.width}×${settings.height}, Steuerkanal ${peer.control?.readyState??'fehlt'}`;
      if(!settings.width || !settings.height || peer.control?.readyState!=='open') continue;
      const kind=selectedScreen?'screen':'camera';
      const label=videoSourceName(selectedScreen?screenMemory.name(selectedScreen):track.label,kind,settings.deviceId||track.id);
      const value={type:'video-source',mid,kind,active:true,source:screenMemory.trackId(track),label,width:settings.width,height:settings.height,...(sendVideo&&selectedScreen&&browserPitchActive&&sharedBrowserStreams.has(selectedScreen)?{browserPitch:true}:{})};
      const encoded=JSON.stringify(value);
      if(peer.videoSent.get(mid)!==encoded) {peer.control.send(encoded);peer.videoSent.set(mid,encoded);peer.videoStage=`Metadaten gesendet: mid ${String(mid)}, ${settings.width}×${settings.height}`;}
    }
    for(const [mid,encoded] of peer.videoSent) if(!active.has(mid) && peer.control?.readyState==='open') {
      peer.control.send(JSON.stringify({...JSON.parse(encoded),active:false})); peer.videoSent.delete(mid);
    }
  }).catch(reportError).finally(()=>{peer.videoRefreshing=false;if(peer.videoRefreshAgain){peer.videoRefreshAgain=false;peer.videoQueue=null;return refreshVideoSenders(peer);}});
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
 const source=sources.get(id);enabled=enabled&&!source?.unavailable&&(!source?.program||programAudioActive(source));if(source?.captureInWorker){source.capture.port.postMessage({enabled});return;}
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
function syncPCMDispatchReserve(player){
  const blitz=typeof guestPolicy==='object'&&guestPolicy.state?.audioPriority===true;
  const allow=androidChromium&&player.node.context.baseLatency>=.08&&!blitz;
  if(player.dispatchReserveAllowed!==allow){
    player.dispatchReserveAllowed=allow;
    player.node.port.postMessage({allowDispatchReserve:allow});
  }
  if(player.lowLatency!==blitz){
    player.lowLatency=blitz;
    player.node.port.postMessage({lowLatency:blitz});
  }
}
function createWorkerPlayer(peer,request) {
  if(!audio.running) { channelBridge?.setAudioActive(false); return; }
  const key=peer.id+':'+request.source;
  try {
    clearPlayer(key);
    const node=new AudioWorkletNode(context,'pcm-playback',{numberOfInputs:0,outputChannelCount:[request.channels]}),gain=context.createGain();
    node.onprocessorerror=()=>{recordIssue('processor-error');clearPlayer(key);channelBridge?.setAudioActive(false);audioOutput?.fail(Error('Audio-Prozessor ausgefallen.'));};
    node.connect(gain).connect(audio.destination);
    const player={node,gain,peer,rate:request.rate,channels:request.channels,request:request.request};
    players.set(key,player);syncPCMDispatchReserve(player);applyRemoteMix(peer,request.source);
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
        player = { node, gain, peer,rate: packet.rate,channels:packet.channels }; players.set(key, player);syncPCMDispatchReserve(player);applyRemoteMix(peer,packet.source);
        node.onprocessorerror=()=>{peer.playbackFailed=true;clearPlayer(key);recordIssue('processor-error');audioOutput?.fail(Error('Audio-Prozessor ausgefallen.'));};
        node.port.onmessage = ({ data }) => {if(data.type==='player-fault'){peer.playbackFailed=true;clearPlayer(key);recordIssue('processor-error');audioOutput?.fail(Error('Audio-Prozessor ausgefallen: '+data.error));}else if(data.type==='playout-stats'){peer.playoutMetrics.update(key,data);showMetrics();}else if(data.kind)recordIssue(data.kind);};
      }
    }
    if(player.dispatchReserveAllowed){
      const forwardedAt=performance.now();
      packet.forwardGapMs=player.forwardedAt===undefined?null:forwardedAt-player.forwardedAt;
      player.forwardedAt=forwardedAt;
    }else player.forwardedAt=undefined;
    player.node.port.postMessage(packet, [packet.samples.buffer]); packets++; showMetrics();
  } catch (error) { recordIssue('invalid-packet'); reportError(error); }
}
let metricsRenderedAt=-Infinity;
function renderMetricsNow() {
  metricsRenderedAt=performance.now();
  $('metrics').dataset.nativeCapture=JSON.stringify([...sources.values()].map(source=>({source:source.id,stats:nativeInputFor(source.stream)?.stats})).filter(source=>source.stats));
  if(nativeRtpReceiveEnabled){
    $('metrics').dataset.nativeTransport=JSON.stringify(nativeTransportSnapshot());
    $('metrics').dataset.nativeNegotiation=JSON.stringify({
      peers:[...peers.values()].map(peer=>({nativeOpus:peer.nativeOpusSupported===true,
        control:peer.control?.readyState??null,connection:peer.pc.connectionState})),
      phases:(audioTimeline.events??[]).filter(event=>event.kind==='native-audio').slice(-24).map(event=>event.reason)
    });
  }
  const totalPackets=packets+[...peers.values()].reduce((n,p)=>n+(p.workerReceived??0),0);
  const waiting=waitingOutput+[...peers.values()].reduce((n,p)=>n+(p.workerWaiting??0),0);
  const preroll=prerollDiscarded+[...peers.values()].reduce((n,p)=>n+(p.workerPreroll??0),0);
  const captureDetail = sources.size ? ` ${captureClockLabel(captureClocks,performance.now()-captureStatsAt)} Vor dem Senden wegen Aufnahmealter verworfen: ${captureExpiredPackets+workerCaptureExpiredPackets} Blöcke / ${Math.round(captureExpiredMs+workerCaptureExpiredMs)} ms.${[...sources.values()].some(source=>!source.captureInWorker)?' Audiouhr-Abstand im Hauptpfad maximal '+Math.round(maxCaptureDelay)+' ms; '+lateCaptureBlocks+' Blöcke über 100 ms.':''}${testMode&&captureClocks.length?' Alte Startzuordnung (ohne Nachkalibrierung): maximal '+Math.round(rawCaptureDelay)+' ms.':''}` : '';
  const cleanupDetail=cleanupReport?` Lokale Bereinigung: ${cleanupReport.liveTracks} laufende Spuren, ${cleanupReport.errors} Fehler.`:'';
  const speechTracks=[...peers.values()].reduce((n,peer)=>n+[...(peer.speechViews?.values()??[])].filter(entry=>remoteMix.sources(peer.id).some(source=>source.mode==='speech'&&!source.unavailable&&source.stream===entry.stream)).length,0);
  const detail = [...issueKinds].map(([kind, count]) => `${kind}: ${count}`).join(', ');
  $('metrics').textContent = `${peers.size} Gegenstellen · ${players.size} aktive PCM-Wiedergaben · ${speechTracks} empfangene Sprachspuren · ${totalPackets} PCM-Pakete empfangen · ${issues} Audio-/Pufferereignisse${detail ? ` (${detail})` : ''}. ${waiting ? `${waiting} Pakete bei inaktiver Tonausgabe verworfen. ` : ''}${connectionEvents} Verbindungsereignisse${connectionEvents ? ` (beendet: ${connectionKinds.get('closed')??0}, Fehler: ${connectionKinds.get('error')??0})` : ''}. ${context ? `Wiedergabe ${context.sampleRate} Hz (${context.state}).` : ''}${preroll ? ` ${preroll} Pakete während der Ausgabevorbereitung verworfen.` : ''}${captureDetail}${cleanupDetail}`;
  $('peer-metrics').replaceChildren(...[...peers.values()].map(p => { const row=document.createElement('p'); row.className='muted'; row.textContent=`${p.member.name}: ${p.background ? 'Hintergrundübertragung' : 'Kompatibilitätspfad'} · Sendepuffer ${Math.round((p.pcm?.bufferedAmount ?? 0)/1024)} KB, maximal ${Math.round(p.peakBuffered/1024)} KB · ${p.skipped} Pakete wegen Sendestau ausgelassen · ${p.pc.connectionState==='connected'?'Netz-Rundlauf':'Letzter Netz-Rundlauf'} ${p.rtt === undefined ? 'noch nicht gemessen' : Math.round(p.rtt)+' ms'}`; row.textContent+=' · '+iceRouteLabel(p.iceRoute,{connected:p.pc.connectionState==='connected'}); const measured=p.background?p.probeMetrics:p.probe?.metrics();
    const probe=document.createElement('span'); probe.textContent=measured?.samples ? ` · Datenkanal-Rundlauf ${Math.round(measured.rtt)} ms, p95 ${Math.round(measured.p95)} ms, Maximum ${Math.round(measured.max)} ms · ${measured.timeouts} Zeitüberschreitungen${measured.unresponsive?' · Antwort fehlt aktuell':''}` : ' · Datenkanal-Rundlauf noch nicht gemessen';
    if((native||testMode||['127.0.0.1','localhost'].includes(location.hostname))&&p.signalStage){const trace={link:p.link,rejected:p.rejectedSignals??[],stage:p.signalStage,signaling:p.pc.signalingState,ice:p.pc.iceConnectionState,local:p.pc.localDescription?.type??null,remote:p.pc.remoteDescription?.type??null,gathering:p.pc.iceGatheringState,candidates:p.iceInventory??null,signaled:p.iceSignaled??null,queuedCandidates:p.candidates.length,steps:p.signalSteps};row.dataset.negotiation=JSON.stringify(trace);row.textContent=p.member.name+': Lokale Aufbaudiagnose '+trace.stage+' · Signal '+trace.signaling+' · ICE '+trace.ice+' · lokal '+(trace.local??'fehlt')+' / entfernt '+(trace.remote??'fehlt')+' · Sammeln '+trace.gathering+' · Kandidaten '+JSON.stringify(trace.candidates)+' · Signal-Kandidaten '+JSON.stringify(trace.signaled)+' · '+row.textContent;}row.append(probe);const sending=document.createElement('span'),sendValue=p.background?p.sendSnapshot:p.sendMetrics?.snapshot();sending.dataset.pcmPeer=p.member.name;sending.dataset.pcmSend=JSON.stringify(sendValue??null);sending.textContent=' · '+pcmSendLabel(sendValue);row.append(sending);
    const playout=p.background?p.playout:p.playoutMetrics.snapshot();row.dataset.playoutEvents=JSON.stringify(playout?.events??[]);row.dataset.playoutSnapshot=JSON.stringify(playout??null);
    if(playout){const queue=document.createElement('span');queue.textContent=` · Wiedergabepuffer gemeldet ${Math.round(playout.queuedMs)} ms, Spitze ${Math.round(playout.peakMs)} ms · ${Math.round(playout.discardedMs)} ms überaltertes/überzähliges Audio verworfen · Startreserve ${Math.round(playout.reserveMs??20)} ms · Pufferziel nach Paketankunft ${playout.targetMs==null?'?':Math.round(playout.targetMs)} ms`;row.append(queue);if(playout.formats?.length){const formats=document.createElement('span');formats.textContent=' · Audiopfad gemeldet: '+playout.formats.map(f=>`${f.sourceChannels}→${f.outputChannels} Kanäle, ${f.sourceRate}→${f.outputRate} Hz`).join('; ');row.append(formats);}}
    if(playout){
      const detail=document.createElement('span');
      detail.textContent=` · Ausgabediagnose (Summe der Quellen): ${Math.round(playout.underrunMs??0)} ms Leerwiedergabe (${playout.underrunEpisodes==null?'Anzahl noch nicht gemeldet':playout.underrunEpisodes+' Leerphasen insgesamt'}), ${Math.round(playout.renderedGapMs??0)} ms Ersatzstille, ${Math.round(playout.gapCoveredByUnderrunMs??0)} ms Quellenlücke bereits durch Leerwiedergabe abgedeckt, ${Math.round(playout.startupWaitMs??0)} ms Startwarten · Eingangsqueue-Spitze ${Math.round(playout.peakArrivalMs??0)} ms vor Begrenzung · Verworfen wegen Überfüllung ${Math.round(playout.overflowDiscardedMs??0)} ms, wegen Alter ${Math.round(playout.staleDiscardedMs??0)} ms, zum Aufholen nach Aussetzern ${Math.round(playout.catchupDiscardedMs??0)} ms`;
      if(p.background)detail.textContent+=` · Vor Ausgabeaufbau abgelaufen: ${playout.setupExpiredPackets??0} Pakete / ${Math.round(playout.setupExpiredMs??0)} ms`;
      row.append(detail);
    }
    const protocol=p.background?p.protocolStats:p.protocol?{blocked:p.protocol.blocked,late:p.receiver.late,wrongRevision:p.receiver.wrongRevision,gaps:p.receiver.gaps,reordered:p.receiver.reordered,reorderExpired:p.receiver.reorderExpired,reorderPressure:p.receiver.reorderPressure,reorderStale:p.receiver.reorderStale,reorderStaleMs:p.receiver.reorderStaleMs,...p.receiver.flow(),originalPackets:p.receiver.originalPackets,originalSourceMs:p.receiver.originalSourceMs,sourceStale:p.receiver.sourceStale,sourceStaleMs:p.receiver.sourceStaleMs,repairParityReceived:p.receiver.repairParityReceived,reconstructed:p.receiver.reconstructed,repairedDelivered:p.receiver.repairedDelivered}:null;
    const repair=p.background?p.repairSnapshot:p.repairTx?.snapshot();if(protocol?.repairParityReceived||repair?.generated){const info=document.createElement('span');info.textContent=` · Paketrekonstruktion: ${protocol?.reconstructed??0} Originalpakete wiederhergestellt, ${protocol?.repairedDelivered??0} im Audioempfang eingeordnet; ${repair?.sent??0} Prüfpakete / ${repair?.bytes??0} Zusatzbytes gesendet, ${repair?.skipped??0} ausgelassen, ${repair?.errors??0} Prüfsendefehler. Keine Hörbestätigung.`;row.append(info);}
    if(protocol){const details=document.createElement('span');details.dataset.pcmReceive=JSON.stringify(protocol);details.dataset.pcmPeer=p.member.name;details.textContent=` · Echtzeit-PCM (${p.audioPolicy?.mode==='reliable-test'?'Entwicklungsprüfung: zuverlässiger ungeordneter Kanal':p.audioPolicy?.mode==='no-retry'?'keine Wiederholungsversuche':'Sende-Frist '+(p.audioPolicy?.lifetime??'?')+' ms'}) · ${protocol.originalPackets??0} gültige Originalpakete am Kanal angekommen · ${protocol.interruptedSources?.length??0} Quellen mit jüngsten Paketlücken · ${protocol.stalledSources?.length??0} Quellen ohne frischen Musikempfang trotz Aufnahmefortschritt · ${protocol.sourceStale??0} durch Quellenfortschritt überholte Pakete / ${Math.round(protocol.sourceStaleMs??0)} ms verworfen · ${protocol.blocked} Startpakete verworfen · ${protocol.late} verspätete/doppelte Pakete · ${protocol.wrongRevision} Pakete alter/inaktiver Quellen · ${protocol.gaps} fehlende Sequenzpakete · ${protocol.reordered??0} Pakete im 8-ms-Fenster sortiert · ${protocol.reorderExpired??0} abgelaufene Sortierfenster · ${protocol.reorderPressure??0} vorzeitig wegen Speichergrenze freigegeben · ${protocol.reorderStale??0} überalterte Sortierpakete / ${Math.round(protocol.reorderStaleMs??0)} ms verworfen`;row.append(details);}
    if(p.videoSendStats?.length){const video=document.createElement('span');video.dataset.videoSend=JSON.stringify(p.videoSendStats);video.textContent=' · '+videoSendLabel(p.videoSendStats);row.append(video);}
    if(p.speechCodecs?.length){const voice=document.createElement('span');voice.textContent=` · Sprachpfad empfangen: ${p.speechCodecs.join(', ')}, ${p.speechPackets??'nicht verfügbar'} RTP-Pakete`;row.append(voice);} if(testMode&&(p.videoStage||p.controlError||p.videoParameterOutcome)){const debug=document.createElement('span');debug.textContent=` · Videodiagnose: ${p.videoStage??''} ${p.videoParameterOutcome??''}, Beschreibungen gesendet ${p.videoSent.size}, empfangen ${p.videoState.sources.size} ${p.controlError??''}${preferredTestVideoCodec?' · Testcodec '+JSON.stringify(p.codecPreference??null):''}`;row.append(debug);} return row; }));
}
function showMetrics() {
  if (metricsTimer) return;
  metricsTimer = setTimeout(() => {
    metricsTimer = null;refreshMediaStatus();updateSpeechQualityRows();
    const details=$('metrics')?.closest?.('details'),open=testMode||new URLSearchParams(location.search).get('audio-report')==='1'||!details||details.open;
    if(!open&&performance.now()-metricsRenderedAt<2000)return;
    renderMetricsNow();
  }, 200);
}
document.querySelector('details.connection-diagnostics')?.addEventListener('toggle',event=>{if(event.currentTarget?.open)renderMetricsNow();});
let lobbyAudio=null,lobbySelectionSerial=0,lobbyRoute=null,lobbyInputIds=[];
function stopBrowserLobby(){
 lobbySelectionSerial++;
 lobbyRoute=null;lobbyInputIds=[];
 lobbyAudio?.close();lobbyAudio=null;
}
function browserLobbyInputs(ids){
 const rows=[];
 // An entry is a participant, or one device of a participant ("person|device").
 const wants=(person,device)=>ids.includes(person)||ids.includes(person+'|'+device);
 if(session){
  for(const source of sources.values()){
   const node=source.graph?.recordingNode??source.graph?.guard;
   if(node&&!source.program&&!source.unavailable&&wants(session.id,source.id))rows.push({key:'self:'+source.id,node,gain:source.muted?0:1});
  }
 }
 for(const [id,peer]of peers){
  if(peer.removing)continue;
  for(const source of remoteMix.sources(id)){
   if(source.unavailable||!wants(id,source.id))continue;
   const key=id+':'+source.id;
   if(source.mode==='lossless'){
    const node=players.get(key)?.node;
    if(node)rows.push({key,node,gain:source.muted?0:1});
    continue;
   }
   const entry=[...peer.speechViews.values()].find(row=>row.stream===source.stream);
   if(!entry)continue;
   const gain=source.muted?0:nativeSenderGain(source,entry);
   if(entry.inputNode)rows.push({key,node:entry.inputNode,gain});
   else{
    const stream=entry.view.element.srcObject;
    if(stream?.getAudioTracks().some(track=>track.readyState==='live'))rows.push({key,stream,gain});
   }
  }
 }
 return rows;
}
function lobbyParticipants(){
 const device=({id,name})=>({id:String(id).slice(0,100),name:String(name||'Audiogerät').slice(0,100)});
 return[{id:session.id,name:session.name,sources:[...sources.values()].filter(source=>!source.program&&!source.unavailable).slice(0,8).map(device)},
  ...[...peers.values()].slice(0,7).map(p=>({id:p.member.id,name:p.member.name,sources:remoteMix.sources(p.id).filter(source=>!source.unavailable).slice(0,8).map(device)}))];
}
native?.onBrowserLobbySelection?.(({ids,route})=>{
 globalThis.connectSessionLog?.event('browser-mic',{active:!!route,count:ids.length});
 if(!route||closed||session?.role!=='host'){stopBrowserLobby();return;}
 if(route===lobbyRoute){lobbyInputIds=ids;lobbyAudio?.update();return;}
 stopBrowserLobby();
 lobbyRoute=route;lobbyInputIds=ids;
 const serial=lobbySelectionSerial;
 const fail=error=>{
  if(serial!==lobbySelectionSerial||closed)return;
  stopBrowserLobby();
  native.browserLobbyFailed(route);
  reportError(error);
 };
 void audioContext().then(context=>{
  if(serial!==lobbySelectionSerial||closed||session?.role!=='host')return;
  lobbyAudio=openBrowserLobbyAudio({context,route,entries:()=>browserLobbyInputs(lobbyInputIds),send:value=>native.browserLobbyFrame(value),onError:fail});
 }).catch(fail);
});
function renderParticipants() {
  if(session?.role==='host'&&!closed)void native?.browserLobbyParticipants?.(lobbyParticipants()).catch(reportError);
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
// Normal rollout and trusted packaged support are independent of local QA switches.
const nativeRtpReceiveEnabled=normalNativeAudio||endpointConfig.NATIVE_AUDIO_PROTOCOL===1||testMode&&new URLSearchParams(location.search).get('native-rtp')==='1';
const nativeDirectReceiveEnabled=nativeRtpReceiveEnabled&&location.origin==='http://127.0.0.1:64779'&&new URLSearchParams(location.search).get('native-direct')==='1'&&new URLSearchParams(location.search).get('native-direct-disabled')!=='1';
const nativeDesktopReceiveEnabled=normalNativeAudio||nativeRtpReceiveEnabled&&!!native&&new URLSearchParams(location.search).get('native-receive')==='1';
const nativeNetworkEnabled=normalNativeAudio||nativeRtpReceiveEnabled&&!!native&&new URLSearchParams(location.search).get('native-network')==='1';
const nativeNetworkConfiguration=()=>{if(!nativeNetworkEnabled)return null;if(!config)throw Error('Raumverbindung ist noch nicht bereit.');if(config.iceExpiresAt!==undefined&&config.iceExpiresAt<=Date.now())throw Error('Aktuelle Raumverbindung fehlt.');return{iceServers:config.iceServers??[],iceTransportPolicy:config.iceTransportPolicy??'all'};};
const nativeSendEnabled=normalNativeAudio||nativeRtpReceiveEnabled&&testMode&&!!native;
const nativeSourceEligible=source=>nativeRtpReceiveEnabled&&nativeSendEnabled&&!!native&&!closed&&sources.get(source.id)===source&&!source.unavailable&&mode==='opus'&&guestPolicy.state.audioPriority===true&&!autoLevelEnabled(guestPolicy.state,mode);
const nativePeerCurrent=peer=>peers.get(peer.id)===peer&&!peer.removing;
const nativeSourceRoutes=new NativeSourceRoutes({currentSource:nativeSourceEligible,currentPeer:nativePeerCurrent});
const nativeOpusSend=new NativeOpusSender({timeoutMs:normalNativeAudio?30000:12000,networkForPeer:nativeNetworkConfiguration,onDiagnostic:value=>audioTimeline.event({kind:'native-audio',reason:value.phase,id:value.peer?.id}),bridge:native??{},currentSource:nativeSourceEligible,currentPeer:nativePeerCurrent,
 send:(peer,payload)=>connection?.send({type:'signal',to:peer.id,payload})===true,
 onRoute:(source,peer,value)=>{if(nativeSourceRoutes.update(peer,source,value))announceSources();},
 onError:error=>{if(session?.role==='host')reportError(error);}
});
if(nativeRtpReceiveEnabled)native?.onNativeAudio(value=>{if(['fault','peer-fault'].includes(value.type))void nativeOpusSend.handle(value).catch(reportError);});
// Called only by the source owner after native capture/DSP ownership is established.
// This entry does not open or duplicate a device; capture handoff is still gated.
async function attachNativeAudioSession(source,ownedSession){
 if(!nativeSourceEligible(source))throw Error('Native Audioübernahme ist noch nicht freigegeben.');
 nativeOpusSend.attach(source,ownedSession);source.nativeRtpSession=ownedSession;
 await Promise.all([...peers.values()].filter(peer=>nativePeerCurrent(peer)&&peer.nativeOpusSupported).map(peer=>nativeOpusSend.connect(source,peer)));
}

const nativeSourceOwner=new NativeSourceOwner({sender:nativeOpusSend,
 current:source=>!closed&&sources.get(source.id)===source&&!source.unavailable,
 eligible:nativeSourceEligible,sessionFor:source=>nativeInputFor(source.stream)?.nativeRtpSession??null,
 attach:attachNativeAudioSession,forget:source=>nativeSourceRoutes.forgetSource(source),
 mute:(ownedSession,muted)=>native.nativeAudioMute(ownedSession.id,muted),onError:error=>{if(session?.role==='host')reportError(error);}
});
const nativeCaptureProfile=new NativeCaptureProfile({enabled:()=>nativeRtpReceiveEnabled&&nativeSendEnabled&&!!native&&!closed,sources,
 wanted:source=>{const id=nativeCaptureDevice(source,nativeInputFor(source.stream),nativeAudioInputs),device=nativeAudioInputs.catalog.get(nativeAudioInputs.aliases.get(id)??id);return nativeSourceEligible(source)&&(source.selectedChannel!==null&&source.selectedChannel!==undefined||normalNativeAudio&&device?.channels<=2)&&device?.sampleRate===48000&&nativeAudioInputs.handles(id);},
 sessionFor:source=>nativeInputFor(source.stream)?.nativeRtpSession??null,
 replace:(source,wanted,current)=>sourceSwitch.replace(source.id,async()=>{
  if(!current())throw captureEnded();const captured=await acquireAudioSource(nativeCaptureDevice(source,nativeInputFor(source.stream),nativeAudioInputs),source.selectedChannel??null);
  const assert=()=>{if(!nativeCaptureProfile.transitionCurrent(source,captured,wanted,current)||!!nativeInputFor(captured.stream)?.nativeRtpSession!==wanted)throw captureEnded();};
  try{assert();return{...captured,assertAllowed:assert};}catch(error){releaseAudioSource(captured);throw error;}
 }),onError:error=>{if(session?.role==='host')reportError(error);}
});

if(location.origin==='http://127.0.0.1:64779'&&nativeRtpReceiveEnabled)globalThis.__qaNativeCaptureState=()=>[...sources.values()].map(source=>({selectedChannel:source.selectedChannel,sourceEligible:nativeSourceEligible(source),wanted:nativeCaptureProfile.wanted(source),nativeSession:!!nativeInputFor(source.stream)?.nativeRtpSession,pending:sourceSwitch.pending.has(source.id),profileFailed:nativeCaptureProfile.failed.get(source)??null,profilePending:!!nativeCaptureProfile.pending,catalogSize:nativeAudioInputs.catalog.size}));
let nativeOutputDevices=[],nativeOutputRefresh=0;
const nativeNoticeOutput=new NativeNotificationOutput({bridge:native,enabled:()=>qaNativeMirrorRequested&&audio.qaNativeMirrorOnly,output:async()=>{
 await refreshNativeOutputDevices();
 return resolveNativeOutputPlan(audio,nativeOutputDevices,()=>navigator.mediaDevices.enumerateDevices());
}});
async function refreshNativeOutputDevices(){
 if(!nativeDesktopReceiveEnabled||typeof native?.nativeAudioOutputList!=='function')return;
 const serial=++nativeOutputRefresh;
 try{const list=await native.nativeAudioOutputList();if(serial===nativeOutputRefresh)nativeOutputDevices=Array.isArray(list)?list:[];}catch{if(serial===nativeOutputRefresh)nativeOutputDevices=[];}
 if(serial===nativeOutputRefresh)for(const peer of peers.values())for(const source of remoteMix.sources(peer.id))if(source.mode==='speech')applyRemoteMix(peer,source.id);
}
const nativeRoomOutput=new NativeRoomOutput({current:()=>!closed&&!!context&&audio.ready,releaseHints:()=>nativeNoticeOutput.release(),setMirror:value=>audio.setNativeMirrorOnly(value),quietNative:async()=>{
 await nativeOpusReceive.settleRetired();
 for(const e of nativeOpusReceive.entries.values())if(e.backend==='native'&&e.input?.lastMixAck?.outputEnabled===true){const ack=await e.input.setMix({gain:1,muted:false,outputEnabled:false});if(ack?.applied!==true)throw Error('Native Ausgabe wurde nicht stumm bestätigt.');}
}});
function needsBrowserRoomOutput(){
 if(programAudioNeedsMix(sources.values()))return true;
 const nativeEntries=[...nativeOpusReceive.entries.values()].filter(e=>e.backend==='native');
 for(const peer of peers.values())for(const source of remoteMix.sources(peer.id))if(!source.unavailable&&(source.mode==='lossless'||!nativeEntries.some(e=>e.peer===peer&&(e.source===source.stream||e.source===source.nativeStream))))return true;
 return false;
}
function syncBrowserRoomOutput(){
 if(!nativeMirrorRequested||!audio.qaNativeMirrorOnly||!needsBrowserRoomOutput())return Promise.resolve(false);
 return nativeRoomOutput.browser(()=>audio.qaNativeMirrorOnly&&needsBrowserRoomOutput()).catch(error=>{if(!closed&&session?.role==='host')reportError(error);return false;});
}
const programPlayback=new ProgramPlaybackState({current:source=>!closed&&sources.get(source.id)===source&&!source.unavailable&&source.stream.getAudioTracks()[0]?.readyState==='live',prepare:()=>refreshProgramPlayback(),publish:(source,enabled)=>publishSource(source.id,mode==='lossless'&&enabled),changed:()=>renderSources()});
function setProgramSourceMuted(source,muted){return programPlayback.set(source,{muted});}

async function refreshProgramPlayback(){
 if(closed)return;
 if(nativeMirrorRequested&&needsBrowserRoomOutput()){
  const applied=await nativeRoomOutput.browser(()=>!closed&&needsBrowserRoomOutput());
  if(applied!==true)throw Error('Browser-Tonausgabe konnte nicht aktiviert werden.');
 }
 const results=await Promise.all([...peers.values()].flatMap(peer=>remoteMix.sources(peer.id).map(source=>applyRemoteMix(peer,source.id))));
 if(results.some(value=>value===false))throw Error('Schülerwiedergabe konnte nicht auf die gemeinsame Tonausgabe umgeschaltet werden.');
}



const nativeOpusReceive=new NativeOpusReceiver({nativeStartupMs:normalNativeAudio?30000:10000,onDiagnostic:value=>audioTimeline.event({kind:'native-audio',reason:value.phase,id:value.peer?.id}),
 // Incoming offers are authenticated against the remote source catalog. This
 // participant's capture override must not change another sender's transport.
 directEligible:()=>nativeDirectReceiveEnabled&&guestPolicy.state.audioPriority===true,
 openDirect:async options=>{await audioContext();const{openDirectOpusInput}=await import('/qa-short-opus/short-opus-app-input.mjs');return openDirectOpusInput({...options,context,configuration:{iceServers:config?.iceServers??[],iceTransportPolicy:config?.iceTransportPolicy??'all'}});},
 nativeEligible:()=>nativeDesktopReceiveEnabled&&guestPolicy.state.audioPriority===true&&[...nativeOpusReceive.entries.values()].filter(e=>e.backend==='native').length<1,
 openNative:async options=>{
  options.onStage?.('CONTEXT');
  if(nativeMirrorRequested&&(!context||!audio.ready))await audioContext();
  options.onStage?.('OUTPUT_CATALOG');await refreshNativeOutputDevices();
  options.onStage?.('OUTPUT_PLAN');const output=await resolveNativeOutputPlan(audio,nativeOutputDevices,()=>navigator.mediaDevices.enumerateDevices());
  if(normalNativeAudio&&!output)throw Error('Gewählter Audioausgang ist nicht nativ verfügbar.');
  const open=()=>{options.onStage?.('INPUT');return openNativeReceiveInput({...options,bridge:native,network:nativeNetworkConfiguration(),qaExtendedReserve:!normalNativeAudio&&nativeRtpReceiveEnabled,...(output?{outputDeviceId:output.id,outputChannel:output.selection}:{})});};
  options.onStage?.('OUTPUT_OWNERSHIP');return nativeMirrorRequested?(options.recovering||programAudioNeedsMix(sources.values())?nativeRoomOutput.warmNative(open):nativeRoomOutput.native(open)):open();
 },
 current:peer=>nativeRtpReceiveEnabled&&!closed&&peers.get(peer.id)===peer&&!peer.removing,
 sourceFor:(peer,stream)=>nativeCatalogSource(remoteMix.sources(peer.id),stream),
 configuration:()=>({iceServers:config?.iceServers??[],iceTransportPolicy:config?.iceTransportPolicy??'all'}),
 send:(peer,payload)=>peers.get(peer.id)===peer&&!peer.removing&&connection?.send({type:'signal',to:peer.id,payload})===true,
 mount:({peer,source,track,pc,stream,receiveInput,inputNode,inputContext})=>{
  const id='native:'+source,key='remote-native-'+peer.id+'-'+source,view=video(stream??new MediaStream([track]),key,peer.member.name,true),entry={stream:source,view,transceiver:pc?.getTransceivers().find(t=>t.receiver.track===track),native:true,...(inputNode?{inputNode,inputContext}:{} )};
  if(receiveInput&&!inputNode){
   entry.receiveInput=receiveInput;entry.receivePlayback=new NativeReceivePlayback({input:receiveInput,...(nativeMirrorRequested?{prepareNative:()=>nativeRoomOutput.native(async()=>{}),prepareBrowser:()=>nativeRoomOutput.browser(()=>true)}:{}),current:()=>!closed&&peers.get(peer.id)===peer&&peer.speechViews.get(id)===entry,browserValid:value=>!value.enabled||(!!context&&audio.running&&view.card.audioGraph?.context===context&&view.card.audioGraph?.stream===view.element.srcObject),browserGain:value=>{
    const graph=view.card.audioGraph??=new SpeechOutput();view.element.muted=true;
    if(value===0){graph.silence();return;}if(context&&audio.running)graph.set(context,view.element.srcObject,audio.destination,value);else graph.silence();
   },onError:error=>{if(session?.role==='host')reportError(error);}});
  }
  peer.speechViews.set(id,entry);for(const audioSource of remoteMix.sources(peer.id))applyRemoteMix(peer,audioSource.id);
  return()=>{entry.receivePlayback?.close();if(peer.speechViews.get(id)===entry){disposeMedia(key);peer.speechViews.delete(id);}};
 },onError:error=>{if(session?.role==='host')reportError(error);}
});
async function playNativeNotification(notification){
 if(!nativeMirrorRequested||!audio.qaNativeMirrorOnly)return false;
 if(audio.outputMuted)return true;
 await nativeRoomOutput.settled();if(!audio.qaNativeMirrorOnly)return false;
 let ack;const deadline=performance.now()+8000;
 for(;;){
  const nativeEntries=[...nativeOpusReceive.entries.values()].filter(e=>e.backend==='native');
  const entries=nativeEntries.filter(e=>e.mounted&&e.readySent&&e.input?.notifications===true&&e.input.lastMixAck?.outputEnabled===true);
  if(entries.length>1)throw Error('Nativer Hinweiston ist nicht eindeutig zugeordnet.');
  if(entries.length){ack=await entries[0].input.notify(notification);break;}
  if(!nativeEntries.length){if(normalNativeAudio){await nativeRoomOutput.browser(()=>true);return false;}if(nativeNoticeOutput.releasing)await nativeNoticeOutput.releasing;ack=await nativeNoticeOutput.notify(notification);break;}
  if(closed||performance.now()>=deadline)throw Error('Nativer Hinweisausgang startet nicht.');
  await new Promise(resolve=>setTimeout(resolve,25));
 }
 if(ack?.applied!==true||ack.notification!==notification)throw Error('Nativer Hinweiston wurde nicht bestätigt.');
 const receipts=window.__qaNativeNotificationReceipts??=[];receipts.push({notification:ack.notification,played:ack.played,firstFrame:ack.firstFrame});if(receipts.length>16)receipts.shift();
 return true;
}
function nativeTransportSnapshot(){
 const outputContext=audio.primaryRoute?.context??audio.context;
 const browserOutput=outputContext?{
  route:audio.primaryRoute?.element?'media-element':audio.primaryRoute?.context?'bridged-context':'context',
  ...(outputContext.sinkId?.type==='none'?{sinkType:'none'}:{}),
  baseLatency:outputContext.baseLatency,outputLatency:outputContext.outputLatency
 }:null;
 return nativeTransportMeasurements({browserOutput,networkEnabled:nativeNetworkEnabled,retiredReceivers:nativeOpusReceive.terminalReceipts,...(nativeOpusReceive.failures.length?{receiveFailures:nativeOpusReceive.failures}:{}),enabled:nativeRtpReceiveEnabled,desktopReceive:nativeDesktopReceiveEnabled,mode,audioPriority:guestPolicy.state.audioPriority===true,autoLeveler:autoLevelEnabled(guestPolicy.state,mode),senders:[...nativeOpusSend.sources.values()].map(e=>({channels:e.session.expectedFormat.channels,targets:[...e.targets.values()].map(t=>({phase:t.phase,closed:t.closed}))})),receivers:[...nativeOpusReceive.entries.values()].map(e=>({backend:e.backend,mounted:e.mounted,ready:e.readySent,browserPlayout:e.browserPlayout,...(e.pc?{browserState:{connection:e.pc.connectionState,ice:e.pc.iceConnectionState,gathering:e.pc.iceGatheringState}}:{}),...(e.input?.notifications===true?{notifications:true}:{}),...(e.input?.output?{output:e.input.output}:{}),...(e.input?.outputHardware?{outputHardware:e.input.outputHardware}:{}),...(e.input?.lastReceiveStats?{outputCallbacks:e.input.lastReceiveStats}:{}),...(e.input?.lastMixAck?{playbackAck:e.input.lastMixAck}:{}),...(e.route?{route:e.route}:{})})),pendingOffers:nativeOpusReceive.pending.size});}
const opusSourceRepair=new OpusSourceRepair({current:p=>!closed&&peers.get(p.id)===p&&!p.removing,sourceForStream:stream=>{const matches=[...sources.values()].filter(s=>s.speechStream?.id===stream);return matches.length===1?matches[0]:null;}});
const opusRecovery=new OpusRecoveryCoordinator({current:p=>!closed&&peers.get(p.id)===p&&!p.removing,active:()=>!!session&&!closed&&document.visibilityState==='visible'&&context?.state==='running',localSources:()=>mode==='lossless'&&![...peers.values()].some(peer=>typeof linkOpus==='function'&&linkOpus(peer))?[]:[...sources.values()],remoteSources:p=>remoteMix.sources(p.id),mounts:p=>[...(p.speechMounts?.values()??[])].map(m=>({...m,transceiver:p.speechViews?.get(m.track.id)?.transceiver})),request:(p,stream)=>sendAudioControl(p,JSON.stringify({type:'opus-repair-v1',stream}),true)});

function announceSources(){
 if(closed)return;
 if(nativeRtpReceiveEnabled)void nativeSourceOwner.sync(sources.values());
 const serial=++catalogSerial;
 for(const peer of peers.values()){const catalog=sourceCatalog(serial,[...sources.values()].map(source=>nativeSourceRoutes.decorate(peer,source,{id:source.id,name:source.name.slice(0,64).replace(/[\u0000-\u001f\u007f]/g,''),gainDb:source.gainDb,muted:source.muted||source.programPaused===true||!!source.unavailable,unavailable:!!source.unavailable,mode:typeof linkCatalogMode==='function'?linkCatalogMode(peer):(typeof linkAudioMode==='function'?linkAudioMode(peer):mode)==='lossless'?'lossless':'speech',stream:source.speechStream?.id??'',...(source.program===true?{program:true}:{}),...(source.inputOverload===true&&!source.program&&!source.muted&&!source.unavailable?{inputOverload:true}:{})})));sendAudioControl(peer,JSON.stringify(catalog));}
}
function applyRemoteMix(peer,id){
 if(nativeMirrorRequested)void syncBrowserRoomOutput();
 const gain=remoteMix.gain(peer.id,id),player=players.get(peer.id+':'+id);
 // During a handover (link-handover.js) both ways run; only the one the catalog names is heard.
 const both=peer.pcm?.peerWire?.includes?.('opus')===true,named=both?remoteMix.sources(peer.id).find(source=>source.id===id)?.mode:null,hdGain=named==='speech'?0:gain,rtpGain=named==='lossless'?0:gain;
 if(player){if(player.gain.gain.setTargetAtTime)player.gain.gain.setTargetAtTime(hdGain,context.currentTime,.01);else player.gain.gain.value=hdGain;}
 for(const entry of peer.speechViews?.values()??[]){const source=remoteMix.sources(peer.id).find(source=>source.stream===entry.stream);
  if(!source){entry.view.element.muted=true;if(entry.receivePlayback)void entry.receivePlayback.update({nativeOutput:false,enabled:false,gain:0});entry.view.card.audioGraph?.dispose();continue;}entry.view.label.textContent=peer.member.name+' · '+source.name+' · Sprache';entry.view.element.controls=false;
  if(source.id===id&&entry.receivePlayback){
   const nativeOutput=!programAudioNeedsMix(sources.values())&&(!entry.receiveInput?.output||nativeOutputOwnsRoomSum(peers.values(),remoteMix))&&nativeSpeakerOutputSelected({ids:audio.outputPlan().ids,catalog:audio.outputCatalog??[],channels:audio.outputChannels??{},...(entry.receiveInput?.output?{boundOutput:entry.receiveInput.output,nativeCatalog:nativeOutputDevices}:{})});
   const pending=entry.receivePlayback.update({nativeOutput,enabled:!audio.outputMuted,gain:gain*nativeSenderGain(source,entry)});
   return Promise.resolve(pending).then(applied=>{
    if(applied!==false)return applied;
    // A mode/catalog change can retire this stream while a valid device choice
    // waits for its acknowledgement. Obsolete playback is not failed hardware.
    if(entry.receivePlayback.closed||![...peer.speechViews.values()].includes(entry))return;
    const active=remoteMix.sources(peer.id).some(value=>value.id===id&&!value.unavailable&&value.stream===entry.stream);
    return active?false:undefined;
   });
  }
  if(source.id===id){entry.view.element.muted=true;const graph=entry.view.card.audioGraph??=new SpeechOutput();if(context&&audio.running)try{if(entry.inputNode){if(entry.inputContext!==context)throw Error('Direkte Audioquelle benötigt einen neuen Audiokontext.');graph.setNode(context,entry.inputNode,audio.destination,rtpGain*nativeSenderGain(source,entry));}else graph.set(context,entry.view.element.srcObject,audio.destination,rtpGain*nativeSenderGain(source,entry));}catch(error){audioOutput?.fail(error);}}
 }
}
function acceptSourceCatalog(peer,value){
 if(peers.get(peer.id)!==peer||peer.removing)return false;
 const known=new Set(remoteMix.sources(peer.id).map(source=>source.stream)),previous=new Set(remoteMix.sources(peer.id).filter(source=>source.mode==='speech'&&!source.unavailable).map(source=>source.stream));
 const away=new Map(remoteMix.sources(peer.id).map(source=>[source.id,!!source.unavailable]));
 const overloadedBefore=new Map(remoteMix.sources(peer.id).map(source=>[source.id,source.inputOverload===true]));
 if(!remoteMix.update(peer.id,value))return false;nativeOpusReceive.reconcile(peer);
 // Log only: a participant's microphone went away or came back (no device or source name).
 if(globalThis.connectSessionLog?.supported)for(const source of remoteMix.sources(peer.id)){
  if(!!source.unavailable!==(away.get(source.id)??false))globalThis.connectSessionLog.event('peer-source',{slot:audioTimeline.slot(peer.id),what:source.program?'browser':'mikrofon',state:source.unavailable?'unavailable':'back',mode:source.mode});
  if((source.inputOverload===true)!==(overloadedBefore.get(source.id)??false))globalThis.connectSessionLog.event('input-overload',{slot:audioTimeline.slot(peer.id),what:source.program?'browser':'mikrofon',state:source.inputOverload?'on':'off'});
 }
void syncBrowserRoomOutput();
 // A source that is only unavailable keeps its mount: a microphone that iOS interrupted comes back on the
 // same sender, so no new track event follows (10.12.2026, 15:42: silent for 21 s). retiredSpeechStreams blocks it meanwhile.
 // The muted flag does not count: Chrome kept it set on tracks whose packets were arriving and playing (qa/local/mic-restart.mjs).
 const all=new Set(remoteMix.sources(peer.id).flatMap(source=>[source.stream,source.nativeStream,source.fallbackStream].filter(Boolean))),retained=new Set(remoteMix.sources(peer.id).filter(source=>source.mode==='speech'&&!source.unavailable).flatMap(source=>[source.stream,source.nativeStream,source.fallbackStream].filter(Boolean))),current=new Set(remoteMix.sources(peer.id).filter(source=>source.mode==='speech'&&!source.unavailable).map(source=>source.stream));peer.retiredSpeechStreams??=new Set();
 for(const stream of retained)peer.retiredSpeechStreams.delete(stream);
 for(const stream of previous)if(!retained.has(stream))peer.retiredSpeechStreams.add(stream);
 while(peer.retiredSpeechStreams.size>128)peer.retiredSpeechStreams.delete(peer.retiredSpeechStreams.values().next().value);
 for(const [id,entry]of peer.speechViews)if(!retained.has(entry.stream)){disposeMedia(entry.view.card.id);peer.speechViews.delete(id);peer.speechMetrics?.forget(id);}
 for(const [id,entry]of peer.speechMounts??[]){if(known.has(entry.stream)&&!all.has(entry.stream))peer.speechMounts.delete(id);else if(current.has(entry.stream)&&!peer.speechViews.has(id)&&entry.track.readyState!=='ended')entry.mount();}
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
  const status=document.createElement('p');status.className='muted';status.textContent=(source.mode==='lossless'?'Musik · PCM':'Sprache · komprimiert')+(source.unavailable?' · Gerät beim Sender nicht verfügbar':source.muted?' · vom Sender stummgeschaltet':source.inputOverload?' · Gain am Schüler-Gerät zu hoch':'');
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
    const policy=musicChannelPolicy(channel,{allowNoRetry:noRetry,lifetime,allowReliable:reliableExperiment,acceptLong:true});
    if(!policy){channel.close();notice('Der Browser bestätigt den Echtzeit-Audiokanal nicht. Verbindung nicht freigegeben.','audio');return;}
    peer.audioPolicy=policy;globalThis.connectSessionLog?.event('pcm-channel',{slot:audioTimeline.slot(peer.id),lifetime:policy.lifetime,mode:policy.mode,peerAccepts:peer.member?.pcmLifetime??null});
    const callbacks = {
      open:()=>{if(peer.background)peer.workerStatsAt=performance.now();if(peer.probeSupported){if(peer.background)channelBridge.enableProbe(peer.pcm.id);else peer.probe?.enable();}for(const source of sources.values())if(!source.captureInWorker){const state=mainAudioStates.get(source.id);if(state)peer.pcm.send(JSON.stringify(state));}channelBridge?.setFallbackNeeded([...peers.values()].some(p=>p.pcm&&!p.background),true);audioControlOpened(peer);if(typeof syncPcmHold==='function')try{syncPcmHold(peer);}catch(error){reportError(error);}refreshMediaStatus();renderParticipants();},
      message:data=>{try{if(!peer.probe?.receive(data)){if(typeof data==='string')throw new Error('Audio-Steuerdaten auf falschem Kanal');peer.receiver.receive(data);}} catch (error) { recordIssue('invalid-packet'); reportError(error); } },
      close: () => {if(peers.get(peer.id)!==peer||peer.removing)return;peer.receiver.clear();recordConnection(peer,{kind:'closed',detail:'Audiokanal beendet'});peer.controlRecovery?.closed();},
      stats: value => {if(typeof syncFastLinks==='function')try{syncFastLinks();}catch(error){console.warn('[link-handover]',error?.message??error);}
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
      playerFault: value=>{recordIssue('processor-error');audioOutput?.fail(Error('Audio-Prozessor ausgefallen: '+value.error));notice('Audio-Prozessor ausgefallen: '+value.error,'audio');},
      connection: event=>recordConnection(peer,event),
      packetError: error=>{ recordIssue('invalid-packet'); if(testMode)notice(error); },
      fastBitrate: value=>{ globalThis.connectSessionLog?.event('fast-bitrate',{slot:audioTimeline.slot(peer.id),bitrate:value.bitrate,effectiveBitrate:value.effectiveBitrate,red:value.red,step:value.step,baseBitrate:value.baseBitrate,reason:value.reason,probeRttMs:Number.isFinite(value.probeRttMs)?Math.round(value.probeRttMs):null,probeBaseMs:value.probeBaseMs??null,backlog:value.backlog??0}); },
      fastLoss: value=>{ globalThis.connectSessionLog?.event('fast-loss',{slot:audioTimeline.slot(peer.id),hold:value.hold,holds:value.holds,holdMs:value.holdMs,loss:value.loss??null}); }
    };
    const transferred=channelBridge?.attach(channel,callbacks,{realtime:true});
    peer.background=!!transferred;peer.pcm=transferred;if(transferred)channelBridge.enableRepairSend(transferred.id,repairExperiment&&peer.repairSupported===true);
    if(!transferred){peer.pcmGate=typeof PcmLinkGate==='function'?new PcmLinkGate():null;peer.protocol=new SourceProtocol((data,optional)=>sendAudioControl(peer,data,optional),data=>peer.receiver.receive(data));peer.repairTx??=new RepairTransport();peer.repairTx.setEnabled(repairExperiment&&peer.repairSupported===true);peer.pcm={get readyState(){return channel.readyState;},get bufferedAmount(){return channel.bufferedAmount;},send(data,budget){if(typeof data==='string'){const state=JSON.parse(data);peer.repairTx?.forget(state.source);peer.protocol.publish(peer.pcmGate?peer.pcmGate.state(state):state);}else if(peer.protocol.canSend(data)){try{channel.send(data);peer.sendMetrics.record(data,'accepted');peer.repairTx?.afterSend(data,channel,budget);}catch(error){peer.sendMetrics.record(data,'error');throw error;}}else peer.sendMetrics.record(data,'blocked');},close:()=>channel.close()};}
    channelBridge?.setFallbackNeeded([...peers.values()].some(p=>p.pcm && !p.background),true);
    if(!transferred) {
      peer.probe=new ChannelProbe(data=>{if(channel.readyState==='open')channel.send(data);});
      // Safari 16 already uses arraybuffer and throws on any assignment of binaryType (26.11.2026, iPad 6).
      try{if(channel.binaryType!=='arraybuffer')channel.binaryType='arraybuffer';}catch{} channel.onopen=callbacks.open;
      channel.onmessage=e=>callbacks.message(e.data); channel.onclose=callbacks.close; channel.onerror=event=>callbacks.connection(channelEvent(event));
      if(channel.readyState==='open')callbacks.open();
    }
    for(const data of peer.earlyAudioControl??[])receiveAudioControl(peer,data);peer.earlyAudioControl=[];if(peer.control?.readyState==='open')audioControlOpened(peer);
  } else if (channel.label === 'control-v1') {
    peer.control = channel;
    const current=()=>peers.get(peer.id)===peer&&!peer.removing&&peer.control===channel;
    const announce=()=>{if(!current())return;channel.send(JSON.stringify({type:'capabilities',videoLimit:effectiveVideoLimit(),channelProbe:1,pcmRepair:1,mediaRequests:1,videoRepair:1,opusRecovery:1,mobile:mobileClient,screenShare:!mobileClient&&typeof navigator.mediaDevices.getDisplayMedia==='function',nativeControl:!!native,nativeOpus:nativeRtpReceiveEnabled?2:0,nativeDirectOpus:nativeDirectReceiveEnabled&&typeof AudioDecoder==='function'&&crossOriginIsolated?1:0,nativeDirectOpusChannels:nativeDirectReceiveEnabled&&typeof AudioDecoder==='function'&&crossOriginIsolated?[1,2]:[]}));channel.send(JSON.stringify(controlShare()));remoteControl.resume(peer.id);hqWishes.resend(peer);audioControlOpened(peer);refreshMediaStatus();void refreshVideoSenders(peer);};
    channel.onclose=()=>{
      if(!current())return;
      nativeOpusReceive.remove(peer);if(peer.nativeOpusSupported)void nativeOpusSend.disconnect(peer).catch(reportError);nativeSourceRoutes.remove(peer);peer.nativeOpusSupported=false;peer.nativeDirectOpusSupported=false;
      remoteControl.interrupted(peer.id);peerMediaRequests.disconnected(peer.id);participantControls.disconnected(peer.id);peer.receiver.clear();peer.pcm?.close();
      for(const key of [...players.keys()])if(key.startsWith(peer.id+':'))clearPlayer(key);
      peer.controlRecovery.closed();
    };
    channel.onopen=announce;
    if(channel.readyState==='open') announce();
    channel.onmessage=({data})=>{
      try {
        if(!current()||typeof data!=='string' || data.length>4096) return;
        const value=JSON.parse(data);
        if(value.type==='opus-repair-v1'&&peer.opusRecoverySupported===true){void opusSourceRepair.request(peer,value.stream);}else if(value.type==='opus-counter-v1'){opusRecovery.receive(peer,value);}else if(value.type==='audio-sources')acceptSourceCatalog(peer,value);
        else if(['source-state','source-ack'].includes(value.type))receiveAudioControl(peer,data);
        else if(value.type?.startsWith('control-') && value.type!=='control-share'){if(peer.pc.connectionState==='connected'||value.type==='control-revoke')void remoteControl.receive(peer.member,value).catch(reportError);}
        else if(value.type==='control-share' && typeof value.active==='boolean'){peer.controllable=value.active;peer.controlSource=value.active&&typeof value.source==='string'&&value.source.length<=200?value.source:null;for(const [id,view] of peer.videoViews)enableScreenInput(peer,id,view);renderParticipants();}
        else if(['host-media-request','host-media-result','host-media-cancel'].includes(value.type)){if(value.type!=='host-media-request'||peer.pc.connectionState==='connected')peerMediaRequests.receive(peer,value);}
        else if(value.type==='hd-receive-empty-v1'){if(session?.role==='host'&&peer.member?.role==='guest')hdReceiveReports.receive(peer.id,value);}
        else if(value.type==='sync-receive-v1'){if(typeof readSyncReceive==='function')peer.syncRemote=readSyncReceive(value);}
        else if(value.type==='session-diag-v1'){const diag=typeof readGuestDiagnostics==='function'?readGuestDiagnostics(value):null;if(diag)globalThis.connectSessionLog?.event('guest',{slot:audioTimeline.slot(peer.id),...diag,audio:labelGuestReceive(peer,diag.audio),...(typeof guestReportExtras==='function'?guestReportExtras(peer,value):{})});}
        else if(value.type==='video-source') acceptVideoInfo(peer,value);
        else if(value.type==='video-limit'){if(typeof readVideoLimit==='function'){const limit=readVideoLimit(value.videoLimit);if(limit&&peer.videoLimit!==limit){peer.videoLimit=limit;void refreshVideoSenders(peer);}}}
        else if(value.type==='listen-gain'){if(session?.role==='guest'&&peer.member.role==='host'&&Number.isFinite(value.db)){remoteMix.setPeerOffset(peer.id,Math.max(-60,Math.min(20,value.db)));for(const item of remoteMix.sources(peer.id))applyRemoteMix(peer,item.id);}}
        else if(value.type==='video-hq'){const request=readHqRequest(value);peer.videoHq??=new Set();if(request.active)peer.videoHq.add(request.mid);else peer.videoHq.delete(request.mid);void refreshVideoSenders(peer);}
        else if(value.type==='capabilities') {
          if(typeof session!=='undefined'&&session?.role==='host'&&typeof hostListen!=='undefined'&&hostListen.has(peer.id))sendListenGain(peer);
          if(typeof readVideoLimit==='function'){const limit=readVideoLimit(value.videoLimit);if(peer.videoLimit!==limit){peer.videoLimit=limit;void refreshVideoSenders(peer);}}
          peer.nativeDirectOpusSupported=value.nativeDirectOpus===1;peer.nativeDirectOpusChannels=Array.isArray(value.nativeDirectOpusChannels)?[1,2].filter(c=>value.nativeDirectOpusChannels.includes(c)):[2];const hadNative=peer.nativeOpusSupported;peer.nativeOpusSupported=value.nativeOpus===2;if(peer.nativeOpusSupported){for(const entry of nativeOpusSend.sources.values())if(nativeSourceEligible(entry.source))void Promise.resolve().then(()=>nativeOpusSend.connect(entry.source,peer)).catch(reportError);}else if(hadNative)void nativeOpusSend.disconnect(peer).catch(reportError);peer.opusRecoverySupported=value.opusRecovery===1;peer.mediaRequests=value.mediaRequests===1;peer.videoRepair=value.videoRepair===1;peer.mobile=value.mobile===true;peer.screenShareSupported=value.screenShare===true;peer.nativeControl=value.nativeControl===true;for(const [id,view] of peer.videoViews??[])enableScreenInput(peer,id,view);
          peer.repairSupported=value.pcmRepair===1;peer.repairTx?.setEnabled(repairExperiment&&peer.repairSupported);if(peer.background)channelBridge.enableRepairSend(peer.pcm.id,repairExperiment&&peer.repairSupported);
          if(value.channelProbe!==1)return;peer.probeSupported=true;
          if(peer.pcm?.readyState==='open') { if(peer.background)channelBridge.enableProbe(peer.pcm.id); else peer.probe?.enable(); }
        }
      } catch(error) { if(testMode) {peer.controlError=error.message;showMetrics();} }
    };
  }else{channel.close();if(channel.label==='pcm-v2')notice('Eine Gegenstelle verwendet eine alte Entwicklungsfassung. Bitte alle Clients neu laden.');}
}

function markNegotiation(peer,stage){peer.signalStage=stage;peer.signalSteps??=[];peer.signalSteps.push({stage,at:performance.now(),signaling:peer.pc.signalingState,ice:peer.pc.iceConnectionState});if(peer.signalSteps.length>32)peer.signalSteps.shift();showMetrics();}

function queueOpusPacketOffer(peer){
 peer.chain=peer.chain.then(async()=>{
  if(closed||peers.get(peer.id)!==peer||peer.removing)return;
  if(connection?.state!=='ready')return false;
  if(peer.pc.signalingState!=='stable'){opusPackets.defer(peer);return;}
  const opusPacketMs=opusPackets.preferenceFor?.(peer)??opusPackets.preference;
  try{peer.makingOffer=true;markNegotiation(peer,'audio-packet-description-start');
   if(!await setCompatibleLocalDescription(peer.pc,{opusStereo:true,opusPacketMs,audioRedundancy:true,legacyAudio:typeof legacyAudio!=='undefined'&&legacyAudio,current:()=>!closed&&peers.get(peer.id)===peer&&!peer.removing}))return;
   const sent=signal(peer,{kind:'offer',description:peer.pc.localDescription});markNegotiation(peer,sent?'audio-packet-description-sent':'audio-packet-description-not-sent');
   if(!sent){if(!closed&&peers.get(peer.id)===peer&&!peer.removing&&peer.pc.signalingState==='have-local-offer')await peer.pc.setLocalDescription({type:'rollback'});return false;}
   opusPackets.prepared(peer,opusPacketMs);return true;
  }catch(error){markNegotiation(peer,'audio-packet-description-error');if(!closed&&peers.get(peer.id)===peer&&!peer.removing)reportError(error);return false;}
  finally{peer.makingOffer=false;}
 });return peer.chain;
}

function createPeer(member,link='initial') {
  // A rebuild reuses peer.member: keep what the peer announced last (its page may have changed version).
  if (peers.has(member.id)){const existing=peers.get(member.id);if(existing.member&&existing.member!==member)existing.member.pcmLifetime=member.pcmLifetime;return existing;}
  const pc = new RTCPeerConnection({ bundlePolicy:'max-bundle',iceServers: config.iceServers,iceTransportPolicy:config.iceTransportPolicy??'all' });
  if(qaAudioReceiverEntry)window.dispatchEvent(new CustomEvent('connect-qa-audio-peer',{detail:{pc,read:()=>({context:audio.context,routing:audioRoutingSnapshot(audio,[...sources.values()],mode)}),refresh:async()=>{if(closed||!configLoader)throw Error('Prüfverbindung fehlt.');if(configLoader.retry!==null){configLoader.cancel(configLoader.retry);configLoader.retry=null;}await configLoader.load();return{state:configLoader.state};},sender:{sources:()=>[...sources.values()],peers:()=>[...peers.values()],mode:()=>mode}}}));
  const peer = { id: member.id, member, pc, link, createdAt:Date.now(), joinOrder:++peerJoinSerial, polite: session.id > member.id, makingOffer: false, ignoreOffer: false, signalStage:'created', signalSteps:[], iceSignaled:{}, candidates: [], skipped: 0, peakBuffered: 0, speechViews:new Map(),videoViews:new Map(),videoMounts:new Map(),videoSent:new Map(),videoPolicy:new WeakMap(),chain: Promise.resolve() };
  peer.sendMetrics=new PCMSendMetrics();peer.playoutMetrics=new PlayoutMetrics();peer.speechMetrics=new SpeechMetrics();
  peer.speech=new SpeechSources(pc,()=>(typeof linkAudioMode==='function'?linkAudioMode(peer):mode)!=='lossless'?[...sources.values()].filter(source=>!source.unavailable).map(source=>({id:source.id,stream:source.speechStream})):[]);
  peer.videoState=new RemoteVideoRegistry((id,expected)=>peer.videoMounts.get(id)?.(expected),id=>{const view=peer.videoViews.get(id);if(view)disposeMedia(view.card.id);peer.videoViews.delete(id);});
  peer.videoPlaybackRecovery=new VideoPlaybackRecovery({repair:async target=>{const current=()=>!closed&&peers.get(peer.id)===peer&&!peer.removing&&document.visibilityState==='visible'&&peer.videoState.sources.get(target.mid)?.active===true&&peer.videoState.sources.get(target.mid)?.source===target.source&&peer.pc.getTransceivers().some(value=>value.mid===target.mid&&value.receiver?.track===target.track)&&peer.videoViews.get(target.track.id)?.element===target.video&&!peer.videoViews.get(target.track.id)?.card.hidden;sessionActivity?.record({kind:'media',action:'camera-playback-repair',section:'video',phase:'intent',targetMember:peer.id,sourceReference:target.source});return reconnectVideoPlayback(target.video,target.track,{current});},onRecovered:target=>sessionActivity?.record({kind:'media',action:'camera-playback-repair',section:'video',phase:'confirmed',result:'ready',targetMember:peer.id,sourceReference:target.source})});
  peer.videoRecovery=new VideoReceiveRecovery({repair:async target=>{const event={kind:'media',action:'camera-repair',section:'video',targetMember:peer.id,sourceReference:target.source};sessionActivity?.record({...event,phase:'intent'});try{const result=await peerMediaRequests.request(peer.id,'camera-repair',target);sessionActivity?.record({...event,phase:'observed',result:'pending'});return result;}catch(error){sessionActivity?.record({...event,phase:'failed',error:error.name});throw error;}},onRecovered:target=>sessionActivity?.record({kind:'media',action:'camera-repair',section:'video',phase:'confirmed',result:'ready',targetMember:peer.id,sourceReference:target.source})});
  peer.receiver = new RevisionReceiver(packet => receivePCM(peer, packet), id => clearPlayer(peer.id + ':' + id),8,{onLate:packet=>{const player=players.get(peer.id+':'+packet.source);if(peers.get(peer.id)===peer&&!peer.removing&&!peer.playbackFailed&&audio.running&&player?.rate===packet.rate&&player.channels===packet.channels)player.node.port.postMessage({...packet,fillQueuedGap:true},[packet.samples.buffer]);},onError:error=>{recordIssue('invalid-packet');reportError(error);}});
  peer.receiver.enableRepair(true);
  peers.set(member.id, peer);opusPackets.observe(peer);
  peer.controlRecovery=controlChannelRecovery(()=>!closed&&!peer.removing&&peers.get(peer.id)===peer,()=>peerRecovery.request(peer.id,'channel-closed'));
  pc.ondatachannel = e => {if(peers.get(peer.id)!==peer||peer.removing){e.channel.close();return;}attachChannel(peer,e.channel);};
  if(session.id<member.id)createMusicChannels(pc,channel=>attachChannel(peer,channel),{noRetry,lifetime:pcmLifetimeFor(member,{override:lifetime,noRetry,reliable:reliableExperiment}),reliable:reliableExperiment});
  pc.onicecandidate = e => { if (e.candidate){const candidate=e.candidate.toJSON();countSignaledCandidate(peer.iceSignaled,'local',candidate);signal(peer, { kind: 'candidate', candidate });} };
  pc.onnegotiationneeded = () => {
    // Local offers and incoming descriptions share one RTC operation queue.
    peer.chain = peer.chain.then(async () => {
      if(closed||peers.get(peer.id)!==peer||peer.removing)return;
      // A queued event can outlive the stable state in which it was raised.
      // WebRTC raises another event after the answer if track changes still need negotiation.
      if(pc.signalingState!=='stable'){markNegotiation(peer,'local-offer-deferred');return;}
      // The elected channel initiator starts the first exchange. Initial
      // answerers include/renegotiate their tracks after that offer arrives.
      if(peer.polite&&!pc.remoteDescription){markNegotiation(peer,'initial-offer-deferred');return;}
      try { peer.makingOffer = true; peer.codecPreference=configureVideoCodec(pc,preferredTestVideoCodec);markNegotiation(peer,'local-description-start'); const opusPacketMs=opusPackets.preferenceFor?.(peer)??opusPackets.preference;if(!await setCompatibleLocalDescription(pc,{opusStereo:true,opusPacketMs,audioRedundancy:true,legacyAudio:typeof legacyAudio!=='undefined'&&legacyAudio,current:()=>!closed&&peers.get(peer.id)===peer&&!peer.removing,onRepair:()=>markNegotiation(peer,'local-extmap-repaired')}))return;opusPackets.prepared(peer,opusPacketMs);markNegotiation(peer,'local-description-ready'); const sent=signal(peer, { kind: pc.localDescription.type, description: pc.localDescription });markNegotiation(peer,sent?'local-description-sent':'local-description-not-sent'); void refreshVideoSenders(peer); }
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
      const mount=()=>{if(peers.get(peer.id)!==peer||peer.removing||peer.speechMounts?.get(id)?.mount!==mount||peer.retiredSpeechStreams?.has(e.streams?.[0]?.id)&&!(peer.pcm?.peerWire?.includes?.('opus')&&remoteMix.sources(peer.id).some(source=>source.stream===e.streams?.[0]?.id)))return;let entry=peer.speechViews.get(id);if(!entry){const view=video(new MediaStream([e.track]),key,member.name+' · Sprache',true);view.element.controls=false;entry={stream:e.streams?.[0]?.id??'',view,transceiver:e.transceiver};peer.speechViews.set(id,entry);}entry.trackMuted=false;if(typeof audioJitterTarget==='object')audioJitterTarget.syncPeer(peer,{blitz:typeof guestPolicy==='object'&&guestPolicy.state?.audioPriority===true,metrics:peer.speechMetrics?.snapshot?.()??[]});for(const source of remoteMix.sources(peer.id))applyRemoteMix(peer,source.id);updateSpeechQualityRows();};
      peer.speechMounts??=new Map();peer.speechMounts.set(id,{stream:e.streams?.[0]?.id??'',track:e.track,mount});
      e.track.onunmute=mount;e.track.onmute=()=>{const entry=peer.speechViews.get(id);if(entry){entry.trackMuted=true;updateSpeechQualityRows();}};e.track.onended=()=>{clear();peer.speechMounts.delete(id);};mount();return;
    }
    const mount=expected=>{
      if(!peer.videoViews.has(id)) {
        const view=video(new MediaStream([e.track]),key,member.name,false,member.role==='guest'?member.name:'');
        peer.videoViews.set(id,view);view.element.onloadedmetadata=()=>peer.videoState.refresh(id);view.element.onresize=()=>peer.videoState.refresh(id);
      }
      const view=peer.videoViews.get(id);view.card.dataset.mid=e.transceiver.mid??'pending';view.card.dataset.member=member.id;view.card.dataset.role=member.role;view.card.dataset.joinOrder=String(peer.joinOrder);view.card.dataset.source=expected?.source??'';videoLayout.setStage(guestPolicy.state.stage,session);
      view.label.textContent=member.name+' · '+videoSourceName(expected?.label,expected?.kind,expected?.source);const layout=videoLayout.views.get(key);if(layout?.sourceNameLabel)layout.sourceNameLabel.textContent=view.label.textContent;view.label.title=resolutionLabel(expected,view.element.videoWidth,view.element.videoHeight);enableScreenInput(peer,id,view);
    };
    peer.videoMounts.set(id,mount);peer.videoState.register(id,e.transceiver);
    e.track.onunmute=()=>peer.videoState.refresh(id);e.track.onended=()=>{peer.videoState.remove(id);peer.videoMounts.delete(id);};
  };
  pc.onsignalingstatechange=()=>peer.videoState.refreshAll();
  // The impolite side restarts first; the polite side follows 1.5 s later only if the link is still down.
  const watchIce=()=>{if(peers.get(member.id)===peer&&!peer.removing)iceWatch.update(member.id,pc,iceLinkState(pc),{label:pc.connectionState+'/'+pc.iceConnectionState,lateMs:peer.polite?1500:0});};pc.addEventListener('iceconnectionstatechange',watchIce);
  pc.onconnectionstatechange = () => {
    if(peers.get(member.id)!==peer||peer.removing)return;
    refreshMediaStatus(); if(pc.connectionState==='connected'){peer.connectedAt??=Date.now();void refreshVideoSenders(peer);if(typeof measureStart==='function')measureStart(peer);}
    renderParticipants();
    // A broken link pauses a given screen control; only leaving the call ends it (16.12.2026).
    if (['disconnected','failed','closed'].includes(pc.connectionState))remoteControl.interrupted(member.id);
    // Fresh TURN access: restart at once as before. Old access: fetch it first, then restart through the coordinator,
    // whose 2 s coalescing absorbs the restart the renewal itself already issued.
    if (pc.connectionState === 'failed') freshIceRestart(peer,refreshed=>{if(!refreshed||!iceRestarts.restart(peer))pc.restartIce();});
    watchIce();if(pc.connectionState==='failed')iceWatch.restarted(member.id,pc);
    if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') for (const [key, player] of players) if (key.startsWith(member.id + ':')) player.node.port.postMessage({ reset: true });
  };
  void peer.speech.sync().catch(reportError);
  for (const stream of [cameraStream, screenPaused?null:screenStream,...(extraCameras?.streams()??[]),...(extraScreens?.streams()??[])]) if (stream) for (const track of stream.getTracks()) pc.addTrack(track, stream);
  renderParticipants();if(typeof refreshGroupTier==='function')refreshGroupTier(); return peer;
}
function removePeer(id,reason) {
  iceRestarts.drop(id);iceWatch.drop(id);
  // Log only: why and after how long a participant's link ends. 'gone' = the room service reported the departure: removed (we asked for it in the last 15 s), lost (link was already down) or left.
  const existing=peers.get(id);if(existing)try{globalThis.connectSessionLog?.event('guest-left',{slot:audioTimeline.slot(id),...leftRow(existing,reason==='gone'?(Date.now()-existing.removeAskedAt<15000?'removed':['disconnected','failed'].includes(existing.pc?.connectionState)?'lost':'left'):reason)});}catch{}
  if(existing){nativeOpusReceive.remove(existing);void nativeOpusSend.disconnect(existing).catch(reportError);nativeSourceRoutes.remove(existing);opusPackets.forget(existing);if(typeof audioJitterTarget==='object')audioJitterTarget.forget(existing);existing.removing=true;existing.controlRecovery?.dispose();existing.videoRecovery?.close();existing.videoPlaybackRecovery?.close();}
  // We leave the call: screen control ends. Rebuilt connection, lost room link, rejoin (resync, replaced page): it
  // pauses. The room reports a participant as gone after 15 s without a link or at once on a page reload, so a gone
  // participant ends it only when not back within two minutes (controlLeft).
  if(reason==='session-end')remoteControl.disconnected(id);else if(reason==='gone')controlLeft(id);else remoteControl.interrupted(id);
  peerMediaRequests.disconnected(id);participantControls.disconnected(id);existing?.speech.close();health.forget(id);
  const peer=peers.get(id); packets+=peer?.workerReceived??0; waitingOutput+=peer?.workerWaiting??0; prerollDiscarded+=peer?.workerPreroll??0; if(peer?.background) peer.pcm.close();
  peer?.repairTx?.clear();peer?.protocol?.clear();peer?.probe?.close(); peer?.videoState.clear(); peer?.receiver.clear(); peer?.pc.close(); peers.delete(id);remoteMix.forget(id);renderRemoteSources();
  channelBridge?.setFallbackNeeded([...peers.values()].some(p=>p.pcm && !p.background),true);
  for (const key of [...players.keys()]) if (key.startsWith(id + ':')) clearPlayer(key);
  for (const card of document.querySelectorAll('.video-card')) if (card.id.startsWith('remote-' + id + '-')) disposeMedia(card.id);
  renderParticipants();if(typeof refreshGroupTier==='function')refreshGroupTier();
}
function setSessionEnabled(enabled){for(const element of document.querySelectorAll('#session button,#session input,#session select,#session-tools button,#session-tools input,#session-tools select'))if(element.id!=='leave')element.disabled=!enabled;audioOutput?.refresh();}
const exitState={stage:'idle',at:null,tasks:{}};
function exitStage(stage){exitState.stage=stage;exitState.at=Date.now();}
function exitTask(name,run){exitState.tasks[name]='pending';try{return Promise.resolve(run()).then(value=>{exitState.tasks[name]='fulfilled';return value;},error=>{exitState.tasks[name]='rejected';throw error;});}catch(error){exitState.tasks[name]='rejected';throw error;}}
function endSession() {
  if(ending)return ending;
  ending=(async()=>{
    exitStage('media-ownership');rememberDevices();participantRemoval.cancel();for(const entry of prejoinCameras)entry.stream.getTracks().forEach(track=>track.stop());prejoinCameras=[];for(const capture of entryPreparedAudio?.captures??[])releaseAudioSource(capture);entryPreparedAudio=null;closed=true;if(typeof fastBlitzRaised==='boolean')fastBlitzRaised=false;if(typeof syncFastWayWire==='function')syncFastWayWire();syncAndroidCallAudio();androidPictureInPicture.refresh();iceRestarts.clear();iceWatch.clear();iceFreshness.clear();peerRecovery.clear();opusRecovery.clear();opusSourceRepair.clear();renderRecordingState([]);mediaRecovery.stop();roomChat.reset();chatUnread.reset();const failures=[],attempt=fn=>{try{return fn();}catch(error){failures.push(error);}};
    attempt(()=>callOutputTest.stop());
    attempt(()=>guestVideoControls?.close());attempt(()=>videoControls.close());attempt(()=>peerMediaRequests.close());attempt(()=>participantControls.close());for(const card of participantPlaceholders.values())card.remove();participantPlaceholders.clear();
    const recordingEnd=attempt(()=>exitTask('recording',()=>stopRecording({strict:true})));
    attempt(()=>{waitingMembers=[];waitingUI.reset();joinFailureNotices?.reset();arrivalSound.close();$('waiting-message').hidden=true;});attempt(()=>sessionStorage.removeItem('8020-session'));attempt(()=>setSessionEnabled(false));
    guestSetup.end();closeGuestSetup();callMenus?.close();
    if(nativeRtpReceiveEnabled)await nativeSourceOwner.close();
    stopBrowserLobby();await native?.browserLobbyParticipants?.([]).catch(reportError);
    chatLinks.close();await sharedBrowser?.end().catch(reportError);exitStage('capture-release');const report=mediaScope.end();
    exitStage('connection-release');attempt(()=>remoteMix.clear());attempt(renderRemoteSources);attempt(()=>configLoader?.stop());attempt(()=>connection?.stop());attempt(()=>clearInterval(controlPulse));
    for(const id of [...peers.keys()])attempt(()=>removePeer(id,'session-end'));
    exitStage('source-release');for(const id of [...sources.keys()])attempt(()=>removeSource(id));
    attempt(stopCamera);attempt(()=>screenPreview?.stop());
    exitStage('media-release');const results=await closeMediaTasks([attempt(()=>exitTask('screen',stopScreen)),Promise.resolve(recordingEnd).then(()=>exitTask('audio',()=>audio.close()))],{milliseconds:37000});exitStage('media-closed');
    for(const result of results){if(result.status==='rejected')failures.push(result.reason);else if(Array.isArray(result.value))for(const child of result.value)if(child.status==='rejected')failures.push(child.reason);}
    attempt(()=>channelBridge?.close());context=null;
    cleanupReport={streams:report.streams,tracks:report.tracks,liveTracks:report.liveTracks,errors:report.errors.length+failures.length};
    notice(cleanupReport.liveTracks?'Raumzugang beendet. Lokale Spuren konnten nicht vollständig beendet werden. Bitte diese Seite oder App schließen.':cleanupReport.errors?'Raumzugang beendet. Lokale Aufnahmen gestoppt; Freigabe nicht vollständig bestätigt. Bitte diese Seite oder App schließen.':'Raumzugang beendet. Lokale Aufnahmen wurden beendet. Bitte erneut beitreten.');
    refreshMediaStatus();showMetrics();showAfterCall();return cleanupReport;
  })();return ending;
}
function showAfterCall(){
 if(!closed||!recordingURL&&!recordingSavedToFile&&!roomRecorder.stopping)return false;
 $('after-call-title').textContent=recordingSavedToFile?'Aufnahme':'Aufnahme sichern';$('after-call-note').hidden=recordingSavedToFile||$('record-status').dataset.browserStored==='true';$('session').hidden=true;$('entry').hidden=true;$('host-policy').hidden=true;$('after-call').hidden=false;$('recording-panel').hidden=false;$('record-preview').controls=true;$('record-file').disabled=false;refreshRecordingDownloadAccess();roomRecordingHistory.render();document.body.classList.remove('guest-locked');document.querySelector('header').inert=false;return true;
}
function loadConfiguration() {
  if(closed)return;
  configLoader?.stop();
  configLoader=new RoomConfig({url:serviceURL('/api/config'),onState:state=>{refreshMediaStatus();if(!['loading','refreshing'].includes(state))for(const resolve of configSettled.splice(0))resolve();},onError:reportError,
    onDenied:event=>event?.code===4004?handleSessionEnded(event):endSession(),onReady:(value,{refresh=false}={})=>{if(closed)return;if(qaAudioReceiverEntry)window.dispatchEvent(new CustomEvent('connect-qa-ice-config',{detail:value}));config=value;iceFreshness.note(value);if(refresh){const task=refreshPeerIce(peers.values(),value.iceServers,value.iceTransportPolicy,{current:peer=>!closed&&config===value&&peers.get(peer.id)===peer,onEvent:event=>audioTimeline.event(event),restartPeer:(peer,meta)=>{if(!iceRestarts.restart(peer,meta))peer.pc.restartIce();}});iceConfigurationApplied={value,task};void task.then(result=>{if(!closed&&config===value&&result.failed.length)connection?.restart('Relay credentials updated; peer rebuild required',{preserveMedia:false});}).catch(reportError);}else{connect();void devices().catch(reportError);}}});
  configLoader.start(session);
}
let sessionEndTask;
function handleSessionEnded(event){
 const access=session;if(sessionEndTask&&sessionEndTask.access===access)return sessionEndTask.promise;
 const promise=finishHostEnded({event,role:access?.role,end:endSession,settle:()=>recordingHistoryLifecycle.settle(),safeToNavigate:()=>!recordingURL||recordingSavedToFile||$('record-status').dataset.browserStored==='true',prepareReturn:async()=>{if(native||!recordingURL||recordingSavedToFile)return true;try{return await returnedRecordings.rememberRoom(access.room);}catch{notice('Die Aufnahme bleibt hier zum Speichern geöffnet.');return false;}},home:appHome,base:location.href,navigate:url=>{location.href=url;},prompt:()=>showHostEndedPrompt(document)}).then(({report,returned})=>{if(!returned&&event?.code===4006&&!report.liveTracks&&!report.errors)notice('Der Gastzugang wurde freigegeben. Lokale Aufnahmen wurden beendet.');return report;});
 sessionEndTask={access,promise};return promise;
}
let confirmedRoomMembers=null;
function trackRoomMembers(data){
 const valid=id=>typeof id==='string'&&id.length>0;
 if(data.type==='welcome')confirmedRoomMembers=Array.isArray(data.peers)&&data.peers.every(member=>valid(member?.id))?new Set(data.peers.map(member=>member.id).filter(id=>id!==data.self?.id)):null;
 else if(data.type==='peer-joined'){if(!valid(data.peer?.id))confirmedRoomMembers=null;else if(data.peer.id!==session?.id)confirmedRoomMembers?.add(data.peer.id);}
 else if(data.type==='peer-left'){if(!valid(data.id))confirmedRoomMembers=null;else confirmedRoomMembers?.delete(data.id);}
}
function connect() {
  if(closed)return;
  confirmedRoomMembers=null;
  connection?.stop();
  connection=new SignalingSession({
    url:serviceOrigin.replace(/^http/,'ws')+'/signal',token:()=>session.token,resume:true,// Announced in the signalling hello: which PCM channel policies this client accepts (audio-channels.js).
    hello:typeof pcmLifetimeHello==='function'?pcmLifetimeHello({override:lifetime,noRetry,reliable:reliableExperiment}):{},
    onState:refreshMediaStatus,onError:reportError,
    onDisconnect:(event={})=>{confirmedRoomMembers=null;if(!event.preserveMedia){recordingAccess.disconnect();if(roomRecorder.active)roomRecorder.render();for(const id of [...peers.keys()])removePeer(id,'signal-lost');}refreshMediaStatus();},
    onResumeExpired:()=>{confirmedRoomMembers=null;recordingAccess.disconnect();if(roomRecorder.active)roomRecorder.render();for(const id of [...peers.keys()])removePeer(id,'signal-lost');refreshMediaStatus();},
    onEnded:handleSessionEnded,
    onMessage:data=>{
    trackRoomMembers(data);
    if(data.type==='waiting'){globalThis.connectGuestWaiting=true;typeof roomBranding==='object'&&void roomBranding.apply(data.branding??null);globalThis.connectSessionLog?.event('waiting-room',{kind:'self-waiting'});session.waiting=true;sessionStorage.setItem('8020-session',JSON.stringify(session));$('waiting-message').hidden=true;setSessionEnabled(false);refreshMediaStatus();return;}
    if(data.type==='admitted'||data.type==='welcome'&&session.waiting){session.waiting=false;sessionStorage.setItem('8020-session',JSON.stringify(session));$('waiting-message').hidden=true;connection.stop();loadConfiguration();return;}
    if(data.type==='join-failures'){if(session.role==='host')joinFailureNotices?.update(data.failures);return;}
    if(data.type==='waiting-list'){if(session.role==='host'){const list=data.waiting??[];waitingMembers=list;waitingUI.update(list);callMenus?.refresh();$('show-waiting-room').hidden=!list.length;$('show-waiting-room').textContent='Warteraum öffnen ('+list.length+')';}return;}
    if (data.type === 'welcome') {typeof roomBranding==='object'&&void roomBranding.apply(data.branding??null);
      if(typeof data.locked==='boolean'){$('lock').dataset.locked=String(data.locked);setControlIcon($('lock'),'lock',data.locked?'Raum entsperren':'Raum sperren');$('lock').setAttribute('aria-pressed',String(data.locked));}
      void roomChat.refresh();
      if(data.policy)guestPolicy.update(data.policy);
      session = { ...session, ...data.self };sessionActivity.connected();void recordDiagnosticDevices();if(data.roomInfo?.slug)applyRoomName(data.roomInfo);roomNameEditor.refresh();
      const firstAccess=!mediaScope.active;mediaScope.authorize(session.id);mediaRecovery.begin(session.id);if(firstAccess&&typeof autoOpus==='object'){autoOpus?.reset();hdDegrade.reset();hdDegradeLogged.clear();hdReceiveReports.reset();hdReceiveSender.reset();hdOverload.reset();}if(firstAccess){const access=session,version=guestPolicy.state.version,setup=guestSetup.begin(session,guestPolicy);setSessionEnabled(true);const devicesReady=sessionAudioMode.reconcile().then(()=>queueSelectedDevices()).then(()=>{if(setup)showGuestSetup();}),screensReady=adoptPrejoinScreen();void Promise.allSettled([devicesReady,screensReady]).then(()=>reconcileRestoredStage({policy:guestPolicy,access,version,tracks:[cameraStream,screenStream,...(extraCameras?.streams()??[]),...(extraScreens?.streams()??[])].filter(Boolean).flatMap(stream=>stream.getVideoTracks()).map(track=>({id:screenMemory.trackId(track)})),save:savePolicy,current:()=>closed?null:session,changed:()=>{applyGuestPolicy();for(const peer of peers.values())void refreshVideoSenders(peer);}})).catch(reportError);}
      if(mediaRecovery.snapshot().lastReason)notice('Raumzugang erneut bestätigt. Ton und Bild am Empfang prüfen.');
      reconcilePeerMembership(peers,data.peers,data.resumed===true,{remove:id=>removePeer(id,'resync'),create:createPeer});
      if(Array.isArray(data.peers))remoteControl.members(data.peers.map(peer=>peer?.id),controlLeft);
      opusPackets.resume();
      for(const peer of peers.values())if(['failed','closed'].includes(peer.pc?.connectionState)||peer.control?.readyState==='closed'||peer.pcm?.readyState==='closed')peerRecovery.request(peer.id,'channel-closed');
      refreshMediaStatus();renderParticipants();$('recording-panel').hidden=false;$('record-start').disabled=!may('recording');applyGuestPolicy();guestVideoControls?.refresh();renderRecordingState(data.recordings??[]);void roomRecordingHistory.refresh();void recordingAccess.connect({retained:data.resumed===true&&(data.recordings??[]).some(value=>value.id===session.id)}).catch(error=>{if(roomRecorder.active)$('record-status').textContent='Aufnahme läuft nur lokal: Erneute Aufnahmemeldung fehlgeschlagen. '+error.message;});
    } else if(data.type==='chat-changed')void roomChat.refresh();
    else if(data.type==='chat-typing'){if(data.id!==session?.id)roomChat.typing(data);}
    else if (data.type === 'peer-joined'){const old=peers.get(data.peer.id);if(old&&data.peer.mediaSession&&!sameMediaPage(old,data.peer))removePeer(data.peer.id,'replaced');createPeer(data.peer);}
    else if (data.type === 'peer-left') removePeer(data.id,'gone');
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
      if(data.payload?.kind==='native-opus-v1'){const peer=peers.get(data.from);if(peer)void (['answer','ready','failed'].includes(data.payload.action)?nativeOpusSend.receive(peer,data.payload):nativeOpusReceive.receive(peer,data.payload)).catch(reportError);return;}
      // Other transport namespaces must never mutate the normal video peer.
      if(!['offer','answer','candidate','restart'].includes(data.payload?.kind))return;
      if(data.payload?.kind==='restart'){if(data.payload.scope==='ice-v1')iceRestarts.receive(data.from,data.payload);else peerRecovery.receive(data.from,data.payload);return;}
      const peer = peers.get(data.from);if(!peer)return;if(!peerRecovery.accepts(peer,data.payload)){peer.rejectedSignals??=[];peer.rejectedSignals.push({kind:data.payload?.kind,link:typeof data.payload?.link==='string'?data.payload.link.slice(0,80):'initial'});if(peer.rejectedSignals.length>8)peer.rejectedSignals.shift();markNegotiation(peer,'stale-signal-ignored');return;}
      peer.chain = peer.chain.then(async () => {
        if(peers.get(peer.id)!==peer||peer.removing)return;
        const { pc } = peer, payload = data.payload;
        if (payload.kind === 'offer' || payload.kind === 'answer') {
          const collision = payload.kind === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
          peer.ignoreOffer = !peer.polite && collision; if (peer.ignoreOffer){markNegotiation(peer,'colliding-offer-ignored'); return;}
          // An offer from the other side during an outage is its restart: count it, so this side does not fire one on top.
          if(payload.kind==='offer')iceWatch.restarted(peer.id,pc,'remote');
          markNegotiation(peer,'remote-'+payload.kind+'-start');await pc.setRemoteDescription(typeof legacyAudio!=='undefined'&&legacyAudio?{...payload.description,sdp:legacyAppleAudioDescription(payload.description.sdp)}:payload.description);markNegotiation(peer,'remote-'+payload.kind+'-applied'); void refreshVideoSenders(peer);
          for (const candidate of peer.candidates.splice(0)){markNegotiation(peer,'queued-candidate-start'); await pc.addIceCandidate(candidate);markNegotiation(peer,'queued-candidate-applied');}
          if (payload.kind === 'offer') { peer.codecPreference=configureVideoCodec(pc,preferredTestVideoCodec);markNegotiation(peer,'local-answer-start'); const opusPacketMs=opusPackets.preferenceFor?.(peer)??opusPackets.preference;if(!await setCompatibleLocalDescription(pc,{opusStereo:true,opusPacketMs,audioRedundancy:true,legacyAudio:typeof legacyAudio!=='undefined'&&legacyAudio,current:()=>!closed&&peers.get(peer.id)===peer&&!peer.removing}))return;opusPackets.prepared(peer,opusPacketMs);markNegotiation(peer,'local-answer-ready'); const sent=signal(peer, { kind: 'answer', description: pc.localDescription });markNegotiation(peer,sent?'local-answer-sent':'local-answer-not-sent'); }
        } else if (payload.kind === 'candidate' && !peer.ignoreOffer) {
          countSignaledCandidate(peer.iceSignaled,'remote',payload.candidate);
          if (pc.remoteDescription){markNegotiation(peer,'candidate-start'); await pc.addIceCandidate(payload.candidate);markNegotiation(peer,'candidate-applied');} else {peer.candidates.push(payload.candidate);markNegotiation(peer,'candidate-queued');}
        }
      }).catch(error=>{markNegotiation(peer,'remote-signal-error');if(peers.get(peer.id)===peer&&!peer.removing){const cause=negotiationFailureKind(error);if(cause)audioTimeline.event({id:peer.id,kind:'negotiation-error',reason:cause});if(recoverableNegotiationFailure(error)&&peerRecovery.request(peer.id,'negotiation-failed'))return;reportError(error);}});
    }
    }
  });
  connection.start();
}
async function addSource(deviceId,{authority,captured}={}) {
  let transferred=false;
  try{
   if(!audioAllowed('sources',authority)||!audioAllowed('microphone',authority))throw Error('Mikrofonbedienung vom Gastgeber gesperrt.');
   const ticket=mediaScope.ticket();
   if(sources.size>=8)throw Error('Höchstens acht gleichzeitige Audioquellen.');
   captured??=await acquireAudioSource(deviceId);const stream=captured.stream;
   if(!mediaScope.current(ticket)||!audioAllowed('sources',authority)||!audioAllowed('microphone',authority)||sources.size>=8||!stream.getAudioTracks()[0]||stream.getAudioTracks().some(track=>track.readyState!=='live')||nativeInputFor(stream)?.fault)throw Error('Audioquelle nicht übernommen: Raumzugang, Freigabe oder Quelle hat sich geändert.');
   const actualId=inputSourceKey(stream);
   if(actualId&&[...sources.values()].some(s=>!s.unavailable&&inputSourceKey(s.stream)===actualId))throw Error('Diese Audioquelle ist bereits hinzugefügt.');
   transferred=true;
   return await registerSource(stream,captured.cleanup,{ticket,deviceId,initial:preferredDevices.sources?.find(s=>s.deviceId===deviceId),assertAllowed:()=>{if(!audioAllowed('sources',authority)||!audioAllowed('microphone',authority))throw Error('Audioauswahl wurde inzwischen gesperrt.');}});
  }finally{if(captured&&!transferred)releaseAudioSource(captured);}
}
function releaseAudioSource(captured){captured.cleanup?.();captured.stream.getTracks().forEach(track=>track.stop());}
async function acquireAudioSource(deviceId,channel=preferredDevices.inputChannels?.[deviceId]??null,requestedMode=mode){

 let captured;
 const device=nativeAudioInputs.catalog.get(nativeAudioInputs.aliases.get(deviceId)??deviceId);
 const nativeOpus=nativeRtpReceiveEnabled&&nativeSendEnabled&&requestedMode==='opus'&&guestPolicy.state.audioPriority===true&&!autoLevelEnabled(guestPolicy.state,requestedMode)&&(channel!==null||normalNativeAudio&&device?.channels<=2)&&device?.sampleRate===48000&&nativeAudioInputs.handles(deviceId)&&(await native?.capabilities?.())?.nativeAudioOpus===true;
 await requestMediaStream(async()=>{captured=await captureVerifiedAudioInput(navigator.mediaDevices,deviceId,{audio:deviceConstraints(deviceId,requestedMode),channel:nativeOpus&&channel===null?(device.channels===1?0:'stereo:0'):channel,nativeOpus,...(nativeOpus?{network:nativeNetworkConfiguration()}:{})},{mode:requestedMode,current:()=>!closed});return captured.stream;},{release:()=>releaseAudioSource(captured)});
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
 const select=source.deviceSelect;if(!select)return;const wanted=source.deviceChoice??inputDeviceId(source.stream)??source.deviceId;
 select.replaceChildren();for(const [index,device]of inputDevices.entries()){const option=document.createElement('option');option.value=device.deviceId;option.textContent=device.label||'Audioquelle '+(index+1);select.append(option);}
 if(wanted&&![...select.options].some(option=>option.value===wanted)){const missing=new Option('Ausgewähltes Gerät',wanted);missing.disabled=true;select.append(missing);}if([...select.options].some(option=>option.value===wanted))select.value=wanted;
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
      if(source.captureInWorker || source.graph!==graph || mode!=='lossless' || source.muted || source.program&& !programAudioActive(source) || source.unavailable || sources.get(source.id)!==source)return;
      const delay = Math.max(0, (ctx.currentTime - (data.frame + data.samples.length / data.channels) / data.rate) * 1000);
      maxCaptureDelay = Math.max(maxCaptureDelay, delay); if (delay > 100) lateCaptureBlocks++; showMetrics();
      source.channels = data.channels;const sequence=source.sequence++;
      // Both values use this same AudioContext render clock, including pauses.
      if(delay>80){captureExpiredPackets++;captureExpiredMs+=data.samples.length/data.channels/data.rate*1000;return;}
      const encoded = encodePCM({ ...data, source: source.id, sequence,revision:source.revision });
      for (const p of peers.values()) if (p.pcm?.readyState === 'open') {
        const maxQueue = pcmQueueBudget(sources.values(), data.rate);
        if(p.background) { p.pcm.send(encoded,maxQueue); continue; }
        const packet=p.pcmGate?p.pcmGate.packet(encoded):encoded;if(packet===null)continue;
        p.protocol?.progress(packet);
        p.peakBuffered = Math.max(p.peakBuffered, p.pcm.bufferedAmount);
        if (p.pcm.bufferedAmount > maxQueue) { p.skipped++;p.sendMetrics?.record(packet,'backlog'); recordBacklog(p); continue; }
        p.pcm.send(packet,maxQueue);
      }

  },{echoReference:audio.destination,echoEnabled:!source.program&&mode==='speech',autoLeveler:!source.program&&autoLevelEnabled(guestPolicy.state,mode),onAutoLevelError:error=>reportError(Object.assign(error,{audioDiagnostic:true})),gainDb:source.gainDb??0,channel:source.selectedChannel??null,smallPackets:typeof effectiveSmallPackets==='function'?effectiveSmallPackets():smallPackets,captureTiming,onMeter:data=>{if(source.graph===graph&&sources.get(source.id)===source)updateSourceMeter(source,data);},onIssue:value=>{
    if(sources.get(source.id)!==source||source.unavailable)return;
    recordIssue('native-input-'+value.kind);noteNativeIssue(source,value);
    if(performance.now()-(source.nativeNoticeAt??-Infinity)>10000){source.nativeNoticeAt=performance.now();notice(value.kind==='expired'?'Audioeingang verzögert; veraltete Daten ausgelassen.':'Audioeingang meldet fehlende Daten.','audio');}
  },onFault:()=>{source.captureFailed=true;if(sources.get(source.id)!==source)return;markSourceUnavailable(source);recordIssue('capture-processor-error');if(source.program){void (sharedBrowserAudio?.restart?.()??sharedBrowserAudio?.stop())?.catch(reportError);return;}if(!audioInputRecovery.request(source))notice('Audioquelle nicht verfügbar. Bitte Gerät prüfen.');}});
  source.graph=graph;source.captureFailed=false;source.input=graph.input;source.capture=graph.capture;source.silent=graph.silent;source.owned.observe(graph.voice.stream);
  if(source.testChannels){source.capture.channelCountMode='explicit';source.capture.channelCount=source.testChannels;}
}
async function selectSourceChannel(source,channel,{authority}={}){
 if(!audioAllowed('sources',authority)||!audioAllowed('microphone',authority))throw Error('Kanalwahl vom Gastgeber gesperrt.');
 if(source.unavailable||!source.graph)throw Error('Audioquelle nicht verfügbar.');
 if(nativeInputFor(source.stream)){const deviceId=nativeCaptureDevice(source,nativeInputFor(source.stream),nativeAudioInputs);const result=await replaceAudioSource(source.id,()=>acquireAudioSource(deviceId,channel),{authority});if(!result)throw Error('Eingangskanal konnte nicht gewechselt werden.');source=result;}
 else{const before=source.selectedChannel;if(await source.graph.setChannel(channel)===false){await source.graph.setChannel(before);throw Error('Echofilter-Kanalwahl konnte nicht übernommen werden.');}source.selectedChannel=channel;activateCaptureGraph(source,source.graph.context);try{typeof refreshDirectSend==='function'&&refreshDirectSend();}catch{}}
 if(!source.synthetic&&!source.program&&source.deviceId){preferredDevices.inputChannels??={};if(channel===null)delete preferredDevices.inputChannels[source.deviceId];else preferredDevices.inputChannels[source.deviceId]=channel;writePreferences(localStorage,preferredDevices);deviceCheck?.channel(source.deviceId,channel,source.graph.channelCount);}
}
const directSendOptions=source=>({blitz:guestPolicy.state.audioPriority===true,mode,autoLevel:autoLevelEnabled(guestPolicy.state,mode),native:typeof nativeInputFor==='function'?nativeInputFor(source.stream)??null:null});
const wantsDirectSend=source=>typeof directSendEligible==='function'&&directSendEligible(source,directSendOptions(source));
// Route log (6.12.2026): which way each microphone and each link really takes, and why not the direct one.
// One session-log line 'audio-route' whenever that picture changes (Blitz, mode, a source or a link).
let lastAudioRoute='';function logAudioRoute(reason){try{if(typeof audioRouteSummary!=='function')return;const value=audioRouteSummary({blitz:guestPolicy.state.audioPriority===true,mode,autoLevel:autoLevelEnabled(guestPolicy.state,mode),sources:[...sources.values()].slice(0,8).map(source=>({slot:audioTimeline.slot(String(source.id)),program:source.program===true,direct:source.directSend===true,pair:!!pairTrack(source),nativeOpus:nativeOpusSend.sources.has(source.id),native:!!(typeof nativeInputFor==='function'&&nativeInputFor(source.stream)),why:directSendReasons(source,directSendOptions(source))})),peers:[...peers.values()].filter(peer=>!peer.removing).slice(0,8).map(peer=>({slot:audioTimeline.slot(peer.id),hdOut:mode==='lossless'&&peer.pcmHoldKey?.hold!==true,wire:peer.pcm?.wire??peer.pcmWire??null,...(typeof lossHeld==='function'&&lossHeld(peer)?{lossHold:true}:{}),ptime:peer.opusPtime??null}))});const key=JSON.stringify(value);if(key===lastAudioRoute)return;lastAudioRoute=key;globalThis.connectSessionLog?.event('audio-route',{...value,reason});}catch(error){console.warn('Routenprotokoll',error);}}
// Re-evaluate the jam direct path after policy, mode or gain changes.
// Blitz with channels 1+2 of an interface: capture that pair separately so it
// can skip the Web Audio chain. Released as soon as it is no longer needed.
function syncDirectPair(source){
 const options={blitz:guestPolicy.state.audioPriority===true,mode,autoLevel:autoLevelEnabled(guestPolicy.state,mode)};
 const needed=typeof directSendBase==='function'&&!closed&&!!source.deviceId&&!(typeof nativeInputFor==='function'&&nativeInputFor(source.stream))&&directSendBase(source,options)&&firstPairSelection(source.graph?.channel);
 if(!needed){if(source.directPairStream){for(const t of source.directPairStream.getTracks())t.stop();source.directPairStream=null;}source.directPairPending=null;return;}
 if(pairTrack(source)||source.directPairPending)return;
 const pending=source.directPairPending=navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:source.deviceId},channelCount:{exact:2},sampleRate:48000,echoCancellation:false,noiseSuppression:false,autoGainControl:false}}).then(stream=>{
  if(source.directPairPending!==pending||sources.get(source.id)!==source||closed){for(const t of stream.getTracks())t.stop();return;}
  source.directPairPending=null;source.directPairStream=stream;source.owned.addCleanup(()=>{for(const t of stream.getTracks())t.stop();});refreshDirectSend();
 }).catch(()=>{if(source.directPairPending===pending){source.directPairPending=null;source.directPairFailed=true;}});
}
function refreshDirectSend(){
 let changed=false;
 for(const source of sources.values())if(source.graph&&!source.unavailable&&!source.directPairFailed)syncDirectPair(source);
 for(const source of sources.values()){if(!source.graph||source.unavailable||!source.speechStream)continue;const want=wantsDirectSend(source);if(!!source.directSend===want)continue;try{updateSpeechStream(source,undefined,want);changed=true;}catch(error){reportError(error);}}
 if(changed)void Promise.all([...peers.values()].map(peer=>peer.speech.sync())).catch(reportError);
 logAudioRoute('refresh');
}
function activateCaptureGraph(source,ctx){
  if(source.captureFailed)throw new Error('Der neue Aufnahmeweg ist ausgefallen.');
  updateSpeechStream(source,undefined,typeof wantsDirectSend==='function'&&wantsDirectSend(source));if(typeof refreshDirectSend==='function')void Promise.resolve().then(()=>{try{refreshDirectSend();}catch{}});
  if(++graphRevision>=4294967296)throw new Error('Audioquellen-Version erschöpft');source.revisionBase=graphRevision*1048576;
  source.captureInWorker=!!channelBridge?.bindCapture(source.id,source.capture.port,mode==='lossless'&&!source.muted,performance.timeOrigin+performance.now()-ctx.currentTime*1000,source.revisionBase);
  if(source.program){if(source.monitorDelay?.context!==ctx){source.monitorDelay?.dispose();source.monitorDelay=new SteppedDelay(ctx);source.recordingTap=ctx.createGain();source.monitorDelay.connect(source.recordingTap);}source.monitorDelay.set(typeof browserSyncDelayMs==='number'?browserSyncDelayMs:0,{immediate:true});source.graph.recordingNode.connect(source.monitorDelay.input);source.monitorDelay.connect(audio.destination);}
  publishSource(source.id,mode==='lossless'&&!source.muted);announceSources();
}
function markSourceUnavailable(source){
 if(sources.get(source.id)!==source)return;
 source.unavailable=true;source.meter=null;if(nativeRtpReceiveEnabled)void nativeSourceOwner.sync(sources.values());
 // A rollback can restore an unavailable row while the failed candidate still
 // owns the Worker binding for this ID. Detach by ID even on the main path.
 channelBridge?.detachCapture(source.id);source.captureInWorker=false;source.revisionBase=++graphRevision*1048576;
 publishSource(source.id,false);const errors=source.owned.dispose();
 for(const peer of peers.values())void peer.speech.sync().catch(reportError);
 renderSources();if(errors.length)notice('Aufnahme beendet; vollständige Gerätefreigabe bitte prüfen.');
}
function watchSourceTrack(source){source.stream.getAudioTracks()[0].onended=()=>{if(sources.get(source.id)!==source)return;markSourceUnavailable(source);if(!audioInputRecovery.request(source))notice('Audioquelle nicht verfügbar. Bitte Gerät prüfen.');};}
async function registerSource(stream, cleanup = () => {}, {synthetic=false,program=false,ticket,deviceId,initial,assertAllowed,signal}={}) {
  signal?.throwIfAborted();const owned=mediaScope.own(stream,cleanup,ticket);let source;
  const abort=()=>{if(source&&sources.get(source.id)===source)removeSource(source.id);else owned.dispose();};signal?.addEventListener('abort',abort,{once:true});owned.addCleanup(()=>signal?.removeEventListener('abort',abort));
  try {
    const ctx = await audioContext();signal?.throwIfAborted();mediaScope.assert(owned.ticket);assertAllowed?.();
    if(!synthetic&&nativeInputFor(stream))deviceId=nativeCaptureDevice({deviceId},nativeInputFor(stream),nativeAudioInputs);
    if (sources.size >= 8) throw new Error('Höchstens acht gleichzeitige Audioquellen.');
    const track = stream.getAudioTracks()[0], id = crypto.getRandomValues(new Uint32Array(1))[0];
    source={id,stream,owned,synthetic,program,deviceId,selectedChannel:nativeInputFor(stream)?nativeInputFor(stream).channel:preferredDevices.inputChannels?.[deviceId]??null,sequence:0,muted:program?false:initial?.muted===true||preferredDevices.microphoneEnabled===false,gainDb:initial?.gainDb??0,name:synthetic?'Prüfton '+(sources.size+1):nativeInputFor(stream)?.name||track.label||'Audioquelle '+(sources.size+1)};if(initial?.name)source.name=initial.name;track.enabled=!source.muted;sources.set(id,source);owned.addCleanup(()=>source.graph?.dispose());installCaptureGraph(source,ctx);if(mode==='speech')await source.graph.waitForInput();
    if(mode!=='lossless'||typeof linkOpus==='function'&&[...peers.values()].some(peer=>linkOpus(peer)))await Promise.all([...peers.values()].map(peer=>peer.speech.sync()));signal?.throwIfAborted();
    if(nativeRtpReceiveEnabled)await nativeSourceOwner.settled();signal?.throwIfAborted();
    if(program)await refreshProgramPlayback();signal?.throwIfAborted();mediaScope.assert(owned.ticket);
    if(!program)watchSourceTrack(source);
    if(!synthetic&&!program&&!restoringDevices)preferredDevices.inputs=[...new Set([...(preferredDevices.inputs??[]),deviceId??track.getSettings().deviceId])].filter(Boolean);
    renderSources();
    // A device-list refresh is secondary to an already working capture graph.
    const refreshDevices=devices().catch(()=>{if(mediaScope.current(owned.ticket))notice('Audioquelle aktiv. Die Geräteliste konnte nicht aktualisiert werden.');});
    if(program&&typeof setTimeout==='function')await Promise.race([refreshDevices,new Promise(resolve=>{const timer=setTimeout(resolve,2500);timer?.unref?.();})]);
    else await refreshDevices;
    signal?.throwIfAborted();return source;
  }catch(error){if(source&&sources.has(source.id))removeSource(source.id);else owned.dispose();throw error;}
}
function removeSource(id) {
  const source = sources.get(id); if (!source) return;
  sources.delete(id);if(nativeRtpReceiveEnabled)void nativeSourceOwner.sync(sources.values());if(!closed&&!restoringDevices&&!source.synthetic)preferredDevices.inputs=(preferredDevices.inputs??[]).filter(value=>value!==(source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId));const errors=[...sourceSwitch.cancel(id),...source.owned.dispose()];if(errors.length&&!closed)notice('Audioquelle wurde beendet; Freigabe bitte prüfen.');
  for(const peer of peers.values())void peer.speech.sync().catch(reportError);
  if(source.program)void refreshProgramPlayback().catch(reportError);
  if(!source.captureInWorker)publishSource(id,false); renderSources();
}
function updateSourceMeter(source,data){
  const now=performance.now();
  if(data&&[data.peak,data.rms].every(value=>Number.isFinite(value)&&value>=0)){source.meter=data;source.meterAt=now;}
  const value=source.muted||source.unavailable?{peak:0,rms:0,clipped:0}:source.meter;
  const ef=source.graph?.echoFilter,preSatNow=ef?.enabled?ef.preSat??0:0,preClipped=!source.program&&!source.muted&&!source.unavailable&&((value?.peak??0)>=.998&&(source.gainDb??0)<=0||preSatNow>(source.lastPreSat??0));
  source.lastPreSat=preSatNow;
  if(preClipped){
    source.preClipUntil=now+2500;
    const hits=(source.preClipHits??[]).filter(t=>now-t<6000);hits.push(now);source.preClipHits=hits;
    if(hits.length>=3)source.inputOverloadUntil=now+8000;
  }
  const overloaded=!source.program&&!source.muted&&!source.unavailable&&Number.isFinite(source.inputOverloadUntil)&&now<source.inputOverloadUntil;
  if(Boolean(source.inputOverload)!==overloaded){source.inputOverload=overloaded;if(typeof announceSources==='function')announceSources();}
  const showPreClip=!source.muted&&!source.unavailable&&Number.isFinite(source.preClipUntil)&&now<source.preClipUntil;
  deviceCheck?.level(source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId,{channelCount:source.graph?.channelCount,peak:value?.peak??0,rms:value?.rms??0,db:value?.peak>0?20*Math.log10(value.peak):-Infinity});
  if(!source.levelMeter||!source.levelText)return;
  const db=value?.peak>0?20*Math.log10(value.peak):-Infinity,rms=value?.rms>0?20*Math.log10(value.rms):-Infinity;
  source.levelMeter.value=Number.isFinite(db)?Math.max(-60,Math.min(0,db)):-60;
  source.levelText.textContent=value?`Signal nach Regler: Spitze ${Number.isFinite(db)?db.toFixed(1):'−∞'} dBFS · Mittel ${Number.isFinite(rms)?rms.toFixed(1):'−∞'} dBFS${showPreClip?' · Eingangsübersteuerung am Gerät':''}`:'Signalpegel wird gemessen.';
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
    mute.disabled=source.programPlaybackPending===true||source.programPaused===true;mute.onclick = () => { if(source.program){void setProgramSourceMuted(source,!source.muted).catch(reportError);return;}source.muted = !source.muted; track.enabled = !source.muted&&!source.unavailable; typeof refreshDirectSend==='function'&&refreshDirectSend(); publishSource(source.id, mode === 'lossless' && !source.muted); renderSources(); };
    const remove = document.createElement('button'); remove.className = 'secondary'; remove.textContent = 'Entfernen';remove.dataset.guestFeature='sources'; remove.onclick = () => source.program?void sharedBrowserAudio?.stop().catch(reportError):removeSource(source.id);
    const deviceLabel=document.createElement('label'),deviceSelect=document.createElement('select'),deviceButton=document.createElement('button');deviceLabel.textContent='Neues Gerät';deviceLabel.dataset.guestFeature='sources';deviceButton.dataset.guestFeature='sources';deviceSelect.setAttribute('aria-label','Neues Gerät für '+source.name);deviceLabel.append(deviceSelect);source.deviceSelect=deviceSelect;source.deviceButton=deviceButton;
    deviceSelect.onchange=()=>{source.deviceChoice=deviceSelect.value;};deviceButton.className='secondary';deviceButton.textContent='Gerät wechseln';deviceButton.setAttribute('aria-label','Gerät wechseln für '+source.name);
    deviceButton.onclick=()=>{const deviceId=deviceSelect.value;void replaceAudioSource(source.id,()=>acquireAudioSource(deviceId));};
    const nameLabel=document.createElement('label');nameLabel.textContent='Quellenname';nameLabel.dataset.guestFeature='sources';
    const name=document.createElement('input');name.value=source.name;name.maxLength=64;name.setAttribute('aria-label','Quellenname '+source.name);
    name.oninput=()=>{source.name=name.value.slice(0,64);volume.setAttribute('aria-label','Sendelautstärke '+source.name);source.levelMeter?.setAttribute('aria-label','Signalpegel '+source.name);deviceSelect.setAttribute('aria-label','Neues Gerät für '+source.name);deviceButton.setAttribute('aria-label','Gerät wechseln für '+source.name);source.switchTestButton?.setAttribute('aria-label','Prüfquelle ersetzen für '+source.name);announceSources();};name.onchange=announceSources;nameLabel.append(name);
    const volumeLabel=document.createElement('label'),volumeText=document.createElement('span'),volume=document.createElement('input');
    volume.type='range';volume.min='-60';volume.max='20';volume.step='1';volume.value=source.gainDb;volume.setAttribute('aria-label','Sendelautstärke '+source.name);
    const gainLabel=()=>volumeText.textContent=`Sendelautstärke: ${source.gainDb>0?'+':''}${source.gainDb} dB`;
    gainLabel();volume.oninput=()=>{try{const db=Number(volume.value);if(!source.unavailable)source.graph.setGainDb(db);source.gainDb=db;gainLabel();typeof refreshDirectSend==='function'&&refreshDirectSend();}catch(error){reportError(error);}};volume.onchange=announceSources;volumeLabel.dataset.guestFeature='sourceMix';volumeText.hidden=true;volumeLabel.append(volumeText,volume);decorateVolumeFader(volume);
    const unity=document.createElement('button');unity.className='secondary';unity.textContent='0 dB';unity.dataset.guestFeature='sourceMix';unity.onclick=()=>{if(!source.unavailable)source.graph.setGainDb(0);source.gainDb=0;volume.value=0;gainLabel();typeof refreshDirectSend==='function'&&refreshDirectSend();decorateVolumeFader(volume).refresh();announceSources();};
    const meter=document.createElement('meter');meter.min=-60;meter.max=0;meter.low=-12;meter.high=-3;meter.optimum=-60;meter.setAttribute('aria-label','Signalpegel '+source.name);
    const meterText=document.createElement('p');meterText.className='muted source-level';source.levelMeter=meter;source.levelText=meterText;
    const heading=document.createElement('strong');heading.className='source-name';heading.textContent=source.name;
    const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Quelle einstellen';details.dataset.guestFeature='sources';details.append(summary,nameLabel,label,...(source.program?[]:[deviceLabel,deviceButton]),unity,remove);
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
  if(typeof hdToggle!=='undefined')hdToggle.value=shownAudioMode();
  $('quality').textContent = mode === 'lossless' ? 'Float32-PCM ohne verlustbehafteten Codec. Musikpakete haben für geringe Verzögerung eine kurze Sende-Frist. Paketverluste und Verwerfungen werden angezeigt; vollständige Zustellung und Geräte-Bitgenauigkeit sind nicht zugesagt.' : mode==='speech'?'Opus mit bestätigter Echounterdrückung.':'Opus ohne Audiofilter.';
  if(lifetime!==60)$('quality').textContent+=' Entwicklungsprüfung: Sende-Frist '+lifetime+' ms. Frische und Ende-zu-Ende-Latenz sind nicht bestätigt.';
  if(reliableExperiment)$('quality').textContent+=' Entwicklungsprüfung: zuverlässiger ungeordneter Kanal; Sendepuffer und Wiedergabefrist unverändert, Audioverbesserung nicht nachgewiesen.';
  if(noRetry)$('quality').textContent+=' Entwicklungsprüfung: keine Wiederholungsversuche; bessere Netzstabilität ist nicht nachgewiesen.';
  if(smallPackets)$('quality').textContent+=' Entwicklungsprüfung: kleine PCM-Nachrichten; bessere Netzstabilität ist nicht nachgewiesen.';
}
let recordingStopping=false,recordingBusy=false,recordingURL=null,reviewURL=null,recordingSavedToFile=false;
const recordingSave=mountRecordingSave({link:$('record-download'),status:$('record-download-status'),pickerButton:$('record-save-as'),pickFile:window.showSaveFilePicker?.bind(window),subscribeNative:native?.onRecordingDownload,allowed:()=>closed||session?.role!=='guest'||may('recording'),onState:result=>sessionActivity?.record({kind:'media',action:'record-save',phase:result==='error'?'failed':result==='saved'?'confirmed':'observed',result})});
const recordingAccess=new RecordingAccess({announce:active=>roomPost('/api/recording',{active,...(active&&recordingHistoryLifecycle.intent?{recordingId:recordingHistoryLifecycle.intent.id}:{})}),allowed:()=>!closed&&may('recording'),onChange:remote=>{if(roomRecorder.active){roomRecorder.render();$('record-status').textContent=remote?'Aufnahme läuft · Raumfreigabe erneut bestätigt · '+recordingContainer(roomRecorder.mime).label+' mit komprimiertem Ton.':'Aufnahme läuft nur lokal · Raumverbindung und Aufnahmemeldung werden erneut geprüft. Fremde Bild- und Tonquellen fehlen bis zur Bestätigung.';}}});
const recordingSize=bytes=>bytes<1024*1024?Math.ceil(bytes/1024)+' KB':Math.round(bytes/1024/1024)+' MB';
async function postRecordingHistory(access,input,{owned=false}={}){const response=await fetch(serviceURL(owned?'/api/owned-recordings':'/api/recording-history'),{method:'POST',headers:{'Content-Type':'application/json',...(!owned?{Authorization:'Bearer '+access.token}:{})},body:JSON.stringify({...input,...(owned?{room:access.room,ownerKey:access.ownerKey}:{})}),signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok)throw Error(value.error??'Aufnahmeindex nicht erreichbar.');return value;}
const recordingTransfers=new Map(),recordingCompleted=new Map(),recordingDirectHandles=new Map(),recordingEphemeral=new Map();
const recordingShares=new RecordingShareClient({resolve:serviceURL,onState:(id,state)=>{recordingTransfers.set(id,state);if(state.state==='error'){const status=$('record-history-status');if(status)status.textContent=state.message;}roomRecordingHistory?.renderTransfers();if(state.state==='ready')void roomRecordingHistory?.refresh();}});
const recordingFormatChoice=document.createElement('select');recordingFormatChoice.setAttribute('aria-label','Aufnahmeformat');recordingFormatChoice.dataset.guestFeature='recording';for(const [value,label]of [['mp4','MP4'],['webm','WebM']]){if(!globalThis.MediaRecorder?.isTypeSupported?.('video/'+value))continue;const option=document.createElement('option');option.value=value;option.textContent=label;recordingFormatChoice.append(option);}$('record-direct').closest('label').before(recordingFormatChoice);
const recordingSource=entry=>localRecordingSource(entry,{native,loadBrowser:id=>BrowserRecordingSink.inspect('load',{id})});
async function finalizedRecording(intent){
 const result=recordingCompleted.get(intent.id);recordingCompleted.delete(intent.id);const handle=recordingDirectHandles.get(intent.id);recordingDirectHandles.delete(intent.id);if(!result?.bytes)return;
 try{
  const blob=result.blob??(handle?await handle.getFile():null),entry={...result.file,bytes:result.bytes,...(blob?{blob}:{}),native:!blob&&!!native?.previewHistoryRecording};if(blob&&!result.file?.exportRequired){Object.assign(entry,{id:entry.id??intent.id,name:intent.fileName,mime:intent.mime,state:result.incomplete?'interrupted':'complete',context:intent.context,durationMs:result.durationMs});recordingEphemeral.set(intent.id,entry);}
  await recordingShares.prepare(intent.access,intent.id,AbortSignal.timeout(10000));
  void recordingShares.share(intent.access,intent.id,{bytes:result.bytes,source:recordingSource(entry)}).catch(()=>{});
 }catch(error){recordingTransfers.set(intent.id,{state:'error',message:error.message});roomRecordingHistory?.renderTransfers();}
}
const recordingHistoryLifecycle=new RecordingHistoryLifecycle({post:postRecordingHistory,finalized:finalizedRecording,onError:error=>{const status=$('record-history-status');if(status)status.textContent='Raumliste nicht synchronisiert: '+error.message;},changed:()=>void roomRecordingHistory?.refresh()});
const roomRecorder=new SessionRecorder({onStall:stalled=>{globalThis.connectSessionLog?.event('recording-stall',{stalled});if(stalled){notice('Aufnahme: Das Bild wird gerade nicht aufgezeichnet, nur der Ton. Connect-Fenster bitte sichtbar lassen.');void arrivalSound.play().catch(()=>{});}else notice('');},audioPriority:()=>guestPolicy.state.audioPriority===true,preferH264:preferTestRecordingH264,context:()=>context,audioRecoveryPending:()=>audio.clockRepairPending(context)||audio.outputChangePending?.(context)===true,canvas:document.createElement('canvas'),onStopped:()=>{globalThis.connectSessionLog?.event('recording-stop',{bytes:roomRecorder.bytes,ctxMs:Math.round((context?.currentTime??0)*1000)});void globalThis.connectSessionLog?.flush?.();recordingDiagnostics.capture('stopped');void recordingHistoryLifecycle.finish({bytes:roomRecorder.bytes,state:'interrupted'});void roomRecordingHistory?.refresh();if(session)void recordingAccess.stop().catch(()=>{});syncRecordingButton();if(!closed)workspace.open('record');},onState:(_state,message)=>{recordingDiagnostics.capture(_state);$('record-status').textContent=message;syncRecordingButton();},onFinished:result=>{
 if(!result.historyReplay){recordingDiagnostics.capture('complete');if(recordingHistoryLifecycle.intent)recordingCompleted.set(recordingHistoryLifecycle.intent.id,result);void recordingHistoryLifecycle.finish({bytes:result.bytes,state:result.incomplete?'interrupted':'complete',durationMs:result.durationMs});}
 if(recordingURL){URL.revokeObjectURL(recordingURL);recordingURL=null;}syncRecordingButton();
 if(result.file?.exportRequired)queueMicrotask(()=>void roomRecordingHistory?.refresh());recordingSavedToFile=result.savedToFile===true;$('record-status').dataset.browserStored=String(result.file?.exportRequired===true);
 if(result.savedToFile){$('record-status').dataset.saved='true';$('record-status').textContent='Gespeichert · '+recordingSize(result.bytes);$('record-status').title=result.file?.path??'';if(closed)showAfterCall();return;}
 recordingURL=URL.createObjectURL(result.blob);const download=$('record-download');download.href=recordingURL;download.download=result.file?.name??'8020-Connect-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+recordingContainer(result.mime).extension;download.hidden=false;recordingSave.set({blob:result.blob,name:download.download});const preview=$('record-preview');preview.src=recordingURL;preview.hidden=false;$('record-preview-status').textContent='Wiedergabeprüfung ausstehend. Bitte Aufnahme abspielen und Bild sowie Ton prüfen.';$('record-status').textContent=(result.incomplete?'Unterbrochene Aufnahme · ':result.file?.exportRequired?'Im Browser gesichert · ':'Aufnahme beendet · ')+recordingSize(result.bytes)+' · bitte Datei speichern.';refreshRecordingDownloadAccess();if(closed)showAfterCall();
}});
const recordingDiagnosticJournal=new AudioTimelineJournal({name:'8020-recording-diagnostics-v1',run:audioTimelineJournal.run,batch:5,chunks:720});
const recordingDiagnostics=new RecordingDiagnostics({recorder:roomRecorder,journal:recordingDiagnosticJournal,now:()=>performance.now()-audioTimeline.started});
const recordingDiagnosticTimer=setInterval(()=>{if(roomRecorder.active)recordingDiagnostics.capture('sample');},1000);
addEventListener('pagehide',event=>{if(roomRecorder.active)recordingDiagnostics.capture('pagehide');void recordingDiagnosticJournal.flush();if(!event.persisted)clearInterval(recordingDiagnosticTimer);});
const recordingHistoryRoot=document.createElement('div');recordingHistoryRoot.id='room-recording-history';$('browser-recordings').before(recordingHistoryRoot);
const recordingTrash=new Map();
const trashLocalRecording=entry=>{const key=(entry.native?'native:':'browser:')+entry.id;if(recordingTrash.has(key))return recordingTrash.get(key);const task=(async()=>{const result=recordingEphemeral.delete(entry.context?.recordingId)?{trashed:true}:entry.native?await native.trashHistoryRecording(entry.id):await BrowserRecordingSink.inspect('trash',{id:entry.id});if(result?.trashed!==true)throw Error('Löschen nicht bestätigt.');$('record-preview').pause();})().catch(error=>{recordingTrash.delete(key);throw error;});recordingTrash.set(key,task);return task;};
async function exportRoomRecordingMp4(entry,{signal,allowed}){
 const local=entry.local;
 let source;
 if(local?.available!==false&&local?.blob)source=local.blob;
 else if(local?.available!==false&&local?.native&&native?.uploadHistoryRecordingSource){
  const grant=await native.uploadHistoryRecordingSource(local.id);
  if(!/^connect-recording:\/\/[a-f0-9]{48}\/upload$/.test(grant?.url??'')||grant.bytes!==local.bytes)throw Error('Lokale Aufnahme nicht bestätigt.');
  source=grant.url;
 }else if(local?.available!==false&&local&&!local.native){
  const saved=await BrowserRecordingSink.inspect('load',{id:local.id});
  if(!saved?.blob||saved.blob.size!==local.bytes)throw Error('Lokale Aufnahme nicht bestätigt.');
  source=saved.blob;
 }else if(entry.shared)source=recordingDownloadURL(entry,serviceURL,{inline:true});
 if(!source)throw Error('Aufnahme nicht verfügbar.');
 signal.throwIfAborted();
 const {convertRecordingMp4}=await import('./recording-mp4.js');
 return convertRecordingMp4(source,{signal,allowed});
}
const downloadRoomRecording=mountSharedRecordingDownloads({resolve:serviceURL,native:!!native,subscribe:native?.onRecordingDownload,status:text=>{$('record-history-status').textContent=text;}});
let recordingPreviewSelection=0;
function closeRecordingPreview(){
 recordingPreviewSelection++;
 const preview=$('record-preview');
 if(preview.getAttribute('src')?.startsWith('connect-recording://')){
  preview.removeAttribute('src');preview.load();preview.hidden=true;
 }
 void native?.closeHistoryPreview?.().catch(()=>{});
}
async function openLocalRecording(entry){
 const allowed=()=>closed||may('recording');
 if(!allowed())throw Error('Aufnahme vom Gastgeber gesperrt.');
 const selection=++recordingPreviewSelection,preview=$('record-preview');
 try{
  if(entry.native){
   const result=await native.previewHistoryRecording(entry.id);
   if(selection!==recordingPreviewSelection||!allowed())return;
   if(!result?.url?.startsWith('connect-recording://'))throw Error('Aufnahme nicht geöffnet.');
   preview.pause();preview.srcObject=null;preview.src=result.url;preview.hidden=false;
   $('record-download').hidden=true;$('record-save-as').hidden=true;$('record-status').textContent='';
  }else{
   const result=entry.blob?entry:await BrowserRecordingSink.inspect('load',{id:entry.id});
   if(selection!==recordingPreviewSelection||!allowed())return;
   roomRecorder.onFinished({savedToFile:false,historyReplay:true,incomplete:result.state==='interrupted',blob:result.blob,bytes:result.bytes,mime:result.mime,file:result});
  }
  await preview.play();
 }catch(error){if(selection===recordingPreviewSelection)throw error;}
}
const roomRecordingHistory=mountRoomRecordingHistory({root:recordingHistoryRoot,current:()=>session,read:(access,before)=>postRecordingHistory(access,{action:'list',...(before?{before}:{})},{owned:closed&&access.role==='host'&&!!access.ownerKey}),local:async access=>{const ephemeral=[...recordingEphemeral.values()].filter(entry=>entry.context?.room===access.room);if(native?.recordingHistory){const [roomFiles,recoveries]=await Promise.all([native.recordingHistory(access.room),native.recordingRecoveries()]);return [...roomFiles.entries,...recoveries.entries.filter(entry=>!entry.context)].map(entry=>({...entry,native:true})).concat(ephemeral);}return (BrowserRecordingSink.available()?(await BrowserRecordingSink.inspect('list')).filter(entry=>!entry.context||entry.context.room===access.room):[]).concat(ephemeral);},open:openLocalRecording,trashLocal:trashLocalRecording,restoreRecording:async entry=>{if(entry.local.native)return;if(!entry.id.startsWith('legacy:'))await recordingShares.manage(session,entry.id,'restore');if(entry.local.blob&&!entry.local.exportRequired){recordingEphemeral.set(entry.id,entry.local);recordingTrash.delete('browser:'+entry.local.id);return;}const result=await BrowserRecordingSink.inspect('restore',{id:entry.local.id});if(!result.restored)throw Error('Wiederherstellung nicht bestätigt.');recordingTrash.delete('browser:'+entry.local.id);},removeRecording:async entry=>{if(!entry.id.startsWith('legacy:'))await recordingShares.manage(session,entry.id,'delete');if(entry.local)await trashLocalRecording(entry.local);},
transferState:id=>recordingTransfers.get(id),canRemove:entry=>session?.role==='host'||entry.author===session?.id||!!entry.local,
shareRecording:async entry=>{if(entry.id.startsWith('legacy:'))throw Error('Diese ältere Aufnahme bitte zunächst lokal verwenden.');await recordingShares.share(session,entry.id,{bytes:entry.bytes,source:recordingSource(entry.local)});},
copyLink:entry=>copyBrowserText(recordingDownloadURL(entry,serviceURL)),
downloadShared:downloadRoomRecording,
exportMp4:globalThis.VideoEncoder&&globalThis.AudioEncoder?exportRoomRecordingMp4:null,
nativeDownload:!!native,subscribeMp4Download:native?.onRecordingDownload,
openShared:async entry=>{recordingPreviewSelection++;const preview=$('record-preview');preview.pause();preview.srcObject=null;preview.src=recordingDownloadURL(entry,serviceURL,{inline:true});preview.hidden=false;$('record-download').hidden=true;$('record-save-as').hidden=true;$('record-status').textContent='';await preview.play();},clear:access=>postRecordingHistory(access,{action:'delete-all'},{owned:closed&&access.role==='host'&&!!access.ownerKey}),allowed:()=>!recordingBusy&&!roomRecorder.active&&(!session||closed||may('recording'))});

function syncRecordingButton(){renderRecordingToggle($('record-start'),{active:roomRecorder.active,busy:recordingBusy,stopping:recordingStopping||!!roomRecorder.stopping,allowed:!closed&&!!session&&connection?.state==='ready'&&may('recording')});}
mountRecordingFolder({root:$('recording-folder'),status:$('recording-folder-status'),button:$('recording-folder-choose'),native,allowed:()=>closed||session?.role!=='guest'||may('recording')});
function refreshRecordingDownloadAccess(){recordingSave.refresh();}

function renderRecordingState(recordings){$('recording-state').textContent=recordings.length?'Aufnahme läuft bei: '+recordings.map(item=>item.name).join(', '):'';}
async function startRecording(){
 if(recordingBusy||roomRecorder.active){$('record-status').textContent=roomRecorder.active?'Eine Aufnahme läuft bereits.':'Aufnahmestart wird noch vorbereitet …';return;}if(!session||connection?.state!=='ready'){$('record-status').textContent='Aufnahme noch nicht gestartet: Bitte die bestätigte Raumverbindung abwarten und erneut starten.';return;}if(!may('recording')){notice('Aufnahme vom Gastgeber gesperrt.');return;}recordingBusy=true;$('record-status').dataset.saved='false';$('record-status').dataset.browserStored='false';syncRecordingButton();let sink;
 try{
  const ticket=mediaScope.ticket();
  roomRecorder.preferH264=preferTestRecordingH264||recordingFormatChoice.value==='mp4';const format=roomRecorder.chooseFormat(),fileName='8020-Connect-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+format.extension;
  const recordingContext=await recordingHistoryLifecycle.begin(session,{fileName,mime:format.mime});mediaScope.assert(ticket);
  if(NativeRecordingSink.available(native)){sink=await NativeRecordingSink.open(native,fileName,format.mime,recordingContext);}
  else if($('record-direct').checked){if(!window.showSaveFilePicker)throw Error('Direktes Speichern wird hier nicht angeboten. Bitte diese Option ausschalten.');const file=await window.showSaveFilePicker({suggestedName:'8020-Connect-Aufnahme.'+format.extension,types:[recordingPickerType(format.mime)]});recordingDirectHandles.set(recordingContext.recordingId,file);sink=await file.createWritable();}
  else if(BrowserRecordingSink.available()){sink=await BrowserRecordingSink.open(fileName,format.mime,recordingContext);}
  mediaScope.assert(ticket);await audioContext();mediaScope.assert(ticket);await recordingAccess.start();mediaScope.assert(ticket);if(!may('recording'))throw Error('Aufnahme wurde inzwischen gesperrt.');
  globalThis.connectSessionLog?.event('recording-start',{file:fileName.slice(0,80),ctxMs:Math.round((context?.currentTime??0)*1000)});
  await roomRecorder.start({sink,format,videos:()=>[...videoLayout.views.values()].filter(({card})=>(recordingAccess.remote||card.id.startsWith('local-'))&&(session.role!=='guest'||stageShows(guestPolicy.state.stage,card.dataset.member,card.dataset.source))).map(view=>view.element),audioNodes:()=>[...[...sources.values()].filter(source=>!source.unavailable&&source.graph?.context===context).map(source=>({key:'local:'+source.id,node:(source.program?source.recordingTap:null)??source.graph.recordingNode??source.graph.guard})),...(recordingAccess.remote?[...players].map(([key,player])=>({key:'pcm:'+key,node:player.node})):[])],speechStreams:()=>recordingAccess.remote?activeSpeechInputs(peers.values(),remoteMix):[]});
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
 if(cameraStream?.getVideoTracks().some(track=>screenMemory.trackId(track)===source))return {kind:'camera',stream:cameraStream};
 if(screenStream?.getVideoTracks().some(track=>screenMemory.trackId(track)===source))return {kind:'screen',stream:screenStream};
 for(const [id,entry]of extraCameras?.entries??[])if(entry.stream.getVideoTracks().some(track=>screenMemory.trackId(track)===source))return {kind:'extra-camera',id,stream:entry.stream};
 for(const [id,entry]of extraScreens?.entries??[])if(entry.stream.getVideoTracks().some(track=>screenMemory.trackId(track)===source))return {kind:'extra-screen',id,stream:entry.stream};
 return null;
}
async function removeLocalVideoSource(source){
 const entry=findLocalVideoSource(source);if(!entry)throw Error('Videoquelle ist nicht mehr aktiv.');
 if(entry.kind==='camera'){
  const id=cameraSelectionId;cameraSerial++;cameraEnded(entry.stream,cameraOwned,{silent:true});preferredDevices.cameras=(preferredDevices.cameras??[]).filter(value=>value!==id);preferredDevices.camera=preferredDevices.cameras[0]??'';preferredDevices.cameraEnabled=!!extraCameras?.entries.size;
 }else if(entry.kind==='extra-camera'){extraCameras.remove(entry.id);preferredDevices.cameras=(preferredDevices.cameras??[]).filter(value=>value!==entry.id);}
 else {await screenMemory.forget([entry.stream]);if(entry.kind==='screen')await stopPrimaryScreen();else extraScreens.remove(entry.id);}
 writePreferences(localStorage,preferredDevices);refreshQuickMedia();callMenus?.refresh();
}
function removeVideoAction(view){return new VideoSourceRemoval({current:()=>closed?null:session,allowed:may,local:findLocalVideoSource,removeLocal:removeLocalVideoSource,peer:id=>peers.get(id),request:(...args)=>participantControls.request(...args)}).action(view);}
async function setGuestStage(stage){if(session?.role!=='host')throw Error('Nur der Gastgeber steuert die Gästeansicht.');const token=session.token;const result=await savePolicy({stage});if(closed||session?.token!==token)throw Error('Der Raumzugang wurde inzwischen beendet.');guestPolicy.update(result.policy);applyGuestPolicy();for(const peer of peers.values())void refreshVideoSenders(peer);notice(stage.locked?'Gästeansicht fixiert ✓':'Gästeansicht freigegeben ✓');}
function hostCrownAction(view){if(closed||session?.role!=='host'||view.card.dataset.member!==session.id||!view.card.dataset.source)return null;const {member,source}=view.card.dataset,value=guestPolicy.state.stage;
 // UX172: a crown adds this video to the set guests see. With multiple crowns (default)
 // it toggles this one in/out of that set; with single crowns it replaces the set.
 const crowned=!!(value?.locked&&value.sources.some(s=>s.member===member&&s.source===source));
 const multiple=guestPolicy.state.multipleCrowns!==false;
 return{active:crowned,run:async()=>{if(closed||session?.role!=='host'||session.id!==member||!view.card.isConnected||view.card.dataset.source!==source)throw Error('Videoquelle ist nicht mehr aktiv.');
  const current=value?.locked?value.sources:[];
  let sources;
  if(crowned)sources=current.filter(s=>s.member!==member||s.source!==source);
  else sources=multiple?[...current,{member,source}]:[{member,source}];
  await setGuestStage(sources.length?{locked:true,sources}:{locked:false,sources:[]});}};}
async function fixGuestSource(card){try{const member=card.dataset.member,source=card.dataset.source;if(!member||!source)throw Error('Quellenbeschreibung wird noch vorbereitet.');await setGuestStage({locked:true,sources:[{member,source}]});}catch(error){reportError(error);}}
async function toggleGuestSource(card){try{const member=card.dataset.member,source=card.dataset.source;if(!member||!source)throw Error('Quellenbeschreibung wird noch vorbereitet.');const current=guestPolicy.state.stage?.locked?guestPolicy.state.stage.sources:[];const selected=current.some(entry=>entry.member===member&&entry.source===source);const sources=selected?current.filter(entry=>entry.member!==member||entry.source!==source):[...current,{member,source}];if(!sources.length)throw Error('Mindestens ein Video behalten oder Gästeansicht freigeben.');await setGuestStage({locked:true,sources});}catch(error){reportError(error);}}
async function releaseGuestStage(){try{await setGuestStage({locked:false,sources:[]});}catch(error){reportError(error);}}
async function promptScreenStage(stream){if(session?.role!=='host')return;const source=screenMemory.trackId(stream.getVideoTracks()[0]);if(!source)return;const dialog=document.createElement('dialog');dialog.className='panel';dialog.setAttribute('aria-label','Gästeansicht bei Bildschirmfreigabe');const title=document.createElement('h2');title.textContent='Gäste sehen nur Screenshare?';const only=document.createElement('button'),keep=document.createElement('button'),status=document.createElement('p');only.textContent='Nur Screenshare';keep.textContent='Alle Videos behalten';keep.className='secondary';status.setAttribute('role','status');dialog.append(title,only,keep,status);document.body.append(dialog);await new Promise(resolve=>{const done=()=>{dialog.close();dialog.remove();resolve();};keep.onclick=done;dialog.addEventListener('cancel',event=>{event.preventDefault();done();});only.onclick=async()=>{only.disabled=true;keep.disabled=true;try{await setGuestStage({locked:true,sources:[{member:session.id,source}]});done();}catch(error){status.textContent=error.message;only.disabled=false;keep.disabled=false;}};dialog.showModal();});}
function policyPeers(){return [...peers.values()].map(peer=>({id:peer.id,name:peer.member.name,sources:remoteMix.sources(peer.id)}));}
async function roomPost(path,input){
 const action=({'/api/policy':'policy','/api/participant-control':'control','/api/admit':'admitted','/api/room-name':'settings','/api/recording':'record','/api/recording-history':'record-delete'})[path]??'operation';
 sessionActivity?.record({kind:'session',action,phase:'intent'});
 try{const response=await fetch(serviceURL(path),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},body:JSON.stringify(input),signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok)throw Error(value.error??'Aktion abgelehnt.');sessionActivity?.record({kind:'session',action,phase:'confirmed'});return value;}
 catch(error){sessionActivity?.record({kind:'session',action,phase:'failed',error:typeof error.code==='string'?error.code:error.name});throw error;}
}
const mediaReceipts=new Set();
const savePolicy=policyWriter({policy:guestPolicy,identity:()=>closed?null:session?.token,save:input=>roomPost('/api/policy',input)});
// Fast way + Blitz (switch 8020-fast-way on the host): Blitz on raises an Opus room to HD, where every capable link then
// carries Opus over the HD channel (and old clients plain HD); Blitz off returns the room to Opus. Only what this switch
// raised is undone; a manual mode change in between wins (raised is forgotten).
let fastBlitzRaised=false,fastBlitzBusy=false;
function syncFastBlitz(){
 if(closed||!session){if(fastBlitzRaised){fastBlitzRaised=false;syncFastWayWire();}return;}
 if(!fastWay||fastBlitzBusy||session.role!=='host'){syncFastWayWire();return;}
 const blitz=guestPolicy.state.audioPriority===true,fewGuests=groupGuests()<=2;
 if(fastBlitzRaised&&mode!=='lossless'&&!blitz){fastBlitzRaised=false;syncFastWayWire();return;}
 syncFastWayWire();
 const want=blitz&&fewGuests&&mode==='opus'&&!fastBlitzRaised?'lossless':(!blitz||!fewGuests)&&fastBlitzRaised&&mode==='lossless'?'opus':null;if(!want)return;
 fastBlitzBusy=true;void savePolicy({version:guestPolicy.state.version,audioMode:want}).then(result=>{guestPolicy.update(result.policy);fastBlitzRaised=want==='lossless';syncFastWayWire();globalThis.connectSessionLog?.event('fast-blitz',{mode:want});applyGuestPolicy();}).catch(reportError).finally(()=>{fastBlitzBusy=false;});
}
const sessionAudioMode=new SessionAudioMode({session:()=>closed?null:session,policy:guestPolicy,mode:()=>mode,apply:value=>audioModeController.set(value),save:savePolicy,saveOverride:policyWriter({policy:guestPolicy,identity:()=>closed?null:session?.token,save:input=>roomPost('/api/audio-mode',input)}),allowed:()=>guestPolicy.state.controlsLocked!==true&&may('audioMode'),changed:()=>{callMenus?.refresh();if(typeof hdToggle!=='undefined')hdToggle.value=shownAudioMode();},failed:error=>{reportError(error);},observed:state=>{sessionActivity?.record({kind:'media',action:'audio-mode',phase:state.phase==='applied'?'confirmed':state.phase==='failed'?'failed':'observed',mode:state.actual,requestedMode:state.desired,policyVersion:state.version});if(session?.role==='guest')command({type:'audio-mode-result',...state});}});
const autoOpusStatus=document.createElement('p');autoOpusStatus.id='auto-opus-status';autoOpusStatus.hidden=true;$('quality').after(autoOpusStatus);appNotices.addSource(autoOpusStatus);
const autoOpusEnabled=(()=>{try{return localStorage.getItem('8020-auto-opus')!=='0';}catch{return true;}})();
autoOpus=autoOpusEnabled?new AutoOpus({self:()=>!closed&&session?.role==='host'?session.id:null,effective:id=>participantAudioMode(guestPolicy.state,id)??'lossless',choose:id=>sessionAudioMode.choose('opus',{target:id}),show:text=>{autoOpusStatus.textContent=text;autoOpusStatus.hidden=!text;},event:value=>{mediaRecovery.handled(value.peer);globalThis.connectSessionLog?.event('auto-opus',{slot:audioTimeline.slot(value.peer),...value});}}):null;
const policyUI=mountPolicyUI({root:$('host-policy'),policy:guestPolicy,member:()=>session,save:savePolicy,onAutoLeveler:()=>{void syncSourceLevelers([...sources.values()].filter(source=>!source.program),guestPolicy.state,mode);},media:async input=>{policyUI.status.textContent='Medienaktion wird angefragt …';try{const result=await roomPost('/api/participant-control',input);if(!mediaReceipts.has(result.operation))policyUI.status.textContent='Anfrage zugestellt; Ausführung beim Gast noch nicht bestätigt.';setTimeout(()=>{if(!mediaReceipts.has(result.operation))policyUI.status.textContent='Die Ausführung beim Gast konnte nicht bestätigt werden.';},10000);}catch(error){policyUI.status.textContent=error.message;}}});
const controlLockSettings=mountControlLockSettings({root:policyUI.options,policy:guestPolicy,member:()=>session,save:savePolicy,changed:()=>applyGuestPolicy()});
function confirmHostMedia(data){participantControls.receive(data);mediaReceipts.add(data.operation);if(mediaReceipts.size>128)mediaReceipts.delete(mediaReceipts.values().next().value);policyUI.status.textContent=data.ok?'Medienaktion vom Gast als ausgeführt bestätigt.':'Medienaktion fehlgeschlagen: '+data.reason;callMenus?.refresh();}
async function receiveHostMedia(data){let ok=false,reason='';try{if(data.action==='microphone-on'||data.action==='microphone-off'){await setMicrophoneEnabled(data.action==='microphone-on',{authority:hostMediaAuthority});}else if(data.action==='camera-off'){$('stop-camera').onclick();}else if(data.action==='screen-off')await stopScreen();else if(data.action==='video-source-remove')await removeLocalVideoSource(data.videoSource);else{const source=sources.get(data.source);if(!source||source.unavailable)throw Error('Audioquelle ist nicht aktiv.');if(data.action==='gain'){source.graph.setGainDb(data.gain);source.gainDb=data.gain;}else if(source.program)await setProgramSourceMuted(source,data.action==='mute');else{source.muted=data.action==='mute';source.stream.getAudioTracks()[0].enabled=!source.muted;publishSource(source.id,mode==='lossless'&&!source.muted);}renderSources();}ok=true;notice('Der Gastgeber hat deine Medienbedienung geändert.');}catch(error){reason=error.message;}finally{command({type:'control-result',operation:data.operation,ok,reason});}}
async function performPeerMediaRequest(action,{peer,signal,mid,source,renewReceiver}){
 const ticket=mediaScope.ticket(),valid=()=>!closed&&!signal.aborted&&mediaScope.current(ticket)&&peers.get(peer.id)===peer&&peer.member.role==='host'&&session?.role==='guest';
 if(!valid())throw captureEnded();
 if(action==='camera-repair'){
  const transceiver=peer.pc.getTransceivers().find(value=>value.mid===mid),track=transceiver?.sender?.track;
  if(track?.kind!=='video'||track.id!==source||track.readyState!=='live'||!track.enabled)return false;
  const primary=cameraStream?.getVideoTracks().includes(track);
  const selected=[...(extraCameras?.entries??[])].find(([,entry])=>entry.stream.getVideoTracks().includes(track));
  if(renewReceiver){
   const stream=primary?cameraStream:selected?.[1].stream;
   if(!stream||primary&&(cameraChanging||!preferredDevices.cameraEnabled)||peer.renewedCameraTracks?.has(track))return false;
   const replacement=peer.pc.addTransceiver(track,{direction:'sendonly',streams:[stream]});
   try{transceiver.stop();}catch(error){replacement.stop();throw error;}
   (peer.renewedCameraTracks??=new WeakSet()).add(track);
   return true;
  }
  if(primary){
   if(cameraChanging||!preferredDevices.cameraEnabled)return false;
   const deviceId=track.getSettings().deviceId||cameraSelectionId;if(!deviceId)return false;
   const result=await $('start-camera').onclick(deviceId,{valid,background:true});
   return valid()&&result?.ok!==false&&cameraStream?.getVideoTracks().some(value=>value!==track&&value.readyState==='live'&&value.enabled);
  }
  if(!selected)return false;
  const repaired=await extraCameras.repair(selected[0],{current:valid,replace:(previous,next,current)=>replaceVideoSource(peers.values(),previous,next,current)});
  if(repaired)for(const target of peers.values())void refreshVideoSenders(target);
  return repaired;
 }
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
function syncMobileCameraLimit(){
 if(mobileClient&&cameraLimit(true,guestPolicy.state)===1){const limited=limitedCameras(preferredDevices,1);if(extraCameras?.streams().length||JSON.stringify(limited.cameras)!==JSON.stringify(preferredDevices.cameras)){preferredDevices=limited;extraCameras?.stop();writePreferences(localStorage,preferredDevices);if(mediaScope.active)void queueSelectedDevices({inputs:false,cameras:true,outputs:false});}}
}
function applyGuestPolicy(){
 opusPackets.sync(guestPolicy.state.audioPriority===true);typeof jamNet==='object'&&jamNet.sync();typeof refreshDirectSend==='function'&&refreshDirectSend();
 if(closed)return;appNotices.sync();
 syncMobileCameraLimit();
 deviceCheck?.syncCameraLimit?.();
 for(const player of players.values())syncPCMDispatchReserve(player);
 if(typeof effectiveSmallPackets==='function'&&typeof sources!=='undefined')for(const source of sources.values())source.graph?.setSmallPackets?.(effectiveSmallPackets());
 if(typeof audioJitterTarget==='object'&&typeof peers!=='undefined')for(const peer of peers.values())audioJitterTarget.syncPeer(peer,{blitz:guestPolicy.state.audioPriority===true,metrics:peer.speechMetrics?.snapshot?.()??[]});
 const audioModeReconcile=sessionAudioMode.reconcile();if(nativeRtpReceiveEnabled&&native)void Promise.resolve(audioModeReconcile).then(()=>nativeCaptureProfile.sync()).catch(reportError);void syncSourceLevelers([...sources.values()].filter(source=>!source.program),guestPolicy.state,mode);audioPrioritySetting.refresh();controlLockSettings.refresh();hdToggle.value=shownAudioMode();void audioPriority.sync(guestPolicy.state.audioPriority===true);if(typeof syncFastBlitz==='function')syncFastBlitz();if(typeof syncFastWayWire==='function')syncFastWayWire();
 waitingSound.sync();$('quick-output').disabled=!may('receiveMute');refreshRecordingDownloadAccess();
 const guest=session?.role==='guest';$('quick-room-settings').hidden=guest;$('guest-lock-message').hidden=!guest||guestPolicy.state.participants[session.id]?.locked!==true;
 const fullyLocked=guest&&!guestSetup.active&&guestPolicy.state.participants[session.id]?.locked===true;document.body.classList.toggle('guest-locked',fullyLocked);document.body.classList.toggle('mobile-guest',guest&&mobileClient);document.querySelector('header').inert=false;
 for(const element of document.querySelectorAll('[data-guest-feature] button,[data-guest-feature] input,[data-guest-feature] select,button[data-guest-feature],input[data-guest-feature],select[data-guest-feature]')){const blocked=blockedFeature(element);if(guest&&blocked){if(element.dataset.policyDisabled!=='1'){element.dataset.policyWasDisabled=String(element.disabled);element.dataset.policyDisabled='1';}if(!element.disabled)element.disabled=true;}else if(element.dataset.policyDisabled==='1'){element.disabled=element.dataset.policyWasDisabled==='true';delete element.dataset.policyDisabled;}}
 $('device-check').inert=guest&&!may('devices');if(guest&&!may('devices'))$('device-check').open=false;
 $('arrival-sound-setting').hidden=guest;
 $('record-preview').controls=!guest||may('recording');if(guest&&!may('recording'))$('record-preview').pause();
 syncRecordingButton();roomChat.render();chatFab?.refresh();
 $('add-audio').disabled=audioAdding||closed||!may('sources')||!may('microphone');
 $('record-direct').disabled=!window.showSaveFilePicker||!may('recording');$('record-file').disabled=!may('recording');
 if(guest&&!may('layout'))videoLayout.reset();if(guest&&videoFullscreen.card&&!stageShows(guestPolicy.state.stage,videoFullscreen.card.dataset.member,videoFullscreen.card.dataset.source))void videoFullscreen.exit();if(guest&&!mayPresentation()){void videoFullscreen.exit();void pictureInPicture.exit().catch(reportError);}for(const view of videoLayout.views.values()){const blocked=guest&&!mayPresentation();view.element.disablePictureInPicture=blocked;if(blocked)view.element.removeAttribute('autopictureinpicture');else view.element.setAttribute('autopictureinpicture','');}videoLayout.setStage(guestPolicy.state.stage,session);if(guest&&!may('screenControl')&&(remoteControl.owner||remoteControl.requested||remoteControl.remote.size))void remoteControl.revoke();
 if(guest&&!effectivePermissions({...guestPolicy.state,controlsLocked:false},session).recording&&roomRecorder?.active)void stopRecording();policyUI.refresh(policyPeers());callMenus?.refresh();sharedBrowser?.refresh();guestControlLock.refresh();videoSplits?.refresh();workspace.refreshVideoOrder();
}
for(const type of ['click','input','change','keydown'])document.addEventListener(type,event=>{if(session?.role!=='guest'||closed)return;const control=event.target.closest?.('[data-guest-feature]');if(control&&blockedFeature(event.target)){event.preventDefault();event.stopImmediatePropagation();notice('Diese Bedienung steuert gerade dein Gastgeber.');}},true);
const policyObserver=observeGuestPolicy({root:$('session'),apply:applyGuestPolicy,enabled:()=>session?.role==='guest'});
const workspace=mountSessionWorkspace({onRecordClose:closeRecordingPreview,canReorder:()=>may('layout'),onVideoLayout:()=>videoSplits?.refresh(),docking:()=>videoSplits});
if(typeof native?.sharedBrowserImportPasswords==='function'){
 const passwordImport=document.createElement('div');passwordImport.className='password-import';
 const importTitle=document.createElement('p');importTitle.textContent='Passwörter für den internen Browser';importTitle.className='muted';passwordImport.append(importTitle);
 // UX155: direct Mac import (Chrome/Firefox, no file) plus the existing CSV file path.
 for(const[source,label]of[['chrome','Direkt aus Chrome'],['firefox','Direkt aus Firefox'],[null,'Aus Datei (CSV)']]){
  const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=label;
  button.onclick=()=>void native.sharedBrowserImportPasswords(source).then(message=>{if(message)notice(message);}).catch(error=>notice(error.message));
  passwordImport.append(button);
 }
 $('room-settings').append(passwordImport);
}

const autoLayout=document.createElement('button');autoLayout.type='button';autoLayout.id='quick-auto-layout';autoLayout.className='secondary';autoLayout.dataset.guestFeature='layout';autoLayout.hidden=true;setControlIcon(autoLayout,'autoLayout','Videos wieder automatisch anordnen');$('session-tools').append(autoLayout);autoLayout.onclick=()=>videoSplits?.reset();
// People are recognised by name and role, because every lesson hands out new member ids.
function layoutIdentity(card){
 if(!session||closed)return null;if(card.id.startsWith('local-'))return{member:session.id,self:true,role:session.role,name:session.name,kind:card.id.startsWith('local-screen')?'screen':'camera',join:0};
 const peer=peers.get(card.dataset.member);if(!peer?.member?.name)return null;const kind=card.classList.contains('participant-placeholder')?'camera':peer.videoState?.sources.get(card.dataset.mid)?.kind;
 return kind?{member:peer.id,self:false,role:peer.member.role,name:peer.member.name,kind,join:peer.joinOrder}:null;
}
videoSplits=mountVideoSplits({root:$('videos'),allowed:()=>may('layout'),memory:new LayoutMemory((()=>{try{return localStorage;}catch{return null;}})()),roomKey:()=>!closed&&mediaScope.active?session?.room??null:null,identify:layoutIdentity,order:workspace.videoOrder,onManual:value=>{autoLayout.hidden=!value||!may('layout');}});
mountBugReport({button:$('report-bug'),save:text=>{if(closed||session?.role!=='host')throw Error('Nur im eigenen Raum verfügbar.');return sessionActivity.bug(text,[session?.name,...[...peers.values()].map(peer=>peer.member.name)]);}});
latencyIndicator=mountLatencyIndicator({anchor:$('permissions')});
const audioPrioritySetting=mountAudioPrioritySetting({root:policyUI.options,toolbar:$('session-tools'),onError:reportError,policy:guestPolicy,member:()=>session,save:savePolicy,onChanged:()=>applyGuestPolicy()});
function remoteSourceState(peer,source){
 const setting=remoteMix.settings(peer.id,source.id),player=players.get(peer.id+':'+source.id),speech=[...(peer.speechViews?.values()??[])].find(entry=>entry.stream===source.stream),node=source.mode==='speech'?speech?.view.card.audioGraph?.gain:player?.gain;
 const owner=source.mode==='speech'?speech?.view.card.audioGraph:player;let peak=0;
 if(source.mode==='speech'&&speech?.receiveInput){
  const raw=nativeReceivePeak(speech.receiveInput,performance.now());
  peak=source.unavailable?0:raw*remoteMix.gain(peer.id,source.id)*nativeSenderGain(source,speech);
 }else if(source.mode==='speech'){
  peak=owner?.peak()??0;
 }else if(node&&context&&owner){
  if(owner.overviewMeter?.node!==node){owner.overviewMeter?.analyser.disconnect();// ~90 ms window (28.11.2026): 256 samples (~6 ms) missed short sounds (clicks, attacks, a test beep) and showed 0 while the player played.
const analyser=context.createAnalyser();analyser.fftSize=4096;node.connect(analyser);owner.overviewMeter={node,analyser,samples:new Float32Array(4096)};}
  const meter=owner.overviewMeter,now=typeof performance==='object'?performance.now():NaN;if(Number.isFinite(now)&&now-(meter.at??-Infinity)<80)peak=meter.peak??0;else{meter.analyser.getFloatTimeDomainData(meter.samples);for(const sample of meter.samples)peak=Math.max(peak,Math.abs(sample));meter.peak=peak;meter.at=now;}
 }
 return {...setting,peak,allowed:may('receiveMix'),muteAllowed:may('receiveMute')};
}
const sourceOverviewRoot=document.createElement('div');sourceOverviewRoot.id='source-overview';sourceOverviewRoot.setAttribute('aria-label','Video- und Audioquellen');$('gallery-stage').append(sourceOverviewRoot);
function audioSourceRows(){return allSourceRows().filter(row=>row.kind==='audio');}
const sourceOverview=mountSourceOverview({root:sourceOverviewRoot,onError:reportError,rows:()=>allSourceRows().filter(row=>row.kind==='video'||!(typeof tileMeters==='object'&&tileMeters.shows(row.id)))});
let cachedSourceRows=null;
function allSourceRows(){
 if(cachedSourceRows)return cachedSourceRows;
 const rows=[];for(const view of videoLayout.views.values()){if(session?.role==='guest'&&guestPolicy.state.stage?.locked&&!guestPolicy.state.stage.sources.some(source=>source.member===view.card.dataset.member&&source.source===view.card.dataset.source))continue;rows.push({id:'video-'+view.card.id,name:view.card.querySelector('p')?.textContent??view.name,kind:'video'});}
 for(const source of sources.values())rows.push({id:'own-'+source.id,name:'Du · '+source.name,kind:'audio',state:()=>({db:source.gainDb??0,muted:source.muted||source.programPaused===true,peak:source.muted||source.programPaused?0:source.meter?.peak??0,allowed:may('sourceMix'),muteAllowed:may('microphone')&&!source.programPlaybackPending&&!source.programPaused}),gain:db=>{if(!may('sourceMix'))return;source.graph?.setGainDb(db);source.gainDb=db;renderSources();announceSources();},mute:()=>{if(!may('microphone'))return;if(source.program){void setProgramSourceMuted(source,!source.muted).catch(reportError);return;}source.muted=!source.muted;source.stream.getAudioTracks()[0].enabled=!source.muted&&!source.unavailable;publishSource(source.id,mode==='lossless'&&!source.muted);renderSources();announceSources();refreshQuickMedia();}});
 // Guests control only their own microphone (Rafael 28.11.2026).
 for(const peer of peers.values())if(session?.role!=='guest')for(const source of remoteMix.sources(peer.id))rows.push({id:peer.id+':'+source.id,name:peer.member.name+' · '+source.name+(session?.role==='host'&&peer.member.role==='guest'&&source.inputOverload&&!source.muted&&!source.unavailable?' · ⚠ Gain am Gerät zu hoch':''),kind:'audio',state:()=>remoteSourceState(peer,source),gain:db=>{if(!may('receiveMix'))return;remoteMix.set(peer.id,source.id,{...remoteMix.settings(peer.id,source.id),db});applyRemoteMix(peer,source.id);renderRemoteSources();},mute:()=>{if(!may('receiveMute'))return;const setting=remoteMix.settings(peer.id,source.id);remoteMix.set(peer.id,source.id,{...setting,muted:!setting.muted});applyRemoteMix(peer,source.id);renderRemoteSources();}});
 return rows;
}
setInterval(()=>{if(!closed&&session&&!$('session').hidden){cachedSourceRows=null;try{cachedSourceRows=allSourceRows();sourceOverview.refresh();videoControls.refresh();guestVideoControls?.refresh();if(typeof tileMeters!=='undefined')tileMeters.refresh();}finally{cachedSourceRows=null;}}},100);

const participantPlaceholders=new Map();
function shownAudioMode(){return session?.role==='host'?(participantAudioMode(guestPolicy.state,session.id)??mode):mode;}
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
    ...(!peer.mobile&&(peer.nativeControl||peer.controllable)?[{id:'control',icon:'control',label:controlling?'Bildschirmsteuerung beenden':remoteControl.requested===peer.id?'Bildschirmsteuerung angefragt':'Bildschirmsteuerung anfragen',pressed:controlling,disabled:!controlling&&(!peer.nativeControl&&!peer.controllable||!!remoteControl.requested),run:()=>{if(controlling)remoteControl.stopRemote(peer.id);else if(!remoteControl.request(peer.id))throw Error('Bildschirmsteuerung konnte nicht angefragt werden.');}}]:[]),
    {id:'hide',icon:'hide',label:'Video verbergen',run:()=>videoLayout.hideSource(view.card)},
    {id:'remove',icon:'leave',label:'Teilnehmer entfernen: '+peer.member.name,run:event=>participantRemoval.confirm(peer.id,event)},...(removeVideoAction(view)?[removeVideoAction(view)]:[])];
  },mix:()=>peers.get(peer.id)!==peer?[]:remoteMix.sources(peer.id).filter(source=>typeof tileMeters!=='object'||!tileMeters.shows(peer.id+':'+source.id)).map(source=>({id:source.id,name:source.name,...remoteSourceState(peer,source),send:{db:source.gainDb,muted:source.muted,allowed:!source.unavailable,gain:db=>participantControls.request(peer.id,'gain',{source:source.id,gain:db}),mute:()=>participantControls.request(peer.id,source.muted?'unmute':'mute',{source:source.id})},gain:db=>{remoteMix.set(peer.id,source.id,{...remoteMix.settings(peer.id,source.id),db});applyRemoteMix(peer,source.id);renderRemoteSources();},mute:()=>{const setting=remoteMix.settings(peer.id,source.id);remoteMix.set(peer.id,source.id,{...setting,muted:!setting.muted});applyRemoteMix(peer,source.id);renderRemoteSources();}}))});
 }
 for(const view of videoLayout.views.values())if(view.card.dataset.member===session.id&&view.card.isConnected)result.push({key:view.card.id,card:view.card,element:view.element,peer:session.id,name:'Du',presentation:()=>[...videoLayout.views.values()].find(value=>value.card===view.card),controls:()=>[participantModeControl(session.id),...[['microphone','microphone','quick-microphone'],['receive','speaker','quick-output'],['camera','camera','quick-camera'],...(!mobileClient?[['screen','screen','quick-screen']]:[])].map(([id,icon,key])=>{const button=$(key),pressed=button.getAttribute('aria-pressed')==='true';return{id,icon,label:button.getAttribute('aria-label'),pressed,off:!pressed,disabled:button.disabled,run:()=>button.onclick()};}),{id:'chat',icon:'chat',label:'Chat',workspacePane:'chat',run:()=>$('quick-chat').onclick()},{id:'hide',icon:'hide',label:'Video verbergen',run:()=>videoLayout.hideSource(view.card)},...(removeVideoAction(view)?[removeVideoAction(view)]:[])]});
 for(const [id,card]of participantPlaceholders)if(!wanted.has(id)){card.remove();participantPlaceholders.delete(id);}
 return result;
}
const videoControls=mountVideoControlOverlays({views:participantControlViews,onError:reportError});

const chatBadge=document.createElement('span');chatBadge.className='chat-unread';chatBadge.hidden=true;$('quick-chat').append(chatBadge);
const notificationRoute=()=>audio.running&&audio.destination?{context:audio.context,destination:audio.destination}:null;
const chatSound=new ArrivalSound(qaVirtualBrowserOutput?qaSilentContext:undefined,notificationRoute,undefined,()=>playNativeNotification('chat')),chatSoundSetting=document.createElement('label'),chatSoundToggle=document.createElement('input');chatSoundToggle.type='checkbox';chatSoundSetting.className='setting-switch';chatSoundToggle.setAttribute('role','switch');chatSoundToggle.setAttribute('aria-label','Chat-Hinweiston');settingLabel(chatSoundSetting,'chatSound','Chat-Hinweiston');chatSoundSetting.append(chatSoundToggle);policyUI.options.append(chatSoundSetting);
const chatSoundKey=()=> '8020-chat-sound:'+session?.room;
function syncChatSound(){try{chatSoundToggle.checked=localStorage.getItem(chatSoundKey())!=='off';}catch{chatSoundToggle.checked=true;}}
chatSoundToggle.onchange=()=>{try{localStorage.setItem(chatSoundKey(),chatSoundToggle.checked?'on':'off');}catch(error){reportError(error);}};
window.addEventListener('pointerdown',()=>{if(!closed)void chatSound.arm().catch(()=>{});},{capture:true});
const chatUnread=new ChatUnread({onChange:count=>{chatBadge.textContent=String(count);chatBadge.hidden=count===0;$('quick-chat').setAttribute('aria-label',count?'Chat: '+count+' ungelesene '+(count===1?'Nachricht':'Nachrichten'):'Chat');},onIncoming:()=>{syncChatSound();if(chatSoundToggle.checked)void chatSound.play().catch(()=>{});}});
const chatVisible=()=>!document.hidden&&!$('settings-dock').hidden&&!$('chat-settings').hidden;
const chatLinks=mountChatLinks({root:$('chat-settings'),native,openInternal:url=>{if(!may('screenShare'))throw Error('Browserfreigabe wurde gesperrt.');return sharedBrowser?.openURL(url);},allowed:()=>mediaScope.active&&!closed&&!!session&&!session.waiting&&may('chat'),onError:reportError});
// Rafael 06.12.2026: host chat lock = guests read only; the server rejects guest writes while it is on.
// The host's chat lock follows the chat button into the fullscreen bar.
function fullscreenChatLock(){const lock=$('chat-lock');return session?.role==='host'&&lock?[lock]:[];}
async function setChatReadOnly(on){if(session?.role!=='host')return;try{const result=await savePolicy({chatReadOnly:on===true});if(result?.policy?.chatReadOnly===(on===true))globalThis.connectSessionLog?.event('chat-lock',{on:on===true});applyGuestPolicy();}catch(error){reportError(error);}}
const roomChat=mountRoomChat({root:$('chat-settings'),access:()=>closed?null:session,allowed:()=>mediaScope.active&&!closed&&may('chat'),writable:()=>session?.role==='host'||guestPolicy.state.chatReadOnly!==true,url:serviceURL('/api/chat'),onTyping:names=>$('quick-chat')?.classList.toggle('chat-typing-active',names.length>0),onMessages:(messages,options)=>{syncChatSound();chatUnread.update(messages,{...options,visible:chatVisible()});}});
new MutationObserver(()=>{if(chatVisible())chatUnread.read();}).observe($('settings-dock'),{attributes:true,subtree:true,attributeFilter:['hidden']});document.addEventListener('visibilitychange',()=>{if(chatVisible())chatUnread.read();});

const pictureInPicture=new PictureInPicture({onState:(_,active)=>{if(active)notice('Bild-in-Bild aktiv.');else if($('notice').textContent==='Bild-in-Bild aktiv.')notice('Bild-in-Bild beendet.');}});
const androidPictureInPicture=new AndroidPictureInPicture({
 bridge:androidCallAudio,allowed:()=>!closed&&mediaScope.active&&mayPresentation(),
 hostVideo:()=>{
  if(session?.role!=='guest')return null;
  const hostViews=[...videoLayout.views.values()].filter(view=>view.card.dataset.role==='host'&&!view.card.hidden);
  return (hostViews.find(view=>view.element.videoWidth>0)??hostViews[0])?.element??null;
 }
});
const enterPictureInPicture=element=>androidCallAudio?androidPictureInPicture.enter(element):pictureInPicture.enter(element);
async function openPictureInPicture(element){if(!mayPresentation())return;try{if(androidCallAudio)await enterPictureInPicture(element);else await pictureInPicture.toggle(element);if(pictureInPicture.active(element))await videoFullscreen.exit();}catch(error){notice(error.message);}}
const videoFullscreen=new VideoFullscreen({onPictureInPicture:enterPictureInPicture,onError:error=>notice(error.message),controls:()=>mobileClient?(session?.role==='guest'?[mobileCallBar,$('quick-chat')]:[$('session-tools'),...(mobileCallBar.isConnected?[mobileCallBar]:[]),$('quick-chat'),...fullscreenChatLock()]):[$('quick-microphone'),$('quick-camera'),$('quick-chat'),...fullscreenChatLock()],dock:$('settings-dock'),hideSettings:()=>workspace.hide()});
const sharedBrowserStreams=new WeakSet();
let browserSyncDelayMs=0,browserVideoDelayMs=null;
async function shareBrowserWindow(sourceId){
 const ticket=mediaScope.ticket();
 if(!may('screenShare'))throw Error('Bildschirmfreigabe wurde gesperrt.');
 if(screenStream&&screenMemory.id(screenStream)===sourceId&&screenStream.getVideoTracks()[0]?.readyState==='live'){if(screenPaused)await togglePrimaryScreen();return screenStream;}
 for(const [id,row]of extraScreens.entries)if(screenMemory.id(row.stream)===sourceId&&row.stream.getVideoTracks()[0]?.readyState==='live'){if(!row.active)extraScreens.resume(id);return row.stream;}
 const until=performance.now()+5000;let found=false;do{found=(await screenMemory.list()).some(v=>v.id===sourceId);mediaScope.assert(ticket);if(found)break;await new Promise(r=>setTimeout(r,150));}while(performance.now()<until);
 if(!found)throw Error('Browserfenster ist noch nicht als Fensterquelle verfügbar.');
 const stream=await screenMemory.select(sourceId);sharedBrowserStreams.add(stream);try{mediaScope.assert(ticket);if(!may('screenShare'))throw Error('Bildschirmfreigabe wurde gesperrt.');if(!screenStream)await installScreenStream(stream,ticket,++screenSerial);else extraScreens.adopt(stream);return stream;}catch(error){stream.getTracks().forEach(t=>t.stop());throw error;}
}
// Teacher asks for control while nothing or a window is shared: share the main display (16.12.2026).
let controlShareStream=null;
async function shareWholeScreenForControl(teacher){
 if(!native?.screenSources||mobileClient)throw Error('Bildschirmfreigabe wird auf diesem Gerät nicht angeboten.');
 if(!may('screenShare'))throw Error('Bildschirmfreigabe ist in diesem Raum gesperrt.');
 const capability=await native.capabilities();if(!capability.screen){await native.permissions?.();throw Error('Beim Gast fehlt noch die Freigabe „Bildschirmaufnahme“. Die Einrichtung ist dort jetzt offen; danach bitte erneut anfragen.');}
 const sources=(await native.screenSources()).filter(source=>source.id.startsWith('screen:')&&source.enabled!==false);if(!sources.length)throw Error('Kein Bildschirm zum Teilen gefunden.');
 if(screenStream&&!screenControllable)await stopPrimaryScreen();
 const stream=await shareBrowserWindow(sources[0].id);controlShareStream=stream;
 for(let i=0;i<40&&!remoteControl.share;i++)await new Promise(r=>setTimeout(r,100));
 // Starting a share rebuilds the connection to the teacher: grant only once it has settled (open control channel for 2 s),
 // or the grant and its leases would travel on the closing connection.
 let steady=0;for(let i=0;i<150&&steady<20;i++){await new Promise(r=>setTimeout(r,100));const peer=peers.get(teacher);steady=peer?.pc?.connectionState==='connected'&&peer.control?.readyState==='open'?steady+1:0;}
 return true;
}
async function unshareWholeScreenForControl(){const stream=controlShareStream;controlShareStream=null;if(stream&&stream.getVideoTracks()[0]?.readyState==='live')await unshareBrowserWindow(stream);}
async function unshareBrowserWindow(stream){try{await screenMemory.forget([stream]);}finally{if(screenStream===stream)await stopPrimaryScreen();else{const row=[...extraScreens.entries].find(([,v])=>v.stream===stream);if(row)extraScreens.remove(row[0]);else stream.getTracks().forEach(t=>t.stop());}refreshQuickMedia();}}
const sharedBrowserAudio=typeof native?.sharedBrowserArmAudio==='function'?new SharedBrowserAudio({native,media:navigator.mediaDevices,
 // 2.12.2026: Chrome's sound device is opened by the native audio helper (own process, ~2 s) – opening it in the page took
 // 10–117 s and meanwhile kept guests' sound from playing. Falls back to the page only if the native way is missing.
 openNative:nativeAudioInputs.supported?async label=>{const find=()=>[...nativeAudioInputs.catalog.values()].find(d=>typeof d.name==='string'&&d.name.startsWith(label));let device=find();
 // Refresh only if missing, and without touching catalogFault (a slow list must not block microphone recovery).
 if(!device){try{await nativeAudioInputs.readDevices(await navigator.mediaDevices.enumerateDevices());}catch{}device=find();}if(!device)return null;
 const opened=await nativeAudioInputs.open(device.id,{channel:null}),info=nativeInputFor(opened.stream);return{...opened,onFault:callback=>info?.onFault?.(callback)};}:null,openBus:async()=>createBrowserAudioBus(await audioContext(),{onError:reportError,onPitchActive:active=>{browserPitchActive=active;for(const peer of peers.values())void refreshVideoSenders(peer);}}),adopt:(stream,{signal})=>registerSource(stream,()=>{},{signal,program:true,ticket:mediaScope.ticket(),initial:{name:'Browser'},assertAllowed:()=>{if(closed||!may('screenShare'))throw Error('Browserfreigabe beendet.');}}),release:source=>removeSource(source.id),setPaused:(source,paused)=>programPlayback.set(source,{paused}),onError:reportError}):null;
const localBrowserAudio=sharedBrowserAudio?createLocalBrowserAudio({native,media:navigator.mediaDevices,onError:reportError}):null;
const mobileBrowser=mobileLessonBrowserBridge(window);
sharedBrowser=mobileBrowser?mountMobileLessonBrowser({toolbar:$('session-tools'),bridge:mobileBrowser,
 allowed:()=>!closed&&mediaScope.active&&!!session&&!session.waiting&&(session.role==='host'||
  controlLockAllows(guestPolicy.state,'browser')&&guestPolicy.state.participants?.[session.id]?.locked!==true),onError:reportError}):
 mountSharedBrowser({audio:sharedBrowserAudio,localAudio:localBrowserAudio,toolbar:$('session-tools'),native,allowed:()=>!closed&&!!session&&!session.waiting&&may('screenShare'),share:shareBrowserWindow,unshare:unshareBrowserWindow,onError:reportError});
const prejoinBrowser=mobileBrowser?null:mountPrejoinBrowser({root:$('prejoin-right'),native,share:async()=>{// The room confirms access shortly after entering; share once that allows it.
 for(let i=0;i<60&&!closed;i++){const group=$('shared-browser-controls');if(group&&!group.hidden&&session&&!session.waiting){// The window can need a moment to appear among the window sources.
  for(let attempt=0;attempt<4&&!closed;attempt++){await sharedBrowser?.openURL?.();if($('quick-shared-browser')?.getAttribute('aria-pressed')==='true')return;await new Promise(resolve=>setTimeout(resolve,2000));}return;}await new Promise(resolve=>setTimeout(resolve,500));}},inCall:()=>document.body.classList.contains('in-call'),onError:reportError});
if(prejoinBrowser)new MutationObserver(()=>prejoinBrowser.check()).observe(document.body,{attributes:true,attributeFilter:['class']});

function refreshQuickMedia(){
 syncAndroidCallAudio();
 sharedBrowser?.refresh();
 if(typeof syncBrowserVideoDelay==='function')syncBrowserVideoDelay();
 const microphone=$('quick-microphone'),camera=$('quick-camera');if(!microphone||!camera)return;const screen=$('quick-screen');if(screen){const shared=!!screenStream&&!screenPaused||!!extraScreens?.streams().length;setControlIcon(screen,'screen',shared?'Bildschirmfreigaben beenden':'Bildschirm teilen');screen.setAttribute('aria-pressed',String(shared));}
 const audible=[...sources.values()].some(source=>!source.program&&!source.muted&&!source.unavailable);
 setControlIcon(microphone,'microphone',audible?'Mikrofon ausschalten':'Mikrofon einschalten',{off:!audible});microphone.setAttribute('aria-pressed',String(audible));callMenus?.refresh();
 setControlIcon(camera,'camera',cameraStream||extraCameras?.entries.size?'Kameras ausschalten':'Kameras einschalten',{off:!cameraStream&&!extraCameras?.entries.size});camera.setAttribute('aria-pressed',String(!!cameraStream||!!extraCameras?.entries.size));
}
async function setMicrophoneEnabled(enabled,{authority}={}){
 const serial=++microphoneToggleVersion,ticket=mediaScope.ticket();preferredDevices.microphoneEnabled=enabled;
 const selected=preferredDevices.inputs??[];
 const selectedLive=selected.length>0&&selected.every(id=>[...sources.values()].some(source=>!source.synthetic&&!source.program&&!source.unavailable&&(source.deviceId===id||source.stream.getAudioTracks()[0]?.getSettings().deviceId===id)&&source.stream.getAudioTracks().some(track=>track.readyState==='live')));
 if(enabled&&!selectedLive){await devices();await restoreSelectedAudioInputs(authority);}
 mediaScope.assert(ticket);if(serial!==microphoneToggleVersion)throw Error('Eine neuere Mikrofonänderung hat Vorrang.');if(!audioAllowed('microphone',authority))throw Error('Mikrofonbedienung wurde inzwischen gesperrt.');
 if(enabled&&![...sources.values()].some(source=>!source.program&&!source.unavailable&&source.stream.getAudioTracks().some(track=>track.readyState==='live')))throw Error('Kein aktiver Audioeingang. Bitte ein verfügbares Mikrofon auswählen.');
 for(const source of sources.values()){if(source.program)continue;source.muted=!enabled;source.stream.getAudioTracks()[0].enabled=enabled&&!source.unavailable;publishSource(source.id,mode==='lossless'&&enabled&&!source.unavailable);}
 renderSources();announceSources();refreshQuickMedia();
}
$('quick-microphone').onclick=async()=>{
 if(!may('microphone'))return;
 if(![...sources.values()].some(source=>!source.program)){callMenus?.open('microphone');return;}
 const enabled=![...sources.values()].some(source=>!source.program&&!source.muted&&!source.unavailable);
 try{await setMicrophoneEnabled(enabled);notice(enabled?'Mikrofone eingeschaltet.':'Mikrofone ausgeschaltet.');}catch(error){reportError(error);refreshQuickMedia();}
};
$('quick-camera').onclick=async()=>{
 if(!may('camera'))return;
 if(cameraStream||extraCameras?.entries.size)$('stop-camera').onclick();
 else{
  if(!preferredDevices.camera){callMenus?.open('camera');return;}
  preferredDevices.cameraEnabled=true;
  await queueSelectedDevices({inputs:false,cameras:true,outputs:false});
 }
 refreshQuickMedia();
};
refreshQuickMedia();
const arrivalSound=new ArrivalSound(qaVirtualBrowserOutput?qaSilentContext:undefined,notificationRoute,async context=>{
 if(audio.qaNativeMirrorOnly){if(context.sinkId?.type!=='none')throw Error('QA_NATIVE_MIRROR_NOTIFICATION_SINK');return;}
 if(qaVirtualBrowserOutput&&!audio.outputPlan().ids.length)audio.setOutputCatalog(await navigator.mediaDevices.enumerateDevices());
 const [id]=audio.outputPlan().ids;
 if(qaVirtualBrowserOutput&&(!id||typeof context.setSinkId!=='function'))throw Error('Prüfausgang ist nicht bestätigt.');
 if(typeof context.setSinkId==='function'&&context.sinkId!==(id??'')){
  await audio.outputDeadline(context.setSinkId(id??''));
  if(context.state==='suspended')await audio.outputDeadline(context.resume());
  if(context.sinkId!==(id??'')||audio.outputPlan().ids[0]!==id)throw Error('Hinweiston-Ausgang wurde nicht bestätigt.');
 }
},()=>playNativeNotification('arrival'));
if(qaNativeMirrorRequested)window.__qaPlayRoomNotification=async notification=>{const before=window.__qaNativeNotificationReceipts?.length??0;if(notification==='arrival')await arrivalSound.play();else if(notification==='chat')await chatSound.play();else throw Error('QA_NOTIFICATION_KIND');const receipts=window.__qaNativeNotificationReceipts??[];return{suppressed:receipts.length===before,receipt:receipts.length===before?null:receipts.at(-1)};};
if(qaNativeMirrorRequested)window.__qaCloseNativeNotice=async()=>{
 if(nativeOpusReceive.entries.size||nativeNoticeOutput.starting)throw Error('QA_NOTICE_OUTPUT_STILL_IN_USE');
 if(!nativeNoticeOutput.session)return null;
 const receipt=await native.nativeAudioStop(nativeNoticeOutput.session.id);nativeNoticeOutput.session=null;return receipt;
};
if(qaNativeMirrorRequested)window.__qaNativeNoticeStatus=()=>({ready:!!nativeNoticeOutput.session,outputHardware:nativeNoticeOutput.session?.outputHardware??null,lastCancel:nativeNoticeOutput.lastCancel??null,lastRelease:nativeNoticeOutput.lastRelease??null});
const waitingSound=mountWaitingSoundSetting({button:$('enable-arrival-sound'),root:policyUI.options,status:$('arrival-sound-status'),sound:arrivalSound,room:()=>session?.room,storage:localStorage});
const hdSetting=document.createElement('label'),hdToggle=document.createElement('select');hdSetting.className='setting-switch';settingLabel(hdSetting,'hd','Audiomodus');hdToggle.setAttribute('aria-label','Audiomodus');for(const item of audioModes){const option=document.createElement('option');option.value=item.id;option.textContent=item.label;hdToggle.append(option);}hdSetting.append(hdToggle);policyUI.options.append(hdSetting);hdToggle.onchange=async()=>{hdToggle.disabled=true;try{await sessionAudioMode.choose(hdToggle.value);}catch(error){reportError(error);}finally{hdToggle.value=shownAudioMode();hdToggle.disabled=false;}};hdToggle.value=shownAudioMode();
policyUI.group();
async function admitWaiting(input){const response=await fetch(serviceURL('/api/admit'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},body:JSON.stringify(input),signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok)throw Error(value.error??'Anfrage abgelehnt.');notice(value.admitted.length+' Teilnehmer hereingelassen.');return value;}
const waitingUI=mountWaitingRoom({root:$('waiting-dialog'),sound:waitingSound,admit:admitWaiting,onEvent:(kind,value)=>globalThis.connectSessionLog?.event('waiting-room',{kind,...value})});
$('show-waiting-room').onclick=()=>waitingUI.show();

const roomActions=new RoomActions({url:action=>serviceURL('/api/'+action),storage:sessionStorage,onState:value=>{$('room-action-status').textContent=roomActionStatus(value);$('room-action-status').hidden=!$('session').hidden&&!value.pending;}});roomActions.start();
const accessRequest=new AccessRequest({url:action=>serviceURL(action==='enter'?'/api/enter':action==='create'?'/api/rooms':action==='owner'?'/api/owner':action==='host-password'?'/api/host-password':'/api/join'),storage:sessionStorage,onState:state=>notice(state==='waiting'?'Antwort noch nicht angekommen. Derselbe Zugangsversuch wird automatisch wiederholt.':'Raumzugang wird angefordert …')});
let joinPreparation=null,hostPasswordEntry=null;globalThis.connectJoinAttempt=joinAttemptId();
// 28.11.2026: a guest stuck at "Raumverbindung wird hergestellt" for 25 s tells the host (no error is thrown there);
// reaching the waiting room or the call later removes that line again.
function watchJoinHang(room,name){const attempt=globalThis.connectJoinAttempt;if(!attempt||typeof reportJoinFailure!=='function')return;const started=Date.now();let reported=false;// The server's "waiting" message is the waiting room (#waiting-message is never shown; fixed 28.11.2026).
const reached=()=>document.body.classList.contains('in-call')||globalThis.connectGuestWaiting===true;const timer=setInterval(()=>{if(closed){clearInterval(timer);return;}if(reached()){clearInterval(timer);if(reported)void reportJoinFailure({url:serviceURL('/api/join-failure'),room,attempt,name,reason:'resolved'});return;}if(!reported&&Date.now()-started>25000){reported=true;globalThis.connectSessionLog?.event('join-failed',{reason:'stuck'});void reportJoinFailure({url:serviceURL('/api/join-failure'),room,attempt,name,reason:'stuck'});}if(Date.now()-started>600000)clearInterval(timer);},2000);}const joinFailureNotices=mountJoinFailureNotices({document});
// Rafael 28.11.2026: an admitted guest whose connection does not stand after 30 s is shown to the host with the
// reason the host can see (connection/ICE state); the line disappears as soon as the connection stands.
const linkLabels=new Set();
setInterval(()=>{try{
 if(closed||!session||session.role!=='host'){joinFailureNotices.local([]);return;}
 const now=Date.now(),list=[];
 for(const peer of peers.values()){if(peer.member?.role!=='guest'||peer.removing)continue;const state=peer.pc?.connectionState,ice=peer.pc?.iceConnectionState;
  if(state==='connected'&&peer.control?.readyState==='open'){peer.lastLinked=now;continue;}
  const since=peer.lastLinked??peer.createdAt??now;if(now-since<30000)continue;
  const text=state==='failed'||ice==='failed'?'das Netzwerk blockiert die Verbindung (Firewall, VPN oder Schulnetz)':state==='connected'?'verbunden, aber der Steuerkanal öffnet nicht':state==='disconnected'?'Verbindung unterbrochen, wird neu aufgebaut':state==='connecting'||ice==='checking'?'Verbindungsaufbau hängt (Netzwerk oder Firewall)':'der Gast hat noch keine Verbindung aufgebaut (Seite hängt oder Freigaben offen)';
  list.push({attempt:'link-'+peer.id,admitted:true,name:peer.member.name,reason:'link',text,at:since});
  const key=peer.id+':'+text;if(!linkLabels.has(key)){linkLabels.add(key);globalThis.connectSessionLog?.event('guest-link-missing',{state:String(state),ice:String(ice),seconds:Math.round((now-since)/1000)});}}
 joinFailureNotices.local(list);
}catch{}},5000);
$('cancel-access').onclick=()=>{joinPreparation?.abort();accessRequest.stop();};
$('room-form').onsubmit = async event => {
  event.preventDefault();if(joinPreparation)return; notice('');void audio.activate().catch(()=>{});void waitingSound.arm().catch(()=>{}); let action = event.submitter?.value??(roomId?'join':'enter');let joinTarget=$('room').value.trim();
  if(action==='join'||action==='owner'||action==='enter'&&joinTarget){try{joinTarget=parseRoomTarget(joinTarget,{origins:[serviceOrigin,invitationOrigin]});}catch(error){deviceCheck.resume();notice(error.message);return;}}
  const remembered=savedRooms.find(joinTarget);const ownerKey=pendingOwnerKey||remembered?.ownerKey;if(ownerKey&&['enter','join','owner'].includes(action))action='owner';
  const buttons = [...event.target.querySelectorAll('input,button,select')].filter(element=>element.id!=='cancel-access'); buttons.forEach(b => b.disabled = true);$('cancel-access').hidden=false;const preparation=joinPreparation=new AbortController();
  try {
    let selectedDevices=deviceCheck.selectedDevices();if(joinTarget&&action!=='create'){roomEntry.pending('Raum wird geprüft …');const target=await roomEntry.check();await deviceCheck.ensureRequiredSelections?.(target?.joinRequirements??{},{signal:preparation.signal});selectedDevices=deviceCheck.selectedDevices();const message=joinRequirementMessage(target?.joinRequirements,selectedDevices);if(message)throw Error(message);if(preparation.signal.aborted)throw Error('Beitritt abgebrochen.');}
    await deviceCheck.prepareAutomaticMicrophone?.({signal:preparation.signal});if(preparation.signal.aborted)throw Error('Beitritt abgebrochen.');selectedDevices=deviceCheck.selectedDevices();
    const preparedInputIds=deviceCheck.preparedInputIds?.()??[];deviceCheck.pauseForJoin();roomEntry.pending('Kamera wird vorbereitet …');await deviceCheck.prepareForJoin({signal:preparation.signal});if(preparation.signal.aborted)throw Error('Beitritt abgebrochen.');roomEntry.pending('Raum wird geöffnet …');
    const value=await accessRequest.run(action,{...(globalThis.connectJoinAttempt?{attempt:globalThis.connectJoinAttempt}:{}),name:$('name').value,password:$('use-password').checked?$('password').value:'',room:joinTarget,selectedDevices,...(action==='owner'?{ownerKey}:action==='host-password'?{hostPassword:hostPasswordEntry?.takeCredential(),password:''}:{})});notice('');hostPasswordEntry?.complete();
    prejoinCameras=deviceCheck.takeCameras();const preparedInputs=deviceCheck.takeInputs?.()??[];deviceCheck.stop();session = { ...value, name: $('name').value };entryPreparedAudio={access:session.token,ids:new Set(preparedInputIds),captures:preparedInputs}; $('password').value = '';
    sessionStorage.setItem('8020-session', JSON.stringify(session));sessionStorage.removeItem('8020-pending-access');if(session.role==='guest'&&typeof watchJoinHang==='function')watchJoinHang(joinTarget,$('name').value);updateOwnerLink();try{savedRooms.touch(session);savedRoomsUI?.render();}catch(error){notice('Raumauswahl konnte nicht gespeichert werden: '+error.message);}
    $('entry').hidden = true; $('session').hidden = false; $('lock').hidden = session.role !== 'host'; $('end-room').hidden = session.role !== 'host'; $('room-action-status').hidden=!roomActions.jobs.length; $('room-title').textContent = session.slug??($('name').value + 's Musikraum');roomNameEditor.refresh();
    setSessionEnabled(false);
    history.replaceState(null, '', '/room/' + (session.slug??session.room) + (testMode ? '?test=1' + (channelBridge ? '' : '&audio-worker=0') + (new URLSearchParams(location.search).get('audio-channel-main')==='1'?'&audio-channel-main=1':'')+(smallPackets?'&pcm-small-packets=1':'')+(captureTiming?'&capture-timing=1':'')+(noRetry?'&pcm-no-retry=1':'')+(reliableExperiment?'&pcm-reliable=1':'')+(repairExperiment?'&pcm-repair=1':'')+(preferredTestVideoCodec?'&video-codec=h264':'')+(preferTestRecordingH264?'&record-codec=h264':'')+(nativeRtpReceiveEnabled?'&native-rtp=1':'')+(nativeDirectReceiveEnabled?'&native-direct=1':'')+(nativeDesktopReceiveEnabled?'&native-receive=1':'')+(nativeNetworkEnabled?'&native-network=1':'')+(qaVirtualBrowserOutput?'&qa-virtual-browser-output=1':'')+(lifetime!==60?'&pcm-lifetime='+lifetime:'') : '')); closed = false;if(session.waiting)connect();else loadConfiguration();
  } catch (e) { if(action==='host-password')hostPasswordEntry?.fail(e);deviceCheck.resume();if(joinTarget&&(action==='join'||action==='enter')&&globalThis.connectJoinAttempt&&typeof reportJoinFailure==='function'){const reason=joinFailureReason(e,{requirement:isJoinRequirementMessage(e.message)});globalThis.connectSessionLog?.event('join-failed',{reason});void reportJoinFailure({url:serviceURL('/api/join-failure'),room:joinTarget,attempt:globalThis.connectJoinAttempt,name:$('name').value,reason});}if(isJoinRequirementMessage(e.message)){notice('');showJoinRequirementPrompt(document,e.message,{deviceCheck,onContinue:()=>{const form=$('room-form');form.requestSubmit(event.submitter?.form===form?event.submitter:undefined);}});}else if(action!=='host-password')reportError(e); } finally {if(joinPreparation===preparation)joinPreparation=null;buttons.forEach(b => b.disabled = false);roomEntry.pending(null);$('password').disabled=!$('use-password').checked;$('cancel-access').hidden=true; }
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
   if(source.synthetic||source.program||source.unavailable)continue;
   if(nativeInputFor(source.stream))continue;
   const deviceId=source.deviceId||source.stream.getAudioTracks()[0].getSettings().deviceId;if(!deviceId)throw Error('Audioquelle konnte nicht eindeutig zugeordnet werden.');
   await configureAudioMode({source,constraints:deviceConstraints(deviceId,requestedMode),supported:navigator.mediaDevices.getSupportedConstraints?.()??{},current:()=>!closed&&sources.has(source.id)&&audioAllowed('sources',hostMediaAuthority)&&audioAllowed('microphone',hostMediaAuthority),acquire:()=>acquireAudioSource(deviceId,source.selectedChannel??null,requestedMode),replace:acquire=>sourceSwitch.replace(source.id,acquire)});
  }
 },commit:async requestedMode=>{
  const previous=mode;
  try{for(const source of sources.values())if(!source.unavailable&&!await source.graph.setEchoEnabled(!source.program&&requestedMode==='speech',{allowSilentInput:source.muted===true}))throw Error('Echofilter konnte nicht aktiviert werden.');mode=requestedMode;await syncSourceLevelers([...sources.values()].filter(source=>!source.program),guestPolicy.state,mode);typeof refreshDirectSend==='function'&&refreshDirectSend();for(const source of sources.values())publishSource(source.id,mode==='lossless'&&!source.muted);await Promise.all([...peers.values()].map(peer=>peer.speech.sync()));}
  catch(error){mode=previous;for(const source of sources.values())if(!source.unavailable)await source.graph.setEchoEnabled(!source.program&&previous==='speech',{allowSilentInput:source.muted===true});await syncSourceLevelers([...sources.values()].filter(source=>!source.program),guestPolicy.state,mode);for(const source of sources.values())publishSource(source.id,mode==='lossless'&&!source.muted);throw error;}
  $('mode').value=mode;preferredDevices.mode=mode;rememberDevices();renderSources();
 }
});
$('mode').onchange = async event=>{try{if(typeof session!=='undefined'&&session&&!closed)await sessionAudioMode.choose($('mode').value);else await audioModeController.set($('mode').value);}catch(error){$('mode').value=mode;renderSources();if(event)reportError(error);else throw error;}};
$('start-camera').onclick = async (requested,{valid=()=>true,background=false}={}) => {
  const deviceId=typeof requested==='string'?requested:$('camera').value,previousCameraPreference={camera:preferredDevices.camera,enabled:preferredDevices.cameraEnabled},requestedCap=preferredDevices.cameraCap1440!==false;
  preferredDevices.cameraEnabled=true;preferredDevices.camera=deviceId;writePreferences(localStorage,preferredDevices);
  const serial=++cameraSerial;$('start-camera').disabled=true;$('stop-camera').hidden=false;if(!background)notice('Kamera wird geöffnet …');
  try {
    const ticket=mediaScope.ticket();
    const {stream,format}=await captureCamera({
      media:navigator.mediaDevices,deviceId,
      current:()=>valid()&&serial===cameraSerial&&mediaScope.current(ticket),
      format:track=>requestCameraFormat(track,{profile:preferredDevices.videoProfile,cap:requestedCap}),
      verifyStream:verifyCallCameraStream
    });
    if(!valid()||serial!==cameraSerial||!mediaScope.current(ticket)||preferredDevices.camera!==deviceId){stream.getTracks().forEach(t=>t.stop());return;}
    await installCamera(stream,()=>{},serial,ticket,valid,deviceId);
    if(cameraStream===stream){appliedCameraProfile=preferredDevices.videoProfile;appliedCameraCap=requestedCap;}
    const cameraCard=$('local-camera');if(cameraCard?.dataset)cameraCard.dataset.captureFormat=JSON.stringify({baseline:format.baseline,requested:format.requested,actual:{width:format.actual.width,height:format.actual.height}});
    if(format.warning&&!background)notice(`${format.warning} Tatsächliche Aufnahme: ${format.actual.width ?? '?'} × ${format.actual.height ?? '?'}.`);
    await devices();
  } catch (e) {
    // A host-requested background repair that fails while the current camera still runs must not
    // tell the guest their camera is broken (26.11.2026: persistent false alarm on slow PCs).
    if(background&&cameraStream?.getVideoTracks().some(track=>track.readyState==='live'&&track.enabled))globalThis.connectSessionLog?.event('camera-repair',{ok:false,error:e.cameraTimedOut?'timeout':String(e.name||'Error').slice(0,40)});
    else reportError(e);
    return {ok:false,error:e.message};
  } finally { if(!valid()&&serial===cameraSerial&&preferredDevices.camera===deviceId){preferredDevices.camera=previousCameraPreference.camera;preferredDevices.cameraEnabled=previousCameraPreference.enabled;writePreferences(localStorage,preferredDevices);} $('start-camera').disabled=closed;$('stop-camera').hidden=!cameraStream;refreshQuickMedia(); }
};
$('stop-camera').onclick=()=>{preferredDevices.cameraEnabled=false;stopCamera();rememberDevices();refreshQuickMedia();};
$('camera').onchange=()=>{const previous=preferredDevices.camera;preferredDevices.camera=$('camera').value;if(preferredDevices.cameras)preferredDevices.cameras=[preferredDevices.camera,...preferredDevices.cameras.filter(id=>id!==previous&&id!==preferredDevices.camera)].filter(Boolean);writePreferences(localStorage,preferredDevices);if(mediaScope.active)void queueSelectedDevices({inputs:false,cameras:true,outputs:false});};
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
    watchPrimaryScreenRecovery(stream,owned,serial);
    video(stream,'local-screen',screenMemory.name?.(stream)??'Bildschirm',true);if(!sharedBrowserStreams.has(stream))void promptScreenStage(stream);$('screen').textContent='Freigabe beenden';refreshQuickMedia();for(const peer of peers.values())void refreshVideoSenders(peer);
 return owned;
}
async function adoptPrejoinScreen(){if(!screenPreview?.stream)return;if(!mediaScope.active||closed||!may('screenShare')){screenPreview.stop();void native?.stopShare();return;}const [stream,...additional]=screenPreview.takeAll(),serial=++screenSerial;screenChanging=true;try{await installScreenStream(stream,mediaScope.ticket(),serial);for(const extra of additional)extraScreens.adopt(extra);}catch(error){await stopScreen();reportError(error);}finally{screenChanging=false;$('screen').disabled=closed;}}
function watchScreenTrack(stream,owned,serial){stream.getVideoTracks()[0].onended=()=>{if(screenStream===stream&&screenOwned===owned&&screenSerial===serial){screenHistory.push({id:stream.id,label:screenMemory.name?.(stream)||stream.getVideoTracks()[0]?.label||'Bildschirm'});void stopPrimaryScreen();}};}
function screenSenders(peer){peer.screenSenders??=new ScreenSenders(peer.pc,()=>peers.get(peer.id)===peer&&!peer.removing&&peer.pc.signalingState!=='closed');return peer.screenSenders;}
function swapScreenSource(previous,replacement,current,stillStalled){return replaceScreenPeers(()=>[...peers.values()].map(screenSenders),previous,replacement,current,stillStalled);}
function watchPrimaryScreenRecovery(stream,owned,serial){
 const ownsScreen=()=>!closed&&mediaScope.current(owned.ticket)&&screenStream===stream&&screenOwned===owned&&screenSerial===serial;
 const current=()=>ownsScreen()&&!screenPaused&&stream.getVideoTracks()[0]?.enabled!==false;
 // Pausing inhibits recovery, but the same owned stream must remain watched
 // after the user resumes it.
 owned.addCleanup(screenMemory.watch(stream,{current:ownsScreen,replace:async (replacement,stillStalled)=>{
  const adopted=await renewOwnedScreen({stream,owned,replacement,scope:mediaScope,current,stillStalled,swap:swapScreenSource,commit:next=>{screenOwned=next;}});
  if(!adopted)return false;
  if(closed||screenStream!==stream||screenSerial!==serial||!mediaScope.current(owned.ticket))return true;
  watchScreenTrack(stream,screenOwned,serial);watchPrimaryScreenRecovery(stream,screenOwned,serial);
  video(stream,'local-screen',screenMemory.name(stream),true);refreshQuickMedia();callMenus?.refresh();
  for(const peer of peers.values())void refreshVideoSenders(peer);return true;
 }}));
}
function syncScreenSenders(peer,stream,enabled){return screenSenders(peer).sync(stream,enabled);}
async function togglePrimaryScreen(){
 const stream=screenStream,serial=screenSerial;
 if(!stream||stream.getVideoTracks()[0]?.readyState!=='live')throw Error('Bildschirmfreigabe beendet. Bitte Quelle erneut wählen.');
 const current=()=>!closed&&screenStream===stream&&screenSerial===serial;
 const nextPaused=!screenPaused;
 await screenMemory.active(stream,!nextPaused);
 if(!current())return;
 // Recovery can replace the physical track while macOS confirms the pause.
 // Use the tracks owned now, never the pre-confirmation track references.
 screenPaused=nextPaused;
 for(const track of stream.getTracks())track.enabled=!nextPaused;
 await Promise.all([...peers.values()].map(peer=>syncScreenSenders(peer,stream,!nextPaused)));
 if(!current()||screenPaused!==nextPaused)return;
 if(nextPaused){disposeMedia('local-screen');await remoteControl.setShare(false);}
 else{video(stream,'local-screen',screenMemory.name?.(stream)??'Bildschirm',true);await remoteControl.setShare(screenControllable);}
 if(!current()||screenPaused!==nextPaused)return;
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
// Connect Pro: while the owner has a room open, a signed-in 80/20 account renews the room's pass every ten minutes.
// Signed out, or with Pro off on the server, this does nothing visible; guests never get here (no owner key).
function syncRoomPass(){const want=!closed&&session?.role==='host'&&session.ownerKey?session.room+'|'+session.ownerKey:null;if(roomPass?.key===want)return;roomPass?.stop();roomPass=null;if(!want||!accountSession.available)return;roomPass={key:want,...renewRoomPass({session:accountSession,url:serviceURL('/api/room-account'),room:session.room,ownerKey:session.ownerKey})};}
function leaveProRoom(){roomPass?.stop();roomPass=null;void roomBranding.apply(null);}
function updateOwnerLink(){syncRoomPass();const saved=savedRooms.find(session?.room);$('save-room').textContent=saved?'✓ Raum gespeichert':'☆ Raum speichern';$('save-room').disabled=!!saved;
const root=$('owner-link-panel');if(!root)return;root.hidden=!session?.ownerKey;if(!root.hidden)$('owner-link').value=invitationOrigin+'/room/'+(session.slug??session.room)+'#owner='+session.ownerKey;const named=$('named-room-url');if(named){named.value=invitationOrigin+'/room/'+(session.slug??session.room);$('fixed-room-url').value=invitationOrigin+'/room/'+session.room;$('invite').textContent=session.slug?'Namenslink kopieren':'Einladungslink kopieren';}}
$('invite-id').onclick=invitationAction({button:$('invite-id'),status:$('invite-id-status'),field:$('invite-id-fallback'),link:()=>invitationOrigin+'/room/'+session.room,copy:async value=>{if(native?.copyInvitation){const result=await native.copyInvitation(session.room);if(!result?.ok||result.link!==value)throw Error('Zwischenablage nicht bestätigt.');}else{await copyBrowserText(value);}}});
$('copy-owner').onclick=invitationAction({button:$('copy-owner'),privateOwner:true,status:$('owner-status'),field:$('owner-link'),link:()=>invitationOrigin+'/room/'+(session.slug??session.room)+'#owner='+session.ownerKey,copy:async value=>{if(native?.copyOwnerInvitation){const result=await native.copyOwnerInvitation(session.slug??session.room,session.ownerKey);if(!result?.ok||result.link!==value)throw Error('Zwischenablage nicht bestätigt.');}else{await copyBrowserText(value);}}});
if($('permissions')){
 const button=$('permissions');button.hidden=!native;button.dataset.lockControl='true';
 const refresh=async()=>{if(!native?.permissionStatus)return;try{const state=await native.permissionStatus(),count=['microphone','camera','screen','control'].filter(kind=>state[kind]==='granted').length;button.textContent=(count===4?'✓ ':'')+count+'/4';button.classList.toggle('permissions-granted',count===4);button.setAttribute('aria-label','Berechtigungen: '+count+' von 4 freigegeben');}catch{button.classList.remove('permissions-granted');}};
 button.onclick=()=>native.permissions().then(refresh).catch(reportError);window.addEventListener('focus',()=>void refresh());void refresh();
}
audio.onOutputError=error=>reportError(error);audio.onOutputState=(id,state,error)=>deviceCheck?.outputState(id,state,error);
deviceCheck=mountDeviceCheck($('device-check'),{initial:preferredDevices,current:()=>preferredDevices,allowMultipleCameras:()=>!!session&&guestPolicy.state.mobileMultiCamera===true,onSelection:value=>{queueMicrotask(()=>void recordDiagnosticDevices());sessionActivity?.record({kind:'media',action:'selection',phase:'observed',inputs:value.inputs?.length??0,outputs:value.outputs?.length??0,cameras:(value.cameras??[]).length||Number(!!value.camera),active:value.cameraEnabled===true});const changed=keys=>keys.some(key=>JSON.stringify(preferredDevices[key])!==JSON.stringify(value[key]));const changes={inputs:changed(['inputs','inputChannels']),cameras:changed(['camera','cameras','cameraEnabled','videoProfile','cameraCap1440']),outputs:changed(['outputs','outputChannels'])};preferredDevices={...preferredDevices,...value};writePreferences(localStorage,preferredDevices);for(const [id,chosen] of [['microphone',value.inputs[0]],['camera',value.camera]])if(chosen&&[...$(id).options].some(option=>option.value===chosen))$(id).value=chosen;audio.setOutputs(value.outputs,value.outputChannels);if(mediaScope.active&&!closed&&Object.values(changes).some(Boolean))void queueSelectedDevices(changes);}});
function callMenuAllowed(kind){if(closed||!mediaScope.active)return false;if(kind==='screen'&&mobileClient)return false;if(kind==='invite')return may('invite');if(kind==='people')return session?.role==='host'||guestPolicy.state.participants[session?.id]?.locked!==true;if(kind==='mode')return session?.role==='host'||guestPolicy.state.controlsLocked!==true&&may('audioMode');if(kind==='microphone')return may('sources')&&may('microphone');return may(kind==='camera'?'camera':kind==='screen'?'screenShare':'devices');}
const callScreenSources=screenMenuSources(screenMemory);
async function callMenuItems(kind){
 if(kind==='invite')return [{id:'named',label:invitationOrigin+'/room/'+(session.slug??session.room),target:session.slug??session.room},{id:'fixed',label:invitationOrigin+'/room/'+session.room,target:session.room},{id:'name',label:session.slug??session.room},{id:'id',label:session.room}].map(item=>{const run=async()=>{if(item.target&&native?.copyInvitation){const result=await native.copyInvitation(item.target);if(!result?.ok||result.link!==item.label)throw Error('Zwischenablage nicht bestätigt.');}else await copyBrowserText(item.label);};return{...item,action:true,confirm:true,run,controls:[{icon:'copy',confirm:true,label:'Kopieren: '+item.label,run}]};});
 if(kind==='people')return [...(session.role==='host'&&waitingMembers.length?[{id:'admit-all',label:'Warteraum',action:true,disabled:true,controls:[{text:'✓ Alle hereinlassen',label:'Alle hereinlassen',run:()=>admitWaiting({all:true})}]},...waitingMembers.map(member=>({id:'waiting-'+member.id,label:member.name+' · wartet',action:true,disabled:true,controls:[{text:'✓ Hereinlassen',label:member.name+' hereinlassen',run:()=>admitWaiting({id:member.id})}]}))]:[]),...[session,...[...peers.values()].map(peer=>peer.member)].filter(Boolean).map(member=>{const own=member.id===session.id,remote=remoteMix.sources(member.id),audible=own?[...sources.values()].some(s=>!s.muted&&!s.unavailable):remote.some(s=>!s.muted&&!s.unavailable);return{id:member.id,label:member.name+(own?' (du)':''),action:true,disabled:true,controls:session.role==='host'?[{icon:'microphone',label:(audible?'Mikrofon ausschalten: ':'Mikrofon einschalten: ')+member.name,off:!audible,disabled:!own&&!peers.has(member.id),run:async()=>{if(own){await $('quick-microphone').onclick();return;}const result=await roomPost('/api/participant-control',{id:member.id,action:audible?'microphone-off':'microphone-on'});notice(result.accepted?'Mikrofonänderung angefragt; Bestätigung ausstehend.':'Mikrofonänderung nicht bestätigt.');}},{icon:'leave',label:'Teilnehmer entfernen: '+member.name,disabled:own,run:event=>participantRemoval.confirm(member.id,event)}]:[]};})];
 if(kind==='screen')return [...(screenStream?[{id:'primary',label:screenMemory.name?.(screenStream)||screenStream.getVideoTracks()[0]?.label||'Bildschirm',checked:!screenPaused}]:[]),...[...(extraScreens?.entries?.values()??[])].map(entry=>({id:entry.stream.id,label:(screenMemory.name?.(entry.stream)||entry.stream.getVideoTracks()[0]?.label||'Bildschirm')+(entry.stream.getVideoTracks()[0]?.readyState==='ended'?' · Freigabe beendet':''),checked:entry.active,disabled:entry.stream.getVideoTracks()[0]?.readyState==='ended'})),...screenHistory.map(entry=>({...entry,label:entry.label+' · Freigabe beendet',checked:false,disabled:true})),...screenMemory.entries.filter(source=>![screenStream,...(extraScreens?.entries?.values()??[])].some(value=>screenMemory.id(value?.stream??value)===source.id)).map(source=>({id:'saved:'+source.id,label:source.name,checked:false,controls:[{text:'×',label:'Bildschirmquelle entfernen: '+source.name,run:()=>screenMemory.forgetSource(source.id)}]})),...(native?.screenSources?availableScreenMenuRows(await callScreenSources(),screenMemory.entries):[{id:'add',label:'Quelle wählen',action:true,add:true}])];
 const browserDevices=await enumerateWithRetry(navigator.mediaDevices,{fallback:nativeAudioInputs.supported?error=>nativeDeviceFallback(nativeAudioInputs,audio.outputCatalog??[],error):undefined}),devices=kind==='microphone'?await nativeAudioInputs.devices(browserDevices):browserDevices,type={microphone:'audioinput',camera:'videoinput',output:'audiooutput'}[kind];const found=mobileClient&&kind!=='camera'?mobileAudioDevices(devices,type):devices.filter(d=>d.kind===type&&d.deviceId);if(kind==='output'){const outputChanged=audio.setOutputCatalog?.(devices);if(outputChanged&&audio.running)await audio.selectOutput(audio.context);}if(kind==='output'&&!mobileClient&&!found.some(d=>d.deviceId==='default'))found.unshift({deviceId:'default',label:'Systemausgabe'});if(kind==='output'&&!mobileClient)for(const id of preferredDevices.outputs??[])if(!found.some(device=>device.deviceId===id))found.push({deviceId:id,label:'Ausgewähltes Gerät',unavailable:true});
 const permission=kind==='microphone'||kind==='camera'?browserCapturePermissions.get(kind):null;
 if((kind==='microphone'||kind==='camera')&&!native&&navigator.mediaDevices?.getUserMedia&&(!found.length||permission==='denied'&&!found.some(device=>device.label))){
  const device=kind==='microphone'?'Mikrofon':'Kamera';
  const label=permission==='denied'?device+' in den Website-Einstellungen erlauben':device+' freigeben';
  return [{id:'request-'+kind,label,action:true,run:()=>{window.dispatchEvent(new CustomEvent('connect-request-capture-permission',{detail:{kind}}));}}];
 }
 return found.map(device=>{const id=device.deviceId;let checked=false;if(kind==='camera')checked=[cameraStream,...(extraCameras?.streams()??[])].filter(Boolean).some(stream=>{const track=stream.getVideoTracks()[0];return track?.readyState==='live'&&track.getSettings().deviceId===id;});else if(kind==='microphone')checked=[...sources.values()].some(s=>!s.unavailable&&s.stream.getAudioTracks()[0]?.readyState==='live'&&(mobileClient?mobileAudioId(s.deviceId??s.stream.getAudioTracks()[0]?.getSettings().deviceId,devices,type)===id:s.deviceId===id||s.stream.getAudioTracks()[0]?.getSettings().deviceId===id));else checked=mobileClient?(audio.outputPlan?.().fallback===true?mobileAudioId('default',devices,type):mobileAudioId((preferredDevices.outputs??['default'])[0],devices,type))===id:(preferredDevices.outputs??['default']).includes(id)||id==='default'&&audio.outputPlan?.().fallback===true;const item={id,label:(kind==='output'?outputDeviceLabel(device,devices):device.label)||{camera:'Kamera',microphone:'Audioeingang',output:'Audioausgang'}[kind],checked,disabled:kind==='output'&&checked&&((preferredDevices.outputs??['default']).length<=1||id==='default'&&audio.outputPlan?.().fallback===true)};if(checked&&kind==='microphone'){const source=[...sources.values()].find(source=>source.deviceId===id&&!source.unavailable);if(source?.graph?.channelCount>1)item.channel={count:source.graph.channelCount,value:source.selectedChannel??null,change:value=>selectSourceChannel(source,value)};}if(checked&&kind==='output'&&!device.unavailable){const route=audio.outputContext?audio.outputContext(id):id===(audio.outputDevice??'default')?(audio.primaryRoute?audio.primaryRoute.context:audio.context):audio.extraOutputs.get(id==='default'?'':id)?.context,count=(nativeMirrorRequested?nativeOutputForPlan({ids:audio.outputPlan().ids,catalog:audio.outputCatalog??[],channels:audio.outputChannels??{}},nativeOutputDevices)?.channels:null)??route?.destination?.maxChannelCount??1;if(count>1)item.channel={count:Math.min(count,32),value:preferredDevices.outputChannels?.[id]??null,change:async value=>{const previous=preferredDevices.outputChannels?.[id]??null;preferredDevices.outputChannels??={};preferredDevices.outputChannels[id]=value;audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);try{await audio.selectOutput(audio.context);if(audio.outputErrors?.has(id==='default'?'':id))throw Error('Ausgangskanäle nicht verbunden.');const results=await Promise.all([...peers.values()].flatMap(peer=>remoteMix.sources(peer.id).filter(source=>source.mode==='speech').map(source=>applyRemoteMix(peer,source.id))));if(results.some(value=>value===false))throw Error('Ausgangskanäle nicht verbunden.');writePreferences(localStorage,preferredDevices);}catch(error){preferredDevices.outputChannels[id]=previous;audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);await audio.selectOutput(audio.context).catch(()=>{});await Promise.allSettled([...peers.values()].flatMap(peer=>remoteMix.sources(peer.id).filter(source=>source.mode==='speech').map(source=>applyRemoteMix(peer,source.id))));throw error;}}};}return item;});
}
async function changeCallSource(kind,item,{valid=()=>true}={}){
 if(!callMenuAllowed(kind))throw Error('Diese Bedienung steuert dein Gastgeber.');
 if(kind==='screen'){if(item.id.startsWith('available:')||item.id.startsWith('saved:')){const ticket=mediaScope.ticket(),stream=await(item.id.startsWith('available:')?screenMemory.select(item.id.slice(10)):screenMemory.reopen(item.id.slice(6)));try{mediaScope.assert(ticket);if(!valid())throw captureEnded();if(!screenStream)await installScreenStream(stream,ticket,++screenSerial,valid);else extraScreens.adopt(stream);}catch(error){stream.getTracks().forEach(track=>track.stop());throw error;}}else if(item.id==='add'){if(!screenStream){const result=await $('screen').onclick(null,{handled:true});if(result?.ok===false){if(result.cancelled)return;throw Error(result.error);}}else await extraScreens.add({handled:true});}else if(item.id==='primary')await togglePrimaryScreen();else if(item.checked){await screenMemory.active(extraScreens.entries.get(item.id).stream,false);extraScreens.pause(item.id);}else{await screenMemory.active(extraScreens.entries.get(item.id).stream,true);extraScreens.resume(item.id);}notice('Bildschirmquellen aktualisiert.');return;}
 const ticket=mediaScope.ticket(),current=()=>mediaScope.current(ticket);
 const assertCurrent=()=>{if(!current())throw captureEnded();};
 const key={camera:'cameras',microphone:'inputs',output:'outputs'}[kind],previous={...preferredDevices},selected=new Set(kind==='camera'&&!preferredDevices.cameraEnabled?[]:preferredDevices[key]??(kind==='camera'?[preferredDevices.camera].filter(Boolean):[]));if(mobileClient&&kind!=='camera'){const catalog=await navigator.mediaDevices.enumerateDevices(),type=kind==='microphone'?'audioinput':'audiooutput',previousIds=[...selected].map(id=>mobileAudioId(id,catalog,type));assertCurrent();if(!valid()||!callMenuAllowed(kind))throw captureEnded();selected.clear();for(const id of singleAudioChoice(previousIds,item.id,item.checked))selected.add(id);}else if(item.checked)selected.delete(item.id);else{if(kind==='camera'&&mobileClient&&cameraLimit(true,guestPolicy.state)===1)selected.clear();selected.add(item.id);}preferredDevices={...preferredDevices,[key]:[...selected]};if(kind==='camera'){preferredDevices.camera=preferredDevices.cameras[0]??'';preferredDevices.cameraEnabled=selected.size>0;}if(kind==='microphone'&&!item.checked)preferredDevices.microphoneEnabled=true;
 try{if(kind==='output'){if(qaSelectedMacOutput||normalNativeAudio)await nativeRoomOutput.browser(()=>true);audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);await audioContext();assertCurrent();
    if((qaSelectedMacOutput||normalNativeAudio)&&audio.outputPlan().ids.length===1){await refreshNativeOutputDevices();const target=await resolveNativeOutputPlan(audio,nativeOutputDevices,()=>navigator.mediaDevices.enumerateDevices());assertCurrent();if(target&&nativeOutputOwnsRoomSum(peers.values(),remoteMix))for(const entry of nativeOpusReceive.entries.values())if(entry.backend==='native'&&entry.input?.setOutput&&entry.input.output&&(entry.input.output.id!==target.id||entry.input.output.selection!==target.selection)){await entry.input.setOutput(target);assertCurrent();}for(const peer of peers.values())for(const source of remoteMix.sources(peer.id))if(source.mode==='speech')applyRemoteMix(peer,source.id);}
    const id=item.id==='default'?'':item.id;if(!item.checked&&(audio.hasOutput?!audio.hasOutput(item.id):audio.outputErrors?.has(id)||!((audio.outputApplied??'')===id||audio.extraOutputs.has(id))))throw Error('Diese Audioausgabe konnte nicht verbunden werden.');}else await queueSelectedDevices({inputs:kind==='microphone',cameras:kind==='camera',outputs:false});assertCurrent();const actual=await callMenuItems(kind);assertCurrent();if(actual.find(row=>row.id===item.id)?.checked===item.checked)throw Error('Die Quelle konnte nicht umgeschaltet werden.');writePreferences(localStorage,preferredDevices);notice(item.checked?'Quelle entfernt.':'Quelle hinzugefügt.');}catch(error){
  if(!current())throw error;
  const restored={[key]:previous[key]};
  if(kind==='camera')Object.assign(restored,{camera:previous.camera,cameraEnabled:previous.cameraEnabled});
  if(kind==='microphone')Object.assign(restored,{microphoneEnabled:previous.microphoneEnabled,sources:previous.sources});
  preferredDevices={...preferredDevices,...restored};
  writePreferences(localStorage,preferredDevices);
  if(kind==='output'){
   audio.setOutputs(preferredDevices.outputs,preferredDevices.outputChannels);
   await audioContext().catch(()=>{});
  }else await queueSelectedDevices({inputs:kind==='microphone',cameras:kind==='camera',outputs:false});
  throw error;
 }
}
extraScreens=new ExtraScreens({media:{getDisplayMedia:()=>screenMemory.capture()},scope:mediaScope,watch:(stream,owner)=>screenMemory.watch(stream,owner),swap:swapScreenSource,onAdd:(_,stream,{resumed=false}={})=>{video(stream,'local-screen-extra-'+stream.id,screenMemory.name?.(stream)??'Bildschirm',true);if(!resumed&&!sharedBrowserStreams.has(stream))void promptScreenStage(stream);refreshQuickMedia();for(const peer of peers.values())void syncScreenSenders(peer,stream,true).then(()=>refreshVideoSenders(peer)).catch(reportError);callMenus?.refresh();},onRemove:(_,stream)=>{for(const peer of peers.values())void syncScreenSenders(peer,stream,false).then(()=>refreshVideoSenders(peer)).catch(reportError);disposeMedia('local-screen-extra-'+stream.id);refreshQuickMedia();},onError:reportError});
const callOutputTest=new CallOutputTest({audio,refresh:()=>callMenus?.refresh()});
callMenus=mountCallMenus({outputTest:callOutputTest,toolbar:$('session-tools'),externalErrors:kind=>['microphone','output','mode'].includes(kind),items:callMenuItems,allowed:callMenuAllowed,changed:changeCallSource,mode:()=>shownAudioMode(),onDiagnostic:(kind,error)=>sessionActivity?.record({kind:'error',action:kind==='mode'?'audio-mode':kind==='microphone'?'microphone-choice':kind==='output'?'output-choice':kind==='camera'?'camera-choice':kind==='screen'?'screen-choice':'operation',phase:'failed',error:typeof error.code==='string'?error.code:error.name}),onMode:async requested=>{await sessionAudioMode.choose(requested);},onError:reportError});
const guestControlLock=mountGuestControlLock({root:document.body,toolbar:$('session-tools'),recording:$('record-start').parentElement,session:()=>closed?null:session,policy:guestPolicy,setup:()=>guestSetup.active,save:savePolicy,changed:()=>{sessionActivity?.record({kind:'session',action:'controlsLocked',phase:'confirmed',active:guestPolicy.state.controlsLocked===true});applyGuestPolicy();},onError:reportError});
const mobileCallBar=mountMobileCallBar({root:$('session'),enabled:mobileClient});
chatFab=mountChatFab({button:$('quick-chat'),dock:$('settings-dock'),visible:()=>!closed&&!!session&&!session.waiting&&document.body.classList.contains('in-call')&&may('chat'),lock:{visible:()=>session?.role==='host',locked:()=>guestPolicy.state.chatReadOnly===true,toggle:setChatReadOnly}});
guestVideoControls=mountGuestVideoControls({mobileBar:mobileClient?mobileCallBar:null,ownMix:()=>[...sources.values()].map(source=>({id:source.id,name:source.name,db:source.gainDb??0,allowed:may('sourceMix'),gain:db=>{if(!may('sourceMix'))return;source.graph?.setGainDb(db);source.gainDb=db;renderSources();announceSources();}})),owns:view=>view.card.dataset.member===session?.id,removeAction:removeVideoAction,mix:view=>{const peer=peers.get(view.card.dataset.member);return peer?remoteMix.sources(peer.id).map(source=>({...remoteSourceState(peer,source),id:source.id,name:source.name,gain:db=>{if(!may('receiveMix'))return;remoteMix.set(peer.id,source.id,{...remoteMix.settings(peer.id,source.id),db});applyRemoteMix(peer,source.id);renderRemoteSources();}})):[];},toolbar:$('session-tools'),dock:$('settings-dock'),extras:[$('leave'),$('permissions')],onError:reportError,views:()=>[...videoLayout.views.values()].filter(view=>view.card.isConnected),current:()=>session,allowed:mayPresentation,canHide:()=>may('layout'),stage:()=>guestPolicy.state.stage,closeMenus:()=>callMenus?.close(),hideSettings:()=>workspace.hide(),beforeRestore:()=>{if(videoFullscreen.card)void videoFullscreen.exit();},beforeFocus:view=>{if(videoFullscreen.card&&videoFullscreen.card!==view.card)void videoFullscreen.exit();}});
setControlIcon($('quick-output'),'speaker','Lautsprecher ausschalten');$('quick-output').setAttribute('aria-pressed',String(!audio.outputMuted));
$('quick-output').onclick=()=>{if(!may('receiveMute'))return;const muted=audio.setOutputMuted(!audio.outputMuted);setControlIcon($('quick-output'),'speaker',muted?'Lautsprecher einschalten':'Lautsprecher ausschalten',{off:muted});$('quick-output').setAttribute('aria-pressed',String(!muted));for(const peer of peers.values())for(const source of remoteMix.sources(peer.id))applyRemoteMix(peer,source.id);};
$('quick-screen').onclick=async()=>{if(!may('screenShare'))return;if(screenStream&&!screenPaused||extraScreens.streams().length){if(screenStream&&!screenPaused)await togglePrimaryScreen();for(const [id,entry]of extraScreens.entries)if(entry.active){await screenMemory.active(entry.stream,false);extraScreens.pause(id);}}else if(screenStream||[...extraScreens.entries.values()].some(entry=>entry.stream.getVideoTracks()[0]?.readyState==='live')){if(screenStream)await togglePrimaryScreen();for(const [id,entry]of extraScreens.entries)if(!entry.active&&entry.stream.getVideoTracks()[0]?.readyState==='live'){await screenMemory.active(entry.stream,true);extraScreens.resume(id);}}else{callMenus.open('screen');return;}callMenus.refresh();};
let guestSetupDialog=null,guestSetupTimer=null,guestDeviceHome=null;
function closeGuestSetup(){clearInterval(guestSetupTimer);guestSetupTimer=null;if(!guestSetupDialog)return;const check=$('device-check');if(guestDeviceHome?.isConnected)guestDeviceHome.append(check);guestSetupDialog.close();guestSetupDialog.remove();guestSetupDialog=null;}
function showGuestSetup(){
 if(!guestSetup.active||closed)return;const dialog=document.createElement('dialog'),title=document.createElement('h2'),preview=document.createElement('div'),confirm=document.createElement('button'),leave=document.createElement('button'),status=document.createElement('p'),check=$('device-check');dialog.className='panel guest-device-setup';confirm.dataset.lockDeviceSetup='true';leave.dataset.lockDeviceSetup='true';dialog.setAttribute('aria-label','Geräte bestätigen');title.textContent='Geräte prüfen';preview.className='setup-video-previews';confirm.textContent='✓ Geräte bestätigen';leave.textContent='↪ Raum verlassen';leave.className='secondary';status.setAttribute('role','status');guestDeviceHome=check.parentElement;dialog.append(title,check,preview,status,confirm,leave);document.body.append(dialog);guestSetupDialog=dialog;const previews=new Map();
 const readiness=()=>deviceSetupReadiness({inputs:preferredDevices.inputs??[],cameras:preferredDevices.cameras??[preferredDevices.camera].filter(Boolean),sources:[...sources.values()],streams:[cameraStream,...(extraCameras?.streams()??[])].filter(Boolean),microphoneEnabled:preferredDevices.microphoneEnabled,cameraEnabled:preferredDevices.cameraEnabled});
 const update=()=>{if(!guestSetup.active||closed)return;const streams=[cameraStream,...(extraCameras?.streams()??[])].filter(Boolean),ids=new Set(streams.map(s=>s.id));for(const [id,node]of previews)if(!ids.has(id)){node.srcObject=null;node.remove();previews.delete(id);}for(const stream of streams)if(!previews.has(stream.id)){const node=document.createElement('video');node.muted=true;node.playsInline=true;node.autoplay=true;node.srcObject=stream;node.setAttribute('aria-label',stream.getVideoTracks()[0]?.label||'Kameraprüfung');preview.append(node);previews.set(stream.id,node);void node.play().catch(reportError);}let ready=readiness();if(ready.ok&&preferredDevices.cameraEnabled&&[...previews.values()].some(node=>node.readyState<2||!node.videoWidth))ready={ok:false,reason:'Kamerabild wird noch geprüft.'};confirm.disabled=false;status.textContent='';confirm.textContent=ready.ok?'Geräte bestätigen':'Weiter';};
 confirm.onclick=()=>{try{guestSetup.confirm(()=>({ok:true}));for(const node of previews.values()){node.pause();node.srcObject=null;}closeGuestSetup();applyGuestPolicy();notice('');}catch(error){status.textContent=error.message;}};leave.onclick=()=>showLeaveChoice();dialog.addEventListener('cancel',event=>event.preventDefault());dialog.showModal();guestSetupTimer=setInterval(update,250);applyGuestPolicy();update();
}
let directHostExit=null;
function showLeaveChoice(){
 if(directHostExit)return directHostExit;
 if(!closed&&session?.role==='host'&&connection?.state==='ready'&&confirmedRoomMembers?.size===0){
  $('leave').disabled=true;directHostExit=Promise.resolve().then(()=>leaveRoom(true)).catch(reportError).finally(()=>{directHostExit=null;if(!closed)$('leave').disabled=false;});return directHostExit;
 }
 const dialog=document.createElement('dialog'),title=document.createElement('h2'),actions=document.createElement('div'),status=document.createElement('p');dialog.className='panel leave-choice';dialog.dataset.lockFeature='leave';if(guestSetup.active)dialog.dataset.lockDeviceSetup='true';dialog.setAttribute('aria-label','Raum verlassen');title.textContent=session?.role==='host'?'Raum verlassen oder für alle beenden?':'Raum wirklich verlassen?';actions.className='buttons';status.setAttribute('role','status');dialog.append(title,actions,status);
 for(const [label,end]of [['↪ Verlassen',false],...(session?.role==='host'?[['■ Für alle beenden',true]]:[])]){const button=document.createElement('button');button.textContent=label;button.onclick=async()=>{for(const control of actions.children)control.disabled=true;status.textContent=end?'Raum wird beendet …':'Raum wird verlassen …';try{await leaveRoom(end);dialog.close();dialog.remove();}catch(error){status.textContent=error.message;for(const control of actions.children)control.disabled=false;}};actions.append(button);}const cancel=document.createElement('button');cancel.className='secondary';cancel.textContent='× Abbrechen';cancel.onclick=()=>{dialog.close();dialog.remove();};actions.append(cancel);dialog.addEventListener('cancel',()=>dialog.remove());document.body.append(dialog);dialog.showModal();
}

async function refreshNativeReceiveReports(){
 if(!nativeRtpReceiveEnabled)return;
 await Promise.allSettled([...nativeOpusReceive.entries.values()].map(async e=>{
  if(e.pc){
   const playout=await browserReceivePlayout(e.pc);
   if(nativeOpusReceive.entries.get(e.key)===e)e.browserPlayout=playout;
  }else if(e.backend==='native'&&typeof e.input?.receiveStats==='function'){
   await e.input.receiveStats();
  }
 }));
 $('metrics').dataset.nativeTransport=JSON.stringify(nativeTransportSnapshot());
}
const saveAudioReport=audioReportExport({history:async()=>mergeRecoveredActivity(await audioTimelineJournal.snapshot(),await activityJournal.snapshot()),snapshot:async({lean=false}={})=>{await refreshNativeReceiveReports();if(typeof renderMetricsNow==='function')renderMetricsNow();const activitySnap=sessionActivity.snapshot();return({...audioDiagnosticReport(document),recording:await recordingDiagnostics.report(),...(nativeRtpReceiveEnabled?{qaTimelineAnchor:{timelineMs:performance.now()-audioTimeline.started,wallMs:Date.now()}}:{}),cleanup:structuredClone(exitState),audioClockRecovery:audio.clockSnapshot(),videoLinks:videoLinkReport(peers.values(),[cameraStream,screenStream,...(extraCameras?.streams()??[]),...(extraScreens?.streams()??[])]),timeline:annotateActivityTimeline(audioTimeline.snapshot({packets:!lean}),activitySnap),activity:{...activitySnap,...(lean?{}:{retained:await activityJournal.snapshot()}),bugReports:await bugArchive.list()}});},onState:state=>notice(state==='preparing'?'Audio-Prüfbericht wird vorbereitet.':'Download des lokalen Audio-Prüfberichts angefordert. Bitte die gespeicherte JSON-Datei prüfen.'),onError:reportError,download:value=>{
 let url,link;try{const blob=new Blob([JSON.stringify(value,null,2)],{type:'application/json'});url=URL.createObjectURL(blob);link=document.createElement('a');link.href=url;link.download='8020-Audio-Pruefung-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';link.hidden=true;document.body.append(link);link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}catch(error){if(url)URL.revokeObjectURL(url);throw error;}finally{link?.remove();}
}});
mountAudioReportMenu({native,save:saveAudioReport,onError:reportError});
// Browser sync: delay the host's own shared-browser sound and picture by the
// round trip to the guests, so guest playing and browser line up at the host.
function sharedBrowserVideoActive(){
 const active=stream=>!!stream&&sharedBrowserStreams.has(stream)&&stream.getVideoTracks().some(t=>t.readyState==='live'&&t.enabled);
 return (!screenPaused&&active(screenStream))||[...(extraScreens?.streams?.()??[])].some(active);
}
function syncBrowserVideoDelay(){
 // Delaying video inside the shared browser window delays the screen-captured picture sent to guests
 // while their browser audio is sent undelayed (0 ms); keep the shared window undelayed while shared.
 const ms=sharedBrowserVideoActive()?0:browserSyncDelayMs;
 if(ms===browserVideoDelayMs)return;browserVideoDelayMs=ms;
 void native?.sharedBrowserSyncDelay?.(ms)?.catch?.(()=>{});
}
function applyBrowserSyncDelay(ms){
 if(ms===browserSyncDelayMs){syncBrowserVideoDelay();return;}browserSyncDelayMs=ms;
 for(const source of sources.values())if(source.program&&source.monitorDelay)try{source.monitorDelay.set(ms);}catch{}
 globalThis.connectSessionLog?.event('browser-delay',{ms});
 syncBrowserVideoDelay();
}
// Mode from the browser toolbar (Rafael, 24.11.2026): 'host' = everyone hears ME
// in sync with the browser; 'guest' = I hear the guests in sync with the browser.
let browserSyncMode='host',browserSyncOffsetMs=0,lastSyncPartsKey='',lastSyncCheckAt=0;
void native?.sharedBrowserState?.()?.then?.(state=>{if(state?.syncMode)browserSyncMode=state.syncMode;if(Number.isFinite(state?.syncOffsetMs))browserSyncOffsetMs=Math.max(-200,Math.min(400,state.syncOffsetMs));})?.catch?.(()=>{});
native?.onSharedBrowserState?.(state=>{if(Number.isFinite(state?.syncOffsetMs))browserSyncOffsetMs=Math.max(-200,Math.min(400,state.syncOffsetMs));if(state?.syncMode&&state.syncMode!==browserSyncMode){browserSyncMode=state.syncMode;globalThis.connectSessionLog?.event('sync-mode',{mode:browserSyncMode});if(typeof syncHostMix==='function')syncHostMix();if(browserSyncMode==='host'){browserSettled.reset();applyBrowserSyncDelay(0);document.body.dataset.browserSync=JSON.stringify({mode:'host',appliedMs:0});}}});
// This side's audio path towards one peer, per audio mode, from the app's own counters (task 2, 3.12.2026):
// HD packet length of the capture worklet, the playout reserve actually in use for that peer, the echo stage.
function syncAudioPath(peer){
 const rate=audio.context?.sampleRate,packetMs=rate>0?((typeof effectiveSmallPackets==='function'?effectiveSmallPackets():smallPackets)?256:512)/rate*1000:null;
 const playout=peer.background?peer.playout:peer.playoutMetrics?.snapshot?.(),reserveMs=Number.isFinite(playout?.reserveMs)&&playout.reserveMs>0?playout.reserveMs:null;
 const receivePacketMs=Number.isFinite(playout?.targetMs)&&reserveMs!==null&&playout.targetMs>reserveMs&&playout.targetMs-reserveMs<=50?playout.targetMs-reserveMs:packetMs;
 const hdIn=typeof remoteMix==='object'&&remoteMix.sources(peer.id).some(source=>source.mode==='lossless'&&!source.muted);
 let echo=null;for(const source of sources.values()){if(source.program||source.unavailable)continue;const status=source.graph?.echoFilter;if(status?.enabled){echo=status;break;}}
 // The Opus frame we send is the packet time the peer asked for in its description.
 let opusFrameMs=null;try{const audioSection=(peer.pc?.remoteDescription?.sdp??'').split(/(?=^m=)/m).find(section=>/^m=audio/.test(section)),ptime=Number(/^a=ptime:(\d+)/m.exec(audioSection??'')?.[1]);opusFrameMs=Number.isFinite(ptime)&&ptime>0?ptime:audioSection?20:null;}catch{}
 return audioPathMs({send:mode,receive:hdIn?'lossless':'opus',packetMs,receivePacketMs,reserveMs,opusFrameMs,echo:!!echo,echoFrames:echo?.latencyFrames??0,echoRate:echo?.sampleRate??0});
}
function syncReceiveTrack(peer){
 if(session?.role!=='guest'||peer.member?.role!=='host'||typeof remoteMix!=='object')return null;
 const program=remoteMix.sources(peer.id).find(source=>source.program===true&&!source.muted&&!source.unavailable&&source.mode==='speech');
 if(!program?.stream)return null;
 for(const [trackId,entry]of peer.speechViews??[])if(entry.stream===program.stream)return{mid:entry.transceiver?.mid??null,trackId};
 return null;
}
let lastSyncEstimate=null;
globalThis.connectSyncDebug=()=>lastSyncEstimate;
const browserSyncTimer=typeof measureSyncDelay==='function'?setInterval(async()=>{
 try{
  if(closed||!session||!peers.size){applyBrowserSyncDelay(0);return;}
  // Every side reports its own receive path so the host can use the guest's real values.
  const parts={},measured=await measureSyncDelay([...peers.values()],audio.context,parts,{path:syncAudioPath,receiveTrack:syncReceiveTrack,stats:peer=>peer.lastStats&&performance.now()-(peer.lastStatsAt??-Infinity)<3500?peer.lastStats:peer.pc.getStats(),inputMs:()=>{for(const source of sources.values()){if(source.program||source.unavailable)continue;try{const latency=source.stream?.getAudioTracks()[0]?.getSettings?.().latency;if(Number.isFinite(latency)&&latency>=0)return latency*1000+(audio.context?.baseLatency??0)*1000;}catch{}}return null;},send:(peer,own)=>{if(peer.control?.readyState==='open'&&peer.control.bufferedAmount<4096)peer.control.send(JSON.stringify(own));}});
  lastSyncEstimate={at:Date.now(),measuredMs:measured,parts:{...parts}};
  // Once a minute: the estimate next to what this side measures right now (round trip, HD playout queue and target,
  // Opus jitter buffer of the browser), so the daily evaluation can check the estimate per mode (4.12.2026).
  if(Date.now()-lastSyncCheckAt>=60000){lastSyncCheckAt=Date.now();try{const ms=value=>Number.isFinite(value)?Math.round(value):null;globalThis.connectSessionLog?.event('sync-check',{syncMode:browserSyncMode,mode,rate:audio.context?.sampleRate??null,estimateMs:ms(measured),rttMs:ms(parts.rttMs),remoteMs:ms(parts.remoteMs),peers:[...peers.values()].filter(peer=>!peer.removing).slice(0,8).map(peer=>{const play=peer.background?peer.playout:peer.playoutMetrics?.snapshot?.(),buf=(peer.receiveRows??[]).map(row=>row.bufMs).filter(Number.isFinite).sort((a,b)=>a-b);return{slot:audioTimeline.slot(peer.id),hdIn:remoteMix.sources(peer.id).some(source=>source.mode==='lossless'&&!source.muted),rttMs:ms(peer.rtt),...(path=>({mode:path?.mode??null,sendMs:ms(path?.sendMs),receiveMs:ms(path?.receiveMs)}))(syncAudioPath(peer)),hdQueuedMs:ms(play?.queuedMs),hdTargetMs:ms(play?.targetMs),opusBufMs:buf.length?ms(buf[buf.length>>1]):null};})});}catch(error){console.warn('Sync-Pruefung',error);}}
  if(browserSyncMode==='host'){browserSettled.reset();applyBrowserSyncDelay(0);document.body.dataset.browserSync=JSON.stringify({mode:'host',appliedMs:0});return;}
  const sharing=[...sources.values()].some(source=>source.program&&!source.unavailable);
  if(!sharing){browserSettled.reset();applyBrowserSyncDelay(0);return;}
  // Fine tuning by ear from the browser toolbar ("Gast-Sync ±"), added on top of the measured value.
  const settled=browserSettled.next(Math.max(0,browserSyncDelayMs-browserSyncOffsetMs),measured);applyBrowserSyncDelay(Math.max(0,Math.min(800,settled+browserSyncOffsetMs)));
  document.body.dataset.browserSync=JSON.stringify({mode:'guest',...parts,appliedMs:browserSyncDelayMs});
  // 28.11.2026: keep every part of the guest-sync sum in the lesson log (a student arrived late 27.11. 15:35-16:30).
  {const key=JSON.stringify([browserSyncDelayMs,parts.rttMs,parts.remoteMs]);if(key!==lastSyncPartsKey){lastSyncPartsKey=key;globalThis.connectSessionLog?.event('sync-parts',{appliedMs:browserSyncDelayMs,offsetMs:browserSyncOffsetMs,...parts});}}
 }catch{}
},2500):null;
const jamNet=typeof jamNetworkCheck==='function'?jamNetworkCheck({check:typeof native?.networkJitter==='function'?()=>native.networkJitter():null,active:()=>!!session&&!closed&&mediaScope.active&&peers.size>0,notice:result=>networkNotice(result,guestPolicy.state.audioPriority===true),show:text=>{const node=$('jam-network-status');if(node&&node.textContent!==text){node.textContent=text;node.hidden=!text;}},onError:error=>console.warn('Jam-Netzcheck',error)}):{supported:false,sync(){},stop(){},last(){return null;}};
const autoReports=autoDiagnosticReports({native,run:audioTimelineJournal.run,build:saveAudioReport.lean,intervalMs:10*60*1000,active:()=>!!session&&!closed&&peers.size>0,onError:error=>console.warn('Automatischer Prüfbericht:',error?.message??error)});
addEventListener('pagehide',()=>{void autoReports.flush();void globalThis.connectSessionLog?.flush?.();});
if(native||testMode||['127.0.0.1','localhost'].includes(location.hostname)||new URLSearchParams(location.search).get('audio-report')==='1'){
 const report=document.createElement('button');report.className='secondary';report.dataset.guestFeature='connection';report.textContent='⇩ Audio-Prüfbericht speichern';report.onclick=saveAudioReport;
 $('peer-metrics').after(report);if(new URLSearchParams(location.search).get('audio-report')==='1')document.querySelector('main').prepend(report);const afterReport=report.cloneNode(true);afterReport.onclick=saveAudioReport;$('after-call').append(afterReport);
}

if(testMode)videoSendTrial=mountVideoSendTrial({root:document.querySelector('main'),peers:()=>[...peers.values()].map(p=>p.pc),settle:()=>Promise.all([...peers.values()].map(p=>p.videoQueue)),onError:reportError});
if(testMode){const restart=document.createElement('button');restart.className='secondary';restart.dataset.guestFeature='connection';restart.textContent='⟳ Serververbindung testweise neu verbinden';restart.onclick=()=>{if(!connection||closed)return;notice('Serververbindung wird für die Prüfung neu verbunden.');connection.restart('Signalisierungstest');};$('peer-metrics').after(restart);}
let roomExitIntent=null;
async function leaveRoom(endForAll=false){
 callOutputTest.stop();typeof leaveProRoom==='function'&&leaveProRoom();
  typeof jamNet==='object'&&jamNet.stop();
  await autoReports.finish();
  if(endForAll&&session?.role!=='host')return;
  exitStage('recording-stop');if(roomRecorder.active||roomRecorder.stopping)await stopRecording();
  exitStage('recording-history');await recordingHistoryLifecycle.settle();
  let queued=true;
  if(!roomExitIntent&&!closed&&session&&(endForAll||session.role==='guest'||session.hostAccess==='password'))roomExitIntent={action:endForAll?'end-room':'leave',access:session};
  try{if(roomExitIntent){roomActions.enqueue(roomExitIntent.action,roomExitIntent.access);roomExitIntent=null;}}catch(error){queued=false;reportError(error);}
  rememberDevices();
  await endSession();exitStage('left');$('record-start').disabled=true;
  if(queued&&showAfterCall()){notice('Raum verlassen. Deine Aufnahme bleibt zum Speichern und Prüfen geöffnet.');}
  else if(queued)location.href=appHome;else notice('Lokale Aufnahmen wurden beendet. Der Serverabschluss konnte nicht gespeichert werden. Bitte „Raum verlassen“ erneut versuchen.');
}
$('leave').onclick=()=>showLeaveChoice();
$('leave').dataset.lockControl='true';
$('end-room').onclick=()=>{$('end-room-confirm').hidden=false;};
$('cancel-end-room').onclick=()=>{$('end-room-confirm').hidden=true;};
$('confirm-end-room').onclick=()=>leaveRoom(true);
const permissionSourceRestores=new Map();
const livePermissionStream=stream=>stream?.getTracks().some(track=>track.readyState==='live'&&!track.muted);
window.addEventListener('connect-permission-request',event=>{
 if(!closed&&session?.role==='guest'&&!controlLockAllows(guestPolicy.state,'permissions'))event.detail.allowed=false;
});
window.addEventListener('connect-permission-check',event=>{event.detail.active=event.detail.active||!closed&&mediaScope.active&&(event.detail.kind==='microphone'?[...sources.values()].some(source=>!source.unavailable&&livePermissionStream(source.stream)):[cameraStream,...(extraCameras?.streams()??[])].some(livePermissionStream));});
window.addEventListener('connect-permission-state',event=>{
 const kind=event.detail?.kind;if(closed||!mediaScope.active||session?.waiting||!['microphone','camera'].includes(kind)||event.detail.state!=='granted')return;
 const allowed=()=>kind==='microphone'?may('sources')&&may('microphone'):may('camera');
 const ticket=mediaScope.ticket();
 if(!allowed()||permissionSourceRestores.get(kind)?.ticket===ticket)return;
 const readIntent=()=>JSON.stringify(kind==='microphone'?[preferredDevices.inputs,preferredDevices.microphoneEnabled]:[preferredDevices.camera,preferredDevices.cameras,preferredDevices.cameraEnabled]);
 const intent=readIntent();
 const stillCurrent=()=>!closed&&mediaScope.current(ticket)&&allowed()&&intent===readIntent();
 const task=(async()=>{
  const browserDevices=await enumerateWithRetry(navigator.mediaDevices,{fallback:nativeAudioInputs.supported?error=>nativeDeviceFallback(nativeAudioInputs,audio.outputCatalog??[],error):undefined});
  if(!stillCurrent())return;
  const found=kind==='microphone'?await nativeAudioInputs.devices(browserDevices):browserDevices;
  if(!stillCurrent())return;
  const selected=permissionSourceSelection(kind,preferredDevices,found);if(!selected)return;
  const current=kind==='microphone'?[...sources.values()].filter(source=>!source.synthetic).map(source=>({id:source.deviceId??source.stream.getAudioTracks()[0]?.getSettings().deviceId,stream:source.stream,unavailable:source.unavailable})):[{id:cameraSelectionId??cameraStream?.getVideoTracks()[0]?.getSettings().deviceId,stream:cameraStream},...[...(extraCameras?.entries??[])].map(([id,value])=>({id,stream:value.stream}))];
  if(permissionSourcesReady(kind,selected,current))return;
  preferredDevices={...preferredDevices,...selected};writePreferences(localStorage,preferredDevices);
  if(kind==='microphone')for(const source of sources.values())if(!livePermissionStream(source.stream))source.unavailable=true;
  if(kind==='camera'&&cameraStream&&!livePermissionStream(cameraStream))stopCamera();
  await queueSelectedDevices({inputs:kind==='microphone',cameras:kind==='camera',outputs:false});
 })();
 const entry={ticket,task};permissionSourceRestores.set(kind,entry);
 void task.catch(error=>{if(mediaScope.current(ticket))reportError(error);}).finally(()=>{
  if(permissionSourceRestores.get(kind)===entry)permissionSourceRestores.delete(kind);
 });
});
if (navigator.mediaDevices) navigator.mediaDevices.addEventListener('devicechange', () => devices().catch(reportError));
else notice('Kamera und Mikrofon benötigen HTTPS oder einen lokalen Browser.');
extraCameras=new ExtraCameras({media:navigator.mediaDevices,scope:mediaScope,format:requestCameraFormat,verifyStream:verifyCallCameraStream,onAdd:(id,stream)=>{const key='local-camera-extra-'+stream.id;video(stream,key,'Du · '+videoSourceName(stream.getVideoTracks()[0].label,'camera',id),true);for(const peer of peers.values()){for(const track of stream.getTracks())peer.pc.addTrack(track,stream);void refreshVideoSenders(peer);}refreshQuickMedia();},onRemove:(_,stream)=>{const tracks=new Set(stream.getTracks());for(const peer of peers.values()){for(const sender of peer.pc.getSenders())if(tracks.has(sender.track))peer.pc.removeTrack(sender);void refreshVideoSenders(peer);}disposeMedia('local-camera-extra-'+stream.id);refreshQuickMedia();},onError:reportError});
const screenPreviewButton=$('prejoin-share'),screenPreviewStatus=$('prejoin-screen-status'),savedScreenList=document.createElement('div');savedScreenList.className='saved-screen-list';$('prejoin-screen').append(savedScreenList);let screenListBusy=false,screenPicker,browserScreenReload;
function renderSavedScreens(){if(screenPicker){screenPicker.refresh();return;}savedScreenList.replaceChildren();for(const source of screenMemory.entries){const row=document.createElement('div'),toggle=document.createElement('button'),remove=document.createElement('button'),active=()=>screenPreview.streams().find(stream=>screenMemory.id(stream)===source.id);row.className='saved-screen-row';toggle.type=remove.type='button';toggle.className=remove.className='secondary';toggle.textContent=(active()?'✓ ':'')+source.name;toggle.setAttribute('aria-pressed',String(!!active()));setControlIcon(remove,'trash','Bildschirmquelle entfernen: '+source.name);toggle.disabled=remove.disabled=screenListBusy;toggle.onclick=async()=>{if(screenListBusy)return;screenListBusy=true;renderSavedScreens();try{const current=active();if(current){await screenMemory.active(current,false);const retained=screenPreview.takeAll().filter(stream=>stream!==current);current.getTracks().forEach(track=>track.stop());await screenPreview.restore(retained);}else{const stream=await screenMemory.reopen(source.id);await screenPreview.restore([...screenPreview.takeAll(),stream]);}screenPreviewStatus.textContent='';}catch(error){screenPreviewStatus.textContent=error.message;}finally{screenListBusy=false;renderSavedScreens();}};remove.onclick=async()=>{if(screenListBusy)return;screenListBusy=true;renderSavedScreens();try{const current=active();await screenMemory.forgetSource(source.id);if(current){const retained=screenPreview.takeAll().filter(stream=>stream!==current);current.getTracks().forEach(track=>track.stop());await screenPreview.restore(retained);}}catch(error){screenPreviewStatus.textContent=error.message;}finally{screenListBusy=false;renderSavedScreens();}};row.append(toggle,remove);savedScreenList.append(row);}}
screenPreview=new ScreenPreview({media:{getDisplayMedia:()=>screenMemory.capture()},watch:(stream,owner)=>screenMemory.watch(stream,owner),video:$('prejoin-screen-preview'),onState:(state,text)=>{screenPreviewStatus.textContent=text;screenPreviewButton.disabled=state==='loading';setControlIcon(screenPreviewButton,'screen',state==='ready'?'Bildschirmfreigabe beenden':'Bildschirmquelle wählen');browserScreenReload?.sync();screenPreviewButton.setAttribute('aria-pressed',String(state==='ready'));renderSavedScreens();}});
async function togglePrejoinScreen(){if(screenListBusy)return;if(screenPreview.stream){await screenMemory.forget(screenPreview.streams());screenPreview.stop();await native?.stopShare();return;}if(native){const capability=await native.capabilities();if(!capability.screen){await native.permissions?.();screenPreviewStatus.textContent='Bildschirmfreigabe noch nicht vorhanden.';return;}}await screenPreview.start();}
screenPreviewButton.onclick=()=>togglePrejoinScreen().catch(error=>{screenPreviewStatus.textContent=error.message;});
if(native?.screenSources){screenPreviewButton.hidden=true;savedScreenList.hidden=true;screenPicker=mountScreenSourcePicker({root:$('prejoin-screen'),preview:screenPreview,memory:screenMemory,allowed:()=>$('session').hidden!==false,onSuccess:()=>{screenPreviewStatus.textContent='';},onError:error=>{screenPreviewStatus.textContent=error.message;}});}else{setControlIcon(screenPreviewButton,'screen','Bildschirmquelle wählen');browserScreenReload=mountBrowserScreenReload({root:$('prejoin-screen'),preview:screenPreview,toggle:screenPreviewButton,allowed:()=>$('session').hidden!==false,onError:error=>{screenPreviewStatus.textContent=error.message;}});}
window.addEventListener('pagehide',()=>{screenMemory.cancel();screenPreview.stop();});
mountStartWindowFit({native,root:$('prejoin-layout'),main:document.querySelector('main'),session:$('session'),afterCall:$('after-call'),header:document.querySelector('header')});
if(native?.savedScreens)void screenMemory.restore().then(async value=>{if(screenPreview.stream){value.streams.forEach(stream=>stream.getTracks().forEach(track=>track.stop()));return;}await screenPreview.restore(value.streams);if(mediaScope.active&&!closed)await adoptPrejoinScreen();if(value.errors.length)screenPreviewStatus.textContent=value.errors.join(' · ');}).catch(error=>{screenPreviewStatus.textContent=error.message;});

$('save-room').onclick=async()=>{const button=$('save-room');button.disabled=true;button.textContent='… Raum speichern';try{if(!session.permanent){const response=await fetch(serviceURL('/api/permanent-room'),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+session.token},body:'{}',signal:AbortSignal.timeout(5000)});const value=await response.json();if(!response.ok||value.permanent!==true)throw Error(value.error??'Nur der Gastgeber kann diesen Raum dauerhaft machen.');session={...session,...value};sessionStorage.setItem('8020-session',JSON.stringify(session));}savedRooms.save(session);savedRoomsUI?.render();button.textContent='✓ Raum gespeichert';notice('Raum gespeichert.');}catch(error){button.disabled=false;button.textContent='☆ Raum speichern';notice('Raum nicht gespeichert: '+error.message);}};
const roomId = location.pathname.split('/')[2]; if (roomId) $('room').value = roomId;
if(roomId)$('use-password').closest('label').hidden=true;
const roomEntry=mountRoomEntry({fixed:!!roomId,onTarget:result=>{if(roomId&&typeof roomBranding==='object')void roomBranding.apply(result.branding??null);if(roomId){const needed=result.passwordRequired===true&&!pendingOwnerKey;$('use-password').checked=needed;$('use-password').onchange();}},input:$('room'),button:$('enter-room'),status:$('room-target-status'),origin:serviceOrigin,invitationOrigin,url:target=>serviceURL('/api/room-target?room='+encodeURIComponent(target))});
hostPasswordEntry=mountHostPasswordEntry({input:$('room'),form:$('room-form'),button:$('enter-room'),fixed:!!roomId,url:target=>serviceURL('/api/room-target?room='+encodeURIComponent(target)),visible:()=>$('session').hidden,onCancel:()=>{joinPreparation?.abort();accessRequest.stop();}});
const savedSettings=mountSavedRoomSettings({hostAccessURL:serviceURL('/api/host-password-settings'),roomAccountURL:serviceURL('/api/room-account'),accountSession,brandingURL:serviceURL('/api/branding'),logoURL:id=>serviceURL('/api/branding-logo/'+id),dialog:$('saved-room-settings'),url:serviceURL('/api/saved-room-settings'),invitationOrigin,copy:copyPublicRoomLink});
const roomBookmarks=new RoomBookmarks({store:savedRooms,pendingStorage:localStorage,url:serviceURL('/api/bookmark')});
async function copyPublicRoomLink(value){if(native?.copyInvitation){const target=parseRoomTarget(value,{origins:[serviceOrigin,invitationOrigin]}),result=await native.copyInvitation(target);if(!result?.ok||result.link!==value)throw Error('Zwischenablage nicht bestätigt.');}else await copyBrowserText(value);}
const prejoinCopy=mountRoomCopy({button:$('copy-room-link'),field:$('prejoin-copy-fallback'),manualField:true,status:$('prejoin-copy-status'),copy:copyPublicRoomLink,value:async()=>{
 const target=parseRoomTarget($('room').value,{origins:[serviceOrigin,invitationOrigin]});let room=savedRooms.find(target);
 if(!room){room=await roomBookmarks.save({target,name:$('name').value,password:$('use-password').checked?$('password').value:'',ownerKey:pendingOwnerKey??undefined});savedRoomsUI.render();}
 return publicRoomLink(invitationOrigin,room.slug??room.room);
}});
$('room').addEventListener('input',()=>{prejoinCopy.reset();$('prejoin-copy-fallback').hidden=true;$('prejoin-copy-status').textContent='';});

savedRoomsUI=mountSavedRooms({store:savedRooms,list:$('saved-rooms'),add:$('new-room'),star:$('bookmark-room'),onSettings:room=>void savedSettings.open(room).catch(error=>notice(error.message)),input:$('room'),name:$('name'),onChange:()=>void roomEntry.check(),onError:error=>notice('Raum konnte nicht aus der Liste entfernt werden: '+error.message)});if(!roomId&&!$('room').value.trim())savedRoomsUI.choose();else if(roomId)$('permanent-rooms').hidden=true;
let pendingOwnerKey=new URLSearchParams(location.hash.slice(1)).get('owner');
$('bookmark-room').onclick=async()=>{const button=$('bookmark-room'),status=$('bookmark-status'),target=$('room').value;button.dataset.busy='true';button.disabled=true;button.textContent='…';status.dataset.saved='false';status.textContent='Wird gespeichert …';try{const normalized=parseRoomTarget(target,{origins:[serviceOrigin,invitationOrigin]}),remembered=savedRooms.find(normalized);const room=await roomBookmarks.save({target:normalized,name:$('name').value,password:$('use-password').checked?$('password').value:'',ownerKey:remembered?.ownerKey??pendingOwnerKey??undefined});savedRoomsUI.render();let same=false;try{same=parseRoomTarget($('room').value,{origins:[serviceOrigin,invitationOrigin]})===normalized;}catch{}if(same)savedRoomsUI.choose(room.room);status.dataset.saved='true';status.textContent='✓ Raum gespeichert.';}catch(error){status.textContent='Nicht gespeichert: '+error.message;}finally{button.dataset.busy='false';savedRoomsUI.refresh();}};
if(roomId&&!$('name').value){const remembered=savedRooms.find(roomId.toLowerCase());if(remembered)$('name').value=remembered.name;}
if(pendingOwnerKey){history.replaceState(null,'',location.pathname+location.search);notice('Privater Gastgeberzugang erkannt.');}
try {
  const saved = JSON.parse(sessionStorage.getItem('8020-session'));
  if (saved && (saved.room === roomId||saved.slug?.toLowerCase()===roomId?.toLowerCase()) && saved.expires > Date.now()) {
    session = saved;updateOwnerLink();setSessionEnabled(false); $('entry').hidden = true; $('session').hidden = false; $('lock').hidden = session.role !== 'host'; $('end-room').hidden = session.role !== 'host'; $('room-action-status').hidden=!roomActions.jobs.length;
    $('room-title').textContent = session.slug??(session.name + 's Musikraum');roomNameEditor.refresh();
    if(session.waiting)connect();else loadConfiguration();
  }
} catch { sessionStorage.removeItem('8020-session'); }
function foregroundRoom(){syncAndroidCallAudio();roomActions.online();if(session&&!closed){configLoader?.online();connection?.foreground();refreshMediaStatus();}}
window.addEventListener('online',foregroundRoom);
window.addEventListener('pageshow',foregroundRoom);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')foregroundRoom();});

const soundButton = document.createElement('button');soundButton.className='tap-to-start-button';soundButton.hidden=true;soundButton.disabled=!mediaScope.active;soundButton.textContent='🔊 Ton starten';soundButton.setAttribute('aria-label','Ton starten');
const outputStatus=document.createElement('p');outputStatus.setAttribute('role','status');outputStatus.setAttribute('aria-live','polite');outputStatus.hidden=true;const tapPanel=document.createElement('div');tapPanel.className='tap-to-start';tapPanel.hidden=true;const tapText=document.createElement('p');tapText.textContent='Bitte einmal antippen, um den Ton zu starten.';tapPanel.append(tapText,soundButton);document.body.append(tapPanel);$('quality').after(outputStatus);appNotices.addSource(outputStatus);
// Any tap or key while sound waits for a gesture starts it (the click itself is the gesture Safari needs).
for(const type of ['click','touchend','keydown'])document.addEventListener(type,event=>{if(tapPanel.hidden||soundButton.disabled||soundButton.contains(event.target))return;void soundButton.onclick?.();},{capture:true});
audioOutput=new OutputActivation({allowed:()=>mediaScope.active&&!closed,snapshot:()=>{const blockedSpeech=[...document.querySelectorAll('#videos audio')].some(element=>!element.muted&&element.srcObject?.getAudioTracks().some(track=>track.readyState!=='ended')&&element.paused);return{ready:context===audio.context&&audio.running&&!blockedSpeech,state:blockedSpeech&&audio.running?'media-blocked':audio.context?.state};},activate:async()=>{for(const peer of peers.values())peer.playbackFailed=false;await audioContext();await Promise.all([...document.querySelectorAll('#videos audio')].filter(element=>!element.muted).map(element=>element.play()));},onState:value=>{soundButton.hidden=!value.visible;tapPanel.hidden=!value.visible;soundButton.disabled=!value.allowed;outputStatus.hidden=!value.visible;// After a real tap still failed, say what failed (e.g. a dead output device) instead of asking again.
 tapText.textContent=value.state==='failed'&&value.tapped?'Ton startet nicht: '+value.error:'Bitte einmal antippen, um den Ton zu starten.';outputStatus.textContent=value.visible?tapText.textContent:'';if(value.state==='failed')globalThis.connectSessionLog?.event('output-start',{ok:false,error:String(value.error).slice(0,120)});}});
soundButton.onclick=async()=>{
 if(!mediaScope.active||closed)return;
 const ticket=mediaScope.ticket();
 await audioOutput.start(true);
 if(mediaScope.current(ticket)&&!closed&&audioOutput.state==='ready'&&preferredDevices.inputs?.length)
  await queueSelectedDevices({inputs:true,cameras:false,outputs:false});
};
audioOutput.refresh();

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

const browserSettled=new SettledDelay(),hostSyncMix=new HostSyncMix();
// Re-evaluated often and cheaply; only real changes touch the audio graph.
function syncHostMix(){
 const live=!closed&&session?.role==='host'&&mediaScope.active&&peers.size>0,program=[...sources.values()].find(source=>source.program&&!source.unavailable&&source.graph?.context===context)??null;
 const microphone=live&&program?hostMixMicrophone(sources.values(),{context,mode}):null,before=hostSyncMix.mixed;
 if(!(live&&browserSyncMode==='host'&&program&&microphone)){hostSyncMix.stop();}
 else{
  const track=microphone.stream?.getAudioTracks?.()[0],echo=microphone.graph.echoFilter,delayMs=ownLoopMs({context,outputContext:audio.outputContext(audio.outputDevice),trackLatency:track?.getSettings?.().latency,echoFrames:echo?.enabled?echo.latencyFrames:0,rate:context.sampleRate});
  hostSyncMix.update({active:true,program,microphone,audible:programAudioActive(program),delayMs});
 }
 if(before!==hostSyncMix.mixed)globalThis.connectSessionLog?.event('host-mix',hostSyncMix.snapshot());
}
if(typeof SessionLog==='function')globalThis.connectSessionLog=new SessionLog({native,run:audioTimelineJournal.run});
const musicBitrate=new OpusMusicBitrate();
const renderSlip=new RenderSlip();
let sessionLagAt=0,sessionLagMax=0,sessionDiagAt=0,sessionFlagsKey=null,latencyKey=null,latencyAt=-Infinity,appBuild;const loggedAudioModes=new Map();
// The version comes from the desktop app; the flags row waits until it is known (null in a browser).
if(globalThis.connectSessionLog?.supported)try{Promise.resolve(native.updateStatus?.()).then(value=>{appBuild=value?.currentVersion??null;},()=>{appBuild=null;});}catch{appBuild=null;}
// Log only, on change: test room or lesson, app version, real output latency (looked at every 10 s) and each participant's audio mode.
function logSessionChanges(now){
 try{
  const log=globalThis.connectSessionLog;if(!log?.supported||!mediaScope.active)return;
  const flags=sessionFlags({names:[session.slug,session.room],role:session.role,desktop:!!native,build:appBuild}),flagsKey=session.id+JSON.stringify(flags);
  if(appBuild!==undefined&&flagsKey!==sessionFlagsKey){sessionFlagsKey=flagsKey;log.event('session-flags',flags);}
  if(context&&now-latencyAt>=10000){
   latencyAt=now;const out=audio.outputContext?.(audio.outputDevice),ms=value=>Number.isFinite(value)?Math.round(value*1000):null,row={baseMs:ms(context.baseLatency),outMs:ms(context.outputLatency),sink:context.sinkId?.type==='none'?'none':'device',deviceBaseMs:ms(out?.baseLatency),deviceOutMs:ms(out?.outputLatency),separate:!!out&&out!==context,rate:context.sampleRate},key=JSON.stringify(row);
   if(key!==latencyKey){latencyKey=key;log.event('audio-latency',row);}
  }
  if(session.role==='host'){
   // mode = this participant's own setting (null: the room mode of the sample rows applies); slot 0 = this host.
   const note=(id,slot,state)=>{const row=audioModeRow(participantAudioMode(guestPolicy.state,id),state),key=JSON.stringify(row);if(key!==loggedAudioModes.get(id)){if(loggedAudioModes.size>64)loggedAudioModes.clear();loggedAudioModes.set(id,key);log.event('audio-mode',{slot,...row});}};
   note(session.id,0);for(const p of [...peers.values()].slice(0,12))note(p.id,audioTimeline.slot(p.id),p.audioModeState);
  }
 }catch(error){console.warn('[connect-log]',error?.message??error);}
}
// One row per second while a call runs: enough to line up any fault in a
// recording with clocks, delays, buffers on both sides, sources and modes.
// HD playout of one peer: rendered audio and mounted HD sources, for the empty-time meter (hd-empty.js).
function hdPlayout(p){try{const play=p.background?p.playout:p.playoutMetrics?.snapshot?.();return{audioMs:play?.renderedAudioMs,sources:remoteMix.sources(p.id).filter(source=>source.mode==='lossless'&&!source.muted&&!source.unavailable).length};}catch{return{audioMs:null,sources:0};}}
function logSession(now){
 sessionLagMax=Math.max(sessionLagMax,sessionLagAt?now-sessionLagAt-1000:0);sessionLagAt=now;
 if(!session||closed)return;
 logSessionChanges(now);
 const program=[...sources.values()].find(source=>source.program);
 globalThis.connectSessionLog?.sample({
  ctx:context?{ms:Math.round(context.currentTime*100000)/100,state:context.state,sink:context.sinkId?.type??'device',base:context.baseLatency,out:context.outputLatency}:null,
  rec:roomRecorder.active?{bytes:roomRecorder.bytes,inputs:roomRecorder.inputs.size}:null,
  mode,sync:browserSyncMode,browserDelayMs:browserSyncDelayMs,mix:hostSyncMix.snapshot(),clock:audio.clockSnapshot?.(),
  program:program?{muted:program.muted===true,paused:program.programPaused===true,unavailable:!!program.unavailable,rms:program.meter?.rms,gainDb:program.gainDb}:null,
  src:[...sources.values()].slice(0,6).map(source=>{const ef=source.graph?.echoFilter;return{slot:audioTimeline.slot(String(source.id)),program:source.program===true,muted:source.muted===true,direct:source.directSend===true,rms:source.meter?.rms,peak:source.meter?.peak,echo:ef?.enabled===true,echoFrames:ef?.latencyFrames,...(ef?.enabled&&Number.isFinite(ef.prePeak)?{prePeak:Math.round(ef.prePeak*1e6)/1e6,preSat:ef.preSat??0,...(Number.isFinite(ef.postPeak)?{postPeak:Math.round(ef.postPeak*1e6)/1e6,postOver:ef.postOver??0}:{})}:{}),...(source.inputOverload===true?{overload:true}:{}),leveler:source.graph?.autoLeveler?.gainDb};}),
  peers:[...peers.values()].slice(0,6).map(p=>{const v=hdPlayout(p),hd=hdEmpty.sample('row:'+p.id,v.audioMs,v.sources,now);return{slot:audioTimeline.slot(p.id),state:p.pc?.connectionState,net:p.networkPath,rx:p.receiveRows,...(hd?{hd}:{})};})});
 // Devices are announced after joining; keep the microphone chooser current.
 if(session.role==='host')void native?.browserLobbyParticipants?.(lobbyParticipants())?.catch?.(()=>{});
 if(session.role==='guest'&&now-sessionDiagAt>=5000){
  sessionDiagAt=now;const lagMs=Math.round(sessionLagMax);sessionLagMax=0;
  for(const p of peers.values())if(p.member?.role==='host'&&p.control?.readyState==='open'&&p.control.bufferedAmount<4096)try{const hdIn=(v=>hdEmpty.sample('diag:'+p.id,v.audioMs,v.sources,now))(hdPlayout(p)),report={type:'session-diag-v1',lagMs,clockMs:context?Math.round(context.currentTime*1000-now):null,rate:context?.sampleRate??null,mode,hidden:document.hidden===true,audio:p.receiveRows??[],...(hdIn?{hd:hdIn}:{})},full=JSON.stringify({...report,...guestDiagExtras(p)});
   // The receiving side drops control messages above 4096 characters: the additions must never cost the report itself.
   p.control.send(full.length<=3600?full:JSON.stringify(report));}catch{}
 }
}
// Added to the guest's report: the picture received from the host since the last report (whole window, read
// from the statistics the regular round fetched last), round trip and kind of route. Older hosts ignore it.
function guestDiagExtras(p){
 try{const video=p.lastStats?(p.diagVideo??=new VideoCounters()).read(p.lastStats):null,route=p.iceRoute;return{...(video?{videoMs:video.ms,video:video.rx.slice(0,4)}:{}),rttMs:p.networkPath?.rttMs??null,route:route?{local:route.local,remote:route.remote,protocol:route.protocol}:null};}catch{return{};}
}
// A recorder owns its own nodes; only the live send and receive inputs change.
function dropQueuedAudio(){
 let droppedSources=0,droppedPeers=0;
 for(const source of sources.values())if(!source.unavailable&&!source.program&&source.graph?.context===context)try{if(source.graph.refreshInput?.()){source.input=source.graph.input;droppedSources++;}}catch(error){reportError(error);}
 for(const peer of peers.values())for(const entry of peer.speechViews?.values()??[])try{const graph=entry.view?.card?.audioGraph;if(graph?.context===context&&graph.refreshInput?.())droppedPeers++;}catch(error){reportError(error);}
 return{sources:droppedSources,peers:droppedPeers};
}
// Desktop Safari can leave capture running while its render clock crawls.
const safariDesktopVersion=Number(/Macintosh.*Version\/(\d+)[^ ]* Safari\//.exec(navigator.userAgent)?.[1]);
const safariDesktopCapture=!mobileClient&&safariDesktopVersion>0&&safariDesktopVersion<=17;
function checkSlowGuestCapture(clock) {
 return safariDesktopCapture&&session?.role==='guest'&&[...sources.values()].some(source=>!source.program&&!source.synthetic&&!source.muted&&!source.unavailable&&source.graph?.context===clock);
}
// A frozen output device piles up received audio; notice it within a second.
setInterval(()=>{
 const access=session,epoch=mediaScope.epoch;
 if(access&&!closed&&mediaScope.active&&renderSlip.observe(context,performance.now())){hdOverload.slip(renderSlip.slipMs);const dropped=dropQueuedAudio();globalThis.connectSessionLog?.event('render-slip',{ms:renderSlip.slipMs,sudden:renderSlip.sudden,mode,droppedSources:dropped.sources,droppedPeers:dropped.peers});}
 syncHostMix();
},250);
// Log only, once per statistics round and link: route changes, the picture as sent and received, playout delay.
// Uses the statistics the round already fetched and never throws into the call.
function logPeerStats(p,stats){
 try{
  p.lastStats=stats;const log=globalThis.connectSessionLog;if(!log?.supported)return;
  const slot=audioTimeline.slot(p.id),route=p.iceRoute,net=p.networkPath,key=route?[route.local,route.remote,route.protocol,route.relayProtocol??'',net?.network??''].join('/'):null;
  if(key&&key!==p.loggedRoute){p.routeChanges=p.loggedRoute?(p.routeChanges??0)+1:0;p.loggedRoute=key;log.event('ice-route',{slot,local:route.local,remote:route.remote,protocol:route.protocol,relayProtocol:route.relayProtocol??null,network:net?.network??null,changes:p.routeChanges});}
  const video=(p.videoCounters??=new VideoCounters()).read(stats);
  if(video.tx.length||video.rx.length||video.playoutMs!==null)log.event('peer-stats',{slot,ms:video.ms,rttMs:net?.rttMs??null,playoutMs:video.playoutMs,tx:labelVideoRows(p,video.tx),rx:video.rx});
 }catch(error){console.warn('[connect-log]',error?.message??error);}
}
// Know the route while HD is being judged, not only at the next regular round.
function measureStart(peer){if(peer.startMeasured)return;peer.startMeasured=true;for(const delay of [400,1000,1600])setTimeout(()=>{if(closed||peers.get(peer.id)!==peer||peer.removing||peer.pc.connectionState!=='connected')return;peer.pc.getStats().then(stats=>applyPeerStats(peer,stats)).catch(()=>{});},delay);}
const silentRebuilds=new Map();
function applyPeerStats(p,stats){
 if(closed||peers.get(p.id)!==p||p.removing)return;
 p.iceRoute=iceRoute(stats);p.networkPath=typeof networkPath==='function'?networkPath(stats):null;
 if(typeof ReceiveCounters==='function')p.receiveRows=(p.receiveCounters??=new ReceiveCounters()).read(stats);
 // 2.12.2026 (15:08) and 10.12.2026 (15:42): a guest's sound arrives but is not played. Mount that one track again,
 // then rebuild the link (silent-track-watch.js). player/mount in the log tell whether there was anything to mount.
 // Every guest silent at once, or a stopped audio clock: that is this device's own output, not one of the links.
 const outputStuck=typeof SilentTrackWatch==='function'&&(context?.state!=='running'||(others=>others.length>0&&others.every(other=>other.silentTracks?.silent))([...peers.values()].filter(other=>other!==p&&!other.removing&&other.pc?.connectionState==='connected')));
 if(typeof SilentTrackWatch==='function')for(const due of (p.silentTracks??=new SilentTrackWatch({now:()=>performance.now(),id:p.id,rebuilds:silentRebuilds})).update(p.receiveRows,{stuck:outputStuck,playing:(typeof linkAudioMode==='function'?linkAudioMode(p):mode)!=='lossless'})){
  const trackId=p.pc?.getTransceivers?.().find(t=>String(t.mid)===due.mid)?.receiver?.track?.id,old=trackId&&p.speechViews?.get(trackId),entry=trackId&&p.speechMounts?.get(trackId),listed=remoteMix.sources(p.id).find(source=>source.stream===(entry?.stream??old?.stream));
  globalThis.connectSessionLog?.event('guest-audio-silent',{slot:audioTimeline.slot(p.id),mid:due.mid,forMs:due.forMs,action:due.action,player:!!old,mount:!!entry,trackMuted:entry?.track?.muted??null,playerError:old?.view?.element?.error?.code??null,source:!listed?'unlisted':listed.unavailable?'unavailable':listed.muted?'muted':'active',context:context?.state??null});
  if(p.removing)continue;
  try{
   if(due.action==='remount'&&entry){if(old){disposeMedia(old.view.card.id);p.speechViews.delete(trackId);}entry.mount();}
   else if(due.action==='rebuild')peerRecovery.request(p.id,'audio-stalled');
  }catch(error){reportError(error);}
 }
 // Weak link to this peer: audio first. Picture and Opus bitrate to this peer only follow the level (link-adapt.js).
 // Nothing here may stop the rest of this round: the other watchdogs share it.
 if(typeof LinkAdapt==='function')try{
  if(p.pc?.connectionState!=='connected')p.linkAdapt?.interrupted();
  else{const net=p.networkPath,seen=reportedLink(stats),rttMs=net?.rttMs==null&&seen.rttMs===null?null:Math.max(net?.rttMs??0,seen.rttMs??0),lossPct=seen.lossPct,kbit=net?.outgoingKbit??null,route=p.iceRoute?[p.iceRoute.local,p.iceRoute.remote,p.iceRoute.protocol,p.iceRoute.relayProtocol??''].join('/'):undefined;
   const step=(p.linkAdapt??=new LinkAdapt()).update({rttMs,lossPct,kbit,route,pin:linkAdaptPin(),video:(p.videoSendStats?.length??0)>0,screen:typeof screenStream!=='undefined'&&!!(screenStream||extraScreens?.entries?.size)});
   if(step){globalThis.connectSessionLog?.event('link-adapt',{slot:audioTimeline.slot(p.id),level:step.level,reason:step.reason,kbit,rttMs,lossPct,baseMs:p.linkAdapt.base});void refreshVideoSenders(p);if(typeof showLinkAdapt==='function')showLinkAdapt();}}
 }catch(error){console.warn('[link-adapt]',error?.message??error);}
 if(typeof musicBitrate==='object')for(const entry of p.speech?.senders?.values?.()??[])if(entry.sender)void musicBitrate.sync(entry.sender,{mode:typeof hostSyncMix==='object'&&hostSyncMix.mixed&&mode==='speech'?'opus':typeof linkAudioMode==='function'?linkAudioMode(p):mode,outgoingKbit:p.networkPath?.outgoingKbit,lossPercent:p.networkPath?.sentLossPercent,video:(p.videoSendStats?.length??0)>0,cap:typeof linkAudioCap==='function'&&!(typeof legacyAudio!=='undefined'&&legacyAudio)?linkAudioCap(p.linkAdapt?.level):null,onRefused:()=>globalThis.connectSessionLog?.event('link-adapt',{slot:audioTimeline.slot(p.id),level:p.linkAdapt?.level??null,reason:'unsupported',kind:'audio'})});
 if(p.background&&p.pcm&&typeof channelBridge?.setPeerLink==='function')channelBridge.setPeerLink(p.pcm.id,{cap:typeof linkAudioCap==='function'&&!(typeof legacyAudio!=='undefined'&&legacyAudio)?linkAudioCap(p.linkAdapt?.level):null,outgoingKbit:p.networkPath?.outgoingKbit??null,video:(p.videoSendStats?.length??0)>0});
p.iceInventory=iceCandidateSummary(stats);
 p.videoState.observeDecoded(stats);
 p.videoPlaybackRecovery?.observe({connected:p.pc.connectionState==='connected',eligible:document.visibilityState==='visible',sources:p.videoState.sources.values(),transceivers:p.pc.getTransceivers(),stats,playbackFor:mid=>{const track=p.pc.getTransceivers().find(value=>value.mid===mid)?.receiver?.track,view=track? p.videoViews.get(track.id):null;return view&&!view.card?.hidden?view.element:null;}});
 p.videoRecovery?.observe({connected:p.pc.connectionState==='connected',eligible:session?.role==='host'&&p.member.role==='guest'&&p.videoRepair===true&&p.control?.readyState==='open',sources:p.videoState.sources.values(),transceivers:p.pc.getTransceivers(),stats,playbackFor:mid=>{if(document.visibilityState!=='visible')return null;const track=p.pc.getTransceivers().find(value=>value.mid===mid)?.receiver?.track;return track?p.videoViews.get(track.id)?.element??null:null;}});
 p.videoSendStats=videoSendSnapshot(stats,p.pc?.getTransceivers?.()??[]);
 // A frame rate lowered by the 360p floor counts like a weak link here: neither the encoder nor the camera is at fault.
 const judged=sender=>p.linkAdapt?.level||(typeof videoFloor==='object'&&videoFloor?.slowed(sender)?1:0);
 // Hardware H.264 has to prove itself; otherwise this sender goes back to the negotiated codec once.
 if(typeof videoCeiling==='object'&&videoCeiling)try{const pinned=typeof readCeilingPin==='function'&&videoCeiling.setPin(readCeilingPin((()=>{try{return localStorage;}catch{return null;}})()));for(const transceiver of p.pc?.getTransceivers?.()??[]){const sender=transceiver.sender;if(!videoCeiling.tracked(sender)||sender.track?.readyState!=='live')continue;if(pinned){globalThis.connectSessionLog?.event('video-ceiling',{slot:audioTimeline.slot(p.id),what:'camera',mid:String(transceiver.mid).slice(0,8),long:videoCeiling.pin===null?'rules':Number.isFinite(videoCeiling.pin)?videoCeiling.pin:null,reason:'pinned'});for(const peer of peers.values())if(!peer.removing)void refreshVideoSenders(peer);}const change=videoCeiling.observe(sender,p.videoSendStats.find(row=>String(row.mid)===String(transceiver.mid)),{level:judged(sender)});if(change){globalThis.connectSessionLog?.event('video-ceiling',{slot:audioTimeline.slot(p.id),what:'camera',mid:String(transceiver.mid).slice(0,8),...change});void refreshVideoSenders(p);}}}catch(error){console.warn('[video-ceiling]',error?.message??error);}
 if(typeof videoFloor==='object'&&videoFloor)try{for(const transceiver of p.pc?.getTransceivers?.()??[]){const sender=transceiver.sender;if(sender?.track?.kind!=='video'||sender.track.readyState!=='live')continue;const change=videoFloor.observe(sender,p.videoSendStats.find(row=>String(row.mid)===String(transceiver.mid)));if(change){globalThis.connectSessionLog?.event('video-floor',{slot:audioTimeline.slot(p.id),mid:String(transceiver.mid).slice(0,8),...change});void refreshVideoSenders(p);}}}catch(error){console.warn('[video-floor]',error?.message??error);}
 if(typeof h264Send==='object'&&h264Send)try{for(const transceiver of p.pc?.getTransceivers?.()??[]){const sender=transceiver.sender;if(h264Send.state(sender)!=='h264')continue;const reason=h264Send.observe(sender,p.videoSendStats.find(row=>String(row.mid)===String(transceiver.mid)),{level:judged(sender),stepped:typeof videoCeiling==='object'&&!!videoCeiling&&videoCeiling.stepped(sender)});if(reason==='verified')globalThis.connectSessionLog?.event('video-codec',{slot:audioTimeline.slot(p.id),mid:String(transceiver.mid).slice(0,8),action:'verified',enc:'hardware'});else if(reason){globalThis.connectSessionLog?.event('video-codec',{slot:audioTimeline.slot(p.id),mid:String(transceiver.mid).slice(0,8),action:'fallback',reason});void refreshVideoSenders(p);}}}catch(error){console.warn('[video-codec]',error?.message??error);}
 p.videoReceiveStats=videoReceiveSnapshot(stats,p.pc?.getTransceivers?.()??[]);
 if(nativeRtpReceiveEnabled){
  const mids=new Map(p.pc.getTransceivers().map(t=>[t.sender,t.mid]));
  const senders=[...(p.speech?.senders??[])].map(([id,entry])=>[id,{sender:entry.sender,mid:mids.get(entry.sender)}]);
  p.browserAudioSend=browserAudioSendSnapshot(stats,senders,id=>sources.get(id)?.graph?.voice.stream.getAudioTracks()[0]);
 }
 p.speechMetrics.update(stats,[...p.speechViews.entries()].filter(([,entry])=>remoteMix.sources(p.id).some(source=>source.mode==='speech'&&!source.unavailable&&source.stream===entry.stream)).map(([trackId,entry])=>({trackId,mid:entry.transceiver?.mid})),performance.now());
 if(typeof SteadyLink==='function'&&opusPackets?.steady)opusPackets.steady(p,(p.steadyLink??=new SteadyLink()).update(p.speechMetrics.snapshot(),performance.now()));
 Object.assign(p,p.speechMetrics.summary());
 p.lastStats=stats;p.lastStatsAt=performance.now();
 if(typeof audioJitterTarget==='object')audioJitterTarget.syncPeer(p,{blitz:typeof guestPolicy==='object'&&guestPolicy.state?.audioPriority===true,metrics:p.speechMetrics.snapshot()});
      const transport=[...stats.values()].find(s=>s.type==='transport' && s.selectedCandidatePairId);
      const pair=transport ? stats.get(transport.selectedCandidatePairId) : [...stats.values()].find(s=>s.type==='candidate-pair' && s.nominated && s.state==='succeeded');
      if (Number.isFinite(pair?.currentRoundTripTime)) {p.rtt=pair.currentRoundTripTime*1000;p.rttAt=performance.now();}
      showMetrics();
 if(typeof logPeerStats==='function')logPeerStats(p,stats);
}

setInterval(() => {
  typeof jamNet==='object'&&jamNet.sync();
  for (const p of peers.values()) {
    if (p.pc.connectionState === 'closed') continue;
    void opusRecovery.poll(p);
    if(p.pc.connectionState==='connected'){if(!p.background && p.pcm?.readyState==='open')p.probe?.tick();
    if(cameraStream || extraCameras?.entries.size || screenStream || p.videoSent.size)void refreshVideoSenders(p);}
    p.pc.getStats().then(stats=>applyPeerStats(p,stats)).catch(()=>{});
  }
  if(typeof showLinkAdapt==='function')showLinkAdapt();
},3000);

// One lightweight sample per second; preserve the bounded history after room end.
setInterval(()=>{
 const access=session,epoch=mediaScope.epoch;
 audio.observeClocks({checkSlow:typeof checkSlowGuestCapture==='function'?checkSlowGuestCapture:undefined,active:()=>!!access&&session===access&&!closed&&mediaScope.active&&mediaScope.epoch===epoch});
 if(!session||closed)return;const now=performance.now();if(typeof logSession==='function')logSession(now);
 if(typeof syncFastLinks==='function')syncFastLinks();if(typeof syncFastBlitz==='function')syncFastBlitz();if(typeof syncFastWayWire==='function')syncFastWayWire();
 if(typeof logAudioRoute==='function')logAudioRoute('tick');
 audioTimeline.capture({...(nativeRtpReceiveEnabled?{nativeTransport:nativeTransportSnapshot()}:{}),routing:audioRoutingSnapshot(audio,[...sources.values()],mode),captureExpiredRanges,localNetwork:typeof jamNet==='object'?jamNet.last?.():null,audioTimeMs:context?.currentTime*1000,audioRate:context?.sampleRate,localCapture:[...sources.values()].map(source=>{const track=source.stream?.getAudioTracks?.()[0],meter=source.meter;return{source:String(source.id),revision:source.revisionBase,frame:meter?.frame,rate:meter?.rate,inputFrames:meter?.inputFrames,missingFrames:meter?.missingFrames,meterAgeMs:source.meterAt===undefined?undefined:Math.max(0,now-source.meterAt),peak:meter?.peak,rms:meter?.rms,enabled:track?.enabled,muted:track?.muted,ready:track?.readyState,graphCurrent:source.graph?.context===context};}),connection:connection?.state,audio:context?.state,recording:roomRecorder.active,recordingRemote:recordingAccess.remote,recordingInputs:roomRecorder.inputs.size,players:players.size,sources:sources.size,nativeCapture:[...sources.values()].map(source=>({source:source.id,stats:nativeInputFor(source.stream)?.stats})).filter(source=>source.stats),captureExpiredPackets:captureExpiredPackets+workerCaptureExpiredPackets,peers:[...peers.values()].map(p=>({id:p.id,network:p.networkPath,speech:p.speechMetrics?.snapshot()??[],browserAudioSend:p.browserAudioSend,...(nativeRtpReceiveEnabled?{browserMix:remoteMix.sources(p.id).filter(source=>source.mode==='speech'&&!source.unavailable).map(source=>{
 const entry=[...(p.speechViews?.values()??[])].find(view=>view.stream===source.stream);
 return{mounted:!!entry,native:entry?.native===true,peak:entry?.native?null:entry?.view.card.audioGraph?.peak()};
})}:{}),videoSend:p.videoSendStats??[],...(p.videoReceiveStats?{videoReceive:p.videoReceiveStats}:{}),worker:p.background,connection:p.pc.connectionState,channel:p.pcm?.readyState,workerAgeMs:p.background?now-p.workerStatsAt:undefined,flow:p.background?p.protocolStats:{...p.receiver.flow(),originalPackets:p.receiver.originalPackets,sourceStale:p.receiver.sourceStale,gaps:p.receiver.gaps},playout:p.background?p.playout:p.playoutMetrics.snapshot(),send:p.background?p.sendSnapshot:p.sendMetrics?.snapshot(),probe:p.background?p.probeMetrics:p.probe?.metrics()}))});
},1000);

// Owner presence watch is separate from call membership and cannot admit guests.
const ownedWaitingPopup=mountOwnedWaiting({root:$('owned-waiting-dialog'),rooms:()=>new SavedRooms(localStorage,serviceOrigin).list(),currentRoom:()=>session&&!closed?session.room:null,start:async room=>{
 if(session&&!closed)throw Error('Bitte zuerst den aktuellen Raum verlassen.');
 const refreshed=new SavedRooms(localStorage,serviceOrigin),owned=refreshed.find(room.room);if(!owned?.ownerKey)throw Error('Dieser Raum ist nicht mehr als eigener Raum gespeichert.');savedRooms.data=refreshed.data;savedRoomsUI.render();savedRoomsUI.choose(room.room);if(!$('name').value.trim()){$('name').focus();throw Error('Bitte deinen Namen eingeben.');}
 const previousOwnerKey=pendingOwnerKey;pendingOwnerKey=owned.ownerKey;try{await $('room-form').onsubmit({preventDefault(){},target:$('room-form'),submitter:$('enter-room')});}finally{pendingOwnerKey=previousOwnerKey;}
 if(session?.room!==room.room||closed){const error=$('notice').textContent||'Raumstart nicht bestätigt.';notice('');throw Error(error);}
},play:async room=>{if(localStorage.getItem('8020-waiting-sound:'+room)!=='off')await arrivalSound.play();}});
const ownedWaitingConnection=new OwnedWaitingConnection({url:serviceURL('/signal').replace(/^http/,'ws'),rooms:()=>new SavedRooms(localStorage,serviceOrigin).list(),onMessage:message=>ownedWaitingPopup.update(message)});
let ownedWaitingContext='';function refreshOwnedWaiting(){const signature=JSON.stringify([session&&!closed?session.room:null,new SavedRooms(localStorage,serviceOrigin).list().map(({room,ownerKey})=>[room,!!ownerKey])]);ownedWaitingConnection.refresh();if(signature!==ownedWaitingContext){ownedWaitingContext=signature;ownedWaitingPopup.refresh();}}
refreshOwnedWaiting();let ownedWaitingTimer=setInterval(refreshOwnedWaiting,2000);
window.addEventListener('pointerdown',()=>{void arrivalSound.arm().catch(()=>{});});
window.addEventListener('pagehide',()=>{clearInterval(ownedWaitingTimer);ownedWaitingConnection.stop();});
window.addEventListener('pageshow',event=>{if(event.persisted){ownedWaitingConnection.start();refreshOwnedWaiting();ownedWaitingTimer=setInterval(refreshOwnedWaiting,2000);}});

const returnedRecordings=mountReturnedRecordings({document,storage:localStorage,sessionStorage,enabled:!native,show:()=>$('entry').hidden===false});
consumeHostEndedNotice({location,history,document,afterClose:()=>returnedRecordings.openAfterHostEnded()});

mountAppUpdates({root:document.querySelector('header'),native:native??androidUpdateBridge(window.Capacitor,document)});
native?.onUpdatePrepare?.(({id})=>{void(async()=>{let ok=false;try{if(recordingBusy)return;const report=await endSession();await recordingHistoryLifecycle.settle();ok=!recordingBusy&&!recordingStopping&&!roomRecorder.active&&!roomRecorder.stopping&&!report.liveTracks&&!report.errors&&(!recordingURL||recordingSavedToFile||$('record-status').dataset.browserStored==='true');}finally{await native.updateReady({id,ok});}})().catch(reportError);});
// The room form is ready: replay a click on "Session starten" that came before app.js had loaded (room-form-guard.js).
window.__connectRoomFormReady=true;{const early=window.__connectPendingRoomSubmit;if(early){window.__connectPendingRoomSubmit=null;const form=$('room-form'),submitter=(early.submitter&&document.getElementById(early.submitter))||$('enter-room');if(typeof form.requestSubmit==='function')form.requestSubmit(submitter);else void form.onsubmit?.({preventDefault(){},target:form,submitter});}}
