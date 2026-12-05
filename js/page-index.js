/* Главная: прогресс и маршрут из 4 блоков. */
App.init('index', function (root) {
  var el = App.el;
  var overall = Adaptive.overallPct();
  var streak = Store.streak();
  var weak = Adaptive.weakTopics();

  var doneLessons = DATA.lessons.filter(function (l) { return Store.lesson(l.id).done; }).length;
  var ring = el('div', { class: 'ring', style: '--p:' + overall, title: 'Пройдено всего' }, el('span', { text: overall + '%' }));
  var hero = el('section', { class: 'hero' }, [
    el('div', { class: 'hero-deco', 'aria-hidden': 'true' }, ['₽', '%', '∑', '↗'].map(function (c) { return el('span', { text: c }); })),
    el('div', { class: 'hero-text' }, [
      el('span', { class: 'hero-eyebrow', text: streak.current > 0
        ? '🔥 ' + streak.current + ' ' + App.dayWord(streak.current) + ' подряд — так держать!'
        : '👋 Начни серию сегодня' }),
      el('h1', {}, ['Деньги любят ', el('em', { text: 'счёт' })]),
      el('p', { text: 'Маленькие шаги каждый день. Идём по маршруту от основ к специализации.' }),
      el('div', { class: 'hero-actions' }, [
        el('a', { class: 'btn btn-accent', href: 'practice.html', text: '🚀 Тренировка на сегодня' }),
        el('a', { class: 'btn btn-light', href: 'practice.html?mode=logic', text: '🧩 Логика дня' })
      ])
    ]),
    el('div', { class: 'hero-stats' }, [
      ring,
      el('div', { class: 'hero-facts' }, [
        el('div', {}, [el('b', { text: String(streak.current) }), App.dayWord(streak.current) + ' подряд']),
        el('div', {}, [el('b', { text: String(doneLessons) }), 'уроков из ' + DATA.lessons.length]),
        el('div', {}, [el('b', { text: String(weak.length) }), weak.length === 1 ? 'слабая тема' : 'слабых тем'])
      ])
    ])
  ]);
  root.appendChild(hero);

  // ---------- Приглашение на диагностику (только новичку без ответов) ----------
  if (Adaptive.placementOffer()) {
    var offer = el('section', { class: 'card fade-in placement-offer' }, [
      el('h2', { text: '🧭 Уже что-то знаешь?' }),
      el('p', { class: 'muted', text: 'Пройди диагностику (≈10 мин): отметим уроки, которые тебе уже знакомы, и начнёшь с нужного места. Ответы в статистику не попадают.' }),
      el('div', { class: 'cta' }, [
        el('a', { class: 'btn btn-accent', href: 'practice.html?mode=placement', text: 'Пройти диагностику' }),
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'Не надо', onclick: function () { Store.setSetting('placementHidden', true); offer.parentNode.removeChild(offer); } })
      ])
    ]);
    root.appendChild(offer);
  }

  // ---------- План на сегодня: шаги дня, время, кнопка «Начать» ----------
  var planBox = el('section', { class: 'plan-card fade-in', 'aria-label': 'План на сегодня' });
  function renderPlan() {
    var plan = Adaptive.dailyPlan();
    planBox.innerHTML = '';
    planBox.appendChild(el('div', { class: 'block-head' }, [
      el('h2', { text: '📅 План на сегодня' }),
      el('span', { class: 'muted small', text: plan.left.length ? plan.doneCount + ' из ' + plan.total + ' · ≈ ' + plan.minutes + ' мин' : 'всё сделано' })
    ]));
    var list = el('ol', { class: 'plan-steps' });
    var current = plan.left[0];
    plan.steps.forEach(function (st) {
      var cls = 'plan-step' + (st.done ? ' done' : '') + (current && current.id === st.id ? ' current' : '');
      list.appendChild(el('li', { class: cls }, el('a', { href: st.href }, [
        el('span', { class: 'plan-mark', text: st.done ? '✔' : String(plan.steps.indexOf(st) + 1) }),
        el('span', { class: 'plan-text' }, [el('b', { text: st.title }), el('small', { class: 'muted', text: st.desc })]),
        el('span', { class: 'plan-min', text: st.done || !st.minutes ? '' : '≈ ' + st.minutes + ' мин' })
      ])));
    });
    planBox.appendChild(list);
    var gl = Adaptive.weekGoal();
    planBox.appendChild(el('div', { class: 'goal-row' }, [
      el('b', { text: '🎯 Цель недели: ' + gl.done + ' из ' + gl.goal + ' дней' + (gl.met ? ' ✔' : '') }),
      App.goalDots(gl)
    ]));
    planBox.appendChild(current
      ? el('a', { class: 'btn btn-accent btn-lg', href: current.href, text: (plan.doneCount ? 'Продолжить: ' : 'Начать: ') + current.title })
      : el('p', { class: 'plan-finished', text: '🎉 План на сегодня выполнен. Хочется ещё — загляни в «Практику».' }));
  }
  renderPlan();
  root.appendChild(planBox);

  // быстрые ссылки
  root.appendChild(el('nav', { class: 'quick', 'aria-label': 'Быстрые ссылки' }, [
    ['progress.html#week', '📈', 'Сводка недели', 'что выросло и что просело'],
    ['progress.html#map', '🗺', 'Карта знаний', 'как темы связаны между собой'],
    ['bank.html', '🏦', 'Проверка банка', 'что не пишут в рекламе'],
    ['glossary.html', '📖', 'Словарь', 'что значит каждый термин']
  ].map(function (q) {
    return el('a', { class: 'quick-card', href: q[0] }, [
      el('span', { class: 'quick-ico', 'aria-hidden': 'true', text: q[1] }),
      el('span', {}, [el('b', { text: q[2] }), el('small', { text: q[3] })])
    ]);
  })));

  // ---------- Задача дня: по дате, кнопка «Следующая», счётчик решённых ----------
  var dayKey = Store.dateKey();
  var counter = el('span', { class: 'muted small', 'aria-live': 'polite' });
  var puzzleBox = el('div', { class: 'ex-box' });
  function updateCounter() {
    var pr = Adaptive.logicProgress();
    counter.textContent = 'Решено: ' + pr.solved + ' из ' + pr.total;
  }
  function showPuzzle(first) {
    var ex = Adaptive.dailyPuzzle(dayKey, Store.puzzleOffset(dayKey));
    if (!ex) { puzzleBox.textContent = 'Задач на логику пока нет.'; return; }
    updateCounter();
    Exercises.render(puzzleBox, ex, {
      hints: true,
      autofocus: !first, // при открытии главной не уводим страницу к задаче
      nextLabel: 'Следующая →',
      onResult: function () { updateCounter(); Store.planDone(dayKey, 'puzzle'); renderPlan(); },
      onNext: function () { Store.setPuzzleOffset(dayKey, Store.puzzleOffset(dayKey) + 1); showPuzzle(); }
    });
  }
  root.appendChild(el('section', { class: 'puzzle-day fade-in', id: 'puzzle' }, [
    el('div', { class: 'block-head' }, [el('h2', { text: 'Задача дня' }), counter]),
    el('p', { class: 'muted', text: 'Одна головоломка на каждый день. Можно взять до двух подсказок. Хочется ещё — нажмите «Следующая».' }),
    puzzleBox
  ]));
  showPuzzle(true);

  root.appendChild(el('h2', { class: 'section-title', text: 'Маршрут' }));
  var route = el('div', { class: 'route' });
  var nextMarked = false; // первый открытый непройденный урок подсвечиваем: «ты здесь»

  DATA.blocks.forEach(function (b, i) {
    var stats = Adaptive.blockStats(b.id);
    var unlocked = Adaptive.blockUnlocked(b.id);
    var chipText = !unlocked ? '🔒 Закрыт' : (stats.total === 0 ? 'Скоро' : (stats.pct >= 100 ? '✔ Пройден' : 'Открыт'));
    var chipClass = !unlocked ? 'locked' : (stats.pct >= 100 ? 'done' : (stats.total === 0 ? 'soon' : 'open'));

    var card = el('article', { class: 'block-card fade-in' + (unlocked ? '' : ' locked'), style: 'animation-delay:' + (i * 80) + 'ms' }, [
      el('div', { class: 'block-head' }, [
        el('span', { class: 'block-num', text: String(i + 1) }),
        el('h3', { text: b.title }),
        el('span', { class: 'chip chip-' + chipClass, text: chipText })
      ]),
      el('p', { class: 'muted', text: b.desc }),
      el('div', { class: 'block-progress' }, [App.progressBar(stats.pct), el('span', { class: 'pct', text: stats.pct + '%' })])
    ]);

    if (!unlocked) {
      var prev = DATA.blocks[i - 1];
      card.appendChild(el('p', { class: 'lock-note', text: 'Откроется после блока «' + prev.title + '».' }));
    } else if (!stats.total) {
      card.appendChild(el('p', { class: 'lock-note', text: 'Уроки этого блока появятся на следующих этапах.' }));
    } else {
      if (Adaptive.examOpen(b.id)) {
        var exam = Store.exam(b.id);
        card.appendChild(el('div', { class: 'cta left' }, [el('a', { class: 'btn btn-soft btn-sm', href: 'practice.html?mode=exam&block=' + b.id,
          text: exam.passed ? '🎓 Экзамен сдан: ' + exam.best + '%' : (exam.attempts ? '🎓 Пересдать экзамен · лучший ' + exam.best + '%' : '🎓 Сдать экзамен по блоку') })]));
      }
      DATA.modules.filter(function (m) { return m.blockId === b.id; }).forEach(function (m) {
        card.appendChild(el('h4', { class: 'module-title', text: m.title }));
        var list = el('ol', { class: 'lesson-list' });
        Adaptive.lessonsOfModule(m.id).forEach(function (l, n) {
          var st = Store.lesson(l.id);
          var open = Adaptive.lessonUnlocked(l.id);
          var isNext = open && !st.done && !nextMarked;
          if (isNext) nextMarked = true;
          var mark = st.done ? '✔' : (open ? String(n + 1) : '🔒');
          var inner = [
            el('span', { class: 'lesson-mark', text: mark }),
            el('span', { class: 'lesson-name', text: l.title }),
            el('span', { class: 'lesson-meta', text: st.done ? 'лучший: ' + st.best + '%' : (isNext ? '▶ ты здесь · ' : '') + l.minutes + ' мин' })
          ];
          var cls = 'lesson-item' + (st.done ? ' done' : '') + (open ? '' : ' locked') + (isNext ? ' next' : '');
          list.appendChild(el('li', {}, open
            ? el('a', { class: cls, href: 'lesson.html?id=' + l.id }, inner)
            : el('div', { class: cls, 'aria-disabled': 'true' }, inner)));
        });
        card.appendChild(list);
      });
    }
    route.appendChild(card);
  });
  root.appendChild(route);
});
