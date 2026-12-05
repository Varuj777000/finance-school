// Модуль «Основы инвестиций»: ответы считаются здесь независимо от данных
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){},createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx; vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!/page-|app\.js|\/exercises\.js$/.test(s)||s.startsWith('data/')).forEach(s=>vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s}));
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function ex(id){return DATA.exercises.filter(function(e){return e.id===id})[0]}
var want={
 'inv1-04':100*(300-250),'inv1-05':15/300*100,'inv1-06':(220-200+6)/200*100,'inv1-07':20*1000*0.08,'inv1-08':(100/80-1)*100,'inv1-09':(1.12/1.07-1)*100,
 'inv2-03':200000*0.015,'inv2-05':10-1.5,'inv2-06':100000*1.08,'inv2-07':50000*0.003*2,'inv2-08':100000*(Math.pow(1.1,20)-Math.pow(1.08,20)),
 'inv2-09':(Math.pow(1.1,20)-Math.pow(1.08,20))/(Math.pow(1.1,20)-1)*100,
 'inv3-03':30000/120000*100,'inv3-04':0.6*10+0.4*6,'inv3-05':50000*0.4/100000*100,'inv3-06':70000-0.6*100000,'inv3-07':20000/(10000/100+10000/50),'inv3-08':200000/5,'inv3-09':0.5*20+0.5*(-10),
 'inv4-01':80/1000*100,'inv4-04':80/950*100,'inv4-05':(80+1000-950)/950*100,'inv4-06':20*40*2,'inv4-07':(50+(1000-900)/2)/900*100,'inv4-08':(Math.pow(1.3,1/3)-1)*100,'inv4-09':(12000-1500)*0.87
};
Object.keys(want).forEach(function(id){var e=ex(id); ok(e&&e.type==='number'&&Math.abs(e.answer-want[id])<=(e.tolerance||0)+0.005,id+' = '+want[id]);});
var c=ex('inv4-10'); ok(c.type==='case'&&Math.abs(c.parts[0].answer-70/1040*100)<=0.01&&c.parts[1].answer===70-40&&Math.abs(c.parts[2].answer-30/1040*100)<=0.01,'case numbers');
['invest-1','invest-2','invest-3','invest-4'].forEach(function(l){var n=DATA.exercises.filter(function(e){return e.lessonId===l}).length; ok(n>=Rules.lessonExercises.min&&n<=Rules.lessonExercises.max,l+' tasks '+n);});
['invest-assets','invest-fees','invest-diversify','invest-yield'].forEach(function(t){
 DATA.generators[t].forEach(function(g){var bad=0;for(var i=0;i<800;i++){var e=Adaptive.makeFromTemplate(t,g);
  if(/NaN|undefined|Infinity/.test(JSON.stringify(e)))bad++;
  if(e.type==='choice'&&(new Set(e.options).size!==e.options.length||e.mistake.option===e.answer))bad++;
  if(e.type==='number'&&!(e.answer>0))bad++;
 } ok(bad===0,'template '+g.id);});
});
ok(Validate.run().length===0,'validate');
ok(!Adaptive.lessonUnlocked('invest-1'),'locked before thinking done');
['base','money'].forEach(function(b){Adaptive.lessonsOfBlock(b).forEach(function(l){Store.completeLesson(l.id,100,true)})});
ok(!Adaptive.lessonUnlocked('invest-1'),'still locked before thinking done');
Adaptive.lessonsOfBlock('thinking').forEach(function(l){Store.completeLesson(l.id,100,true)});
ok(Adaptive.lessonUnlocked('invest-1')&&!Adaptive.lessonUnlocked('invest-2'),'opens after thinking, in order');
`,ctx);
