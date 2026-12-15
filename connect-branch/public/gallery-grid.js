// Maximize actual contained picture area without cropping or overlapping tiles.
export function galleryGrid(width,height,items,gap=8){
 if(!(width>0&&height>0)||!items.length)return {columns:1,rows:1,cells:[]};
 let best;
 for(let columns=1;columns<=items.length*2;columns++){
  const cells=[];let row=0,column=0;
  for(const item of items){const span=item.pinned?Math.min(2,columns):1;if(column+span>columns){row++;column=0;}cells.push({row,column,span});column+=span;if(column===columns){row++;column=0;}}
  const rows=row+(column?1:0),tileWidth=Math.max(0,(width-gap*(columns-1))/columns),tileHeight=Math.max(0,(height-gap*(rows-1))/rows);
  let area=0;cells.forEach((cell,index)=>{const w=tileWidth*cell.span+gap*(cell.span-1),h=Math.max(0,tileHeight-26),aspect=items[index].aspect||16/9;area+=Math.min(w,h*aspect)*Math.min(h,w/aspect);});
  if(!best||area>best.area)best={columns,rows,cells,area};
 }
 return best;
}

// UX175: aspect-aware, area-maximising arrangement. Items keep their order (so a
// manual reorder still decides who sits where); we choose how to group them:
// either a row of columns (each column stacks its items) or a column of rows.
// A stack/strip of items behaves like one item with a combined aspect ratio, so the
// displayed picture area of a grouping is the contained area of its combined shape.
const contain=(width,height,aspect)=>{const w=Math.min(width,height*aspect),h=Math.min(height,width/aspect);return w*h;};
function* groupings(n){for(let mask=0;mask<(1<<(n-1));mask++){const groups=[];let start=0;for(let i=1;i<n;i++)if(mask&(1<<(i-1))){groups.push([start,i]);start=i;}groups.push([start,n]);yield groups;}}
export function galleryLayout(width,height,items,gap=8){
 if(!(width>0&&height>0)||!items.length)return null;
 if(items.length>9)return null;
 const aspect=items.map(item=>item.aspect>0?item.aspect:16/9);
 let best=null;
 for(const groups of groupings(items.length)){
  for(const mode of ['columns','rows']){
   // columns: groups side by side, each stacks vertically; rows: groups stacked, each side by side
   const groupAspect=groups.map(([a,b])=>{let inv=0,sum=0;for(let i=a;i<b;i++){inv+=1/aspect[i];sum+=aspect[i];}return mode==='columns'?1/inv:sum;});
   const total=mode==='columns'?groupAspect.reduce((x,y)=>x+y,0):1/groupAspect.reduce((x,y)=>x+1/y,0);
   const outerGaps=(groups.length-1)*gap,innerGaps=Math.max(...groups.map(([a,b])=>b-a-1))*gap;
   const w=Math.max(1,width-(mode==='columns'?outerGaps:innerGaps)),h=Math.max(1,height-(mode==='columns'?innerGaps:outerGaps));
   // Score = sum of log(per-item picture area): maximises space for ALL videos together
   // instead of letting one video grow huge while the others shrink.
   let score=0,area=0;
   if(mode==='columns'){const H=Math.min(h,w/total);groups.forEach(([a,b],g)=>{let inv=0;for(let i=a;i<b;i++)inv+=1/aspect[i];for(let i=a;i<b;i++){const cellH=H*(1/aspect[i])/inv,cellW=groupAspect[g]*H,item=cellW*cellH;area+=item;score+=Math.log(Math.max(1,item));}});}
   else{const W=Math.min(w,h*total);groups.forEach(([a,b])=>{let sum=0;for(let i=a;i<b;i++)sum+=aspect[i];const rowH=W/sum;for(let i=a;i<b;i++){const item=(aspect[i]/sum*W)*rowH;area+=item;score+=Math.log(Math.max(1,item));}});}
   if(!best||score>best.score+1e-9)best={score,area,mode,groups,groupAspect,total,w,h};
  }
 }
 // Translate the grouping into one CSS grid: the cross-axis cuts of every group are
 // merged into shared tracks so each item can span exactly its own share.
 const {mode,groups,groupAspect}=best,cells=new Array(items.length),cuts=new Set([0,1]);
 const shares=groups.map(([a,b])=>{const weights=[];for(let i=a;i<b;i++)weights.push(mode==='columns'?1/aspect[i]:aspect[i]);const sum=weights.reduce((x,y)=>x+y,0);let at=0;return weights.map(weight=>{const from=at;at+=weight/sum;cuts.add(Math.round(from*1000)/1000);cuts.add(Math.round(at*1000)/1000);return [from,at];});});
 const sorted=[...cuts].sort((x,y)=>x-y).filter((value,index,list)=>index===0||value-list[index-1]>.004);
 const index=value=>{let best=0;for(let i=0;i<sorted.length;i++)if(Math.abs(sorted[i]-value)<Math.abs(sorted[best]-value))best=i;return best;};
 const mainRaw=groupAspect.map(value=>mode==='columns'?value:1/value),mainSum=mainRaw.reduce((x,y)=>x+y,0),main=mainRaw.map(v=>v/mainSum),cross=sorted.slice(1).map((value,i)=>value-sorted[i]);
 // Exact content size (excluding gaps) so tracks can be laid out in pixels and centred
 // instead of stretching cells beyond the pictures' real shape.
 const {total,w:availW,h:availH}=best,contentH=mode==='columns'?Math.min(availH,availW/total):Math.min(availW,availH*total)/total,contentW=mode==='columns'?contentH*total:Math.min(availW,availH*total);
 groups.forEach(([a,b],g)=>{for(let i=a;i<b;i++){const [from,to]=shares[g][i-a],c0=index(Math.round(from*1000)/1000),c1=index(Math.round(to*1000)/1000);cells[i]=mode==='columns'?{column:[g,g+1],row:[c0,c1]}:{row:[g,g+1],column:[c0,c1]};}});
 return mode==='columns'?{mode,columns:main,rows:cross,cells,area:best.area,width:contentW,height:contentH}:{mode,rows:main,columns:cross,cells,area:best.area,width:contentW,height:contentH};
}
