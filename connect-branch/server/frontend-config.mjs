import{validatedServer}from'../desktop/config.cjs';
// Exact browser origins only. Never widen desktop permissions or accept a wildcard.
export function frontendConfig({origin,webOrigins=[],invitationOrigin=origin,assetPrefix=''}={}){
 if(!Array.isArray(webOrigins)||webOrigins.length>16)throw Error('WEB_ORIGINS muss eine Liste mit höchstens 16 HTTPS-Ursprüngen sein.');
 const normalize=(value,name)=>{try{if(typeof value!=='string')throw Error();return validatedServer(value).origin;}catch{throw Error(name+' benötigt eine gültige HTTPS-Adresse ohne Zugangsdaten, Pfad oder Parameter (HTTP nur lokal).');}};
 if(!['','/connect'].includes(assetPrefix))throw Error('ASSET_PREFIX muss leer oder /connect sein.');
 return{webOrigins:[...new Set(webOrigins.map(value=>normalize(value,'WEB_ORIGINS')))],invitationOrigin:normalize(invitationOrigin,'INVITATION_ORIGIN'),assetPrefix};
}
