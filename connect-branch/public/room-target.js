import {normalizeRoomName} from './room-name.js';
export function parseRoomTarget(value,{origins=[]}={}){
 if(typeof value!=='string')throw Error('Bitte Raumname, Raum-ID oder Raumlink eingeben.');let target=value.trim();
 if(/^www\./i.test(target))target='https://'+target;
 if(/^https?:\/\//i.test(target)){
  let url;try{url=new URL(target);}catch{throw Error('Dieser Raumlink ist ungültig.');}
  const allowed=new Set(['https://www.8020musicschool.com','https://8020musicschool.com',...origins]);
  if(url.username||url.password||!allowed.has(url.origin)||url.search||url.hash)throw Error('Bitte einen öffentlichen 80/20-Raumlink ohne private Gastgeberdaten verwenden.');
  const path=/^\/room\/([^/]+)\/?$/i.exec(url.pathname);if(!path)throw Error('Ein Raumlink muss /room/Raumname oder /room/Raum-ID enthalten.');
  try{target=decodeURIComponent(path[1]);}catch{throw Error('Dieser Raumlink ist ungültig.');}
 }
 if(/^[a-f0-9]{24}$/i.test(target))return target.toLowerCase();return normalizeRoomName(target);
}
