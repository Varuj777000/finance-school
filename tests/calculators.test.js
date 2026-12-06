const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'lesson.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate|js\/calculators/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
function near(a,b){return Math.abs(a-b)<=1e-6*Math.max(1,Math.abs(b))}
ok(Validate.run().length===0,'validate clean: '+Validate.run().slice(0,3).join(' | '));
// инфляция
var p={amount:200000,inflation:6,years:12}, c=Calculators.inflation(p);
ok(near(c.price,200000*Math.pow(1.06,12)),'inflation price');
ok(near(c.real,200000/Math.pow(1.06,12)),'inflation real');
ok(near(c.lost,200000-c.real)&&c.rows.length===13&&c.rows[0].price===200000,'inflation rows');
// окупаемость
var q={investment:1200,profit:300,months:12}, d=Calculators.payback(q);
ok(d.months===4&&d.total===3600&&d.net===2400&&d.ratio===3&&d.ok,'payback 1200/300');
d=Calculators.payback({investment:5000,profit:200,months:10});
ok(near(d.months,25)&&d.net===-3000&&!d.ok&&d.rows[10].cum===-3000,'payback not ok');
// сложный процент, кредит, эффективная ставка
c=Calculators.compound({amount:100000,rate:8,years:20});
ok(near(c.compound,100000*Math.pow(1.08,20))&&near(c.simple,100000*(1+0.08*20)),'compound');
c=Calculators.effective({amount:100000,rate:12,years:3});
ok(near(c.effective[2],(Math.pow(1.01,12)-1)*100),'effective monthly');
c=Calculators.loan({amount:1000000,rate:12,months:60});
var i=0.01,pay=1000000*i/(1-Math.pow(1+i,-60));
ok(near(c.annuity.payment,pay)&&near(c.annuity.overpay,pay*60-1000000),'loan annuity');
// все калькуляторы описаны в Rules и имеют корректные диапазоны
['compound','effective','loan','npv','inflation','payback'].forEach(function(n){
  var cfg=Rules.calculators[n]; ok(!!cfg,'rules '+n);
  Object.keys(cfg).forEach(function(k){var f=cfg[k]; if(f&&f.min!==undefined) ok(f.min<=f.value&&f.value<=f.max&&f.step>0,'range '+n+'.'+k)});
});
// калькуляторы в спец-уроках
['invest','business','life'].forEach(function(m){
  var n=DATA.lessons.filter(function(l){return l.moduleId===m}).reduce(function(s,l){return s+l.sections.filter(function(x){return x.calc}).length},0);
  ok(n>=1,'calc in module '+m+': '+n);
});
`,ctx);
