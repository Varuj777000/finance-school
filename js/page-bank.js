/* «Проверка предложения банка»: вклад и кредит. Вводишь условия из рекламы или договора — сайт считает то, что в рекламе
   обычно не пишут: эффективную ставку, налог, реальную доходность, переплату и полную стоимость с комиссиями.
   Расчёты — Bank (js/bank.js). Ничего не сохраняется: ввод живёт только на странице. */
App.init('budget', function (root) {
  var el = App.el, R = Rules.bank, K = Bank;
  var state = { deposit: JSON.parse(JSON.stringify(R.defaults.deposit)), loan: JSON.parse(JSON.stringify(R.defaults.loan)) };
  var out = null;   // контейнер результатов текущей вкладки

  function mode() { return location.hash === '#loan' ? 'loan' : 'deposit'; }
  // Число из поля: пусто — 0 (для необязательных полей), мусор — NaN (проверка сообщит об ошибке)
  function parse(raw) {
    raw = String(raw).trim();
    if (!raw) return 0;
    var v = Exercises.parseNumber(raw);
    return isFinite(v) ? v : NaN;
  }
  function lessonLink(topicId, label) {
    var t = Adaptive.topic(topicId), l = t && Adaptive.lesson(t.lessonId);
    return l ? el('a', { href: 'lesson.html?id=' + l.id, text: label || 'урок «' + l.title + '»' }) : null;
  }
  function tile(value, label, cls) { return el('div', { class: 'tile' + (cls ? ' ' + cls : '') }, [el('b', { text: value }), el('span', { text: label })]); }
  function verdict(kind, text) {
    var icons = { warn: '⚠', info: '💡', ok: '✔' };
    return el('ul', { class: 'bd-insights' }, el('li', { class: 'bd-' + kind }, [el('span', { 'aria-hidden': 'true', text: icons[kind] }), el('span', { text: text })]));
  }
  function list(items) { return el('ul', { class: 'bank-list' }, items.map(function (t) { return el('li', { text: t }); })); }

  // ---------- форма ----------
  // fields: [{key, label, hint, kind: 'num'|'select', options?}]
  function form(kind, fields) {
    var s = state[kind], inputs = {};
    var box = el('div', { class: 'bd-fields' }, fields.map(function (f) {
      var control;
      if (f.kind === 'select') {
        control = el('select', { class: 'input', 'aria-label': f.label }, f.options.map(function (o) { return el('option', { value: o.id, text: o.title, selected: o.id === s[f.key] ? true : null }); }));
        control.addEventListener('change', function () { s[f.key] = control.value; render(kind); });
      } else {
        control = el('input', { type: 'text', class: 'input', inputmode: 'decimal', 'aria-label': f.label, value: isFinite(s[f.key]) ? String(s[f.key]).replace('.', ',') : '', placeholder: f.hint || '' });
        control.addEventListener('input', function () { s[f.key] = parse(control.value); render(kind); });
      }
      inputs[f.key] = control;
      return el('label', { class: 'bd-field' }, [el('span', { text: f.label }), control]);
    }));
    return { box: box, inputs: inputs };
  }

  // ---------- вклад ----------
  function renderDeposit(errors) {
    var s = state.deposit, x = K.deposit(s), eps = R.neutralPp / 100;
    out.appendChild(x.real > eps
      ? verdict('ok', 'Вклад обгоняет инфляцию: реальная доходность после налога около +' + K.pct(x.real) + ' годовых.')
      : (x.real >= -eps ? verdict('info', 'Вклад держится на уровне инфляции: покупательная способность денег почти не меняется.')
        : verdict('warn', 'Вклад не обгоняет инфляцию: в рублях денег станет больше, а в покупательной способности — меньше (реально ' + K.pct(x.real) + ' годовых).')));
    out.appendChild(el('div', { class: 'tiles' }, [
      tile(K.money(x.final), 'итого до налога'),
      tile(K.money(x.interest), 'проценты'),
      tile(K.money(x.tax), 'налог с процентов'),
      tile(K.money(x.net), 'на руки'),
      tile(K.pct(x.ea), 'эффективная ставка (год)'),
      tile((x.real > 0 ? '+' : '') + K.pct(x.real), 'реально, после налога и инфляции', x.real < -eps ? 'neg' : '')
    ]));
    out.appendChild(el('p', { class: 'muted small', text: 'В сегодняшних ценах сумма на руки стоит ' + K.money(x.realFinal) + ': ' + (x.realGain >= 0 ? 'это на ' + K.money(x.realGain) + ' больше вложенного.' : 'это на ' + K.money(-x.realGain) + ' меньше вложенного.') }));

    out.appendChild(el('h3', { class: 'week-h', text: 'Те же условия при разной капитализации' }));
    var body = el('tbody');
    K.depositCompare(s).forEach(function (c) {
      body.appendChild(el('tr', { class: c.current ? 'bank-current' : null }, [
        el('td', { text: c.cap.title + (c.current ? ' ← твой вариант' : '') }), el('td', { text: K.money(c.final) }), el('td', { text: K.pct(c.ea) })
      ]));
    });
    out.appendChild(el('div', { class: 'bd-table-wrap' }, el('table', { class: 'bd-table' }, [
      el('thead', {}, el('tr', {}, [el('th', { text: 'Проценты начисляются' }), el('th', { text: 'Итого до налога' }), el('th', { text: 'Эффективная ставка' })])), body])));
    out.appendChild(el('p', { class: 'muted small', text: 'Эффективная ставка — сколько реально «набегает» за год при тех же условиях. Чем чаще капитализация, тем она выше номинальной.' }));

    out.appendChild(el('h3', { class: 'week-h', text: 'На что смотреть в предложении' }));
    out.appendChild(list([
      '«Ставка до …%»: при каких условиях и на какой срок она действует. Часто максимум — только для части суммы или первых месяцев.',
      'Как начисляются проценты: в конце срока или с капитализацией (в таблице выше видно, сколько это даёт).',
      'Что будет при досрочном закрытии: проценты иногда пересчитывают по гораздо более низкой ставке.',
      'Налог на проценты: есть ли он, с какой суммы и по какой ставке (здесь поле «Налог» — условное).',
      'Застрахован ли вклад и в каких пределах: правила зависят от страны и банка.',
      'Можно ли пополнять и снимать деньги и как это влияет на ставку.'
    ]));
    out.appendChild(el('p', { class: 'muted small' }, ['Теория: ', lessonLink('money-effrate'), ', ', lessonLink('money-compare'), '.']));
  }

  // ---------- кредит ----------
  function renderLoan(errors) {
    var s = state.loan, x = K.loan(s), hasFees = x.feeTotal > 0;
    if (x.ea == null) out.appendChild(verdict('warn', 'Не удалось определить полную стоимость: проверь комиссии — они слишком велики относительно суммы.'));
    else if (hasFees) out.appendChild(verdict('warn', 'С учётом комиссий кредит обходится в ' + K.pct(x.ea) + ' годовых (эффективная ставка), а заявленная ставка ' + K.fmt(s.rate, 2) + '% даёт ' + K.pct(x.eaNominal) + '. Комиссии добавляют ' + K.fmt((x.ea - x.eaNominal) * 100, 2) + ' п.п.'));
    else out.appendChild(verdict('info', 'Комиссий нет: полная стоимость — ' + K.pct(x.ea) + ' годовых. Это эффективная ставка при заявленных ' + K.fmt(s.rate, 2) + '% с ежемесячным начислением.'));

    out.appendChild(el('div', { class: 'tiles' }, [
      s.type === 'annuity' ? tile(K.money(x.monthly), s.feeMonthly > 0 ? 'платёж в месяц (с комиссией)' : 'платёж в месяц') : tile(K.money(x.first) + ' → ' + K.money(x.last), 'платёж: первый → последний'),
      tile(K.money(x.totalPay), 'всего выплат'),
      tile(K.money(x.overpay), 'переплата', 'neg'),
      tile(K.pct(x.overpayPct, 1), 'переплата от суммы'),
      tile(x.ea == null ? '—' : K.pct(x.ea), 'полная стоимость (год)'),
      tile(K.money(x.feeTotal), 'комиссии всего')
    ]));
    out.appendChild(el('p', { class: 'muted small', text: 'Полная стоимость здесь — эффективная годовая ставка со всеми введёнными комиссиями (с учётом «процента на процент»)' + (x.nominalFull == null ? '.' : '; в простой записи, без него, это ' + K.pct(x.nominalFull) + '. В договоре «полная стоимость» считается по правилам вашей страны и может отличаться.') }));
    out.appendChild(el('p', { class: 'muted small', text: 'Каждый взятый рубль обходится примерно в ' + K.fmt(1 + x.overpayPct, 2) + ' ₽. Из переплаты ' + K.money(x.interest) + ' — проценты' + (hasFees ? ', ' + K.money(x.feeTotal) + ' — комиссии.' : '.') }));

    out.appendChild(el('h3', { class: 'week-h', text: 'По годам' }));
    var body = el('tbody');
    x.years.forEach(function (y) {
      body.appendChild(el('tr', {}, [el('td', { text: String(y.year) }), el('td', { text: K.money(y.principal) }), el('td', { text: K.money(y.interest) }),
        el('td', { text: K.money(y.fees) }), el('td', { text: K.money(y.balance) })]));
    });
    out.appendChild(el('div', { class: 'bd-table-wrap' }, el('table', { class: 'bd-table' }, [
      el('thead', {}, el('tr', {}, ['Год', 'Погашено долга', 'Проценты', 'Комиссии', 'Остаток долга'].map(function (h) { return el('th', { text: h }); }))), body])));
    out.appendChild(el('p', { class: 'muted small', text: s.type === 'annuity' ? 'Аннуитет: платёж всё время одинаковый, но в начале почти весь он — проценты, поэтому долг убывает медленно.' : 'Дифференцированные платежи: долг гасится равными частями, платёж со временем уменьшается, а переплата меньше, чем при аннуитете.' }));

    out.appendChild(el('h3', { class: 'week-h', text: 'На что смотреть в предложении' }));
    out.appendChild(list([
      'Все комиссии: за выдачу, за обслуживание, за уведомления, за досрочное погашение. Внеси их в поля выше — полная стоимость изменится.',
      'Страховка: обязательна ли она и можно ли отказаться. Иногда отказ повышает ставку — сравни оба варианта.',
      'Ставка фиксированная или плавающая и от чего зависит.',
      'Досрочное погашение: бесплатно ли оно и что пересчитывается — срок или платёж.',
      'Штрафы и пени за просрочку.',
      'Полная стоимость кредита в договоре: сравни с расчётом здесь — большая разница повод задать вопросы.'
    ]));
    out.appendChild(el('p', { class: 'muted small' }, ['Теория: ', lessonLink('money-loans'), ', ', lessonLink('money-compare'), '.']));
  }

  // ---------- вывод результатов ----------
  function render(kind) {
    out.innerHTML = '';
    var errors = K.check(kind, state[kind]);
    if (errors.length) {
      out.appendChild(el('ul', { class: 'bd-insights' }, errors.map(function (e) { return el('li', { class: 'bd-warn' }, [el('span', { 'aria-hidden': 'true', text: '⚠' }), el('span', { text: e })]); })));
      return;
    }
    if (kind === 'deposit') renderDeposit(); else renderLoan();
  }

  // ---------- сборка страницы ----------
  function build() {
    var kind = mode(), cur = R.defaults.deposit, f;
    root.innerHTML = '';
    root.appendChild(el('h1', { class: 'page-title', text: 'Проверка предложения банка' }));
    root.appendChild(el('p', { class: 'muted', text: 'Введи условия из рекламы или договора — посчитаю то, что в рекламе обычно не пишут: эффективную ставку, реальную доходность, переплату и полную стоимость с комиссиями. Это учебный расчёт без привязки к стране и банку: точные условия смотри в договоре. Ничего не сохраняется и никуда не отправляется.' }));
    root.appendChild(el('div', { class: 'tabs', role: 'tablist' }, [
      el('a', { class: 'tab' + (kind === 'deposit' ? ' active' : ''), href: '#deposit', role: 'tab', text: 'Вклад' }),
      el('a', { class: 'tab' + (kind === 'loan' ? ' active' : ''), href: '#loan', role: 'tab', text: 'Кредит' })
    ]));
    out = el('div', { class: 'bank-out' });
    var cap = R.capOptions.map(function (c) { return { id: c.id, title: c.title }; });
    if (kind === 'deposit') {
      f = form('deposit', [
        { key: 'amount', label: 'Сумма вклада, ' + Rules.budget.currency },
        { key: 'months', label: 'Срок, месяцев' },
        { key: 'rate', label: 'Ставка, % годовых' },
        { key: 'cap', label: 'Проценты начисляются', kind: 'select', options: cap },
        { key: 'tax', label: 'Налог на проценты, % (условный)' },
        { key: 'inflation', label: 'Инфляция, % годовых (условная)' }
      ]);
    } else {
      f = form('loan', [
        { key: 'amount', label: 'Сумма кредита, ' + Rules.budget.currency },
        { key: 'months', label: 'Срок, месяцев' },
        { key: 'rate', label: 'Ставка, % годовых' },
        { key: 'type', label: 'Тип платежа', kind: 'select', options: [{ id: 'annuity', title: 'аннуитетный (равные платежи)' }, { id: 'diff', title: 'дифференцированный (убывающие)' }] },
        { key: 'feePct', label: 'Комиссия за выдачу, % от суммы' },
        { key: 'feeMonthly', label: 'Комиссия или страховка в месяц, ' + Rules.budget.currency }
      ]);
    }
    root.appendChild(el('section', { class: 'card fade-in' }, [
      el('h2', { text: kind === 'deposit' ? 'Условия вклада' : 'Условия кредита' }),
      el('p', { class: 'muted small', text: 'Подставлены условные примеры — замени своими.' }),
      f.box
    ]));
    root.appendChild(el('section', { class: 'card fade-in' }, [el('h2', { text: 'Что получается' }), out]));
    render(kind);
  }

  window.addEventListener('hashchange', build);
  build();
});
