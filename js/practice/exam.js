/* Практика, режим «Экзамен». Регистрируется в Practice.modes.exam (общая часть — page-practice.js). */
(function () {
  var Practice = window.Practice = window.Practice || { modes: {} };
  Practice.modes.exam = function (root, params) {
  var el = App.el, stage = Practice.stage;
  showExamStart();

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
  };
})();
