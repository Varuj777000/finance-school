const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'budget.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises|js\/budget/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function near(a,b,e){return Math.abs(a-b)<=(e||1e-9)}
function seq(a){var i=0;return function(){return a[i++%a.length]}}
var L=function(id,name,cat,amount){return {id:id,name:name,cat:cat,amount:amount}};
var b={income:[{id:'i1',name:'Зарплата',amount:80000},{id:'i2',name:'Подработка',amount:20000}],
 expenses:[L('e1','Аренда','housing',30000),L('e2','Еда','food',15000),L('e3','Кафе','fun',10000),L('e4','Отложить','save',15000)],
 goal:{name:'Ноутбук',target:120000,saved:20000,monthly:0,rate:12,inflation:6}};
ok(Validate.run().length===0,'validate clean (incl. budget rules)');

// ---------- итоги: считаем вручную ----------
var t=Budget.totals(b);
ok(t.income===100000&&t.spent===55000&&t.saved===15000&&t.free===30000&&t.deficit===0,'totals: income 100000, spent 55000, saved 15000, free 30000 ('+JSON.stringify(t)+')');
ok(t.savings===45000&&near(t.rate,0.45)&&t.need===45000&&t.want===10000,'savings = saved + positive free = 45000, rate 45%, need 45000, want 10000');
var sp=Budget.split(b); ok(near(sp.need,0.45)&&near(sp.want,0.10)&&near(sp.save,0.45),'split 45/10/45');
// дефицит
var d={income:[{id:'a',amount:50000}],expenses:[L('x','','housing',40000),L('y','','fun',15000),L('z','','save',5000)],goal:b.goal};
var td=Budget.totals(d); ok(td.free===-10000&&td.deficit===10000&&td.savings===0&&td.rate===0,'deficit: spending alone exceeds income -> nothing can be saved (savings 0, rate 0)');
var d2={income:[{id:'a',amount:50000}],expenses:[L('x','','housing',40000),L('z','','save',15000)],goal:b.goal};
var td2=Budget.totals(d2); ok(td2.free===-5000&&td2.deficit===5000&&td2.savings===10000&&near(td2.rate,0.2),'deficit with partial saving: plan 15000 but only 10000 available -> savings 10000, rate 20%');
var d3={income:[{id:'a',amount:50000}],expenses:[L('x','','housing',40000),L('z','','save',5000)],goal:b.goal};
var td3=Budget.totals(d3); ok(td3.free===5000&&td3.savings===10000&&near(td3.rate,0.2),'no deficit: planned 5000 + free 5000 = 10000');
ok(Budget.split({income:[],expenses:[L('x','','food',100)]})===null,'split without income -> null');
ok(Budget.totals({income:[],expenses:[]}).rate===null,'rate null without income');
// категории
var bc=Budget.byCategory(b); ok(bc.map(function(x){return x.cat.id}).join()==='housing,food,save,fun','byCategory sorted desc: '+bc.map(function(x){return x.cat.id}));
ok(near(bc[0].share,0.3)&&bc[0].amount===30000,'share of income = 30%');
ok(Budget.category('nope').id==='other','unknown category -> other');
ok(Budget.byCategory({income:[],expenses:[L('x','','food',100)]})[0].share===null,'share null without income');

// ---------- срок цели: независимые формулы ----------
// 1) без процентов: ceil((T-S)/M)
[[120000,20000,45000],[100000,0,7000],[50000,49999,1],[1000,0,333.34]].forEach(function(c){ var T=c[0],S=c[1],M=c[2]; var r=Budget.monthsToGoal({target:T,saved:S,monthly:M,rate:0,inflation:0}); var exp=Math.ceil((T-S)/M-1e-9); ok(r&&r.months===exp,'no interest: T='+T+' S='+S+' M='+M+' -> '+exp+' (got '+(r&&r.months)+')'); });
// 2) с процентами (ставка/12, взнос в конце месяца): (1+r)^n >= (T r + M)/(S r + M)  => n = ceil(ln(...)/ln(1+r))
[[120000,20000,45000,12],[500000,10000,15000,8],[1000000,0,20000,15],[200000,50000,5000,24]].forEach(function(c){ var T=c[0],S=c[1],M=c[2],R=c[3]/100/12; var n=Math.ceil(Math.log((T*R+M)/(S*R+M))/Math.log(1+R)-1e-9); var r=Budget.monthsToGoal({target:T,saved:S,monthly:M,rate:c[3],inflation:0}); ok(r&&r.months===n,'compound closed form: T='+T+' M='+M+' rate='+c[3]+'% -> '+n+' (got '+(r&&r.months)+')'); });
// 3) с инфляцией: отдельный простой цикл (не копия кода модуля)
function brute(T,S,M,rate,infl){ var bal=S, r=rate/1200, g=Math.pow(1+infl/100,1/12); for(var n=0;n<=600;n++){ var price=T*Math.pow(g,n); if(bal>=price-1e-9) return {n:n,price:price}; bal=bal*(1+r)+M; } return null; }
var seeds=[[120000,20000,45000,12,6],[300000,30000,8000,0,10],[300000,30000,8000,9,4],[80000,0,3000,5,12],[900000,100000,20000,7,15]];
seeds.forEach(function(c){ var e=brute(c[0],c[1],c[2],c[3],c[4]), r=Budget.monthsToGoal({target:c[0],saved:c[1],monthly:c[2],rate:c[3],inflation:c[4]}); ok(e&&r&&r.months===e.n&&near(r.price,e.price,1e-6),'inflation brute force '+JSON.stringify(c)+' -> '+(e&&e.n)); });
// свойства
var m0=Budget.monthsToGoal({target:100000,saved:0,monthly:5000,rate:0,inflation:0}).months, m1=Budget.monthsToGoal({target:100000,saved:0,monthly:5000,rate:10,inflation:0}).months, m2=Budget.monthsToGoal({target:100000,saved:0,monthly:5000,rate:10,inflation:8}).months, m3=Budget.monthsToGoal({target:100000,saved:0,monthly:5000,rate:0,inflation:8}).months;
ok(m1<=m0&&m2>=m1&&m3>=m0&&m2<=m3,'deposit speeds up, inflation slows down: '+[m0,m1,m2,m3].join(' / '));
ok(Budget.monthsToGoal({target:1000,saved:1000,monthly:0,rate:0,inflation:0}).months===0,'already saved -> 0 months');
ok(Budget.monthsToGoal({target:1000,saved:2000,monthly:0,rate:0,inflation:50}).months===0,'saved above target -> 0');
ok(Budget.monthsToGoal({target:1000,saved:10,monthly:0,rate:0,inflation:0})===null,'no saving, no interest -> unreachable');
ok(Budget.monthsToGoal({target:0,saved:0,monthly:100,rate:0,inflation:0})===null,'no target -> null');
ok(Budget.monthsToGoal({target:1000000,saved:0,monthly:100,rate:0,inflation:0})===null,'beyond maxMonths -> null');
ok(Budget.monthsToGoal({target:100000,saved:0,monthly:1000,rate:0,inflation:30})===null,'inflation outruns savings -> null');
var onlyInterest=Budget.monthsToGoal({target:2000,saved:1000,monthly:0,rate:12,inflation:0}); ok(onlyInterest&&onlyInterest.months===Math.ceil(Math.log(2)/Math.log(1.01)-1e-9),'only interest on savings: '+(onlyInterest&&onlyInterest.months));
// сценарии
var sc=Budget.goalScenarios(b); ok(sc.monthly===45000&&sc.rows.length===4,'scenarios: auto monthly = savings 45000');
ok(sc.rows[0].result.months===Math.ceil(100000/45000),'scenario 1 = ceil(100000/45000)=3');
b.goal.monthly=10000; sc=Budget.goalScenarios(b); ok(sc.monthly===10000,'explicit monthly overrides auto');
ok(sc.rows[0].result.months===10&&sc.rows[2].result.months<=10&&sc.rows[3].result.months>=sc.rows[2].result.months,'scenarios ordered: home 10, deposit <=10, deposit+infl >= deposit');
b.goal.monthly=0;

// ---------- советы ----------
var ins=Budget.insights(b); var txt=ins.map(function(x){return x.text}).join(' | ');
ok(ins[0]&&Budget.insights({income:[],expenses:[],goal:{}})[0].kind==='info','no income -> single info');
ok(ins.some(function(x){return x.kind==='ok'&&/45/.test(x.text)}),'savings 45% -> ok message');
ok(!ins.some(function(x){return /Обязательные расходы/.test(x.text)}),'need 45% within guide+tol -> no need warning');
ok(/Цель «Ноутбук»/.test(txt),'goal insight present');
var over=JSON.parse(JSON.stringify(b)); over.expenses=[L('a','Аренда','housing',70000),L('b','Еда','food',20000),L('c','Кафе','fun',20000)];
var io2=Budget.insights(over); ok(io2.some(function(x){return x.kind==='warn'&&/больше дохода на 10 000/.test(x.text)}),'deficit warning with amount: '+io2.filter(function(x){return x.kind==='warn'}).map(function(x){return x.text})[0]);
ok(io2.some(function(x){return /Обязательные расходы — 90%/.test(x.text)}),'need 90% flagged');
ok(io2.some(function(x){return /Самая крупная статья — «Аренда»: 70%/.test(x.text)}),'biggest line flagged');
ok(!io2.some(function(x){return x.kind==='ok'}),'no ok message when saving nothing');
var noSave=JSON.parse(JSON.stringify(b)); noSave.expenses=[L('a','','housing',50000),L('b','','food',49000)]; ok(Budget.insights(noSave).some(function(x){return /накопления идёт 1%/.test(x.text)}),'low saving flagged');
var nomonthly=JSON.parse(JSON.stringify(b)); nomonthly.expenses=[L('a','','housing',100000)]; ok(Budget.insights(nomonthly).some(function(x){return /пока ничего не откладывается/.test(x.text)}),'goal with zero saving explained');
var runaway=JSON.parse(JSON.stringify(b)); runaway.goal={name:'Дом',target:50000000,saved:0,monthly:1000,rate:0,inflation:6}; ok(Budget.insights(runaway).some(function(x){return /не накапливается за 50 лет/.test(x.text)}),'unreachable goal explained');
// советы не содержат «купи/вложи»: нейтральная лексика
ok(!/(вложи|купи|инвестируй)/i.test(txt+' '+io2.map(function(x){return x.text}).join(' ')),'insights contain no investment instructions');

// ---------- задачи по своим числам ----------
var seen={}; for(var j=0;j<90;j++){ var tk=Budget.task(b,function(){return Math.random()}); seen[tk.id]=tk; }
ok(Object.keys(seen).sort().join()==='my-free,my-months,my-share','all three kinds generated: '+Object.keys(seen).sort().join());
var s=seen['my-share']; var line=b.expenses.filter(function(l){return s.question.indexOf('«'+l.name+'»')>=0})[0];
ok(line&&s.answer===Math.round(line.amount/100000*1000)/10&&s.topic==='pct-share'&&s.unit==='%','share task answer = amount/income*100 rounded to 0.1 ('+s.answer+')');
ok(!/Отложить/.test(s.question),'share task never uses a savings line');
var fr=seen['my-free']; ok(fr.answer===30000&&fr.topic==='money-budget','free task: 100000 - 70000 = 30000');
var mo=seen['my-months']; ok(mo.answer===Math.ceil((120000-20000)/45000)&&mo.answer===3,'months task: ceil(100000/45000) = 3');
[s,fr,mo].forEach(function(x){ ok(x.type==='number'&&x.steps.length>=2&&x.mistake&&x.mistake.text&&x.personal===true&&typeof x.answer==='number'&&isFinite(x.answer),x.id+' well-formed'); });
ok(Math.abs(s.mistake.value-s.answer)>s.tolerance&&Math.abs(mo.mistake.value-mo.answer)>0,'mistake values differ from answers');
// проверка ответа обычным движком
ok(Exercises.check(fr,'30000').correct&&!Exercises.check(fr,'70000').correct&&Exercises.check(fr,'70000').matchedMistake,'Exercises.check accepts right, flags mistake');
ok(Exercises.check(mo,'3').correct&&Exercises.check(mo,'2').matchedMistake===true&&!Exercises.check(mo,'2').correct,'months: 3 right, 2 is the flagged mistake');
// недоступность видов
ok(Budget.task({income:[],expenses:[],goal:{}})===null,'no data -> no task');
var onlyInc=Budget.task({income:[{id:'a',amount:1000}],expenses:[],goal:{target:0}}); ok(onlyInc===null,'income only: nothing to ask');
var withDeficit=Budget.task({income:[{id:'a',amount:1000}],expenses:[L('x','','food',1500)],goal:{}},function(){return 0.5}); ok(withDeficit&&withDeficit.id==='my-free'||withDeficit.id==='my-share','deficit budget still yields a task');
var neg=Budget.task({income:[{id:'a',amount:1000}],expenses:[L('x','','food',1500)],goal:{}},function(){return 0.99}); ok(neg.id==='my-free'&&neg.answer===-500&&/со знаком минус/.test(neg.question),'negative free handled: -500');
var kinds={}; for(var q=0;q<40;q++){ var tt=Budget.task({income:[{id:'a',amount:1000}],expenses:[L('x','','save',500)],goal:{target:5000,saved:5000,monthly:0}},function(){return Math.random()}); if(tt) kinds[tt.id]=1; } ok(!kinds['my-months'],'months task not offered when goal already reached ('+Object.keys(kinds)+')');

// ---------- форматирование ----------
ok(Budget.fmt(1234567.5)==='1 234 567,5'&&Budget.fmt(-1500)==='−1 500'&&Budget.fmt(0.1+0.2)==='0,3'&&Budget.money(1000)==='1 000 ₽','fmt / money');
ok(Budget.pct(0.4567)==='45,7%'&&Budget.pct(1)==='100%','pct');

// ---------- хранение ----------
Store.reset(); ok(Store.budget().income.length===0&&Store.budget().goal.rate===Rules.budget.defaultRate,'fresh budget is empty with default rate/inflation');
Store.setBudget(b); var got=Store.budget(); ok(got.income.length===2&&got.expenses.length===4&&got.goal.name==='Ноутбук'&&got.expenses[0].cat==='housing','set/get roundtrip');
var exp=Store.exportJSON(); Store.reset(); ok(Store.budget().income.length===0,'reset clears budget'); Store.importJSON(exp); ok(Store.budget().expenses.length===4&&Store.budget().goal.target===120000,'export/import keeps budget');
Store.setBudget({income:'bad',expenses:[1,null,'x',{amount:'abc',cat:'zzz',name:5},{id:'dup',name:'a',amount:-100,cat:'food'},{id:'dup',name:'b',amount:1e15,cat:'food'}],goal:{name:'x'.repeat(100),target:'12',saved:-5,monthly:NaN,rate:250,inflation:'x'}});
var g2=Store.budget(); ok(g2.income.length===0,'non-array income -> []'); ok(g2.expenses.length===3,'garbage lines dropped (3 objects stay): '+g2.expenses.length);
ok(g2.expenses[0].cat==='other'&&g2.expenses[0].amount===0&&g2.expenses[0].name==='','bad amount/category/name normalized');
ok(g2.expenses[1].amount===0&&g2.expenses[2].amount===Rules.budget.maxAmount,'negative -> 0, huge -> maxAmount');
ok(g2.expenses[1].id!==g2.expenses[2].id,'duplicate ids made unique');
ok(g2.goal.name.length===Rules.budget.nameMax&&g2.goal.target===12&&g2.goal.saved===0&&g2.goal.monthly===0,'goal: name clipped, numeric string accepted (12), negative/NaN -> 0');
ok(g2.goal.rate===Rules.budget.maxRate&&g2.goal.inflation===Rules.budget.defaultInflation,'goal: rate clamped to max, bad inflation -> default');
var many=[]; for(var k=0;k<80;k++) many.push({id:'m'+k,name:'n',amount:1,cat:'food'}); Store.setBudget({income:many,expenses:many,goal:{}}); ok(Store.budget().income.length===Rules.budget.maxLines&&Store.budget().expenses.length===Rules.budget.maxLines,'lists capped at maxLines');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{}})); ok(Store.budget().income.length===0&&Store.budget().goal.rate===Rules.budget.defaultRate,'old save without budget works');
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{},budget:'junk'})); ok(Store.budget().expenses.length===0,'junk budget ignored');
var cp=Store.budget(); cp.income.push({id:'z',name:'',amount:5}); ok(Store.budget().income.length===0,'Store.budget returns a copy');

// ---------- правила бюджета и валидатор ----------
var cats=Rules.budget.categories, savedCats=cats.slice(), savedGuide=JSON.parse(JSON.stringify(Rules.budget.guide));
Rules.budget.categories=savedCats.concat([savedCats[0]]); ok(Validate.run().some(function(p){return /повторяется/.test(p)}),'duplicate category caught');
Rules.budget.categories=savedCats.concat([{id:'zz',title:'t',type:'weird'}]); ok(Validate.run().some(function(p){return /неизвестный тип/.test(p)}),'unknown type caught');
Rules.budget.categories=savedCats.filter(function(c){return c.id!=='other'}); ok(Validate.run().some(function(p){return /«other»/.test(p)}),'missing other caught');
Rules.budget.categories=savedCats.filter(function(c){return c.type!=='save'}); ok(Validate.run().some(function(p){return /типа save/.test(p)}),'missing save caught');
Rules.budget.categories=savedCats; Rules.budget.guide.save=25; ok(Validate.run().some(function(p){return /сумма ориентира/.test(p)}),'guide not summing to 100 caught');
Rules.budget.guide=savedGuide; ok(Validate.run().length===0,'validate clean again');
`,ctx);
