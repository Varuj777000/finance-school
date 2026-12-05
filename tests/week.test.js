const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var TODAY=new Date(2026,10,8,12), day=new Date(TODAY.getTime()); Store.now=function(){return new Date(day.getTime())};
function at(daysAgo){ day=new Date(TODAY.getTime()-daysAgo*86400000); }
function rec(t,okk,h,n){ n=(n===undefined?1:n); for(var i=0;i<n;i++) Store.recordAnswer({exId:'x-'+t+'-'+Math.random(),topicId:t,correct:okk,hints:h||0,q:'q'}); }
var A='pct-share', B='pct-of-num', C='pct-change';
// ---- пустая сводка ----
var s0=Adaptive.weekSummary(); ok(s0.cur.answered===0&&!s0.hasPrev&&s0.recs.length===1&&/не было ни одного ответа/.test(s0.recs[0].text),'empty: one recommendation');
ok(s0.cur.perDay.length===7&&s0.from==='2026-11-02'&&s0.to==='2026-11-08'&&s0.prevFrom==='2026-10-26'&&s0.prevTo==='2026-11-01','window boundaries ('+s0.from+'..'+s0.to+' / '+s0.prevFrom+'..'+s0.prevTo+')');
// ---- прошлая неделя (8..14 дней назад): A плохо (1 из 4), B хорошо (4 из 4) ----
at(10); rec(A,true,0,1); rec(A,false,0,3); rec(B,true,0,4); rec(C,true,0,1);
at(9); rec(A,false,0,0);
// ---- эта неделя: A хорошо (4 из 4), B плохо (1 из 4), C только 2 ответа ----
at(3); rec(A,true,0,4); rec(B,true,0,1); rec(B,false,0,3); rec(C,true,0,2);
at(1); rec(A,true,1,1); // верно с подсказкой
at(0); Store.completeLesson('percent-1',100,true);
var s=Adaptive.weekSummary();
ok(s.cur.answered===4+4+2+1&&s.cur.correct===4+1+2+1,'cur totals ('+s.cur.answered+'/'+s.cur.correct+')');
ok(s.prev.answered===1+3+4+1&&s.prev.correct===1+4+1,'prev totals ('+s.prev.answered+'/'+s.prev.correct+')');
ok(s.hasPrev,'hasPrev');
ok(s.cur.active===2&&s.prev.active===1,'active days cur=2 (lesson-only day not counted) prev=1 ('+s.cur.active+','+s.prev.active+')');
ok(s.cur.hinted===1,'hinted counted');
var rowA=s.rows.filter(function(r){return r.topic.id===A})[0];
ok(Math.abs(rowA.acc-(4+0.5)/5)<1e-9,'accuracy A with hint credit ('+rowA.acc+')');
ok(Math.abs(rowA.prevAcc-0.25)<1e-9&&Math.abs(rowA.delta-0.65)<1e-9,'A prev acc 0.25, delta 0.65: '+rowA.delta);
ok(s.up.map(function(r){return r.topic.id}).join()===A,'up = A only ('+s.up.map(function(r){return r.topic.id})+')');
ok(s.down.map(function(r){return r.topic.id}).join()===B,'down = B only ('+s.down.map(function(r){return r.topic.id})+')');
ok(s.shaky.map(function(r){return r.topic.id}).join()===B,'shaky = B (acc 0.25) ('+s.shaky.map(function(r){return r.topic.id})+')');
var rowC=s.rows.filter(function(r){return r.topic.id===C})[0]; ok(rowC.delta===null,'C: too few answers in cur window -> no delta');
ok(s.rows[0].answered>=s.rows[1].answered,'rows sorted by answers');
ok(s.lessons.length===1&&s.lessons[0].id==='percent-1','lesson completed this week');
ok(s.recs.length<=Rules.week.maxRecommendations&&/«/.test(s.recs.map(function(r){return r.text}).join(' ')),'recommendations present: '+s.recs.map(function(r){return r.btn||'-'}).join(','));
ok(s.recs.some(function(r){return r.href===Adaptive.trainHref(Adaptive.topic(B))}),'recommends shaky topic B');
// ---- пороги: меньше minAnswers ----
Store.reset(); at(10); rec(A,true,0,2); at(2); rec(A,false,0,2); at(0);
s=Adaptive.weekSummary(); ok(s.up.length===0&&s.down.length===0&&s.shaky.length===0,'below minAnswers: no verdicts');
// ---- границы окна: ответ ровно 7 дней назад не входит ----
Store.reset(); at(7); rec(A,true,0,1); at(0); s=Adaptive.weekSummary(); ok(s.cur.answered===0&&s.prev.answered===1,'day 7 ago belongs to previous window');
Store.reset(); at(6); rec(A,true,0,1); at(0); s=Adaptive.weekSummary(); ok(s.cur.answered===1,'day 6 ago belongs to current window');
// ---- исправленные ошибки по дням ----
Store.reset(); at(2); var T='pct-of-num', e=DATA.exercises.filter(function(x){return x.topic===T&&x.type==='number'})[0];
Store.recordAnswer({exId:e.id,topicId:T,correct:false,q:'q'}); at(1); Store.recordAnswer({exId:e.id,topicId:T,correct:true}); at(0); Store.recordAnswer({exId:e.id,topicId:T,correct:true});
ok(Store.notebook().length===0&&Store.dayCleared(Store.dateKey())===1&&Adaptive.weekSummary().cur.cleared===1,'cleared counted on the day it left the notebook');
// ---- дни без записей и мусорные данные ----
Store.reset(); at(1); rec(A,true,0,1);
var raw=JSON.parse(Store.exportJSON()).data; var k=Store.dateKey(); raw.days[k].t={'pct-share':'bad','pct-change':[1,2],'zzz':[1,1,0],'pct-of-num':[2,-1,0]}; raw.days['2026-11-03']='junk'; raw.days['2026-11-04']={answered:'x',correct:null};
Store.importJSON(JSON.stringify(raw)); at(0); var ok2=true; try{ s=Adaptive.weekSummary(); }catch(err){ ok2=false; console.log(err.message); } ok(ok2,'garbage day data does not throw');
ok(s.rows.every(function(r){return r.topic}),'unknown topic ids skipped');
// ---- подрезка разбивки по темам ----
Store.reset(); at(70); rec(A,true,0,1); at(0); rec(A,true,0,1);
var d=JSON.parse(Store.exportJSON()).data.days; var old=Store.addDays(Store.dateKey(),-70);
ok(d[old]&&d[old].answered===1&&!d[old].t,'old per-topic breakdown pruned, totals kept');
ok(!!d[Store.dateKey()].t,'recent breakdown kept');
// ---- прежние сохранения без разбивки ----
Store.reset(); at(2); var raw2=JSON.parse(Store.exportJSON()).data; raw2.days[Store.dateKey()]={answered:5,correct:4}; Store.importJSON(JSON.stringify(raw2)); at(0);
s=Adaptive.weekSummary(); ok(s.cur.answered===5&&s.rows.length===0,'old save: totals shown, no topic rows');
// ---- серия «мало занятий» ----
Store.reset(); at(0); rec(A,true,0,3); s=Adaptive.weekSummary(); ok(s.recs.some(function(r){return /Дней с занятиями — 1 из 7/.test(r.text)}),'low-activity advice');
ok(Validate.run().length===0,'validate');
`,ctx);
