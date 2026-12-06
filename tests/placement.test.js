// Входная диагностика: состав, правило «подряд с начала модуля», sanitize, метрики достижений
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){},createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx; vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!/page-|app\.js|\/exercises\.js$|practice\//.test(s)||s.startsWith('data/')).forEach(s=>vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s}));
vm.runInContext(`
function imp(o){o.topics={};o.lessons={};o.days={};Store.importJSON(JSON.stringify(o))}
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
Store.reset();
var P=Rules.placement, lessons=Adaptive.placementLessons();
ok(lessons.length>0&&lessons.every(function(l){var m=Adaptive.module(l.moduleId);return P.blocks.indexOf(m.blockId)>=0&&m.id!=='excel'}),'placement lessons: base/money, no Excel ('+lessons.length+')');
var bad=0;
for(var r=0;r<100;r++){var t=Adaptive.buildPlacement(),by={},prevIdx=-1;
 t.forEach(function(e){by[e.lessonId]=(by[e.lessonId]||0)+1;var idx=lessons.map(function(l){return l.id}).indexOf(e.lessonId);if(idx<prevIdx||idx<0)bad++;prevIdx=idx;
  if(['choice','number','text','spot'].indexOf(e.type)<0)bad++;if(e.difficulty>P.maxDifficulty)bad++;if(JSON.stringify(e).indexOf('NaN')>=0)bad++});
 if(lessons.some(function(l){return by[l.id]!==P.tasksPerLesson}))bad++;
 var ids={};t.forEach(function(e){if(ids[e.id])bad++;ids[e.id]=1})}
ok(bad===0,'composition: '+P.tasksPerLesson+' per lesson, order, types, difficulty, no duplicates');
ok(Adaptive.buildPlacement().some(function(e){return e.generated}),'uses generator variants');
var known=Adaptive.placementKnown([{lessonId:'percent-1',correct:true},{lessonId:'percent-1',correct:true},{lessonId:'percent-2',correct:true},{lessonId:'percent-2',correct:false}]);
ok(known.length===1&&known[0]==='percent-1','threshold: both correct only');
ok(!Store.markLessonKnown('percent-2')&&!Store.lesson('percent-2').done,'cannot skip unfinished lesson');
ok(Store.markLessonKnown('percent-1')&&Store.lesson('percent-1').done&&Store.lesson('percent-1').placed,'first lesson marked');
ok(Store.lesson('percent-1').best===P.bestOnPlaced&&Store.lesson('percent-1').best<100&&Store.lesson('percent-1').attempts===0,'honest best, no attempts');
ok(!Store.markLessonKnown('percent-1'),'repeat is a no-op');
ok(!Store.markLessonKnown('nope'),'unknown id');
var m=Adaptive.applyPlacement(['percent-3','percent-2']);
ok(m.join()==='percent-2,percent-3','applied in module order: '+m.join());
Store.reset();
m=Adaptive.applyPlacement(['percent-2','percent-3','money-1']);
ok(m.length===0,'nothing without first lesson; locked block ignored');
m=Adaptive.applyPlacement(['percent-1','percent-3']);
ok(m.join()==='percent-1','gap stops the chain: '+m.join());
Store.reset();
Adaptive.lessonsOfBlock('base').forEach(function(l){Store.markLessonKnown(l.id)});
ok(Adaptive.blockStats('base').pct===100&&Adaptive.blockUnlocked('money'),'whole block via placement opens next');
m=Adaptive.applyPlacement(['money-1','money-2']);
ok(m.join()==='money-1,money-2'&&Store.placement().known.join()==='money-1,money-2','money marked after base; placement stored');
ok(Adaptive.METRICS.lessons()===0&&Adaptive.METRICS.lessonsPerfect()===0&&Adaptive.METRICS.blocks()===0,'placed lessons/blocks give no achievements');
Store.completeLesson('percent-1',100,true);
ok(Adaptive.METRICS.lessons()===1&&!Store.lesson('percent-1').placed,'honestly passed lesson counts');
var exp=Store.exportJSON(); Store.reset(); ok(Store.placement()===null,'reset clears placement');
Store.importJSON(exp); ok(Store.placement()&&Store.placement().known.length===2&&Store.lessonPlaced('money-1'),'export/import keeps placement and placed flag');
['x',5,[],{date:'bad',known:[]},{date:'2026-01-01',known:'a'}].forEach(function(v){imp({placement:v});ok(Store.placement()===null,'sanitize drops '+JSON.stringify(v))});
imp({placement:{date:'2026-01-01',known:['a',3,'a','b']}});
ok(Store.placement().known.join()==='a,b','sanitize filters known');
imp({settings:{placementHidden:'yes'}}); ok(Store.settings().placementHidden===false,'placementHidden only boolean');
Store.reset(); ok(Adaptive.placementOffer(),'offer for newcomer');
Store.setSetting('placementHidden',true); ok(!Adaptive.placementOffer(),'hidden by setting');
Store.reset(); Store.setPlacement([]); ok(!Adaptive.placementOffer(),'no offer after placement');
Store.reset(); Store.recordAnswer({exId:'x',topicId:'pct-share',correct:true,dontKnow:false}); ok(!Adaptive.placementOffer(),'no offer after any answer');
ok(Validate.run().length===0,'Validate.run clean');
`,ctx);
