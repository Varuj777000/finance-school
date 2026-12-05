/* Практика: общая часть (шапка, вкладки, выбор режима, общие помощники).
   Сами режимы лежат в js/practice/<режим>.js и регистрируются в Practice.modes.<имя> = function (root, params). */
var Practice = window.Practice = window.Practice || { modes: {} };

// Общие помощники режимов
Practice.inDays = function (n) { return n <= 0 ? 'сегодня' : (n === 1 ? 'завтра' : 'через ' + n + ' ' + App.dayWord(n)); };

// Переключатель «Сначала сам» (сохраняется в настройках)
Practice.solveFirstToggle = function () {
  var el = App.el;
  var input = el('input', { type: 'checkbox', id: 'solve-first' });
  input.checked = !!Store.settings().solveFirst;
  input.addEventListener('change', function () { Store.setSetting('solveFirst', input.checked); });
  return el('label', { class: 'toggle', for: 'solve-first', title: 'В задачах с выбором варианты скрыты, пока не нажмёшь «Показать варианты»' }, [
    input, el('span', { text: 'Режим «сначала сам»: варианты ответа скрыты, пока не решишь' })
  ]);
};

App.init('practice', function (root) {
  var el = App.el;
  var modeParam = App.param('mode');
  var mode = modeParam === 'logic' ? 'logic' : (modeParam === 'series' ? 'series' : (modeParam === 'notebook' ? 'notebook' : (modeParam === 'review' ? 'review' : (modeParam === 'exam' ? 'exam' : (modeParam === 'placement' ? 'placement' : 'train')))));
  var focusTopic = App.param('topic');
  var nbCount = Store.notebook().length, dueCount = Adaptive.dueTopics().length;

  var tabs = el('div', { class: 'tabs', role: 'tablist' }, [
    el('a', { class: 'tab' + (mode === 'train' ? ' active' : ''), href: 'practice.html', role: 'tab', text: 'Тренировка' }),
    el('a', { class: 'tab' + (mode === 'logic' ? ' active' : ''), href: 'practice.html?mode=logic', role: 'tab', text: 'Логика' }),
    el('a', { class: 'tab' + (mode === 'series' ? ' active' : ''), href: 'practice.html?mode=series', role: 'tab', text: 'Серия' }),
    el('a', { class: 'tab' + (mode === 'review' ? ' active' : ''), href: 'practice.html?mode=review', role: 'tab', text: dueCount ? 'Повторение (' + dueCount + ')' : 'Повторение' }),
    el('a', { class: 'tab' + (mode === 'notebook' ? ' active' : ''), href: 'practice.html?mode=notebook', role: 'tab', text: nbCount ? 'Ошибки (' + nbCount + ')' : 'Ошибки' }),
    el('a', { class: 'tab' + (mode === 'exam' ? ' active' : ''), href: 'practice.html?mode=exam', role: 'tab', text: 'Экзамен' }),
    el('a', { class: 'tab' + (mode === 'placement' ? ' active' : ''), href: 'practice.html?mode=placement', role: 'tab', text: 'Диагностика' })
  ]);
  var stage = el('div', { class: 'practice-stage' });
  root.appendChild(el('h1', { class: 'page-title', text: 'Практика' }));
  root.appendChild(tabs);
  root.appendChild(stage);

  Practice.stage = stage;
  Practice.modes[mode](root, { topic: focusTopic });
});
