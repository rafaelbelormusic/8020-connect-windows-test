import {validatedServer} from '../desktop/config.cjs';
import {validateRoomConfig} from '../public/room-config.js';
import{frontendConfig}from'./frontend-config.mjs';
import {turnCredentialsFromEnv} from './turn-credentials.mjs';
import {passPublicKey} from './account-pass.mjs';
function json(env,key,fallback){try{return JSON.parse(env[key]??fallback);}catch{throw new Error(key+' muss gültiges JSON enthalten.');}}
export function readServiceConfig(env=process.env){
 const port=Number(env.PORT??4318);if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT muss zwischen 1 und 65535 liegen.');
 let origin;try{origin=validatedServer(env.PUBLIC_ORIGIN??'http://127.0.0.1:'+port).origin;}catch{throw new Error('PUBLIC_ORIGIN muss eine HTTPS-Adresse ohne Zugangsdaten, Pfad oder Parameter sein (HTTP nur lokal).');}
 const iceServers=json(env,'ICE_SERVERS','[]'),iceTransportPolicy=env.ICE_TRANSPORT_POLICY??'all';validateRoomConfig({iceServers,iceTransportPolicy});
 const nativeOrigins=json(env,'NATIVE_ORIGINS','[]');
 if(!Array.isArray(nativeOrigins)||nativeOrigins.length>16||nativeOrigins.some(value=>!['capacitor://localhost','https://localhost'].includes(value)))throw new Error('NATIVE_ORIGINS darf nur die bekannten nativen App-Ursprünge enthalten.');
 if(env.TRUST_LOOPBACK_PROXY!==undefined&&!['0','1'].includes(env.TRUST_LOOPBACK_PROXY))throw new Error('TRUST_LOOPBACK_PROXY muss 0 oder 1 sein.');
 const trustLoopbackProxy=env.TRUST_LOOPBACK_PROXY==='1';
 // Connect Pro: off (default) leaves everything as before; shadow and on need the website's public pass key.
 const pro=env.CONNECT_PRO??'off';if(!['off','shadow','on'].includes(pro))throw new Error('CONNECT_PRO muss off, shadow oder on sein.');
 const accountPassPublicKey=env.ACCOUNT_PASS_PUBLIC_KEY?.trim()?passPublicKey(env.ACCOUNT_PASS_PUBLIC_KEY):null;
 if(pro!=='off'&&!accountPassPublicKey)throw new Error('CONNECT_PRO='+pro+' braucht ACCOUNT_PASS_PUBLIC_KEY.');
 const turnCredentials=turnCredentialsFromEnv(env);
 if(iceTransportPolicy==='relay'&&!turnCredentials&&!iceServers.some(server=>(Array.isArray(server.urls)?server.urls:[server.urls]).some(url=>/^turns?:/i.test(url))))throw new Error('Relay-only benötigt einen konfigurierten TURN-Server.');
 if(turnCredentials&&iceServers.length>=16)throw new Error('Zu viele ICE-Server für zusätzlichen TURN-Zugang.');
 return{port,origin,iceServers,nativeOrigins,turnCredentials,iceTransportPolicy,trustLoopbackProxy,pro,accountPassPublicKey,...frontendConfig({origin,webOrigins:json(env,'WEB_ORIGINS','[]'),invitationOrigin:env.INVITATION_ORIGIN??origin,assetPrefix:env.ASSET_PREFIX??''})};
}
