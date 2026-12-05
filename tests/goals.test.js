const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'progress.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var day=new Date(2026,10,4,12); Store.now=function(){return new Date(day.getTime())};
function setDay(y,m,d){ day=new Date(y,m-1,d,12); }
function rec(id,okk,h,dk){ Store.recordAnswer({exId:id,topicId:'pct-of-num',correct:okk,hints:h||0,dontKnow:!!dk,q:'q'}); }
function C(){return Store.counts()}
ok(Validate.run().length===0,'validate clean');
ok(DATA.achievements.length>=30,'achievements defined ('+DATA.achievements.length+')');

// ---------- счётчики ----------
rec('e1',true); ok(C().unaided===1&&C().run===1&&C().runBest===1,'fresh correct counts');
rec('e1',true); ok(C().unaided===1&&C().run===1,'repeat of a solved task: neutral');
rec('e2',true); ok(C().unaided===2&&C().run===2&&C().runBest===2,'second new task counts');
rec('e3',true,1); ok(C().unaided===2&&C().run===0&&C().runBest===2,'hinted correct breaks the run, not counted');
rec('e4',true); rec('e5',false); ok(C().run===0&&C().unaided===3,'wrong breaks the run');
rec('e5',true); ok(C().unaided===4&&C().run===1,'mistake fixed later: counts as new');
rec('e3',true); ok(C().unaided===5,'task first solved with hint, now unaided: counts');
rec('e6',false,0,true); ok(C().run===0,'dont know breaks the run');
Store.reset(); rec('gen-x',true); rec('gen-x',true); ok(C().unaided===2&&C().variants===2&&C().run===2,'generated variants always count ('+JSON.stringify(C())+')');
rec('gen-x',true,1); ok(C().variants===2&&C().run===0,'hinted variant: not counted, breaks run');

// ---------- хук ----------
Store.reset(); var fired=0; Store.onChange=function(){fired++};
rec('h1',true); ok(fired===1,'onChange after recordAnswer'); Store.completeLesson('percent-1',100,true); ok(fired===2,'onChange after completeLesson');
Store.unlockAchievement('x','2026-11-04'); Store.setSetting('solveFirst',false); ok(fired===2,'unlock/settings do not fire (no recursion)');
Store.onChange=function(){ throw new Error('boom') }; var threw=false; try{ rec('h2',true) }catch(e){ threw=true } ok(!threw&&C().unaided>=2,'hook error does not break recording'); Store.onChange=null;

// ---------- достижения ----------
Store.reset(); setDay(2026,11,4);
for(var i=0;i<9;i++) rec('c'+i,true); ok(Adaptive.checkAchievements().filter(function(a){return /^clean/.test(a.id)}).length===0,'9 in a row: no clean-10 yet');
var A9=Adaptive.achievements().filter(function(a){return a.id==='clean-10'})[0]; ok(A9.value===9&&A9.pct===90&&!A9.done,'clean-10 progress 9/10 (90%)');
rec('c9',true); var fresh=Adaptive.checkAchievements(); ok(fresh.some(function(a){return a.id==='clean-10'}),'clean-10 unlocked at 10');
ok(Store.achievements()['clean-10']==='2026-11-04','unlock date stored');
ok(Adaptive.checkAchievements().length===0,'second check: nothing new');
rec('c10',false); rec('c11',false); ok(C().runBest===10&&C().run===0,'run reset, best kept');
var A10=Adaptive.achievements().filter(function(a){return a.id==='clean-10'})[0]; ok(A10.done&&A10.unlockedOn==='2026-11-04'&&A10.pct===100,'unlocked stays done');
// достижение остаётся, даже если метрика упала
var raw=JSON.parse(Store.exportJSON()).data; raw.counts.runBest=0; raw.counts.run=0; Store.importJSON(JSON.stringify(raw));
ok(Adaptive.achievements().filter(function(a){return a.id==='clean-10'})[0].done,'achievement survives when metric drops');
// несколько сразу
Store.reset(); for(var i=0;i<30;i++) rec('m'+i,true); var many=Adaptive.checkAchievements().map(function(a){return a.id}); ok(many.indexOf('clean-10')>=0&&many.indexOf('clean-25')>=0&&many.indexOf('clean-50')<0,'30 in a row unlocks 10 and 25, not 50 ('+many.join(',')+')');

// ---------- серии дней / дни ----------
Store.reset(); for(var d=1;d<=3;d++){ setDay(2026,11,d); rec('d'+d,true); } setDay(2026,11,3);
ok(Adaptive.METRICS.streakBest()===3&&Adaptive.checkAchievements().some(function(a){return a.id==='streak-3'}),'3-day streak unlocks streak-3');
ok(Adaptive.METRICS.activeDays()===3,'activeDays');

// ---------- цель недели (неделя с понедельника; 2 нояб 2026 — понедельник) ----------
Store.reset(); setDay(2026,11,2); rec('w1',true); setDay(2026,11,4); rec('w2',true);
var g=Adaptive.weekGoal(); ok(g.days[0].key==='2026-11-02'&&g.days[6].key==='2026-11-08','week is Mon 2 Nov .. Sun 8 Nov');
ok(g.goal===Rules.goals.defaultDays&&g.done===2&&g.left===2&&!g.met,'goal 4: done 2, left 2');
ok(g.days[2].today&&g.days[0].active&&!g.days[1].active&&g.days[3].future,'today/active/future flags');
ok(g.possible===4&&g.reachable,'possible = 4 future days, reachable');
Store.setSetting('weekGoalDays',7); g=Adaptive.weekGoal(); ok(g.possible===4&&!g.reachable,'goal 7 not reachable after 2 done + 4 possible');
Store.setSetting('weekGoalDays',2); g=Adaptive.weekGoal(); ok(g.met&&g.left===0,'goal 2 met');
setDay(2026,11,8); ok(Adaptive.weekGoal().days[0].key==='2026-11-02','Sunday still belongs to that week');
setDay(2026,11,9); g=Adaptive.weekGoal(); ok(g.days[0].key==='2026-11-09'&&g.done===0,'Monday starts a new week');
setDay(2026,11,1); ok(Adaptive.weekGoal().days[0].key==='2026-10-26','Sunday 1 Nov belongs to the week of 26 Oct');
// goalWeeks: нельзя занизить цель
Store.reset(); setDay(2026,11,2); rec('g1',true); setDay(2026,11,3); rec('g2',true); Store.setSetting('weekGoalDays',2);
ok(Adaptive.goalWeeksMet()===0,'goal lowered to 2: 2-day week does not count (floor '+Rules.goals.achievementMinDays+')');
setDay(2026,11,4); rec('g3',true); ok(Adaptive.goalWeeksMet()===1,'3 active days >= max(goal 2, floor 3): counts');
Store.setSetting('weekGoalDays',5); ok(Adaptive.goalWeeksMet()===0,'goal 5 with 3 days: no');
Store.setSetting('weekGoalDays',3); setDay(2026,11,4); ok(Adaptive.checkAchievements().some(function(a){return a.id==='goal-1'}),'goal-1 unlocked');

// ---------- метрики ----------
Store.reset(); setDay(2026,11,4);
Store.completeLesson('percent-1',100,true); ok(Adaptive.METRICS.lessons()===1&&Adaptive.METRICS.lessonsPerfect()===1,'lessons / perfect');
Store.completeLesson('percent-2',80,true); ok(Adaptive.METRICS.lessons()===2&&Adaptive.METRICS.lessonsPerfect()===1,'80% lesson is not perfect');
DATA.lessons.filter(function(l){return l.moduleId==='percent'||l.moduleId==='numbers'}).forEach(function(l){Store.completeLesson(l.id,100,true)}); ok(Adaptive.METRICS.blocks()===1,'first block complete -> blocks=1');
var raw=JSON.parse(Store.exportJSON()).data; raw.topics['pct-share']={attempts:12,correct:12,wrong:0,priority:0,recent:[1,1,1,1,1,1],lastAt:Date.now(),review:{step:3,due:'2026-12-01'}}; Store.importJSON(JSON.stringify(raw));
ok(Adaptive.METRICS.mastered()===1&&Adaptive.METRICS.reviewStrong()===1,'mastered 1, reviewStrong 1 (step 3)');
var lg=DATA.logic[0]; rec('lgx',true); Store.recordAnswer({exId:lg.id,topicId:lg.topic,correct:true}); ok(Adaptive.METRICS.logicSolved()===1,'logicSolved');

// ---------- сохранение / мусор ----------
Store.reset(); Store.setSetting('weekGoalDays',5); rec('s1',true); Store.unlockAchievement('streak-3','2026-11-03'); var exp=Store.exportJSON(); Store.reset();
ok(Store.settings().weekGoalDays===Rules.goals.defaultDays&&Store.counts().unaided===0,'reset restores defaults');
Store.importJSON(exp); ok(Store.settings().weekGoalDays===5&&Store.counts().unaided===1&&Store.achievements()['streak-3']==='2026-11-03','export/import keeps goal, counters, achievements');
var raw2=JSON.parse(exp).data; raw2.settings.weekGoalDays=9; raw2.achievements={a:'bad','streak-7':'2026-11-01',5:'x'}; raw2.counts={unaided:-5,variants:3.7,run:7,runBest:2}; Store.importJSON(JSON.stringify(raw2));
ok(Store.settings().weekGoalDays===Rules.goals.defaultDays,'invalid goal ignored');
ok(JSON.stringify(Store.achievements())==='{"streak-7":"2026-11-01"}','garbage achievements dropped');
ok(C().unaided===0&&C().variants===3&&C().run===7&&C().runBest===7,'garbage counters sanitized ('+JSON.stringify(C())+')');
raw2.settings.weekGoalDays='x'; Store.importJSON(JSON.stringify(raw2)); ok(Store.settings().weekGoalDays===Rules.goals.defaultDays,'non-number goal ignored');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{}})); ok(Store.counts().runBest===0&&Object.keys(Store.achievements()).length===0&&Adaptive.achievements().length===DATA.achievements.length,'old save without new fields works');

// ---------- валидатор ----------
var saved=DATA.achievements.slice();
DATA.achievements=saved.concat([saved[0]]); ok(Validate.run().some(function(p){return /id повторяется/.test(p)}),'duplicate id caught');
DATA.achievements=saved.concat([{id:'x1',group:'habit',icon:'x',title:'t',desc:'d',metric:'nope',target:3}]); ok(Validate.run().some(function(p){return /неизвестная метрика/.test(p)}),'unknown metric caught');
DATA.achievements=saved.concat([{id:'x2',group:'zzz',icon:'x',title:'t',desc:'d',metric:'lessons',target:3}]); ok(Validate.run().some(function(p){return /группа/.test(p)}),'unknown group caught');
DATA.achievements=saved.concat([{id:'x3',group:'habit',icon:'x',title:'t',desc:'d',metric:'lessons',target:0}]); ok(Validate.run().some(function(p){return /порог/.test(p)}),'target 0 caught');
DATA.achievements=saved.concat([{id:'x4',group:'habit',icon:'x',title:'t',desc:'d',metric:'lessons',target:2.5}]); ok(Validate.run().some(function(p){return /порог/.test(p)}),'fractional target caught');
DATA.achievements=saved.concat([{id:'x5',group:'habit',icon:'',title:'t',desc:'d',metric:'lessons',target:2}]); ok(Validate.run().some(function(p){return /нужны icon/.test(p)}),'missing icon caught');
DATA.achievements=saved; ok(Validate.run().length===0,'validate clean again');
ok(DATA.achievements.every(function(a){return typeof Adaptive.METRICS[a.metric]==='function'}),'every metric exists');
`,ctx);
