// The browser top layer escapes video compositing and ancestor clipping.
// Keep normal positioning as a fallback on engines without Popover support.
export function showFloatingMenu(panel){panel.hidden=false;if(typeof panel.showPopover==='function'){panel.setAttribute('popover','manual');try{panel.showPopover();}catch{panel.removeAttribute('popover');}}}
export function hideFloatingMenu(panel){if(typeof panel.hidePopover==='function')try{panel.hidePopover();}catch{}panel.hidden=true;}
