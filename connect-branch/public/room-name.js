export function normalizeRoomName(value,{optional=false}={}){
 if((value===undefined||value==='')&&optional)return null;
 if(typeof value!=='string')throw Error('Bitte einen Raumnamen eingeben.');
 const name=value.trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(name)||/^[a-f0-9]{24}$/.test(name))throw Error('Raumname: 3 bis 64 Buchstaben a–z, Zahlen oder Bindestriche; am Anfang und Ende ein Buchstabe oder eine Zahl.');
 return name;
}
