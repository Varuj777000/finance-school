const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var day=new Date(2026,10,1,12); Store.now=function(){return new Date(day.getTime())}; function adv(n){day=new Date(day.getTime()+n*86400000)}
function ids(p){return p.steps.map(function(s){return s.id}).join(',')}
// новый ученик: урок 1 + задача дня; ни повторения, ни тетради, тренировки нет (нет тем)
var p=Adaptive.dailyPlan(); ok(ids(p)==='lesson,puzzle','fresh student: '+ids(p));
ok(p.steps[0].href==='lesson.html?id=percent-1','lesson href');
ok(p.minutes===DATA.lessons[0].minutes+Rules.plan.puzzleMinutes,'minutes sum ('+p.minutes+')');
ok(Adaptive.nextPlanStep().id==='lesson','next step lesson');
// проходим урок 1
var t=DATA.lessons[0].topic, ex=DATA.exercises.filter(function(e){return e.topic===t&&e.type==='number'})[0];
Store.recordAnswer({exId:ex.id,topicId:t,correct:false,q:ex.question,mine:'1',right:'2'});
Store.completeLesson('percent-1',100,true);
p=Adaptive.dailyPlan(); var ls=p.steps.filter(function(s){return s.id==='lesson'})[0]; ok(ls.done&&/Урок:/.test(ls.title),'lesson done and stays ('+ls.title+')');
ok(ids(p)==='notebook,lesson,puzzle','notebook appears after mistake: '+ids(p));
ok(/1 задача/.test(p.steps[0].desc),'1 задача: '+p.steps[0].desc);
ok(p.doneCount===1&&p.left.length===2,'progress 1/3');
Store.planDone(Store.dateKey(),'notebook'); ok(Adaptive.dailyPlan().steps.filter(function(s){return s.done}).length===2,'notebook done');
// следующий день: сброс отметок, появилось повторение (срок), новый урок
adv(1); p=Adaptive.dailyPlan(); ok(ids(p)==='review,notebook,lesson,puzzle'||ids(p)==='review,lesson,puzzle'||ids(p)==='review,notebook,lesson,puzzle','next day: '+ids(p));
ok(p.steps.every(function(s){return !s.done}),'new day: nothing done');
ok(p.steps.filter(function(s){return s.id==='lesson'})[0].href==='lesson.html?id=percent-2','next lesson is percent-2');
ok(p.steps[0].minutes===Rules.review.perTopic*Rules.plan.minutesPerTask,'review minutes ('+p.steps[0].minutes+')');
// тренировка, когда нечего повторять и нет ошибок
Store.reset(); day=new Date(2026,10,1,12);
Store.completeLesson('percent-1',100,true); adv(0);
var e2=DATA.exercises.filter(function(e){return e.topic==='pct-share'})[0]; Store.recordAnswer({exId:e2.id,topicId:'pct-share',correct:true});
Store.reset(); day=new Date(2026,10,1,12); Store.completeLesson('percent-1',100,true); Store.recordAnswer({exId:e2.id,topicId:'pct-share',correct:true});
Store.planDone(Store.dateKey(),'lesson','percent-1');
p=Adaptive.dailyPlan(); ok(ids(p)==='lesson,train,puzzle','train step when nothing due: '+ids(p));
Store.planDone(Store.dateKey(),'train'); p=Adaptive.dailyPlan(); ok(p.steps.filter(function(s){return s.id==='train'})[0].done,'train done');
// задача дня
Store.planDone(Store.dateKey(),'puzzle'); p=Adaptive.dailyPlan(); ok(p.steps.filter(function(s){return s.id==='puzzle'})[0].done&&p.steps.filter(function(s){return s.id==='puzzle'})[0].minutes===0,'puzzle done minutes 0');
ok(Adaptive.nextPlanStep()===null,'all done -> next null ('+JSON.stringify((Adaptive.nextPlanStep()||{}).id)+')');
// хранение: экспорт/импорт, мусор, подрезка
var exp=Store.exportJSON(); Store.reset(); ok(Adaptive.dailyPlan().steps.every(function(s){return !s.done}),'reset clears plan'); Store.importJSON(exp); ok(Adaptive.dailyPlan().steps.some(function(s){return s.done}),'import restores plan');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{},plan:'bad'})); ok(Adaptive.dailyPlan().steps.length>0,'garbage plan ok');
Store.reset(); for(var i=0;i<45;i++){day=new Date(2026,9,1+i,12); Store.planDone(Store.dateKey(),'puzzle')}
ok(Object.keys(JSON.parse(Store.exportJSON()).data.plan).length===Rules.plan.keepDays,'plan pruned to keepDays ('+Object.keys(JSON.parse(Store.exportJSON()).data.plan).length+')');
// плюрализация
['1','2','5','11','21','22'].forEach(function(){});
Store.reset(); day=new Date(2026,10,1,12); Store.completeLesson('percent-1',100,true);
[2,5].forEach(function(n){ var topic='pct-share'; for(var i=0;i<n;i++) Store.recordAnswer({exId:'fake-'+n+'-'+i,topicId:topic,correct:false,q:'q'}); var d=Adaptive.dailyPlan().steps.filter(function(s){return s.id==='notebook'})[0].desc; console.log('   '+d); Store.reset(); day=new Date(2026,10,1,12); Store.completeLesson('percent-1',100,true);});
ok(Validate.run().length===0,'validate');
`,ctx);
