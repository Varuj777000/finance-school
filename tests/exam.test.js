// Экзамен по блоку, модуль «Бизнес в цифрах», правила 114 и 4%, новые ловушки. Ответы считаются здесь независимо
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){},createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx; vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!/page-|app\.js|\/exercises\.js$/.test(s)||s.startsWith('data/')).forEach(s=>vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s}));
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function ex(id){return DATA.exercises.filter(function(e){return e.id===id})[0]}
var want={'bs1-02':300000/2000000*100,'bs1-04':500000/2500000*100,'bs1-05':900000/600000,'bs1-06':3000000/2000000,'bs1-07':1200000/300000,'bs1-09':0.05*2*1.5*100,
 'bs2-02':150000/300,'bs2-04':1000-400-100,'bs2-05':500*6,'bs2-06':3000/1000,'bs2-07':1200/300,'bs2-08':400/0.05,'bs2-09':300000/500};
Object.keys(want).forEach(function(id){var e=ex(id);ok(e&&Math.abs(e.answer-want[id])<=(e.tolerance||0)+1e-9,id+' = '+want[id])});
var c1=ex('bs1-10'),c2=ex('bs2-10');
ok(c1.parts[0].answer===800000/10000000*100&&c1.parts[1].answer===800000/4000000*100&&Math.abs(c1.parts[2].answer-1200000/1500000)<1e-9,'case company');
ok(c2.parts[0].answer===200000/400&&c2.parts[1].answer===2000*0.4&&c2.parts[2].answer===800*3,'case unit');
['think-6','business-1','business-2'].forEach(function(l){var n=DATA.exercises.filter(function(e){return e.lessonId===l}).length;ok(n>=Rules.lessonExercises.min&&n<=Rules.lessonExercises.max,l+' tasks '+n)});
ok(ex('th6-10')&&ex('th6-10').options[ex('th6-10').answer]==='Ошибка выжившего','new trap task');
function each(id,fn){var f=Adaptive.findTemplate(id),bad=0;for(var i=0;i<400;i++){var e=Adaptive.makeFromTemplate(f.topicId,f.tpl);if(/NaN|undefined|Infinity/.test(JSON.stringify(e))||!fn(e,(e.question.replace(/ /g,'').match(/\\d+(,\\d+)?/g)||[]).map(function(s){return +s.replace(',','.')})))bad++}ok(bad===0,'recomputed '+id)}
each('r114-a',function(e,n){return Math.abs(e.answer-114/n[1])<=0.11});
each('r114-b',function(e,n){return Math.abs(e.answer-114/n[0])<=0.11});
each('r114-c',function(e,n){return Math.abs(Math.pow(1+n[0]/100,e.answer)-3)<0.03});
each('r4-a',function(e,n){return e.answer===n[0]*0.04});
each('r4-b',function(e,n){return Math.abs(e.answer-n[0]*12*25)<0.01});
each('un-e',function(e,n){return Math.abs(e.answer-n[0]/(n[1]/100))<1e-6});
each('bz-e',function(e,n){return Math.abs(e.answer-n[0]*n[1]*n[2])<=0.011});
['bz-a','bz-b','bz-c','bz-d','un-a','un-b','un-c','un-d','un-f','bias-x','bias-y','r4-c'].forEach(function(id){each(id,function(e){return e.type==='choice'?e.mistake.option!==e.answer:e.answer>0})});
// экзамен
Store.reset();
ok(!Adaptive.examOpen('base'),'exam closed until lessons done');
Adaptive.lessonsOfBlock('base').forEach(function(l){Store.completeLesson(l.id,100,true)});
ok(Adaptive.examOpen('base')&&!Adaptive.examOpen('money'),'exam opens for finished block only');
['base','money','thinking','spec'].forEach(function(b){for(var r=0;r<150;r++){var t=Adaptive.buildExam(b),by={},used={},topics=Adaptive.examTopics(b).map(function(x){return x.id}),bad=0;
 var xl=Adaptive.examSheetTopics(b).map(function(x){return x.id}),ns=Math.min(Rules.exam.sheetTasks,xl.length),sh=t.slice(t.length-ns),reg=t.slice(0,t.length-ns),sby={};
 reg.forEach(function(e){by[e.topic]=(by[e.topic]||0)+1;if(topics.indexOf(e.topic)<0||['choice','number','text'].indexOf(e.type)<0)bad++;if(used[e.id])bad++;used[e.id]=1});
 // таблицы: в конце, по одной на Excel-тему, от простых к сложным, эталон проходит проверку
 sh.forEach(function(e,k){if(e.type!=='sheet'||xl.indexOf(e.topic)<0||sby[e.topic]||(k&&sh[k-1].difficulty>e.difficulty)||!Sheet.checkTask(e,Sheet.referenceModel(e)).ok)bad++;sby[e.topic]=1});
 if(t.length!==Math.min(Rules.exam.tasks-ns,topics.length*Rules.exam.maxPerTopic)+ns||bad||topics.some(function(x){return !by[x]||by[x]>Rules.exam.maxPerTopic})){ok(false,'exam '+b+' size '+t.length+' bad '+bad);return}
} ok(true,'exam composition '+b)});
ok(Adaptive.examSheetTopics('money').length===4&&Adaptive.examSheetTopics('base').length===0&&Adaptive.examSheetTopics('spec').length===0,'sheet topics only in money');
ok(Adaptive.buildExam('money').filter(function(e){return e.type==='sheet'}).length===Rules.exam.sheetTasks&&Adaptive.buildExam('base').every(function(e){return e.type!=='sheet'}),'sheets in money exam only');
ok(Store.exam('base').attempts===0&&!Store.exam('base').passed,'exam default');
Store.recordExam('base',60); ok(Store.exam('base').best===60&&!Store.exam('base').passed&&Adaptive.METRICS.exams()===0,'failed exam');
Store.recordExam('base',Rules.exam.passPercent); ok(Store.exam('base').passed&&Adaptive.METRICS.exams()===1,'passed exam');
Store.recordExam('base',50); ok(Store.exam('base').best===Rules.exam.passPercent&&Store.exam('base').passed&&Store.exam('base').attempts===3&&Store.exam('base').last===50,'pass stays, best kept');
var back=JSON.parse(Store.exportJSON()); ok(back.data.exams.base.best===Rules.exam.passPercent,'export');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{},exams:{base:{best:'x',passed:'yes'},bad:7}})); ok(Store.exam('base').best===0&&!Store.exam('base').passed&&Store.exam('bad').attempts===0,'garbage ignored');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{}})); ok(Store.exam('base').attempts===0,'old save ok');
ok(Validate.run().length===0,'validate');
`,ctx);
