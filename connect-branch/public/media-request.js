// A browser permission prompt has no cancellation API. Bound our wait and stop
// a stream that arrives after it expired; it must never activate an old request.
export async function requestMediaStream(request,{milliseconds=30000,schedule=(fn,delay)=>setTimeout(fn,delay),cancel=id=>clearTimeout(id),release=stream=>{for(const track of stream.getTracks())track.stop();}}={}){
 let expired=false,timer;
 const pending=Promise.resolve().then(request).then(stream=>{if(expired){release(stream);throw Error('Die frühere Geräteanfrage ist bereits abgelaufen.');}return stream;});
 try{return await Promise.race([pending,new Promise((_,reject)=>{timer=schedule(()=>{expired=true;reject(Error('Noch keine Mikrofonfreigabe erhalten. Bitte den Browser- oder Systemdialog und die Gerätefreigabe prüfen und erneut versuchen. Eine später eintreffende Freigabe wird von dieser alten Anfrage nicht mehr als Audioquelle übernommen.'));},milliseconds);})]);}
 finally{cancel(timer);}
}
