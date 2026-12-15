export function isMobileClient(nav=globalThis.navigator){
 return nav?.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod/i.test(nav?.userAgent??'')||(/Macintosh/i.test(nav?.userAgent??'')&&nav?.maxTouchPoints>1);
}
