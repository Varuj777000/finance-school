/* Практика, режим «Диагностика». Регистрируется в Practice.modes.placement (общая часть — page-practice.js).
   Ответы не пишутся в статистику и тетрадь (record: false), подсказок нет. */
(function () {
  var Practice = window.Practice = window.Practice || { modes: {} };
  Practice.modes.placement = function (root, params) {
  var el = App.el, stage = Practice.stage;
  showStart();

  function showStart() {
    stage.innerHTML = '';
    var P = Rules.placement, n = Adaptive.placementLessons().length * P.tasksPerLesson;
    var card = el('section', { class: 'card fade-in' }, [
      el('h2', { text: 'Входная диагностика' }),
      el('p', { class: 'muted', text: 'Около ' + n + ' коротких задач по урокам блоков «База» и «Деньги» (≈10 минут). Если уже знаешь тему — отметим урок пройденным и откроем следующий. Подсказок нет, можно отвечать «Не знаю». Ответы не попадают в статистику и тетрадь ошибок.' })
    ]);
    var prev = Store.placement();
    if (prev) card.appendChild(el('p', { class: 'muted small', text: 'Ты уже проходил диагностику (' + prev.date + '), отмечено уроков: ' + prev.known.length + '. Повторная отметит только ещё не пройденные уроки.' }));
    card.appendChild(el('button', { class: 'btn btn-accent btn-lg', type: 'button', text: 'Начать диагностику', onclick: run }));
    stage.appendChild(card);
  }

  function run() {
    var tasks = Adaptive.buildPlacement(), i = 0, results = [];
    stage.innerHTML = '';
    var head = el('div', { class: 'task-head' }), bar = el('div', {}), box = el('div', { class: 'ex-box' });
    stage.appendChild(head); stage.appendChild(bar); stage.appendChild(box);
    function show() {
      var last = i === tasks.length - 1, ex = tasks[i], l = Adaptive.lesson(ex.lessonId);
      head.innerHTML = '';
      head.appendChild(el('strong', { text: 'Диагностика · задача ' + (i + 1) + ' из ' + tasks.length }));
      head.appendChild(el('span', { class: 'muted', text: l ? l.title : '' }));
      bar.innerHTML = '';
      bar.appendChild(App.progressBar(Math.round(i / tasks.length * 100)));
      Exercises.render(box, ex, {
        hints: false, record: false,
        nextLabel: last ? 'Показать итог' : 'Дальше →',
        onResult: function (r) { results[i] = { lessonId: ex.lessonId, correct: !!r.correct }; },
        onNext: function () { if (last) return summary(); i++; show(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
      });
    }
    function summary() {
      stage.innerHTML = '';
      var known = Adaptive.placementKnown(results), checks = {};
      var card = el('section', { class: 'card fade-in' }, [
        el('h2', { text: 'Итог диагностики' }),
        el('p', { class: 'muted', text: known.length ? 'Эти уроки ты, похоже, уже знаешь (все задачи верно). Сними галочки, если хочешь пройти урок сам. Отметка действует подряд с начала модуля: нельзя перепрыгнуть непройденный урок.' : 'Пока ни один урок не набрал полный балл — начни с первого урока, это нормально.' })
      ]);
      var list = el('ul', { class: 'topic-list' });
      Adaptive.placementLessons().forEach(function (l) {
        var done = Store.lesson(l.id).done, rs = results.filter(function (r) { return r.lessonId === l.id; });
        var ok = rs.filter(function (r) { return r.correct; }).length;
        var cb = el('input', { type: 'checkbox' });
        cb.checked = !done && known.indexOf(l.id) >= 0;
        cb.disabled = done;
        checks[l.id] = cb;
        list.appendChild(el('li', {}, [
          el('label', {}, [cb, ' ' + l.title]),
          el('small', { class: 'muted', text: done ? 'уже пройден' : 'верно ' + ok + ' из ' + rs.length })
        ]));
      });
      card.appendChild(list);
      var cta = el('div', { class: 'cta' });
      card.appendChild(cta);
      cta.appendChild(el('button', { class: 'btn btn-accent', type: 'button', text: 'Отметить выбранные как пройденные', onclick: function () {
        var ids = Object.keys(checks).filter(function (id) { return checks[id].checked && !checks[id].disabled; });
        var marked = Adaptive.applyPlacement(ids);
        stage.innerHTML = '';
        stage.appendChild(el('section', { class: 'card center fade-in result' }, [
          el('h2', { text: marked.length ? 'Отмечено уроков: ' + marked.length : 'Ничего не отмечено' }),
          el('p', { class: 'muted', text: marked.length < ids.length ? 'Часть уроков осталась: их нельзя отметить, пока не пройден предыдущий урок модуля или не открыт блок.' : 'Дальше — по плану.' }),
          el('div', { class: 'cta' }, [el('a', { class: 'btn btn-accent', href: 'index.html', text: 'На главную' })])
        ]));
      } }));
      cta.appendChild(el('button', { class: 'btn btn-ghost', type: 'button', text: 'Не отмечать', onclick: showStart }));
      stage.appendChild(card);
    }
    show();
  }
  };
})();
