// Applies the branch's display-change fix to the released main.cjs (test only) and logs every display change.
const fs=require('fs');const p=process.argv[2];let s=fs.readFileSync(p,'utf8');
const old="screen.on('display-metrics-changed',resetShare);";
if(!s.includes(old))throw Error('display handler not found');
s=s.replace(old,`screen.on('display-metrics-changed',(_event,display,changed)=>{
   console.log('QA display-metrics-changed',display?.id,JSON.stringify(changed),'shared',selectedShare?.displayId);
   if(process.env.QA_OLD_DISPLAY==='1'){resetShare();return;}
   if(!selectedShare?.bounds||display?.id!==selectedShare.displayId||!(changed??[]).some(k=>k==='bounds'||k==='scaleFactor'||k==='rotation'))return;
   let bounds=null;try{bounds=controlBounds(display,screen,process.platform);}catch{}
   if(!bounds){resetShare();return;}
   selectedShare={...selectedShare,id:randomBytes(16).toString('hex'),bounds};control.setShare(selectedShare);
  });`);
fs.writeFileSync(p,s);console.log('main.cjs patched');
