// Модуль «Числа и графики»: ответы считаются здесь независимо от данных; «липкая» блокировка блоков
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){},createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx; vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!/page-|app\.js|\/exercises\.js$/.test(s)||s.startsWith('data/')).forEach(s=>vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s}));
vm.runInContext(fs.readFileSync(path.join(root,'js/exercises.js'),'utf8'),ctx);
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function ex(id){return DATA.exercises.filter(function(e){return e.id===id})[0]}
function near(a,b,t){return Math.abs(a-b)<=(t||0)+1e-9}
var want={
 'nm1-01':180/2,'nm1-03':18/240*100,'nm1-04':300/4*6,'nm1-05':4*50000/100000,'nm1-07':2400/3*7,'nm1-08':320/100*6.5*55,'nm1-09':450*(600/300),'nm1-10':90000/5*3,
 'nm2-01':(4+5+3+4+4)/5,'nm2-02':5,'nm2-04':(4+8)/2,'nm2-05':(40+42+45+48+200)/5,'nm2-07':82*5-80*4,'nm2-08':(160*20+170*5)/25,'nm2-09':(50000*10-150000)/9,'nm2-10':(30*40000+10*120000)/40,
 'nm3-02':80000/4,'nm3-03':72/360*100,'nm3-05':(50-45)/50*100,'nm3-07':299*12,'nm3-08':48000*135/360,'nm3-09':(120-100)/100*100
};
Object.keys(want).forEach(function(id){var e=ex(id); ok(e&&e.type==='number'&&near(e.answer,want[id],(e.tolerance||0)),id+' = '+want[id]);});
// медиана и мода перебором
var med=function(a){var s=a.slice().sort(function(x,y){return x-y}),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2};
ok(med([3,9,4,7,5])===ex('nm2-02').answer,'median odd');
var cnt={};[2,3,3,5,3,7].forEach(function(v){cnt[v]=(cnt[v]||0)+1}); var mode=+Object.keys(cnt).sort(function(a,b){return cnt[b]-cnt[a]})[0];
ok(ex('nm2-03').options[ex('nm2-03').answer]==='3'&&mode===3,'mode');
ok(med([40,42,45,48,200])===45&&ex('nm2-06').options[ex('nm2-06').answer].indexOf('45')>0,'median salary choice');
ok(Math.round(Math.log(4980*2012)/Math.LN10)===7&&ex('nm3-04').options[ex('nm3-04').answer]==='10 000 000','order of magnitude');
ok(ex('nm1-02').options[ex('nm1-02').answer]==='1 л за 320 ₽'&&Math.min(95*4,170*2,320)===320,'juice best unit price');
ok(ex('nm1-06').options[ex('nm1-06').answer].indexOf('30')>0&&360/30<130/10,'eggs');
var c=ex('nm3-10'); ok(c.type==='case'&&near(c.parts[1].answer,1/6*100,c.parts[1].tolerance)&&near(c.parts[2].answer,200*0.35),'case numbers');
['numbers-1','numbers-2','numbers-3'].forEach(function(l){var n=DATA.exercises.filter(function(e){return e.lessonId===l}).length; ok(n>=Rules.lessonExercises.min&&n<=Rules.lessonExercises.max,l+' tasks '+n);
 var ls=Adaptive.lesson(l); ok(ls.sections.length>=3&&ls.sections.every(function(s){return s.check}),l+' sections have check');});
// генераторы: не меньше 5 на тему, чистый вывод
['numbers-ratio','numbers-average','numbers-charts'].forEach(function(t){
 ok(DATA.generators[t].length>=5,t+' templates '+DATA.generators[t].length);
 DATA.generators[t].forEach(function(g){var bad=0;for(var i=0;i<800;i++){var e=Adaptive.makeFromTemplate(t,g);
  if(/NaN|undefined|Infinity/.test(JSON.stringify(e)))bad++;
  if(e.type==='choice'&&(new Set(e.options).size!==e.options.length||e.mistake.option===e.answer||e.mistake.option==null))bad++;
  if(e.type==='number'&&!(e.answer>0))bad++;
  if(e.type==='number'&&e.mistake&&e.mistake.value!=null&&near(e.mistake.value,e.answer,Math.max(e.tolerance||0,e.mistake.tolerance||0)))bad++;
 } ok(bad===0,'template '+g.id);});
});
// независимая проверка отдельных шаблонов
(function(){var R={pick:function(a){return a[Math.floor(Math.random()*a.length)]},int:function(a,b){return a+Math.floor(Math.random()*(b-a+1))},chance:function(p){return Math.random()<p}};
 var bad=0,T=DATA.generators['numbers-average'];
 for(var i=0;i<300;i++){var e=T[2].make(R),xs=e.q.match(/ряда: (.*)\\.$/)[1].split(', ').map(Number); if(med(xs)!==e.a)bad++;}
 ok(bad===0,'avg-c median independent');
 bad=0;var C=DATA.generators['numbers-charts'];
 for(i=0;i<300;i++){var e2=C[2].make(R),n=e2.q.match(/\\d+/g).map(Number);var A=n[1],B=n[2];if(Math.abs((B-A)/A*100-e2.a)>0.1)bad++;}
 ok(bad===0,'chart-c growth independent');
 bad=0;var Rt=DATA.generators['numbers-ratio'];
 for(i=0;i<300;i++){var e3=Rt[4].make(R),m=e3.q.match(/1 : ([\\d ]+)\\. Отрезок на карте — (\\d+)/),N=+m[1].replace(/ /g,''),cm=+m[2];if(Math.abs(cm*N/100000-e3.a)>0.001)bad++;}
 ok(bad===0,'ratio-e scale independent');
})();
ok(Validate.run().length===0,'validate '+Validate.run().join(' | '));
// «липкая» блокировка: блок «Деньги» не закрывается, если в нём уже есть прогресс
ok(!Adaptive.blockUnlocked('money'),'money locked at start');
['percent-1','percent-2','percent-3','percent-4','percent-5','percent-6'].forEach(function(l){Store.completeLesson(l,100,true)});
ok(!Adaptive.blockUnlocked('money'),'new numbers lessons keep money closed for a fresh student');
['numbers-1','numbers-2','numbers-3'].forEach(function(l){Store.completeLesson(l,100,true)});
ok(Adaptive.blockUnlocked('money'),'money opens after all base lessons');
`,ctx);
vm.runInContext(`
// старый ученик: прошёл percent и money-1 до появления numbers (numbers не пройден)
Store.reset();
['percent-1','percent-2','percent-3','percent-4','percent-5','percent-6'].forEach(function(l){Store.completeLesson(l,100,true)});
ok(!Adaptive.blockUnlocked('money'),'before: closed');
Store.completeLesson('numbers-1',100,true); Store.completeLesson('numbers-2',100,true); Store.completeLesson('numbers-3',100,true);
Store.completeLesson('money-1',100,true);
// имитируем добавление нового урока в «База»: pct падает
DATA.lessons.push({id:'tmp-x',moduleId:'numbers',topic:'numbers-charts',minutes:1,title:'t',lead:'l',sections:[{title:'s',html:'<p>x</p>'}]});
ok(Adaptive.blockStats('base').pct<100,'base pct dropped');
ok(Adaptive.blockUnlocked('money'),'sticky: money stays open (finished lesson)');
DATA.lessons.pop();
// только ответы по темам блока
Store.reset();
ok(!Adaptive.blockUnlocked('money'),'reset: closed');
Store.recordAnswer({exId:'x1',topicId:'money-inflation',correct:true,difficulty:1});
ok(Adaptive.blockUnlocked('money'),'sticky: money open by answers on its topics');
ok(!Adaptive.blockUnlocked('thinking'),'thinking still closed');
`,ctx);
