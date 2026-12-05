const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'progress.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var g=Adaptive.topicGraph();
ok(Validate.run().length===0,'validate clean');
// ---- граф ----
ok(Object.keys(g.needs).length===DATA.topics.length,'node per topic');
ok(g.needs['pct-of-num'].join()==='pct-share','pct-of-num needs pct-share (module chain)');
ok(g.needs['money-inflation'].slice().sort().join()==='pct-chain,pct-change','money-inflation needs pct-change,pct-chain (cross links only: first of module)');
ok(g.needs['money-compare'].slice().sort().join()==='money-effrate,money-loans','money-compare needs loans (chain) + effrate (link)');
ok(g.needs['excel-basics'].join()==='pct-of-num','excel-basics needs pct-of-num');
ok(g.needs['think-biases'].slice().sort().join()==='think-discount,think-ev','think-biases: chain + link');
ok(DATA.topics.filter(function(t){return t.kind==='logic'}).every(function(t){return !g.needs[t.id].length&&!g.unlocks[t.id].length}),'logic topics are isolated');
ok(g.unlocks['pct-of-num'].indexOf('money-tax')>=0&&g.unlocks['pct-of-num'].indexOf('pct-change')>=0,'unlocks mirror needs');
var sym=true; Object.keys(g.needs).forEach(function(to){g.needs[to].forEach(function(f){ if(g.unlocks[f].indexOf(to)<0) sym=false })}); ok(sym,'needs/unlocks symmetric');
var money=DATA.topics.filter(function(t){return t.kind==='money'}); var rootsN=money.filter(function(t){return !g.needs[t.id].length}).map(function(t){return t.id});
ok(rootsN.join()==='pct-share','only pct-share is a root among money topics ('+rootsN+')');
var leaves=money.filter(function(t){return !g.unlocks[t.id].length}).map(function(t){return t.id}); console.log('   leaves:',leaves.join(', '));
// ---- валидатор ловит ошибки ----
var saved=DATA.topicLinks.slice();
DATA.topicLinks=saved.concat([['nope','pct-share']]); ok(Validate.run().some(function(p){return /Карта знаний/.test(p)&&/nope/.test(p)}),'unknown topic caught');
DATA.topicLinks=saved.concat([['pct-share','pct-share']]); ok(Validate.run().some(function(p){return /сама с собой/.test(p)}),'self link caught');
DATA.topicLinks=saved.concat([saved[0]]); ok(Validate.run().some(function(p){return /повторяется/.test(p)}),'duplicate caught');
DATA.topicLinks=saved.concat([['pct-share']]); ok(Validate.run().some(function(p){return /нужна пара/.test(p)}),'malformed caught');
DATA.topicLinks=saved.concat([['think-biases','pct-of-num']]); var pr=Validate.run(); ok(pr.some(function(p){return /цикл зависимостей/.test(p)}),'cycle caught: '+(pr.filter(function(p){return /цикл/.test(p)})[0]||'').slice(0,140));
DATA.topicLinks=saved; ok(Validate.run().length===0,'validate clean again');
// ---- узлы ----
var T=function(id){return Adaptive.topic(id)};
ok(Adaptive.topicNode(T('pct-share')).key==='new','fresh: first topic is new');
ok(Adaptive.topicNode(T('pct-of-num')).key==='locked','fresh: second lesson locked');
ok(Adaptive.topicNode(T('money-inflation')).key==='locked','block 2 locked');
ok(Adaptive.topicNode(T('logic-series')).key==='new','logic never locked');
var ex=DATA.exercises.filter(function(e){return e.topic==='pct-share'&&e.type==='number'})[0];
Store.completeLesson('percent-1',100,true); ok(Adaptive.topicNode(T('pct-of-num')).key==='new','after lesson 1 passed: next unlocked, new');
Store.recordAnswer({exId:ex.id,topicId:'pct-share',correct:false,q:'q'}); Store.recordAnswer({exId:ex.id,topicId:'pct-share',correct:false,q:'q'}); Store.recordAnswer({exId:ex.id,topicId:'pct-share',correct:false,q:'q'});
var n=Adaptive.topicNode(T('pct-share')); ok(n.key==='weak'&&n.nb===1&&n.attempts===3,'weak, 1 notebook entry, 3 attempts ('+n.key+','+n.nb+','+n.attempts+')');
ok(n.due===false,'not due the same day');
// ---- слабое звено ----
var k=Adaptive.keystone(); ok(k&&k.topic.id==='pct-share'&&k.count===g.unlocks['pct-share'].length&&k.count>=Rules.map.keystoneMinUnlocks,'keystone = pct-share ('+(k&&k.count)+' dependents)');
Store.reset(); ok(Adaptive.keystone()===null,'no weak topics -> no keystone');
// слабая тема-«лист» не считается
Store.completeLesson('percent-1',100,true); var tt=DATA.exercises.filter(function(e){return e.topic==='logic-series'})[0]||DATA.logic.filter(function(e){return e.topic==='logic-series'})[0];
Store.recordAnswer({exId:tt.id,topicId:'logic-series',correct:false}); Store.recordAnswer({exId:tt.id,topicId:'logic-series',correct:false}); Store.recordAnswer({exId:tt.id,topicId:'logic-series',correct:false});
ok(Adaptive.topicStatus('logic-series')==='weak'&&Adaptive.keystone()===null,'weak topic with no dependents is not a keystone');
`,ctx);
