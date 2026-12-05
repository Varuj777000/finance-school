const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'finplan.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises|js\/budget|js\/finplan/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function near(a,b,e){return Math.abs(a-b)<=(e||0.011)}
ok(Validate.run().length===0,'validate clean');

// ---------- независимая симуляция: другой алгоритм (по долгам поэтапно, а не общий пул) ----------
function ref(debts,extra,strategy){
  var d=debts.map(function(x,i){return {i:i,b:x.balance,r:x.rate/1200,p:x.payment}});
  var interest=0,m=0;
  while(d.some(function(x){return x.b>1e-9})&&m<600){
    m++;
    // свободные деньги = платежи уже закрытых долгов + extra
    var free=extra+d.filter(function(x){return x.b<=1e-9}).reduce(function(a,x){return a+x.p},0);
    d.forEach(function(x){ if(x.b>1e-9){var i=x.b*x.r;x.b+=i;interest+=i;} });
    d.forEach(function(x){ if(x.b>1e-9){var t=Math.min(x.p,x.b);x.b-=t;free+=x.p-t;} });
    var open=d.filter(function(x){return x.b>1e-9});
    if(strategy==='avalanche') open.sort(function(a,b){return b.r-a.r||a.i-b.i}); else open.sort(function(a,b){return a.b-b.b||a.i-b.i});
    for(var k=0;k<open.length&&free>1e-9;k++){var t=Math.min(free,open[k].b);open[k].b-=t;free-=t;}
  }
  return m>=600&&d.some(function(x){return x.b>1e-9})?null:{months:m,interest:interest};
}
var cases=[
 [[{name:'Карта',balance:50000,rate:36,payment:3000},{name:'Кредит',balance:200000,rate:12,payment:7000},{name:'Рассрочка',balance:20000,rate:0,payment:2000}],0],
 [[{name:'A',balance:30000,rate:24,payment:2500},{name:'B',balance:10000,rate:18,payment:1000}],1500],
 [[{name:'A',balance:100000,rate:10,payment:5000}],0],
 [[{name:'A',balance:80000,rate:30,payment:4000},{name:'B',balance:15000,rate:10,payment:1500},{name:'C',balance:40000,rate:20,payment:2000}],5000],
 [[{name:'A',balance:5000,rate:50,payment:100}],0]
];
cases.forEach(function(c,i){
  ['avalanche','snowball'].forEach(function(s){
    var a=FinPlan.payoff(c[0],c[1],s),b=ref(c[0],c[1],s);
    var same=(a===null&&b===null)||(a&&b&&a.months===b.months&&near(a.interest,b.interest,0.05));
    ok(same,'payoff #'+(i+1)+' '+s+': '+(a?a.months+' мес., '+a.interest:'null')+' vs независимо '+(b?b.months+' мес., '+Math.round(b.interest*100)/100:'null'));
  });
});
// платёж не покрывает проценты -> null
ok(FinPlan.payoff([{name:'X',balance:100000,rate:60,payment:1000}],0,'avalanche')===null,'payment below interest -> null');
// без процентов: срок = остаток / платёж, переплата 0
var z=FinPlan.payoff([{name:'Z',balance:12000,rate:0,payment:1000}],0,'snowball'); ok(z.months===12&&z.interest===0&&z.paid===12000,'zero rate: 12 months, no overpay');
// лавина не дороже снежного кома по переплате (при тех же платежах)
var cmp=FinPlan.compare(cases[0][0],0); ok(cmp.avalanche.interest<=cmp.snowball.interest+0.01,'avalanche overpay <= snowball');
// порядок: лавина закрывает сначала самый дорогой, снежный ком — самый маленький
var o1=FinPlan.payoff(cases[0][0],0,'avalanche').order, o2=FinPlan.payoff(cases[0][0],0,'snowball').order;
ok(o1.length===3&&o2.length===3&&o2[0]==='Рассрочка','order lists: snowball starts with smallest ('+o2.join(',')+') avalanche '+o1.join(','));
ok(FinPlan.payoff([],0,'avalanche').months===0,'no debts -> 0 months');

// ---------- долговая нагрузка ----------
var dl=FinPlan.debtLoad([{balance:1,payment:10000},{balance:1,payment:5000}],100000);
ok(dl.payments===15000&&near(dl.share,0.15)&&dl.level==='ok','debt load 15%: ok');
ok(FinPlan.debtLoad([{balance:1,payment:35000}],100000).level==='mid','35% -> mid');
ok(FinPlan.debtLoad([{balance:1,payment:40000}],100000).level==='high','40% -> high');
ok(FinPlan.debtLoad([{balance:1,payment:5}],0).share===null,'no income -> null');

// ---------- подушка ----------
var b={income:[{id:'i',amount:100000}],expenses:[{id:'e1',cat:'housing',amount:40000},{id:'e2',cat:'food',amount:20000},{id:'e3',cat:'save',amount:10000}],goal:{name:'',target:0,saved:0,monthly:0,rate:8,inflation:6}};
var fp={debts:[],cushionSaved:30000,cushionMonths:4,extra:0,strategy:'avalanche',reached:0};
var c=FinPlan.cushion(b,fp);
// траты 60000, цель 240000, не хватает 210000, накопления 10000 + остаток 30000 = 40000 -> 6 мес. (210000/40000=5.25)
ok(c.target===240000&&c.left===210000&&c.monthly===40000&&c.months===6,'cushion: target 240000, left 210000, 6 months ('+JSON.stringify(c)+')');
fp.cushionSaved=300000; ok(FinPlan.cushion(b,fp).months===0,'cushion reached -> 0 months');
ok(FinPlan.insights(b,fp).length>=4&&FinPlan.insights(b,fp).every(function(s){return typeof s==='string'&&s.length>5}),'insights are non-empty strings');

// ---------- sanitize / Store ----------
Store.reset();
var e=Store.finplan(); ok(e.debts.length===0&&e.reached===0&&e.strategy==='avalanche'&&e.cushionMonths===Rules.finplan.cushionMonths.def,'empty finplan defaults');
Store.setFinplan({debts:[{id:'a',name:'x',balance:'1000',rate:'12',payment:-5},{id:'a',name:5,balance:'мусор',rate:1e9,payment:50},null,'q'],cushionSaved:-1,cushionMonths:99,extra:'abc',strategy:'hack',reached:'7'});
var s=Store.finplan();
ok(s.debts.length===2&&s.debts[0].balance===1000&&s.debts[0].payment===0&&s.debts[1].balance===0&&s.debts[1].rate===Rules.finplan.maxRate&&s.debts[0].id!==s.debts[1].id&&s.debts[1].name==='','sanitize debts: numbers, dup ids, junk');
ok(s.cushionSaved===0&&s.cushionMonths===Rules.finplan.cushionMonths.max&&s.extra===0&&s.strategy==='avalanche'&&s.reached===Rules.finplan.steps,'sanitize scalars (clamped months, unknown strategy, reached<=steps)');
var many=[];for(var i=0;i<100;i++)many.push({id:'d'+i,balance:1,rate:1,payment:1});
Store.setFinplan({debts:many}); ok(Store.finplan().debts.length===Rules.finplan.maxDebts,'debts capped at maxDebts');
Store.setFinplan(null); ok(Store.finplan().debts.length===0,'null -> empty');
var cp=Store.finplan(); cp.debts.push({}); ok(Store.finplan().debts.length===0,'Store.finplan returns a copy');
// экспорт / импорт / reset
Store.setFinplan({debts:[{id:'k',name:'Кредит',balance:5000,rate:10,payment:500}],cushionSaved:100,cushionMonths:5,extra:50,strategy:'snowball',reached:3});
var dump=Store.exportJSON(); Store.reset(); ok(Store.finplan().debts.length===0,'reset clears finplan');
ok(Store.importJSON(dump).ok&&Store.finplan().debts[0].name==='Кредит'&&Store.finplan().strategy==='snowball'&&Store.finplan().reached===3,'export/import roundtrip');
ok(JSON.parse(dump).data.version===1,'version not bumped');
// старое сохранение без поля читается
var old=JSON.parse(dump).data; delete old.finplan; Store.importJSON(JSON.stringify(old)); ok(Store.finplan().reached===0,'old save without finplan loads');

// ---------- метрика и достижение ----------
var ach=DATA.achievements.filter(function(a){return a.id==='finplan'})[0];
ok(ach&&ach.metric==='finplan'&&ach.target===1&&Adaptive.METRICS.finplan,'achievement + metric exist');
Store.reset(); ok(Adaptive.METRICS.finplan()===0,'metric 0 for new');
Store.setFinplan({reached:5,cushionSet:true}); ok(Adaptive.METRICS.finplan()===0&&!Adaptive.checkAchievements().some(function(a){return a.id==='finplan'}),'empty budget + step 5 -> no achievement');
Store.setBudget({income:[{id:'i',amount:50000}],expenses:[]});
Store.setFinplan({reached:4,cushionSet:true}); ok(Adaptive.METRICS.finplan()===0,'metric 0 at step 4');
Store.setFinplan({reached:5}); ok(Adaptive.METRICS.finplan()===0,'cushion not specified -> 0');
Store.setFinplan({reached:5,cushionSet:true}); ok(Adaptive.METRICS.finplan()===1,'income + cushion + step 5 -> 1');
ok(Adaptive.checkAchievements().some(function(a){return a.id==='finplan'}),'achievement unlocked honestly');
Store.setFinplan({cushionSet:'yes'}); ok(Store.finplan().cushionSet===false,'cushionSet must be boolean');
`,ctx);
