import {useMemo,useState} from 'react';
import qrcode from 'qrcode-generator';
import {joinLink} from './join-invite.js';
import './team-invite.css';

const quietZone=4;
function encode(text){
  const code=qrcode(0,'M');code.addData(text);code.make();
  const count=code.getModuleCount();let path='';
  for(let row=0;row<count;row++)for(let column=0;column<count;column++)if(code.isDark(row,column))path+=`M${column+quietZone} ${row+quietZone}h1v1h-1z`;
  return {path,size:count+quietZone*2};
}

function downloadImage({path,size},number){
  const scale=Math.ceil(1024/size),canvas=document.createElement('canvas');
  canvas.width=canvas.height=size*scale;
  const context=canvas.getContext('2d');
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
  context.scale(scale,scale);context.fillStyle='#000';context.fill(new Path2D(path));
  const link=document.createElement('a');
  link.href=canvas.toDataURL('image/png');link.download=`argus-join-team-${number}.png`;link.click();
}

export default function TeamInvite({workspace}){
  const [message,setMessage]=useState('');
  const link=joinLink(window.location.origin,workspace.number,workspace.password);
  const image=useMemo(()=>encode(link),[link]);
  const local=['localhost','127.0.0.1','[::1]'].includes(window.location.hostname);
  async function copy(){
    try{await navigator.clipboard.writeText(link);setMessage('Join link copied.');}
    catch{setMessage('Could not copy. Select the join link below and copy it.');}
  }
  async function share(){
    try{await navigator.share({title:`Join team ${workspace.number} on Argus`,url:link});}
    catch(error){if(error.name!=='AbortError')setMessage('Could not open sharing. Copy the join link instead.');}
  }
  return <section className="a-invite" aria-labelledby="team-invite-heading">
    <h2 id="team-invite-heading">Invite scouts</h2>
    <p className="a-muted">Scouts scan this with their phone camera, then create an account or sign in. They join team {workspace.number} as Scouters.</p>
    <svg className="a-invite-code" viewBox={`0 0 ${image.size} ${image.size}`} role="img" aria-label={`QR code to join team ${workspace.number}`} shapeRendering="crispEdges"><rect width={image.size} height={image.size} fill="#fff"/><path d={image.path} fill="#000"/></svg>
    {local&&<p className="a-danger">This page is open on a local address, so other phones cannot use this code. Open Argus at its public address first.</p>}
    <div className="a-invite-actions">
      <button type="button" className="a-button" onClick={copy}>Copy join link</button>
      {typeof navigator.share==='function'&&<button type="button" className="a-button" onClick={share}>Share</button>}
      <button type="button" className="a-button" onClick={()=>downloadImage(image,workspace.number)}>Download QR code</button>
    </div>
    {message&&<p role="status">{message}</p>}
    <label>Join link<input className="a-input" readOnly value={link} onFocus={event=>event.target.select()}/></label>
    <p className="a-muted a-small">Anyone with this QR code or link can join your team. Replacing the team join code in Settings stops old copies from working.</p>
  </section>;
}
