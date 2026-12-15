// Size one shared set of controls, preserving paired action/dropdown units.
export function mobileControlLayout(widths,available,portrait,gap=3,buttonCounts){
 if(!widths.length)return{split:0,width:0};
 const sum=list=>list.reduce((a,b)=>a+b,0)+Math.max(0,list.length-1)*gap;
 if(!portrait)return{split:0,width:sum(widths),fits:sum(widths)<=available};
 let best,bestScore;
 const totalButtons=buttonCounts?.reduce((total,count)=>total+count,0)??0;
 let firstRowButtons=0;
 for(let split=1;split<widths.length;split++){
  firstRowButtons+=buttonCounts?.[split-1]??0;
  const a=sum(widths.slice(0,split)),b=sum(widths.slice(split)),width=Math.max(a,b),difference=Math.abs(a-b);
  const fits=width<=available,buttonDifference=Math.abs(2*firstRowButtons-totalButtons);
  // While looking for a fitting size, prefer the narrowest split. Once it
  // fits, balance actual buttons without separating dropdowns from actions.
  const score=fits?buttonDifference:Infinity;
  if(!best||score<bestScore||score===bestScore&&(width<best.width||width===best.width&&difference<best.difference)){
   best={split,width,difference,fits};bestScore=score;
  }
 }
 return best??{split:0,width:sum(widths),fits:sum(widths)<=available};
}
export function balanceMobileControls(panel,toolbar,presentation,extras,view){
 if(!panel.getBoundingClientRect||!view)return;
 const portrait=view.innerHeight>=view.innerWidth,available=Math.max(0,(view.visualViewport?.width??view.innerWidth)-16),units=[...panel.children].flatMap(node=>node===toolbar||node===presentation?[...node.children]:[node]).filter(node=>node.className!=="video-menu-break"&&panel.contains(node)&&!node.hidden&&node.getBoundingClientRect?.().width>0&&view.getComputedStyle(node).display!=='none');
 panel.dataset.orientation=portrait?'portrait':'landscape';
 const signature=JSON.stringify([view.innerWidth,view.innerHeight,available,units.map(n=>[
  n.id,n.className,n.className==='mobile-own-volume'?null:[...n.children].filter(child=>!child.classList.contains('call-source-menu')).map(child=>child.hidden)
 ])]);if(panel.dataset.layout===signature)return;panel.dataset.layout=signature;for(const br of panel.querySelectorAll('.video-menu-break'))br.remove();
 const buttonCounts=portrait?units.map(node=>node.matches('button')?1:
  [...node.querySelectorAll('button')].filter(button=>!button.closest('.call-source-menu,dialog,[hidden]')&&button.getBoundingClientRect().width>0).length):undefined;
 let layout;
 for(let size=34;size>=20;size--){panel.style.setProperty('--mobile-control-size',size+'px');const widths=units.map(n=>n.getBoundingClientRect().width);layout=mobileControlLayout(widths,available-12,portrait,3,buttonCounts);if(layout.fits)break;}
 if(layout?.split){const br=panel.ownerDocument.createElement('span');br.className='video-menu-break';br.setAttribute('aria-hidden','true');units[layout.split-1].after(br);}
 panel.style.width=Math.min(available,(layout?.width??0)+12)+'px';
}
