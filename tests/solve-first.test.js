const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
ok(Store.settings().solveFirst===true,'default on');
Store.setSetting('solveFirst',false); var exp=Store.exportJSON(); Store.reset(); ok(Store.settings().solveFirst===true,'reset -> default on');
Store.importJSON(exp); ok(Store.settings().solveFirst===false,'import keeps off');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{},settings:{trainingMinutes:45}})); ok(Store.settings().solveFirst===true,'old save -> on');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{},settings:{solveFirst:'yes'}})); ok(Store.settings().solveFirst===true,'garbage value ignored');
ok(Validate.run().length===0,'validate');
`,ctx);
