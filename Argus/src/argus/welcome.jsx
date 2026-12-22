import { useEffect, useRef, useState } from 'react';
import { APP_VERSION } from '../app-version.js';

const examples = [
  {id:'workspace',alt:'Illustrated Argus dashboard showing the next match, labelled red and blue alliances, persistent team responsibilities and upcoming matches.'},
  {id:'scouting',alt:'Illustrated match form showing team 1001 in qualification 12, autonomous and teleoperated counts, and an offline report waiting for server confirmation.'},
  {id:'comparison',alt:'Illustrated comparison of three sample teams showing autonomous and teleoperated medians, linked match counts, coverage and alliance picklist notes.'},
  {id:'pit-display',alt:'Illustrated pit display with the next qualification match and clearly labelled red and blue alliances.'},
];

import './welcome.css';

const tasks = ['Find my match','Scout a match','Compare teams','Open pit display'];
const steps = [
  [0,'task0','Choose Find my match to see your next assignment.'],
  [0,'start','Start a practice report for team 1001 on the red alliance.'],
  [1,'count','Add one piece scored during the autonomous period.'],
  [1,'save','Finish practice to see your count without sending a report.'],
  [1,'task2','Choose Compare teams to review previous matches.'],
  [2,'data','Open the table to check how many matches support each number.'],
  [2,'results','Team 1004 has reports for three of five completed matches.'],
  [2,'task3','Open the pit display to see both alliances on a shared schedule.'],
  [3,'schedule','This schedule shows downloaded matches and may lag behind the field.'],
  [3,'access','Create an account to join or start a team, or log in with an existing account.'],
];
const tourKey='argus.publicTour.v1';
function firstStep(){
  try { return localStorage.getItem(tourKey) ? -1 : 0; }
  catch { return 0; }
}

export default function WelcomeScreen({signedIn=false}){
  const [step,setStep]=useState(()=>signedIn?-1:firstStep());
  const [selected,setSelected]=useState(0);
  const [count,setCount]=useState(0);
  const [finished,setFinished]=useState(false);
  const [expanded,setExpanded]=useState(false);
  const [failed,setFailed]=useState(false);
  const [help,setHelp]=useState(false);
  const [done,setDone]=useState(false);
  const root=useRef(null);
  const main=useRef(null);
  const focusAfter=useRef(null);
  const preview=examples[selected];
  const [,target,hint]=steps[step]||[];
  const active=step>=0;
  function stop(complete=false){
    try { localStorage.setItem(tourKey,'seen'); } catch { /* Private browsing can disable storage. */ }
    setStep(-1);
    setDone(complete);
    focusAfter.current=complete?'access':'task'+selected;
  }
  function go(index){
    if(index===steps.length){stop(true);return;}
    setStep(index);
    setSelected(steps[index][0]);
    setExpanded(index===6||index===7);
    setFinished(index>=4);
    if(index<=2)setCount(0);
    setHelp(false);
    setDone(false);
    setFailed(false);
  }
  function act(id,page=selected){
    if(id===target){go(step+1);return;}
    if(id==='count'&&target==='save')return;
    if(active)stop();
    setSelected(page);
    setFailed(false);
    if(page!==selected)focusAfter.current='panel';
  }
  useEffect(()=>{
    if(help)return;
    const key=target||focusAfter.current;
    focusAfter.current=null;
    if(!key)return;
    const element=root.current.querySelector('[data-guest="'+key+'"]');
    (root.current.querySelector("[data-next]")||element)?.focus({preventScroll:true});
    const region=target?element?.closest('.guided'):element;
    if(region){
      const box=region.getBoundingClientRect();
      if(box.bottom>window.innerHeight||box.top<0)region.scrollIntoView({block:'center'});
    }
  },[target,selected,done,help]);
  function mark(id){
    return {'data-guest':id,'aria-describedby':target===id?'guest-hint':undefined};
  }
  function guide(id,control){
    return <div className={target===id?'guided':'guest-control'}>
      {target===id&&<div className="guest-coach">
        <div><strong>Tour · {step+1} of {steps.length}</strong>
          {step>0&&<button onClick={()=>go(step-1)}>Back</button>}
          <button onClick={()=>stop()}>Skip</button>
        </div>
        <p id="guest-hint" role="status">{hint}</p>
        {['schedule','access','results'].includes(target)&&<button data-next aria-describedby="guest-hint" className="a-button" onClick={()=>go(step+1)}>{target==='access'?'Finish tour':'Next'}</button>}
      </div>}
      {control}
    </div>;
  }
  const accounts=signedIn?<a className="a-button a-primary" href="#/dashboard">Open workspace</a>:<>
    <a className="a-button a-primary" href="#/signup">Create account</a>
    <a className="a-button" href="#/login">Log in</a></>;
  return <div className="argus-public guest" ref={root} onKeyDown={e=>{if(active&&e.key==='Escape')stop();}}>
    <a className="a-skip" href="#welcome-main" onClick={e=>{e.preventDefault();main.current.focus();}}>Skip to content</a>
    <header className="a-public-header">
      <span className="a-public-brand">Argus <span>FRC scouting</span></span>
      <nav aria-label="Account and help"><button className="a-button" aria-expanded={help} aria-controls="guest-help" onClick={()=>setHelp(!help)}>Help</button>{accounts}</nav>
    </header>
    <main id="welcome-main" ref={main} tabIndex={-1}>
      <section hidden={!help} id="guest-help">
        <h2>Getting started</h2>
        {!signedIn&&<button className="a-button" onClick={()=>go(0)}>Replay tour</button>}
        <p>Choose any task to explore on your own. Use Tab and Enter to activate controls or Esc to leave the tour.</p>
        <p>Missing an assignment? Check your event and ask your team admin to assign a team. For pit scouting, open the assigned team and record robot details with your pit form.</p>
        <p>Before going offline, sign in and choose “Sync &amp; prepare device” on each device. Stay signed in with the same browser. Pending reports need server confirmation after reconnecting.</p>
      </section>
      <h1>Practice scouting a match</h1>
      <p>Find your assignment, record what a robot does and compare teams. Try the sample event without an account.</p>
      <div className="guest-grid">
        <nav aria-label="Practice tasks">{tasks.map((label,i)=><div key={label}>{guide('task'+i,
          <button {...mark('task'+i)} className="guest-task" aria-pressed={selected===i} aria-controls="product-preview" onClick={()=>act('task'+i,i)}>
            <span aria-hidden="true">0{i+1}</span>{label}
          </button>)}</div>)}</nav>
        <section id="product-preview" {...mark('panel')} tabIndex={-1} aria-label="Sample event">
          <strong className="a-public-kicker">Sample invitational · Practice only</strong>
          <h2>{['Next assignment','Team 1001 · Red alliance','Previous matches','Pit display'][selected]}</h2>
          {(selected===0||selected===3)&&<>
            {guide('schedule',<div {...mark('schedule')} tabIndex={-1} className="guest-match">
              <strong>Qualification 12</strong>
              <div><b>Red</b>1001&emsp;1002&emsp;1003</div><div><b>Blue</b>1004&emsp;1005&emsp;1006</div>
            </div>)}
            {selected===0?<><p>You’re scouting <strong>team 1001</strong> on the red alliance.</p>
              {guide('start',<button {...mark('start')} className="a-button a-primary" onClick={()=>act('start',1)}>Start practice report</button>)}</>:<p>Downloaded schedule · Check field announcements for changes.</p>}
          </>}
          {selected===1&&<>
            <p>Qualification 12 · Autonomous period</p>
            <p role="status">{finished?'Practice complete · ':''}{count} {count===1?'piece':'pieces'} scored{finished?' · Nothing uploaded':''}</p>
            <div className="guest-buttons">
              {guide('count',<button {...mark('count')} className="a-button" disabled={finished} onClick={()=>{setCount(count+1);act('count');}}>Add one piece</button>)}
              {finished?<button className="a-button" onClick={()=>{setCount(0);setFinished(false);act('reset');}}>Practice again</button>:
              guide('save',<button {...mark('save')} className="a-button a-primary" onClick={()=>{setFinished(true);act('save');}}>Finish practice</button>)}
            </div>
            <p>Practice stays on this page. Your team’s forms can also track driver-controlled scoring and pit observations.</p>
          </>}
          {selected===2&&<>
            <p>Team 1004 leads in driver-controlled scoring with a median of 14 pieces per match.</p>
            {guide('data',<details open={expanded}><summary {...mark("data")} onClick={e=>{e.preventDefault();setExpanded(!expanded);act("data");}}>Read the sample comparison data</summary>{guide('results',<div {...mark('results')} className="a-table-wrap" role="region" aria-label="Sample comparison data" tabIndex={0}><table><caption>Illustrative values only. Coverage uses five completed scheduled matches per team.</caption><thead><tr><th scope="col">Metric</th><th scope="col">1001</th><th scope="col">1004</th><th scope="col">1006</th></tr></thead><tbody><tr><th scope="row">Autonomous pieces, match median</th><td>4</td><td>3</td><td>5</td></tr><tr><th scope="row">Driver-controlled pieces, match median</th><td>12</td><td>14</td><td>9</td></tr><tr><th scope="row">Linked matches</th><td>4</td><td>3</td><td>4</td></tr><tr><th scope="row">Completed-match coverage</th><td>4 / 5</td><td>3 / 5</td><td>4 / 5</td></tr></tbody></table></div>)}</details>)}
            <p>Check the source reports before adding teams to an alliance picklist. Missing matches don’t count as zero.</p>
          </>}
          <details key={preview.id}><summary>View full workspace example</summary>
            {failed?<p role="alert">Preview unavailable. Reconnect and <button className="a-button" onClick={()=>setFailed(false)}>Retry</button></p>:<img src={'/product/'+preview.id+'.svg'} alt={preview.alt} onError={()=>setFailed(true)}/>}
            <a href={'/product/'+preview.id+'.svg'} target="_blank" rel="noopener noreferrer">Open full-size preview</a>
          </details>
        </section>
      </div>
      {guide('access',<section {...mark('access')} tabIndex={-1} className="guest-access">
        <div><h2>{done?'Tour complete. ':' '}Use Argus with your team</h2>
        <p>After signup, join with your team number and team password, or create a workspace and set up your event, forms and assignments.</p></div>
        <div className="guest-buttons">{accounts}</div>
      </section>)}
    </main>
    <footer className="a-public-footer"><span>Argus {APP_VERSION} · Built by Hephaestus, FRC 6390</span><a href="/third-party-notices.txt">Third-party notices</a></footer>
  </div>;
}
