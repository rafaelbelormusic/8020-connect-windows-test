// Fixed 48 kHz for the call's audio context in Chromium (Chrome, Edge, the Connect app), 3.12.2026.
// Cloud round trip on a 44.1 kHz device, 6 calls per mode (runs 47214730562 without / 47214749946 with):
// Gefiltert 223 -> 158 ms, Opus 170 -> 159 ms, HD 69 -> 62 ms. Devices that already run at 48 kHz are unchanged.
// Not for Firefox (it refuses to connect a microphone stream of another rate) and not for Safari (not measured).
// localStorage '8020-ctx-rate' = 'device' keeps the device rate (test switch).
export function callContextOptions(options={},nav=globalThis.navigator,storage=globalThis.localStorage){
 if(options.sampleRate)return options;
 let chromium=false;try{chromium=!!nav?.userAgentData?.brands?.some?.(entry=>/Chromium/.test(entry?.brand??''));}catch{}
 if(!chromium)return options;
 try{if(storage?.getItem?.('8020-ctx-rate')==='device')return options;}catch{}
 return {...options,sampleRate:48000};
}
