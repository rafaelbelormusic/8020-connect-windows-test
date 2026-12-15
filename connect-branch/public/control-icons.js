const paths={
 autoLayout:'<rect x="3" y="4" width="10" height="7" rx="1"/><rect x="15" y="4" width="6" height="16" rx="1"/><rect x="3" y="13" width="10" height="7" rx="1"/>',
 reorder:'<path d="M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4m12-8 4 4-4 4"/>',
 browser:'<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2c-6 5-6 15 0 20 6-5 6-15 0-20Z"/>',
 bug:'<path d="m8 3 2 3m6-3-2 3M5 10H2m20 0h-3M5 16H2m20 0h-3M6 6 3 3m18 0-3 3M8 7h8a3 3 0 0 1 3 3v5a7 7 0 0 1-14 0v-5a3 3 0 0 1 3-3ZM12 8v14"/>',
 audioPriority:'<path d="m13 2-9 12h7l-1 8 10-13h-7Z"/>',
 eye:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
 upload:'<path d="M12 16V2m-5 5 5-5 5 5M3 17v5h18v-5"/>',
 copy:'<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M16 8V2H2v14h6"/>',
 star:'<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21 7 14.2 2 9.3l6.9-1Z"/>',
 attach:'<path d="m8 12 7-7a4 4 0 0 1 6 6L10 22a6 6 0 0 1-8-8L13 3M6 14l9-9a2 2 0 0 1 3 3L7 19"/>',
 download:'<path d="M12 2v14m-5-5 5 5 5-5M3 17v5h18v-5"/>',
 trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
 check:'<path d="m4 12 5 5L21 5"/>',
 refresh:'<path d="M20 7a9 9 0 1 0 1 8M20 2v6h-6"/>',
 plus:'<path d="M12 3v18M3 12h18"/>',
 testTone:'<path stroke="#929ba6" d="M10 5 5 9H2v6h3l5 4ZM14 8a6 6 0 0 1 0 8M18 4a11 11 0 0 1 0 16"/><circle cx="16" cy="9" r="7" fill="#263241" stroke="none"/><path stroke="#fff" d="M13.7 6.7a2.4 2.4 0 1 1 3.2 2.3c-.9.4-.9 1-.9 1.8M16 13v.1"/>',
 search:'<circle cx="10" cy="10" r="7"/><path d="m15 15 7 7"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 lock:'<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4"/><circle cx="12" cy="16" r="1"/>',
 unlock:'<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M8 10V6a4 4 0 0 1 7.7-1.5"/><circle cx="12" cy="16" r="1"/>',
 control:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4m0-13 6 7-4-1-2 4Z"/>',
 pip:'<rect x="2" y="3" width="20" height="18" rx="2"/><rect x="12" y="12" width="8" height="6" rx="1"/>',
 pin:'<path d="m8 3 8 0-1 6 4 4H5l4-4ZM12 13v9"/>',
 hide:'<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12ZM3 3l18 18"/><circle cx="12" cy="12" r="3"/>',
 crown:'<path d="m2 6 5 4 5-7 5 7 5-4-3 14H5Z"/>',

 play:'<path d="m7 3 14 9-14 9Z"/>',
 leave:'<path d="M14 3H4v18h10M14 12h8m-4-4 4 4-4 4M8 3v18"/>',
 folder:'<path d="M3 5h6l2 2h10v13H3Z"/><path d="M3 9h18"/>',
 microphone:'<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3M8 22h8"/>',
 camera:'<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/>',
 people:'<circle cx="12" cy="7" r="3"/><path d="M6 22v-3a6 6 0 0 1 12 0v3M4 4a3 3 0 0 0 0 6M20 4a3 3 0 0 1 0 6M1 19v-3a4 4 0 0 1 4-4M23 19v-3a4 4 0 0 0-4-4"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68h.08A1.65 1.65 0 0 0 10 3.17V3a2 2 0 0 1 4 0v.09A1.65 1.65 0 0 0 15 4.6a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.32 9v.08A1.65 1.65 0 0 0 20.83 10H21a2 2 0 0 1 0 4h-.09A1.65 1.65 0 0 0 19.4 15Z"/>',
 speaker:'<path d="M11 4 5 9H2v6h3l6 5ZM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/>',
 screen:'<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
 speech:'<circle cx="8" cy="6" r="3"/><path d="M2 21v-3a6 6 0 0 1 12 0v3M16 7a4 4 0 0 1 0 6M19 4a8 8 0 0 1 0 12"/>',
 media:'<path d="M3 4h18v13H3zM8 21h8M12 17v4"/>',
 chat:'<path d="M21 15a3 3 0 0 1-3 3H8l-6 4V5a3 3 0 0 1 3-3h13a3 3 0 0 1 3 3Z"/><path d="M7 7h10M7 12h7"/>',
 fullscreen:'<path d="M8 2H2v6M16 2h6v6M22 16v6h-6M2 16v6h6"/>',
 hq:'<path d="M2 7v10M2 12h6M8 7v10"/><circle cx="16.5" cy="12" r="5"/><path d="M18.5 15.5 22 19"/>'
};
export function setControlIcon(button,kind,label,{off=false}={}){
 button.setAttribute('data-icon',kind);
 button.innerHTML='<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[kind]+(off?'<path d="M2 2 22 22"/>':'')+'</svg>';
 button.setAttribute('aria-label',label);button.title=label;button.classList.add('icon-control');
}
