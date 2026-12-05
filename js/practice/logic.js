/* Практика, режим «Логика дня». Регистрируется в Practice.modes.logic (общая часть — page-practice.js). */
(function () {
  var Practice = window.Practice = window.Practice || { modes: {} };
  Practice.modes.logic = function (root, params) {
  var el = App.el, stage = Practice.stage;
  showLogic();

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
  };
})();
