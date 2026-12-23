// Runs before the first paint so a saved light theme never flashes dark. The page's
// security policy blocks inline scripts, so this is its own file. Keep the rules in
// step with src/argus/theme.js; theme.test.js runs both against the same cases.
(function(){
 var saved='';
 try{saved=localStorage.getItem('argus:theme')||'';}catch(e){/* Storage can be blocked. */}
 var match=/^(dark|light|black|device):(red|orange|green|purple)$/.exec(saved)||['','dark','red'];
 var mode=match[1];
 if(mode==='device')mode=window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';
 var root=document.documentElement,color=document.querySelector('meta[name="theme-color"]');
 root.dataset.theme=mode;root.dataset.accent=match[2];
 if(color)color.content={dark:'#0b1018',light:'#f3f5f9',black:'#000000'}[mode];
})();
