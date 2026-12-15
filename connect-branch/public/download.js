const downloadKinds={
 mac:{arch:'universal',extensions:['dmg','pkg'],label:'Mac'},
 windows:{arch:'x64',extensions:['exe'],label:'Windows'},
 android:{arch:'universal',extensions:['apk'],label:'Android'}
};
export function androidDownloadMetadata(value){
 if(!Number.isInteger(value?.versionCode)||value.versionCode<1||value.versionCode>2100000000||
    !/^[a-f0-9]{64}$/i.test(value.certificateSha256??''))return null;
 return{versionCode:value.versionCode,certificateSha256:value.certificateSha256.toLowerCase()};
}
export function releaseDownload(manifest,kind,origin){
 const release=manifest?.downloads?.[kind],version=release?.version??manifest?.version;
 const format=Object.hasOwn(downloadKinds,kind)?downloadKinds[kind]:null;
 if(!format||!release||!/^\d+\.\d+\.\d+$/.test(version??'')||release.arch!==format.arch||
    !format.extensions.some(extension=>release.file==='8020-Connect-'+version+'-'+release.arch+'.'+extension)||
    !Number.isSafeInteger(release.bytes)||release.bytes<1||!/^[a-f0-9]{128}$/i.test(release.sha512??''))return null;
 const signing=kind==='android'?androidDownloadMetadata(release):{};
 if(!signing)return null;
 return {url:new URL('/releases/stable/'+release.file,origin).href,version,bytes:release.bytes,...signing};
}
export async function mountDownloads({document,location,fetcher=fetch}){
 const status=document.getElementById('download-status');
 const releaseOrigin=['https://www.8020musicschool.com','https://8020musicschool.com'].includes(location.origin)?'https://connect.8020musicschool.com':location.origin;
 try{
  const response=await fetcher(new URL('/releases/stable/downloads.json',releaseOrigin).href,{cache:'no-store'});
  if(!response.ok)throw Error('unavailable');
  const manifest=await response.json(),versions=[];
  for(const [kind,format] of Object.entries(downloadKinds)){
   const button=document.getElementById('download-'+kind),release=releaseDownload(manifest,kind,releaseOrigin);
   if(!button||!release)continue;
   button.href=release.url;
   button.setAttribute('aria-disabled','false');
   button.setAttribute('download','');
   button.title='Version '+release.version;
   button.hidden=false;
   versions.push({label:format.label,version:release.version});
  }
  status.textContent=versions.length?(new Set(versions.map(item=>item.version)).size===1?
   'Version '+versions[0].version:versions.map(item=>item.label+' '+item.version).join(' · ')):'Download wird vorbereitet.';
 }catch{status.textContent='Download wird vorbereitet.';}
}
if(typeof document!=='undefined')void mountDownloads({document,location});
