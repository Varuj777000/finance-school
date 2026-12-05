// Уроки business-3 и life-1…3: ответы считаются здесь независимо от данных
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){},createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx; vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!/page-|app\.js|\/exercises\.js$/.test(s)||s.startsWith('data/')).forEach(s=>vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s}));
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function ex(id){return DATA.exercises.filter(function(e){return e.id===id})[0]}
// независимые расчёты (накопления — симуляцией по годам)
function grow(s,r,n){for(var i=0;i<n;i++)s*=1+r;return s}
function annuity(p,r,n){var b=0;for(var i=0;i<n;i++)b=b*(1+r)+p;return b}
var pmt=3000000/annuity(1,0.06,15);
var want={
 'bs3-02':200000+500000-650000,'bs3-04':900000-600000,'bs3-05':30+45-20,'bs3-06':-(100000+50000-120000+40000-110000),'bs3-07':55*20000,'bs3-08':3000000/30*15,'bs3-09':400000*0.24*30/360,
 'lf1-02':500*90,'lf1-03':54000/90,'lf1-05':1000*92-1000*88,'lf1-06':(92-80)/80*100,'lf1-07':99/90,'lf1-08':(1.04*1.1-1)*100,'lf1-09':90000-90000/90*81,
 'lf2-03':80000-15000,'lf2-04':Math.max(0,10000-15000),'lf2-05':0.02*500000,'lf2-06':15000-10000,'lf2-08':600000*2000000/4000000,'lf2-09':6000-0.1*40000,
 'lf3-02':10000*12*30,'lf3-03':grow(100000,0.07,30),'lf3-04':annuity(100000,0.08,10),'lf3-05':grow(2000000,0.05,10),'lf3-06':6000000/20/12,'lf3-07':50000*12/0.04,'lf3-08':grow(1,0.07,40)/grow(1,0.07,30),'lf3-09':(1.09/1.05-1)*100,'lf3-10':pmt
};
Object.keys(want).forEach(function(id){var e=ex(id);ok(e&&e.type==='number'&&Math.abs(e.answer-want[id])<=(e.tolerance||0)+0.006,id+' = '+want[id])});
var c=ex('bs3-10').parts; ok(c[0].answer===150000+600000-700000&&c[1].answer===-(50000+500000-620000)&&c[2].answer===-70000+900000-600000,'case calendar');
var k=ex('lf2-10').parts; ok(k[0].answer===40000-28000&&k[1].answer===0.2*20000&&k[2].answer===12000-4000&&28000+20000-40000===8000,'case insurance');
['business-3','life-1','life-2','life-3'].forEach(function(l){var n=DATA.exercises.filter(function(e){return e.lessonId===l}).length;ok(n>=Rules.lessonExercises.min&&n<=Rules.lessonExercises.max,l+' tasks '+n)});
['business-cash','life-currency','life-insurance','life-longterm'].forEach(function(t){
 ok((DATA.generators[t]||[]).length>=5,'templates for '+t);
 DATA.generators[t].forEach(function(g){var bad=0;for(var i=0;i<600;i++){var e=Adaptive.makeFromTemplate(t,g);
  if(/NaN|undefined|Infinity/.test(JSON.stringify(e))||!(e.answer>0)||e.mistake.value==null)bad++;
 }ok(bad===0,'template '+g.id)});
});
function each(id,fn){var f=Adaptive.findTemplate(id),bad=0;for(var i=0;i<300;i++){var e=Adaptive.makeFromTemplate(f.topicId,f.tpl);var n=(e.question.replace(/ /g,'').match(/\\d+(,\\d+)?/g)||[]).map(function(s){return +s.replace(',','.')});if(!fn(e,n))bad++}ok(bad===0,'recomputed '+id)}
each('cash-a',function(e,n){return e.answer===n[0]+n[1]-n[2]});
each('cash-b',function(e,n){return e.answer===n[0]+n[1]-n[2]});
each('cash-e',function(e,n){return Math.abs(e.answer-n[0]*n[2]/100*n[1]/360)<=0.011});
each('cash-f',function(e,n){return e.answer===-(n[0]+n[1]-n[2]+n[3]-n[4])});
each('cur-c',function(e,n){return e.answer===n[2]*(n[1]-n[0])});
each('cur-e',function(e,n){return Math.abs(e.answer-((1+n[0]/100)*(1+n[1]/100)-1)*100)<=0.011});
each('ins-e',function(e,n){return Math.abs(e.answer-(n[1]-n[2]/100*n[0]))<1e-6});
each('lt-a',function(e,n){return Math.abs(e.answer-grow(n[0],n[2]/100,n[1]))<=1});
each('lt-b',function(e,n){return Math.abs(e.answer-annuity(n[0],n[1]/100,n[2]))<=1});
each('lt-c',function(e,n){return Math.abs(e.answer-grow(n[0],n[1]/100,n[2]))<=1});
ok(Validate.run().length===0,'validate');
Store.reset();
['base','money','thinking'].forEach(function(b){Adaptive.lessonsOfBlock(b).forEach(function(l){Store.completeLesson(l.id,100,true)})});
ok(Adaptive.lessonUnlocked('life-1')&&!Adaptive.lessonUnlocked('life-2')&&!Adaptive.lessonUnlocked('business-3'),'opens with spec block, in order');
`,ctx);
