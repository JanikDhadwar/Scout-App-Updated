import { useCallback, useEffect, useState } from 'react';
import { deviceStatus, disableDevice, enableDevice, pushSupport } from './push-device.js';

export function ReminderInbox({ api, workspace, navigate }) {
  const [items,setItems]=useState([]);
  const load=useCallback(async()=>{if(document.hidden)return;try{setItems(await api('GET',`/notifications?team_id=${encodeURIComponent(workspace.id)}`));}catch{/* No false delivery claims while offline. */}},[api,workspace.id]);
  useEffect(()=>{Promise.resolve().then(load);const timer=setInterval(load,30000);window.addEventListener('online',load);return()=>{clearInterval(timer);window.removeEventListener('online',load);};},[load]);
  const unread=items.filter(n=>!n.read);
  if(!items.length)return null;
  return <details className="a-panel a-disclosure" aria-label="Notifications"><summary className="a-notification-summary">Notifications {unread.length>0&&<span className="a-notification-dot">· {unread.length} unread</span>}</summary><div className="a-notification-list">{items.map(item=><article className="a-duty" key={item.id}><div><strong>{item.title}</strong><p>{item.text}</p></div><button className="a-button" onClick={async()=>{try{await api('POST',`/notifications/${item.id}/read`,{});await load();}catch{/* Navigation still works offline. */}navigate(item.route);}}>{item.kind==='news'?'Read update':'Review task'}</button></article>)}</div><a href="#/reminders">Notification settings</a></details>;
}

export function AlertPrompt({ api, workspace, user }) {
  const key=`argus-alert-prompt:${user.id}:${workspace.id}`;
  const [show,setShow]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const support=pushSupport();
  useEffect(()=>{
    let active=true;
    (async()=>{
      // Checking also repairs alerts this account already turned on here.
      const status=support==='ready'?await deviceStatus({api,userId:user.id,teamId:workspace.id}):null;
      let dismissed=false;try{dismissed=localStorage.getItem(key)==='true';}catch{/* Ask again next time. */}
      if(active)setShow(!dismissed&&(support==='needs-install'||(support==='ready'&&!status.id)));
    })().catch(()=>{/* Offline: ask when alerts can actually be turned on. */});
    return()=>{active=false;};
  },[api,key,support,user.id,workspace.id]);
  function dismiss(){setShow(false);try{localStorage.setItem(key,'true');}catch{/* Hidden until reload. */}}
  async function enable(){setBusy(true);setMessage('');try{await enableDevice({api,userId:user.id,teamId:workspace.id});dismiss();}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  if(!show)return null;
  return <section className="a-panel a-alert-prompt" aria-label="Turn on alerts"><div><h2>Get alerts for your matches</h2><p>{support==='needs-install'?'On iPhone and iPad, tap Share, then Add to Home Screen. Open Argus from there to turn on alerts.':'Argus can tell you on this device when your match is close or your teams change.'}</p>{message&&<p role="alert">{message}</p>}</div><div className="a-row">{support==='ready'&&<button className="a-button a-primary" disabled={busy} onClick={enable}>{busy?'Turning on…':'Turn on alerts'}</button>}<button className="a-button" disabled={busy} onClick={dismiss}>Not now</button></div></section>;
}

const supportText={
  'needs-install':'On iPhone and iPad, tap Share, then Add to Home Screen. Open Argus from there and return to this page.',
  blocked:'Alerts are blocked for Argus on this device. Allow notifications for this site in your browser or phone settings, then reload.',
  unsupported:'This browser cannot receive alerts. Notifications still appear inside Argus.',
};
const options=[
  ['match_reminders','A match you are scouting, about five minutes before it starts'],
  ['assignment_reminders','Your teams or matches changed'],
  ['news_reminders','New team news'],
  ['pit_reminders','Unfinished pit scouting, once a day'],
];
export default function ReminderSettings({api,workspace,user}){
  const [device,setDevice]=useState(null),[preferences,setPreferences]=useState({available:true,match_reminders:true,assignment_reminders:true,news_reminders:true,pit_reminders:true}),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const support=pushSupport(),teamId=workspace.id,userId=user.id;
  const load=useCallback(async()=>{await Promise.all([deviceStatus({api,userId,teamId}).then(setDevice),api('GET',`/preferences?team_id=${encodeURIComponent(teamId)}`).then(prefs=>setPreferences(current=>({...current,...prefs})))]).catch(e=>setMessage(e.message));},[api,userId,teamId]);
  useEffect(()=>{Promise.resolve().then(load);},[load]);
  async function run(action,done){setBusy(true);setMessage('');try{await action();setMessage(done);}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  const enable=()=>run(async()=>{await enableDevice({api,userId,teamId});setDevice(await deviceStatus({api,userId,teamId}));},'Alerts are on for this device. Send a test to check that it arrives.');
  const disable=()=>run(async()=>{await disableDevice({api,teamId,id:device.id});setDevice(await deviceStatus({api,userId,teamId}));},'Alerts are off for this device.');
  const test=()=>run(()=>api('POST','/push/test',{team_id:teamId,id:device.id}),'Test sent. If nothing appears within a minute, check that notifications are allowed and Do Not Disturb is off.');
  const save=e=>{e.preventDefault();run(async()=>{const chosen=Object.fromEntries(['available',...options.map(([key])=>key)].map(key=>[key,preferences[key]]));setPreferences(await api('PATCH','/preferences',{team_id:teamId,...chosen,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone}));},'Preferences saved.');};
  const check=(key,label)=><label className="a-check-row" key={key}><input type="checkbox" checked={preferences[key]} onChange={e=>setPreferences(p=>({...p,[key]:e.target.checked}))}/>{label}</label>;
  return <div className="a-stack"><header><h1>Notifications and availability</h1><p className="a-muted">Alerts reach this device even when Argus is closed. Everything also appears inside Argus.</p></header>
    <section className="a-panel a-stack"><h2>Alerts on this device</h2>
      {support!=='ready'?<p>{supportText[support]}</p>:<><p>{!device?'Checking this device…':device.id?'On for this device.':'Off for this device.'}{device?.others>0&&` Also on for ${device.others} other ${device.others===1?'device':'devices'}.`}</p>
      <div className="a-row">{device?.id?<><button className="a-button a-primary" disabled={busy} onClick={test}>Send a test alert</button><button className="a-button" disabled={busy} onClick={disable}>Turn off on this device</button></>:<button className="a-button a-primary" disabled={busy||!device} onClick={enable}>Turn on alerts</button>}</div></>}
      <p className="a-muted">Team numbers and names never appear on your lock screen.</p>
    </section>
    <form className="a-panel a-stack" onSubmit={save}><h2>What to alert you about</h2>{options.map(([key,label])=>check(key,label))}<p className="a-muted">Handoff requests always alert you right away. Other alerts wait between 10 PM and 7 AM.</p><h2>Availability</h2>{check('available','Available to accept coverage')}<button className="a-button" disabled={busy}>Save preferences</button></form>
    {message&&<p role="status" className="a-help">{message}</p>}</div>;
}
