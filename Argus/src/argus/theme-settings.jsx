import {useEffect,useState} from 'react';
import {ACCENTS,MODES,readTheme,saveTheme,watchTheme} from './theme.js';

function Choice({name,legend,options,value,onChange}){
 return <fieldset className="a-theme-options"><legend>{legend}</legend>{options.map(([key,label])=><label key={key} className="a-theme-option"><input type="radio" name={name} value={key} checked={value===key} onChange={()=>onChange(key)}/><span className={`a-swatch a-swatch-${key}`} aria-hidden="true"/>{label}</label>)}</fieldset>;
}

export default function ThemeSettings(){
 const [theme,setTheme]=useState(readTheme),[kept,setKept]=useState(true);
 useEffect(()=>watchTheme(setTheme),[]);
 const choose=change=>{const next={...theme,...change};setTheme(next);setKept(saveTheme(next));};
 return <section className="a-panel a-stack" aria-labelledby="theme-heading"><h2 id="theme-heading">Theme</h2>
  <Choice name="theme-mode" legend="Background" options={MODES} value={theme.mode} onChange={mode=>choose({mode})}/>
  <Choice name="theme-accent" legend="Buttons and links" options={ACCENTS} value={theme.accent} onChange={accent=>choose({accent})}/>
  <p className="a-muted a-small">Saved on this device only. Red and blue alliance colors stay the same with every button color.</p>
  {!kept&&<p className="a-danger" role="alert">This browser blocked saving, so the theme resets when you reload.</p>}
 </section>;
}
