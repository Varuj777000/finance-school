// Модуль «Защита денег»: ответы считаются здесь независимо от данных
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){},createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx; vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!/page-|app\.js|\/exercises\.js$/.test(s)||s.startsWith('data/')).forEach(s=>vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s}));
vm.runInContext(fs.readFileSync(path.join(root,'js/exercises.js'),'utf8').replace(/^/,''),ctx);
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function ex(id){return DATA.exercises.filter(function(e){return e.id===id})[0]}
function near(a,b,t){return Math.abs(a-b)<=(t||0)+1e-9}
// независимый расчёт: id -> значение
var want={
 'pr1-04':100000*0.05*12,'pr1-05':10000+10000*0.01*30,'pr1-06':365,'pr1-07':100000-100000*0.05*4,'pr1-08':(Math.pow(1.1,12)-1)*100,'pr1-09':Math.pow(6,10),
 'pr2-01':40000*3,'pr2-05':(25000+15000+5000+1000)*3,'pr2-06':(180000-30000)/15000,'pr2-07':80000*0.1*12,'pr2-08':150000/37500,'pr2-09':120000*0.1,'pr2-10':50000*0.3/2,
 'pr3-01':20000/80000*100,'pr3-05':60000*0.4-12000,'pr3-06':120000*0.24/12,'pr3-07':3500-100000*0.36/12,'pr3-08':50000*(0.30-0.12),'pr3-09':300000*(0.24-0.18)-5000
};
Object.keys(want).forEach(function(id){var e=ex(id); ok(e&&e.type==='number'&&near(e.answer,want[id],(e.tolerance||0)),id+' = '+want[id]);});
var c=ex('pr3-10'); ok(c.type==='case'&&near(c.parts[0].answer,(6000+18000)/75000*100)&&near(c.parts[1].answer,60000*0.3/12),'case numbers');
ok(ex('pr3-04').answer===1,'avalanche picks highest rate (Б, 25%)');
['protect-1','protect-2','protect-3'].forEach(function(l){var n=DATA.exercises.filter(function(e){return e.lessonId===l}).length; ok(n>=Rules.lessonExercises.min&&n<=Rules.lessonExercises.max,l+' tasks '+n);});
// варианты: нет мусора, ошибка не равна ответу, для choice всё различно
['protect-scams','protect-cushion','protect-debt'].forEach(function(t){
 DATA.generators[t].forEach(function(g){var bad=0,zero=0;for(var i=0;i<800;i++){var e=Adaptive.makeFromTemplate(t,g);
  if(/NaN|undefined|Infinity/.test(JSON.stringify(e)))bad++;
  if(e.type==='choice'&&(new Set(e.options).size!==e.options.length||e.mistake.option===e.answer||e.mistake.option==null))bad++;
  if(e.type==='number'&&(e.answer<=0&&g.id!=='debt-g'))zero++;
 }
 ok(bad===0&&zero===0,'template '+g.id);});
});
// лавина и снежный ком в вариантах дают разные ответы и верные индексы
var ttt=DATA.generators['protect-debt'],diff=0;
for(var i=0;i<300;i++){var eb=ttt[1].make({pick:function(a){return a[Math.floor(Math.random()*a.length)]},int:function(a,b){return a+Math.floor(Math.random()*(b-a+1))},chance:function(p){return Math.random()<p}});
 var rs=eb.q.match(/под (\\d+)%/g).map(function(s){return +s.match(/\\d+/)[0]}); if(rs[eb.a]!==Math.max.apply(null,rs)||eb.a===0)diff++;}
ok(diff===0,'avalanche variant = highest rate, not the smallest balance');
ok(Validate.run().length===0,'validate');
// доступ: модуль открывается вместе с блоком «Деньги», уроки по порядку
ok(!Adaptive.lessonUnlocked('protect-1'),'locked until base done');
Adaptive.lessonsOfBlock('base').forEach(function(l){Store.completeLesson(l.id,100,true)});
ok(Adaptive.lessonUnlocked('protect-1')&&!Adaptive.lessonUnlocked('protect-2'),'opens with money block, in order');
`,ctx);
