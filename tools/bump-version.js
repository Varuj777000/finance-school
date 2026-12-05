/* Ставит новую версию (дата+время) в ?v= у всех локальных <script src> и <link href> во всех .html в корне.
   Запуск перед выкладкой: node tools/bump-version.js [версия]. Без npm. */
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');

function pad(n) { return (n < 10 ? '0' : '') + n; }
var d = new Date();
var version = process.argv[2] || ('' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()));
if (!/^[\w.-]+$/.test(version)) { console.error('Версия: только буквы, цифры, точка, дефис'); process.exit(1); }

// <script ... src="x"> и <link ... href="x"> (кроме внешних адресов, якорей и data:)
var RE = /(<script\b[^>]*?\bsrc\s*=\s*"|<link\b[^>]*?\bhref\s*=\s*")([^"?#]+)(\?[^"#]*)?(")/gi;
var total = 0;
fs.readdirSync(root).filter(function (f) { return /\.html$/.test(f); }).forEach(function (f) {
  var p = path.join(root, f), html = fs.readFileSync(p, 'utf8'), n = 0;
  var out = html.replace(RE, function (m, a, url, q, z) {
    if (/^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) return m;
    n++;
    return a + url + '?v=' + version + z;
  });
  if (out !== html) fs.writeFileSync(p, out);
  total += n;
  console.log(f + ': ' + n);
});
console.log('Версия ' + version + ', ссылок обновлено: ' + total);
