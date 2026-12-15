// Arrangement of the videos as a tree: containers split their area side by side (x) or
// one below the other (y); leaves are videos. Only neighbours in a container share an
// edge, so a resize handle always has a video on both sides.
const leaf=id=>({id}),isLeaf=node=>node.id!==undefined;
export const sides=Object.freeze(['left','right','top','bottom']);
const axisOf=side=>side==='left'||side==='right'?'x':'y',first=side=>side==='left'||side==='top';
export const leaves=node=>!node?[]:isLeaf(node)?[node.id]:node.children.flatMap(leaves);
const sum=values=>values.reduce((a,b)=>a+b,0),share=values=>{const total=sum(values);return values.map(value=>value/total);};
export const clone=node=>!node?null:isLeaf(node)?leaf(node.id):{axis:node.axis,shares:[...node.shares],children:node.children.map(clone)};
// One child replaces its container; a container inside one of the same direction dissolves.
function tidy(node){
 if(!node||isLeaf(node))return node;
 const children=[],shares=[];
 node.children.forEach((child,i)=>{const value=tidy(child);if(!value)return;if(!isLeaf(value)&&value.axis===node.axis)value.children.forEach((inner,k)=>{children.push(inner);shares.push(node.shares[i]*value.shares[k]);});else{children.push(value);shares.push(node.shares[i]);}});
 if(!children.length)return null;if(children.length===1)return children[0];
 return{axis:node.axis,children,shares:share(shares)};
}
// Only the given videos; everything else keeps its place for when it comes back.
export function visible(node,ids){const keep=new Set(ids);const walk=n=>isLeaf(n)?keep.has(n.id)?leaf(n.id):null:{axis:n.axis,shares:n.children.map((_,i)=>n.shares[i]),children:n.children.map(walk)};const prune=n=>{if(!n||isLeaf(n))return n;const children=[],shares=[];n.children.forEach((c,i)=>{const v=prune(c);if(v){children.push(v);shares.push(n.shares[i]);}});if(!children.length)return null;if(children.length===1)return children[0];return{axis:n.axis,children,shares:share(shares)};};return node?tidy(prune(walk(node))):null;}
export function remove(node,id){const ids=leaves(node).filter(value=>value!==id);return ids.length?visible(node,ids):null;}
export function swap(node,a,b){const map=n=>isLeaf(n)?leaf(n.id===a?b:n.id===b?a:n.id):{axis:n.axis,shares:[...n.shares],children:n.children.map(map)};return map(node);}
// target===null docks at that side of the whole window.
export function dock(node,id,target,side,size=.5){
 if(!sides.includes(side)||id===target)return clone(node);
 const rest=remove(node,id),axis=axisOf(side),part=Math.min(.75,Math.max(.15,size));if(!rest)return leaf(id);
 const pair=(existing,moved)=>({axis,children:first(side)?[moved,existing]:[existing,moved],shares:first(side)?[part,1-part]:[1-part,part]});
 if(target===null)return tidy(pair(rest,leaf(id)));
 if(!leaves(rest).includes(target))return clone(node);
 const walk=n=>isLeaf(n)?n.id===target?pair(n,leaf(id)):n:{axis:n.axis,shares:[...n.shares],children:n.children.map(walk)};
 return tidy(walk(rest));
}
// Pixels for each child: its share, but never below what its videos need while there is room.
function parts(node,room,edge,gap){
 const floors=node.children.map(child=>least(child,node.axis,edge,gap)),wanted=node.shares.map(value=>value*room);if(sum(floors)>room)return wanted;
 const fixed=new Set();for(;;){const free=room-sum(floors.filter((_,i)=>fixed.has(i))),weight=sum(node.shares.filter((_,i)=>!fixed.has(i))),next=node.shares.map((value,i)=>fixed.has(i)?floors[i]:value/weight*free),low=next.findIndex((value,i)=>!fixed.has(i)&&value<floors[i]-1e-9);if(low<0)return next;fixed.add(low);}
}
export function geometry(node,width,height,gap=8,edge=64){
 const rectangles=[],handles=[];
 const walk=(n,x,y,w,h,path)=>{
  if(isLeaf(n)){rectangles.push({id:n.id,x,y,width:w,height:h});return;}
  const along=n.axis==='x'?w:h,room=Math.max(0,along-gap*(n.children.length-1));let at=n.axis==='x'?x:y;
  const sizes=parts(n,room,edge,gap);
  n.children.forEach((child,i)=>{const part=sizes[i];if(n.axis==='x')walk(child,at,y,part,h,[...path,i]);else walk(child,x,at,w,part,[...path,i]);at+=part;
   if(i+1<n.children.length)handles.push({key:n.axis+':'+[...path,i].join('.'),axis:n.axis,path,index:i,x:n.axis==='x'?at+gap/2:x+w/2,y:n.axis==='x'?y+h/2:at+gap/2,size:room,length:n.axis==='x'?h:w});at+=gap;});
 };
 if(node&&width>0&&height>0)walk(node,0,0,width,height,[]);return{rectangles,handles};
}
export const nodeAt=(node,path)=>path.reduce((n,i)=>n?.children?.[i],node);
// Least extent a subtree needs along an axis so that no video falls below `edge` pixels.
export function least(node,axis,edge,gap){if(isLeaf(node))return edge;const values=node.children.map(child=>least(child,axis,edge,gap));return node.axis===axis?sum(values)+gap*(values.length-1):Math.max(...values);}
// Recursive cuts through the gaps of any grid; margins and empty cells never become children.
export function capture(items){
 if(!items.length)return null;if(items.length===1)return leaf(items[0].id);
 for(const axis of ['y','x']){
  const a=axis==='x'?'x':'y',d=axis==='x'?'width':'height',sorted=[...items].sort((p,q)=>p[a]-q[a]),groups=[];let end=-Infinity;
  for(const item of sorted){if(item[a]>=end-1&&groups.length||!groups.length)groups.push([]);groups.at(-1).push(item);end=Math.max(end,item[a]+item[d]);}
  if(groups.length<2)continue;
  const extent=group=>Math.max(...group.map(i=>i[a]+i[d]))-Math.min(...group.map(i=>i[a]));
  return tidy({axis,children:groups.map(capture),shares:share(groups.map(extent))});
 }
 // Cannot be cut straight through (never produced by the grid): keep reading order in a row.
 const width=Math.max(...items.map(i=>i.x+i.width))-Math.min(...items.map(i=>i.x)),height=Math.max(...items.map(i=>i.y+i.height))-Math.min(...items.map(i=>i.y));
 return{axis:width>=height?'x':'y',children:items.map(i=>leaf(i.id)),shares:share(items.map(()=>1))};
}
// A newcomer halves the largest video along its longer side.
export function insert(node,id,width,height,gap=8){
 if(!node)return leaf(id);const {rectangles}=geometry(node,width,height,gap),largest=rectangles.reduce((best,r)=>!best||r.width*r.height>best.width*best.height+1e-6?r:best,null);
 return dock(node,id,largest.id,largest.width>=largest.height?'right':'bottom');
}
// Keep each video's share of the area when the automatic grid turns (phone rotated).
export function reweigh(node,reference){
 const weights=new Map(geometry(reference,1000,1000,0).rectangles.map(r=>[r.id,r.width*r.height])),weight=n=>isLeaf(n)?weights.get(n.id)??1:sum(n.children.map(weight));
 const walk=n=>isLeaf(n)?leaf(n.id):{axis:n.axis,children:n.children.map(walk),shares:share(n.children.map(weight))};return walk(node);
}
