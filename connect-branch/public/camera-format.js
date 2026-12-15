// Independent maxima do not describe a supported width/height pair. Ask for
// one maximum dimension and let the camera choose its corresponding format.
// Capture is held to 2560 on the long side (Rafael 6.12.2026, host load): no sender ever sends
// more (video-ceiling.js: hardware 2560, software 1920), yet a 4K capture cost every frame 2.25× the
// pixels in capture, preview and per-sender scaling. A camera without a native format of that size
// (Rafa Virtual Cam: 720p, 1080p, 4K) is scaled down from the next larger one, never given a smaller one.
export const CAPTURE_LONG_SIDE=2560;
// The full native format was just requested as before (its aspect is the camera's real one, not
// the 640×480 a track may open with). Above the cap, ask for exactly that aspect at 2560: natively
// if the camera has it, else scaled down; if neither, back to the full format. Returns the size
// that counts as requested for the warning check.
async function capCapture(track,constraints,{dimension,full,caps}){
 const value=track.getSettings(),long=value[dimension],other=dimension==='width'?'height':'width';
 if(!(long>CAPTURE_LONG_SIDE)||!(value[other]>0))return full;
 const size={[dimension]:CAPTURE_LONG_SIDE,[other]:Math.round(CAPTURE_LONG_SIDE*value[other]/long)},exact={...constraints,width:{exact:size.width},height:{exact:size.height}};delete exact.aspectRatio;delete exact.resizeMode;
 const modes=caps?.resizeMode?[...(caps.resizeMode.includes('none')?['none']:[]),...(caps.resizeMode.includes('crop-and-scale')?['crop-and-scale']:[])]:[null];
 for(const mode of modes){
  try{await track.applyConstraints(mode?{...exact,resizeMode:{exact:mode}}:exact);const now=track.getSettings();if(now.width===size.width&&now.height===size.height)return CAPTURE_LONG_SIDE;}catch{}
 }
 const now=track.getSettings();if(now.width!==value.width||now.height!==value.height)await track.applyConstraints(constraints);
 return full;
}

// cap=false (setting "Kamera auf 1440p begrenzen" off): exactly the behaviour before the cap, 4K allowed.
export async function requestCameraFormat(track,{profile,cap=true}={}){
 if(profile==='auto')return requestSmoothCameraFormat(track,{automatic:true,cap});
 if(profile==='fluid')return requestSmoothCameraFormat(track);
 const initial=track.getSettings(),baseline={width:initial.width,height:initial.height,aspectRatio:initial.aspectRatio};
 const ratio=initial.width>0&&initial.height>0?initial.width/initial.height:initial.aspectRatio;
 let requested=null,warning='';
 const sameAspect=value=>value.width>0&&value.height>0&&Math.abs(value.width/value.height-ratio)<=Math.max(.005,2/value.height);
 const changedToSquare=value=>value.resizeMode!=='none'&&Number.isFinite(ratio)&&Math.abs(ratio-1)>.05&&value.width>0&&value.height>0&&Math.abs(value.width/value.height-1)<.01;
 try{
  const caps=track.getCapabilities?.(),width=caps?.width?.max,height=caps?.height?.max;
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0||typeof track.applyConstraints!=='function')warning='Die höchste Kameraauflösung lässt sich auf diesem Gerät nicht abfragen.';
  else{
   const constraints={...track.getConstraints?.()};delete constraints.width;delete constraints.height;delete constraints.aspectRatio;
   if(profile==='original')constraints.frameRate={ideal:30};
   const dimension=Number.isFinite(ratio)&&ratio<1?'height':'width';requested={[dimension]:Math.floor(dimension==='width'?width:height)};constraints[dimension]={ideal:requested[dimension]};
   if(caps.resizeMode?.includes('none'))constraints.resizeMode={exact:'none'};
   await track.applyConstraints(constraints);
   if(changedToSquare(track.getSettings())){
    await track.applyConstraints({...constraints,width:{exact:baseline.width},height:{exact:baseline.height},aspectRatio:{ideal:ratio}});
    if(!sameAspect(track.getSettings()))throw Error('CAMERA_ASPECT_CHANGED');
    warning='Die Kamera behält ihr ursprüngliches Format; ein größeres nichtquadratisches Format wurde nicht bestätigt.';
   }else if(cap)requested[dimension]=await capCapture(track,constraints,{dimension,full:requested[dimension],caps});
  }
 }catch{
  if(Number.isFinite(ratio)&&!sameAspect(track.getSettings()))throw Error('Das Kamerabild hat sein Seitenverhältnis unerwartet geändert. Die Quelle wird nicht veröffentlicht. Bitte ein anderes Kameraformat wählen.');
  warning='Die Kamera hat die Anforderung ihrer höchsten Auflösung nicht übernommen.';
 }
 const actual=track.getSettings();
 if(!warning&&requested&&Object.entries(requested).some(([key,value])=>actual[key]!==value))warning='Die Kamera hat die gewünschte maximale Bildgröße nicht vollständig übernommen.';
 return {baseline,requested,actual,warning};
}

export async function requestSmoothCameraFormat(track,{automatic=false,cap=true}={}){
 const initial=track.getSettings(),baseline={width:initial.width,height:initial.height,frameRate:initial.frameRate},ratio=initial.width/initial.height,caps=track.getCapabilities?.()??{};
 if(automatic)try{track.contentHint='motion';}catch{}
 if(typeof track.applyConstraints!=='function')return {baseline,requested:null,actual:initial,warning:'Kameraformat auf diesem Gerät nicht einstellbar.'};
 const constraints={...track.getConstraints?.()};for(const key of ['width','height','aspectRatio','frameRate','advanced'])delete constraints[key];
 const dimension=ratio<1?'height':'width',available=caps[dimension]?.max;let maximum=automatic?(Number.isFinite(available)&&available>0?available:Math.max(initial[dimension]??0,1920)):Math.min(1920,available??1920);const fps=Math.min(automatic?30:60,caps.frameRate?.max??(automatic?30:60));
 constraints[dimension]=automatic?{ideal:maximum}:{ideal:maximum,max:maximum};constraints.frameRate={ideal:fps,max:fps,...(fps>=30?{min:30}:{})};
 const nativeFormat=caps.resizeMode?.includes('none')===true;
 if(nativeFormat)constraints.resizeMode={exact:'none'};else if(Number.isFinite(ratio)&&ratio>0)constraints.aspectRatio={ideal:ratio};
 let warning='',applied=false;
 try{try{await track.applyConstraints(constraints);}catch{delete constraints.frameRate.min;await track.applyConstraints(constraints);}applied=true;
  if(automatic&&cap)maximum=await capCapture(track,constraints,{dimension,full:maximum,caps});}
 catch{warning='Flüssiges Kameraformat nicht bestätigt; bisheriges Format bleibt aktiv.';}
 let actual=track.getSettings();const actualRatio=actual.width/actual.height,nativeConfirmed=actual.resizeMode==='none'||nativeFormat&&applied;
 if(!nativeConfirmed&&Number.isFinite(ratio)&&Number.isFinite(actualRatio)&&Math.min(Math.abs(actualRatio-ratio),Math.abs(actualRatio-1/ratio))>Math.max(.005,2/(actual.height||1))){
  const restore={...track.getConstraints?.(),width:{exact:baseline.width},height:{exact:baseline.height}};delete restore.aspectRatio;if(nativeFormat)restore.resizeMode={exact:'none'};
  await track.applyConstraints(restore);actual=track.getSettings();const restoredRatio=actual.width/actual.height;
  if(!Number.isFinite(restoredRatio)||Math.min(Math.abs(restoredRatio-ratio),Math.abs(restoredRatio-1/ratio))>Math.max(.005,2/(actual.height||1)))throw Error('Das ursprüngliche Kameraformat konnte nicht wiederhergestellt werden. Bitte die Kamera erneut wählen.');
  warning='Die Kamera behält ihr ursprüngliches Format; ein flüssigeres unbeschnittenes Format wurde nicht bestätigt.';
 }
 if(actual.frameRate!=null&&actual.frameRate<30&&!warning)warning='Kamera meldet weniger als 30 Bilder pro Sekunde.';
 return {baseline,requested:{[dimension]:maximum,frameRate:fps},actual,warning};
}
