function validatedServer(value) {
  const url = new URL(value);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') throw new Error('Server URL must contain only origin');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname))) throw new Error('HTTPS is required outside local development');
  return url;
}
function sameOrigin(value, server) {
  try { return new URL(value).origin === server.origin; } catch { return false; }
}
function configuredServer({packaged=false,embedded,override}={}) {
  if(packaged){
    if(embedded==null)return null;
    if(typeof embedded!=='object'||Array.isArray(embedded)||embedded.version!==1||!Object.hasOwn(embedded,'origin'))throw new Error('Ungültige App-Servereinstellung.');
    if(embedded.nativeAudioProtocol!==undefined&&(embedded.nativeAudioProtocol!==1||embedded.profile!==undefined||typeof embedded.origin!=='string'))throw Error('Ungültiges natives Audioprotokoll.');
    if(embedded.origin===null)return null;
    if(typeof embedded.origin!=='string')throw new Error('Ungültige App-Servereinstellung.');
    const server=validatedServer(embedded.origin);if(embedded.profile==='local-test'){if(server.protocol!=='http:'||!['127.0.0.1','localhost'].includes(server.hostname))throw new Error('Lokale Testpakete dürfen nur diesen Rechner ansprechen.');return server;}if(embedded.profile!==undefined||server.protocol!=='https:')throw new Error('App-Pakete benötigen einen HTTPS-Raumdienst.');return server;
  }
  return validatedServer(override??'http://127.0.0.1:4318/');
}
function configuredInvitationServer({server,embedded}={}){
 if(!server||embedded?.invitationOrigin===undefined)return server;
 const target=validatedServer(embedded.invitationOrigin);if(target.protocol!=='https:')throw Error('Einladungslinks benötigen HTTPS.');return target;
}
module.exports = { validatedServer, sameOrigin, configuredServer,configuredInvitationServer };
