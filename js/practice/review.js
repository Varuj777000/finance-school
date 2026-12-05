/* Практика, режим «Повторение». Регистрируется в Practice.modes.review (общая часть — page-practice.js). */
(function () {
  var Practice = window.Practice = window.Practice || { modes: {} };
  Practice.modes.review = function (root, params) {
  var el = App.el, stage = Practice.stage; var inDays = Practice.inDays;
  showReview();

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
  };
})();
