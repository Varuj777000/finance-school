/* Урок: теория → задачи → итог. */
App.init('lesson', function (root) {
  var el = App.el;
  var id = App.param('id');
  var lesson = Adaptive.lesson(id);

  function message(title, text) {
    root.appendChild(el('div', { class: 'card center fade-in' }, [
      el('h2', { text: title }), el('p', { class: 'muted', text: text }),
      el('a', { class: 'btn btn-primary', href: 'index.html', text: 'К маршруту' })
    ]));
  }

  if (!lesson) return message('Урок не найден', 'Проверь ссылку или вернись к маршруту.');
  if (!Adaptive.lessonUnlocked(id)) return message('Урок пока закрыт', 'Сначала пройди предыдущий урок.');

  var exercises = Adaptive.exercisesOfLesson(id);
  var topic = Adaptive.topic(lesson.topic);
  var stage = el('div', { class: 'lesson-stage' });
  root.appendChild(stage);

  function crumbs(extra) {
    return el('div', { class: 'crumbs' }, [el('a', { href: 'index.html', text: '← Маршрут' }), extra ? el('span', { text: extra }) : null]);
  }

  // ---------- «Проверь себя» после раздела (ничего не записывается) ----------
  var KEYS = ['А', 'Б', 'В'];
  function selfCheck(c) {
    var box = el('div', { class: 'selfcheck' });
    var live = el('div', { class: 'selfcheck-res', role: 'status', 'aria-live': 'polite' });
    var btns = c.o.map(function (text, i) {
      var b = el('button', { class: 'opt', type: 'button', 'aria-pressed': 'false' }, [el('span', { class: 'opt-key', text: KEYS[i] }), el('span', { text: text })]);
      b.onclick = function () {
        var good = i === c.a;
        btns.forEach(function (x) { x.classList.remove('correct', 'wrong'); x.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        b.classList.add(good ? 'correct' : 'wrong');
        live.className = 'selfcheck-res ' + (good ? 'ok' : 'bad');
        live.textContent = (good ? 'Верно. ' : 'Пока не так. ') + c.why;
      };
      return b;
    });
    box.appendChild(el('h3', { text: '🤔 Проверь себя' }));
    box.appendChild(el('p', { class: 'selfcheck-q', text: c.q }));
    box.appendChild(el('div', { class: 'opts' }, btns));
    box.appendChild(live);
    return box;
  }

  // ---------- теория ----------
  function showTheory() {
    stage.innerHTML = '';
    var st = Store.lesson(id);
    var crumb = crumbs(topic ? topic.title : '');
    crumb.appendChild(el('a', { class: 'crumb-glossary', href: 'glossary.html', text: '📖 Словарь →' }));
    stage.appendChild(crumb);
    stage.appendChild(el('h1', { class: 'lesson-title', text: lesson.title }));
    stage.appendChild(el('p', { class: 'lead', text: lesson.lead }));
    stage.appendChild(el('button', { type: 'button', class: 'btn btn-ghost btn-sm print-btn', text: '🖨 Распечатать конспект', onclick: function () { window.print(); } }));
    if (st.done) stage.appendChild(el('p', { class: 'chip chip-done', text: '✔ Пройден · лучший результат ' + st.best + '%' }));

    lesson.sections.forEach(function (s, i) {
      var card = el('section', { class: 'card theory fade-in', style: 'animation-delay:' + (i * 70) + 'ms' }, [
        el('h2', { text: (i + 1) + '. ' + s.title }),
        s.html ? el('div', { class: 'prose', html: s.html }) : null
      ]);
      if (s.calc) card.appendChild(window.Calculators ? Calculators.render(s.calc) : el('p', { class: 'error', text: 'Калькулятор не загружен.' }));
      var exampleBox = null;
      if (s.example) { exampleBox = el('div', { class: 'example' }, [el('b', { text: 'Пример из жизни. ' }), el('span', { html: s.example })]); card.appendChild(exampleBox); }
      // термины словаря: первое вхождение каждого в разделе — кнопка с определением
      if (window.Glossary) Glossary.mark([card.querySelector('.prose'), exampleBox]);
      if (s.check) card.appendChild(selfCheck(s.check));
      stage.appendChild(card);
    });
    if (window.Glossary) Glossary.attach(stage, id);

    var sheetLesson = Adaptive.isSheetLesson(id);
    stage.appendChild(el('div', { class: 'cta' }, [
      sheetLesson
        ? el('a', { class: 'btn btn-accent btn-lg', href: 'excel.html?lesson=' + id, text: 'К заданиям в таблице (' + exercises.length + ') →' })
        : el('button', { class: 'btn btn-accent btn-lg', type: 'button', text: 'К задачам (' + exercises.length + ') →', onclick: startTasks })
    ]));
  }

  // ---------- задачи ----------
  function startTasks() {
    var run = { i: 0, correct: 0, results: [] };
    stage.innerHTML = '';
    var head = el('div', { class: 'task-head' });
    var dots = el('div', { class: 'dots', 'aria-hidden': 'true' });
    var box = el('div', { class: 'ex-box' });
    stage.appendChild(crumbs(lesson.title));
    stage.appendChild(head);
    stage.appendChild(dots);
    stage.appendChild(box);

    function drawDots() {
      dots.innerHTML = '';
      exercises.forEach(function (e, k) {
        var r = run.results[k];
        dots.appendChild(el('span', { class: r === undefined ? (k === run.i ? 'cur' : '') : (r ? 'ok' : 'bad') }));
      });
    }

    function show() {
      head.innerHTML = '';
      head.appendChild(el('strong', { text: 'Задача ' + (run.i + 1) + ' из ' + exercises.length }));
      head.appendChild(el('span', { class: 'muted', text: 'Верно: ' + String(run.correct).replace('.', ',') }));
      drawDots();
      var last = run.i === exercises.length - 1;
      Exercises.render(box, exercises[run.i], {
        nextLabel: last ? 'Завершить урок' : 'Дальше →',
        onResult: function (res) {
          run.results[run.i] = res.correct;
          if (res.correct) run.correct += res.hintsUsed ? Rules.hints.lessonCredit : 1; // с подсказкой — частичный зачёт
          drawDots();
        },
        onNext: function () {
          if (last) return finish(run);
          run.i++;
          show();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    }
    show();
  }

  // ---------- итог ----------
  function finish(run) {
    var pct = Math.round(run.correct / exercises.length * 100);
    var passed = pct >= Rules.lessonPassPercent;
    Store.completeLesson(id, pct, passed);

    stage.innerHTML = '';
    stage.appendChild(crumbs(lesson.title));
    var next = Adaptive.nextLesson(id);
    var actions = [];
    if (passed) actions.push(App.planNext());
    if (passed && next) actions.push(el('a', { class: 'btn btn-soft', href: 'lesson.html?id=' + next.id, text: 'Следующий урок →' }));
    if (!passed) {
      actions.push(el('button', { class: 'btn btn-accent', type: 'button', text: 'Попробовать ещё раз', onclick: startTasks }));
      actions.push(el('button', { class: 'btn btn-ghost', type: 'button', text: 'Перечитать теорию', onclick: showTheory }));
    }
    actions.push(el('a', { class: 'btn ' + (passed ? 'btn-ghost' : 'btn-soft'), href: 'index.html', text: 'К маршруту' }));

    stage.appendChild(el('div', { class: 'card center fade-in result' }, [
      el('div', { class: 'ring big', style: '--p:' + pct }, el('span', { text: pct + '%' })),
      el('h2', { text: passed ? 'Урок пройден!' : 'Почти получилось' }),
      el('p', { class: 'muted', text: 'Верно ' + String(run.correct).replace('.', ',') + ' из ' + exercises.length + '. ' +
        (passed ? 'Ошибки пригодятся: слабые темы попадут в тренировку чаще.'
                : 'Чтобы пройти урок, нужно минимум ' + Rules.lessonPassPercent + '%. Перечитай теорию и попробуй снова.') }),
      el('div', { class: 'cta' }, actions)
    ]));

    var review = el('ul', { class: 'review' });
    exercises.forEach(function (e, k) {
      review.appendChild(el('li', { class: run.results[k] ? 'ok' : 'bad' }, [el('span', { text: run.results[k] ? '✔' : '✘' }), el('span', { text: e.question })]));
    });
    stage.appendChild(el('section', { class: 'card' }, [el('h3', { text: 'Как прошли задачи' }), review]));
  }

  showTheory();
});
