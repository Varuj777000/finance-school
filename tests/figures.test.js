// Схемы в уроках: у каждой svg есть aria-label и подпись, нет литеральных цветов
const fs=require('fs'),path=require('path'),vm=require('vm');
const root=process.argv[2]||path.join(__dirname,'..');
const ctx={console};ctx.window=ctx;vm.createContext(ctx);
const files=fs.readdirSync(path.join(root,'data/lessons')).filter(f=>/\.js$/.test(f));
files.forEach(f=>vm.runInContext(fs.readFileSync(path.join(root,'data/lessons',f),'utf8'),ctx,{filename:f}));
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
let svgs=0,bad=[],nocap=[];
ctx.DATA.lessons.forEach(l=>l.sections.forEach(s=>{
  [s.html||'',s.example||''].forEach(h=>{
    (h.match(/<svg\b[^>]*>/g)||[]).forEach(t=>{svgs++;if(!/role="img"/.test(t)||!/aria-label="[^"]{10,}"/.test(t)||!/viewBox=/.test(t))bad.push(l.id+': '+t.slice(0,40))});
    (h.match(/<figure\b[\s\S]*?<\/figure>/g)||[]).forEach(fg=>{if(!/<figcaption>/.test(fg))nocap.push(l.id)});
    if(/<(rect|circle|path|line|text|polygon)\b[^>]*\s(fill|stroke)="/.test(h))bad.push(l.id+': литеральный fill/stroke');
    if(/style="[^"]*(fill|stroke|color)/.test(h))bad.push(l.id+': цвет в style');
  });
}));
ok(svgs>=8,'схем не меньше 8: '+svgs);
ok(bad.length===0,'aria-label, viewBox, без литеральных цветов '+bad.join(' | '));
ok(nocap.length===0,'у каждой figure есть figcaption '+nocap);
