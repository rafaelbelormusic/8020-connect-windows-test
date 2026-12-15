// Tone for the Chrome fake microphone: node unterricht-media.mjs <dir> <Hz>  ->  <dir>/ton.wav
// 10 s, 48 kHz mono, sine at -13.5 dBFS RMS. Hz*10 is a whole number, so the loop seam has no jump in phase.
import fs from 'node:fs';import path from 'node:path';
const dir=process.argv[2]||'media',F=+(process.argv[3]||440),SR=48000,N=SR*10;if(!Number.isInteger(F*10))throw Error('Hz*10 muss ganzzahlig sein');
fs.mkdirSync(dir,{recursive:true});const pcm=Buffer.alloc(N*2);for(let i=0;i<N;i++)pcm.writeInt16LE(Math.round(.3*32767*Math.sin(2*Math.PI*F*i/SR)),i*2);
const h=Buffer.alloc(44);h.write('RIFF',0);h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(SR,24);h.writeUInt32LE(SR*2,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);
fs.writeFileSync(path.join(dir,'ton.wav'),Buffer.concat([h,pcm]));console.log('TON',F,'Hz',path.join(dir,'ton.wav'));
