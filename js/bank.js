/* Проверка предложения банка: чистые функции расчёта вклада и кредита. Учебный расчёт (без привязки к стране).
   Вклад: o = {amount, months, rate (% годовых), cap (id из Rules.bank.capOptions), tax (% с процентов), inflation (% годовых)}.
   Кредит: o = {amount, months, rate (% годовых), type: 'annuity' | 'diff', feePct (% от суммы, разово при выдаче), feeMonthly (₽ в месяц)}.
   Подключён только в bank.html. */
(function () {
  var K = {};

  function R() { return Rules.bank; }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function capOption(id) {
    var list = R().capOptions;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // «12 345,6» — пробелы между разрядами, десятичная запятая, без лишних нулей
  K.fmt = function (x, k) {
    var p = Math.pow(10, k == null ? 2 : k), v = Math.round(x * p) / p, neg = v < 0, s = String(Math.abs(v)).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '−' : '') + s[0] + (s[1] ? ',' + s[1] : '');
  };
  K.money = function (x) { return K.fmt(x, 2) + ' ' + Rules.budget.currency; };
  K.pct = function (frac, digits) { return K.fmt(frac * 100, digits == null ? 2 : digits) + '%'; };

  // ---------- проверка ввода: список понятных сообщений (пусто — всё верно) ----------
  function range(errors, name, v, min, max, integer) {
    if (!isNum(v)) { errors.push(name + ': введи число.'); return; }
    if (v < min || v > max) errors.push(name + ': допустимо от ' + min + ' до ' + max + '.');
    else if (integer && v % 1 !== 0) errors.push(name + ': нужно целое число.');
  }

  K.check = function (kind, o) {
    var r = R(), e = [];
    range(e, 'Сумма', o.amount, 1, r.maxAmount);
    range(e, 'Срок в месяцах', o.months, 1, r.maxMonths, true);
    range(e, 'Ставка', o.rate, 0, r.maxRate);
    if (kind === 'deposit') {
      if (!capOption(o.cap)) e.push('Капитализация: выбери вариант из списка.');
      range(e, 'Налог', o.tax, 0, r.maxRate);
      range(e, 'Инфляция', o.inflation, 0, r.maxRate);
    } else {
      if (o.type !== 'annuity' && o.type !== 'diff') e.push('Тип платежа: аннуитетный или дифференцированный.');
      range(e, 'Комиссия за выдачу', o.feePct, 0, r.maxRate);
      range(e, 'Ежемесячная комиссия', o.feeMonthly, 0, r.maxAmount);
    }
    return e;
  };

  // ---------- вклад ----------
  // Итоговая сумма до налога. Без капитализации — простые проценты за весь срок. С капитализацией: полные периоды
  // (1, 3 или 12 месяцев) начисляются «процент на процент», остаток срока короче периода — простыми процентами
  function depositFinal(S, months, rate, cap) {
    var r = rate / 100, step = capOption(cap).months;
    if (!step) return S * (1 + r * months / 12);
    var k = Math.floor(months / step), rem = months - k * step;
    return S * Math.pow(1 + r * step / 12, k) * (1 + r * rem / 12);
  }

  // Эффективная годовая ставка за срок: (итог ÷ вложено)^(12 ÷ срок) − 1
  function annualized(ratio, months) { return Math.pow(ratio, 12 / months) - 1; }

  K.deposit = function (o) {
    var S = o.amount, F = depositFinal(S, o.months, o.rate, o.cap), t = o.tax / 100, inf = o.inflation / 100;
    var interest = F - S, tax = interest * t, net = S + interest - tax;
    var ea = annualized(F / S, o.months), eaNet = annualized(net / S, o.months);
    return { amount: S, months: o.months, final: F, interest: interest, tax: tax, net: net,
      ea: ea, eaNet: eaNet,
      real: (1 + eaNet) / (1 + inf) - 1,                          // реальная доходность после налога и инфляции
      realFinal: net / Math.pow(1 + inf, o.months / 12),          // сколько «сегодняшних» рублей будет стоить сумма на руки
      realGain: net / Math.pow(1 + inf, o.months / 12) - S };
  };

  // Те же условия при разных капитализациях: наглядно, что даёт «процент на процент»
  K.depositCompare = function (o) {
    return R().capOptions.map(function (c) {
      var x = K.deposit({ amount: o.amount, months: o.months, rate: o.rate, cap: c.id, tax: o.tax, inflation: o.inflation });
      return { cap: c, final: x.final, ea: x.ea, net: x.net, current: c.id === o.cap };
    });
  };

  // ---------- кредит ----------
  // Платежи по месяцам (без комиссий): аннуитет — равные, дифференцированный — равная доля долга + проценты на остаток
  function schedule(S, months, rate, type) {
    var i = rate / 100 / 12, rows = [], bal = S, pay, principal, interest;
    var annuity = i === 0 ? S / months : S * i / (1 - Math.pow(1 + i, -months));
    for (var m = 1; m <= months; m++) {
      interest = bal * i;
      if (type === 'diff') { principal = S / months; pay = principal + interest; }
      else { pay = annuity; principal = pay - interest; }
      bal = Math.max(0, bal - principal);
      rows.push({ month: m, pay: pay, principal: principal, interest: interest, balance: bal < 1e-6 ? 0 : bal });
    }
    return rows;
  }

  // Месячная ставка, при которой платежи (с комиссиями) равны полученным деньгам; бисекция. null — если корня нет
  function irrMonthly(cashIn, pays) {
    var r = R().irr, lo = r.low, hi = r.high;
    function npv(x) { var v = -cashIn, d = 1; for (var k = 0; k < pays.length; k++) { d /= 1 + x; v += pays[k] * d; } return v; }
    if (npv(lo) < 0 || npv(hi) > 0) return null; // платежи меньше полученного (отрицательная ставка) или ставка выше верхней границы
    for (var n = 0; n < r.iter; n++) {
      var mid = (lo + hi) / 2;
      if (npv(mid) > 0) lo = mid; else hi = mid;
      if (hi - lo < r.tol) break;
    }
    return (lo + hi) / 2;
  }

  K.loan = function (o) {
    var S = o.amount, rows = schedule(S, o.months, o.rate, o.type), feeUp = S * o.feePct / 100, feeM = o.feeMonthly;
    var pays = rows.map(function (r) { return r.pay + feeM; });
    var sum = function (list, f) { return list.reduce(function (a, x) { return a + f(x); }, 0); };
    var interest = sum(rows, function (r) { return r.interest; }), feeTotal = feeUp + feeM * o.months;
    var totalPay = sum(pays, function (p) { return p; }) + feeUp, cashIn = S - feeUp;
    var im = irrMonthly(cashIn, pays);
    // по годам: сколько долга погашено, сколько процентов, остаток
    var years = [];
    for (var y = 0; y * 12 < rows.length; y++) {
      var part = rows.slice(y * 12, y * 12 + 12);
      years.push({ year: y + 1, principal: sum(part, function (r) { return r.principal; }), interest: sum(part, function (r) { return r.interest; }),
        fees: feeM * part.length, balance: part[part.length - 1].balance });
    }
    return { type: o.type, rows: rows, years: years, first: pays[0], last: pays[pays.length - 1], monthly: o.type === 'annuity' ? pays[0] : null,
      interest: interest, feeUp: feeUp, feeTotal: feeTotal, totalPay: totalPay, overpay: totalPay - S, overpayPct: (totalPay - S) / S, cashIn: cashIn,
      irrMonthly: im, ea: im == null ? null : Math.pow(1 + im, 12) - 1, nominalFull: im == null ? null : im * 12,
      nominal: o.rate / 100, eaNominal: Math.pow(1 + o.rate / 100 / 12, 12) - 1 };
  };

  window.Bank = K;
})();
