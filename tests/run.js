/* Запуск всех тестов: node tests/run.js [папка проекта]
   Нужен только Node, без npm. Сайт эту папку не использует.
   Тесты печатают OK / FAIL и не меняют код выхода, поэтому итог считается здесь по их выводу. */
var fs = require('fs'), path = require('path'), spawn = require('child_process').spawnSync;

var root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
var BAD_LINE = /^(FAIL|ERR|BAD|MEQ|CH)\b|^problems [1-9]|^stress bad [1-9]/;
var failed = 0;

var files = fs.readdirSync(__dirname).filter(function (f) { return /\.test\.js$/.test(f); }).sort();
files.forEach(function (f) {
  var r = spawn(process.execPath, [path.join(__dirname, f), root], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  var lines = (r.stdout || '').split(/\r?\n/);
  var bad = lines.filter(function (l) { return BAD_LINE.test(l); });
  var okCount = lines.filter(function (l) { return /^OK\b/.test(l); }).length;
  var crashed = r.status !== 0;
  if (crashed || bad.length) failed++;
  console.log((crashed || bad.length ? 'FAIL ' : 'ok   ') + f + (okCount ? ' (' + okCount + ')' : ''));
  bad.slice(0, 20).forEach(function (l) { console.log('     ' + l); });
  if (crashed) console.log('     ' + String(r.stderr || r.error || '').split(/\r?\n/).slice(0, 8).join('\n     '));
});

console.log(failed ? '\nНе прошло наборов: ' + failed + ' из ' + files.length : '\nВсе наборы прошли: ' + files.length);
process.exit(failed ? 1 : 0);
