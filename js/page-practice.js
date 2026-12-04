/* Практика: «Тренировка» (30–60 минут, слабые темы в приоритете) и «Логика» (одна задача в день). */
App.init('practice', function (root) {
  var el = App.el;
  var modeParam = App.param('mode');
  var mode = modeParam === 'logic' ? 'logic' : (modeParam === 'series' ? 'series' : (modeParam === 'notebook' ? 'notebook' : (modeParam === 'review' ? 'review' : (modeParam === 'exam' ? 'exam' : 'train'))));
  var focusTopic = App.param('topic');
  var nbCount = Store.notebook().length, dueCount = Adaptive.dueTopics().length;

  // Переключатель «Сначала сам» (сохраняется в настройках)
  function solveFirstToggle() {
    var input = el('input', { type: 'checkbox', id: 'solve-first' });
    input.checked = !!Store.settings().solveFirst;
    input.addEventListener('change', function () { Store.setSetting('solveFirst', input.checked); });
    return el('label', { class: 'toggle', for: 'solve-first', title: 'В задачах с выбором варианты скрыты, пока не нажмёшь «Показать варианты»' }, [
      input, el('span', { text: 'Режим «сначала сам»: варианты ответа скрыты, пока не решишь' })
    ]);
  }

  var tabs = el('div', { class: 'tabs', role: 'tablist' }, [
    el('a', { class: 'tab' + (mode === 'train' ? ' active' : ''), href: 'practice.html', role: 'tab', text: 'Тренировка' }),
    el('a', { class: 'tab' + (mode === 'logic' ? ' active' : ''), href: 'practice.html?mode=logic', role: 'tab', text: 'Логика' }),
    el('a', { class: 'tab' + (mode === 'series' ? ' active' : ''), href: 'practice.html?mode=series', role: 'tab', text: 'Серия' }),
    el('a', { class: 'tab' + (mode === 'review' ? ' active' : ''), href: 'practice.html?mode=review', role: 'tab', text: dueCount ? 'Повторение (' + dueCount + ')' : 'Повторение' }),
    el('a', { class: 'tab' + (mode === 'notebook' ? ' active' : ''), href: 'practice.html?mode=notebook', role: 'tab', text: nbCount ? 'Ошибки (' + nbCount + ')' : 'Ошибки' }),
    el('a', { class: 'tab' + (mode === 'exam' ? ' active' : ''), href: 'practice.html?mode=exam', role: 'tab', text: 'Экзамен' })
  ]);
  var stage = el('div', { class: 'practice-stage' });
  root.appendChild(el('h1', { class: 'page-title', text: 'Практика' }));
  root.appendChild(tabs);
  root.appendChild(stage);

  if (mode === 'logic') showLogic(); else if (mode === 'series') showSeriesStart(); else if (mode === 'notebook') showNotebook(); else if (mode === 'review') showReview(); else if (mode === 'exam') showExamStart(); else showTrainStart();

  // ---------- Повторение по расписанию: темы, которым пора, сессия, когда повторять дальше ----------
  function inDays(n) { return n <= 0 ? 'сегодня' : (n === 1 ? 'завтра' : 'через ' + n + ' ' + App.dayWord(n)); }

  function showReview() {
    stage.innerHTML = '';
    var R = Rules.review, due = Adaptive.dueTopics();
    var card = el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Повторение' }),
      el('p', { class: 'muted', text: 'Чтобы знания не забывались, тему нужно вспоминать с перерывами. Верный ответ в срок отодвигает следующее повторение (' + R.intervals.join(' → ') + ' ' + App.dayWord(R.intervals[R.intervals.length - 1]) + '), ошибка возвращает тему на завтра. Задачи по возможности приходят новыми вариантами.' })
    ]);
    stage.appendChild(card);

    if (!due.length) {
      var nx = Adaptive.nextReview();
      card.appendChild(el('p', { class: 'nb-empty', text: nx ? '✔ На сегодня повторять нечего. Ближайшее: «' + nx.topic.title + '» — ' + inDays(nx.inDays) + '.' : 'Пока нечего повторять: расписание появится после первых ответов в тренировке.' }));
      card.appendChild(el('a', { class: 'btn btn-primary', href: 'practice.html', text: 'К тренировке' }));
      return;
    }

    var session = Adaptive.reviewSession();
    card.appendChild(el('p', { class: 'nb-stats' }, [el('b', { text: String(due.length) }), due.length === 1 ? ' тема ждёт повторения' : ' тем ждут повторения']));
    var list = el('ul', { class: 'topic-list' });
    due.forEach(function (x) {
      var excel = x.topic.tool === 'excel';
      list.appendChild(el('li', {}, [
        el('span', {}, [x.topic.title, el('small', { class: 'muted', text: '  ' + (x.late > 0 ? 'просрочено на ' + x.late + ' ' + App.dayWord(x.late) + ' · ' : '') + 'повторение №' + (x.review.step + 1) })]),
        excel ? el('a', { class: 'btn btn-soft btn-sm', href: 'excel.html?topic=' + x.topic.id, text: 'Решить в Excel' }) : null
      ]));
    });
    card.appendChild(list);
    if (session.tasks.length) {
      var more = due.length - session.topics.length - session.skipped.length;
      card.appendChild(el('button', { class: 'btn btn-accent btn-lg', type: 'button', text: 'Начать повторение (' + session.tasks.length + ')', onclick: function () { runReview(session); } }));
      if (more > 0) card.appendChild(el('p', { class: 'muted small', text: 'В одной сессии — до ' + R.maxTopics + ' тем, остальные ' + more + ' останутся на следующий раз.' }));
    }
  }

  function runReview(session) {
    var tasks = session.tasks;
    stage.innerHTML = '';
    var run = { i: 0, correct: 0 };
    var head = el('div', { class: 'task-head' }), bar = el('div', {}), box = el('div', { class: 'ex-box' });
    stage.appendChild(head); stage.appendChild(bar); stage.appendChild(box);

    function show() {
      var last = run.i === tasks.length - 1;
      head.innerHTML = '';
      head.appendChild(el('strong', { text: 'Повторение · задача ' + (run.i + 1) + ' из ' + tasks.length }));
      head.appendChild(el('span', { class: 'muted', text: 'Верно: ' + run.correct }));
      bar.innerHTML = '';
      bar.appendChild(App.progressBar(Math.round(run.i / tasks.length * 100)));
      Exercises.render(box, tasks[run.i], {
        hints: true,
        nextLabel: last ? 'Показать итог' : 'Дальше →',
        onResult: function (r) { if (r.correct) run.correct++; },
        onNext: function () { if (last) return summary(); run.i++; show(); }
      });
    }

    function summary() {
      stage.innerHTML = '';
      var pct = Math.round(run.correct / tasks.length * 100);
      Store.planDone(Store.dateKey(), 'review');
      var card = el('section', { class: 'card center fade-in result' }, [
        el('div', { class: 'ring big', style: '--p:' + pct }, el('span', { text: pct + '%' })),
        el('h2', { text: 'Повторение завершено' }),
        el('p', { class: 'muted', text: 'Верно ' + run.correct + ' из ' + tasks.length + '. Вот когда эти темы вернутся:' })
      ]);
      var list = el('ul', { class: 'topic-list' });
      session.topics.forEach(function (t) {
        var r = Store.review(t.id), d = r ? Math.max(0, Math.round((new Date(r.due + 'T12:00:00') - new Date(Store.dateKey() + 'T12:00:00')) / 86400000)) : 0;
        list.appendChild(el('li', {}, [el('span', { text: t.title }), el('span', { class: 'chip chip-' + (r && r.step === 0 ? 'weak' : 'normal'), text: inDays(d) })]));
      });
      card.appendChild(list);
      card.appendChild(el('div', { class: 'cta' }, [
        App.planNext(),
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'К повторению', onclick: showReview }),
        el('a', { class: 'btn btn-ghost', href: 'progress.html', text: 'Мой прогресс' })
      ]));
      stage.appendChild(card);
    }
    show();
  }

  // ---------- Тетрадь ошибок: список, «Прорешать», сводка ----------
  function showNotebook() {
    stage.innerHTML = '';
    var C = Rules.notebook, entries = Adaptive.notebookEntries(), cleared = Store.notebookCleared();
    var card = el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Тетрадь ошибок' }),
      el('p', { class: 'muted', text: 'Сюда попадает каждая неверная задача — с твоим ответом и верным. Реши её верно ' + C.clearStreak + ' раза подряд, и она уйдёт из тетради. Второй раз тема может прийти с другими числами: это проверка, что ты понял приём, а не запомнил ответ.' })
    ]);
    stage.appendChild(card);

    if (!entries.length) {
      card.appendChild(el('p', { class: 'nb-empty', text: cleared ? '✔ Тетрадь пуста. Уже исправлено ошибок: ' + cleared + '.' : 'Пока пусто — ни одной ошибки. Они появятся здесь после неверных ответов в тренировке.' }));
      card.appendChild(el('a', { class: 'btn btn-primary', href: 'practice.html', text: 'К тренировке' }));
      return;
    }

    var solvable = entries.filter(function (n) { return !Adaptive.isSheetEntry(n.id) && (n.id.indexOf('gen-') === 0 ? !!Adaptive.findTemplate(n.id.slice(4)) : !!Adaptive.exercise(n.id)); }).length;
    card.appendChild(el('p', { class: 'nb-stats' }, [el('b', { text: String(entries.length) }), ' в тетради · исправлено: ', el('b', { text: String(cleared) })]));
    if (solvable) {
      card.appendChild(el('button', { class: 'btn btn-accent btn-lg', type: 'button', text: 'Прорешать ошибки (' + Math.min(solvable, C.sessionSize) + ')', onclick: function () { runNotebook(null); } }));
    }

    var byTopic = {}, order = [];
    entries.forEach(function (n) { if (!byTopic[n.topicId]) { byTopic[n.topicId] = []; order.push(n.topicId); } byTopic[n.topicId].push(n); });
    order.forEach(function (tid) {
      var t = Adaptive.topic(tid), list = el('ul', { class: 'nb-list' });
      var head = el('div', { class: 'nb-head' }, [
        el('h3', { text: (t ? t.title : tid) + ' · ' + byTopic[tid].length }),
        order.length > 1 ? el('button', { class: 'btn btn-soft btn-sm', type: 'button', text: 'Только эту тему', onclick: function () { runNotebook(tid); } }) : null
      ]);
      byTopic[tid].forEach(function (n) {
        var isSheet = Adaptive.isSheetEntry(n.id);
        var mine = n.dk ? 'ответ: «Не знаю»' : (n.mine ? 'твой ответ: ' + n.mine : null);
        list.appendChild(el('li', { class: 'nb-item' }, [
          el('p', { class: 'nb-q', text: n.q || n.id }),
          el('p', { class: 'nb-ans' }, [mine ? el('span', { class: 'nb-mine', text: mine }) : null, n.right ? el('span', { class: 'nb-right', text: 'верно: ' + n.right }) : null]),
          el('div', { class: 'nb-foot' }, [
            el('span', { class: 'chip chip-' + (n.streak ? 'normal' : 'weak'), text: 'верно подряд: ' + n.streak + ' из ' + C.clearStreak }),
            n.wrong > 1 ? el('span', { class: 'muted small', text: 'ошибок: ' + n.wrong }) : null,
            el('span', { class: 'row-actions' }, [
              isSheet ? el('a', { class: 'btn btn-soft btn-sm', href: 'excel.html?task=' + n.id, text: 'Решить в Excel' }) : null,
              el('button', { class: 'btn btn-ghost btn-sm', type: 'button', text: 'Убрать', title: 'Убрать из тетради без повторного решения', onclick: function () { Store.notebookDismiss(n.id); showNotebook(); } })
            ])
          ])
        ]));
      });
      card.appendChild(head);
      card.appendChild(list);
    });
  }

  function runNotebook(topicId) {
    var items = Adaptive.notebookSession(topicId);
    stage.innerHTML = '';
    if (!items.length) { showNotebook(); return; }
    var before = Store.notebook().length;
    var run = { i: 0, results: [] };
    var head = el('div', { class: 'task-head' }), bar = el('div', {}), box = el('div', { class: 'ex-box' });
    stage.appendChild(head); stage.appendChild(bar); stage.appendChild(box);

    function show() {
      var it = items[run.i], last = run.i === items.length - 1, variant = it.ex.id !== it.entry.id;
      head.innerHTML = '';
      head.appendChild(el('strong', { text: 'Тетрадь ошибок · задача ' + (run.i + 1) + ' из ' + items.length }));
      head.appendChild(el('span', { class: 'muted', text: 'Верно: ' + run.results.filter(Boolean).length }));
      bar.innerHTML = '';
      bar.appendChild(App.progressBar(Math.round(run.i / items.length * 100)));
      Exercises.render(box, it.ex, {
        hints: true,
        skipNotebook: variant, // ответ по другому варианту засчитывается записи тетради, а не создаёт новую
        nextLabel: last ? 'Показать итог' : 'Дальше →',
        onResult: function (r) {
          run.results[run.i] = !!r.correct;
          if (variant) Store.notebookResult(it.entry.id, !!r.correct, (r.hintsUsed || 0) > 0);
        },
        onNext: function () { if (last) return summary(); run.i++; show(); }
      });
    }

    function summary() {
      stage.innerHTML = '';
      var ok = run.results.filter(Boolean).length, left = Store.notebook().length, gone = Math.max(0, before - left);
      Store.planDone(Store.dateKey(), 'notebook');
      var card = el('section', { class: 'card center fade-in result' }, [
        el('div', { class: 'ring big', style: '--p:' + Math.round(ok / items.length * 100) }, el('span', { text: ok + '/' + items.length })),
        el('h2', { text: 'Разбор ошибок завершён' }),
        el('p', { class: 'muted', text: 'Ушло из тетради: ' + gone + ' · осталось: ' + left + '. Задача уходит после ' + Rules.notebook.clearStreak + ' верных ответов подряд.' })
      ]);
      var rev = el('ul', { class: 'review' });
      items.forEach(function (it, k) {
        rev.appendChild(el('li', { class: run.results[k] ? 'ok' : 'bad' }, [el('span', { text: run.results[k] ? '✔' : '✘' }), el('span', { text: it.ex.question || it.ex.title })]));
      });
      card.appendChild(rev);
      card.appendChild(el('div', { class: 'cta' }, [
        App.planNext(),
        left ? el('button', { class: 'btn btn-soft', type: 'button', text: 'Ещё раз', onclick: function () { runNotebook(topicId); } }) : null,
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'К тетради', onclick: showNotebook })
      ]));
      stage.appendChild(card);
    }
    show();
  }

  // ---------- тренировка ----------
  function showTrainStart() {
    stage.innerHTML = '';
    var minutes = Store.settings().trainingMinutes;
    var topics = Adaptive.availableTopics();
    var card = el('section', { class: 'card fade-in' });
    card.appendChild(el('h2', { text: focusTopic && Adaptive.topic(focusTopic) ? 'Тренировка: ' + Adaptive.topic(focusTopic).title : 'Тренировка на сегодня' }));
    stage.appendChild(card);

    if (!topics.length && !focusTopic) {
      card.appendChild(el('p', { class: 'muted', text: 'Задачи для тренировки берутся из пройденных уроков. Пройди хотя бы один урок — и здесь появится подборка.' }));
      card.appendChild(el('a', { class: 'btn btn-primary', href: 'index.html', text: 'К маршруту' }));
      return;
    }

    card.appendChild(el('p', { class: 'muted', text: 'Подберём задачи по времени. Слабые темы идут первыми и встречаются чаще.' }));
    card.appendChild(solveFirstToggle());
    card.appendChild(el('div', { class: 'minutes', role: 'radiogroup', 'aria-label': 'Длительность' }, Rules.training.allowedMinutes.map(function (m) {
      return el('button', { type: 'button', role: 'radio', class: 'pill' + (m === minutes ? ' active' : ''), 'aria-checked': m === minutes ? 'true' : 'false',
        text: m + ' мин', onclick: function () { Store.setSetting('trainingMinutes', m); showTrainStart(); } });
    })));

    var list = el('ul', { class: 'topic-list' });
    (focusTopic ? [Adaptive.topic(focusTopic)] : topics).filter(Boolean)
      .sort(function (a, b) { return Adaptive.topicWeight(b.id) - Adaptive.topicWeight(a.id); })
      .forEach(function (t) {
        var s = Adaptive.topicStatus(t.id);
        list.appendChild(el('li', {}, [el('span', { text: t.title }), el('span', { class: 'chip chip-' + s, text: App.statusLabel[s] })]));
      });
    card.appendChild(list);
    card.appendChild(el('button', { class: 'btn btn-accent btn-lg', type: 'button', text: 'Начать тренировку',
      onclick: function () { runSession(Adaptive.buildSession({ minutes: minutes, topicId: focusTopic || null })); } }));
  }

  function runSession(session) {
    var tasks = session.tasks;
    stage.innerHTML = '';
    if (!tasks.length) {
      stage.appendChild(el('div', { class: 'card center' }, [el('p', { text: 'Не удалось подобрать задачи.' }),
        el('button', { class: 'btn btn-primary', type: 'button', text: 'Назад', onclick: showTrainStart })]));
      return;
    }
    var before = {};
    DATA.topics.forEach(function (t) { before[t.id] = Adaptive.topicStatus(t.id); });
    var run = { i: 0, correct: 0, byTopic: {} };
    var head = el('div', { class: 'task-head' });
    var bar = el('div', {});
    var box = el('div', { class: 'ex-box' });
    stage.appendChild(head);
    stage.appendChild(bar);
    stage.appendChild(box);

    function show() {
      head.innerHTML = '';
      head.appendChild(el('strong', { text: 'Задача ' + (run.i + 1) + ' из ' + tasks.length }));
      head.appendChild(el('span', { class: 'muted', text: '≈ ' + session.minutes + ' мин всего · верно: ' + run.correct }));
      bar.innerHTML = '';
      bar.appendChild(App.progressBar(Math.round(run.i / tasks.length * 100)));
      var ex = tasks[run.i], last = run.i === tasks.length - 1;
      Exercises.render(box, ex, {
        nextLabel: last ? 'Показать итог' : 'Дальше →',
        onResult: function (res) {
          if (res.correct) run.correct++;
          var t = run.byTopic[ex.topic] || (run.byTopic[ex.topic] = { ok: 0, total: 0 });
          t.total++;
          if (res.correct) t.ok++;
        },
        onNext: function () {
          if (last) return summary(run, tasks, before);
          run.i++;
          show();
        }
      });
    }
    show();
  }

  function summary(run, tasks, before) {
    stage.innerHTML = '';
    var pct = Math.round(run.correct / tasks.length * 100);
    Store.planDone(Store.dateKey(), 'train');
    var card = el('section', { class: 'card center fade-in result' }, [
      el('div', { class: 'ring big', style: '--p:' + pct }, el('span', { text: pct + '%' })),
      el('h2', { text: 'Тренировка завершена' }),
      el('p', { class: 'muted', text: 'Верно ' + run.correct + ' из ' + tasks.length + '.' })
    ]);
    var list = el('ul', { class: 'topic-list' });
    Object.keys(run.byTopic).forEach(function (tid) {
      var t = run.byTopic[tid], now = Adaptive.topicStatus(tid);
      list.appendChild(el('li', {}, [
        el('span', { text: Adaptive.topic(tid).title + ' — ' + t.ok + '/' + t.total }),
        el('span', { class: 'chip chip-' + now, text: before[tid] === now ? App.statusLabel[now] : App.statusLabel[before[tid]] + ' → ' + App.statusLabel[now] })
      ]));
    });
    card.appendChild(list);
    card.appendChild(el('div', { class: 'cta' }, [
      App.planNext(),
      el('button', { class: 'btn btn-ghost', type: 'button', text: 'Ещё одна тренировка', onclick: showTrainStart }),
      el('a', { class: 'btn btn-ghost', href: 'progress.html', text: 'Мой прогресс' })
    ]));
    stage.appendChild(card);
  }

  // ---------- Экзамен по блоку: смешанные темы, без подсказок ----------
  function showExamStart() {
    stage.innerHTML = '';
    var E = Rules.exam;
    var card = el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Экзамен по блоку' }),
      el('p', { class: 'muted', text: E.tasks + ' задач вперемешку по всем темам блока, часто на новых числах. Подсказок нет. Чтобы сдать, нужно ' + E.passPercent + '% верных. В блоке с Excel последние ' + E.sheetTasks + ' задания — таблицы. Экзамен не закрывает уроки: пересдавать можно сколько угодно.' })
    ]);
    var list = el('ul', { class: 'topic-list' });
    DATA.blocks.forEach(function (b) {
      var s = Adaptive.blockStats(b.id), open = Adaptive.examOpen(b.id), x = Store.exam(b.id);
      list.appendChild(el('li', {}, [
        el('span', {}, [b.title, el('small', { class: 'muted', text: open ? (x.attempts ? '  лучший результат: ' + x.best + '%' : '  ещё не сдавали') : '  сначала пройди все уроки: ' + s.done + ' из ' + s.total })]),
        el('span', { class: 'row-actions' }, [
          x.passed ? el('span', { class: 'chip chip-done', text: '✔ Сдан' }) : null,
          open ? el('button', { class: 'btn btn-accent btn-sm', type: 'button', text: x.attempts ? 'Пересдать' : 'Начать', onclick: function () { runExam(b.id); } }) : null
        ])
      ]));
    });
    card.appendChild(list);
    stage.appendChild(card);
    var auto = App.param('block');
    if (auto && Adaptive.block(auto) && Adaptive.examOpen(auto)) runExam(auto);
  }

  function runExam(blockId) {
    var tasks = Adaptive.buildExam(blockId), block = Adaptive.block(blockId), run = { i: 0, results: [] };
    stage.innerHTML = '';
    var head = el('div', { class: 'task-head' }), bar = el('div', {}), box = el('div', { class: 'ex-box' });
    stage.appendChild(head); stage.appendChild(bar); stage.appendChild(box);

    function show() {
      head.innerHTML = '';
      head.appendChild(el('strong', { text: 'Экзамен «' + block.title + '» · задача ' + (run.i + 1) + ' из ' + tasks.length }));
      head.appendChild(el('span', { class: 'muted', text: 'Верно: ' + run.results.filter(Boolean).length }));
      bar.innerHTML = '';
      bar.appendChild(App.progressBar(Math.round(run.i / tasks.length * 100)));
      var last = run.i === tasks.length - 1;
      var hooks = {
        hints: false,
        nextLabel: last ? 'Показать результат' : 'Дальше →',
        onResult: function (r) { run.results[run.i] = !!r.correct; },
        onNext: function () { if (last) return summary(); run.i++; show(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      };
      if (tasks[run.i].type === 'sheet') SheetUI.mountTask(box, tasks[run.i], hooks); // задание-таблица
      else Exercises.render(box, tasks[run.i], hooks);
    }

    function summary() {
      stage.innerHTML = '';
      var ok = run.results.filter(Boolean).length, pct = Math.round(ok / tasks.length * 100), passed = pct >= Rules.exam.passPercent;
      Store.recordExam(blockId, pct);
      var byTopic = {};
      tasks.forEach(function (e, k) { var t = byTopic[e.topic] || (byTopic[e.topic] = { ok: 0, all: 0 }); t.all++; if (run.results[k]) t.ok++; });
      var card = el('section', { class: 'card center fade-in result' }, [
        el('div', { class: 'ring big', style: '--p:' + pct }, el('span', { text: pct + '%' })),
        el('h2', { text: passed ? 'Экзамен сдан' : 'Пока не сдан' }),
        el('p', { class: 'muted', text: 'Верно ' + ok + ' из ' + tasks.length + ' · нужно ' + Rules.exam.passPercent + '%' })
      ]);
      var list = el('ul', { class: 'topic-list' });
      Object.keys(byTopic).sort(function (a, b) { return byTopic[a].ok / byTopic[a].all - byTopic[b].ok / byTopic[b].all; }).forEach(function (id) {
        var t = Adaptive.topic(id), x = byTopic[id];
        list.appendChild(el('li', {}, [
          el('span', {}, [t.title, el('small', { class: 'muted', text: '  верно ' + x.ok + ' из ' + x.all })]),
          x.ok < x.all ? el('a', { class: 'btn btn-soft btn-sm', href: Adaptive.trainHref(t), text: 'Тренировать' }) : null
        ]));
      });
      card.appendChild(list);
      card.appendChild(el('div', { class: 'cta' }, [
        el('button', { class: 'btn btn-accent', type: 'button', text: 'Пересдать', onclick: function () { runExam(blockId); } }),
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'Другой блок', onclick: showExamStart })
      ]));
      stage.appendChild(card);
    }
    show();
  }

  // ---------- Серия: N задач подряд по выбранной теме логики ----------
  function showSeriesStart() {
    stage.innerHTML = '';
    var n = Rules.logic.seriesLength;
    var card = el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Серия из ' + n + ' задач' }),
      el('p', { class: 'muted', text: 'Выберите тему: подберём ' + n + ' задач подряд (слабые и ещё не решённые чаще), от простых к сложным. В конце — сводка.' })
    ]);
    card.appendChild(solveFirstToggle());
    var list = el('ul', { class: 'topic-list' });
    Adaptive.logicTopics().forEach(function (t) {
      var st = Adaptive.topicStatus(t.id), count = DATA.logic.filter(function (e) { return e.topic === t.id; }).length;
      list.appendChild(el('li', {}, [
        el('span', {}, [t.title, el('small', { class: 'muted', text: '  ' + count + ' задач' })]),
        el('span', { class: 'row-actions' }, [
          el('span', { class: 'chip chip-' + st, text: App.statusLabel[st] }),
          el('button', { class: 'btn btn-accent btn-sm', type: 'button', text: 'Начать', onclick: function () { runSeries(t.id); } })
        ])
      ]));
    });
    card.appendChild(list);
    stage.appendChild(card);
    var auto = App.param('topic');
    if (auto && Adaptive.topic(auto) && Adaptive.topic(auto).kind === 'logic') runSeries(auto);
  }

  function runSeries(topicId) {
    var tasks = Adaptive.buildSeries(topicId, Rules.logic.seriesLength);
    stage.innerHTML = '';
    if (!tasks.length) {
      stage.appendChild(el('div', { class: 'card center' }, [el('p', { text: 'В этой теме пока нет задач.' }),
        el('button', { class: 'btn btn-primary', type: 'button', text: 'Назад', onclick: showSeriesStart })]));
      return;
    }
    var topic = Adaptive.topic(topicId), before = Adaptive.topicStatus(topicId);
    var run = { i: 0, results: [], hints: 0 };
    var head = el('div', { class: 'task-head' }), bar = el('div', {}), box = el('div', { class: 'ex-box' });
    stage.appendChild(head); stage.appendChild(bar); stage.appendChild(box);

    function show() {
      head.innerHTML = '';
      head.appendChild(el('strong', { text: topic.title + ' · задача ' + (run.i + 1) + ' из ' + tasks.length }));
      head.appendChild(el('span', { class: 'muted', text: 'Верно: ' + run.results.filter(Boolean).length }));
      bar.innerHTML = '';
      bar.appendChild(App.progressBar(Math.round(run.i / tasks.length * 100)));
      var last = run.i === tasks.length - 1;
      Exercises.render(box, tasks[run.i], {
        hints: true,
        nextLabel: last ? 'Показать сводку' : 'Дальше →',
        onResult: function (r) { run.results[run.i] = !!r.correct; run.hints += r.hintsUsed || 0; },
        onNext: function () { if (last) return summary(); run.i++; show(); }
      });
    }
    function summary() {
      stage.innerHTML = '';
      var ok = run.results.filter(Boolean).length, pct = Math.round(ok / tasks.length * 100), after = Adaptive.topicStatus(topicId);
      var card = el('section', { class: 'card center fade-in result' }, [
        el('div', { class: 'ring big', style: '--p:' + pct }, el('span', { text: pct + '%' })),
        el('h2', { text: 'Серия завершена' }),
        el('p', { class: 'muted', text: 'Верно ' + ok + ' из ' + tasks.length + ' · подсказок использовано: ' + run.hints }),
        el('p', {}, [el('span', { class: 'chip chip-' + after, text: before === after ? 'Тема: ' + App.statusLabel[after] : 'Тема: ' + App.statusLabel[before] + ' → ' + App.statusLabel[after] })])
      ]);
      var rev = el('ul', { class: 'review' });
      tasks.forEach(function (e, k) {
        rev.appendChild(el('li', { class: run.results[k] ? 'ok' : 'bad' }, [el('span', { text: run.results[k] ? '✔' : '✘' }), el('span', { text: e.question })]));
      });
      card.appendChild(rev);
      card.appendChild(el('div', { class: 'cta' }, [
        el('button', { class: 'btn btn-accent', type: 'button', text: 'Ещё серия по этой теме', onclick: function () { runSeries(topicId); } }),
        el('button', { class: 'btn btn-ghost', type: 'button', text: 'Другая тема', onclick: showSeriesStart })
      ]));
      stage.appendChild(card);
    }
    show();
  }

  // ---------- логика дня ----------
  function showLogic() {
    stage.innerHTML = '';
    var key = Store.dateKey();
    var ex = Adaptive.pickLogicDaily(key);
    var intro = el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Логика дня' }),
      el('p', { class: 'muted', text: 'Одна задача в день: ряды, силлогизмы или поиск ошибки в рассуждении. Перед ответом можно взять две подсказки — по одной.' })
    ]);
    stage.appendChild(intro);
    if (!ex) { intro.appendChild(el('p', { text: 'Задач на логику пока нет.' })); return; }

    var rec = Store.logicDaily(key);
    if (rec && rec.done) {
      stage.appendChild(el('section', { class: 'card center fade-in' }, [
        el('h3', { text: rec.correct ? '✔ Сегодняшняя задача решена' : '✘ Сегодня не получилось — но разбор запомнился' }),
        el('p', { class: 'muted', text: 'Подсказок использовано: ' + (rec.hints || 0) + '. Возвращайся завтра за новой задачей.' })
      ]));
      return;
    }
    var box = el('div', { class: 'ex-box' });
    stage.appendChild(box);
    Exercises.render(box, ex, {
      hints: true,
      onResult: function (res) {
        Store.setLogicDaily(key, { done: true, correct: res.correct, hints: res.hintsUsed });
      },
      onNext: function () { showLogic(); },
      nextLabel: 'Готово'
    });
  }
});
