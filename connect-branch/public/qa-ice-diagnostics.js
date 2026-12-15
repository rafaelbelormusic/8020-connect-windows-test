// QA only: never retain addresses, SDP, credentials or arbitrary error strings.
const records = new WeakMap();
const states = new Set(['new', 'gathering', 'complete', 'checking', 'connected', 'completed', 'disconnected', 'failed', 'closed']);
const types = new Set(['host', 'srflx', 'prflx', 'relay']);
function endpoint(url) {
  if (typeof url !== 'string') return {service: 'unknown', transport: 'unknown'};
  return {service: /^turns?:turn\.8020musicschool\.com(?::|\?|$)/i.test(url) ? 'school-turn'
    : /^turn:127\.0\.0\.1:/i.test(url) ? 'own-loopback-probe' : /^stuns?:/i.test(url) ? 'stun' : 'other',
    transport: /^turns:/i.test(url) ? 'tls' : /[?&]transport=tcp(?:&|$)/i.test(url) ? 'tcp' : /^turn:/i.test(url) ? 'udp' : 'unknown'};
}
function reason(text) {
  if (typeof text !== 'string') return 'other';
  if (/resolv|dns|host.*not found/i.test(text)) return 'resolution';
  if (/auth|credential|unauthor/i.test(text)) return 'authentication';
  if (/denied|permission|prohibit|not allowed/i.test(text)) return 'permission';
  if (/timed?\s*out|timeout/i.test(text)) return 'timeout';
  if (/unreach|network|socket/i.test(text)) return 'network';
  if (/incompatible|address.*family/i.test(text)) return 'address-family';
  if (/connect/i.test(text)) return 'connection';
  return 'other';
}
export function observeQAIce(pc, now = () => performance.now()) {
  if (records.has(pc)) return;
  const start = now(), record = {events: [], dropped: 0, candidates: {host: 0, srflx: 0, prflx: 0, relay: 0, other: 0}};
  records.set(pc, record);
  const note = value => {record.events.push({elapsedMs: Math.max(0, Math.round(now() - start)), ...value});if(record.events.length > 32){record.events.shift();record.dropped++;}};
  pc.addEventListener('icecandidateerror', event => {
    if (Number.isInteger(event.errorCode) && event.errorCode >= 0 && event.errorCode <= 9999)
      note({kind: 'candidate-error', code: event.errorCode, reason: reason(event.errorText), ...endpoint(event.url)});
  });
  pc.addEventListener('icecandidate', event => {
    if (event.candidate) record.candidates[types.has(event.candidate.type) ? event.candidate.type : 'other']++;
    else note({kind: 'gathering-end'});
  });
  for (const name of ['icegatheringstatechange', 'iceconnectionstatechange']) pc.addEventListener(name, () => {
    const state = name === 'icegatheringstatechange' ? pc.iceGatheringState : pc.iceConnectionState;
    if (states.has(state)) note({kind: name, state});
  });
}
export function qaIceSnapshot(pc) {
  let configuration = null;
  try {
    const config = pc.getConfiguration();
    configuration = {policy: config.iceTransportPolicy === 'relay' ? 'relay' : 'all', servers: (config.iceServers ?? []).slice(0, 8).map(server => ({
      endpoints: (Array.isArray(server.urls) ? server.urls : [server.urls]).slice(0, 8).map(endpoint),
      hasUsername: typeof server.username === 'string' && server.username.length > 0,
      hasCredential: typeof server.credential === 'string' && server.credential.length > 0,
    }))};
  } catch {}
  return {configuration, ...(records.has(pc) ? structuredClone(records.get(pc)) : {events: [], dropped: 0, candidates: null})};
}
