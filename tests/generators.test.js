const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..');
const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){} ,createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!s.includes('page-')&&!s.includes('app.js')&&!s.includes('exercises.js')||s.startsWith('data/'));
for(const s of srcs){try{vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s})}catch(e){console.log('ERR',s,e.message)}}
vm.runInContext(`var bad=0;Object.keys(DATA.generators).forEach(function(t){DATA.generators[t].forEach(function(g){for(var i=0;i<500;i++){var e=Adaptive.makeFromTemplate(t,g);var pr=[];Validate.__chk ? 0:0; var q=e.question; if(/NaN|undefined|Infinity/.test(q+e.steps.join()+JSON.stringify(e))){bad++; if(bad<5) console.log("BAD",g.id,q);} if(e.type==="number"&&e.mistake&&e.mistake.value!=null&&Math.abs(e.mistake.value-e.answer)<=e.mistake.tolerance){bad++;console.log("MEQ",g.id)} if(e.type==="choice"&&(e.answer<0||new Set(e.options).size!==e.options.length||e.mistake.option===e.answer)){bad++; if(bad<8)console.log("CH",g.id,JSON.stringify(e.options),e.answer,e.mistake.option)}}})});console.log("stress bad",bad);

var pr=Validate.run(); console.log('problems',pr.length); pr.slice(0,20).forEach(function(p){console.log(' -',p)});
// independent checks: print samples
Object.keys(DATA.generators).forEach(function(t){DATA.generators[t].forEach(function(g){var e=Adaptive.makeFromTemplate(t,g); console.log(g.id,'|',e.question,'=>',e.answer, e.unit||'', '| m:', e.mistake&&e.mistake.value);});});
// pretend lesson percent-1 done, simulate repeated sessions
Store.completeLesson('percent-1',100,true);
for(var s=0;s<3;s++){var ss=Adaptive.buildSession({minutes:45}); var gen=ss.tasks.filter(function(x){return x.generated}).length; console.log('session',s,'tasks',ss.tasks.length,'generated',gen,'min',ss.minutes);
 ss.tasks.forEach(function(x){Store.recordAnswer({exId:x.id,topicId:x.topic,correct:true});});}
`,ctx);
