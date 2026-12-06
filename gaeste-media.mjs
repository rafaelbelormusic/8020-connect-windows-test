// Realistic fake media for the guest-limit test (gaeste.mjs): node gaeste-media.mjs <dir>
// cam.y4m: 1280x720 at 25 fps, 4 s loop. Detailed static texture (room/instrument), a moving bright
// block (hands/head) and sensor noise on every pixel, so the encoder has to spend bits like with a
// real webcam (a flat canvas compresses to almost nothing and makes CPU/bitrate look far too good).
// tone.wav: 48 kHz mono, 8 s of piano-like decaying tones with changing pitch.
import fs from 'node:fs';import path from 'node:path';
const dir=process.argv[2]||'.',W=1280,H=720,F=100;fs.mkdirSync(dir,{recursive:true});
let seed=12345;const rnd=()=>(seed=(seed*1103515245+12345)&0x7fffffff)/0x7fffffff;
const base=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=110+38*Math.sin(x/9.3)*Math.cos(y/13.7)+26*Math.sin((x+y)/41)+18*Math.sin(x*y/9000);base[y*W+x]=Math.max(16,Math.min(235,v|0));}
for(let k=0;k<400;k++){const bx=rnd()*W|0,by=rnd()*H|0,bw=8+rnd()*60|0,bh=8+rnd()*60|0,c=30+rnd()*190|0;for(let y=by;y<Math.min(H,by+bh);y++)for(let x=bx;x<Math.min(W,bx+bw);x++)base[y*W+x]=c;}
const noise=new Int8Array(1<<20);for(let i=0;i<noise.length;i++)noise[i]=(rnd()*13|0)-6;
const fd=fs.openSync(path.join(dir,'cam.y4m'),'w');fs.writeSync(fd,`YUV4MPEG2 W${W} H${H} F25:1 Ip A1:1 C420jpeg\n`);
const cw=W/2,ch=H/2,u=new Uint8Array(cw*ch),v=new Uint8Array(cw*ch),Y=new Uint8Array(W*H);
for(let f=0;f<F;f++){const off=(rnd()*(noise.length-W*H))|0,ph=2*Math.PI*f/F,bx=(W/2+W/4*Math.sin(ph))|0,by=(H/2+H/6*Math.cos(ph*2))|0;
 for(let i=0;i<W*H;i++){const n=base[i]+noise[(off+i)&(noise.length-1)];Y[i]=n<16?16:n>235?235:n;}
 for(let y=Math.max(0,by-110);y<Math.min(H,by+110);y++)for(let x=Math.max(0,bx-80);x<Math.min(W,bx+80);x++)Y[y*W+x]=Math.min(235,180+((x^y^f)&31));
 for(let y=0;y<ch;y++)for(let x=0;x<cw;x++){u[y*cw+x]=128+(30*Math.sin(x/20+ph))|0;v[y*cw+x]=128+(30*Math.cos(y/17-ph))|0;}
 fs.writeSync(fd,'FRAME\n');fs.writeSync(fd,Y);fs.writeSync(fd,u);fs.writeSync(fd,v);}
fs.closeSync(fd);
const SR=48000,N=SR*8,pcm=Buffer.alloc(N*2),notes=[261.6,329.6,392,523.3,440,349.2,293.7,493.9];
for(let i=0;i<N;i++){const k=Math.floor(i/(SR/2)),t=(i%(SR/2))/SR,f=notes[k%notes.length],a=Math.exp(-t*4);let s=0;for(const [h,g] of [[1,.6],[2,.25],[3,.12],[4,.06]])s+=g*Math.sin(2*Math.PI*f*h*t);pcm.writeInt16LE(Math.round(Math.max(-1,Math.min(1,s*a*.7))*32000),i*2);}
const hd=Buffer.alloc(44);hd.write('RIFF',0);hd.writeUInt32LE(36+pcm.length,4);hd.write('WAVEfmt ',8);hd.writeUInt32LE(16,16);hd.writeUInt16LE(1,20);hd.writeUInt16LE(1,22);hd.writeUInt32LE(SR,24);hd.writeUInt32LE(SR*2,28);hd.writeUInt16LE(2,32);hd.writeUInt16LE(16,34);hd.write('data',36);hd.writeUInt32LE(pcm.length,40);
fs.writeFileSync(path.join(dir,'tone.wav'),Buffer.concat([hd,pcm]));
console.log('MEDIEN',JSON.stringify({video:`${W}x${H}@25 ${F} Bilder`,bytes:fs.statSync(path.join(dir,'cam.y4m')).size,audio:'48k mono 8 s'}));
