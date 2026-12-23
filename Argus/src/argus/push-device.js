// Which account last chose alerts on this device. Only that account is repaired
// automatically; another account on a shared device must opt in itself.
const OWNER_KEY='argus-push-owner';
const bytes=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4)),char=>char.charCodeAt(0));
const remembered={
 get(){try{return localStorage.getItem(OWNER_KEY);}catch{return null;}},
 set(value){try{if(value)localStorage.setItem(OWNER_KEY,value);else localStorage.removeItem(OWNER_KEY);}catch{/* Alerts still work; automatic repair does not. */}},
};
const owner=(userId,teamId)=>`${userId}:${teamId}`;

export function pushSupport(){
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const installed=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone===true;
 if('serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window)return Notification.permission==='denied'?'blocked':'ready';
 return ios&&!installed?'needs-install':'unsupported';
}
export async function subscriptionId(endpoint){
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(endpoint));
 return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}
export function sameKey(current,expected){
 if(!current)return true;
 const a=new Uint8Array(current),b=bytes(expected);
 return a.length===b.length&&a.every((byte,i)=>byte===b[i]);
}
async function readyRegistration(){
 let timer;const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Argus is still getting this device ready. Stay online, reload Argus and try again.')),10000);});
 try{return await Promise.race([navigator.serviceWorker.ready,timeout]);}finally{clearTimeout(timer);}
}
async function connect({api,userId,teamId,publicKey}){
 const registration=await readyRegistration();
 let subscription=await registration.pushManager.getSubscription();
 // A subscription made for another server key can never receive our alerts.
 if(subscription&&!sameKey(subscription.options?.applicationServerKey,publicKey)){await subscription.unsubscribe();subscription=null;}
 subscription=subscription||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(publicKey)});
 const {id}=await api('POST','/push/subscribe',{team_id:teamId,subscription:subscription.toJSON()});
 // Quiet hours and match times follow this device's clock.
 await api('PATCH','/preferences',{team_id:teamId,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone});
 remembered.set(owner(userId,teamId));
 return id;
}
export async function enableDevice({api,userId,teamId}){
 // iPhones only show the permission question directly after a tap, so ask first.
 if(await Notification.requestPermission()!=='granted')throw Error('Alerts were not allowed. You can allow them in your browser or phone settings.');
 const status=await api('GET',`/push/status?team_id=${encodeURIComponent(teamId)}`);
 return connect({api,userId,teamId,publicKey:status.public_key});
}
export async function deviceStatus({api,userId,teamId}){
 const status=await api('GET',`/push/status?team_id=${encodeURIComponent(teamId)}`),support=pushSupport();
 const result={id:null,others:status.subscriptions.length};
 if(support!=='ready'||Notification.permission!=='granted')return result;
 const registration=await navigator.serviceWorker.getRegistration(),subscription=await registration?.pushManager.getSubscription();
 const id=subscription?await subscriptionId(subscription.endpoint):null;
 const registered=id&&status.subscriptions.some(item=>item.id===id)&&sameKey(subscription.options?.applicationServerKey,status.public_key);
 if(registered)return {id,others:status.subscriptions.length-1};
 // The browser renewed the subscription, or the server lost it: restore this account's own choice.
 if(registration?.active&&remembered.get()===owner(userId,teamId)){
  try{return {id:await connect({api,userId,teamId,publicKey:status.public_key}),others:status.subscriptions.filter(item=>item.id!==id).length};}catch{/* Show alerts as off; the person can turn them on again. */}
 }
 return result;
}
export async function disableDevice({api,teamId,id}){
 remembered.set(null);
 await api('POST','/push/unsubscribe',{team_id:teamId,id});
 const registration=await navigator.serviceWorker.getRegistration(),subscription=await registration?.pushManager.getSubscription();
 await subscription?.unsubscribe();
}
