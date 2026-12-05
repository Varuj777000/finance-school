/* Excel-тренажёр: сетка с движком формул (Sheet), задания с автопроверкой по результату. */
App.init('excel', function (root) {
  var el = App.el, S = Sheet;
  var lessonParam = App.param('lesson'), taskParam = App.param('task'), topicParam = App.param('topic'), variantParam = App.param('variant');
  var stage = el('div', { class: 'excel-stage' });
  root.appendChild(el('h1', { class: 'page-title', text: 'Excel-тренажёр' }));
  root.appendChild(stage);


  function sheetLessons() { return DATA.lessons.filter(function (l) { return Adaptive.isSheetLesson(l.id); }); }
  function short(q) { return q.length > 90 ? q.slice(0, 87) + '…' : q; }

  var mountTask = SheetUI.mountTask; // сетка и карточка задания — в js/sheet-ui.js

  // =====================================================================
  //  Экраны
  // =====================================================================
  function crumbs(label) {
    return el('div', { class: 'crumbs' }, [el('a', { href: 'excel.html', text: '← Все задания' }), label ? el('span', { text: label }) : null]);
  }

  function notice(title, text) {
    stage.innerHTML = '';
    stage.appendChild(el('div', { class: 'card center fade-in' }, [el('h2', { text: title }), el('p', { class: 'muted', text: text }),
      el('a', { class: 'btn btn-primary', href: 'excel.html', text: 'К списку заданий' })]));
  }

  function showList() {
    stage.innerHTML = '';
    var lessons = sheetLessons();
    stage.appendChild(el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Мини-Excel с автопроверкой' }),
      el('p', { class: 'muted', text: 'Решай задания в настоящей таблице: формулы, ссылки, протягивание, финансовые функции. Проверяется результат в целевых ячейках — но только если там формула, а не готовое число. Свою таблицу можно скачать в CSV и открыть в Excel.' })
    ]));

    // рекомендация: задание с наибольшим адаптивным весом среди доступных
    var open = lessons.filter(function (l) { return Adaptive.lessonUnlocked(l.id); });
    var pool = [];
    open.forEach(function (l) { pool = pool.concat(Adaptive.exercisesOfLesson(l.id)); });
    if (topicParam) {
      var inTopic = pool.filter(function (t) { return t.topic === topicParam; });
      if (inTopic.length) pool = inTopic;
    }
    if (pool.length) {
      var best = pool.slice().sort(function (a, b) { return Adaptive.exerciseWeight(b) - Adaptive.exerciseWeight(a); })[0];
      var st = Adaptive.topicStatus(best.topic), bestVariant = Adaptive.isKnown(best) && Adaptive.hasGenerators(best.topic);
      stage.appendChild(el('section', { class: 'card fade-in recommend' }, [
        el('h3', { text: 'Рекомендуем сейчас' }),
        el('p', { text: bestVariant ? 'Задания этой темы уже решены. Закрепи приём на новых числах.' : short(best.question) }),
        el('p', {}, [el('span', { class: 'chip chip-topic', text: Adaptive.topic(best.topic).title }), ' ', el('span', { class: 'chip chip-' + st, text: App.statusLabel[st] })]),
        el('a', { class: 'btn btn-accent', href: bestVariant ? 'excel.html?variant=' + best.topic : 'excel.html?task=' + best.id, text: bestVariant ? 'Решать новый вариант' : 'Решать' })
      ]));
    }

    lessons.forEach(function (l) {
      var unlocked = Adaptive.lessonUnlocked(l.id), done = Store.lesson(l.id), tasks = Adaptive.exercisesOfLesson(l.id), st = Adaptive.topicStatus(l.topic);
      var card = el('section', { class: 'card fade-in' + (unlocked ? '' : ' locked-card') }, [
        el('div', { class: 'block-head' }, [
          el('h3', { text: l.title }),
          el('span', { class: 'chip chip-' + st, text: App.statusLabel[st] }),
          done.done ? el('span', { class: 'chip chip-done', text: '✔ пройден · ' + done.best + '%' }) : null
        ])
      ]);
      if (!unlocked) {
        card.appendChild(el('p', { class: 'lock-note', text: '🔒 Откроется после предыдущего уровня (и блока «База»).' }));
      } else {
        card.appendChild(el('div', { class: 'cta left' }, [
          el('a', { class: 'btn btn-ghost btn-sm', href: 'lesson.html?id=' + l.id, text: 'Теория' }),
          el('a', { class: 'btn btn-accent btn-sm', href: 'excel.html?lesson=' + l.id, text: 'Пройти уровень (' + tasks.length + ')' }),
          Adaptive.hasGenerators(l.topic) ? el('a', { class: 'btn btn-soft btn-sm', href: 'excel.html?variant=' + l.topic, text: '🔄 Новый вариант' }) : null
        ]));
        card.appendChild(el('ol', { class: 'task-list' }, tasks.map(function (t) {
          var ex = Store.exercise(t.id);
          var mark = ex.last === 1 ? '✔' : (ex.last === 0 ? '✘' : '○');
          return el('li', {}, el('a', { href: 'excel.html?task=' + t.id }, [el('span', { class: 'mark ' + (ex.last === 1 ? 'ok' : (ex.last === 0 ? 'bad' : '')), text: mark }), el('span', { text: short(t.question) })]));
        })));
      }
      stage.appendChild(card);
    });
  }

  // Новый вариант темы; кнопка «Ещё вариант» собирает следующий
  function runVariant(topicId) {
    var topic = Adaptive.topic(topicId);
    if (!topic || topic.tool !== 'excel' || !Adaptive.hasGenerators(topicId)) return notice('Вариант не найден', 'Проверь ссылку или вернись к списку.');
    if (!Adaptive.lessonUnlocked(topic.lessonId)) return notice('Задание пока закрыто', 'Сначала пройди предыдущие уровни.');
    stage.innerHTML = '';
    stage.appendChild(crumbs(topic.title));
    var box = el('div', { class: 'ex-box' });
    stage.appendChild(box);
    mountTask(box, Adaptive.generate(topicId), { nextLabel: 'Ещё вариант →', onNext: function () { runVariant(topicId); window.scrollTo({ top: 0, behavior: 'smooth' }); } });
  }

  function runSingle(id) {
    var found = id.indexOf('gen-') === 0 ? Adaptive.findTemplate(id.slice(4)) : null; // запись из тетради ошибок — новый вариант того же шаблона
    var task = found ? Adaptive.makeFromTemplate(found.topicId, found.tpl) : Adaptive.exercise(id);
    if (!task || task.type !== 'sheet') return notice('Задание не найдено', 'Проверь ссылку или вернись к списку.');
    if (!Adaptive.lessonUnlocked(task.lessonId)) return notice('Задание пока закрыто', 'Сначала пройди предыдущие уровни.');
    stage.innerHTML = '';
    stage.appendChild(crumbs(Adaptive.lesson(task.lessonId).title));
    var box = el('div', { class: 'ex-box' });
    stage.appendChild(box);
    mountTask(box, task, { nextLabel: 'К списку заданий', onNext: function () { location.href = 'excel.html'; } });
  }

  function runLesson(id) {
    var lesson = Adaptive.lesson(id);
    if (!lesson || !Adaptive.isSheetLesson(id)) return notice('Уровень не найден', 'Проверь ссылку или вернись к списку.');
    if (!Adaptive.lessonUnlocked(id)) return notice('Уровень пока закрыт', 'Сначала пройди предыдущий уровень.');
    var tasks = Adaptive.exercisesOfLesson(id), run = { i: 0, correct: 0, results: [] };
    stage.innerHTML = '';
    var head = el('div', { class: 'task-head' }), dots = el('div', { class: 'dots', 'aria-hidden': 'true' }), box = el('div', { class: 'ex-box' });
    stage.appendChild(crumbs(lesson.title));
    stage.appendChild(head); stage.appendChild(dots); stage.appendChild(box);

    function drawDots() {
      dots.innerHTML = '';
      tasks.forEach(function (t, k) {
        var r = run.results[k];
        dots.appendChild(el('span', { class: r === undefined ? (k === run.i ? 'cur' : '') : (r ? 'ok' : 'bad') }));
      });
    }
    function show() {
      head.innerHTML = '';
      head.appendChild(el('strong', { text: 'Задание ' + (run.i + 1) + ' из ' + tasks.length }));
      head.appendChild(el('span', { class: 'muted', text: 'Верно: ' + run.correct }));
      drawDots();
      var last = run.i === tasks.length - 1;
      mountTask(box, tasks[run.i], {
        nextLabel: last ? 'Завершить уровень' : 'Дальше →',
        onResult: function (res) { run.results[run.i] = res.correct; if (res.correct) run.correct++; drawDots(); },
        onNext: function () { if (last) return finishRun(); run.i++; show(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      });
    }
    function finishRun() {
      var pct = Math.round(run.correct / tasks.length * 100), passed = pct >= Rules.lessonPassPercent;
      Store.completeLesson(id, pct, passed);
      stage.innerHTML = '';
      stage.appendChild(crumbs(lesson.title));
      var next = Adaptive.nextLesson(id), actions = [];
      if (passed) actions.push(App.planNext());
      if (passed && next) actions.push(el('a', { class: 'btn btn-soft', href: 'lesson.html?id=' + next.id, text: 'Следующий уровень →' }));
      if (!passed) {
        actions.push(el('a', { class: 'btn btn-accent', href: 'excel.html?lesson=' + id, text: 'Попробовать ещё раз' }));
        actions.push(el('a', { class: 'btn btn-ghost', href: 'lesson.html?id=' + id, text: 'Перечитать теорию' }));
      }
      actions.push(el('a', { class: 'btn ' + (passed ? 'btn-ghost' : 'btn-soft'), href: 'excel.html', text: 'К списку' }));
      stage.appendChild(el('div', { class: 'card center fade-in result' }, [
        el('div', { class: 'ring big', style: '--p:' + pct }, el('span', { text: pct + '%' })),
        el('h2', { text: passed ? 'Уровень пройден!' : 'Почти получилось' }),
        el('p', { class: 'muted', text: 'Верно ' + run.correct + ' из ' + tasks.length + '. ' + (passed ? 'Слабые темы будут попадаться в рекомендациях чаще.' : 'Нужно минимум ' + Rules.lessonPassPercent + '%.') }),
        el('div', { class: 'cta' }, actions)
      ]));
    }
    show();
  }

  if (lessonParam) runLesson(lessonParam); else if (taskParam) runSingle(taskParam); else if (variantParam) runVariant(variantParam); else showList();
});
