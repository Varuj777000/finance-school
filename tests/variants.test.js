// Варианты логики и Excel: ответы логики пересчитываются здесь по тексту задачи, независимо от шаблона
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={window:{},console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},document:{getElementById:()=>null,addEventListener(){},createElement:()=>({})},location:{search:''},URLSearchParams};
ctx.window=ctx; vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>!/page-|app\.js|\/exercises\.js$/.test(s)||s.startsWith('data/')).forEach(s=>vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s}));
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var N=400, logic=DATA.topics.filter(function(t){return t.kind==='logic'}), excel=DATA.topics.filter(function(t){return t.tool==='excel'});
function each(id,fn){var f=Adaptive.findTemplate(id),bad=0,last='';for(var i=0;i<N;i++){var e=Adaptive.makeFromTemplate(f.topicId,f.tpl);if(!fn(e)){bad++;last=e.question}}ok(bad===0,'recomputed '+id+(bad?' bad '+bad+': '+last:''))}
function nums(q){return (q.replace(/ /g,'').match(/-?\\d+/g)||[]).map(Number)}
logic.forEach(function(t){ok((DATA.generators[t.id]||[]).length>=2,'templates for '+t.id)});
excel.forEach(function(t){ok((DATA.generators[t.id]||[]).length>=3,'templates for '+t.id)});
logic.forEach(function(t){DATA.generators[t.id].forEach(function(g){var bad=0;for(var i=0;i<N;i++){var e=Adaptive.makeFromTemplate(t.id,g);
 if(/NaN|undefined|Infinity/.test(JSON.stringify(e)))bad++;
 if(!e.hints||e.hints.length!==2||e.hints[0]===e.hints[1])bad++;
 if(e.lessonId)bad++;
 if(e.type==='choice'&&(new Set(e.options).size!==e.options.length||e.mistake.option===e.answer))bad++;
 if(e.type==='number'&&e.answer>=10&&e.hints.some(function(h){return h.indexOf(String(e.answer))>=0}))bad++;
}ok(bad===0,'clean '+g.id)})});
function seriesNums(q){return q.split(':')[1].replace(/, …/,'').split(',').map(function(s){return +s.replace('−','-')})}
each('lgs-a',function(e){var t=seriesNums(e.question);return e.answer===t[3]+(t[1]-t[0])});
each('lgs-b',function(e){var t=seriesNums(e.question);return e.answer===t[3]*t[1]/t[0]});
each('lgs-c',function(e){var t=seriesNums(e.question);var d=t[2]-t[1]-(t[1]-t[0]);return e.answer===t[4]+t[4]-t[3]+d});
each('lgq-c',function(e){var t=seriesNums(e.question);return e.answer===t[4]+t[5]});
each('lgc-a',function(e){var n=nums(e.question);return e.answer===n[0]-(n[1]+n[2]-n[3])});
each('lgc-b',function(e){var n=nums(e.question);return e.answer===n[1]+n[2]-n[0]});
each('lgp-b',function(e){var n=nums(e.question)[0];var c=0;for(var m=0;m<(1<<n);m++)if(m)c++;return Math.abs(e.answer-c/(1<<n)*100)<=0.01});
each('lgw-a',function(e){var n=nums(e.question)[0],k=0;while(Math.pow(3,k)<n)k++;return e.answer===k});
each('lgw-b',function(e){var m=e.question.match(/Есть (\\d+) мешков.*по (\\d+) г, в остальных — по (\\d+) г.*вес ([\\d ]+) г/),n=+m[1],hi=+m[2],lo=+m[3],W=+m[4].replace(/ /g,'');return e.answer===(W-lo*n*(n+1)/2)/(hi-lo)});
each('lgr-b',function(e){return e.answer===7-nums(e.question)[1]});
// рыцари и лжецы: разбираем условие и перебираем заново
function liars(q){var names=['Аня','Боря','Вера'],st=names.map(function(n){return q.match(new RegExp(n+': «([^»]+)»'))[1]}),sols=[];
 for(var m=0;m<8;m++){var g=[m&1,(m>>1)&1,(m>>2)&1],sum=g[0]+g[1]+g[2];
  var good=st.every(function(s,i){var c=s.match(/ровно (\\d)/),v;if(c)v=sum===+c[1];else if(/нет рыцарей/.test(s))v=sum===0;else{var p=s.split(' — ');v=g[names.indexOf(p[0])]===(p[1]==='рыцарь'?1:0)}return v===(g[i]===1)});
  if(good)sols.push(g)}return sols}
each('lgl-b',function(e){var s=liars(e.question);return s.length===1&&e.answer===s[0][0]+s[0][1]+s[0][2]});
each('lgl-a',function(e){var s=liars(e.question),who=['Аня','Боря','Вера'].indexOf(e.question.match(/Кто (\\S+)\\?/)[1]);return s.length===1&&e.options[e.answer]===(s[0][who]?'Рыцарь':'Лжец')});
// дедукция: перебор всех порядков
function race(e){var names=e.options,n=names.length,clues=e.question.split('ничьих нет. ')[1].split(' Кто пришёл')[0],place=+e.question.match(/Кто пришёл (\\d)/)[1];
 var parts=clues.split('.').map(function(s){return s.trim()}).filter(Boolean),sols=[];
 (function go(p,left){if(!left.length){var okk=parts.every(function(c){var m=c.match(/^(\\S+) финишировал\\(а\\) (раньше, чем|сразу перед) (\\S+)$/),x=p.indexOf(m[1]),y=p.indexOf(m[3]);return m[2]==='раньше, чем'?x<y:x+1===y});if(okk)sols.push(p);return}left.forEach(function(v,i){go(p.concat(v),left.slice(0,i).concat(left.slice(i+1)))})})([],names.slice());
 return sols.length===1&&sols[0][place-1]===names[e.answer]}
each('lgd-a',race);each('lgd-b',race);
// серия
Store.reset(); var S=Adaptive.buildSeries('logic-liars',5); ok(S.length===5&&S.every(function(x){return !x.generated}),'fresh series has no variants');
DATA.logic.filter(function(e){return e.topic==='logic-liars'}).forEach(function(e){Store.recordAnswer({exId:e.id,topicId:e.topic,correct:true})});
var gen=0,over=0; for(var i=0;i<100;i++){var s=Adaptive.buildSeries('logic-liars',5,Math.random),c={};gen+=s.filter(function(x){return x.generated}).length;s.forEach(function(x){if(x.generated){c[x.id]=(c[x.id]||0)+1;if(c[x.id]>Rules.logic.seriesMaxPerTemplate)over++}});if(s.length!==5)over++}
ok(gen>200,'known tasks replaced by variants ('+gen+')'); ok(over===0,'template cap and series length');
// Excel: эталон проходит, числа и ошибочная подстановка — нет
excel.forEach(function(t){DATA.generators[t.id].forEach(function(g){var bad=0,msg='';for(var i=0;i<120;i++){var e=Adaptive.makeFromTemplate(t.id,g);
 var ref=Sheet.checkTask(e,Sheet.referenceModel(e)); if(!ref.ok){bad++;msg=ref.reasons.join(' ')}
 var ch=Sheet.buildTaskModel(e); Object.keys(e.expect).forEach(function(a){ch.setRaw(a,e.expect[a])}); if(Sheet.checkTask(e,ch).ok){bad++;msg='cheat'}
 if(e.type!=='sheet'||!e.generated||e.difficulty<1||e.difficulty>Rules.sheet.levels){bad++;msg='shape'}
 if(e.mistake.value!=null){var ek=e.mistake.cell,tol=e.tolerance!=null?e.tolerance:Rules.sheet.defaultTolerance;if(Math.abs(e.mistake.value-e.expect[ek])<=tol){bad++;msg='mistake=answer'}}
}ok(bad===0,'sheet '+g.id+(bad?' '+bad+': '+msg:''))})});
// независимая проверка финансовых шаблонов через простую симуляцию
each('xn-a',function(e){var S=e.sheet.cells.B1,i=e.sheet.cells.B2/12,n=e.sheet.cells.B3,b=S,p=e.expect.B5;for(var k=0;k<n;k++)b=b*(1+i)-p;return Math.abs(b)<1});
each('xn-b',function(e){var p=e.sheet.cells.B1,i=e.sheet.cells.B2/12,n=e.sheet.cells.B3*12,b=0;for(var k=0;k<n;k++)b=b*(1+i)+p;return Math.abs(b-e.expect.B5)<0.02});
each('xa-c',function(e){var c=e.sheet.cells,x=e.expect.B6,v=c.B1+c.B2/(1+x)+c.B3/Math.pow(1+x,2)+c.B4/Math.pow(1+x,3);return Math.abs(v)<5});
// варианты Excel не попадают в обычную тренировку и тетрадь умеет их распознать
ok(Adaptive.isSheetEntry('gen-xb-a')&&!Adaptive.isSheetEntry('gen-lgs-a')&&Adaptive.isSheetEntry('x1-01'),'isSheetEntry');
var bs=0;Adaptive.lessonsOfBlock('base').forEach(function(l){Store.completeLesson(l.id,100,true)});for(var j=0;j<30;j++)bs+=Adaptive.buildSession({minutes:60}).tasks.filter(function(x){return x.type==='sheet'||DATA.topics.filter(function(t){return t.id===x.topic})[0].kind==='logic'}).length;
ok(bs===0,'training has neither sheets nor logic variants');
ok(Validate.run().length===0,'validate');
`,ctx);
