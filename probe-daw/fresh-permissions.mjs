import assert from 'node:assert/strict';
import {spawn, execFileSync} from 'node:child_process';
import {mkdir, writeFile, readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createInterface} from 'node:readline/promises';
import {setTimeout as delay} from 'node:timers/promises';

const [executable, directory, mode] = process.argv.slice(2);
assert(executable && directory, 'Usage: node probe-daw/fresh-permissions.mjs APP_EXECUTABLE OUTPUT [interactive]');
assert.equal(process.platform, 'darwin');
const interactive = mode === 'interactive';
const output = join(directory, 'fresh-permissions.json');
const keys = ['microphone', 'camera', 'screen', 'control'];
const results = {initial: 'unverified', denied: 'unverified', reopened: 'unverified', restarted: 'unverified', remoteInput: 'unverified'};
await mkdir(directory, {recursive: true});
const save = () => writeFile(output, JSON.stringify(results, null, 2) + '\n');

let app;
let target;
let socket;
let terminal;
async function until(check, description, timeout = 40_000){
 const deadline = Date.now() + timeout;
 while(Date.now() < deadline){
  const value = await check();
  if(value)return value;
  await delay(400);
 }
 throw Error(description);
}

async function setupWindow(){
 socket?.close();
 const page = await until(async()=>{
  try{
   const pages = await (await fetch('http://127.0.0.1:9347/json/list', {signal: AbortSignal.timeout(2000)})).json();
   return pages.find(p=>p.type==='page' && p.url.startsWith('file:') && p.url.endsWith('/permissions.html'));
  }catch{return null;}
 }, 'Das lokale Berechtigungsfenster wurde nicht gefunden. Ist der Aufnahmeordner-Dialog noch offen?');
 socket = new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{
  socket.addEventListener('open',resolve,{once:true});
  socket.addEventListener('error',reject,{once:true});
  socket.addEventListener('close',reject,{once:true});
 });
}

let id = 0;
async function cdp(method, params){
 const current = socket;
 return new Promise((resolve,reject)=>{
  const request = ++id;
  const timer = setTimeout(()=>finish(null, Error(method+' antwortet nicht')),5000);
  function finish(data,error){
   clearTimeout(timer);
   current.removeEventListener('message',onMessage);
   if(error)reject(error);
   else resolve(data);
  }
  function onMessage(event){
   const data=JSON.parse(event.data);
   if(data.id===request)finish(data.result,data.error && Error(data.error.message));
  }
  current.addEventListener('message',onMessage);
  current.send(JSON.stringify({id:request,method,params}));
 });
}

async function readPanel(){
 const result = await cdp('Runtime.evaluate', {expression:
  'Object.fromEntries([...document.querySelectorAll("[data-permission]")].map(row=>[row.dataset.permission,{state:row.dataset.state,available:!row.querySelector("button")?.disabled}]))',
  returnByValue:true});
 return result.result.value;
}

async function observe(label, predicate){
 const panel = await until(async()=>{
  const state = await readPanel();
  return keys.every(key=>state?.[key]) && predicate(state) && state;
 }, 'Der erwartete Status fehlt im Berechtigungsfenster: '+label);
 const shot = await cdp('Page.captureScreenshot',{format:'png'});
 await writeFile(join(directory,label+'.png'),Buffer.from(shot.data,'base64'));
 results[label] = Object.fromEntries(keys.map(key=>[key,panel[key].state]));
 await save();
}

const start = () => spawn(executable, [
 '--remote-debugging-address=127.0.0.1','--remote-debugging-port=9347',
 // The hosted setup check needs no room service, account, capture fixture or connectivity.
 ...(!interactive ? ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] : [])
], {stdio:'ignore'});

function question(message){
 return terminal.question(message+' Dann hier mit Enter bestätigen.\n');
}

try{
 await save();
 app=start();
 if(interactive){
  terminal=createInterface({input:process.stdin,output:process.stdout});
  await question('Schließe bei Bedarf die Auswahl des Aufnahmeordners');
 }
 await setupWindow();
 await observe('initial',state=>keys.every(key=>
  state[key].available && (key==='control'?state[key].state==='unavailable':key==='screen'?['not-determined','denied'].includes(state[key].state):state[key].state==='not-determined')));
 if(!interactive){
  console.log('Frischer Status und sichtbare Knöpfe geprüft. Echte macOS-Dialoge, Neustart und Fernsteuerung stehen aus.');
 }else{
  await question('Klicke beim Mikrofon „Freigabe anfragen“ und lehne die macOS-Frage ab. Kehre zum Berechtigungsfenster zurück');
  await observe('denied',state=>state.microphone.state==='denied' && state.microphone.available);
  await question('Schließe das Fenster und öffne in der App das Menü „Berechtigungen …“');
  await setupWindow();
  await observe('reopened',state=>state.microphone.state==='denied');
  await question('Erlaube alle vier Freigaben in den Systemeinstellungen und beende die App vollständig');
  await until(()=> app.exitCode!==null || app.signalCode!==null,'Die erste App-Instanz ist noch aktiv.');
  app=start();
  await question('Öffne nach dem Neustart erneut „Berechtigungen …“');
  await setupWindow();
  await observe('restarted',state=>keys.every(key=>state[key].state==='granted'&&!state[key].available));
  await question('Schließe das Berechtigungsfenster. Verbinde beide Test-Macs in einem isolierten Staging-Raum, frage am Lehrer-Mac die Steuerung an und erlaube sie am Schüler-Mac');
  const binary=join(directory,'target-log');
  const targetLog=join(directory,'target-input.log');
  execFileSync('swiftc',['-o',binary,new URL('target-log.swift',import.meta.url).pathname]);
  target=spawn(binary,[targetLog],{stdio:'ignore'});
  await until(async()=> (await readFile(targetLog,'utf8').catch(()=> '')).includes(' ready '),'Das Eingabefenster ist nicht gestartet.');
  await question('Klicke nur vom Lehrer-Mac aus in die farbige Testfläche und tippe qaok. Am Schüler-Mac die Testfläche nicht bedienen');
  const log = await readFile(targetLog,'utf8');
  const typed = [...log.matchAll(/ keydown \d+ chars=(\S+) mods=0$/gm)].map(match=>match[1]).join('');
  assert.match(log,/ down Left /,'Der Schüler-Mac hat keinen Mausklick empfangen.');
  assert(typed.includes('qaok'),'Der Schüler-Mac hat die Testfolge nicht empfangen.');
  results.remoteInput='mouse and keyboard received';
  await save();
 }
}finally{
 target?.kill();
 terminal?.close();
 socket?.close();
 if(app?.pid && app.exitCode===null && app.signalCode===null)app.kill();
}
