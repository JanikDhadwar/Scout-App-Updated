import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {ACCENTS,DEFAULT_THEME,MODES,THEME_KEY,applyTheme,parseTheme,readTheme} from './theme.js';

const css=fs.readFileSync(new URL('./themes.css',import.meta.url),'utf8');
const boot=fs.readFileSync(new URL('../../public/theme-boot.js',import.meta.url),'utf8');
function browser(saved,light){
 const meta={content:''},documentElement={dataset:{}};
 return {meta,documentElement,document:{documentElement,querySelector:()=>meta},localStorage:{getItem:key=>{assert.equal(key,THEME_KEY);if(saved instanceof Error)throw saved;return saved;}},window:{matchMedia:()=>({matches:light})}};
}

test('unknown or damaged saved themes fall back to the default look',()=>{
 for(const saved of [null,'','dark','light:blue','neon:red','light:green:x','constructor:red'])assert.deepEqual(parseTheme(saved),DEFAULT_THEME);
 assert.deepEqual(parseTheme('light:green'),{mode:'light',accent:'green'});
});

test('the script that runs before first paint agrees with the app for every theme',()=>{
 const cases=[null,'light:blue','light:green:x',new Error('blocked'),...MODES.flatMap(([mode])=>ACCENTS.map(([accent])=>`${mode}:${accent}`))];
 for(const saved of cases)for(const light of [true,false]){
  const early=browser(saved,light);vm.runInNewContext(boot,early);
  const app=browser(saved,light),previous=['document','window','localStorage'].map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]);
  try{for(const [key] of previous)Object.defineProperty(globalThis,key,{value:app[key],configurable:true,writable:true});applyTheme(readTheme());}
  finally{for(const [key,descriptor] of previous){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else delete globalThis[key];}}
  assert.deepEqual({...early.documentElement.dataset},app.documentElement.dataset,String(saved));assert.equal(early.meta.content,app.meta.content);
 }
});

const block=selector=>{const start=css.indexOf(`\n${selector}{`);assert.ok(start>=0,selector);return Object.fromEntries([...css.slice(start,css.indexOf('}',start)).matchAll(/--a-([\w-]+):(#[\da-f]+)/g)].map(m=>[m[1],m[2]]));};
const luminance=hex=>{const full=hex.length===4?[...hex.slice(1)].map(c=>c+c).join(''):hex.slice(1);const [r,g,b]=[0,2,4].map(i=>parseInt(full.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
const contrast=(a,b)=>{const [x,y]=[luminance(a),luminance(b)].sort((m,n)=>n-m);return(x+.05)/(y+.05);};
const themes=['dark','light','black'].flatMap(mode=>ACCENTS.map(([accent])=>[mode,accent,{...block(':root'),...(mode==='dark'?{}:block(`:root[data-theme=${mode}]`)),...(accent==='red'?{}:block(`:root[data-accent=${accent}]`)),...(mode==='light'&&accent!=='red'?block(`:root[data-theme=light][data-accent=${accent}]`):{})}]));

test('text stays readable in every theme',()=>{
 const pairs=[...['bg','surface','raised','sidebar','button'].flatMap(back=>['text','muted','dim','accent','danger','good','warn','amber','violet','red','blue'].map(front=>[front,back])),
  ['on-primary','primary'],['on-primary','primary-hover'],['on-tint','tint'],['danger','danger-bg'],['good','good-bg'],['warn','warn-bg'],['amber','warn-bg'],['text','info-bg'],['text','select-bg'],['accent','select-bg'],
  ['red-fg','red-bg'],['blue-fg','blue-bg'],['red-fg','red-soft'],['blue-fg','blue-soft'],['red','red-soft'],['blue','blue-soft']];
 for(const [mode,accent,colors] of themes)for(const [front,back] of pairs){const ratio=contrast(colors[front],colors[back]);assert.ok(ratio>=4.5,`${mode} ${accent}: ${front} on ${back} is ${ratio.toFixed(2)}`);}
});

test('accents never change the alliance colors',()=>{
 for(const [accent] of ACCENTS.slice(1))for(const selector of [`:root[data-accent=${accent}]`,`:root[data-theme=light][data-accent=${accent}]`])assert.deepEqual(Object.keys(block(selector)).filter(name=>/^(red|blue)/.test(name)),[]);
});

test('stylesheets take colors from the theme tokens',()=>{
 for(const file of ['./analyst.css','./analytics-views.css','./coverage-board.css','./mobile-workspace.css','./strategy.css','./upgrade.css','./welcome.css','./workspace.css','../local-ui.css']){
  const text=fs.readFileSync(new URL(file,import.meta.url),'utf8');
  assert.deepEqual(text.match(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b(?=[;\s}!,)])/gi)||[],[],file);
 }
});
