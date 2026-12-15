// Prefer an identifiable built-in microphone for a new, unchosen input.
// Browsers do not expose a portable hardware/virtual flag, so otherwise use
// their system-default alias, then the first available input in catalog order.
export function defaultMicrophone(devices=[]){
 const inputs=devices.filter(device=>device.kind==='audioinput'&&device.deviceId);
 return (inputs.find(device=>/\b(?:built[ -]?in|internal|integriert(?:e[rsnm]?)?|eingebaut(?:e[rsnm]?)?)\b|(?:macbook|imac).*(?:microphone|mikrofon)/i.test(device.label??''))
  ??inputs.find(device=>device.deviceId==='default')??inputs[0])?.deviceId??'';
}
