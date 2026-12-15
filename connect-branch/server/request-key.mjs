import {isIP} from 'node:net';
// One local reverse proxy only. Its configured header must OVERWRITE the public
// request header; arbitrary forwarding chains and remote proxies are not trusted.
export function requestKey(req,{trustLoopbackProxy=false}={}){
 const remote=req.socket.remoteAddress,loopback=['127.0.0.1','::1','::ffff:127.0.0.1','::ffff:7f00:1'].includes(remote);
 if(!trustLoopbackProxy||!loopback)return remote;
 const value=req.headers['x-connect-client-ip'];if(value===undefined)return remote;
 if(typeof value!=='string'||value.length>45||value.includes('%')||!isIP(value))throw Error('Ungültige Teilnehmeradresse vom lokalen Proxy.');
 return isIP(value)===6?new URL('http://['+value+']/').hostname.slice(1,-1):value;
}
