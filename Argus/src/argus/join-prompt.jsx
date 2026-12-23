import {useEffect,useRef,useState} from 'react';
import './team-invite.css';

// Shown to someone already signed in, or when a join link could not be used.
export default function JoinPrompt({invite,user,team,error,onJoin,onDismiss}){
  const heading=useRef(null),[busy,setBusy]=useState(false);
  useEffect(()=>{heading.current?.focus();},[]);
  const member=!invite.invalid&&!!team&&String(team.number)===invite.team;
  async function join(){setBusy(true);try{await onJoin();}finally{setBusy(false);}}
  const title=invite.invalid?'This join link is incomplete':member?`You are already in team ${invite.team}`:`Join team ${invite.team}?`;
  return <div className="auth-layout"><section className="auth-form-area" aria-label="Team invitation"><div className="auth-form-card">
    <div className="auth-wordmark">Argus</div>
    <h1 tabIndex={-1} ref={heading}>{title}</h1>
    <p className="muted">{invite.invalid?'Scan the QR code again, or ask your team owner for a new link.':member?`Signed in as ${user.username}.`:<>Signed in as {user.username}.{team&&` You will switch from ${team.name}. You stay a member and can switch back in Settings.`}</>}</p>
    {error&&<p role="alert" className="a-danger">{error}</p>}
    <div className="a-join-actions">
      {!invite.invalid&&!member&&<button type="button" className="primary-button" disabled={busy} onClick={join}>{busy?'Joining…':`Join team ${invite.team}`}</button>}
      <button type="button" className="a-button" disabled={busy} onClick={onDismiss}>{member?'Open team':invite.invalid?'Continue to Argus':'Not now'}</button>
    </div>
  </div></section></div>;
}
