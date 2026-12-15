// Pictures side by side sit on one line. The meter strip under a picture differs in height
// per participant, which moved equally large pictures apart; a row shares one strip height.
export function rowOffsets(tiles,tolerance=3){
 const rows=[];for(const tile of tiles){const row=rows.find(r=>Math.abs(r.top-tile.top)<=tolerance&&Math.abs(r.bottom-tile.bottom)<=tolerance);if(row)row.tiles.push(tile);else rows.push({top:tile.top,bottom:tile.bottom,tiles:[tile]});}
 const out=new Map();for(const row of rows){const most=Math.max(...row.tiles.map(tile=>tile.strip));for(const tile of row.tiles)out.set(tile.id,Math.round((most-tile.strip)*10)/10);}return out;
}
export function mountTileAlign({root,document:doc=root.ownerDocument,view=doc.defaultView}){
 let scheduled=0;const resize=new view.ResizeObserver(refresh),watched=new Set();
 const strip=card=>{const panel=[...card.children].find(node=>node.classList.contains('tile-meters'));return panel&&!panel.hidden?panel.offsetHeight:0;};
 function refresh(){if(scheduled)return;scheduled=view.requestAnimationFrame(()=>{scheduled=0;
  const single=doc.fullscreenElement||doc.body.classList.contains('video-focus')||root.querySelector('.video-focused'),cards=[...root.children].filter(card=>card.classList.contains('video-card')&&!card.hidden&&!card.classList.contains('video-collapsed'));
  const now=new Set();for(const card of cards){now.add(card);const panel=[...card.children].find(node=>node.classList.contains('tile-meters'));if(panel)now.add(panel);}
  for(const node of now)if(!watched.has(node)){watched.add(node);resize.observe(node);}for(const node of [...watched])if(!now.has(node)){watched.delete(node);resize.unobserve(node);}
  const tiles=cards.map(card=>({id:card,top:card.offsetTop,bottom:card.offsetTop+card.offsetHeight,strip:strip(card)})),pads=single?new Map():rowOffsets(tiles);
  for(const card of root.children){const value=pads.get(card)>0?pads.get(card)+'px':'';if(card.style?.paddingBottom!==value&&card.style)card.style.paddingBottom=value;}
 });}
 const changes=new view.MutationObserver(refresh);changes.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class']});resize.observe(root);doc.addEventListener('fullscreenchange',refresh);
 const moves=new view.MutationObserver(records=>{if(records.some(r=>r.target===root||r.target.parentElement===root))refresh();});moves.observe(root,{subtree:true,attributes:true,attributeFilter:['style']});refresh();
 return{refresh};
}
