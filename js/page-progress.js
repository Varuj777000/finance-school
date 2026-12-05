/* Прогресс: показатели, график, серия, слабые темы, экспорт/импорт. */
App.init('progress', function (root) {
  var el = App.el;
  var SVG = 'http://www.w3.org/2000/svg';
  var totals = Store.totals();
  var streak = Store.streak();
  var lessonsDone = DATA.lessons.filter(function (l) { return Store.lesson(l.id).done; }).length;

  root.appendChild(el('h1', { class: 'page-title', text: 'Прогресс' }));

  function tile(value, label) {
    return el('div', { class: 'tile' }, [el('b', { text: value }), el('span', { text: label })]);
  }
  root.appendChild(el('div', { class: 'tiles fade-in' }, [
    tile(streak.current + ' ' + App.dayWord(streak.current), 'серия подряд'),
    tile(String(streak.best), 'лучшая серия'),
    tile(lessonsDone + ' / ' + DATA.lessons.length, 'уроков пройдено'),
    tile(totals.answered ? App.pctText(totals.correct / totals.answered) : '—', 'верных ответов')
  ]));

  // ---------- сводка недели: цифры, дни, темы, советы ----------
  function weekCard() {
    var w = Adaptive.weekSummary(), c = w.cur, p = w.prev;
    function dm(key) { return new Date(key + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); }
    function sign(n) { return n > 0 ? '+' + n : (n < 0 ? '−' + Math.abs(n) : '0'); }
    // изменение к предыдущим дням: ▲ / ▼ / =; без прошлых данных — ничего не показываем
    function delta(diff, unit) {
      if (!w.hasPrev) return null;
      if (!diff) return el('em', { class: 'delta delta-same', text: '= как раньше' });
      return el('em', { class: 'delta ' + (diff > 0 ? 'delta-up' : 'delta-down'), text: (diff > 0 ? '▲ ' : '▼ ') + sign(diff) + (unit ? ' ' + unit : '') });
    }
    function answersWord(n) { var a = n % 10, b = n % 100; return a === 1 && b !== 11 ? 'ответ' : (a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'ответа' : 'ответов'); }
    function wtile(value, label, d) { return el('div', { class: 'tile' }, [el('b', { text: value }), el('span', { text: label }), d]); }

    var card = el('section', { class: 'card fade-in week', id: 'week' }, [
      el('div', { class: 'block-head' }, [
        el('h2', { text: 'Сводка недели' }),
        el('span', { class: 'muted small', text: dm(w.from) + ' — ' + dm(w.to) })
      ])
    ]);

    if (c.answered) {
      card.appendChild(el('div', { class: 'week-tiles' }, [
        wtile(String(c.answered), 'ответов', delta(c.answered - p.answered)),
        wtile(App.pctText(c.acc), 'верных', w.hasPrev ? delta(Math.round(c.acc * 100) - Math.round(p.acc * 100), 'п.п.') : null),
        wtile(c.active + ' из ' + w.days, 'дней с занятиями', delta(c.active - p.active)),
        wtile(String(c.cleared), 'ошибок исправлено', null)
      ]));
      if (!w.hasPrev) card.appendChild(el('p', { class: 'muted small', text: 'Сравнивать пока не с чем: на предыдущей неделе ответов не было.' }));
      if (c.hinted) card.appendChild(el('p', { class: 'muted small', text: 'Верных ответов с подсказкой: ' + c.hinted + ' — они считаются неполными.' }));

      // столбики по дням
      var max = Math.max(1, Math.max.apply(null, c.perDay.map(function (d) { return d.answered; })));
      var bars = el('div', { class: 'wk-bars', role: 'img', 'aria-label': 'Ответы по дням за неделю' });
      c.perDay.forEach(function (d) {
        var dt = new Date(d.key + 'T12:00:00');
        bars.appendChild(el('div', { class: 'wk-col', title: dm(d.key) + ': ответов ' + d.answered + ', верных ' + d.correct }, [
          el('div', { class: 'wk-bar' }, [
            el('i', { class: 'wk-bad', style: 'height:' + ((d.answered - d.correct) / max * 100) + '%' }),
            el('i', { class: 'wk-ok', style: 'height:' + (d.correct / max * 100) + '%' })
          ]),
          el('span', { class: 'wk-day', text: dt.toLocaleDateString('ru-RU', { weekday: 'short' }) }),
          el('span', { class: 'wk-num', text: d.answered ? String(d.answered) : '·' })
        ]));
      });
      card.appendChild(bars);

      // темы недели
      if (w.rows.length) {
        card.appendChild(el('h3', { class: 'week-h', text: 'Над чем работали' }));
        var list = el('ul', { class: 'topic-list' });
        w.rows.forEach(function (r) {
          var chips = [];
          if (r.delta != null && Math.abs(r.delta) >= Rules.week.deltaPct) {
            var pp = Math.round(r.delta * 100);
            chips.push(el('span', { class: 'chip chip-' + (pp > 0 ? 'done' : 'weak'), text: (pp > 0 ? '▲ ' : '▼ ') + sign(pp) + ' п.п.' }));
          }
          if (w.shaky.indexOf(r) >= 0) chips.push(el('span', { class: 'chip chip-weak', text: 'шатается' }));
          list.appendChild(el('li', {}, [
            el('span', {}, [r.topic.title, el('small', { class: 'muted', text: '  ' + r.answered + ' ' + answersWord(r.answered) + (r.acc == null ? '' : ' · ' + App.pctText(r.acc)) })]),
            el('span', { class: 'row-actions' }, chips)
          ]));
        });
        card.appendChild(list);
      }
      function names(rows) { return rows.map(function (r) { return '«' + r.topic.title + '»'; }).join(', '); }
      if (w.up.length) card.appendChild(el('p', { class: 'week-line' }, [el('b', { text: '📈 Выросли: ' }), names(w.up)]));
      if (w.down.length) card.appendChild(el('p', { class: 'week-line' }, [el('b', { text: '📉 Просели: ' }), names(w.down)]));
      if (w.lessons.length) card.appendChild(el('p', { class: 'week-line' }, [el('b', { text: '🎓 Пройдено уроков: ' + w.lessons.length + ' — ' }), w.lessons.map(function (l) { return l.title; }).join(', ')]));
    }

    // советы
    card.appendChild(el('h3', { class: 'week-h', text: c.answered ? 'Что сделать дальше' : 'С чего начать' }));
    var recs = el('ul', { class: 'week-recs' });
    w.recs.forEach(function (r) {
      recs.appendChild(el('li', {}, [
        el('span', { text: r.text }),
        r.href ? el('a', { class: 'btn btn-soft btn-sm', href: r.href, text: r.btn }) : null
      ]));
    });
    card.appendChild(recs);
    return card;
  }
  root.appendChild(weekCard());

  // ---------- цели и достижения ----------
  function goalsCard() {
    var card = el('section', { class: 'card fade-in goals', id: 'goals' }, [el('h2', { text: 'Цели и достижения' })]);
    function dmy(key) { return new Date(key + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); }

    // цель недели: выбор числа дней, точки по дням, статус
    var goalBox = el('div', { class: 'goal-box' });
    function renderGoal() {
      var g = Adaptive.weekGoal();
      goalBox.innerHTML = '';
      goalBox.appendChild(el('h3', { class: 'week-h', text: '🎯 Цель недели' }));
      goalBox.appendChild(el('p', { class: 'muted small', text: 'Сколько дней в неделю заниматься. Занятие — любой день, в который был хотя бы ' + Rules.streak.minAnswersPerDay + ' ответ. Неделя идёт с понедельника.' }));
      goalBox.appendChild(el('div', { class: 'goal-pills', role: 'radiogroup', 'aria-label': 'Цель недели в днях' }, Rules.goals.allowedDays.map(function (n) {
        return el('button', { type: 'button', role: 'radio', class: 'pill' + (n === g.goal ? ' active' : ''), 'aria-checked': n === g.goal ? 'true' : 'false', text: n + ' дн.',
          onclick: function () { Store.setSetting('weekGoalDays', n); renderGoal(); renderAch(); } });
      })));
      goalBox.appendChild(App.goalDots(g));
      var text = g.met ? '✔ Цель выполнена: ' + g.done + ' из ' + g.goal + ' дней. Остальные дни можно просто закреплять.'
        : (g.reachable ? 'Сделано ' + g.done + ' из ' + g.goal + ' дней, осталось ' + g.left + '. Дней в неделе ещё есть: ' + g.possible + '.'
          : 'Сделано ' + g.done + ' из ' + g.goal + ' дней. До цели не хватает ' + g.left + ', а дней осталось ' + g.possible + ': на этой неделе уже не успеть. С понедельника начнётся новая.');
      goalBox.appendChild(el('p', { class: g.met ? 'plan-finished' : 'goal-status', text: text }));
    }
    card.appendChild(goalBox);

    // достижения: итог, ближайшие, по группам
    var achBox = el('div', { class: 'ach-box' });
    function renderAch() {
      var list = Adaptive.achievements(), got = list.filter(function (a) { return a.done; }).length;
      achBox.innerHTML = '';
      achBox.appendChild(el('h3', { class: 'week-h', text: '🏆 Достижения' }));
      achBox.appendChild(el('div', { class: 'row-bar' }, [el('span', { text: got + ' из ' + list.length }), App.progressBar(Math.round(got / list.length * 100)), el('span', { class: 'pct', text: Math.round(got / list.length * 100) + '%' })]));
      var near = list.filter(function (a) { return !a.done && a.pct > 0; }).sort(function (a, b) { return b.pct - a.pct; }).slice(0, Rules.goals.nearShow);
      if (near.length) achBox.appendChild(el('p', { class: 'week-line' }, [el('b', { text: 'Ближе всего: ' }), near.map(function (a) { return a.icon + ' ' + a.title + ' (' + a.value + ' из ' + a.target + ')'; }).join(' · ')]));
      DATA.achievementGroups.forEach(function (gr) {
        var items = list.filter(function (a) { return a.group === gr.id; });
        if (!items.length) return;
        achBox.appendChild(el('h4', { class: 'ach-group', text: gr.title + ' · ' + items.filter(function (a) { return a.done; }).length + '/' + items.length }));
        achBox.appendChild(el('div', { class: 'ach-grid' }, items.map(function (a) {
          return el('div', { class: 'ach ' + (a.done ? 'done' : 'locked') }, [
            el('span', { class: 'ach-icon', 'aria-hidden': 'true', text: a.icon }),
            el('b', { text: a.title }),
            el('small', { text: a.desc }),
            a.done ? el('small', { class: 'ach-date', text: '✔ Получено ' + (a.unlockedOn ? dmy(a.unlockedOn) : 'сейчас') })
                   : el('div', { class: 'ach-prog' }, [App.progressBar(a.pct), el('small', { text: a.value + ' из ' + a.target })])
          ]);
        })));
      });
      achBox.appendChild(el('p', { class: 'muted small', text: 'Считаются только новые верные решения без подсказок: повтор уже решённой задачи не в счёт. Счётчики «без подсказок» и «новые варианты» ведутся с момента появления достижений. Полученное остаётся навсегда.' }));
    }
    card.appendChild(achBox);
    renderGoal();
    renderAch();
    return card;
  }
  root.appendChild(goalsCard());
  root.appendChild(el('p', { class: 'muted' }, [el('a', { href: 'finplan.html', text: '🧭 Мой финансовый план — итоговый проект →' })]));

  // ---------- график: ответы за последние дни ----------
  function chart() {
    var n = Rules.chartDays, days = Store.days(), today = Store.dateKey();
    var keys = [];
    for (var i = n - 1; i >= 0; i--) keys.push(Store.addDays(today, -i));
    var max = Math.max(5, Math.max.apply(null, keys.map(function (k) { return days[k] ? days[k].answered : 0; })));
    var W = 560, H = 200, padL = 28, padB = 26, padT = 10, bw = (W - padL) / n;

    function s(tag, attrs) {
      var node = document.createElementNS(SVG, tag);
      Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
      return node;
    }
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'chart', role: 'img', 'aria-label': 'Ответы по дням за последние ' + n + ' дней' });
    [0, 0.5, 1].forEach(function (f) {
      var y = padT + (H - padT - padB) * (1 - f);
      svg.appendChild(s('line', { x1: padL, x2: W, y1: y, y2: y, class: 'grid' }));
      var t = s('text', { x: padL - 6, y: y + 4, class: 'axis', 'text-anchor': 'end' });
      t.textContent = String(Math.round(max * f));
      svg.appendChild(t);
    });
    keys.forEach(function (k, idx) {
      var d = days[k] || { answered: 0, correct: 0 };
      var x = padL + idx * bw + bw * 0.18, w = bw * 0.64, plotH = H - padT - padB;
      var hOk = d.correct / max * plotH, hBad = (d.answered - d.correct) / max * plotH;
      var g = s('g');
      var tip = s('title');
      tip.textContent = k + ': ответов ' + d.answered + ', верных ' + d.correct;
      g.appendChild(tip);
      if (d.correct) g.appendChild(s('rect', { x: x, y: padT + plotH - hOk, width: w, height: hOk, rx: 3, class: 'bar-ok' }));
      if (d.answered - d.correct) g.appendChild(s('rect', { x: x, y: padT + plotH - hOk - hBad, width: w, height: hBad, rx: 3, class: 'bar-bad' }));
      var lab = s('text', { x: x + w / 2, y: H - 8, class: 'axis', 'text-anchor': 'middle' });
      lab.textContent = k.slice(8);
      g.appendChild(lab);
      svg.appendChild(g);
    });
    return svg;
  }
  root.appendChild(el('section', { class: 'card fade-in' }, [
    el('h2', { text: 'Ответы за ' + Rules.chartDays + ' дней' }),
    el('p', { class: 'legend' }, [el('span', { class: 'dot ok' }), ' верно  ', el('span', { class: 'dot bad' }), ' неверно']),
    totals.answered ? chart() : el('p', { class: 'muted', text: 'Пока нет ответов — график появится после первых задач.' })
  ]));

  // ---------- блоки ----------
  var blocks = el('section', { class: 'card fade-in' }, [el('h2', { text: 'Блоки маршрута' })]);
  DATA.blocks.forEach(function (b) {
    var st = Adaptive.blockStats(b.id);
    blocks.appendChild(el('div', { class: 'row-bar' }, [
      el('span', { text: b.title }), App.progressBar(st.pct), el('span', { class: 'pct', text: st.pct + '%' })
    ]));
  });
  root.appendChild(blocks);

  // ---------- темы и слабые места ----------
  var weak = Adaptive.weakTopics().slice(0, Rules.weakListSize);
  var weakCard = el('section', { class: 'card fade-in' }, [el('h2', { text: 'Слабые темы' })]);
  if (!weak.length) {
    weakCard.appendChild(el('p', { class: 'muted', text: 'Слабых тем нет — отличная работа. Они появятся здесь, если начнутся ошибки.' }));
  } else {
    var wl = el('ul', { class: 'topic-list' });
    weak.forEach(function (w) {
      var isLogic = w.topic.kind === 'logic';
      wl.appendChild(el('li', {}, [
        el('span', {}, [w.topic.title, el('small', { class: 'muted', text: '  точность ' + (w.accuracy == null ? '—' : App.pctText(w.accuracy)) })]),
        el('a', { class: 'btn btn-soft btn-sm', href: isLogic ? 'practice.html?mode=series&topic=' + w.topic.id : (w.topic.tool === 'excel' ? 'excel.html?topic=' : 'practice.html?topic=') + w.topic.id, text: 'Тренировать' })
      ]));
    });
    weakCard.appendChild(wl);
  }
  root.appendChild(weakCard);

  // ---------- карта знаний (заменила плоский список «Все темы») ----------
  root.appendChild(KnowledgeMap.render());

  // ---------- экспорт / импорт ----------
  var msg = el('p', { class: 'muted', role: 'status' });
  var file = el('input', { type: 'file', accept: 'application/json,.json', class: 'visually-hidden', 'aria-label': 'Файл прогресса' });
  file.addEventListener('change', function () {
    var f = file.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      if (!window.confirm('Заменить текущий прогресс данными из файла?')) { file.value = ''; return; }
      var r = Store.importJSON(String(reader.result));
      if (r.ok) location.reload();
      else { msg.textContent = 'Не получилось: ' + r.error; msg.className = 'error'; }
    };
    reader.readAsText(f);
  });
  root.appendChild(el('section', { class: 'card fade-in' }, [
    el('h2', { text: 'Резервная копия' }),
    el('p', { class: 'muted', text: 'Прогресс хранится в этом браузере. Сохрани файл, чтобы перенести его на другое устройство или не потерять. В копию попадают и данные «Моего бюджета» — храни файл так, как хранят личные финансовые записи.' }),
    el('div', { class: 'cta left' }, [
      el('button', { class: 'btn btn-primary', type: 'button', text: 'Экспорт в JSON', onclick: function () {
        var blob = new Blob([Store.exportJSON()], { type: 'application/json' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'finance-school-progress-' + Store.dateKey() + '.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
      } }),
      el('button', { class: 'btn btn-ghost', type: 'button', text: 'Импорт из JSON', onclick: function () { file.click(); } }),
      file
    ]),
    msg
  ]));

  var anchor = { '#week': 'week', '#map': 'map', '#goals': 'goals' }[location.hash];
  if (anchor || App.param('topic')) { var target = document.getElementById(anchor || 'map'); if (target) target.scrollIntoView(); }
});
