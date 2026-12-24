const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {syncHelp}=require('../scripts/sync-help.cjs');
const bundled=require('./help-content.json');
const canonical=text=>text.replace(/\r\n/g,'\n');
test('offline instruction snapshot matches Markdown sources and every relative topic link resolves',()=>{
  const root=path.resolve(__dirname,'../instructions');
  assert.ok(bundled['contents.md']);
  if(fs.existsSync(root)){
    assert.deepEqual(Object.keys(bundled).sort(),fs.readdirSync(root).filter(n=>n.endsWith('.md')).sort());
    for(const [name,content]of Object.entries(bundled))assert.equal(content,canonical(fs.readFileSync(path.join(root,name),'utf8')),`${name}: update the bundled help snapshot with documentation changes`);
  }
  for(const [name,content]of Object.entries(bundled))for(const link of content.matchAll(/\[[^\]]+\]\(([^)]+)\)/g))assert.ok(bundled[link[1]]||link[1].startsWith('https://')||fs.existsSync(path.join(root,link[1])),`${name}: broken topic link ${link[1]}`);
});

test('a guide edited on its own reaches the bundled help, and translations stay out of it',t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'argus-help-'));
 t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 fs.mkdirSync(path.join(root,'Argus'));
 assert.equal(syncHelp(root),false);
 fs.mkdirSync(path.join(root,'instructions','fr'),{recursive:true});
 fs.writeFileSync(path.join(root,'instructions','setup.md'),'# Setup\r\n');
 fs.writeFileSync(path.join(root,'instructions','fr','setup.md'),'# Installation\n');
 assert.equal(syncHelp(root),true);
 assert.deepEqual(JSON.parse(fs.readFileSync(path.join(root,'Argus','help-content.json'),'utf8')),{'setup.md':'# Setup\n'});
 assert.equal(syncHelp(root),false);
});

test('offline help is canonical LF and verifies both Windows and Linux checkouts',()=>{
 for(const [name,content]of Object.entries(bundled)){
  assert.ok(!content.includes('\r'),`${name}: store portable LF content`);
  assert.equal(canonical(content.replace(/\n/g,'\r\n')),content);
  assert.equal(canonical(content),content);
 }
});
