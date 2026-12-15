// Explicit bug reports keep their own bounded technical context, independently
// of the rotating ordinary timeline. No automatic removal of reported bugs.
export class BugArchive {
 constructor({indexedDB=globalThis.indexedDB,name='8020-bug-reports-v1'}={}){Object.assign(this,{indexedDB,name});this.opening=null;}
 open(){return this.opening??=new Promise((resolve,reject)=>{if(!this.indexedDB){reject(Error('Prüfberichtspeicher nicht verfügbar.'));return;}const request=this.indexedDB.open(this.name,1);request.onupgradeneeded=()=>request.result.createObjectStore('reports',{keyPath:'id'});request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);request.onblocked=()=>reject(Error('Prüfberichtspeicher blockiert.'));});}
 async save(value){const db=await this.open();await new Promise((resolve,reject)=>{const tx=db.transaction('reports','readwrite');tx.objectStore('reports').put(structuredClone(value));tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error??Error('Prüfbericht nicht gespeichert.'));tx.onerror=()=>reject(tx.error);});}
 async list(){const db=await this.open();return new Promise((resolve,reject)=>{const request=db.transaction('reports','readonly').objectStore('reports').getAll();request.onsuccess=()=>resolve(request.result.sort((a,b)=>a.startedAt-b.startedAt||a.atMs-b.atMs));request.onerror=()=>reject(request.error);});}
}
