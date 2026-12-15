import {NativeOpusSignals} from './native-opus-signals.mjs';
import {effectivePermissions} from '../public/room-policy.js';
import {ActivityRelay} from './activity-relay.mjs';
import {audioModeReceipt} from '../public/session-audio-mode.js';
import {OwnedWaiting} from './owned-waiting.mjs';
import{frontendConfig}from'./frontend-config.mjs';
import {parseRoomTarget} from '../public/room-target.js';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { Rooms } from './rooms.mjs';
import {RoomChat} from './chat.mjs';
import {ChatFiles} from './chat-files.mjs';
import{pipeline}from'node:stream/promises';
import {RoomRecordings} from './recording-history.mjs';
import {RecordingFiles,PRO_TOTAL_BYTES} from './recording-files.mjs';
import {requestKey} from './request-key.mjs';
import {SignalingPresence,mediaSessionId} from './signaling-presence.mjs';
import {JoinFailures} from './join-failures.mjs';
import {previewKind,applyPreview} from './link-preview.mjs';
import {LOGO_MAX_BYTES} from './branding.mjs';
const publicRoot = new URL('../public/', import.meta.url);
const contentTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png':'image/png', '.ico': 'image/x-icon' };

export function createApp({ rooms = new Rooms(), origin = 'http://127.0.0.1:4318', iceServers = [], nativeOrigins = [], webOrigins=[],invitationOrigin=origin,assetPrefix='',turnCredentials = null,iceTransportPolicy='all',trustLoopbackProxy=false,waitingRoom=true,resumeWindowMs=15000,recordingFileDirectory=null,recordingFileOptions={},chatFileDirectory=null,chatFileMaxBytes=100*1024*1024,pro='off',accountPassPublicKey=null } = {}) {
  if(!['all','relay'].includes(iceTransportPolicy))throw new Error('Ungültiger Verbindungsweg.');
  if(!['off','shadow','on'].includes(pro))throw new Error('Ungültiger Connect-Pro-Modus.');
  rooms.proMode=pro;rooms.roomPlans.publicKey=accountPassPublicKey;
  // Sharing a recording through the server is part of Connect Pro once the switch is on; local recording stays free.
  const shareAllowed=room=>{if(pro==='off'||rooms.roomPlans.plan(room)==='pro')return true;if(pro==='shadow'){rooms.roomPlans.count('recording-share');return true;}return false;};
  const nativeOpusSignals=new NativeOpusSignals();
  const sockets = new Map(),controlRequests=new Map(),recordings=new Map(),chat=new RoomChat(rooms),recordingHistory=new RoomRecordings(rooms),chatFiles=chatFileDirectory?new ChatFiles({chat,directory:chatFileDirectory,maxBytes:chatFileMaxBytes,externalReservedBytes:()=>recordingFiles?.pendingBytes()??0}):null;
  const recordingFiles=recordingFileDirectory?new RecordingFiles({recordings:recordingHistory,directory:recordingFileDirectory,externalReservedBytes:()=>[...(chatFiles?.active.values()??[])].reduce((sum,value)=>sum+value.bytes,0),...(pro==='on'?{totalBytes:PRO_TOTAL_BYTES}:{}),...recordingFileOptions,shareAllowed}):null;
  const activityRelay=new ActivityRelay();
  const send = (ws, value) => { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(value)); };
  const broadcast = (room, value, except) => { for (const [id, s] of sockets) if (id !== except && s.member.room === room && s.member.admitted===1) send(s.ws, value); };
  const ownedWaiting=new OwnedWaiting({rooms,entries:sockets,send});
  const joinFailures=new JoinFailures();
  const hostsIn=room=>[...sockets.values()].filter(s=>s.member.room===room&&s.member.role==='host'&&s.member.admitted===1);
  const publishJoinFailures=room=>{const failures=joinFailures.list(room);for(const s of hostsIn(room))send(s.ws,{type:'join-failures',failures});};
  const notifyWaiting=room=>{ownedWaiting.publish(room);if(!waitingRoom&&rooms.policy(room).waitingRoom!==true)return;const waiting=[...sockets.values()].filter(s=>s.member.room===room&&s.member.admitted===0).map(s=>({id:s.member.id,name:s.member.name}));for(const s of sockets.values())if(s.member.room===room&&s.member.role==='host')send(s.ws,{type:'waiting-list',waiting});};
  const recordingContinues=member=>member&&effectivePermissions({...rooms.policy(member.room),controlsLocked:false},member).recording;
  const publishPolicy=result=>{broadcast(result.room,{type:'room-policy',policy:result.policy});for(const [id,value]of recordings)if(value.room===result.room){const member=rooms.authenticate(sockets.get(id)?.token);if(!recordingContinues(member)){recordings.delete(id);recordingHistory.interruptMember(id);broadcast(result.room,{type:'recording-history-changed'});const entry=sockets.get(id);if(entry)send(entry.ws,{type:'recording-revoked'});}}broadcast(result.room,{type:'recording-state',recordings:[...recordings].filter(([,r])=>r.room===result.room).map(([id,r])=>({id,name:r.name}))});};
  // pcmLifetime: the client accepts PCM channels with a 250 ms message lifetime (see public/audio-channels.js).
  const memberInfo=entry=>({id:entry.member.id,name:entry.member.name,role:entry.member.role,...(entry.pcmLifetime===250?{pcmLifetime:250}:{}),...(entry.mediaSession?{mediaSession:entry.mediaSession,mediaEpoch:entry.mediaEpoch}:{})});
  const presence=new SignalingPresence({entries:sockets,windowMs:resumeWindowMs,valid:entry=>!!rooms.authenticate(entry.token),removed:(id,entry,{retainRecording=false,replacement=false,recoverable=false})=>{if(entry.member.role==='host')rooms.hostPasswords.disconnected(id,{replacement,recoverable});if(!retainRecording&&recordingHistory.interruptMember(id))broadcast(entry.member.room,{type:'recording-history-changed'});if(!retainRecording&&recordings.delete(id))broadcast(entry.member.room,{type:'recording-state',recordings:[...recordings].filter(([,r])=>r.room===entry.member.room).map(([id,r])=>({id,name:r.name}))});if(entry.member.admitted===1)broadcast(entry.member.room,{type:'peer-left',id});notifyWaiting(entry.member.room);}});
  // Capacity counts who is really here (including the short resume window), not every access issued in the last twelve hours.
  rooms.present=id=>sockets.has(id);
  rooms.hostPasswords.occupied=room=>[...sockets.values()].some(entry=>entry.member.room===room&&entry.member.admitted===1&&rooms.authenticate(entry.token));
  const frontend=frontendConfig({origin,webOrigins,invitationOrigin,assetPrefix});
  const roomOrigins=[origin,frontend.invitationOrigin,...frontend.webOrigins];
  const allowedOrigins = new Set([origin, ...nativeOrigins,...frontend.webOrigins]);
  const allowed = req => allowedOrigins.has(req.headers.origin);
  const server = createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; connect-src 'self' connect-recording:${frontend.assetPrefix?' '+origin+' '+origin.replace(/^http/,'ws'):''}; media-src 'self'${frontend.assetPrefix?' '+origin:''} blob: connect-recording:; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'`);
    res.setHeader('Cache-Control', 'no-store');
    if (allowed(req)) { res.setHeader('Access-Control-Allow-Origin', req.headers.origin); res.setHeader('Vary', 'Origin'); }
    try {
      const url = new URL(req.url, origin);
      if(url.pathname==='/room'||url.pathname.startsWith('/room/'))res.setHeader('X-Robots-Tag','noindex, nofollow');
      if (req.method === 'OPTIONS') {
        if (!url.pathname.startsWith('/api/') || !allowed(req)) { res.writeHead(403).end(); return; }
        res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-File-Name, X-File-Size, X-File-Offset, X-File-Chunk' }).end(); return;
      }
      if(req.method==='POST'&&/^\/api\/recording-files\/[a-f0-9-]+$/.test(url.pathname)){if(!allowed(req)||req.headers['content-type']!=='application/octet-stream'){res.writeHead(403).end();return;}if(!recordingFiles)throw rooms.issuanceError(503,'Gemeinsamer Aufnahmespeicher noch nicht eingerichtet.');const result=await recordingFiles.upload(req,req.headers.authorization,url.pathname.split('/').at(-1));res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));return;}
      if(['GET','HEAD'].includes(req.method)&&url.pathname.startsWith('/api/recording-download/')){if(req.headers.origin&&!allowed(req)){res.writeHead(403).end();return;}if(!recordingFiles)throw rooms.issuanceError(503,'Gemeinsamer Aufnahmespeicher noch nicht eingerichtet.');const token=url.pathname.split('/')[3],opened=await recordingFiles.open(token,req.headers.range),{entry,handle}=opened;if(opened.status===416){res.writeHead(416,{'Content-Range':'bytes */'+entry.bytes}).end();return;}const filename=encodeURIComponent(entry.file_name).replace(/['()*]/g,char=>'%'+char.charCodeAt(0).toString(16).toUpperCase());res.writeHead(opened.status,{'Content-Type':entry.mime.split(';')[0],'Content-Length':String(opened.end-opened.start+1),'Content-Disposition':(url.searchParams.get('inline')==='1'?'inline':'attachment')+'; filename="recording.'+(entry.mime.startsWith('video/mp4')?'mp4':'webm')+'"; filename*=UTF-8\'\''+filename,'Accept-Ranges':'bytes',...(opened.status===206?{'Content-Range':'bytes '+opened.start+'-'+opened.end+'/'+entry.bytes}:{}),'Cache-Control':'private, no-store','Content-Security-Policy':"sandbox; default-src 'none'",'Access-Control-Expose-Headers':'Content-Range, Content-Length, Content-Disposition, Accept-Ranges'});if(req.method==='HEAD'){await handle.close();res.end();return;}try{await pipeline(handle.createReadStream({start:opened.start,end:opened.end}),res);}catch{res.destroy();}return;}
      // Connect Pro logo: one-time upload id from /api/branding, raw image bytes, checked by their first bytes.
      if(req.method==='POST'&&pro!=='off'&&/^\/api\/branding-logo\/[A-Za-z0-9_-]{24}$/.test(url.pathname)){if(!allowed(req)||req.headers['content-type']!=='application/octet-stream'){res.writeHead(403).end();return;}const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>LOGO_MAX_BYTES)throw rooms.issuanceError(413,'Logo höchstens 256 KB.');chunks.push(chunk);}const result=rooms.branding.logo(url.pathname.split('/')[3],Buffer.concat(chunks));res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));return;}
      if(req.method==='GET'&&url.pathname.startsWith('/api/branding/')){const [,,,account,version]=url.pathname.split('/'),image=rooms.branding.image(account,version);if(!image){res.writeHead(404).end();return;}res.writeHead(200,{'Content-Type':image.mime,'Content-Length':String(image.bytes.length),'X-Content-Type-Options':'nosniff','Cache-Control':'public, max-age=31536000, immutable','Content-Security-Policy':"sandbox; default-src 'none'",'Cross-Origin-Resource-Policy':'cross-origin'}).end(image.bytes);return;}
      if(req.method==='POST'&&url.pathname==='/api/chat-files'){if(!allowed(req)||req.headers['content-type']!=='application/octet-stream'){res.writeHead(403).end();return;}if(!chatFiles)throw rooms.issuanceError(503,'Dateiversand hier noch nicht eingerichtet.');const result=await chatFiles.upload(req,req.headers.authorization?.replace(/^Bearer /,''));broadcast(result.room,{type:'chat-changed'});res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({ok:true,id:result.id,attachment:result.attachment}));return;}
      if(req.method==='GET'&&url.pathname.startsWith('/api/chat-files/')){if(req.headers.origin&&!allowed(req)){res.writeHead(403).end();return;}if(!chatFiles)throw rooms.issuanceError(503,'Dateispeicher hier noch nicht eingerichtet.');const {entry,handle}=await chatFiles.open(req.headers.authorization?.replace(/^Bearer /,''),url.pathname.slice('/api/chat-files/'.length));res.writeHead(200,{'Content-Type':'application/octet-stream','Content-Length':entry.bytes,'Content-Disposition':"attachment; filename=\"download\"; filename*=UTF-8''"+encodeURIComponent(entry.name),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"});try{await pipeline(handle.createReadStream(),res);}catch{res.destroy();}return;}
      if (req.method === 'POST') {
        if (!allowed(req) || req.headers['content-type'] !== 'application/json') { res.writeHead(403).end(); return; }
        let body = ''; for await (const chunk of req) { body += chunk; if (Buffer.byteLength(body) > 4096) throw new Error('Anfrage zu groß.'); }
        const input = JSON.parse(body), key = requestKey(req,{trustLoopbackProxy});
        let result;
        if(url.pathname==='/api/chat'){const changed=chat.change(req.headers.authorization?.replace(/^Bearer /,''),input);if(input.action==='clear'||input.action==='delete'){if(chatFiles)await chatFiles.removeQueued(changed.room,{cancel:input.action==='clear'});else if(rooms.db.prepare('SELECT id FROM chat_file_deletions WHERE room=? LIMIT 1').get(changed.room))throw rooms.issuanceError(503,'Dateilöschung wartet auf den eingerichteten Dateispeicher.');}if(input.action!=='typing')broadcast(changed.room,{type:'chat-changed'});if(changed.typing)broadcast(changed.room,{type:'chat-typing',...changed.typing});result={ok:true,...(changed.id===undefined?{}:{id:changed.id})};}
        else if(url.pathname==='/api/enter')result=await rooms.issue('enter',{...input,waiting:waitingRoom,room:input.room?parseRoomTarget(input.room,{origins:roomOrigins}):''},key);
        else if(url.pathname==='/api/host-password-settings'){const body={...input,room:parseRoomTarget(input.room,{origins:roomOrigins})};if(input.action==='get')result=rooms.hostPasswords.settings(body);else if(input.action==='set')result=await rooms.hostPasswords.configure(body,key);else throw rooms.issuanceError(400,'Ungültige Passwortaktion.');}
        else if(url.pathname==='/api/host-password')result=await rooms.issue('host-password',input,key);
        else if (url.pathname === '/api/rooms') result = await rooms.issue('create',input,key);
        else if(url.pathname==='/api/owner'){result=await rooms.issue('owner',input,key);for(const[id,entry]of [...sockets])if(entry.member.room===result.room&&entry.passwordHost&&!rooms.authenticate(entry.token)){presence.remove(id,entry);entry.ws.close(4000,'Besitzer hat den Raum geöffnet');}}
        else if (url.pathname === '/api/join') result = await rooms.issue('join',{...input,waiting:waitingRoom,room:parseRoomTarget(input.room,{origins:roomOrigins})},key);
        // Only rooms with a host online get a notice; the answer never says whether the room exists.
        else if(url.pathname==='/api/join-failure'){let room=null;try{room=rooms.target(parseRoomTarget(String(input.room??''),{origins:roomOrigins}))?.room??null;}catch{}if(room&&input.reason==='resolved'){if(joinFailures.clear(room,String(input.attempt??'')))publishJoinFailures(room);}else if(room&&hostsIn(room).length&&joinFailures.record({...input,room},key))publishJoinFailures(room);result={ok:true};}
        else if(url.pathname==='/api/permanent-room')result=rooms.makePermanent(req.headers.authorization?.replace(/^Bearer /,''));
        else if(url.pathname==='/api/room-name'){result=rooms.rename(req.headers.authorization?.replace(/^Bearer /,''),input);broadcast(result.room,{type:'room-name',...result});result={...result,...(!rooms.hostPasswords.restricted(rooms.host(req.headers.authorization?.replace(/^Bearer /,'')).id)?{ownerKey:rooms.ownerKey(result.room)}:{})};}
        else if(url.pathname==='/api/audio-mode'){result=rooms.changeAudioMode(req.headers.authorization?.replace(/^Bearer /,''),input);publishPolicy(result);}
        else if(url.pathname==='/api/policy'){result=rooms.changePolicy(req.headers.authorization?.replace(/^Bearer /,''),input);publishPolicy(result);}
        else if(url.pathname==='/api/bookmark')result=await rooms.bookmark({...input,room:parseRoomTarget(input.room,{origins:roomOrigins})},key);
        else if(url.pathname==='/api/saved-room-settings'){result=rooms.ownedSettings({...input,room:parseRoomTarget(input.room,{origins:roomOrigins})},waitingRoom);if(input.action==='save'){publishPolicy(result);broadcast(result.room,{type:'locked',locked:result.locked});}}
        else if(url.pathname==='/api/participant-control'){const host=rooms.host(req.headers.authorization?.replace(/^Bearer /,'')),target=sockets.get(input.id);if(!target||target.member.room!==host.room||target.member.role!=='guest'||target.member.admitted!==1)throw rooms.issuanceError(403,'Teilnehmer nicht erreichbar oder nicht in diesem Raum.');if(!['mute','unmute','gain','microphone-on','microphone-off','camera-off','screen-off','video-source-remove'].includes(input.action)||['mute','unmute','gain'].includes(input.action)&&(!Number.isInteger(input.source)||input.source<0||input.source>0xffffffff)||input.action==='video-source-remove'&&(typeof input.videoSource!=='string'||!input.videoSource.length||input.videoSource.length>128||/[\x00-\x1f]/.test(input.videoSource))||input.action==='gain'&&(!Number.isFinite(input.gain)||input.gain< -60||input.gain>20))throw rooms.issuanceError(400,'Ungültige Medienaktion.');const operation=crypto.randomUUID();for(const [id,p]of controlRequests)if(p.expires<Date.now())controlRequests.delete(id);if(controlRequests.size>=128)throw rooms.issuanceError(409,'Zu viele unbestätigte Medienaktionen.');controlRequests.set(operation,{host:host.id,target:target.member.id,room:host.room,expires:Date.now()+10000});send(target.ws,{type:'host-media',operation,action:input.action,source:input.source,gain:input.gain,videoSource:input.videoSource});result={accepted:true,operation};}
        else if(url.pathname==='/api/recording-history'){result=recordingHistory.change(req.headers.authorization?.replace(/^Bearer /,''),input);if(recordingFiles){if(input.action==='list')result=recordingFiles.list(result);else if(['delete','delete-all','clear'].includes(input.action))await recordingFiles.removeDeleted(result.room);}if(input.action!=='list')broadcast(result.room,{type:'recording-history-changed'});}
        else if(url.pathname==='/api/owned-recordings'){result=recordingHistory.owned({...input,room:parseRoomTarget(input.room,{origins:roomOrigins})});if(recordingFiles){if(input.action==='list')result=recordingFiles.list(result);else if(['delete','delete-all','clear'].includes(input.action))await recordingFiles.removeDeleted(result.room);}if(input.action!=='list')broadcast(result.room,{type:'recording-history-changed'});}
        // Off: unknown route (404) exactly as before.
        else if(url.pathname==='/api/branding'&&pro!=='off'){rooms.limit('branding:'+key);result=rooms.branding.change({...input,room:parseRoomTarget(input.room,{origins:roomOrigins})});}
        else if(url.pathname==='/api/room-account'&&pro!=='off'){rooms.limit('room-account:'+key);result=rooms.roomPlans.change({...input,room:parseRoomTarget(input.room,{origins:roomOrigins})});}
        else if(url.pathname==='/api/recording-file-access'){if(!recordingFiles)throw rooms.issuanceError(503,'Gemeinsamer Aufnahmespeicher noch nicht eingerichtet.');result=await recordingFiles.access(req.headers.authorization,input.id);}
        else if(url.pathname==='/api/recording-file-complete'){if(!recordingFiles)throw rooms.issuanceError(503,'Gemeinsamer Aufnahmespeicher noch nicht eingerichtet.');result=await recordingFiles.complete(req.headers.authorization,input.id);const entry=recordingFiles.history(input.id);broadcast(entry.room,{type:'recording-history-changed'});}
        else if(url.pathname==='/api/recording-file-manage'){
          const authorization=req.headers.authorization;
          result=recordingFiles?await recordingFiles.manage(authorization,input.id,input.action):recordingHistory.manageMetadata(authorization,input);
          broadcast(result.room,{type:'recording-history-changed'});
        }
        else if(url.pathname==='/api/recording'){const member=rooms.authenticate(req.headers.authorization?.replace(/^Bearer /,''));if(!member||member.admitted!==1||typeof input.active!=='boolean'||input.active&&!rooms.permits(member,'recording')&&!(recordings.has(member.id)&&recordingContinues(member)))throw rooms.issuanceError(403,'Aufnahme ist für diesen Zugang nicht freigegeben.');if(input.active&&input.recordingId!==undefined){recordingHistory.resume(req.headers.authorization?.replace(/^Bearer /,''),input.recordingId);broadcast(member.room,{type:'recording-history-changed'});}if(input.active)recordings.set(member.id,{room:member.room,name:member.name});else recordings.delete(member.id);broadcast(member.room,{type:'recording-state',recordings:[...recordings].filter(([,r])=>r.room===member.room).map(([id,r])=>({id,name:r.name}))});result={active:input.active};}
        else if(url.pathname==='/api/admit'){result=rooms.admit(req.headers.authorization?.replace(/^Bearer /,''),input);for(const id of result.admitted){const entry=sockets.get(id);if(entry){entry.member=rooms.authenticate(entry.token);send(entry.ws,{type:'admitted'});}}notifyWaiting(result.room);}
        else if (url.pathname === '/api/leave') {
          const member=rooms.leave(req.headers.authorization?.replace(/^Bearer /,'')),entry=sockets.get(member.id);
          if(recordings.delete(member.id))broadcast(member.room,{type:'recording-state',recordings:[...recordings].filter(([,r])=>r.room===member.room).map(([id,r])=>({id,name:r.name}))});
          if(entry){presence.remove(member.id,entry);entry.ws.close(4006,'Raum verlassen');}
          result={released:true};
        } else if(url.pathname==='/api/end-room') {
          const host=rooms.end(req.headers.authorization?.replace(/^Bearer /,''));recordingHistory.endRoom(host.room);
          for(const [id,value]of recordings)if(value.room===host.room)recordings.delete(id);
          for(const [id,entry]of [...sockets])if(entry.member.room===host.room){presence.remove(id,entry);entry.ws.close(4004,'Vom Gastgeber beendet');}
          result={ended:true};
        }
        else { res.writeHead(404).end(); return; }
        if(['/api/enter','/api/join','/api/owner','/api/host-password'].includes(url.pathname)&&input.attempt&&result?.room&&joinFailures.clear(result.room,String(input.attempt)))publishJoinFailures(result.room);
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result)); return;
      }
      const headOnly = req.method === 'HEAD' && !url.pathname.startsWith('/api/');
      if (req.method !== 'GET' && !headOnly) { res.writeHead(405).end(); return; }
      // Deploy guard: only how many admitted participants are connected right now; no rooms, ids or tokens.
      if(url.pathname==='/api/health'){let connected=0;for(const entry of sockets.values())if(entry.member.admitted===1)connected++;res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify({connected}));return;}
      if(url.pathname==='/api/chat'){if(req.headers.origin&&!allowed(req)){res.writeHead(403).end();return;}const result=chat.history(req.headers.authorization?.replace(/^Bearer /,''),{before:url.searchParams.get('before')});res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(result));return;}
      if(url.pathname==='/api/room-target'){if(req.headers.origin&&!allowed(req)){res.writeHead(403).end();return;}const target=parseRoomTarget(url.searchParams.get('room'),{origins:roomOrigins});res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(rooms.targetInfo(target)));return;}
      if (url.pathname === '/api/config') {
        const member=rooms.authenticate(req.headers.authorization?.replace(/^Bearer /, ''));
        if ((req.headers.origin && !allowed(req)) || !member||member.admitted===0) { const ended=(!req.headers.origin||allowed(req))&&rooms.endedByHost(req.headers.authorization?.replace(/^Bearer /,''));res.writeHead(401,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(JSON.stringify(ended?{code:'ROOM_ENDED_BY_HOST'}:{})); return; }
        const relay=turnCredentials?.issue(member,rooms.roomExpires(member.room));
        res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ...relay,iceServers:[...iceServers,...(relay?.iceServers??[])],iceTransportPolicy,maxParticipants: rooms.seatLimit(member.room) })); return; }
      const assetPath=frontend.assetPrefix&&url.pathname.startsWith(frontend.assetPrefix+'/')?url.pathname.slice(frontend.assetPrefix.length):url.pathname;
      if (url.pathname === '/robots.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
          .end(headOnly ? '' : 'User-agent: *\nDisallow: /api/\nDisallow: /signal\n');
        return;
      }
      if(assetPath==='/service-config.js'&&(frontend.assetPrefix||frontend.invitationOrigin!==origin)){res.writeHead(200,{'Content-Type':'text/javascript'}).end('export const SERVICE_ORIGIN = '+JSON.stringify(frontend.assetPrefix?origin:null)+';\nexport const INVITATION_ORIGIN = '+JSON.stringify(frontend.invitationOrigin)+';\nexport const APP_HOME = '+JSON.stringify(frontend.assetPrefix?'/room':'/')+';\nexport const NATIVE_AUDIO_PROTOCOL = 1;\n');return;}
      const path = ['/connect','/connect/','/download','/download/'].includes(url.pathname)?'download.html':url.pathname === '/' || url.pathname==='/room'||url.pathname.startsWith('/room/') ? 'index.html' : assetPath.slice(1);
      if (!/^[a-z0-9/_.-]+$/i.test(path) || path.includes('..')) { res.writeHead(404).end(); return; }
      const file = new URL(path, publicRoot);
      if (!fileURLToPath(file).startsWith(fileURLToPath(publicRoot))) { res.writeHead(404).end(); return; }
      const type = Object.entries(contentTypes).find(([ext]) => path.endsWith(ext))?.[1] ?? 'application/octet-stream';
      let data = await readFile(file);if(['index.html','download.html'].includes(path)&&frontend.assetPrefix)data=Buffer.from(data.toString('utf8').replace(/(src|href)="\/([^"]*)"/g,(_,attribute,value)=>attribute+'="'+(value?frontend.assetPrefix+'/'+value:'/room')+'"'));
      if (path.endsWith('.html') && path !== 'download.html') res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      // Link preview per page; room links get the neutral invitation (never name, id or query).
      const preview=previewKind(path,url.pathname);if(preview)data=Buffer.from(applyPreview(data.toString('utf8'),preview,origin+frontend.assetPrefix+'/og/'));
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': data.length }).end(headOnly ? undefined : data);
    } catch (error) {
      if (error.code === 'ENOENT') res.writeHead(404).end();
      else res.writeHead([401,403,404,409,410,503,507].includes(error.status)?error.status:400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: error.message }));
    }
  });
  const wss = new WebSocketServer({ noServer: true, maxPayload: 128 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    if (!allowed(req) || req.url !== '/signal') { socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, ws => wss.emit('connection', ws));
  });
  wss.on('connection', ws => {
    let member = null, sessionToken = null, watching=false; let messages = 0, since = Date.now();
    const timer = setTimeout(() => ws.close(4001, 'Authentifizierung erforderlich'), 5000);
    ws.on('error', () => {});
    ws.on('message', raw => {
      try {
        if (Date.now() - since > 1000) { messages = 0; since = Date.now(); }
        if (++messages > 80) { ws.close(4008, 'Zu viele Nachrichten'); return; }
        const data = JSON.parse(raw);
        if(watching){if(data.type==='watch-waiting')ownedWaiting.set(ws,data.rooms);else if(data.type==='ping')send(ws,{type:'pong',at:data.at});else throw Error('Nur Warteraumbeobachtung erlaubt.');return;}
        if(!member&&data.type==='watch-waiting'){ownedWaiting.set(ws,data.rooms);watching=true;clearTimeout(timer);return;}
        if (!member) {
          if (data.type !== 'auth' || !(member = rooms.authenticate(data.token))) { const ended=data.type==='auth'&&rooms.endedByHost(data.token);ws.close(ended?4004:4001,ended?'Vom Gastgeber beendet':'Zugang ungültig'); return; }
          sessionToken = data.token;rooms.hostPasswords.connected(member);
          clearTimeout(timer);
          const entry={ws,member,token:sessionToken,passwordHost:rooms.hostPasswords.restricted(member.id),mediaSession:mediaSessionId(data.mediaSession),pcmLifetime:data.pcmLifetime===250?250:null},resumed=presence.register(member.id,entry);
          if(member.admitted===0){const branding=rooms.branding.forRoom(member.room);send(ws,{type:'waiting',self:{id:member.id,name:member.name,role:member.role},...(branding?{branding}:{})});notifyWaiting(member.room);return;}
          send(ws, { type: 'welcome', resumed,locked:rooms.db.prepare('SELECT locked FROM rooms WHERE id=?').get(member.room).locked===1,...(entry.mediaSession?{resumeWindowMs}:{}), roomInfo:rooms.roomNameResult(member.room),...(rooms.branding.forRoom(member.room)?{branding:rooms.branding.forRoom(member.room)}:{}), policy:rooms.policy(member.room),recordings:[...recordings].filter(([,r])=>r.room===member.room).map(([id,r])=>({id,name:r.name})),self: memberInfo(entry), peers: [...sockets.values()].filter(s => s.member.room === member.room && s.member.id !== member.id&&s.member.admitted===1&&rooms.authenticate(s.token)).map(memberInfo) });
          notifyWaiting(member.room);if(member.role==='host'){const failures=joinFailures.list(member.room);if(failures.length)send(ws,{type:'join-failures',failures});}
          broadcast(member.room, { type: 'peer-joined', peer: memberInfo(entry) }, member.id); return;
        }
        if(sockets.get(member.id)?.ws!==ws){const ended=rooms.endedByHost(sessionToken);ws.close(ended?4004:4000,ended?'Vom Gastgeber beendet':'Neue Verbindung');return;}
        const current=rooms.authenticate(sessionToken);if(!current){ws.close(rooms.endedByHost(sessionToken)?4004:4001);return;}member=current;
        if(member.admitted===0&&data.type!=='ping')throw new Error('Warteraum');
        if (data.type === 'signal') {
          const target = sockets.get(data.to);
          if (!target || target.member.room !== member.room || data.to === member.id||target.member.admitted!==1||!rooms.authenticate(target.token)) return;
          const payload=data.payload?.kind==='native-opus-v1'?nativeOpusSignals.accept(ws,target.ws,data.payload):
            data.payload&&['offer','answer','candidate','restart'].includes(data.payload.kind)?data.payload:null;
          if(!payload)return;
          send(target.ws, { type: 'signal', from: member.id, payload });
        } else if (data.type === 'lock' && typeof data.locked === 'boolean') {
          rooms.lock(member, data.locked); broadcast(member.room, { type: 'locked', locked: data.locked });
        } else if (data.type === 'remove' && typeof data.id === 'string') {
          if (rooms.revoke(member, data.id)){const target=sockets.get(data.id);presence.remove(data.id,target);target?.ws.close(4003, 'Vom Gastgeber entfernt');}
        } else if(data.type==='qa-activity'){const report=activityRelay.accept(ws,data,{subject:id=>sockets.get(id)?.member.room===member.room?id:null});if(report)for(const entry of sockets.values())if(entry.member.room===member.room&&entry.member.role==='host'&&entry.member.admitted===1)send(entry.ws,{type:'qa-activity',from:member.id,role:member.role,...report});
        } else if(data.type==='qa-activity-received'){const target=sockets.get(data.from);if(member.role==='host'&&target?.member.room===member.room&&target.member.admitted===1&&/^[a-f0-9-]{36}$/i.test(data.stream??'')&&Number.isSafeInteger(data.sequence)&&data.sequence>=0)send(target.ws,{type:'qa-activity-ack',stream:data.stream,sequence:data.sequence});
        } else if(data.type==='audio-mode-result'){const receipt=audioModeReceipt(data,rooms.policy(member.room),member.id);if(receipt&&member.admitted===1)for(const entry of sockets.values())if(entry.member.room===member.room&&entry.member.role==='host')send(entry.ws,{type:'audio-mode-result',id:member.id,...receipt});
        } else if(data.type==='control-result'){const request=controlRequests.get(data.operation);if(request&&request.target===member.id&&request.room===member.room&&request.expires>=Date.now()){controlRequests.delete(data.operation);const host=sockets.get(request.host);if(host)send(host.ws,{type:'participant-result',operation:data.operation,id:member.id,ok:data.ok===true,reason:typeof data.reason==='string'?data.reason.slice(0,160):''});}
        } else if (data.type === 'ping') send(ws, { type: 'pong', at: data.at });
      } catch { send(ws, { type: 'error', error: 'Nachricht nicht zulässig.' }); }
    });
    ws.on('close', code => {clearTimeout(timer);nativeOpusSignals.drop(ws);ownedWaiting.remove(ws);if(member)presence.disconnect(member.id,ws,code);});
  });
  const heartbeat = setInterval(() => {
    ownedWaiting.heartbeat();
    for (const [id,entry] of sockets) {
      const {ws,token}=entry;
      if (!rooms.authenticate(token)){presence.remove(id,entry);const ended=rooms.endedByHost(token);ws.close(ended?4004:4001, ended?'Vom Gastgeber beendet':'Zugang abgelaufen');}
      else if(entry.resumeTimer!==undefined)continue;
      else if (ws.isAlive === false) ws.terminate();
      else { ws.isAlive = false; ws.ping(); }
    }
  }, 15000); heartbeat.unref();
  wss.on('connection', ws => { ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); });
  return { server, rooms, async close() { await recordingFiles?.close();await chatFiles?.close();clearInterval(heartbeat);presence.stop(); for (const client of wss.clients) client.terminate(); await new Promise(resolve => wss.close(resolve)); await new Promise(resolve => server.close(resolve)); rooms.close(); } };
}
