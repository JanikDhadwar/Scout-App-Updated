// The look is saved per browser, not per account: it works offline and on the
// sign-in screen, and a shared tablet keeps its look when scouts swap.
export const THEME_KEY='argus:theme';
export const DEFAULT_THEME={mode:'dark',accent:'red'};
export const MODES=[['dark','Dark'],['light','Light'],['black','Black'],['device','Match this device']];
// No blue: a blue button beside a blue alliance would be easy to misread.
export const ACCENTS=[['red','Red'],['orange','Orange'],['green','Green'],['purple','Purple']];
const BAR={dark:'#0b1018',light:'#f3f5f9',black:'#000000'};
const lightQuery='(prefers-color-scheme: light)';
const known=(list,value)=>list.some(([key])=>key===value);

export function parseTheme(saved){
 const [mode,accent,...rest]=String(saved||'').split(':');
 return !rest.length&&known(MODES,mode)&&known(ACCENTS,accent)?{mode,accent}:DEFAULT_THEME;
}
export function readTheme(){try{return parseTheme(localStorage.getItem(THEME_KEY));}catch{return DEFAULT_THEME;}}
export function applyTheme({mode,accent}){
 const shown=mode==='device'?(window.matchMedia(lightQuery).matches?'light':'dark'):mode;
 const root=document.documentElement;root.dataset.theme=shown;root.dataset.accent=accent;
 const bar=document.querySelector('meta[name="theme-color"]');if(bar)bar.content=BAR[shown];
}
// Returns false when this browser will not keep the choice after a reload.
export function saveTheme(theme){
 applyTheme(theme);
 try{localStorage.setItem(THEME_KEY,`${theme.mode}:${theme.accent}`);return true;}catch{return false;}
}
// Follow the device setting and choices made in another tab. Reads the saved theme
// each time, so it needs no copy of the current choice.
export function watchTheme(listener){
 const update=()=>{const theme=readTheme();applyTheme(theme);listener?.(theme);};
 const device=()=>{if(readTheme().mode==='device')update();};
 const stored=event=>{if(event.key===THEME_KEY||event.key===null)update();};
 const media=window.matchMedia(lightQuery);media.addEventListener('change',device);window.addEventListener('storage',stored);
 return()=>{media.removeEventListener('change',device);window.removeEventListener('storage',stored);};
}
