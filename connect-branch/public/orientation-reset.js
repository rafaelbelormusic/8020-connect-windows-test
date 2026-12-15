// Reapply the device-width viewport after rotation. The temporary zoom bound
// is removed after layout settles; users keep normal manual zoom afterwards.
export function mountOrientationReset({window:win=window,document:doc=document,schedule=setTimeout,cancel=clearTimeout}={}){
 const meta=doc.querySelector('meta[name="viewport"]');if(!meta)return()=>{};
 const original=meta.content,base='width=device-width,initial-scale=1,viewport-fit=cover';let start,end;
 const reset=()=>{cancel(start);cancel(end);start=schedule(()=>{meta.content='width=device-width,initial-scale=1.0001,minimum-scale=1.0001,maximum-scale=1.0001,viewport-fit=cover';end=schedule(()=>{meta.content=base;},250);},150);};
 win.addEventListener('orientationchange',reset);win.screen?.orientation?.addEventListener('change',reset);
 return()=>{cancel(start);cancel(end);win.removeEventListener('orientationchange',reset);win.screen?.orientation?.removeEventListener('change',reset);meta.content=original;};
}
