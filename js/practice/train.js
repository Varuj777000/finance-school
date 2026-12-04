/* Практика, режим «Тренировка». Регистрируется в Practice.modes.train (общая часть — page-practice.js). */
(function () {
  var Practice = window.Practice = window.Practice || { modes: {} };
  Practice.modes.train = function (root, params) {
  var el = App.el, stage = Practice.stage; var focusTopic = params.topic, solveFirstToggle = Practice.solveFirstToggle;
  showTrainStart();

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
  };
})();
