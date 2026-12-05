const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'bank.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/exercises|js\/bank/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function near(a,b,e){return Math.abs(a-b)<=(e===undefined?1e-6:e)}
var D=function(o){var b=Rules.bank.defaults.deposit; return Object.assign({},b,o)};
var Ln=function(o){var b=Rules.bank.defaults.loan; return Object.assign({},b,o)};
ok(Validate.run().length===0,'validate clean (incl. bank rules)');

// ================= ВКЛАД: независимые формулы =================
var S=300000, r=0.12;
var x=Bank.deposit(D({amount:S,months:12,rate:12,cap:'end',tax:0,inflation:0}));
ok(near(x.final,S*(1+r)),'end of term, 12 mo: S*(1+r) = '+x.final); ok(near(x.ea,r),'EAR without capitalization over 12 mo = nominal rate');
x=Bank.deposit(D({months:12,cap:'monthly',tax:0,inflation:0})); ok(near(x.final,S*Math.pow(1+r/12,12)),'monthly cap, 12 mo: S*(1+r/12)^12 = '+Math.round(x.final)); ok(near(x.ea,Math.pow(1+r/12,12)-1),'EAR monthly = (1+r/12)^12-1 = '+(x.ea*100).toFixed(4)+'%');
x=Bank.deposit(D({months:12,cap:'quarterly',tax:0,inflation:0})); ok(near(x.final,S*Math.pow(1+r/4,4)),'quarterly, 12 mo: (1+r/4)^4');
x=Bank.deposit(D({months:24,cap:'yearly',tax:0,inflation:0})); ok(near(x.final,S*Math.pow(1+r,2)),'yearly cap, 24 mo: (1+r)^2');
x=Bank.deposit(D({months:14,cap:'yearly',tax:0,inflation:0})); ok(near(x.final,S*(1+r)*(1+r*2/12)),'yearly cap, 14 mo: full year compounds, last 2 months simple');
x=Bank.deposit(D({months:11,cap:'quarterly',tax:0,inflation:0})); ok(near(x.final,S*Math.pow(1+r/4,3)*(1+r*2/12)),'quarterly, 11 mo: 3 full quarters + 2 simple months');
x=Bank.deposit(D({months:6,cap:'end',tax:0,inflation:0})); ok(near(x.final,S*(1+r/2))&&near(x.ea,Math.pow(1+r/2,2)-1),'6 months simple: final S(1+r/2), annualized (1+r/2)^2-1');
x=Bank.deposit(D({months:36,cap:'monthly',rate:0,tax:20,inflation:5})); ok(near(x.final,S)&&x.interest===0&&x.tax===0&&near(x.ea,0),'zero rate: nothing earned');
// налог
x=Bank.deposit(D({months:12,cap:'end',tax:13,inflation:0})); var intr=S*r; ok(near(x.interest,intr)&&near(x.tax,intr*0.13)&&near(x.net,S+intr*0.87),'tax 13% of interest: net = S + interest*0.87');
ok(near(x.eaNet,(S+intr*0.87)/S-1),'after-tax EAR over 12 mo = 10.44%');
// реальная доходность и сегодняшние рубли
x=Bank.deposit(D({months:12,cap:'end',tax:0,inflation:6})); ok(near(x.real,(1.12)/(1.06)-1),'real yield = (1+EAR)/(1+inflation)-1 = '+(x.real*100).toFixed(3)+'%'); ok(near(x.realFinal,S*1.12/1.06)&&near(x.realGain,S*1.12/1.06-S),'value in today\\'s rubles = net / (1+i)^(months/12)');
x=Bank.deposit(D({months:24,cap:'end',tax:0,inflation:6})); ok(near(x.realFinal,S*(1+r*2)/Math.pow(1.06,2)),'24 months: discounted by (1+i)^2');
x=Bank.deposit(D({months:12,cap:'end',tax:0,inflation:0})); ok(near(x.real,x.eaNet)&&near(x.realGain,x.interest),'zero inflation: real = nominal');
x=Bank.deposit(D({months:12,cap:'end',rate:4,tax:0,inflation:9})); ok(x.real<0&&x.realGain<0,'rate below inflation: negative real yield and loss in today\\'s rubles');
// порядок вариантов капитализации (12 мес.)
var cmp=Bank.depositCompare(D({months:12,tax:0})); var ea=function(id){return cmp.filter(function(c){return c.cap.id===id})[0].ea};
ok(cmp.length===4&&ea('end')<=ea('yearly')&&ea('yearly')<ea('quarterly')&&ea('quarterly')<ea('monthly'),'EAR order: end <= yearly < quarterly < monthly');
ok(cmp.filter(function(c){return c.current}).length===1&&cmp.filter(function(c){return c.current})[0].cap.id===D({}).cap,'exactly one row marked current');
// сумма не влияет на ставку
var a1=Bank.deposit(D({amount:1000})), a2=Bank.deposit(D({amount:5000000})); ok(near(a1.ea,a2.ea,1e-12)&&near(a1.final/1000,a2.final/5000000,1e-12),'EAR does not depend on amount');

// ================= КРЕДИТ: независимые формулы и симуляция =================
function pmt(Sx,n,rate){ var i=rate/1200; return i===0?Sx/n:Sx*i/(1-Math.pow(1+i,-n)); }
var L=Bank.loan(Ln({amount:1000000,months:60,rate:15,type:'annuity'})); var P=pmt(1000000,60,15);
ok(near(L.monthly,P,1e-6)&&near(L.first,P)&&near(L.last,P),'annuity payment = S*i/(1-(1+i)^-n) = '+Math.round(P));
ok(near(L.totalPay,P*60,1e-4)&&near(L.overpay,P*60-1000000,1e-4)&&near(L.interest,P*60-1000000,1e-4),'total = P*n, overpayment = P*n - S');
// симуляция остатка отдельным циклом
var bal=1000000, i=0.15/12; for(var m=0;m<60;m++){ bal=bal*(1+i)-P; } ok(Math.abs(bal)<1e-4,'independent simulation: balance after 60 payments ~ 0 ('+bal.toExponential(2)+')');
ok(L.rows.length===60&&near(L.rows[59].balance,0,1e-4)&&near(L.rows[0].interest,1000000*i)&&near(L.rows[0].principal,P-1000000*i),'schedule: first interest = S*i, last balance 0');
// эффективная ставка без комиссий = номинальная в эффективную
ok(near(L.irrMonthly,i,1e-9)&&near(L.ea,Math.pow(1+i,12)-1,1e-8)&&near(L.eaNominal,L.ea,1e-8),'no fees: IRR monthly = rate/12, effective annual = (1+i)^12-1 = '+(L.ea*100).toFixed(3)+'%');
// дифференцированный
var Dl=Bank.loan(Ln({amount:1200000,months:24,rate:12,type:'diff'})); var i2=0.12/12, base=1200000/24;
ok(near(Dl.first,base+1200000*i2)&&near(Dl.last,base+base*i2),'diff: first = S/n + S*i, last = S/n + (S/n)*i');
ok(near(Dl.interest,1200000*i2*(24+1)/2,1e-6)&&near(Dl.overpay,1200000*i2*25/2,1e-6),'diff: total interest = S*i*(n+1)/2 = '+Math.round(Dl.interest));
ok(Dl.interest<Bank.loan(Ln({amount:1200000,months:24,rate:12,type:'annuity'})).interest,'diff overpays less than annuity at equal terms');
var pr=Dl.rows.map(function(r){return r.principal}); ok(pr.every(function(p){return near(p,base)}),'diff: equal principal parts');
ok(Dl.rows.every(function(r,k){return k===0||r.pay<Dl.rows[k-1].pay}),'diff: payments strictly decrease');
// нулевая ставка
var Z=Bank.loan(Ln({amount:120000,months:12,rate:0,type:'annuity'})); ok(near(Z.monthly,10000)&&near(Z.overpay,0)&&near(Z.irrMonthly,0,1e-9)&&near(Z.ea,0,1e-9),'zero rate: payment S/n, no overpayment, IRR 0');
// комиссии: IRR проверяем обратным дисконтированием (независимо)
function npvAt(rate,cashIn,pays){ var v=-cashIn; for(var k=0;k<pays.length;k++) v+=pays[k]/Math.pow(1+rate,k+1); return v; }
var F=Bank.loan(Ln({amount:1000000,months:60,rate:15,type:'annuity',feePct:2,feeMonthly:300}));
var pays=F.rows.map(function(r){return r.pay+300});
ok(near(F.feeUp,20000)&&near(F.feeTotal,20000+300*60)&&near(F.cashIn,980000),'fees: upfront 2% = 20000, total fees 20000+300*60, cash received 980000');
ok(near(F.totalPay,pays.reduce(function(a,b){return a+b},0)+20000,1e-3)&&near(F.overpay,F.totalPay-1000000,1e-6),'total paid includes fees; overpayment = total - S');
ok(Math.abs(npvAt(F.irrMonthly,980000,pays))<1e-3,'IRR check: NPV at found rate ~ 0 ('+npvAt(F.irrMonthly,980000,pays).toExponential(2)+')');
ok(F.ea>L.ea&&F.nominalFull>L.nominal,'fees raise full cost above advertised ('+(F.ea*100).toFixed(2)+'% vs '+(L.ea*100).toFixed(2)+'%)');
var F2=Bank.loan(Ln({amount:1000000,months:60,rate:15,type:'annuity',feePct:4,feeMonthly:300})), F3=Bank.loan(Ln({amount:1000000,months:60,rate:15,type:'annuity',feePct:2,feeMonthly:600}));
ok(F2.ea>F.ea&&F3.ea>F.ea,'bigger fee -> bigger full cost (monotonic)');
var Fd=Bank.loan(Ln({amount:500000,months:36,rate:10,type:'diff',feePct:1.5,feeMonthly:150})); var pd=Fd.rows.map(function(r){return r.pay+150}); ok(Math.abs(npvAt(Fd.irrMonthly,500000-7500,pd))<1e-3,'IRR check for differentiated with fees');
// только ежемесячная комиссия, без ставки: стоимость всё равно > 0
var OnlyFee=Bank.loan(Ln({amount:100000,months:12,rate:0,type:'annuity',feePct:0,feeMonthly:500})); ok(OnlyFee.ea>0&&near(OnlyFee.overpay,6000),'0% rate with monthly fee: real cost > 0, overpayment = 6000 ('+(OnlyFee.ea*100).toFixed(2)+'% a year)');
// по годам
var Y=Bank.loan(Ln({amount:1000000,months:30,rate:15,type:'annuity'})); ok(Y.years.length===3&&Y.rows.length===30,'30 months -> 3 year rows (12+12+6)');
ok(near(Y.years.reduce(function(a,y){return a+y.principal},0),1000000,1e-4)&&near(Y.years.reduce(function(a,y){return a+y.interest},0),Y.interest,1e-4)&&near(Y.years[2].balance,0,1e-4),'years: principal sums to S, interest sums to total, last balance 0');
ok(Y.years[0].interest>Y.years[1].interest&&Y.years[1].interest>Y.years[2].interest,'annuity: interest share falls from year to year');
var Ye=Bank.loan(Ln({amount:100000,months:12,rate:0,type:'annuity',feeMonthly:100})); ok(near(Ye.years[0].fees,1200),'years: fees column = monthly fee * months');
// 1 месяц
var One=Bank.loan(Ln({amount:10000,months:1,rate:12,type:'annuity'})); ok(near(One.monthly,10100)&&One.rows.length===1,'1-month loan: S*(1+i)');
// IRR вне границ
var Hi=Bank.loan(Ln({amount:1000000,months:12,rate:0,type:'annuity',feePct:99.9,feeMonthly:0})); ok(Hi.irrMonthly===null||Hi.irrMonthly>0.5,'absurd fee: IRR null or huge, no crash ('+Hi.irrMonthly+')');

// ================= ПРОВЕРКА ВВОДА =================
ok(Bank.check('deposit',D({})).length===0&&Bank.check('loan',Ln({})).length===0,'defaults are valid');
ok(Bank.check('deposit',D({amount:0})).some(function(e){return /Сумма/.test(e)}),'amount 0 rejected');
ok(Bank.check('deposit',D({amount:NaN})).some(function(e){return /введи число/.test(e)}),'NaN rejected');
ok(Bank.check('deposit',D({months:0})).length===1&&Bank.check('deposit',D({months:6.5})).some(function(e){return /целое/.test(e)}),'months: 0 and fractional rejected');
ok(Bank.check('deposit',D({months:601})).length===1,'months above max rejected');
ok(Bank.check('deposit',D({rate:-1})).length===1&&Bank.check('deposit',D({rate:101})).length===1&&Bank.check('deposit',D({rate:0})).length===0,'rate range 0..100');
ok(Bank.check('deposit',D({cap:'weekly'})).some(function(e){return /Капитализация/.test(e)}),'unknown capitalization rejected');
ok(Bank.check('deposit',D({tax:-5})).length===1&&Bank.check('deposit',D({inflation:200})).length===1,'tax / inflation range');
ok(Bank.check('loan',Ln({type:'x'})).some(function(e){return /Тип платежа/.test(e)}),'unknown loan type rejected');
ok(Bank.check('loan',Ln({feePct:-1})).length===1&&Bank.check('loan',Ln({feeMonthly:-5})).length===1,'negative fees rejected');
ok(Bank.check('loan',Ln({amount:'5'})).some(function(e){return /введи число/.test(e)}),'string rejected (page passes numbers)');
ok(Bank.check('deposit',D({amount:-1,months:0,rate:500})).length===3,'several errors reported at once');

// ================= ПРАВИЛА И ВАЛИДАТОР =================
var caps=Rules.bank.capOptions, defs=JSON.parse(JSON.stringify(Rules.bank.defaults));
Rules.bank.capOptions=caps.concat([caps[0]]); ok(Validate.run().some(function(p){return /повторяется/.test(p)}),'duplicate capitalization id caught');
Rules.bank.capOptions=caps.filter(function(c){return c.months!==0}); ok(Validate.run().some(function(p){return /без капитализации/.test(p)}),'missing no-capitalization option caught');
Rules.bank.capOptions=caps.concat([{id:'zz',title:'t',months:-2}]); ok(Validate.run().some(function(p){return /months/.test(p)}),'bad months caught');
Rules.bank.capOptions=caps; Rules.bank.defaults.deposit.cap='weekly'; ok(Validate.run().some(function(p){return /неизвестная капитализация/.test(p)}),'default deposit cap checked');
Rules.bank.defaults=JSON.parse(JSON.stringify(defs)); Rules.bank.defaults.loan.rate=-3; ok(Validate.run().some(function(p){return /defaults\\.loan/.test(p)}),'invalid default loan caught');
Rules.bank.defaults=defs; ok(Validate.run().length===0,'validate clean again');
`,ctx);
