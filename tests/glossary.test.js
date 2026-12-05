const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'lesson.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises|js\/glossary/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
// все HTML подключают словарь данных
const pages=fs.readdirSync(root).filter(f=>/\.html$/.test(f));
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var G=DATA.glossary, R=Rules.glossary;
ok(Validate.run().length===0,'validate clean: '+Validate.run().slice(0,3).join(' | '));
ok(G.length>=R.minTerms&&G.length<=R.maxTerms,'terms count '+G.length);
var ids={}; ok(G.every(function(g){var d=ids[g.id];ids[g.id]=1;return !d}),'unique ids');
ok(G.every(function(g){return g.term&&g.def&&Adaptive.lesson(g.lessonId)}),'term/def/lesson present');
var forms={},dup=[]; G.forEach(function(g){var own={};[g.term].concat(g.aliases||[]).forEach(function(f){var k=Glossary.norm(f);if(own[k])return;own[k]=1;if(forms[k])dup.push(k);forms[k]=g.id})}); ok(dup.length===0,'no duplicate forms '+dup);
// валидатор ловит ошибки
var saved=DATA.glossary.slice();
DATA.glossary=saved.concat([{id:'percent',term:'x',def:'y',aliases:[],lessonId:'percent-1'}]); ok(Validate.run().some(function(p){return /id повторяется/.test(p)}),'duplicate id caught');
DATA.glossary=saved.concat([{id:'zz',term:'',def:'y',lessonId:'percent-1'}]); ok(Validate.run().some(function(p){return /пустой term/.test(p)}),'empty term caught');
DATA.glossary=saved.concat([{id:'zz',term:'тест',def:'',lessonId:'percent-1'}]); ok(Validate.run().some(function(p){return /пустое определение/.test(p)}),'empty def caught');
DATA.glossary=saved.concat([{id:'zz',term:'тест',def:'y',lessonId:'nope'}]); ok(Validate.run().some(function(p){return /не существует/.test(p)}),'unknown lesson caught');
DATA.glossary=saved.concat([{id:'zz',term:'ИНФЛЯЦИЯ',def:'y',lessonId:'percent-1'}]); ok(Validate.run().some(function(p){return /уже есть у термина/.test(p)}),'term repeated (case) caught');
DATA.glossary=saved.concat([{id:'zz',term:'тест',def:'y',aliases:['Вычета'],lessonId:'percent-1'}]); ok(Validate.run().some(function(p){return /уже есть у термина «deduction»/.test(p)}),'alias repeated caught');
DATA.glossary=saved; ok(Validate.run().length===0,'validate clean again');
// поиск
var s=function(q){return Glossary.search(q).map(function(g){return g.id})};
ok(s('').length===G.length,'empty query: all');
ok(s('ИНФЛЯЦИЯ').indexOf('inflation')>=0,'search ignores case');
ok(s('налог на добавленную').join()==='vat','search by alias: '+s('налог на добавленную'));
ok(s('  франшиз ').indexOf('deductible')>=0,'search trims, partial');
ok(s('ссылку').indexOf('abs-ref')>=0,'search by inflected alias');
ok(s('абракадабра').length===0,'nothing found');
ok(Glossary.norm('ЁЖ  Ёлка')==='еж елка','norm: ё and spaces');
ok(s('безубыточн').indexOf('breakeven')>=0,'search by stem');
var sorted=Glossary.sorted().map(function(g){return Glossary.fold(g.term)}); var okS=true; for(var i=1;i<sorted.length;i++) if(sorted[i-1].localeCompare(sorted[i],'ru')>0) okS=false; ok(okS,'alphabetical');
// подсветка: границы слов, длинная форма, повторы
var f=function(t,u){return Glossary.find(t,u||{})};
var m=f('Сложный процент растёт'); ok(m&&m.id==='compound-interest'&&m.start===0&&m.end===15,'longest phrase wins over "процент"');
m=f('ставка 5 процентов в год'); ok(m&&m.id==='percent','inflected form found');
ok(f('рекламе')===null&&f('в акционерном обществе')===null,'no match inside other words');
m=f('Это не маржа, а Наценка'); ok(m&&m.id==='margin','earliest term first');
ok(f('Это не маржа',{margin:true})===null,'used term skipped');
m=f('рост на 2 п.п., а не %'); ok(m&&m.id==='pp','abbreviation with dots');
m=f('ЁЖ ёлочки инфляцией'); ok(m&&m.id==='inflation'&&m.start===10,'offset kept with ё/case');
`,ctx);
for (const p of pages) console.log((fs.readFileSync(path.join(root,p),'utf8').includes('data/glossary.js')?'OK  ':'FAIL')+' '+p+' includes data/glossary.js');
const pg=fs.readFileSync(path.join(root,'glossary.html'),'utf8'); console.log((/js\/glossary\.js/.test(pg)&&/js\/page-glossary\.js/.test(pg)?'OK  ':'FAIL')+' glossary.html scripts');
