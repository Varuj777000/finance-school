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
var T='pct-of-num', ex=DATA.exercises.filter(function(e){return e.topic===T&&e.type==='number'})[0];
function ans(ok){Store.recordAnswer({exId:ex.id,topicId:T,correct:ok,q:'q'})}
ok(Adaptive.dueTopics().length===0&&Store.review(T)===null,'no answers -> no schedule');
ans(true); var r=Store.review(T); ok(r.step===0&&r.due==='2026-11-02','first correct: step0, due +1 day ('+r.due+')');
ans(true); ok(Store.review(T).step===0,'correct before due: no change');
ok(Adaptive.dueTopics().length===0,'not due today');
adv(1); ok(Adaptive.dueTopics().length===1&&Adaptive.dueTopics()[0].late===0,'due next day');
ans(true); r=Store.review(T); ok(r.step===1&&r.due==='2026-11-05','due+correct: step1, +3 days ('+r.due+')');
ans(true); ok(Store.review(T).step===1,'second correct same day: no double advance');
adv(3); ans(true); r=Store.review(T); ok(r.step===2&&r.due==='2026-11-12','step2 +7 ('+r.due+')');
adv(20); ok(Adaptive.dueTopics()[0].late===13,'overdue counted ('+Adaptive.dueTopics()[0].late+')');
ans(false); r=Store.review(T); ok(r.step===0&&r.due===Store.addDays(Store.dateKey(),1),'wrong: back to step0, due tomorrow');
ans(true); ok(Store.review(T).step===0,'correct after wrong same day: stays step0');
adv(1); ans(true); adv(3); ans(true); adv(7); ans(true); adv(21); ans(true); r=Store.review(T); ok(r.step===4,'reaches last step ('+r.step+')');
adv(60); ans(true); r=Store.review(T); ok(r.step===4&&r.due===Store.addDays(Store.dateKey(),60),'last step capped at 60');
// dont know = wrong
adv(60); Store.recordAnswer({exId:ex.id,topicId:T,correct:false,dontKnow:true}); ok(Store.review(T).step===0,'dont know resets');
// legacy topic without review (virtual)
Store.reset(); var raw=JSON.parse(Store.exportJSON()).data; raw.topics[T]={attempts:3,correct:2,wrong:1,priority:1,recent:[1,1,0],lastAt:new Date(2026,10,1,10).getTime()}; Store.importJSON(JSON.stringify(raw));
r=Store.review(T); ok(r&&r.step===0&&r.due==='2026-11-02'||r.due>'2026-11-01','legacy: virtual schedule ('+JSON.stringify(r)+')');
// garbage review dropped
raw.topics[T].review='bad'; Store.importJSON(JSON.stringify(raw)); ok(Store.review(T).step===0,'garbage review ignored');
raw.topics[T].review={step:-3,due:'x'}; Store.importJSON(JSON.stringify(raw)); ok(Store.review(T).step===0,'invalid review ignored');
// nextReview
Store.reset(); day=new Date(2026,10,1,12); ans(true); var nx=Adaptive.nextReview(); ok(nx&&nx.inDays===1&&nx.topic.id===T,'nextReview');
// session
Store.reset(); day=new Date(2026,10,1,12);
['pct-share','pct-of-num','pct-change','pct-chain','pct-points','pct-interest','money-inflation','excel-basics'].forEach(function(t){var e=DATA.exercises.filter(function(x){return x.topic===t})[0]; Store.recordAnswer({exId:e.id,topicId:t,correct:true})});
adv(1); var ss=Adaptive.reviewSession(); ok(ss.topics.length===Rules.review.maxTopics,'session capped to maxTopics ('+ss.topics.length+')');
ok(ss.skipped.length===1&&ss.skipped[0].id==='excel-basics','excel skipped');
ok(ss.tasks.length===Rules.review.maxTopics*Rules.review.perTopic,'tasks = topics*perTopic ('+ss.tasks.length+')');
ok(ss.tasks.every(function(t){return t.type!=='sheet'}),'no sheet tasks');
var firstTopics=ss.tasks.slice(0,ss.topics.length).map(function(t){return t.topic}); ok(new Set(firstTopics).size===ss.topics.length,'interleaved round-robin');
// task diversity: all topics with generators produce variants for known tasks
var gen=ss.tasks.filter(function(t){return t.generated}).length; console.log('   generated in session:',gen,'of',ss.tasks.length);
// logic topic in review
Store.reset(); day=new Date(2026,10,1,12); var lg=DATA.logic[0]; Store.recordAnswer({exId:lg.id,topicId:lg.topic,correct:true}); adv(1);
var s2=Adaptive.reviewSession(); ok(s2.tasks.length>0&&s2.tasks.every(function(t){return t.topic===lg.topic}),'logic topic reviewed ('+s2.tasks.length+')');
ok(Validate.run().length===0,'validate');
`,ctx);
