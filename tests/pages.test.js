/* Страницы-оболочки: одинаковые data-скрипты, порядок ядра, существование файлов, отсутствие «осиротевших» скриптов. */
var fs = require('fs'), path = require('path');
var root = process.argv[2] || path.join(__dirname, '..');

function ok(c, m) { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); }
function walk(dir, out) {
  fs.readdirSync(path.join(root, dir)).forEach(function (f) {
    var rel = dir + '/' + f;
    if (fs.statSync(path.join(root, rel)).isDirectory()) walk(rel, out); else out.push(rel);
  });
  return out;
}

var pages = fs.readdirSync(root).filter(function (f) { return /\.html$/.test(f); }).sort();
ok(pages.length >= 7, 'найдено страниц в корне: ' + pages.length + ' (' + pages.join(', ') + ')');

var srcs = {}, vers = {}, css = {};
pages.forEach(function (p) {
  var html = fs.readFileSync(path.join(root, p), 'utf8');
  srcs[p] = [];
  vers[p] = [];
  // путь без ?v=...; версии собираем отдельно
  function add(s) { var q = s.split('?'); vers[p].push(q[1] || ''); return q[0]; }
  html.replace(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/gi, function (m, s) { srcs[p].push(add(s)); });
  css[p] = [];
  html.replace(/<link\b[^>]*\bhref\s*=\s*["']([^"'#]+)["']/gi, function (m, s) { if (!/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(s)) css[p].push(add(s).replace(/^/, '')); });
});

// каждый подключённый файл существует и подключён один раз
pages.forEach(function (p) {
  var missing = srcs[p].filter(function (s) { return !fs.existsSync(path.join(root, s)); });
  ok(missing.length === 0, p + ': все скрипты существуют' + (missing.length ? ' (нет: ' + missing.join(', ') + ')' : ''));
  var dup = srcs[p].filter(function (s, i) { return srcs[p].indexOf(s) !== i; });
  ok(dup.length === 0, p + ': нет повторных подключений' + (dup.length ? ' (' + dup.join(', ') + ')' : ''));
  var ext = srcs[p].filter(function (s) { return /^(https?:)?\/\//.test(s); });
  ok(ext.length === 0, p + ': нет внешних скриптов (CDN)');
  ok(!/type\s*=\s*["']module["']/i.test(fs.readFileSync(path.join(root, p), 'utf8')), p + ': нет ES-модулей');
});

// набор и порядок data/* одинаков на всех страницах
function dataOf(p) { return srcs[p].filter(function (s) { return s.indexOf('data/') === 0; }); }
var ref = dataOf(pages[0]);
pages.forEach(function (p) {
  var d = dataOf(p);
  var same = d.join('|') === ref.join('|');
  var diff = '';
  if (!same) {
    var miss = ref.filter(function (s) { return d.indexOf(s) < 0; }), extra = d.filter(function (s) { return ref.indexOf(s) < 0; });
    diff = ' (нет: ' + miss.join(', ') + '; лишние: ' + extra.join(', ') + (!miss.length && !extra.length ? '; другой порядок' : '') + ')';
  }
  ok(same, p + ': data/* такие же и в том же порядке, как в ' + pages[0] + diff);
});

// порядок ядра
var CORE = ['js/rules.js', 'js/sheet-engine.js', 'js/storage.js', 'js/adaptive.js', 'js/validate.js', 'js/app.js', 'js/exercises.js'];
pages.forEach(function (p) {
  var idx = CORE.map(function (s) { return srcs[p].indexOf(s); });
  var all = idx.every(function (i) { return i >= 0; });
  var inOrder = idx.every(function (i, k) { return k === 0 || i > idx[k - 1]; });
  ok(all && inOrder, p + ': rules -> sheet-engine -> storage -> adaptive -> validate -> app -> exercises' + (all ? '' : ' (не все подключены)'));
  var lastData = Math.max.apply(null, srcs[p].map(function (s, i) { return s.indexOf('data/') === 0 ? i : -1; }));
  ok(lastData < idx[0], p + ': все data/* подключены до rules.js');
  var pg = srcs[p].map(function (s, i) { return /^js\/page-/.test(s) ? i : -1; }).filter(function (i) { return i >= 0; });
  ok(pg.length >= 1 && pg.every(function (i) { return i > idx[idx.length - 1]; }), p + ': page-*.js есть и стоит после ядра');
});

// ни один дополнительный модуль не стоит раньше ядра, а calculators/map/budget/bank только там, где описано
var only = { 'js/calculators.js': ['lesson.html'], 'js/map.js': ['progress.html'], 'js/budget.js': ['budget.html', 'finplan.html'], 'js/bank.js': ['bank.html'], 'js/finplan.js': ['finplan.html'] };
Object.keys(only).forEach(function (f) {
  var on = pages.filter(function (p) { return srcs[p].indexOf(f) >= 0; });
  ok(on.join() === only[f].join(), f + ' подключён только в ' + only[f].join(', ') + (on.join() === only[f].join() ? '' : ' (сейчас: ' + on.join(', ') + ')'));
});

// каждый data/*.js и js/page-*.js подключён хотя бы где-то; и вообще каждый js/*.js
var used = {};
pages.forEach(function (p) { srcs[p].forEach(function (s) { used[s] = true; }); });
var dataFiles = walk('data', []).filter(function (f) { return /\.js$/.test(f); });
var jsFiles = fs.readdirSync(path.join(root, 'js')).filter(function (f) { return /\.js$/.test(f); }).map(function (f) { return 'js/' + f; });
var orphans = dataFiles.concat(jsFiles).filter(function (f) { return !used[f]; });
ok(dataFiles.length > 20, 'найдено data-файлов: ' + dataFiles.length);
ok(orphans.length === 0, 'нет файлов data/*.js и js/*.js, не подключённых ни на одной странице' + (orphans.length ? ' (' + orphans.join(', ') + ')' : ''));
var pageJs = jsFiles.filter(function (f) { return /^js\/page-/.test(f); });
ok(pageJs.every(function (f) { return used[f]; }) && pageJs.length >= pages.length - 1, 'каждый js/page-*.js подключён (' + pageJs.length + ' файлов)');

// у каждой страницы свой page-скрипт (не один на двоих по ошибке)
pages.forEach(function (p) {
  var pg = srcs[p].filter(function (s) { return /^js\/page-/.test(s); });
  var shared = pages.filter(function (q) { return q !== p && pg.some(function (s) { return srcs[q].indexOf(s) >= 0; }); });
  ok(shared.length === 0 || p === 'bank.html' || p === 'budget.html', p + ': page-скрипт ' + pg.join(', ') + (shared.length ? ' используется ещё в ' + shared.join(', ') : ' свой'));
});

// защита от старого кэша: у всех локальных script/link есть ?v=, и версия одна на всех страницах
var allVers = {};
pages.forEach(function (p) {
  var vs = vers[p];
  vs.forEach(function (v) { allVers[v] = true; });
  ok(vs.length > 0 && vs.every(function (v) { return /^v=[\w.-]+$/.test(v); }), p + ': у всех script/link (' + vs.length + ') есть ?v=версия');
});
var vlist = Object.keys(allVers);
ok(vlist.length === 1, 'версия одна на всех страницах и у всех файлов' + (vlist.length === 1 ? ' (' + vlist[0] + ')' : ' (разные: ' + vlist.join(', ') + ')'));
