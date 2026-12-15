// QA page only. Short-lived TURN credentials stay in the authenticated page;
// no credential or device identifier is placed in a URL or report.
export function directProbeConfig(supplied,portText){
 const base={iceServers:supplied.iceServers,iceTransportPolicy:supplied.iceTransportPolicy,bundlePolicy:'max-bundle'};
 if(portText===null)return base;
 if(!/^\d{4,5}$/.test(portText)||Number(portText)<1024||Number(portText)>65535)throw Error('Ungültiger lokaler Prüfport');
 const entry=supplied.iceServers.find(server=>server.username&&server.credential&&(Array.isArray(server.urls)?server.urls:[server.urls]).some(url=>/^turn:turn\.8020musicschool\.com:3478\?transport=udp$/i.test(url)));
 if(!entry)throw Error('Berechtigter TURN-UDP-Prüfweg fehlt');
 return{bundlePolicy:'max-bundle',iceTransportPolicy:'relay',iceServers:[{username:entry.username,credential:entry.credential,urls:['turn:127.0.0.1:'+Number(portText)+'?transport=udp']}]};
}
