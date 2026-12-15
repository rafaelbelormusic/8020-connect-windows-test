// Older iPads froze on 25.11.2026 right after joining while the host sent 4K camera plus a
// 3K screen. A phone or tablet tells each sender how large a picture it can use; the
// sender scales its video down for that receiver only (desktops keep full resolution).
export function receiveVideoLimit(nav=globalThis.navigator){
 const ua=String(nav?.userAgent??''),touchMac=/Macintosh/i.test(ua)&&nav?.maxTouchPoints>1,apple=/iPhone|iPad|iPod/i.test(ua)||touchMac;
 if(apple){const os=/OS (\d+)[_.]\d+.* like Mac OS X/.exec(ua)?.[1]??/Version\/(\d+)/.exec(ua)?.[1];return Number(os)>0&&Number(os)<17?1280:1920;}
 if(nav?.userAgentData?.mobile===true||/Android/i.test(ua))return 1920;
 // 27.11.2026: Safari guests on 3-core machines lost the call under 4K camera plus screen. Desktops with
 // few cores or little memory receive at most 1080p (sender scales for that receiver only).
 const cores=Number(nav?.hardwareConcurrency)||0,memory=Number(nav?.deviceMemory)||0;
 if(cores>0&&cores<=4||memory>0&&memory<=4)return 1920;
 return null;
}
export const readVideoLimit=value=>Number.isInteger(value)&&value>=320&&value<=7680?value:null;
// Scale for one sender so the longer side stays within the receiver's limit.
export function videoScale(track,limit){
 if(!limit)return 1;let settings={};try{settings=track?.getSettings?.()??{};}catch{}
 const long=Math.max(Number(settings.width)||0,Number(settings.height)||0);
 return long>limit?Math.round(long/limit*100)/100:1;
}
