import test from 'node:test';
import assert from 'node:assert/strict';
import {captureInvite,clearInvite,joinLink,parseJoinHash} from './join-invite.js';

const hashOf=link=>new URL(link).hash;

test('join links round-trip the team and code, including owner-chosen symbols',()=>{
  for(const code of ['A1B2C3D4E5F6','GO TEAM & WIN+1#%'])assert.deepEqual(parseJoinHash(hashOf(joinLink('https://argus.example','6390',code))),{team:'6390',code});
});

test('the join code is only in the fragment, which is not sent to the server',()=>{
  const url=new URL(joinLink('https://argus.example','6390','SECRETCODE'));
  assert.equal(url.pathname+url.search,'/');
});

test('damaged links are reported and other routes are ignored',()=>{
  for(const hash of ['#/join','#/join?team=6390','#/join?code=ABC','#/join?team=abc&code=ABC',`#/join?team=1&code=${'A'.repeat(129)}`])assert.deepEqual(parseJoinHash(hash),{invalid:true});
  for(const hash of ['','#/signup','#/joinery?team=1&code=A','#/dashboard'])assert.equal(parseJoinHash(hash),null);
});

test('an opened invite leaves the address bar and stays pending until cleared',t=>{
  const stored=new Map(),location={hash:'#/join?team=6390&code=ABC'};
  globalThis.window={location,history:{state:null,replaceState(_state,_title,hash){location.hash=hash;}}};
  globalThis.sessionStorage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value),removeItem:key=>stored.delete(key)};
  t.after(()=>{delete globalThis.window;delete globalThis.sessionStorage;});
  assert.deepEqual(captureInvite(),{team:'6390',code:'ABC'});
  assert.equal(location.hash,'#/signup');assert.equal(stored.size,1);
  assert.deepEqual(captureInvite(),{team:'6390',code:'ABC'});
  clearInvite();assert.equal(captureInvite(),null);assert.equal(stored.size,0);
});
