const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:k=>0,removeItem:k=>0},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
// 1) юнит-проверки детектора
var E=Exercises.leaksAnswer;
ok(E({type:'number',answer:1080},'1 080 ₽ — итог')===true,'1 080 detected');
ok(E({type:'number',answer:1080},'1080 ₽')===true,'1080 detected');
ok(E({type:'number',answer:1080},'10 800 ₽')===false,'10 800 is not 1080');
ok(E({type:'number',answer:12.5},'равно 12,5%')===true,'12,5 detected');
ok(E({type:'number',answer:12.5},'112,5 и 12,55')===false,'112,5 / 12,55 not 12,5');
ok(E({type:'number',answer:-2000},'EV = −2 000 ₽')===true,'negative answer by abs');
ok(E({type:'number',answer:25},'доля 0,25 → 25%')===true,'25 detected');
ok(E({type:'number',answer:25},'250 и 125')===false,'250/125 not 25');
ok(E({type:'number',answer:4},'умножь на 4')===false,'small integer not checked');
ok(E({type:'choice',answer:25},'25')===false,'choice not checked');
ok(E({type:'number',answer:7875},'7 875 ₽')===true&&E({type:'number',answer:7875},'7 875,5')===false,'7 875 vs 7 875,5');
// 2) никакая выдаваемая подсказка не содержит итог
var leak=0,total=0,onlyOrient=0,full=0;
DATA.exercises.forEach(function(e){ if(e.type!=='number') return; total++; var h=Exercises.hintsFor(e); if(h.slice(1).some(function(x){return E(e,x.t)})) leak++; if(h.length===1) onlyOrient++; else full++; });
ok(leak===0,'static: no hint contains the answer ('+leak+' of '+total+'); only orientation hint: '+onlyOrient);
var gl=0,gt=0,go=0; Object.keys(DATA.generators).forEach(function(t){DATA.generators[t].forEach(function(g){for(var i=0;i<80;i++){var e=Adaptive.makeFromTemplate(t,g); if(e.type!=='number') continue; gt++; var h=Exercises.hintsFor(e); if(h.slice(1).some(function(x){return E(e,x.t)})) gl++; if(h.length===1) go++;}})});
ok(gl===0,'generated: no hint contains the answer ('+gl+' of '+gt+'); only orientation hint: '+go+' ('+Math.round(go/gt*100)+'%)');
`,ctx);
