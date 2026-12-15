// Room-wide permission applies to mobile hosts and guests; desktops keep eight.
export function cameraLimit(mobile,policy){return mobile&&policy?.mobileMultiCamera!==true?1:8;}
export function limitedCameras(preferences,limit){
 const ids=[...new Set([preferences.camera,...(preferences.cameras??[])].filter(Boolean))].slice(0,limit);
 return{...preferences,camera:ids[0]??'',cameras:ids};
}
