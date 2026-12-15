// Float32 sample bytes are preserved. A revision identifies one source activation.
// Wire formats (6.12.2026, experiments A/B, latenz-hd-weg): byte 6 of a versioned packet names the payload.
//  0 f32  interleaved float32, frames*channels*4 bytes (every client so far)
//  1 s16  interleaved 16-bit, byte 7 = channels on the wire (1 = mono source, expanded to `channels` on decode)
//  2 opus one Opus frame (WebCodecs), 2-byte length + bytes, padded to 4 bytes (pcm-repair.js XORs 32-bit words);
//         decoded after reordering in worker-playback.js, `frames` is the frame's length at `rate`.
//         Byte 7 = 1: the previous frame follows as redundancy (2-byte length + bytes), like RTP RED: a single lost
//         packet is rebuilt from its successor (realtime-audio.js). Only to receivers that offered 'red'.
// Clients up to 0.2.89 reject s16/opus packets (byte length check), so a sender uses them only on a link whose
// receiver announced them (realtime-audio.js, source-ack `wire`).
const MAGIC=0x38303230,BASE_HEADER=32,REVISION_HEADER=40;
export const WIRE_FORMATS=Object.freeze(['f32','s16','opus']);
const FORMAT_CODE={f32:0,s16:1,opus:2};
// 16-bit wire: mono when both channels carry the same samples (a mono microphone upmixed by the capture graph).
const identicalChannels=(samples,channels)=>{if(channels!==2)return false;for(let i=0;i<samples.length;i+=2)if(samples[i]!==samples[i+1])return false;return true;};
export function encodePCM({source,sequence,rate,channels,frame,samples,revision,format='f32',opus=null,frames:opusFrames,red=null}){
 const versioned=revision!==undefined,header=versioned?REVISION_HEADER:BASE_HEADER,code=FORMAT_CODE[format];
 if(code===undefined||code!==0&&!versioned)throw new Error('Invalid PCM format');
 if(format==='opus'){
  if(!(opus instanceof Uint8Array)||!opus.length||opus.length>4000||red!==null&&(!(red instanceof Uint8Array)||!red.length||red.length>4000)||!Number.isInteger(opusFrames)||opusFrames<1||opusFrames*channels>8192)throw new Error('Invalid Opus frame');
 }else if(!(samples instanceof Float32Array)||!samples.length||samples.length%channels||samples.length>8192)throw new Error('Invalid PCM frame');
 if(!Number.isInteger(channels)||channels<1||channels>8||!Number.isInteger(rate)||rate<8000||rate>192000||!Number.isSafeInteger(frame)||frame<0||(versioned&&(!Number.isSafeInteger(revision)||revision<1)))throw new Error('Invalid PCM frame');
 const frames=format==='opus'?opusFrames:samples.length/channels,wireChannels=format==='s16'&&identicalChannels(samples,channels)?1:channels;
 const payload=format==='f32'?samples.byteLength:format==='s16'?frames*wireChannels*2:Math.ceil((2+opus.length+(red?2+red.length:0))/4)*4;
 const packet=new ArrayBuffer(header+payload),view=new DataView(packet);
 view.setUint32(0,MAGIC);view.setUint8(4,versioned?2:1);view.setUint8(5,channels);view.setUint8(6,code);view.setUint8(7,code===1?wireChannels:code===2&&red?1:0);view.setUint32(8,source);view.setUint32(12,sequence);view.setUint32(16,rate);view.setUint32(20,frames);view.setFloat64(24,frame);if(versioned)view.setFloat64(32,revision);
 if(format==='f32')new Uint8Array(packet,header).set(new Uint8Array(samples.buffer,samples.byteOffset,samples.byteLength));
 else if(format==='s16'){const out=new Int16Array(packet,header,frames*wireChannels);for(let f=0,i=0;f<frames;f++)for(let c=0;c<wireChannels;c++,i++){const v=samples[f*channels+c];out[i]=v>=1?32767:v<=-1?-32767:Math.round(v*32767);}}
 else{view.setUint16(header,opus.length);new Uint8Array(packet,header+2,opus.length).set(opus);if(red){view.setUint16(header+2+opus.length,red.length);new Uint8Array(packet,header+4+opus.length,red.length).set(red);}}
 return packet;
}
export function pcmIdentity(packet){
 if(!(packet instanceof ArrayBuffer)||packet.byteLength<REVISION_HEADER)throw new Error('Invalid versioned PCM packet');
 const view=new DataView(packet);if(view.getUint32(0)!==MAGIC||view.getUint8(4)!==2||!Number.isSafeInteger(view.getFloat64(32))||view.getFloat64(32)<1)throw new Error('Invalid versioned PCM packet');
 return {source:view.getUint32(8),revision:view.getFloat64(32)};
}
export function readPCMHeader(packet){
 if(!(packet instanceof ArrayBuffer)||packet.byteLength<BASE_HEADER)throw new Error('Invalid PCM packet');
 const view=new DataView(packet),version=view.getUint8(4),header=version===2?REVISION_HEADER:BASE_HEADER,channels=view.getUint8(5),frames=view.getUint32(20),rate=view.getUint32(16),frame=view.getFloat64(24);
 const code=version===2?view.getUint8(6):0,format=WIRE_FORMATS[code],wireChannels=code===1?view.getUint8(7):channels;
 if(view.getUint32(0)!==MAGIC||![1,2].includes(version)||!format||channels<1||channels>8||!frames||frames*channels>8192||rate<8000||rate>192000||!Number.isSafeInteger(frame)||frame<0)throw new Error('Invalid PCM packet');
 if(code===1&&(wireChannels!==1&&wireChannels!==channels))throw new Error('Invalid PCM packet');
 const opusBytes=code===2&&packet.byteLength>=header+2?view.getUint16(header):0,hasRed=code===2&&view.getUint8(7)===1;
 const redBytes=hasRed&&packet.byteLength>=header+4+opusBytes?view.getUint16(header+2+opusBytes):0;
 const expected=code===0?header+frames*channels*4:code===1?header+frames*wireChannels*2:header+Math.ceil((2+opusBytes+(hasRed?2+redBytes:0))/4)*4;
 if(code===2&&(!opusBytes||opusBytes>4000||hasRed&&(!redBytes||redBytes>4000)||view.getUint8(7)>1))throw new Error('Invalid PCM packet');
 if(packet.byteLength!==expected)throw new Error('Invalid PCM packet');
 const revision=version===2?view.getFloat64(32):undefined;if(version===2&&(!Number.isSafeInteger(revision)||revision<1))throw new Error('Invalid source revision');
 return {source:view.getUint32(8),sequence:view.getUint32(12),rate,channels,frame,...(version===2?{revision}:{}),...(code?{format,wireChannels,...(code===2?{opusBytes,...(hasRed?{redBytes}:{})}:{})}:{}),headerBytes:header,frames};
}
export function decodePCM(packet){
 const{headerBytes,frames,format='f32',wireChannels,opusBytes,redBytes,...metadata}=readPCMHeader(packet);
 if(format==='f32')return{...metadata,samples:new Float32Array(packet.slice(headerBytes))};
 const channels=metadata.channels,samples=new Float32Array(frames*channels);
 if(format==='s16'){const input=new Int16Array(packet,headerBytes,frames*wireChannels);for(let f=0;f<frames;f++)for(let c=0;c<channels;c++)samples[f*channels+c]=input[f*wireChannels+(wireChannels===1?0:c)]/32767;return{...metadata,format,wireChannels,samples};}
 // Opus: `samples` is the frame's silent placeholder until worker-playback.js decodes `opus` in sequence order.
 return{...metadata,format,samples,opus:new Uint8Array(packet.slice(headerBytes+2,headerBytes+2+opusBytes)),...(redBytes?{red:new Uint8Array(packet.slice(headerBytes+4+opusBytes,headerBytes+4+opusBytes+redBytes))}:{})};
}
