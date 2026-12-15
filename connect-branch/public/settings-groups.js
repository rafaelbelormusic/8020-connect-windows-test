const groups=[['roomLocked','waitingRoom','waitingSound','chat','chatSound','requireMicrophone','requireCamera','requireOutput','hd','autoLeveler','audioPriority'],['audioMode','recording','microphone','sources','sourceMix','devices','receiveMix','receiveMute','camera','mobileMultiCamera','screenShare','screenControl','layout','invite'],['guestLock']];
// Move existing rows, keeping their controls, handlers and acknowledged values.
// No headings or extra explanatory text; only separators between present groups.
export function groupSettings(root,doc=root.ownerDocument??document){
 const children=[...root.children],rows=new Map(children.filter(node=>node.dataset?.settingKey).map(node=>[node.dataset.settingKey,node])),content=[];
 for(const keys of groups){const present=keys.map(key=>rows.get(key)).filter(Boolean);if(!present.length)continue;if(content.length){const line=doc.createElement('hr');line.className='settings-separator';line.dataset.settingsSeparator='true';content.push(line);}content.push(...present);for(const key of keys)rows.delete(key);}
 content.push(...rows.values());const extra=children.filter(node=>!node.dataset?.settingKey&&!node.dataset?.settingsSeparator);root.replaceChildren(...content,...extra);
}

// Manual reconnect has no current guest control; retain its policy key for older clients.
export const settingFeatures=features=>Object.entries(features).filter(([key])=>key!=='connection');
