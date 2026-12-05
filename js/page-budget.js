/* «Мой бюджет»: ввод доходов и расходов, итоги, доли, ориентир 50/30/20, срок цели, советы, задача по своим числам.
   Данные — только в браузере (Store.budget / Store.setBudget). Расчёты — Budget (js/budget.js). */
App.init('budget', function (root) {
  var el = App.el, R = Rules.budget, M = Budget, B = Store.budget(), uid = 0;

  function newId() { uid++; return 'u' + Date.now().toString(36) + uid; }
  function find(kind, id) { return B[kind].filter(function (l) { return l.id === id; })[0]; }
  function inputNum(v) { return v ? String(v).replace('.', ',') : ''; }
  // Число из поля: пусто → 0, мусор или минус → NaN
  function parse(raw) {
    raw = String(raw).trim();
    if (!raw) return 0;
    var v = Exercises.parseNumber(raw);
    return isFinite(v) && v >= 0 ? v : NaN;
  }

  var out = {};          // контейнеры расчётных блоков (перерисовываются при каждой правке)
  var shareEls = {};     // id строки расхода -> span с долей дохода
  var totalEls = {};     // kind -> p с итогом списка
  var monthlyInput = null;

  // сохранить и обновить расчётные блоки (строки ввода не пересоздаются — фокус не теряется)
  function persist() { Store.setBudget(B); B = Store.budget(); refresh(); }
  function edit(kind, id, fn) { var l = find(kind, id); if (!l) return; fn(l); persist(); }

  // ---------- списки доходов и расходов ----------
  function rowsCard(kind) {
    var isExp = kind === 'expenses';
    var list = el('div', { class: 'bd-rows' }), add = el('button', { type: 'button', class: 'btn btn-soft btn-sm' });
    totalEls[kind] = el('p', { class: 'bd-total' });

    function lineEl(l) {
      var name = el('input', { type: 'text', class: 'input bd-name', maxlength: R.nameMax, 'aria-label': 'Название', value: l.name,
        placeholder: isExp ? 'Например, продукты' : 'Например, зарплата' });
      name.addEventListener('change', function () { edit(kind, l.id, function (x) { x.name = name.value; }); });

      var amt = el('input', { type: 'text', class: 'input bd-amt', inputmode: 'decimal', 'aria-label': 'Сумма в месяц', placeholder: '0', value: inputNum(l.amount) });
      amt.addEventListener('change', function () {
        var v = parse(amt.value);
        if (isNaN(v)) { amt.classList.add('bad'); amt.title = 'Введи число не меньше нуля, например 25000 или 1 250,50'; return; }
        amt.classList.remove('bad'); amt.title = '';
        edit(kind, l.id, function (x) { x.amount = v; });
        var now = find(kind, l.id); if (now) amt.value = inputNum(now.amount);
      });

      var kids = [name];
      if (isExp) {
        var cat = el('select', { class: 'input bd-cat', 'aria-label': 'Категория' }, R.categories.map(function (c) {
          return el('option', { value: c.id, text: c.title, selected: c.id === l.cat ? true : null });
        }));
        cat.addEventListener('change', function () { edit(kind, l.id, function (x) { x.cat = cat.value; }); });
        kids.push(cat);
      }
      kids.push(amt);
      if (isExp) { shareEls[l.id] = el('span', { class: 'bd-share muted small', title: 'Доля дохода' }); kids.push(shareEls[l.id]); }
      kids.push(el('button', { type: 'button', class: 'btn btn-ghost btn-sm bd-del', 'aria-label': 'Удалить строку', title: 'Удалить строку', text: '✕',
        onclick: function () { B[kind] = B[kind].filter(function (x) { return x.id !== l.id; }); persist(); build(); } }));
      return el('div', { class: 'bd-row' + (isExp ? ' bd-row-exp' : '') }, kids);
    }

    function draw() {
      list.innerHTML = '';
      B[kind].forEach(function (l) { list.appendChild(lineEl(l)); });
      add.disabled = B[kind].length >= R.maxLines;
      add.textContent = add.disabled ? 'Больше ' + R.maxLines + ' строк нельзя' : '+ Добавить ' + (isExp ? 'расход' : 'доход');
      if (!B[kind].length) list.appendChild(el('p', { class: 'muted small', text: isExp ? 'Расходов пока нет. Добавь первую строку, например «Аренда».' : 'Доходов пока нет. Добавь первую строку, например «Зарплата».' }));
    }
    add.addEventListener('click', function () {
      B[kind].push(isExp ? { id: newId(), name: '', cat: 'other', amount: 0 } : { id: newId(), name: '', amount: 0 });
      persist();
      draw();
      var inputs = list.querySelectorAll('.bd-name');
      if (inputs.length) inputs[inputs.length - 1].focus();
    });
    draw();

    return el('section', { class: 'card fade-in' }, [
      el('h2', { text: isExp ? 'Расходы за месяц' : 'Доходы за месяц' }),
      el('p', { class: 'muted small', text: isExp ? 'Всё, что тратишь в месяц. Строку «Накопления» (то, что откладываешь) тоже вноси сюда — она не считается тратой.' : 'Всё, что получаешь в месяц: зарплата, подработка, пособия — после налогов, «на руки».' }),
      list, add, totalEls[kind]
    ]);
  }

  // ---------- расчётные блоки ----------
  function tile(value, label, neg) { return el('div', { class: 'tile' + (neg ? ' neg' : '') }, [el('b', { text: value }), el('span', { text: label })]); }

  function renderSummary() {
    var t = M.totals(B);
    out.sum.innerHTML = '';
    out.sum.appendChild(el('h2', { text: 'Итоги месяца' }));
    if (!(t.income > 0)) { out.sum.appendChild(el('p', { class: 'muted', text: 'Добавь доходы и расходы — здесь появятся итоги.' })); return; }
    out.sum.appendChild(el('div', { class: 'tiles' }, [
      tile(M.money(t.income), 'доход'),
      tile(M.money(t.spent), 'расходы'),
      tile(M.money(t.saved), 'отложено'),
      tile(M.money(t.free), t.free < 0 ? 'нехватка' : 'свободный остаток', t.free < 0),
      tile(M.pct(t.rate), 'норма накоплений')
    ]));
    out.sum.appendChild(el('p', { class: 'muted small', text: 'Норма накоплений = (отложено + свободный остаток) ÷ доход. Остаток считается накоплением, пока он не потрачен.' }));
  }

  function renderWhere() {
    var rows = M.byCategory(B), t = M.totals(B), total = rows.reduce(function (a, r) { return a + r.amount; }, 0);
    out.where.innerHTML = '';
    out.where.appendChild(el('h2', { text: 'Куда уходят деньги' }));
    if (!rows.length) { out.where.appendChild(el('p', { class: 'muted', text: 'Расходов пока нет.' })); return; }
    rows.forEach(function (r) {
      var frac = t.income > 0 ? r.share : r.amount / total;
      out.where.appendChild(el('div', { class: 'bd-cat-row' }, [
        el('span', { class: 'bd-cat-name', text: r.cat.title }),
        el('div', { class: 'bd-bar bd-' + r.cat.type, role: 'progressbar', 'aria-valuenow': Math.round(Math.min(1, frac) * 100), 'aria-valuemin': 0, 'aria-valuemax': 100 }, el('span', { style: 'width:' + Math.min(100, frac * 100) + '%' })),
        el('span', { class: 'bd-cat-val' }, [el('b', { text: r.share == null ? '' : M.pct(r.share) }), el('small', { class: 'muted', text: ' ' + M.money(r.amount) })])
      ]));
    });
    if (t.income > 0) out.where.appendChild(el('p', { class: 'muted small', text: 'Процент — доля дохода: сумма статьи ÷ доход × 100 (урок «Доля и процент»).' }));
  }

  function renderGuide() {
    var sp = M.split(B), G = R.guide, tol = R.tolerancePp / 100;
    out.guide.innerHTML = '';
    out.guide.appendChild(el('h2', { text: 'Ориентир «50 / 30 / 20»' }));
    out.guide.appendChild(el('p', { class: 'muted small', text: 'Учебный ориентир: около ' + G.need + '% дохода на обязательное, ' + G.want + '% на желаемое, ' + G.save + '% на накопления. Это не норма и не совет: в жизни всё зависит от региона, семьи и дохода.' }));
    if (!sp) { out.guide.appendChild(el('p', { class: 'muted', text: 'Нужен доход, чтобы посчитать доли.' })); return; }
    [['need', 'Обязательное', 'жильё, еда, транспорт, здоровье, связь', false], ['want', 'Желаемое', 'развлечения, покупки, прочее', false], ['save', 'Накопления', 'отложено и свободный остаток', true]].forEach(function (g) {
      var actual = sp[g[0]], target = G[g[0]] / 100, good = g[3] ? actual >= target - tol : actual <= target + tol;
      out.guide.appendChild(el('div', { class: 'bd-guide-row' }, [
        el('div', { class: 'bd-guide-head' }, [el('b', { text: g[1] }), el('small', { class: 'muted', text: ' ' + g[2] }),
          el('span', { class: 'chip chip-' + (good ? 'done' : 'weak'), text: good ? 'в ориентире' : (g[3] ? 'ниже ориентира' : 'выше ориентира') })]),
        el('div', { class: 'bd-bar bd-guide bd-' + g[0] }, [el('span', { style: 'width:' + Math.min(100, actual * 100) + '%' }), el('i', { class: 'bd-mark', style: 'left:' + target * 100 + '%', title: 'Ориентир ' + G[g[0]] + '%' })]),
        el('small', { class: 'muted', text: 'у тебя ' + M.pct(actual) + ' · ориентир ' + G[g[0]] + '%' })
      ]));
    });
  }

  var IN_MONTH = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
  // «в марте 2027»: через months месяцев от сегодняшнего дня
  function whenText(months) {
    var d = new Date(Store.now().getTime());
    d.setDate(1); // чтобы 31-е число не перескакивало через месяц
    d.setMonth(d.getMonth() + months);
    return 'в ' + IN_MONTH[d.getMonth()] + ' ' + d.getFullYear();
  }

  function renderGoal() {
    var g = B.goal, sc = M.goalScenarios(B);
    if (monthlyInput) monthlyInput.placeholder = 'авто: ' + M.fmt(M.totals(B).savings) + ' ' + R.currency;
    out.goal.innerHTML = '';
    if (!(g.target > 0)) { out.goal.appendChild(el('p', { class: 'muted', text: 'Укажи сумму цели — посчитаю срок.' })); return; }
    if (!(sc.monthly > 0)) { out.goal.appendChild(el('p', { class: 'muted', text: 'Чтобы посчитать срок, нужно откладывать хоть что-то каждый месяц: укажи сумму выше или добавь строку «Накопления».' })); return; }
    out.goal.appendChild(el('p', { class: 'muted small', text: 'Откладывается ' + M.money(sc.monthly) + ' в месяц. Сравним четыре случая:' }));
    var table = el('table', { class: 'bd-table' }, [el('thead', {}, el('tr', {}, [el('th', { text: 'Сценарий' }), el('th', { text: 'Срок' }), el('th', { text: 'Цель будет стоить' })]))]);
    var body = el('tbody');
    sc.rows.forEach(function (r) {
      var res = r.result;
      body.appendChild(el('tr', {}, [
        el('td', { text: r.title }),
        el('td', {}, res ? [el('b', { text: res.months + ' мес.' }), el('small', { class: 'muted', text: (res.months >= 12 ? ' ≈ ' + M.fmt(res.months / 12, 1) + ' г.' : '') + ' · примерно ' + whenText(res.months) })]
                         : el('span', { class: 'muted', text: 'не накопить за ' + Math.round(R.maxMonths / 12) + ' лет' })),
        el('td', { text: res ? M.money(res.price) : '—' })
      ]));
    });
    table.appendChild(body);
    out.goal.appendChild(el('div', { class: 'bd-table-wrap' }, table));
    out.goal.appendChild(el('p', { class: 'muted small', text: 'Проценты начисляются раз в месяц на накопленное, взнос вносится в конце месяца. Налоги и комиссии не учтены. Ставка и инфляция — условные, подставь свои. Это учебный расчёт, а не рекомендация.' }));
  }

  function renderInsights() {
    out.insights.innerHTML = '';
    out.insights.appendChild(el('h2', { text: 'Что показывает бюджет' }));
    var icons = { warn: '⚠', info: '💡', ok: '✔' };
    out.insights.appendChild(el('ul', { class: 'bd-insights' }, M.insights(B).map(function (x) { return el('li', { class: 'bd-' + x.kind }, [el('span', { 'aria-hidden': 'true', text: icons[x.kind] }), el('span', { text: x.text })]); })));
    var topic = Adaptive.topic('money-budget'), lesson = topic && Adaptive.lesson(topic.lessonId);
    if (lesson) out.insights.appendChild(el('p', { class: 'muted small' }, ['Теория: ', el('a', { href: 'lesson.html?id=' + lesson.id, text: 'урок «' + lesson.title + '»' }), '.']));
  }

  function refresh() {
    ['income', 'expenses'].forEach(function (kind) {
      var sum = B[kind].reduce(function (a, l) { return a + (+l.amount || 0); }, 0);
      totalEls[kind].textContent = 'Итого: ' + M.money(sum);
    });
    var inc = M.totals(B).income;
    B.expenses.forEach(function (l) {
      if (shareEls[l.id]) shareEls[l.id].textContent = inc > 0 && l.amount > 0 ? M.pct(l.amount / inc) : '';
    });
    renderSummary(); renderWhere(); renderGuide(); renderGoal(); renderInsights();
  }

  // ---------- цель накоплений (ввод) ----------
  function goalCard() {
    function field(label, key, hint, kind) {
      var isText = kind === 'text', g = B.goal;
      var input = el('input', { type: 'text', class: 'input', inputmode: isText ? 'text' : 'decimal', maxlength: isText ? R.nameMax : null, 'aria-label': label, value: isText ? g[key] : inputNum(g[key]), placeholder: hint || '' });
      input.addEventListener('change', function () {
        if (isText) { B.goal[key] = input.value; persist(); return; }
        var v = parse(input.value);
        if (isNaN(v)) { input.classList.add('bad'); input.title = 'Введи число не меньше нуля'; return; }
        input.classList.remove('bad'); input.title = '';
        B.goal[key] = v;
        persist();
        input.value = inputNum(B.goal[key]);
      });
      if (key === 'monthly') monthlyInput = input;
      return el('label', { class: 'bd-field' }, [el('span', { text: label }), input]);
    }
    return el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Цель накоплений' }),
      el('p', { class: 'muted small', text: 'На что копишь и за сколько получится. Если «Откладываю в месяц» пусто, берётся всё накопительное из бюджета.' }),
      el('div', { class: 'bd-fields' }, [
        field('Название цели', 'name', 'Например, ноутбук', 'text'),
        field('Сумма цели, ' + R.currency, 'target', '0'),
        field('Уже накоплено, ' + R.currency, 'saved', '0'),
        field('Откладываю в месяц, ' + R.currency, 'monthly', 'авто'),
        field('Ставка вклада, % годовых', 'rate', '0'),
        field('Инфляция, % годовых', 'inflation', '0')
      ]),
      out.goal
    ]);
  }

  // ---------- задача по своим числам ----------
  function practiceCard() {
    var box = el('div', { class: 'ex-box' });
    function next() {
      var ex = M.task(B);
      box.innerHTML = '';
      if (!ex) { box.appendChild(el('p', { class: 'muted', text: 'Заполни доход, расходы или цель — и я составлю задачу из твоих чисел.' })); return; }
      Exercises.render(box, ex, { skipNotebook: true, hints: true, nextLabel: 'Ещё одна задача →', onNext: next });
    }
    return el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Задача по моим числам' }),
      el('p', { class: 'muted small', text: 'Те же приёмы из уроков, но на твоём бюджете. Ответы идут в статистику темы.' }),
      el('button', { type: 'button', class: 'btn btn-accent', text: 'Составить задачу', onclick: next }),
      box
    ]);
  }

  // ---------- сборка страницы ----------
  function build() {
    root.innerHTML = '';
    shareEls = {}; totalEls = {}; monthlyInput = null;
    ['sum', 'where', 'guide', 'goal', 'insights'].forEach(function (k) { out[k] = el(k === 'goal' ? 'div' : 'section', { class: k === 'goal' ? 'bd-goal-out' : 'card fade-in' }); });

    root.appendChild(el('h1', { class: 'page-title', text: 'Мой бюджет' }));
    root.appendChild(el('p', { class: 'muted', text: 'Внеси свои доходы и расходы за месяц: сайт покажет, куда уходят деньги, и применит то, что ты прошёл на уроках. Данные хранятся только в этом браузере, никуда не отправляются, но попадают в резервную копию на странице «Прогресс».' }));
    root.appendChild(el('div', { class: 'cta left bd-tools' }, [
      el('button', { type: 'button', class: 'btn btn-soft btn-sm', text: 'Заполнить примером', onclick: function () {
        var has = B.income.length || B.expenses.length;
        if (has && !window.confirm('Заменить текущий бюджет учебным примером?')) return;
        Store.setBudget(M.demo()); B = Store.budget(); build();
      } }),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Очистить всё', onclick: function () {
        if (!window.confirm('Удалить все данные бюджета? Это нельзя отменить.')) return;
        Store.setBudget({}); B = Store.budget(); build();
      } })
    ]));
    root.appendChild(rowsCard('income'));
    root.appendChild(rowsCard('expenses'));
    root.appendChild(out.sum);
    root.appendChild(out.where);
    root.appendChild(out.guide);
    root.appendChild(goalCard());
    root.appendChild(out.insights);
    root.appendChild(practiceCard());
    root.appendChild(el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Проверка предложения банка' }),
      el('p', { class: 'muted small', text: 'Нашёл вклад или кредит? Введи условия — посчитаю эффективную ставку, реальную доходность и переплату.' }),
      el('div', { class: 'cta left' }, [el('a', { class: 'btn btn-soft btn-sm', href: 'bank.html#deposit', text: 'Проверить вклад' }), el('a', { class: 'btn btn-soft btn-sm', href: 'bank.html#loan', text: 'Проверить кредит' })])
    ]));
    root.appendChild(el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Мой финансовый план' }),
      el('p', { class: 'muted small', text: 'Итоговый проект: подушка, долги, цель и отчёт на одной странице — по данным этого бюджета.' }),
      el('div', { class: 'cta left' }, [el('a', { class: 'btn btn-soft btn-sm', href: 'finplan.html', text: 'Составить финансовый план' })])
    ]));
    refresh();
  }
  build();
});
