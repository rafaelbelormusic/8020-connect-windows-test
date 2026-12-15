'use strict';
const players=[...document.querySelectorAll('[data-player]')];
const fmt=s=>`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
for(const row of players){const audio=row.querySelector('audio'),toggle=row.querySelector('[data-action=toggle]'),seek=row.querySelector('input'),output=row.querySelector('output'),status=row.querySelector('.status'),name=row.querySelector('h2').textContent;let feedback;
 const sync=()=>{seek.max=Number.isFinite(audio.duration)?audio.duration:32;seek.value=audio.currentTime;output.value=`${fmt(audio.currentTime)} / ${fmt(Number(seek.max))}`;seek.setAttribute('aria-valuetext',output.value);toggle.setAttribute('aria-pressed',String(!audio.paused));toggle.setAttribute('aria-label',`${name} ${audio.paused?'abspielen':'pausieren'}`);toggle.title=toggle.getAttribute('aria-label');toggle.querySelector('path').setAttribute('d',audio.paused?'M8 5v14l11-7z':'M6 5h4v14H6zM14 5h4v14h-4z');};
 for(const type of['loadedmetadata','timeupdate','pause','play','ended','seeked'])audio.addEventListener(type,sync);
 audio.addEventListener('play',()=>{for(const other of players){const target=other.querySelector('audio');if(target!==audio)target.pause();}});
 audio.addEventListener('error',()=>{status.textContent='Datei konnte nicht geladen werden.';});
 toggle.addEventListener('click',async()=>{status.textContent='';if(audio.paused)try{await audio.play();}catch{status.textContent='Abspielen fehlgeschlagen.';}else audio.pause();sync();});
 row.querySelector('[data-action=restart]').addEventListener('click',()=>{audio.pause();audio.currentTime=0;sync();});
 seek.addEventListener('input',()=>{audio.currentTime=Number(seek.value);sync();});
 row.querySelector('a[download]').addEventListener('click',()=>{clearTimeout(feedback);status.textContent='Download angefordert';feedback=setTimeout(()=>{status.textContent='';},3000);});sync();}
window.addEventListener('pagehide',()=>{for(const row of players)row.querySelector('audio').pause();});
