import {createPublicKey,verify} from 'node:crypto';

// The 80/20 account proof ("Connect-Pass") the school website signs at
// /api/piano-account/connect-pass. Checked offline with the public key alone:
// Connect needs neither the website nor its database, and never sees the
// account id, the e-mail or an installed app's access, only a pseudonym.
// Header {"alg":"EdDSA","typ":"JWT"}; claims iss, aud, sub (43 characters),
// plan ("free"|"pro"), pro_until (seconds or null), iat, nbf, exp (seconds).
export const PASS_ISSUER='https://www.8020musicschool.com';
export const PASS_AUDIENCE='8020-connect';
export const PASS_MAX_LENGTH=2048;
const SKEW_SECONDS=5,MAX_LIFETIME_SECONDS=3600;
const keyError=()=>Error('ACCOUNT_PASS_PUBLIC_KEY muss ein öffentlicher Ed25519-Schlüssel sein (eine Zeile base64, SPKI-DER, oder PEM).');

// One line of base64 (SPKI DER) as service.env needs it; a PEM block works too.
export function passPublicKey(value){
 const text=String(value??'').trim();let key;
 // A pasted private key would otherwise yield its public half; it never belongs on this server.
 if(/PRIVATE KEY/.test(text))throw keyError();
 try{key=text.includes('-----BEGIN')?createPublicKey(text.replace(/\\n/g,'\n')):createPublicKey({key:Buffer.from(text,'base64'),format:'der',type:'spki'});}catch{throw keyError();}
 if(key.type!=='public'||key.asymmetricKeyType!=='ed25519')throw keyError();
 return key;
}

const part=value=>JSON.parse(Buffer.from(value,'base64url').toString('utf8'));

// Returns {account,plan,proUntil} for a valid pass, otherwise null. Only
// EdDSA is accepted, so neither "none" nor an RSA/HMAC mix-up can pass.
export function verifyPass(token,{publicKey,now=Date.now()}={}){
 if(!publicKey||typeof token!=='string'||token.length>PASS_MAX_LENGTH||!/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token))return null;
 const [header,payload,signature]=token.split('.');
 try{
  const head=part(header);if(!head||head.alg!=='EdDSA'||head.crit!==undefined)return null;
  if(!verify(null,Buffer.from(header+'.'+payload),publicKey,Buffer.from(signature,'base64url')))return null;
  const claims=part(payload),seconds=now/1000;
  if(!claims||claims.iss!==PASS_ISSUER||claims.aud!==PASS_AUDIENCE)return null;
  if(!Number.isSafeInteger(claims.exp)||!Number.isSafeInteger(claims.nbf)||claims.exp<seconds-SKEW_SECONDS||claims.nbf>seconds+SKEW_SECONDS||claims.exp-claims.nbf>MAX_LIFETIME_SECONDS)return null;
  if(typeof claims.sub!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(claims.sub)||!['free','pro'].includes(claims.plan))return null;
  if(claims.pro_until!==null&&claims.pro_until!==undefined&&!Number.isSafeInteger(claims.pro_until))return null;
  const until=claims.plan==='pro'&&claims.pro_until?claims.pro_until*1000:0,pro=until>now;
  return{account:claims.sub,plan:pro?'pro':'free',proUntil:pro?until:0};
 }catch{return null;}
}
