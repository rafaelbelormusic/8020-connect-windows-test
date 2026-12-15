// Keep paired actions intact while distributing visible units over two rows.
export function balanceVideoMenu(panel,toolbar,presentation,extras=[],view=globalThis.window){
 if(!panel?.getBoundingClientRect||!view)return;
 for(const old of panel.querySelectorAll('.video-menu-break'))old.remove();
 const units=[...toolbar.children,...extras,...presentation.children].filter(node=>panel.contains(node)&&!node.hidden&&node.getBoundingClientRect?.().width>0),widths=units.map(node=>node.getBoundingClientRect().width),gap=4,limit=Math.min(view.innerWidth-36,(panel.parentElement?.getBoundingClientRect?.().width??view.innerWidth)-20,view.innerHeight>=view.innerWidth?360:Infinity);
 if(!units.length)return;const total=widths.reduce((sum,w)=>sum+w,0)+gap*(units.length-1);if(total<=limit){panel.style.width=(total+14)+'px';return;}
 let best=null;for(let i=1;i<units.length;i++){const a=widths.slice(0,i).reduce((n,w)=>n+w,0)+gap*(i-1),b=widths.slice(i).reduce((n,w)=>n+w,0)+gap*(units.length-i-1);if(Math.max(a,b)>limit)continue;const difference=Math.abs(a-b);if(!best||difference<best.difference)best={i,a,b,difference};}
 if(best){const br=panel.ownerDocument.createElement('span');br.className='video-menu-break';br.setAttribute('aria-hidden','true');units[best.i-1].after(br);panel.style.width=(Math.max(best.a,best.b)+14)+'px';}else panel.style.width=limit+'px';
}
