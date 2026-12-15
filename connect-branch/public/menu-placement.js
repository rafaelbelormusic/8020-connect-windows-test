// Fixed-position dropdowns choose the larger available side of their trigger.
export function placeMenu(panel,button,{view,width=390,minimum=0}={}){
 if(!button?.getBoundingClientRect||!view)return;
 const box=button.getBoundingClientRect(),visual=view.visualViewport,w=visual?.width??view.innerWidth,h=visual?.height??view.innerHeight,x=visual?.offsetLeft??0,y=visual?.offsetTop??0,size=Math.max(0,Math.min(width,w-16)),below=y+h-box.bottom-14,above=box.top-y-14,up=below<Math.min(320,above)&&above>below;
 Object.assign(panel.style,{position:'fixed',width:size+'px',maxWidth:size+'px',minWidth:Math.min(minimum,size)+'px',left:Math.max(x+8,Math.min(box.left,x+w-size-8))+'px',right:'auto',top:up?'auto':Math.max(y+8,box.bottom+6)+'px',bottom:up?Math.max(8,view.innerHeight-box.top+6)+'px':'auto',maxHeight:Math.max(48,up?above:below)+'px'});
}
