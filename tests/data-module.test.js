// Модуль «Данные и решения»: ответы считаются здесь независимо от данных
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
 'da1-03':900/1200*100,'da1-04':400/20000*100,'da1-05':20/50*100,'da1-06':(7/10-0.5)*100,'da1-08':100/Math.sqrt(2500),
 'da1-09':Math.pow(100/2.5,2),'da1-10':136/170*100,
 'da2-04':(210/300-350/700)*100,'da2-05':60+0.5*(100-60),'da2-07':(100+0.4*(40-100))-40,'da2-08':0.7*0.7*100,'da2-10':80*0.05,
 'da3-02':60/80*100,'da3-03':(260-200)/200*100,'da3-04':(4-2)/4*100,'da3-05':(4-2)/10,'da3-07':80-80*0.25,'da3-08':1/((4-2)/1000),'da3-09':30/130*100
};
Object.keys(want).forEach(function(id){var e=ex(id); ok(e&&e.type==='number'&&near(e.answer,want[id],(e.tolerance||0)),id+' = '+want[id]);});
var c=ex('da3-10'); ok(c.type==='case'&&c.parts.length>=Rules.cases.minParts,'case parts');
ok(near(c.parts[0].answer,50/500*100)&&near(c.parts[1].answer,((50-30)/50)*100)&&near(c.parts[2].answer,(50/500-30/500)*100),'case numbers');
['data-1','data-2','data-3'].forEach(function(l){var n=DATA.exercises.filter(function(e){return e.lessonId===l}).length; ok(n>=Rules.lessonExercises.min&&n<=Rules.lessonExercises.max,l+' tasks '+n);});
ok(DATA.lessons.filter(function(l){return l.moduleId==='data'}).every(function(l){return l.sections.every(function(s){return !!s.check})}),'check в каждом разделе');
ok(DATA.modules.some(function(m){return m.id==='data'&&m.blockId==='thinking'}),'модуль data в блоке thinking');
['data-sample','data-cause','data-decide'].forEach(function(t){
 ok(DATA.generators[t].length>=5,t+' шаблонов: '+DATA.generators[t].length);
 DATA.generators[t].forEach(function(g){var bad=0;for(var i=0;i<800;i++){var e=Adaptive.makeFromTemplate(t,g);
  if(/NaN|undefined|Infinity/.test(JSON.stringify(e)))bad++;
  if(e.type==='choice'&&(new Set(e.options).size!==e.options.length||e.mistake.option===e.answer))bad++;
  if(e.type==='number'&&!(e.answer>0))bad++;
 }
 ok(bad===0,'template '+g.id);});
});
// независимая проверка формул шаблонов: разбираем число из текста вопроса и пересчитываем
function mkR(){return {pick:function(a){return a[Math.floor(Math.random()*a.length)]},int:function(a,b){return a+Math.floor(Math.random()*(b-a+1))},chance:function(p){return Math.random()<p},f:DATA.genHelpers.f,round:DATA.genHelpers.round,yrs:DATA.genHelpers.yrs}}
function tpl(t,id){return DATA.generators[t].filter(function(g){return g.id===id})[0]}
var R=mkR(),bad=0;
for(var i=0;i<300;i++){
 var e=tpl('data-sample','dsa-e').make(R),n=+e.q.match(/n = ([\\d ]+)\\?/)[1].replace(/ /g,''); if(Math.abs(e.a-100/Math.sqrt(n))>0.01)bad++;
 e=tpl('data-decide','dde-g').make(R); var p=+e.q.match(/на (\\d+)% больше/)[1]; if(Math.abs(e.a-p/(100+p)*100)>0.1)bad++;
 e=tpl('data-decide','dde-f').make(R); var nums=e.q.match(/с (\\d+) до (\\d+) случаев/); if(Math.abs(e.a-1000/(nums[1]-nums[2]))>1e-9)bad++;
 e=tpl('data-cause','dca-e').make(R); var rr=+e.q.match(/r = ([\\d,]+)/)[1].replace(',','.'); if(Math.abs(e.a-rr*rr*100)>0.1)bad++;
 e=tpl('data-decide','dde-c').make(R); var m=e.q.match(/— (\\d+) случаев на 1 000, с добавкой — (\\d+)/); if(Math.abs(e.a-(m[1]-m[2])/m[1]*100)>0.1)bad++;
}
ok(bad===0,'формулы шаблонов совпадают с независимым расчётом');
ok(Validate.run().length===0,'validate '+Validate.run().slice(0,3).join(' | '));
`,ctx);
