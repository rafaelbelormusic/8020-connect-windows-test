import {createHmac} from 'node:crypto';
import {isIP} from 'node:net';

// Coturn TURN REST authentication: expiring username and HMAC-SHA1 password.
// The shared secret remains on the room service and TURN server only.
export class TurnCredentials {
 constructor({urls,secret,ttlSeconds=600,now=Date.now}){
  if(!Array.isArray(urls)||!urls.length||urls.length>16||urls.some(url=>typeof url!=='string'||url.length>2048||!/^turns?:(?:\[[a-f0-9:]+\]|[a-z0-9][a-z0-9.-]*)(?::[0-9]{1,5})?(?:\?transport=(?:udp|tcp))?$/i.test(url)||/^turns:.*\?transport=udp$/i.test(url)))throw new Error('TURN_URLS muss gültige TURN-Adressen enthalten.');
  for(const url of urls){
   const address=url.slice(url.indexOf(':')+1).split('?')[0],host=address.startsWith('[')?address.slice(1,address.indexOf(']')):address.split(':')[0];
   if(address.startsWith('[')?isIP(host)!==6:(!isIP(host)&&!host.replace(/\.$/,'').split('.').every(label=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label))))throw new Error('Ungültiger TURN-Hostname.');
   const port=url.match(/(?:\]|[a-z0-9.-]):([0-9]+)(?:\?|$)/i)?.[1];if(port&&(Number(port)<1||Number(port)>65535))throw new Error('Ungültiger TURN-Port.');
  }
  if(typeof secret!=='string'||Buffer.byteLength(secret)<32||Buffer.byteLength(secret)>4096)throw new Error('TURN_SECRET muss 32 bis 4096 Bytes enthalten.');
  if(!Number.isInteger(ttlSeconds)||ttlSeconds<60||ttlSeconds>3600)throw new Error('TURN_TTL_SECONDS muss zwischen 60 und 3600 liegen.');
  Object.assign(this,{urls:[...urls],secret,ttlSeconds,now});
 }
 issue(member,roomExpires=member?.expires){
  const now=this.now();
  if(typeof member?.id!=='string'||typeof member?.room!=='string'||![member.expires,roomExpires].every(Number.isFinite))throw new Error('Ungültiger Raumzugang für TURN.');
  const expires=Math.floor(Math.min(now+this.ttlSeconds*1000,member.expires,roomExpires)/1000)*1000;
  if(expires<=now)throw Object.assign(new Error('Raumzugang abgelaufen.'),{status:401});
  const opaque=createHmac('sha256',this.secret).update('connect-turn-user\0'+member.room+'\0'+member.id).digest('hex').slice(0,24);
  const username=Math.floor(expires/1000)+':'+opaque,credential=createHmac('sha1',this.secret).update(username).digest('base64');
  return{iceServers:[{urls:[...this.urls],username,credential}],iceExpiresAt:expires,iceRefreshAfterMs:Math.max(1,Math.floor((expires-now)*.75))};
 }
}
export function turnCredentialsFromEnv(env=process.env){
 if(env.TURN_URLS===undefined&&env.TURN_SECRET===undefined&&env.TURN_TTL_SECONDS===undefined)return null;
 let urls;try{urls=JSON.parse(env.TURN_URLS??'null');}catch{throw new Error('TURN_URLS muss eine JSON-Liste sein.');}
 return new TurnCredentials({urls,secret:env.TURN_SECRET,ttlSeconds:Number(env.TURN_TTL_SECONDS??600)});
}
