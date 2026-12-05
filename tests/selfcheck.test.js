// «Проверь себя»: у каждого раздела теории есть вопрос, он не подсказывает ответ
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = process.argv[2] || path.join(__dirname, '..');
const store = {};
const ctx = { console, localStorage: { getItem: k => store[k] || null, setItem: (k, v) => store[k] = v, removeItem: k => delete store[k] }, URLSearchParams };
ctx.window = ctx; vm.createContext(ctx);
const html = fs.readFileSync(path.join(root, 'practice.html'), 'utf8');
const srcs = [...html.matchAll(/src="([^"?]+)(?:\?[^"]*)?"/g)].map(m => m[1]).filter(s => s.startsWith('data/') || /rules|sheet-engine|storage|adaptive|validate|js\/exercises/.test(s));
for (const s of srcs) vm.runInContext(fs.readFileSync(path.join(root, s), 'utf8'), ctx, { filename: s });
vm.runInContext(`
function ok(c,m){console.log((c?'OK  ':'FAIL')+' '+m)}
var pr = Validate.run(); ok(pr.length === 0, 'валидатор пуст' + (pr.length ? ': ' + pr.slice(0, 3).join(' | ') : ''));
var miss = [], leak = [], total = 0;
function norm(s){ return String(s).toLowerCase().replace(/ё/g,'е').replace(/[^a-zа-я0-9]+/g,' ').trim(); }
DATA.lessons.forEach(function (l) {
  l.sections.forEach(function (s) {
    if (!s.check) { miss.push(l.id + ': ' + s.title); return; }
    total++;
    var q = norm(s.check.q);
    s.check.o.forEach(function (o, i) { if (i === s.check.a && (' ' + q + ' ').indexOf(' ' + norm(o) + ' ') >= 0) leak.push(l.id + ': ' + s.title); });
  });
});
ok(miss.length === 0, 'check есть в каждом разделе (' + total + ' вопросов; нет: ' + miss.join('; ') + ')');
ok(leak.length === 0, 'вопрос не содержит верный вариант целиком' + (leak.length ? ': ' + leak.join('; ') : ''));
var pos = [0, 0, 0]; DATA.lessons.forEach(function (l) { l.sections.forEach(function (s) { if (s.check) pos[s.check.a]++; }); });
var bw = []; DATA.lessons.forEach(function (l) { l.sections.forEach(function (s) { if (s.check && (/перечитай раздел/i.test(s.check.why) || /^Верно:/.test(s.check.why))) bw.push(l.id + ': ' + s.title); }); });
ok(bw.length === 0, 'why без шаблонов «Верно:» и «перечитай раздел»' + (bw.length ? ': ' + bw.join('; ') : ''));
ok(pos.every(function (n) { return n > 0; }), 'верный ответ стоит на разных местах: ' + pos.join('/'));
// валидатор ловит плохой check
var sec = DATA.lessons[0].sections[0], keep = sec.check;
sec.check = { q: 'x', o: ['a', 'a', 'b'], a: 5, why: '' }; ok(Validate.run().length >= 3, 'валидатор ловит повторы, индекс и пустое why');
sec.check = keep; ok(Validate.run().length === 0, 'после возврата снова пуст');
`, ctx);
