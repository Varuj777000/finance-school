/* Практика, режим «Серия». Регистрируется в Practice.modes.series (общая часть — page-practice.js). */
(function () {
  var Practice = window.Practice = window.Practice || { modes: {} };
  Practice.modes.series = function (root, params) {
  var el = App.el, stage = Practice.stage; var solveFirstToggle = Practice.solveFirstToggle;
  showSeriesStart();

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
  };
})();
