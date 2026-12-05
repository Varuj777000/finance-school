const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..'); const store={};
const ctx={console,localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>store[k]=v,removeItem:k=>delete store[k]},URLSearchParams};
ctx.window=ctx;vm.createContext(ctx);
const html=fs.readFileSync(path.join(root,'practice.html'),'utf8');
const srcs=[...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m=>m[1]).filter(s=>s.startsWith('data/')||/rules|sheet-engine|storage|adaptive|validate/.test(s));
for(const s of srcs) vm.runInContext(fs.readFileSync(path.join(root,s),'utf8'),ctx,{filename:s});
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
ok(Validate.run().length===0,'validate');
var st=Store.exercise; // static task
var ex=DATA.exercises.filter(function(e){return e.type==='number'&&e.topic==='pct-of-num'})[0];
Store.recordAnswer({exId:ex.id,topicId:ex.topic,correct:false,q:ex.question,mine:'1',right:'2'});
var nb=Store.notebook(); ok(nb.length===1&&nb[0].streak===0&&nb[0].mine==='1','wrong adds entry');
Store.recordAnswer({exId:ex.id,topicId:ex.topic,correct:false,q:ex.question,mine:'3',right:'2'});
ok(Store.notebook()[0].wrong===2&&Store.notebook()[0].mine==='3','second wrong updates');
// dont know
Store.recordAnswer({exId:'x-dk',topicId:ex.topic,correct:false,dontKnow:true,q:'q'}); ok(Store.notebook().some(function(n){return n.id==='x-dk'&&n.dk&&n.mine===null}),'dont know');
Store.notebookDismiss('x-dk'); ok(Store.notebook().length===1,'dismiss');
// first task = original
var t1=Adaptive.notebookTask(Store.notebook()[0]); ok(t1.id===ex.id,'streak0 -> original');
Store.recordAnswer({exId:ex.id,topicId:ex.topic,correct:true}); ok(Store.notebook()[0].streak===1,'correct streak 1');
var t2=Adaptive.notebookTask(Store.notebook()[0]); ok(t2.generated&&t2.topic===ex.topic&&t2.difficulty===ex.difficulty,'streak1 -> variant same topic/difficulty');
// variant wrong via notebookResult resets
Store.notebookResult(ex.id,false); ok(Store.notebook()[0].streak===0&&Store.notebook()[0].wrong===3,'variant wrong resets streak');
Store.notebookResult(ex.id,true); Store.notebookResult(ex.id,true); ok(Store.notebook().length===0&&Store.notebookCleared()===1,'two correct clear');
// correct answer without entry does not create
Store.recordAnswer({exId:ex.id,topicId:ex.topic,correct:true}); ok(Store.notebook().length===0,'correct w/o entry no-op');
// skipNotebook
Store.recordAnswer({exId:'gen-zz',topicId:ex.topic,correct:false,skipNotebook:true,q:'q'}); ok(Store.notebook().length===0,'skipNotebook');
// generated entry regenerates same template
var g=Adaptive.makeFromTemplate('pct-change',DATA.generators['pct-change'][0]);
Store.recordAnswer({exId:g.id,topicId:g.topic,correct:false,q:g.question,mine:'1',right:'2'});
var tg=Adaptive.notebookTask(Store.notebook()[0]); ok(tg.id===g.id&&tg.generated,'gen entry -> new variant of same template');
// logic + sheet + case
var lg=DATA.logic[0]; Store.recordAnswer({exId:lg.id,topicId:lg.topic,correct:false,q:lg.question}); ok(Adaptive.notebookTask(Store.notebook().filter(function(n){return n.id===lg.id})[0]).id===lg.id,'logic resolves');
var sh=DATA.exercises.filter(function(e){return e.type==='sheet'})[0]; Store.recordAnswer({exId:sh.id,topicId:sh.topic,correct:false,q:sh.question});
var cs=DATA.exercises.filter(function(e){return e.type==='case'})[0]; Store.recordAnswer({exId:cs.id,topicId:cs.topic,correct:false,q:cs.title});
var sess=Adaptive.notebookSession(); ok(sess.length===3&&!sess.some(function(s){return s.ex.type==='sheet'}),'session skips sheet ('+sess.length+')');
ok(Adaptive.notebookSession('nope').length===0,'topic filter');
// export/import roundtrip
var exp=Store.exportJSON(); Store.reset(); ok(Store.notebook().length===0,'reset'); ok(Store.importJSON(exp).ok&&Store.notebook().length===4,'import keeps notebook');
// old save without notebook
Store.importJSON(JSON.stringify({topics:{},lessons:{},days:{}})); ok(Store.notebook().length===0&&Store.notebookCleared()===0,'old save ok');
`,ctx);
