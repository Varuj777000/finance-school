const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var spots=DATA.exercises.filter(function(e){return e.type==='spot'});
ok(spots.length>=12,'задач spot: '+spots.length);
// по задаче в каждом модуле, кроме excel
var mods={percent:0,numbers:0,money:0,protect:0,thinking:0,data:0,invest:0,business:0,life:0};
spots.forEach(function(e){var l=Adaptive.lesson(e.lessonId);if(l&&mods[l.moduleId]!==undefined)mods[l.moduleId]++});
ok(Object.keys(mods).every(function(k){return mods[k]>=1}),'spot в каждом модуле: '+JSON.stringify(mods));
ok(Validate.run().length===0,'Validate без ошибок');
// в уроках 8–10 задач
var cnt={};DATA.exercises.forEach(function(e){if(e.lessonId&&Adaptive.lesson(e.lessonId).moduleId!=='excel')cnt[e.lessonId]=(cnt[e.lessonId]||0)+1});
ok(Object.keys(cnt).every(function(k){return cnt[k]>=Rules.lessonExercises.min&&cnt[k]<=Rules.lessonExercises.max}),'8–10 задач в каждом уроке');
// позиция ошибки не угадывается: ни один индекс answer не встречается чаще 40%
var pos={};spots.forEach(function(e){pos[e.answer]=(pos[e.answer]||0)+1});
ok(Object.keys(pos).every(function(k){return pos[k]/spots.length<=0.4})&&pos[0]>=2&&Object.keys(pos).length>=4,'позиции ошибки распределены: '+JSON.stringify(pos));
// проверка ответа
var s=spots[0], wrong=(s.answer+1)%s.work.length;
ok(Exercises.check(s,s.answer).correct===true,'верная строка принята');
ok(Exercises.check(s,wrong).correct===false,'другая строка отклонена');
ok(Exercises.check(s,'1').invalid===true&&Exercises.check(s,null).invalid===true,'нечисловой ввод невалиден');
ok(Exercises.check(s,s.mistake.option).matchedMistake===true,'частая ошибка распознаётся');
ok(Exercises.check(s,s.answer).matchedMistake===false,'верный выбор — не ошибка');
ok(/^Строка \\d+: /.test(Exercises.answerText(s))&&Exercises.answerText(s).indexOf(s.work[s.answer])>0,'answerText: строка с номером');
ok(Exercises.pickText(s,0)==='Строка 1: '+s.work[0],'pickText для тетради');
// подсказки не выдают номер ошибочной строки и шаги разбора
ok(spots.every(function(e){var h=Exercises.hintsFor(e);return h.length>=1&&h.every(function(x){return x.t.indexOf(e.work[e.answer])<0&&!/\\d-й строк|строк[аеи] \\d/i.test(x.t)&&e.steps.every(function(st){return x.t.indexOf(st)<0})})}),'hintsFor не палит ответ');
// валидатор ловит битые задачи
function bad(mod,name){var n=DATA.exercises.length,e=JSON.parse(JSON.stringify(spots[0]));e.id='zz-bad';mod(e);DATA.exercises.push(e);var r=Validate.run();DATA.exercises.pop();ok(r.some(function(x){return String(x).indexOf('zz-bad')>=0}),'валидатор ловит: '+name)}
bad(function(e){e.work=e.work.slice(0,2)},'мало строк');
bad(function(e){e.work=e.work.concat(['a','b','c','d'])},'много строк');
bad(function(e){e.answer=e.work.length},'answer вне диапазона');
bad(function(e){e.answer=-1},'отрицательный answer');
bad(function(e){e.mistake.option=e.answer},'mistake.option = answer');
bad(function(e){e.mistake.option=9},'mistake.option вне диапазона');
bad(function(e){delete e.mistake.option},'нет mistake.option');
bad(function(e){e.work[1]=''},'пустая строка');
`,ctx);
