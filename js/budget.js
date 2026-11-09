/* Бюджет ученика: чистые функции расчёта (итоги, доли, срок накопления, советы, задачи по своим числам).
   Модель: {income:[{id,name,amount}], expenses:[{id,name,cat,amount}], goal:{name,target,saved,monthly,rate,inflation}}.
   Суммы — за месяц. Категории и ориентир 50/30/20 — в Rules.budget. Подключён только в budget.html. */
(function () {
  var B = {};

  // «12 345,6» — пробелы между разрядами, десятичная запятая, без лишних нулей
  B.fmt = function (x, k) {
    var p = Math.pow(10, k == null ? 2 : k), v = Math.round(x * p) / p, neg = v < 0, s = String(Math.abs(v)).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return (neg ? '−' : '') + s[0] + (s[1] ? ',' + s[1] : '');
  };
  B.money = function (x) { return B.fmt(x, 2) + ' ' + Rules.budget.currency; };
  B.pct = function (frac) { return B.fmt(frac * 100, 1) + '%'; };

  B.category = function (id) {
    var list = Rules.budget.categories;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list.filter(function (c) { return c.id === 'other'; })[0] || list[list.length - 1];
  };

  function sum(list, pred) {
    return (list || []).reduce(function (a, l) { return a + (!pred || pred(l) ? (+l.amount || 0) : 0); }, 0);
  }
  function round2(x) { return Math.round(x * 100) / 100; }

  // Итоги месяца. saved — строки «Накопления» (план), free — что осталось нераспределённым (может быть < 0 — это дефицит),
  // savings — сколько реально уходит в накопления: отложенное (не больше, чем остаётся после трат) + положительный остаток
  B.totals = function (b) {
    var income = sum(b.income);
    var saved = sum(b.expenses, function (l) { return B.category(l.cat).type === 'save'; });
    var spent = sum(b.expenses) - saved;
    var free = round2(income - spent - saved);
    // реально отложить можно не больше, чем остаётся после обычных трат: при нехватке запланированные накопления «не набираются»
    var available = income - spent;
    var savings = round2(Math.max(0, Math.min(saved, available)) + Math.max(0, free));
    var need = sum(b.expenses, function (l) { return B.category(l.cat).type === 'need'; });
    var want = sum(b.expenses, function (l) { return B.category(l.cat).type === 'want'; });
    return { income: round2(income), spent: round2(spent), saved: round2(saved), free: free, deficit: free < 0 ? -free : 0, savings: savings,
      need: round2(need), want: round2(want),
      rate: income > 0 ? savings / income : null };
  };

  // Доли дохода по группам для сравнения с ориентиром: нужды / желания / накопления (null, если дохода нет)
  B.split = function (b) {
    var t = B.totals(b);
    if (!(t.income > 0)) return null;
    return { need: t.need / t.income, want: t.want / t.income, save: t.savings / t.income };
  };

  // Расходы по категориям, по убыванию: [{cat, amount, share}] (share — доля дохода, null без дохода)
  B.byCategory = function (b) {
    var income = sum(b.income), by = {};
    (b.expenses || []).forEach(function (l) { var id = B.category(l.cat).id; by[id] = (by[id] || 0) + (+l.amount || 0); });
    return Object.keys(by).filter(function (id) { return by[id] > 0; })
      .map(function (id) { return { cat: B.category(id), amount: round2(by[id]), share: income > 0 ? by[id] / income : null }; })
      .sort(function (a, c) { return c.amount - a.amount; });
  };

  // Сколько откладывается в месяц на цель: введённая сумма или, если не введена, всё накопительное из бюджета
  B.goalMonthly = function (b) {
    var g = b.goal || {};
    return g.monthly > 0 ? g.monthly : B.totals(b).savings;
  };

  // За сколько месяцев накопится цель. o: {target, saved, monthly, rate (% годовых), inflation (% годовых)}.
  // Раз в месяц: остаток × (1 + ставка/12) + взнос (проценты начисляются на прошлый остаток, взнос — в конце месяца);
  // цена цели растёт на инфляцию (в месяц — (1 + инфл.)^(1/12)). Налоги не учитываются.
  // Возвращает {months, price, balance} или null, если за Rules.budget.maxMonths не накопить
  B.monthsToGoal = function (o) {
    var max = Rules.budget.maxMonths, bal = +o.saved || 0, m = +o.monthly || 0, T = +o.target || 0;
    var r = (+o.rate || 0) / 100 / 12, pm = Math.pow(1 + (+o.inflation || 0) / 100, 1 / 12), price = T;
    if (!(T > 0)) return null;
    for (var n = 0; n <= max; n++) {
      if (bal >= price - 1e-9) return { months: n, price: price, balance: bal };
      bal = bal * (1 + r) + m;
      price = price * pm;
    }
    return null;
  };

  // Четыре сценария накопления: дома / на вкладе × без инфляции / с инфляцией
  B.goalScenarios = function (b) {
    var g = b.goal || {}, monthly = B.goalMonthly(b);
    var base = { target: g.target, saved: g.saved, monthly: monthly };
    function sc(title, rate, infl) { return { title: title, rate: rate, inflation: infl, result: B.monthsToGoal({ target: base.target, saved: base.saved, monthly: base.monthly, rate: rate, inflation: infl }) }; }
    return { monthly: monthly, rows: [
      sc('Откладывать дома, цена не меняется', 0, 0),
      sc('Откладывать дома, цена растёт с инфляцией ' + B.fmt(g.inflation, 1) + '%', 0, g.inflation),
      sc('Вклад под ' + B.fmt(g.rate, 1) + '% годовых, цена не меняется', g.rate, 0),
      sc('Вклад под ' + B.fmt(g.rate, 1) + '% и инфляция ' + B.fmt(g.inflation, 1) + '%', g.rate, g.inflation)
    ] };
  };

  // Советы по бюджету: нейтральные выводы из чисел и сравнение с учебным ориентиром (не рекомендация вкладывать куда-либо)
  B.insights = function (b) {
    var t = B.totals(b), R = Rules.budget, out = [];
    if (!(t.income > 0)) return [{ kind: 'info', text: 'Добавь хотя бы один доход, и бюджет начнёт считаться.' }];
    var sp = B.split(b), tol = R.tolerancePp / 100;
    if (t.deficit > 0) out.push({ kind: 'warn', text: 'Расходы и накопления больше дохода на ' + B.money(t.deficit) + ' в месяц (' + B.pct(t.deficit / t.income) + ' дохода). Эту разницу приходится покрывать из старых запасов или долга.' });
    if (sp.need > R.guide.need / 100 + tol) out.push({ kind: 'info', text: 'Обязательные расходы — ' + B.pct(sp.need) + ' дохода; учебный ориентир — около ' + R.guide.need + '%. Чем выше эта доля, тем меньше свободы манёвра, если доход упадёт.' });
    if (sp.want > R.guide.want / 100 + tol) out.push({ kind: 'info', text: 'Желаемые траты — ' + B.pct(sp.want) + ' дохода; ориентир — около ' + R.guide.want + '%. Это самая гибкая часть бюджета.' });
    if (sp.save < R.guide.save / 100 - tol) out.push({ kind: 'info', text: 'В накопления идёт ' + B.pct(sp.save) + ' дохода; ориентир — около ' + R.guide.save + '%. Небольшая, но регулярная сумма работает на сложный процент.' });
    else out.push({ kind: 'ok', text: 'В накопления идёт ' + B.pct(sp.save) + ' дохода — на уровне учебного ориентира (около ' + R.guide.save + '%) или выше.' });
    var big = (b.expenses || []).filter(function (l) { return B.category(l.cat).type !== 'save' && l.amount > 0; }).sort(function (a, c) { return c.amount - a.amount; })[0];
    if (big && big.amount / t.income >= R.bigShare / 100) out.push({ kind: 'info', text: 'Самая крупная статья — «' + (big.name || B.category(big.cat).title) + '»: ' + B.pct(big.amount / t.income) + ' дохода.' });
    var g = b.goal || {};
    if (g.target > 0) {
      var sc = B.goalScenarios(b), base = sc.rows[0].result, full = sc.rows[3].result;
      if (!(sc.monthly > 0)) out.push({ kind: 'info', text: 'Цель «' + (g.name || 'накопить') + '»: пока ничего не откладывается, поэтому срок посчитать нельзя.' });
      else if (base && full) out.push({ kind: 'info', text: 'Цель «' + (g.name || 'накопить') + '»: ' + base.months + ' мес. без процентов и инфляции, ' + full.months + ' мес. со вкладом и инфляцией (цель к тому времени будет стоить ' + B.money(full.price) + ').' });
      else out.push({ kind: 'info', text: 'Цель «' + (g.name || 'накопить') + '» при таких взносах и инфляции не накапливается за ' + Math.round(R.maxMonths / 12) + ' лет: цена растёт быстрее, чем копится.' });
    }
    return out;
  };

  // Задача по своим числам (формат обычной задачи; id my-*, чтобы статистика копилась по виду задачи). rng — для тестов
  B.task = function (b, rng) {
    rng = rng || Math.random;
    var t = B.totals(b), kinds = [], g = b.goal || {};
    var lines = (b.expenses || []).filter(function (l) { return B.category(l.cat).type !== 'save' && l.amount > 0; });
    if (t.income > 0 && lines.length) kinds.push('share');
    if (t.income > 0 && t.spent + t.saved > 0) kinds.push('free');
    var monthly = B.goalMonthly(b);
    if (g.target > 0 && monthly > 0 && (+g.saved || 0) < g.target) kinds.push('months');
    if (!kinds.length) return null;
    var kind = kinds[Math.floor(rng() * kinds.length)], f = B.fmt, M = Rules.budget.currency;
    if (kind === 'share') {
      var l = lines[Math.floor(rng() * lines.length)], share = Math.round(l.amount / t.income * 1000) / 10, nm = l.name || B.category(l.cat).title;
      return { id: 'my-share', topic: 'pct-share', lessonId: 'percent-1', type: 'number', difficulty: 2, personal: true, unit: '%', answer: share, tolerance: 0.1,
        question: 'В твоём бюджете доход ' + f(t.income) + ' ' + M + ' в месяц, а на «' + nm + '» уходит ' + f(l.amount) + ' ' + M + '. Какой процент дохода это составляет? Округли до десятых.',
        steps: ['Доля = часть ÷ целое = ' + f(l.amount) + ' ÷ ' + f(t.income) + ' = ' + f(l.amount / t.income, 4) + '.', 'В процентах: × 100 = ' + f(share, 1) + '%.'],
        mistake: { value: Math.round(l.amount / t.income * 10000) / 10000, tolerance: 0.001, text: 'Это доля, а не проценты. Её ещё нужно умножить на 100.' } };
    }
    if (kind === 'free') {
      var out = round2(t.spent + t.saved);
      return { id: 'my-free', topic: 'money-budget', lessonId: 'money-7', type: 'number', difficulty: 1, personal: true, unit: M, answer: round2(t.free), tolerance: 0.01,
        question: 'Доход ' + f(t.income) + ' ' + M + ', все расходы и накопления вместе — ' + f(out) + ' ' + M + '. Сколько остаётся нераспределённым? (если расходов больше — со знаком минус)',
        steps: ['Остаток = доход − расходы.', f(t.income) + ' − ' + f(out) + ' = ' + f(t.free) + ' ' + M + '.'],
        mistake: { value: out, text: 'Это сумма расходов. Остаток — то, что получается после вычитания расходов из дохода.' } };
    }
    var months = Math.ceil((g.target - (+g.saved || 0)) / monthly - 1e-9), need = g.target - (+g.saved || 0);
    return { id: 'my-months', topic: 'money-budget', lessonId: 'money-7', type: 'number', difficulty: 2, personal: true, unit: 'мес.', answer: months, tolerance: 0,
      question: 'Цель «' + (g.name || 'накопить') + '» стоит ' + f(g.target) + ' ' + M + ', уже отложено ' + f(+g.saved || 0) + ' ' + M + '. Откладывая ' + f(monthly) + ' ' + M + ' в месяц (проценты и инфляцию не считаем), за сколько полных месяцев хватит денег?',
      steps: ['Осталось накопить: ' + f(g.target) + ' − ' + f(+g.saved || 0) + ' = ' + f(need) + ' ' + M + '.', f(need) + ' ÷ ' + f(monthly) + ' = ' + f(need / monthly, 2) + '.', 'Месяц не бывает дробным, а денег должно хватить: округляем вверх → ' + months + '.'],
      mistake: { value: Math.floor(need / monthly), text: 'Округлил вниз — тогда денег ещё не хватит. Срок округляем вверх.' } };
  };

  // Пример заполнения для знакомства (условные числа)
  B.demo = function () {
    var id = 0, L = function (name, cat, amount) { id++; return { id: 'd' + id, name: name, cat: cat, amount: amount }; };
    return {
      income: [{ id: 'i1', name: 'Зарплата', amount: 80000 }, { id: 'i2', name: 'Подработка', amount: 10000 }],
      expenses: [L('Аренда', 'housing', 28000), L('Продукты', 'food', 16000), L('Проезд', 'transport', 4000), L('Мобильная связь', 'comm', 700),
        L('Кафе и кино', 'fun', 9000), L('Одежда', 'clothes', 5000), L('Отложить', 'save', 12000)],
      goal: { name: 'Ноутбук', target: 120000, saved: 15000, monthly: 0, rate: Rules.budget.defaultRate, inflation: Rules.budget.defaultInflation }
    };
  };

  window.Budget = B;
})();
