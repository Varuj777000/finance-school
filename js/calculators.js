/* Интерактивные калькуляторы для уроков (чистый JS). Диапазоны ползунков — в Rules.calculators.
   Расчёты — чистые функции (compound / effective / loan), отрисовка — Calculators.render(name). */
(function () {
  var C = {};

  // ---------- расчёты ----------
  // amount ₽, rate % годовых, years → строки по годам: простой и сложный процент
  C.compound = function (p) {
    var r = p.rate / 100, rows = [];
    for (var y = 0; y <= p.years; y++) {
      rows.push({ year: y, simple: p.amount * (1 + r * y), compound: p.amount * Math.pow(1 + r, y) });
    }
    var last = rows[rows.length - 1];
    return { rows: rows, simple: last.simple, compound: last.compound, doubling: 72 / p.rate };
  };

  // Баланс по годам при разной капитализации + эффективная ставка (1 + r/n)^n − 1
  C.effective = function (p) {
    var opts = Rules.calculators.effective.compounding, r = p.rate / 100;
    var rows = [];
    for (var y = 0; y <= p.years; y++) {
      rows.push({ year: y, balances: opts.map(function (o) { return p.amount * Math.pow(1 + r / o.n, o.n * y); }) });
    }
    return { options: opts, rows: rows, effective: opts.map(function (o) { return (Math.pow(1 + r / o.n, o.n) - 1) * 100; }) };
  };

  // Аннуитет и дифференцированные платежи; таблица агрегируется по годам (по 12 месяцев)
  C.loan = function (p) {
    var n = p.months, i = p.rate / 1200, S = p.amount;
    var pay = i === 0 ? S / n : S * i / (1 - Math.pow(1 + i, -n));
    var aBal = S, dBal = S, principal = S / n;
    var aTotal = 0, dTotal = 0, dFirst = 0, dLast = 0;
    var years = [], cur = null;
    for (var m = 1; m <= n; m++) {
      var aInt = aBal * i, dInt = dBal * i, dPay = principal + dInt;
      aBal -= pay - aInt;
      dBal -= principal;
      aTotal += pay;
      dTotal += dPay;
      if (m === 1) dFirst = dPay;
      if (m === n) dLast = dPay;
      var y = Math.ceil(m / 12);
      if (!cur || cur.year !== y) years.push(cur = { year: y, aPaid: 0, aInterest: 0, dPaid: 0, dInterest: 0, aBalance: 0, dBalance: 0 });
      cur.aPaid += pay; cur.aInterest += aInt; cur.dPaid += dPay; cur.dInterest += dInt;
      cur.aBalance = Math.max(0, aBal); cur.dBalance = Math.max(0, dBal);
    }
    return {
      annuity: { payment: pay, total: aTotal, overpay: aTotal - S },
      diff: { first: dFirst, last: dLast, total: dTotal, overpay: dTotal - S },
      years: years
    };
  };

  // Инвестиционный проект: вложение в год 0, одинаковый поток в годы 1..years, ставка дисконтирования
  C.npv = function (p) {
    var r = p.rate / 100, rows = [], cum = 0, npv = 0, flows = [-p.investment], payback = null, dpayback = null, plain = 0;
    for (var t = 0; t <= p.years; t++) {
      var cf = t === 0 ? -p.investment : p.flow, fac = 1 / Math.pow(1 + r, t), pv = cf * fac;
      cum += pv; npv += pv; plain += cf;
      if (t > 0) flows.push(cf);
      if (payback === null && plain >= 0) payback = t;
      if (dpayback === null && cum >= 0) dpayback = t;
      rows.push({ year: t, flow: cf, factor: fac, pv: pv, cum: cum });
    }
    var irr = null, lo = -0.99, hi = 10;
    function f(x) { return flows.reduce(function (s, v, k) { return s + v / Math.pow(1 + x, k); }, 0); }
    if (f(lo) * f(hi) < 0) {
      for (var i = 0; i < 200; i++) { var mid = (lo + hi) / 2; if (f(lo) * f(mid) <= 0) hi = mid; else lo = mid; }
      irr = (lo + hi) / 2 * 100;
    }
    return { rows: rows, npv: npv, irr: irr, payback: payback, discountedPayback: dpayback };
  };

  // Инфляция: во сколько вырастет цена сегодняшних покупок и сколько «сегодняшних» денег стоит сумма через years лет
  C.inflation = function (p) {
    var i = p.inflation / 100, rows = [];
    for (var y = 0; y <= p.years; y++) {
      rows.push({ year: y, price: p.amount * Math.pow(1 + i, y), real: p.amount / Math.pow(1 + i, y) });
    }
    var last = rows[rows.length - 1];
    return { rows: rows, price: last.price, real: last.real, lost: p.amount - last.real };
  };

  // Окупаемость: вложение, ежемесячная прибыль, срок жизни (мес.)
  C.payback = function (p) {
    var months = p.investment / p.profit, total = p.profit * p.months, rows = [];
    for (var m = 0; m <= p.months; m++) rows.push({ month: m, cum: p.profit * m - p.investment });
    return { rows: rows, months: months, total: total, net: total - p.investment, ratio: total / p.investment, ok: months <= p.months };
  };

  // ---------- отрисовка ----------
  function money(v) { return Math.round(v).toLocaleString('ru-RU') + ' ₽'; }

  function slider(cfg, label, fmt, onChange) {
    var el = App.el;
    var out = el('output', { class: 'calc-out' });
    var input = el('input', { type: 'range', min: cfg.min, max: cfg.max, step: cfg.step, value: cfg.value, 'aria-label': label });
    var wrap = el('label', { class: 'calc-field' }, [el('span', { class: 'calc-label', text: label }), input, out]);
    var get = function () { return Number(input.value); };
    var upd = function () { out.textContent = fmt(get()); };
    input.addEventListener('input', function () { upd(); onChange(); });
    upd();
    return { node: wrap, get: get };
  }

  function table(head, rows) {
    var el = App.el;
    return el('div', { class: 'calc-table-wrap' }, el('table', { class: 'calc-table' }, [
      el('thead', {}, el('tr', {}, head.map(function (h) { return el('th', { text: h }); }))),
      el('tbody', {}, rows.map(function (r) { return el('tr', {}, r.map(function (c) { return el('td', { text: c }); })); }))
    ]));
  }

  var VIEWS = {
    compound: function (cfg, out, read) {
      var c = C.compound(read());
      out.summary.innerHTML = '';
      out.summary.appendChild(App.el('p', {}, [
        'Простой процент: ', App.el('b', { text: money(c.simple) }), ' · сложный: ', App.el('b', { text: money(c.compound) }),
        ' · удвоение по правилу 72: ≈ ', App.el('b', { text: c.doubling.toFixed(1).replace('.', ',') + ' лет' })
      ]));
      out.table.innerHTML = '';
      out.table.appendChild(table(['Год', 'Простой', 'Сложный'], c.rows.map(function (r) { return [String(r.year), money(r.simple), money(r.compound)]; })));
    },
    effective: function (cfg, out, read) {
      var c = C.effective(read());
      out.summary.innerHTML = '';
      out.summary.appendChild(App.el('p', {}, ['Эффективная ставка: '].concat(c.options.map(function (o, k) {
        return [App.el('b', { text: c.effective[k].toFixed(2).replace('.', ',') + '%' }), ' (' + o.label + ')' + (k < c.options.length - 1 ? ' · ' : '')];
      }))));
      out.table.innerHTML = '';
      out.table.appendChild(table(['Год'].concat(c.options.map(function (o) { return o.label.replace('раз ', 'Раз '); })),
        c.rows.map(function (r) { return [String(r.year)].concat(r.balances.map(money)); })));
    },
    loan: function (cfg, out, read) {
      var c = C.loan(read());
      out.summary.innerHTML = '';
      out.summary.appendChild(App.el('p', {}, [
        'Аннуитет: платёж ', App.el('b', { text: money(c.annuity.payment) }), ', переплата ', App.el('b', { text: money(c.annuity.overpay) }), '.'
      ]));
      out.summary.appendChild(App.el('p', {}, [
        'Дифференцированные: первый платёж ', App.el('b', { text: money(c.diff.first) }), ', последний ', App.el('b', { text: money(c.diff.last) }),
        ', переплата ', App.el('b', { text: money(c.diff.overpay) }), '.'
      ]));
      out.table.innerHTML = '';
      out.table.appendChild(table(['Год', 'Аннуитет: выплачено', 'проценты', 'остаток долга', 'Диффер.: выплачено', 'проценты', 'остаток долга'],
        c.years.map(function (y) { return [String(y.year), money(y.aPaid), money(y.aInterest), money(y.aBalance), money(y.dPaid), money(y.dInterest), money(y.dBalance)]; })));
    }
  };

  VIEWS.npv = function (cfg, out, read) {
    var c = C.npv(read());
    out.summary.innerHTML = '';
    out.summary.appendChild(App.el('p', {}, [
      'NPV: ', App.el('b', { text: money(c.npv) }), ' · IRR: ', App.el('b', { text: c.irr === null ? 'нет (потоки не окупают вложение)' : c.irr.toFixed(1).replace('.', ',') + '%' }),
      ' · окупаемость: ', App.el('b', { text: c.payback === null ? 'не окупается' : c.payback + ' г.' }),
      ' · с дисконтированием: ', App.el('b', { text: c.discountedPayback === null ? 'не окупается' : c.discountedPayback + ' г.' })
    ]));
    out.summary.appendChild(App.el('p', { class: 'muted small', text: c.npv > 0 ? 'NPV > 0: проект даёт больше требуемой ставки.' : 'NPV ≤ 0: проект не обеспечивает требуемую ставку.' }));
    out.table.innerHTML = '';
    out.table.appendChild(table(['Год', 'Поток', 'Коэффициент', 'Приведённая', 'Накоплено'],
      c.rows.map(function (r) { return [String(r.year), money(r.flow), r.factor.toFixed(4).replace('.', ','), money(r.pv), money(r.cum)]; })));
  };

  VIEWS.inflation = function (cfg, out, read) {
    var c = C.inflation(read());
    out.summary.innerHTML = '';
    out.summary.appendChild(App.el('p', {}, [
      'Покупки на сегодняшнюю сумму будут стоить ', App.el('b', { text: money(c.price) }),
      ' · сама сумма в сегодняшних ценах стоит ', App.el('b', { text: money(c.real) }), ' (теряется ', App.el('b', { text: money(c.lost) }), ').'
    ]));
    out.table.innerHTML = '';
    out.table.appendChild(table(['Год', 'Цена тех же покупок', 'Покупательная способность суммы'],
      c.rows.map(function (r) { return [String(r.year), money(r.price), money(r.real)]; })));
  };

  VIEWS.payback = function (cfg, out, read) {
    var c = C.payback(read());
    out.summary.innerHTML = '';
    out.summary.appendChild(App.el('p', {}, [
      'Окупаемость: ', App.el('b', { text: c.months.toFixed(1).replace('.', ',') + ' мес.' }),
      ' · за срок жизни прибыль ', App.el('b', { text: money(c.total) }), ', чистый итог ', App.el('b', { text: money(c.net) }),
      ' · отношение к вложению ', App.el('b', { text: c.ratio.toFixed(1).replace('.', ',') })
    ]));
    out.summary.appendChild(App.el('p', { class: 'muted small', text: c.ok ? 'Вложение окупается раньше, чем заканчивается срок жизни.' : 'Срок жизни короче окупаемости: вложение не вернётся.' }));
    out.table.innerHTML = '';
    out.table.appendChild(table(['Месяц', 'Накопленный итог'], c.rows.map(function (r) { return [String(r.month), money(r.cum)]; })));
  };

  var FIELDS = {
    inflation: [['amount', 'Сумма', money], ['inflation', 'Инфляция в год', function (v) { return String(v).replace('.', ',') + '%'; }], ['years', 'Срок', function (v) { return v + ' лет'; }]],
    payback: [['investment', 'Вложение (например, CAC)', money], ['profit', 'Прибыль в месяц', money], ['months', 'Срок жизни', function (v) { return v + ' мес.'; }]],
    compound: [['amount', 'Сумма', money], ['rate', 'Ставка в год', function (v) { return String(v).replace('.', ',') + '%'; }], ['years', 'Срок', function (v) { return v + ' лет'; }]],
    effective: [['amount', 'Сумма', money], ['rate', 'Номинальная ставка', function (v) { return String(v).replace('.', ',') + '%'; }], ['years', 'Срок', function (v) { return v + ' лет'; }]],
    npv: [['investment', 'Вложение', money], ['flow', 'Поток в год', money], ['years', 'Срок', function (v) { return v + ' лет'; }], ['rate', 'Ставка', function (v) { return String(v).replace('.', ',') + '%'; }]],
    loan: [['amount', 'Сумма кредита', money], ['rate', 'Ставка в год', function (v) { return String(v).replace('.', ',') + '%'; }], ['months', 'Срок', function (v) { return v + ' мес.'; }]]
  };

  C.render = function (name) {
    var el = App.el, cfg = Rules.calculators[name];
    if (!cfg || !VIEWS[name]) return el('p', { class: 'error', text: 'Калькулятор «' + name + '» не найден.' });
    var out = { summary: el('div', { class: 'calc-summary', 'aria-live': 'polite' }), table: el('div', {}) };
    var sliders = {};
    var read = function () {
      var p = {};
      Object.keys(sliders).forEach(function (k) { p[k] = sliders[k].get(); });
      return p;
    };
    var redraw = function () { VIEWS[name](cfg, out, read); };
    var controls = el('div', { class: 'calc-controls' });
    FIELDS[name].forEach(function (f) {
      sliders[f[0]] = slider(cfg[f[0]], f[1], f[2], redraw);
      controls.appendChild(sliders[f[0]].node);
    });
    var box = el('div', { class: 'calc' }, [el('h3', { text: 'Калькулятор' }), controls, out.summary, out.table]);
    redraw();
    return box;
  };

  window.Calculators = C;
})();
