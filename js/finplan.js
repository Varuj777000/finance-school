/* «Мой финансовый план»: чистые расчёты (подушка, долговая нагрузка, лавина и снежный ком, выводы отчёта).
   Данные: бюджет (Budget / Store.budget) и Store.finplan(). Ориентиры — Rules.finplan, учебные, без привязки к стране.
   Подключён только в finplan.html. */
(function () {
  var F = {};
  function round2(x) { return Math.round(x * 100) / 100; }

  // Подушка: цель = месяцы × обычные траты месяца (без накоплений); срок — при текущих ежемесячных накоплениях (проценты не считаем)
  F.cushion = function (b, fp) {
    var t = Budget.totals(b), target = round2(t.spent * fp.cushionMonths), left = Math.max(0, round2(target - fp.cushionSaved));
    var months = left <= 0 ? 0 : (t.savings > 0 ? Math.ceil(left / t.savings - 1e-9) : null);
    return { monthlySpend: t.spent, target: target, saved: fp.cushionSaved, left: left, monthly: t.savings, months: months,
      have: t.spent > 0 ? fp.cushionSaved / t.spent : null };
  };

  // Долговая нагрузка: сумма обязательных платежей ÷ доход (null, если дохода нет)
  F.debtLoad = function (debts, income) {
    var pay = debts.reduce(function (a, d) { return a + d.payment; }, 0);
    var level = null, share = income > 0 ? pay / income : null;
    if (share !== null) level = share * 100 <= Rules.finplan.debtLoadOk ? 'ok' : (share * 100 < Rules.finplan.debtLoadHigh ? 'mid' : 'high');
    return { payments: round2(pay), balance: round2(debts.reduce(function (a, d) { return a + d.balance; }, 0)), share: share, level: level };
  };

  // Помесячная симуляция погашения. Каждый месяц: начислить проценты (ставка/12) на остаток, внести минимальные платежи,
  // а общий бюджет на долги (сумма платежей + extra) остаётся постоянным — освободившиеся платежи и extra идут на приоритетный долг.
  // strategy: 'avalanche' (ставка по убыванию) | 'snowball' (остаток по возрастанию). Возвращает {months, interest, paid, order} или null (не погасить)
  F.payoff = function (debts, extra, strategy) {
    var list = debts.filter(function (d) { return d.balance > 0; }).map(function (d, i) {
      return { i: i, name: d.name, bal: d.balance, rate: d.rate / 100 / 12, pay: d.payment };
    });
    if (!list.length) return { months: 0, interest: 0, paid: 0, order: [] };
    var budget = list.reduce(function (a, d) { return a + d.pay; }, 0) + (+extra || 0), interest = 0, paid = 0, order = [];
    for (var m = 1; m <= Rules.finplan.maxMonths; m++) {
      var pool = budget;
      list.forEach(function (d) { if (d.bal > 0) { var x = d.bal * d.rate; d.bal += x; interest += x; } });
      list.forEach(function (d) { // минимальные платежи
        if (d.bal <= 0) return;
        var p = Math.min(d.pay, d.bal, pool); d.bal -= p; pool -= p; paid += p;
      });
      var open = list.filter(function (d) { return d.bal > 1e-9; });
      open.sort(function (a, b) { return strategy === 'snowball' ? (a.bal - b.bal || a.i - b.i) : (b.rate - a.rate || a.i - b.i); });
      open.forEach(function (d) { var p = Math.min(pool, d.bal); d.bal -= p; pool -= p; paid += p; });
      list.forEach(function (d) { if (!d.done && d.bal <= 1e-9) { d.done = true; d.bal = 0; order.push(d.name || ('Долг ' + (d.i + 1))); } });
      if (!list.some(function (d) { return d.bal > 0; })) return { months: m, interest: round2(interest), paid: round2(paid), order: order };
    }
    return null;
  };

  // Сравнение обеих стратегий (null у стратегии, если долг не гасится за maxMonths)
  F.compare = function (debts, extra) {
    return { avalanche: F.payoff(debts, extra, 'avalanche'), snowball: F.payoff(debts, extra, 'snowball') };
  };

  // Нейтральные выводы для отчёта (без советов, куда вкладывать)
  F.insights = function (b, fp) {
    var out = [], t = Budget.totals(b), R = Rules.finplan;
    if (!(t.income > 0)) out.push('В бюджете нет доходов — без них выводы неполные. Заполни бюджет.');
    else if (t.free < 0) out.push('Расходы превышают доходы на ' + Budget.money(t.deficit) + ' в месяц: деньги уходят быстрее, чем приходят.');
    else out.push('После всех расходов и накоплений остаётся ' + Budget.money(t.free) + ' в месяц.');
    var c = F.cushion(b, fp);
    if (!(c.monthlySpend > 0)) out.push('Подушка: трат в бюджете нет, поэтому цель не посчитать.');
    else if (c.left <= 0) out.push('Подушка безопасности на ' + Budget.fmt(c.have, 1) + ' мес. трат — цель (' + fp.cushionMonths + ' мес., учебный ориентир ' + R.cushionMonths.min + '–' + R.cushionMonths.max + ') достигнута.');
    else if (c.months === null) out.push('До цели по подушке не хватает ' + Budget.money(c.left) + ', а регулярных накоплений в бюджете сейчас нет — срок посчитать нельзя.');
    else out.push('До подушки на ' + fp.cushionMonths + ' мес. не хватает ' + Budget.money(c.left) + '; при накоплениях ' + Budget.money(c.monthly) + ' в месяц это ' + c.months + ' мес.');
    var dl = F.debtLoad(fp.debts, t.income);
    if (!fp.debts.length) out.push('Долгов в плане нет.');
    else {
      if (dl.share !== null) out.push('Платежи по долгам — ' + Budget.pct(dl.share) + ' дохода (' + (dl.level === 'ok' ? 'в пределах' : dl.level === 'mid' ? 'ближе к верхней границе' : 'выше') + ' учебного ориентира ' + R.debtLoadOk + '–' + R.debtLoadHigh + '%).');
      var cmp = F.compare(fp.debts, fp.extra), a = cmp.avalanche, s = cmp.snowball;
      if (!a || !s) out.push('При таких платежах долги не гасятся за ' + Math.floor(R.maxMonths / 12) + ' лет: платёж не покрывает проценты.');
      else out.push('Лавина: ' + a.months + ' мес., переплата ' + Budget.money(a.interest) + '; снежный ком: ' + s.months + ' мес., переплата ' + Budget.money(s.interest) + '. ' +
        (a.interest < s.interest - 0.005 ? 'Лавина дешевле на ' + Budget.money(s.interest - a.interest) + '.' : 'Разницы по переплате нет.'));
    }
    var g = b.goal || {};
    if (g.target > 0) {
      var r = Budget.monthsToGoal({ target: g.target, saved: g.saved, monthly: Budget.goalMonthly(b), rate: g.rate, inflation: g.inflation });
      out.push(r ? 'Цель «' + (g.name || 'без названия') + '»: примерно ' + r.months + ' мес. (ставка ' + g.rate + '% и инфляция ' + g.inflation + '% — условные значения).'
        : 'Цель «' + (g.name || 'без названия') + '» при текущих накоплениях за ' + Math.floor(Rules.budget.maxMonths / 12) + ' лет не накапливается.');
    } else out.push('Цель накоплений в бюджете не задана.');
    return out;
  };

  window.FinPlan = F;
})();
