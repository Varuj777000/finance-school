const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var day=new Date(2026,10,1,12); Store.now=function(){return new Date(day.getTime())}; function adv(n){day=new Date(day.getTime()+n*86400000)}
var T='pct-of-num', ex=DATA.exercises.filter(function(e){return e.topic===T&&e.type==='number'})[0];
function rec(c,h){Store.recordAnswer({exId:ex.id,topicId:T,correct:c,hints:h||0,q:'q',mine:'1',right:'2'})}

// ---- hintsFor ----
var hf=Exercises.hintsFor(ex); ok(hf.length>=1&&hf.length<=Rules.hints.maxAuto,'auto hints count ('+hf.length+')');
ok(/pct-of-num|Процент от числа/.test(hf[0].t)&&hf[0].lessonId===ex.lessonId,'orientation with lesson link');
ok(hf.slice(1).every(function(h,i){return h.t==='Шаг '+(i+1)+' разбора: '+ex.steps[i]}),'step hints follow steps');
ok(!hf.some(function(h){return h.t.indexOf(ex.steps[ex.steps.length-1])>=0}),'last step (answer) never given');
var lg=DATA.logic[0]; var hl=Exercises.hintsFor(lg); ok(hl.length===2&&hl[0].t===lg.hints[0]&&!hl[0].lessonId,'logic keeps own 2 hints');
// каждый тип/задача: подсказки без последнего шага, непустые
var bad=0,none=0; DATA.exercises.forEach(function(e){ if(e.type==='sheet'||e.type==='case') return; var h=Exercises.hintsFor(e); if(!h.length) none++; h.forEach(function(x){ if(!x.t||/undefined/.test(x.t)) bad++; }); if(h.length>1 && h.slice(1).some(function(x){return x.t.indexOf(e.steps[e.steps.length-1])>=0 && e.steps.length>1 && e.steps[e.steps.length-1]!==e.steps[0]})) bad++; });
ok(bad===0,'all static tasks: hints well-formed ('+bad+' bad, '+none+' without hints)');
var gbad=0; Object.keys(DATA.generators).forEach(function(t){DATA.generators[t].forEach(function(g){for(var i=0;i<100;i++){var e=Adaptive.makeFromTemplate(t,g); var h=Exercises.hintsFor(e); if(!h.length||h.some(function(x){return /undefined|NaN/.test(x.t)})) gbad++;}})});
ok(gbad===0,'generated tasks: hints ok ('+gbad+')');
Exercises.hintsFor.call(null,{topic:'x',steps:[]}); ok(Exercises.hintsFor({topic:'x',steps:[]}).length===0,'no steps -> no hints');
var saved=Rules.hints.auto; Rules.hints.auto=false; ok(Exercises.hintsFor(ex).length===0,'auto off -> none'); Rules.hints.auto=saved;

// ---- учёт ----
rec(true,0); var t0=Store.topic(T); var p0=t0.priority;
ok(t0.recent[t0.recent.length-1]===1&&Store.exercise(ex.id).last===1,'normal correct: recent 1, last 1');
Store.reset(); day=new Date(2026,10,1,12);
rec(false); var pw=Store.topic(T).priority; ok(pw===Rules.priority.onWrong,'wrong raises priority');
rec(true,1); var th=Store.topic(T);
ok(th.priority===pw+Rules.hints.priorityOnCorrect,'hinted correct: priority unchanged ('+th.priority+')');
ok(th.recent[th.recent.length-1]===Rules.hints.recentCredit&&Store.exercise(ex.id).last===Rules.hints.recentCredit,'hinted: recent/last = credit');
ok(Store.exercise(ex.id).correct===1&&th.correct===1,'hinted still counts as correct in totals');
ok(!Adaptive.isKnown(ex),'hinted task is not "known"');
rec(true,0); ok(Adaptive.isKnown(ex)&&Store.topic(T).priority===pw+Rules.priority.onCorrect,'unaided correct: known, priority down');

// mastered requires unaided
Store.reset(); day=new Date(2026,10,1,12);
for(var i=0;i<10;i++) rec(true,0); ok(Adaptive.topicStatus(T)==='mastered','10 unaided correct -> mastered');
Store.reset(); day=new Date(2026,10,1,12);
for(var i=0;i<9;i++) rec(true,0); rec(true,1); ok(Adaptive.topicStatus(T)!=='mastered','hinted last answer blocks mastered ('+Adaptive.topicStatus(T)+')');
rec(true,0); rec(true,0); rec(true,0); rec(true,0); ok(Adaptive.topicStatus(T)==='mastered','4 unaided later -> mastered again');

// ---- расписание ----
Store.reset(); day=new Date(2026,10,1,12); rec(true,0); adv(1);
rec(true,2); ok(Store.review(T).step===0&&Store.review(T).due==='2026-11-02','hinted correct on due day: schedule unchanged');
rec(true,0); ok(Store.review(T).step===1,'unaided correct then advances');

// ---- тетрадь ----
Store.reset(); day=new Date(2026,10,1,12); rec(false);
rec(true,1); ok(Store.notebook()[0].streak===0,'hinted correct: notebook streak unchanged');
rec(true,0); ok(Store.notebook()[0].streak===1,'unaided correct: streak 1');
Store.notebookResult(ex.id,true,true); ok(Store.notebook()[0].streak===1,'notebookResult hinted: neutral');
Store.notebookResult(ex.id,true,false); ok(Store.notebook().length===0&&Store.notebookCleared()===1,'notebookResult unaided clears');
rec(false); Store.notebookResult(ex.id,false,true); ok(Store.notebook()[0].streak===0&&Store.notebook()[0].wrong===2,'wrong with hint still wrong');

// ---- неверный ответ с подсказкой — как обычный неверный ----
Store.reset(); day=new Date(2026,10,1,12); rec(false,2); ok(Store.topic(T).priority===Rules.priority.onWrong&&Store.exercise(ex.id).last===0,'wrong with hints = ordinary wrong');
ok(Validate.run().length===0,'validate');
`,ctx);
