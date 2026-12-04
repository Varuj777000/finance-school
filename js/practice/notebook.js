/* Практика, режим «Тетрадь ошибок». Регистрируется в Practice.modes.notebook (общая часть — page-practice.js). */
(function () {
  var Practice = window.Practice = window.Practice || { modes: {} };
  Practice.modes.notebook = function (root, params) {
  var el = App.el, stage = Practice.stage;
  showNotebook();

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
  };
})();
