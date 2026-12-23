// The team number and code travel in the URL fragment, which browsers never
// send to the server, so join codes stay out of request and proxy logs.
const storageKey='argus.joinInvite.v1';
let pending=null;

export function joinLink(origin,number,code){
  return `${origin}/#/join?${new URLSearchParams({team:String(number),code})}`;
}

// null: not a join link. {invalid:true}: a join link that is cut off or damaged.
export function parseJoinHash(hash){
  const [path,query='']=String(hash||'').split('?');
  if(path!=='#/join')return null;
  const params=new URLSearchParams(query),team=(params.get('team')||'').trim(),code=(params.get('code')||'').trim();
  return /^\d{1,6}$/.test(team)&&code&&code.length<=128?{team,code}:{invalid:true};
}

// Moves an invite from the address bar to this tab's storage, so it survives
// sign-up and reloads without leaving the code in the visible URL.
export function captureInvite(){
  const invite=parseJoinHash(window.location.hash);
  if(!invite){
    if(pending)return pending;
    try{const saved=JSON.parse(sessionStorage.getItem(storageKey)||'null');if(saved?.team&&saved?.code)pending=saved;}catch{ /* Private browsing can disable storage. */ }
    return pending;
  }
  pending=invite;
  try{if(invite.invalid)sessionStorage.removeItem(storageKey);else sessionStorage.setItem(storageKey,JSON.stringify(invite));}catch{ /* The invite still works until this page closes. */ }
  window.history.replaceState(window.history.state,'','#/signup');
  return pending;
}

export function clearInvite(){
  pending=null;
  try{sessionStorage.removeItem(storageKey);}catch{ /* Nothing was stored. */ }
}
