/* Движок мини-таблицы: токенизатор + парсер (рекурсивный спуск) + вычисление по AST. Без eval.
   Публичное API — window.Sheet. Функции — расширяемый реестр Sheet.register(имя, {min, max, lazy, fn}). */
(function () {
  var S = {};
  var ERR = { DIV0: '#ДЕЛ/0!', NAME: '#ИМЯ?', VALUE: '#ЗНАЧ!', REF: '#ССЫЛ!', CYCLE: '#ЦИКЛ!', NA: '#Н/Д', NUM: '#ЧИСЛО!' };
  S.ERR = ERR;

  function SheetError(code, msg) { this.code = code; this.msg = msg || ''; }
  SheetError.prototype.toString = function () { return this.code; };
  S.SheetError = SheetError;
  function fail(code, msg) { throw new SheetError(code, msg); }
  function isErr(v) { return v instanceof SheetError; }
  function ParseError(msg) { this.message = msg; }

  // ---------- адреса ----------
  S.colName = function (n) {
    var s = '';
    while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  };
  S.colIndex = function (s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) n = n * 26 + (s.charCodeAt(i) - 64);
    return n;
  };
  S.addr = function (col, row) { return S.colName(col) + row; };
  S.parseAddr = function (a) {
    var m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(String(a));
    return m ? { col: S.colIndex(m[1].toUpperCase()), row: parseInt(m[2], 10) } : null;
  };
  // 'B2:B6' или 'B2' → {c1,r1,c2,r2}
  S.parseRange = function (text) {
    var p = String(text).split(':'), a = S.parseAddr(p[0]), b = S.parseAddr(p[p.length - 1]);
    if (!a || !b) return null;
    return { c1: Math.min(a.col, b.col), r1: Math.min(a.row, b.row), c2: Math.max(a.col, b.col), r2: Math.max(a.row, b.row) };
  };
  S.expandRange = function (text) {
    var r = S.parseRange(text), out = [];
    if (!r) return out;
    for (var row = r.r1; row <= r.r2; row++) for (var col = r.c1; col <= r.c2; col++) out.push(S.addr(col, row));
    return out;
  };

  // ---------- токенизатор ----------
  var NAME_START = 'A-Za-zА-Яа-яЁё_';
  var RE_NUM = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/;
  var RE_REF = new RegExp('^(\\$?)([A-Za-z]{1,3})(\\$?)(\\d+)(?![' + NAME_START + '0-9(.])');
  var RE_NAME = new RegExp('^[' + NAME_START + '][' + NAME_START + '0-9.]*');
  var RE_ERR = /^#[A-Za-zА-Яа-яЁё\/0-9?!]+/;

  function tokenize(src) {
    var toks = [], i = 0, n = src.length;
    while (i < n) {
      var ws = '';
      while (i < n && /\s/.test(src.charAt(i))) ws += src.charAt(i++);
      if (i >= n) { toks.tail = ws; break; }
      var c = src.charAt(i), rest = src.slice(i), m;
      if (c === '"') {
        var j = i + 1, str = '';
        for (;;) {
          if (j >= n) throw new ParseError('Не закрыта кавычка');
          if (src.charAt(j) === '"') { if (src.charAt(j + 1) === '"') { str += '"'; j += 2; continue; } break; }
          str += src.charAt(j++);
        }
        toks.push({ t: 'str', v: str, text: src.slice(i, j + 1), ws: ws });
        i = j + 1;
      } else if ((m = RE_NUM.exec(rest))) {
        toks.push({ t: 'num', v: Number(m[0]), text: m[0], ws: ws });
        i += m[0].length;
      } else if (c === '#' && (m = RE_ERR.exec(rest))) {
        toks.push({ t: 'err', v: m[0], text: m[0], ws: ws });
        i += m[0].length;
      } else if ((m = RE_REF.exec(rest))) {
        toks.push({ t: 'ref', ac: m[1] === '$', col: S.colIndex(m[2].toUpperCase()), ar: m[3] === '$', row: parseInt(m[4], 10), text: m[0], ws: ws });
        i += m[0].length;
      } else if ((m = RE_NAME.exec(rest))) {
        toks.push({ t: 'name', v: m[0], text: m[0], ws: ws });
        i += m[0].length;
      } else {
        var two = rest.slice(0, 2);
        if (two === '<=' || two === '>=' || two === '<>') { toks.push({ t: 'op', v: two, text: two, ws: ws }); i += 2; }
        else if ('+-*/^%&=<>'.indexOf(c) >= 0) { toks.push({ t: 'op', v: c, text: c, ws: ws }); i++; }
        else if (c === '(') { toks.push({ t: 'lp', text: c, ws: ws }); i++; }
        else if (c === ')') { toks.push({ t: 'rp', text: c, ws: ws }); i++; }
        else if (c === ',' || c === ';') { toks.push({ t: 'sep', text: c, ws: ws }); i++; }
        else if (c === ':') { toks.push({ t: 'colon', text: c, ws: ws }); i++; }
        else throw new ParseError('Недопустимый символ «' + c + '»');
      }
    }
    return toks;
  }

  // ---------- парсер ----------
  // Приоритеты как в Excel: сравнение < & < + − < * / < ^ < унарный минус < % (postfix)
  function parseTokens(toks) {
    var pos = 0;
    function peek() { return toks[pos]; }
    function isOp(t, ops) { return t && t.t === 'op' && ops.indexOf(t.v) >= 0; }

    function compare() {
      var left = concat();
      while (isOp(peek(), ['=', '<>', '<', '>', '<=', '>='])) { var op = toks[pos++].v; left = { n: 'bin', op: op, a: left, b: concat() }; }
      return left;
    }
    function concat() {
      var left = add();
      while (isOp(peek(), ['&'])) { pos++; left = { n: 'bin', op: '&', a: left, b: add() }; }
      return left;
    }
    function add() {
      var left = mul();
      while (isOp(peek(), ['+', '-'])) { var op = toks[pos++].v; left = { n: 'bin', op: op, a: left, b: mul() }; }
      return left;
    }
    function mul() {
      var left = pow();
      while (isOp(peek(), ['*', '/'])) { var op = toks[pos++].v; left = { n: 'bin', op: op, a: left, b: pow() }; }
      return left;
    }
    function pow() {
      var left = unary();
      while (isOp(peek(), ['^'])) { pos++; left = { n: 'bin', op: '^', a: left, b: unary() }; }
      return left;
    }
    function unary() {
      if (isOp(peek(), ['-', '+'])) { var op = toks[pos++].v; return { n: 'un', op: op, x: unary() }; }
      return postfix();
    }
    function postfix() {
      var x = primary();
      while (isOp(peek(), ['%'])) { pos++; x = { n: 'pct', x: x }; }
      return x;
    }
    function primary() {
      var t = toks[pos++];
      if (!t) throw new ParseError('Формула оборвана');
      if (t.t === 'num') return { n: 'num', v: t.v };
      if (t.t === 'str') return { n: 'str', v: t.v };
      if (t.t === 'err') return { n: 'err', v: t.v };
      if (t.t === 'ref') {
        var a = { n: 'ref', col: t.col, row: t.row, ac: t.ac, ar: t.ar };
        if (peek() && peek().t === 'colon') {
          pos++;
          var t2 = toks[pos++];
          if (!t2 || t2.t !== 'ref') throw new ParseError('После «:» ожидалась ссылка');
          return { n: 'range', a: a, b: { n: 'ref', col: t2.col, row: t2.row, ac: t2.ac, ar: t2.ar } };
        }
        return a;
      }
      if (t.t === 'lp') {
        var e = compare();
        var close = toks[pos++];
        if (!close || close.t !== 'rp') throw new ParseError('Не хватает «)»');
        return e;
      }
      if (t.t === 'name') {
        var nx = peek();
        if (nx && nx.t === 'lp') {
          pos++;
          var args = [];
          if (peek() && peek().t === 'rp') { pos++; return { n: 'call', name: t.v.toUpperCase(), args: args }; }
          for (;;) {
            var p = peek();
            if (p && (p.t === 'sep' || p.t === 'rp')) args.push({ n: 'empty' }); else args.push(compare());
            var d = toks[pos++];
            if (!d) throw new ParseError('Не хватает «)»');
            if (d.t === 'rp') break;
            if (d.t !== 'sep') throw new ParseError('Ожидался разделитель аргументов');
          }
          return { n: 'call', name: t.v.toUpperCase(), args: args };
        }
        var up = t.v.toUpperCase();
        if (up === 'TRUE' || up === 'ИСТИНА') return { n: 'bool', v: true };
        if (up === 'FALSE' || up === 'ЛОЖЬ') return { n: 'bool', v: false };
        return { n: 'name', v: t.v };
      }
      throw new ParseError('Неожиданный элемент «' + t.text + '»');
    }

    var ast = compare();
    if (pos < toks.length) throw new ParseError('Лишний текст «' + toks[pos].text + '»');
    return ast;
  }

  S.isFormula = function (raw) { return typeof raw === 'string' && raw.charAt(0) === '='; };

  // Бросает ParseError при синтаксической ошибке
  S.parseFormula = function (text) {
    if (!S.isFormula(text)) throw new ParseError('Формула должна начинаться с «=»');
    return parseTokens(tokenize(text.slice(1)));
  };
  S.tryParse = function (text) {
    try { return { ast: S.parseFormula(text) }; } catch (e) { if (e instanceof ParseError) return { error: e.message }; throw e; }
  };

  function walk(node, fn) {
    if (!node) return;
    fn(node);
    ['a', 'b', 'x'].forEach(function (k) { if (node[k]) walk(node[k], fn); });
    if (node.args) node.args.forEach(function (a) { walk(a, fn); });
  }
  S.hasReference = function (formula) {
    var p = S.tryParse(formula), found = false;
    if (p.ast) walk(p.ast, function (n) { if (n.n === 'ref' || n.n === 'range') found = true; });
    return found;
  };

  // Сдвиг относительных ссылок (протягивание). Выход за границу → #ССЫЛ! в тексте формулы
  S.shiftFormula = function (text, dc, dr) {
    if (!S.isFormula(text)) return text;
    var toks;
    try { toks = tokenize(text.slice(1)); } catch (e) { return text; }
    var out = '=';
    toks.forEach(function (t) {
      var piece = t.text;
      if (t.t === 'ref') {
        var col = t.ac ? t.col : t.col + dc, row = t.ar ? t.row : t.row + dr;
        piece = (col < 1 || row < 1) ? ERR.REF : (t.ac ? '$' : '') + S.colName(col) + (t.ar ? '$' : '') + row;
      }
      out += t.ws + piece;
    });
    return out + (toks.tail || '');
  };

  // ---------- приведение типов ----------
  var RE_NUMSTR = /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
  function toNum(v) {
    if (v === null || v === undefined) return 0;
    if (typeof v === 'number') return v;
    if (typeof v === 'boolean') return v ? 1 : 0;
    if (isErr(v)) throw v;
    var t = String(v).trim().replace(',', '.');
    if (RE_NUMSTR.test(t)) return Number(t);
    return fail(ERR.VALUE);
  }
  function toBool(v) {
    if (v === null || v === undefined) return false;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'number') return v !== 0;
    if (isErr(v)) throw v;
    var u = String(v).toUpperCase();
    if (u === 'TRUE' || u === 'ИСТИНА') return true;
    if (u === 'FALSE' || u === 'ЛОЖЬ') return false;
    return fail(ERR.VALUE);
  }
  function toStr(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'number') return S.formatNumber(v);
    if (typeof v === 'boolean') return v ? 'ИСТИНА' : 'ЛОЖЬ';
    return String(v);
  }
  function checkNum(x) {
    if (isNaN(x) || !isFinite(x)) fail(ERR.NUM);
    return x;
  }
  function rank(v) { return typeof v === 'number' ? 1 : (typeof v === 'string' ? 2 : 3); }
  // -1 / 0 / 1 как в Excel: числа < текст < логические; текст без учёта регистра
  function cmp(a, b) {
    if (a === null) a = typeof b === 'string' ? '' : (typeof b === 'boolean' ? false : 0);
    if (b === null) b = typeof a === 'string' ? '' : (typeof a === 'boolean' ? false : 0);
    var ra = rank(a), rb = rank(b);
    if (ra !== rb) return ra < rb ? -1 : 1;
    if (ra === 2) { a = a.toLowerCase(); b = b.toLowerCase(); }
    return a < b ? -1 : (a > b ? 1 : 0);
  }

  // ---------- аргументы функций ----------
  // Элемент аргумента: {rng:true, v:[[..]]} | {ref:true, v} | {v}
  function scalar(item) {
    if (item.rng) {
      if (item.v.length === 1 && item.v[0].length === 1) { var x = item.v[0][0]; if (isErr(x)) throw x; return x; }
      return fail(ERR.VALUE);
    }
    return item.v;
  }
  function num(item, dflt) {
    if (item === undefined || (item.v === null && !item.rng && !item.ref && item.empty)) return dflt;
    return toNum(scalar(item));
  }
  function flatNums(items) {
    var out = [];
    items.forEach(function (a) {
      if (a.rng) {
        a.v.forEach(function (row) { row.forEach(function (x) { if (isErr(x)) throw x; if (typeof x === 'number') out.push(x); }); });
      } else if (a.ref) {
        if (typeof a.v === 'number') out.push(a.v);
      } else if (!a.empty) {
        out.push(toNum(a.v));
      }
    });
    return out;
  }
  function asRange(item) { return item.rng ? item.v : [[item.v]]; }

  // критерий SUMIF / COUNTIF → предикат
  function makeCriterion(c) {
    if (typeof c === 'number' || typeof c === 'boolean') return function (x) { return typeof x === typeof c && x === c; };
    var s = String(c === null ? '' : c), m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(s), op = m[1] || '=', rest = m[2];
    var isNum = RE_NUMSTR.test(rest.trim().replace(',', '.')), n = isNum ? Number(rest.trim().replace(',', '.')) : null;
    if (isNum) {
      return function (x) {
        if (typeof x !== 'number') return op === '<>';
        return op === '=' ? x === n : op === '<>' ? x !== n : op === '<' ? x < n : op === '>' ? x > n : op === '<=' ? x <= n : x >= n;
      };
    }
    if (op === '=' || op === '<>') {
      var re = new RegExp('^' + rest.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i');
      return function (x) {
        var hit = (typeof x === 'string' || x === null) ? re.test(x === null ? '' : x) : false;
        return op === '=' ? hit : !hit;
      };
    }
    return function (x) {
      if (typeof x !== 'string') return false;
      var k = cmp(x, rest);
      return op === '<' ? k < 0 : op === '>' ? k > 0 : op === '<=' ? k <= 0 : k >= 0;
    };
  }

  // ---------- реестр функций ----------
  S.functions = {};
  S.register = function (name, spec) { S.functions[name.toUpperCase()] = spec; };

  function roundHalfAway(x, d) {
    var m = Math.pow(10, d), s = x < 0 ? -1 : 1;
    return s * Math.round(Number((Math.abs(x) * m).toPrecision(15))) / m;
  }
  function pmtF(r, n, pv, fv, type) {
    if (n === 0) fail(ERR.NUM);
    if (r === 0) return -(pv + fv) / n;
    var p = Math.pow(1 + r, n);
    return -(r * (pv * p + fv)) / ((1 + r * type) * (p - 1));
  }
  function fvF(r, n, pmt, pv, type) {
    if (r === 0) return -(pv + pmt * n);
    var p = Math.pow(1 + r, n);
    return -(pv * p + pmt * (1 + r * type) * (p - 1) / r);
  }
  function pvF(r, n, pmt, fv, type) {
    if (r === 0) return -(fv + pmt * n);
    var p = Math.pow(1 + r, n);
    return -(fv + pmt * (1 + r * type) * (p - 1) / r) / p;
  }
  function npvAt(r, v) {
    var s = 0;
    for (var i = 0; i < v.length; i++) s += v[i] / Math.pow(1 + r, i);
    return s;
  }
  function irrF(v, guess) {
    var pos = v.some(function (x) { return x > 0; }), neg = v.some(function (x) { return x < 0; });
    if (!pos || !neg) fail(ERR.NUM);
    var cfg = Rules.sheet.irr, r = guess, i;
    for (i = 0; i < cfg.maxIter; i++) {
      var f = 0, df = 0;
      for (var k = 0; k < v.length; k++) { f += v[k] / Math.pow(1 + r, k); df -= k * v[k] / Math.pow(1 + r, k + 1); }
      var r2 = r - f / df;
      if (!isFinite(r2) || r2 <= -1) break;
      if (Math.abs(r2 - r) < cfg.tolerance) return r2;
      r = r2;
    }
    var pts = [-0.99, -0.9, -0.5, -0.2, -0.1, 0, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 100, 1000];
    for (i = 0; i < pts.length - 1; i++) {
      var lo = pts[i], hi = pts[i + 1], flo = npvAt(lo, v), fhi = npvAt(hi, v);
      if (flo === 0) return lo;
      if (flo * fhi < 0) {
        for (var it = 0; it < 200; it++) {
          var mid = (lo + hi) / 2, fm = npvAt(mid, v);
          if (flo * fm <= 0) { hi = mid; } else { lo = mid; flo = fm; }
        }
        return (lo + hi) / 2;
      }
    }
    return fail(ERR.NUM);
  }

  S.register('SUM', { min: 1, fn: function (a) { return flatNums(a).reduce(function (s, x) { return s + x; }, 0); } });
  S.register('AVERAGE', { min: 1, fn: function (a) {
    var n = flatNums(a);
    if (!n.length) fail(ERR.DIV0);
    return n.reduce(function (s, x) { return s + x; }, 0) / n.length;
  } });
  S.register('MIN', { min: 1, fn: function (a) { var n = flatNums(a); return n.length ? Math.min.apply(null, n) : 0; } });
  S.register('MAX', { min: 1, fn: function (a) { var n = flatNums(a); return n.length ? Math.max.apply(null, n) : 0; } });
  S.register('COUNT', { min: 1, fn: function (a) {
    var c = 0;
    a.forEach(function (it) {
      if (it.rng) it.v.forEach(function (row) { row.forEach(function (x) { if (typeof x === 'number') c++; }); });
      else if (it.ref) { if (typeof it.v === 'number') c++; }
      else if (!it.empty) { try { toNum(it.v); c++; } catch (e) { if (!isErr(e)) throw e; } }
    });
    return c;
  } });
  S.register('ROUND', { min: 2, max: 2, fn: function (a) { return roundHalfAway(num(a[0]), Math.trunc(num(a[1]))); } });
  S.register('ABS', { min: 1, max: 1, fn: function (a) { return Math.abs(num(a[0])); } });
  S.register('POWER', { min: 2, max: 2, fn: function (a) {
    var x = num(a[0]), y = num(a[1]);
    if (x === 0 && y < 0) fail(ERR.DIV0);
    return checkNum(Math.pow(x, y));
  } });
  S.register('IF', { min: 2, max: 3, lazy: true, fn: function (a, ev) {
    var cond = toBool(ev(a[0]));
    var node = cond ? a[1] : a[2];
    if (!node) return false;
    var v = ev(node);
    return v === null ? 0 : v;
  } });
  function logical(a, name) {
    var vals = [];
    a.forEach(function (it) {
      if (it.rng) it.v.forEach(function (row) { row.forEach(function (x) { if (isErr(x)) throw x; if (typeof x === 'boolean' || typeof x === 'number') vals.push(toBool(x)); }); });
      else if (it.ref) { if (typeof it.v === 'boolean' || typeof it.v === 'number') vals.push(toBool(it.v)); }
      else if (!it.empty) vals.push(toBool(it.v));
    });
    if (!vals.length) fail(ERR.VALUE);
    return vals;
  }
  S.register('AND', { min: 1, fn: function (a) { return logical(a).every(Boolean); } });
  S.register('OR', { min: 1, fn: function (a) { return logical(a).some(Boolean); } });
  S.register('SUMIF', { min: 2, max: 3, fn: function (a) {
    var rg = asRange(a[0]), test = makeCriterion(scalar(a[1])), sr = a[2] ? asRange(a[2]) : rg, sum = 0;
    for (var r = 0; r < rg.length; r++) for (var c = 0; c < rg[r].length; c++) {
      if (isErr(rg[r][c])) throw rg[r][c];
      if (test(rg[r][c])) { var x = sr[r] && sr[r][c]; if (isErr(x)) throw x; if (typeof x === 'number') sum += x; }
    }
    return sum;
  } });
  S.register('COUNTIF', { min: 2, max: 2, fn: function (a) {
    var rg = asRange(a[0]), test = makeCriterion(scalar(a[1])), n = 0;
    rg.forEach(function (row) { row.forEach(function (x) { if (!isErr(x) && test(x)) n++; }); });
    return n;
  } });
  S.register('VLOOKUP', { min: 3, max: 4, fn: function (a) {
    var key = scalar(a[0]), tbl = asRange(a[1]), col = Math.trunc(num(a[2])), approx = a[3] && !a[3].empty ? toBool(scalar(a[3])) : true;
    if (col < 1) fail(ERR.VALUE);
    if (!tbl.length || col > tbl[0].length) fail(ERR.REF);
    var found = -1;
    for (var i = 0; i < tbl.length; i++) {
      var first = tbl[i][0];
      if (isErr(first)) continue;
      if (approx) {
        if (first === null || rank(first) !== rank(key)) continue;
        if (cmp(first, key) <= 0) found = i; else break;
      } else if (first !== null && rank(first) === rank(key) && cmp(first, key) === 0) { found = i; break; }
    }
    if (found < 0) fail(ERR.NA);
    var out = tbl[found][col - 1];
    if (isErr(out)) throw out;
    return out;
  } });
  S.register('PMT', { min: 3, max: 5, fn: function (a) { return checkNum(pmtF(num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0) ? 1 : 0)); } });
  S.register('FV', { min: 3, max: 5, fn: function (a) { return checkNum(fvF(num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0) ? 1 : 0)); } });
  S.register('PV', { min: 3, max: 5, fn: function (a) { return checkNum(pvF(num(a[0]), num(a[1]), num(a[2]), num(a[3], 0), num(a[4], 0) ? 1 : 0)); } });
  S.register('NPV', { min: 2, fn: function (a) {
    var r = num(a[0]), flows = flatNums(a.slice(1)), s = 0;
    if (r === -1) fail(ERR.DIV0);
    flows.forEach(function (v, i) { s += v / Math.pow(1 + r, i + 1); });
    return s;
  } });
  S.register('IRR', { min: 1, max: 2, fn: function (a) { return checkNum(irrF(flatNums([a[0]]), num(a[1], Rules.sheet.irr.guess))); } });

  // ---------- модель таблицы ----------
  function Model(opts) {
    opts = opts || {};
    this.cols = opts.cols || Rules.sheet.cols;
    this.rows = opts.rows || Rules.sheet.rows;
    this.cells = {};      // 'B2' → {raw, fmt}
    this.parsed = {};     // 'B2' → {ast} | {error}
    this.deps = {};       // 'B2' → ['A1', ...] (на какие ячейки ссылается формула)
    this.cache = {};
    this.visiting = {};
    this.evalCount = 0;   // сколько раз реально вычислялись формулы (для проверки инкрементального пересчёта)
  }
  S.Model = Model;

  Model.prototype.inGrid = function (col, row) { return col >= 1 && row >= 1 && col <= this.cols && row <= this.rows; };

  Model.prototype.normAddr = function (a) {
    var p = S.parseAddr(a);
    if (!p || !this.inGrid(p.col, p.row)) throw new Error('Нет такой ячейки: ' + a);
    return S.addr(p.col, p.row);
  };

  Model.prototype.raw = function (a) { var c = this.cells[a.toUpperCase()]; return c ? c.raw : null; };
  Model.prototype.fmt = function (a) { var c = this.cells[a.toUpperCase()]; return c && c.fmt ? c.fmt : 'general'; };
  Model.prototype.setFmt = function (a, f) {
    var k = this.normAddr(a), c = this.cells[k] || (this.cells[k] = { raw: null, fmt: 'general' });
    c.fmt = f;
  };

  Model.prototype.setRaw = function (a, raw) {
    var k = this.normAddr(a);
    var c = this.cells[k] || (this.cells[k] = { raw: null, fmt: 'general' });
    c.raw = (raw === '' || raw === undefined) ? null : raw;
    delete this.parsed[k];
    delete this.deps[k];
    if (S.isFormula(c.raw)) {
      var p = S.tryParse(c.raw);
      this.parsed[k] = p;
      if (p.ast) this.deps[k] = this._collectDeps(p.ast);
    }
    this._invalidate(k);
  };

  Model.prototype._collectDeps = function (ast) {
    var out = {}, self = this;
    walk(ast, function (n) {
      if (n.n === 'ref') { if (self.inGrid(n.col, n.row)) out[S.addr(n.col, n.row)] = true; }
      else if (n.n === 'range') {
        var c1 = Math.min(n.a.col, n.b.col), c2 = Math.max(n.a.col, n.b.col), r1 = Math.min(n.a.row, n.b.row), r2 = Math.max(n.a.row, n.b.row);
        for (var r = Math.max(1, r1); r <= Math.min(self.rows, r2); r++) for (var c = Math.max(1, c1); c <= Math.min(self.cols, c2); c++) out[S.addr(c, r)] = true;
      }
    });
    return Object.keys(out);
  };

  // Сбрасываем кэш изменённой ячейки и всех, кто от неё (транзитивно) зависит
  Model.prototype._invalidate = function (key) {
    var dirty = {}, changed = true, self = this;
    dirty[key] = true;
    while (changed) {
      changed = false;
      Object.keys(this.deps).forEach(function (k) {
        if (!dirty[k] && self.deps[k].some(function (d) { return dirty[d]; })) { dirty[k] = true; changed = true; }
      });
    }
    Object.keys(dirty).forEach(function (k) { delete self.cache[k]; });
  };

  Model.prototype.get = function (a) { return this._cellValue(this.normAddr(a)); };

  Model.prototype._cellValue = function (key) {
    if (Object.prototype.hasOwnProperty.call(this.cache, key)) return this.cache[key];
    var c = this.cells[key];
    if (!c || c.raw === null) return null;
    if (!S.isFormula(c.raw)) return c.raw;
    if (this.visiting[key]) return new SheetError(ERR.CYCLE);
    this.visiting[key] = true;
    this.evalCount++;
    var val, p = this.parsed[key];
    try {
      if (!p || p.error) val = new SheetError(ERR.VALUE, p && p.error);
      else {
        val = this._ev(p.ast);
        if (val === null || val === undefined) val = 0;
        if (typeof val === 'number' && !isFinite(val)) val = new SheetError(ERR.NUM);
      }
    } catch (e) {
      if (isErr(e)) val = e; else { this.visiting[key] = false; throw e; }
    }
    this.visiting[key] = false;
    this.cache[key] = val;
    return val;
  };

  Model.prototype._refValue = function (col, row) {
    if (!this.inGrid(col, row)) fail(ERR.REF);
    var v = this._cellValue(S.addr(col, row));
    if (isErr(v)) throw v;
    return v;
  };

  Model.prototype._range = function (n) {
    var c1 = Math.min(n.a.col, n.b.col), c2 = Math.max(n.a.col, n.b.col), r1 = Math.min(n.a.row, n.b.row), r2 = Math.max(n.a.row, n.b.row);
    if (!this.inGrid(c1, r1) || !this.inGrid(c2, r2)) fail(ERR.REF);
    var out = [];
    for (var r = r1; r <= r2; r++) {
      var row = [];
      for (var c = c1; c <= c2; c++) row.push(this._cellValue(S.addr(c, r)));
      out.push(row);
    }
    return out;
  };

  Model.prototype._arg = function (node) {
    if (node.n === 'range') return { rng: true, v: this._range(node) };
    if (node.n === 'ref') return { ref: true, v: this._refValue(node.col, node.row) };
    if (node.n === 'empty') return { v: null, empty: true };
    return { v: this._ev(node) };
  };

  Model.prototype._ev = function (node) {
    var self = this;
    switch (node.n) {
      case 'num': case 'str': case 'bool': return node.v;
      case 'err': throw new SheetError(node.v);
      case 'empty': return null;
      case 'name': return fail(ERR.NAME);
      case 'ref': return this._refValue(node.col, node.row);
      case 'range': return fail(ERR.VALUE);
      case 'pct': return toNum(this._ev(node.x)) / 100;
      case 'un': { var x = toNum(this._ev(node.x)); return node.op === '-' ? -x : x; }
      case 'bin': {
        var a = this._ev(node.a), b = this._ev(node.b);
        switch (node.op) {
          case '+': return checkNum(toNum(a) + toNum(b));
          case '-': return checkNum(toNum(a) - toNum(b));
          case '*': return checkNum(toNum(a) * toNum(b));
          case '/': { var d = toNum(b); if (d === 0) fail(ERR.DIV0); return checkNum(toNum(a) / d); }
          case '^': { var base = toNum(a), ex = toNum(b); if (base === 0 && ex < 0) fail(ERR.DIV0); return checkNum(Math.pow(base, ex)); }
          case '&': return toStr(a) + toStr(b);
          case '=': return cmp(a, b) === 0;
          case '<>': return cmp(a, b) !== 0;
          case '<': return cmp(a, b) < 0;
          case '>': return cmp(a, b) > 0;
          case '<=': return cmp(a, b) <= 0;
          default: return cmp(a, b) >= 0;
        }
      }
      case 'call': {
        var spec = S.functions[node.name];
        if (!spec) fail(ERR.NAME);
        var n = node.args.length;
        if (n < (spec.min || 0) || n > (spec.max === undefined ? Infinity : spec.max)) fail(ERR.VALUE);
        if (spec.lazy) return spec.fn(node.args, function (nd) { return self._ev(nd); });
        return spec.fn(node.args.map(function (nd) { return self._arg(nd); }));
      }
    }
    return fail(ERR.VALUE);
  };

  Model.prototype.clone = function () {
    var m = new Model({ cols: this.cols, rows: this.rows }), self = this;
    Object.keys(this.cells).forEach(function (k) {
      m.setRaw(k, self.cells[k].raw);
      m.cells[k].fmt = self.cells[k].fmt;
    });
    return m;
  };

  // Протягивание: ячейки dst, не входящие в src, получают копию ячейки src с кратным смещением
  Model.prototype.fill = function (src, dst, skip) {
    var h = src.r2 - src.r1 + 1, w = src.c2 - src.c1 + 1, n = 0;
    for (var r = dst.r1; r <= dst.r2; r++) for (var c = dst.c1; c <= dst.c2; c++) {
      if (r >= src.r1 && r <= src.r2 && c >= src.c1 && c <= src.c2) continue;
      if (!this.inGrid(c, r)) continue;
      var addr = S.addr(c, r);
      if (skip && skip(addr)) continue;
      var sr = src.r1 + (((r - src.r1) % h) + h) % h, sc = src.c1 + (((c - src.c1) % w) + w) % w;
      var from = this.cells[S.addr(sc, sr)], raw = from ? from.raw : null;
      this.setRaw(addr, S.isFormula(raw) ? S.shiftFormula(raw, c - sc, r - sr) : raw);
      this.cells[addr].fmt = from && from.fmt ? from.fmt : 'general';
      n++;
    }
    return n;
  };

  // ---------- ввод и отображение ----------
  // Текст из строки формул → {raw, fmt?}
  S.parseInput = function (text) {
    var t = String(text).trim();
    if (t === '') return { raw: null };
    if (t.charAt(0) === '=') return { raw: t };
    var pct = /^([-+]?\d+([.,]\d+)?)\s*%$/.exec(t);
    if (pct) return { raw: Number(pct[1].replace(',', '.')) / 100, fmt: 'pct' };
    var plain = t.replace(/\s/g, '');
    if (/^[-+]?(\d+([.,]\d+)?|[.,]\d+)$/.test(plain)) return { raw: Number(plain.replace(',', '.')) };
    return { raw: t };
  };

  S.formatNumber = function (v) {
    if (!isFinite(v)) return String(v);
    var a = Math.abs(v);
    if (a !== 0 && (a >= 1e15 || a < 1e-9)) return v.toExponential(5).replace('.', ',').replace('e', 'E');
    return String(Number(v.toPrecision(Rules.sheet.displayDigits))).replace('.', ',');
  };
  function group(intPart) { return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
  S.formatValue = function (v, fmt) {
    if (v === null || v === undefined) return '';
    if (isErr(v)) return v.code;
    if (typeof v === 'boolean') return v ? 'ИСТИНА' : 'ЛОЖЬ';
    if (typeof v === 'string') return v;
    if (fmt === 'rub') {
      var f = Math.abs(v).toFixed(Rules.sheet.moneyDecimals).split('.');
      return (v < 0 ? '−' : '') + group(f[0]) + (f[1] ? ',' + f[1] : '') + ' ₽';
    }
    if (fmt === 'pct') return String(Number((v * 100).toFixed(Rules.sheet.percentDecimals))).replace('.', ',') + '%';
    return S.formatNumber(v);
  };
  S.display = function (model, a) { return S.formatValue(model.get(a), model.fmt(a)); };

  // ---------- CSV ----------
  S.toCSV = function (model) {
    var sep = Rules.sheet.csv.separator, maxC = 0, maxR = 0;
    Object.keys(model.cells).forEach(function (k) {
      if (model.cells[k].raw === null) return;
      var p = S.parseAddr(k);
      maxC = Math.max(maxC, p.col); maxR = Math.max(maxR, p.row);
    });
    var lines = [];
    for (var r = 1; r <= maxR; r++) {
      var row = [];
      for (var c = 1; c <= maxC; c++) {
        var v = model.get(S.addr(c, r)), cell;
        if (v === null) cell = '';
        else if (typeof v === 'number') cell = String(v).replace('.', ',');
        else cell = S.formatValue(v, 'general');
        if (typeof v === 'string' && /^[=+\-@]/.test(cell)) cell = "'" + cell;
        if (cell.indexOf(sep) >= 0 || /["\r\n]/.test(cell)) cell = '"' + cell.replace(/"/g, '""') + '"';
        row.push(cell);
      }
      lines.push(row.join(sep));
    }
    return (Rules.sheet.csv.bom ? '﻿' : '') + lines.join('\r\n');
  };

  // ---------- задания ----------
  S.buildTaskModel = function (task) {
    var m = new Model();
    Object.keys(task.sheet.cells).forEach(function (a) { m.setRaw(a, task.sheet.cells[a]); });
    Object.keys(task.sheet.fmt || {}).forEach(function (a) { m.setFmt(a, task.sheet.fmt[a]); });
    return m;
  };
  S.lockedCells = function (task) {
    var out = {};
    Object.keys(task.sheet.cells).forEach(function (a) { if (task.sheet.cells[a] !== null && task.sheet.cells[a] !== '') out[a.toUpperCase()] = true; });
    return out;
  };
  S.applySolutions = function (task, m) {
    task.solutions.forEach(function (s) {
      m.setRaw(s.at, s.formula);
      if (s.to) { var r = S.parseRange(s.at + ':' + s.to); m.fill(S.parseRange(s.at), r); }
    });
    return m;
  };
  S.referenceModel = function (task) { return S.applySolutions(task, S.buildTaskModel(task)); };

  function sameValue(got, want, tol) {
    if (typeof want === 'number') return typeof got === 'number' && Math.abs(got - want) <= tol + 1e-9;
    if (typeof want === 'boolean') return got === want;
    return typeof got === 'string' && got.trim().toLowerCase() === String(want).trim().toLowerCase();
  }
  function cellOrder(a, b) { var x = S.parseAddr(a), y = S.parseAddr(b); return x.row - y.row || x.col - y.col; }

  // Проверка по РЕЗУЛЬТАТУ: значение в ячейках-целях + «формула, а не число» + пересчёт при смене данных.
  S.checkTask = function (task, user) {
    var tol = task.tolerance !== undefined ? task.tolerance : Rules.sheet.defaultTolerance;
    var res = { ok: true, items: [], matchedMistake: false };
    var cells = Object.keys(task.expect).sort(cellOrder);
    cells.forEach(function (a) {
      var raw = user.raw(a), item = { cell: a, ok: false, kind: '' };
      if (!S.isFormula(raw)) {
        item.kind = 'notFormula';
        item.reason = '«' + a + '»: ' + (raw === null ? 'ячейка пуста' : 'здесь ' + (typeof raw === 'number' ? 'готовое число' : 'текст') + ', а не формула') +
          '. Ответ нужно получать формулой (она начинается с «=» и берёт данные из таблицы), иначе при изменении данных он не пересчитается.';
      } else if (!task.noRefs && !S.hasReference(raw)) {
        item.kind = 'noRefs';
        item.reason = '«' + a + '»: формула не ссылается ни на одну ячейку таблицы — это всё равно что вписать готовое число.';
      } else {
        var v = user.get(a);
        if (isErr(v)) { item.kind = 'error'; item.reason = '«' + a + '»: формула возвращает ошибку ' + v.code + '.'; }
        else if (!sameValue(v, task.expect[a], tol)) { item.kind = 'wrong'; item.reason = '«' + a + '»: сейчас там ' + S.formatValue(v, user.fmt(a)) + ' — это не тот результат, который нужен.'; }
        else item.ok = true;
      }
      if (!item.ok) res.ok = false;
      res.items.push(item);
    });

    // «Формула пересчитывается»: меняем исходные данные и сравниваем с эталоном
    if (res.ok && task.vary && task.vary.length) {
      var factors = Rules.sheet.varyFactors, ref = S.referenceModel(task);
      for (var fi = 0; fi < factors.length && res.ok; fi++) {
        var u2 = user.clone(), r2 = ref.clone();
        task.vary.forEach(function (rg) {
          S.expandRange(rg).forEach(function (a) {
            var base = task.sheet.cells[a];
            if (typeof base !== 'number') return;
            var nv = Number((base * factors[fi]).toFixed(4));
            u2.setRaw(a, nv); r2.setRaw(a, nv);
          });
        });
        for (var ci = 0; ci < cells.length; ci++) {
          var a2 = cells[ci], gv = u2.get(a2), wv = r2.get(a2);
          var okv = isErr(wv) ? isErr(gv) && gv.code === wv.code : sameValue(gv, wv, Math.max(tol, Math.abs(typeof wv === 'number' ? wv : 0) * 1e-9));
          if (!okv) {
            res.ok = false;
            res.items.forEach(function (it) { if (it.cell === a2) { it.ok = false; it.kind = 'notDynamic'; it.reason = '«' + a2 + '»: при изменении исходных данных результат перестал совпадать с ожидаемым — похоже, в формуле вместо ссылки на ячейку зашито число или не учтено условие.'; } });
            break;
          }
        }
      }
    }

    var mk = task.mistake;
    if (!res.ok && mk && mk.cell && mk.value !== null && mk.value !== undefined && S.isFormula(user.raw(mk.cell))) {
      var mv = user.get(mk.cell);
      res.matchedMistake = sameValue(mv, mk.value, tol);
    }
    res.reasons = res.items.filter(function (i) { return !i.ok; }).map(function (i) { return i.reason; });
    return res;
  };

  window.Sheet = S;
})();
