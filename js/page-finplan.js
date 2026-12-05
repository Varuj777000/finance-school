/* «Мой финансовый план»: мастер из 5 шагов (бюджет → подушка → долги → цель → отчёт).
   Данные: бюджет (Store.budget, только чтение) и Store.finplan / Store.setFinplan. Расчёты — FinPlan (js/finplan.js). */
App.init('budget', function (root) {
  var el = App.el, R = Rules.finplan, M = Budget, F = FinPlan, uid = 0;
  var B = Store.budget(), P = Store.finplan();
  var hashStep = parseInt((location.hash || '').replace('#step', ''), 10);
  var step = Math.min(Math.max(hashStep || Math.max(1, Math.min(P.reached + 1, R.steps)), 1), Math.min(P.reached + 1, R.steps));

  var TITLES = ['Доходы и расходы', 'Подушка', 'Долги', 'Цель', 'Итог'];
  var body = el('div'), tabs = el('div', { class: 'tabs fp-tabs', role: 'tablist' });

  function save() { Store.setFinplan(P); P = Store.finplan(); }
  function parse(raw) {
    raw = String(raw).trim();
    if (!raw) return 0;
    var v = Exercises.parseNumber(raw);
    return isFinite(v) && v >= 0 ? v : NaN;
  }
  function inputNum(v) { return v ? String(v).replace('.', ',') : ''; }
  function tile(label, value, cls) { return el('div', { class: 'tile' + (cls ? ' ' + cls : '') }, [el('b', { text: value }), el('span', { text: label })]); }

  // Числовое поле: неверное значение подсвечивается и не сохраняется
  function numField(label, value, onSet, hint) {
    var inp = el('input', { type: 'text', class: 'input', inputmode: 'decimal', value: inputNum(value), placeholder: '0' });
    inp.addEventListener('change', function () {
      var v = parse(inp.value);
      if (isNaN(v)) { inp.classList.add('bad'); inp.title = 'Введи число не меньше нуля'; return; }
      inp.classList.remove('bad'); inp.title = '';
      onSet(v); P.cushionSet = P.cushionSet || label.indexOf('отложено') >= 0; save(); draw();
    });
    return el('label', { class: 'bd-field' }, [el('span', { text: label }), inp, hint ? el('small', { class: 'muted', text: hint }) : null]);
  }

  // ---------- шаг 1: доходы и расходы ----------
  function stepBudget() {
    var t = M.totals(B);
    return el('section', { class: 'card fade-in' }, [
      el('h2', { text: '1. Доходы и расходы' }),
      el('p', { class: 'muted', text: 'Итоги берутся из твоего бюджета (суммы за месяц).' }),
      el('div', { class: 'tiles' }, [tile('доход', M.money(t.income)), tile('траты', M.money(t.spent)), tile('накопления (реально)', M.money(t.savings)),
        tile(t.free < 0 ? 'дефицит' : 'остаток', M.money(t.free < 0 ? t.deficit : t.free), t.free < 0 ? 'neg' : '')]),
      t.income > 0 ? null : el('p', { class: 'muted', text: 'В бюджете пока нет доходов — заполни его, и план станет точнее.' }),
      el('p', {}, [el('a', { class: 'btn btn-soft btn-sm', href: 'budget.html', text: 'Изменить в бюджете' })])
    ]);
  }

  // ---------- шаг 2: подушка ----------
  function stepCushion() {
    var c = F.cushion(B, P), G = R.cushionMonths;
    var sel = el('select', { class: 'input', 'aria-label': 'Цель подушки в месяцах' }, []);
    for (var m = G.min; m <= G.max; m++) sel.appendChild(el('option', { value: String(m), text: m + ' мес.', selected: m === P.cushionMonths ? true : null }));
    sel.addEventListener('change', function () { P.cushionMonths = +sel.value; save(); draw(); });
    var when = c.left <= 0 ? 'цель достигнута' : (c.months === null ? 'нужны регулярные накопления' : c.months + ' мес.');
    return el('section', { class: 'card fade-in' }, [
      el('h2', { text: '2. Подушка безопасности' }),
      el('p', { class: 'muted', text: 'Запас на случай потери дохода или непредвиденных трат. Ориентир ' + G.min + '–' + G.max + ' месяцев обычных трат — учебный, не рекомендация: у каждого своя ситуация.' }),
      el('div', { class: 'bd-fields' }, [
        numField('Сколько уже отложено, ' + M.money(0).slice(-1), P.cushionSaved, function (v) { P.cushionSaved = v; }),
        el('label', { class: 'bd-field' }, [el('span', { text: 'Цель, в месяцах трат' }), sel])
      ]),
      el('div', { class: 'tiles' }, [tile('траты в месяц', M.money(c.monthlySpend)), tile('цель подушки', M.money(c.target)), tile('не хватает', M.money(c.left)),
        tile('накопления в месяц', M.money(c.monthly)), tile('до цели', when)]),
      P.cushionSet ? null : el('p', {}, [el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'У меня пока нет подушки (0)', onclick: function () { P.cushionSaved = 0; P.cushionSet = true; save(); draw(); } })]),
      P.cushionSet ? null : el('p', { class: 'muted small', text: 'Укажи, сколько отложено, или подтверди, что подушки нет: без этого дальше не пустим.' }),
      el('p', { class: 'muted small', text: 'Срок считаем по накоплениям из бюджета, без процентов.' })
    ]);
  }

  // ---------- шаг 3: долги ----------
  function newId() { uid++; return 'd' + Date.now().toString(36) + uid; }
  function stepDebts() {
    var t = M.totals(B), card = el('section', { class: 'card fade-in' }, [el('h2', { text: '3. Долги' })]);
    card.appendChild(el('p', { class: 'muted', text: 'Внеси каждый долг: остаток, ставка в год и обязательный платёж в месяц. Если долгов нет — просто иди дальше.' }));
    var list = el('div', { class: 'bd-rows' });
    P.debts.forEach(function (d) {
      function fld(key, ph, label) {
        var inp = el('input', { type: 'text', class: 'input', inputmode: 'decimal', 'aria-label': label, placeholder: ph, value: inputNum(d[key]) });
        inp.addEventListener('change', function () {
          var v = parse(inp.value);
          if (isNaN(v)) { inp.classList.add('bad'); inp.title = 'Введи число не меньше нуля'; return; }
          d[key] = v; save(); draw();
        });
        return inp;
      }
      var name = el('input', { type: 'text', class: 'input', maxlength: R.nameMax, 'aria-label': 'Название долга', placeholder: 'Название', value: d.name });
      name.addEventListener('change', function () { d.name = name.value; save(); draw(); });
      list.appendChild(el('div', { class: 'bd-row fp-debt' }, [name, fld('balance', 'Остаток', 'Остаток долга'), fld('rate', 'Ставка, % год.', 'Ставка в процентах годовых'), fld('payment', 'Платёж в мес.', 'Платёж в месяц'),
        el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': 'Удалить долг', text: '✕', onclick: function () {
          P.debts = P.debts.filter(function (x) { return x.id !== d.id; }); save(); draw();
        } })]));
    });
    card.appendChild(list);
    card.appendChild(el('button', { type: 'button', class: 'btn btn-soft btn-sm', text: '+ Добавить долг', disabled: P.debts.length >= R.maxDebts ? true : null, onclick: function () {
      P.debts.push({ id: newId(), name: '', balance: 0, rate: 0, payment: 0 }); Store.setFinplan(P); P = Store.finplan(); draw();
    } }));
    if (!P.debts.length) return card;

    var dl = F.debtLoad(P.debts, t.income);
    var lvl = { ok: 'в пределах ориентира', mid: 'ближе к верхней границе', high: 'выше ориентира' };
    card.appendChild(el('div', { class: 'tiles' }, [tile('общий остаток', M.money(dl.balance)), tile('платежи в месяц', M.money(dl.payments)),
      tile('нагрузка на доход', dl.share === null ? '—' : M.pct(dl.share), dl.level === 'high' ? 'neg' : '')]));
    card.appendChild(el('p', { class: 'muted small', text: 'Долговая нагрузка = платежи ÷ доход. Учебный ориентир: до ' + R.debtLoadOk + '% спокойно, от ' + R.debtLoadHigh + '% — высокая' +
      (dl.level ? '. У тебя: ' + lvl[dl.level] + '.' : '. Введи доход в бюджете, чтобы увидеть свой показатель.') }));

    card.appendChild(numField('Дополнительно на долги в месяц, ' + M.money(0).slice(-1), P.extra, function (v) { P.extra = v; }, 'сверх обязательных платежей (можно 0)'));
    var cmp = F.compare(P.debts, P.extra), rows = R.strategies.map(function (s) {
      var r = cmp[s.id];
      return el('tr', { class: P.strategy === s.id ? 'bank-current' : null }, [
        el('td', {}, [el('b', { text: s.title }), el('br'), el('small', { class: 'muted', text: s.desc })]),
        el('td', { text: r ? r.months + ' мес.' : 'не гасится' }), el('td', { text: r ? M.money(r.interest) : '—' }),
        el('td', { text: r && r.order.length ? r.order.join(' → ') : '—' }),
        el('td', {}, [el('button', { type: 'button', class: 'btn btn-soft btn-sm', text: P.strategy === s.id ? 'Выбрано' : 'Выбрать', onclick: function () { P.strategy = s.id; save(); draw(); } })])
      ]);
    });
    card.appendChild(el('div', { class: 'table-wrap' }, [el('table', { class: 'table' }, [
      el('thead', {}, [el('tr', {}, ['Порядок', 'Срок', 'Переплата', 'Очередность', ''].map(function (h) { return el('th', { text: h }); }))]),
      el('tbody', {}, rows)])]));
    if (cmp.avalanche && cmp.snowball) {
      var diff = cmp.snowball.interest - cmp.avalanche.interest;
      card.appendChild(el('p', { class: 'muted small', text: diff > 0.005 ? 'Лавина обходится дешевле на ' + M.money(diff) + ', снежный ком даёт первые закрытые долги быстрее — выбор зависит от того, что важнее.' : 'Здесь обе схемы дают одинаковую переплату.' }));
    }
    card.appendChild(el('p', { class: 'muted small', text: 'Расчёт учебный: проценты начисляются раз в месяц (ставка ÷ 12), общий платёж по долгам не меняется, освободившиеся платежи идут на следующий долг.' }));
    return card;
  }

  // ---------- шаг 4: цель ----------
  function stepGoal() {
    var g = B.goal, card = el('section', { class: 'card fade-in' }, [el('h2', { text: '4. Цель накоплений' })]);
    if (!(g.target > 0)) {
      card.appendChild(el('p', { class: 'muted', text: 'В бюджете цель пока не задана. Укажи название, сумму и срок накопления там — она появится здесь.' }));
    } else {
      var monthly = M.goalMonthly(B), r = M.monthsToGoal({ target: g.target, saved: g.saved, monthly: monthly, rate: g.rate, inflation: g.inflation });
      card.appendChild(el('p', { class: 'muted', text: 'Цель «' + (g.name || 'без названия') + '»: ' + M.money(g.target) + ', уже есть ' + M.money(g.saved) + ', откладывается ' + M.money(monthly) + ' в месяц.' }));
      card.appendChild(el('div', { class: 'tiles' }, [tile('срок', r ? r.months + ' мес.' : 'не накопить'), tile('цена цели к тому времени', r ? M.money(r.price) : '—'),
        tile('ставка / инфляция', g.rate + '% / ' + g.inflation + '%')]));
      card.appendChild(el('p', { class: 'muted small', text: 'Ставка и инфляция — условные значения из бюджета; налоги не учитываются.' }));
    }
    card.appendChild(el('p', {}, [el('a', { class: 'btn btn-soft btn-sm', href: 'budget.html', text: 'Изменить в бюджете' })]));
    return card;
  }

  // ---------- шаг 5: итоговый отчёт ----------
  function stepReport() {
    var t = M.totals(B), c = F.cushion(B, P), dl = F.debtLoad(P.debts, t.income), card = el('section', { class: 'card fade-in fp-report', id: 'fp-report' });
    card.appendChild(el('h2', { text: '5. Мой финансовый план' }));
    if (!(t.income > 0)) {
      card.appendChild(el('p', { class: 'banner banner-warn', role: 'status' }, ['Сначала заполни бюджет: без доходов отчёт пустой. ', el('a', { href: 'budget.html', text: 'Открыть бюджет' })]));
    }
    card.appendChild(el('p', { class: 'muted small', text: 'Отчёт на ' + Store.dateKey() + '. Суммы — за месяц, ориентиры учебные, без привязки к стране.' }));
    card.appendChild(el('div', { class: 'tiles' }, [tile('доход', M.money(t.income)), tile('траты', M.money(t.spent)), tile('накопления', M.money(t.savings)),
      tile('подушка: есть / цель', M.money(c.saved) + ' / ' + M.money(c.target)), tile('долги, остаток', M.money(dl.balance)),
      tile('нагрузка долгами', dl.share === null ? '—' : M.pct(dl.share))]));
    card.appendChild(el('h3', { text: 'Выводы' }));
    card.appendChild(el('ul', { class: 'bank-list' }, F.insights(B, P).map(function (s) { return el('li', { text: s }); })));
    card.appendChild(el('p', { class: 'muted small', text: 'Это расчёт по введённым числам, а не рекомендация: сайт не советует, куда вкладывать деньги.' }));
    card.appendChild(el('div', { class: 'cta left fp-actions' }, [
      el('button', { type: 'button', class: 'btn btn-primary', text: '🖨 Распечатать', onclick: function () { window.print(); } }),
      el('a', { class: 'btn btn-soft', href: 'progress.html#goals', text: 'К достижениям' })
    ]));
    return card;
  }

  // ---------- каркас ----------
  var STEPS = [stepBudget, stepCushion, stepDebts, stepGoal, stepReport];
  // нельзя перепрыгнуть: открыт шаг не дальше следующего за уже пройденным; из шага 2 вперёд — только с указанной подушкой
  function go(n) {
    n = Math.min(Math.max(n, 1), R.steps);
    if (n > step && n > P.reached + 1) n = P.reached + 1;
    if (n > 2 && !P.cushionSet) n = 2;
    step = n;
    if (history.replaceState) history.replaceState(null, '', '#step' + step);
    draw();
    window.scrollTo(0, 0);
  }
  function draw() {
    if (step > P.reached) { P.reached = step; save(); if (step >= R.steps && App.announce) App.announce(); }
    tabs.innerHTML = '';
    TITLES.forEach(function (title, i) {
      tabs.appendChild(el('button', { type: 'button', class: 'tab' + (step === i + 1 ? ' active' : ''), role: 'tab', 'aria-selected': step === i + 1 ? 'true' : 'false',
        text: (i + 1) + '. ' + title, onclick: function () { go(i + 1); } }));
    });
    body.innerHTML = '';
    body.appendChild(STEPS[step - 1]());
    if (step < R.steps || step > 1) {
      body.appendChild(el('div', { class: 'cta fp-nav' }, [
        step > 1 ? el('button', { type: 'button', class: 'btn btn-soft', text: '← Назад', onclick: function () { go(step - 1); } }) : null,
        step < R.steps ? el('button', { type: 'button', class: 'btn btn-primary', text: step === R.steps - 1 ? 'К итогу →' : 'Дальше →', onclick: function () { go(step + 1); } }) : null
      ]));
    }
  }

  root.appendChild(el('h1', { class: 'page-title', text: 'Мой финансовый план' }));
  root.appendChild(el('p', { class: 'muted', text: 'Итоговый проект: пять шагов от бюджета до отчёта на одной странице. Данные хранятся только в этом браузере.' }));
  root.appendChild(tabs);
  root.appendChild(body);
  draw();
});
