/* Проверка данных. Любая проблема → красный баннер вверху страницы. */
(function () {
  var V = {};

  function dupes(list, label, problems) {
    var seen = {};
    (list || []).forEach(function (x) {
      if (!x || !x.id) { problems.push(label + ': запись без id.'); return; }
      if (seen[x.id]) problems.push(label + ': повторяется id «' + x.id + '».');
      seen[x.id] = true;
    });
  }

  function has(list, id) {
    return (list || []).some(function (x) { return x.id === id; });
  }

  // Задание-таблица: адреса в пределах сетки, эталон парсится и проходит собственную проверку
  function checkSheetTask(ex, p) {
    if (typeof window.Sheet === 'undefined') return p('движок таблицы (js/sheet-engine.js) не загружен.');
    var S = window.Sheet, R = Rules.sheet, okAddr = function (a) { var q = S.parseAddr(a); return q && q.col >= 1 && q.row >= 1 && q.col <= R.cols && q.row <= R.rows; };
    if (!ex.sheet || typeof ex.sheet.cells !== 'object') return p('нет стартовой таблицы (sheet.cells).');
    var bad = false;
    Object.keys(ex.sheet.cells).concat(Object.keys(ex.sheet.fmt || {})).forEach(function (a) { if (!okAddr(a)) { p('ячейка «' + a + '» вне сетки ' + R.cols + '×' + R.rows + '.'); bad = true; } });
    if (!ex.expect || !Object.keys(ex.expect).length) { p('не заданы ячейки-цели (expect).'); bad = true; }
    else Object.keys(ex.expect).forEach(function (a) {
      if (!okAddr(a)) { p('цель «' + a + '» вне сетки.'); bad = true; }
      else if (['number', 'string', 'boolean'].indexOf(typeof ex.expect[a]) < 0) { p('ожидаемое значение «' + a + '» должно быть числом, строкой или boolean.'); bad = true; }
      else if (S.isFormula(ex.sheet.cells[a])) { p('цель «' + a + '» уже заполнена формулой в стартовой таблице.'); bad = true; }
    });
    if (!Array.isArray(ex.solutions) || !ex.solutions.length) { p('нет эталонных формул (solutions).'); bad = true; }
    else ex.solutions.forEach(function (s) {
      if (!okAddr(s.at) || (s.to && !okAddr(s.to))) { p('эталон: адрес «' + s.at + (s.to ? ':' + s.to : '') + '» вне сетки.'); bad = true; }
      else if (!S.isFormula(s.formula) || S.tryParse(s.formula).error) { p('эталон «' + s.at + '»: формула «' + s.formula + '» не разбирается' + (S.isFormula(s.formula) ? ': ' + S.tryParse(s.formula).error : '') + '.'); bad = true; }
    });
    (ex.vary || []).forEach(function (rg) { if (!S.parseRange(rg)) { p('vary: диапазон «' + rg + '» некорректен.'); bad = true; } });
    if (ex.tolerance !== undefined && (typeof ex.tolerance !== 'number' || ex.tolerance < 0)) p('tolerance должен быть числом ≥ 0.');
    if (bad) return;
    var res = S.checkTask(ex, S.referenceModel(ex));
    if (!res.ok) p('эталонное решение не проходит собственную проверку: ' + res.reasons.join(' '));
    // готовое число в целях не должно засчитываться
    var cheat = S.buildTaskModel(ex);
    Object.keys(ex.expect).forEach(function (a) { cheat.setRaw(a, ex.expect[a]); });
    if (S.checkTask(ex, cheat).ok) p('вписывание готовых чисел в цели засчитывается — проверка не работает.');
    if (ex.mistake && ex.mistake.cell && !okAddr(ex.mistake.cell)) p('mistake.cell «' + ex.mistake.cell + '» вне сетки.');
  }

  function checkExercise(ex, kind, problems) {
    var p = function (msg) { problems.push('Задача «' + ex.id + '»: ' + msg); };
    if (!has(DATA.topics, ex.topic)) p('тема «' + ex.topic + '» не существует.');
    if (kind === 'exercise') {
      if (!ex.lessonId) p('не указан lessonId.');
      else if (!has(DATA.lessons, ex.lessonId)) p('урок «' + ex.lessonId + '» не существует.');
      else {
        var l = DATA.lessons.filter(function (x) { return x.id === ex.lessonId; })[0];
        if (l.topic !== ex.topic) p('тема «' + ex.topic + '» не совпадает с темой урока «' + l.topic + '».');
      }
    } else {
      var t = DATA.topics.filter(function (x) { return x.id === ex.topic; })[0];
      if (t && t.kind !== 'logic') p('задача логики привязана к теме не из раздела «Логика».');
      if (!Array.isArray(ex.hints) || ex.hints.length !== Rules.logic.hintSteps) {
        p('нужно ровно ' + Rules.logic.hintSteps + ' подсказки (hints).');
      }
    }
    if (!ex.question) p('нет текста вопроса.');
    var maxDiff = ex.type === 'sheet' ? Rules.sheet.levels : 3;
    if (typeof ex.difficulty !== 'number' || ex.difficulty % 1 !== 0 || ex.difficulty < 1 || ex.difficulty > maxDiff) p('difficulty должна быть целым числом от 1 до ' + maxDiff + '.');
    if (ex.type !== 'case') {
      if (!Array.isArray(ex.steps) || !ex.steps.length) p('нет разбора решения (steps).');
      if (!ex.mistake || !ex.mistake.text) p('нет описания частой ошибки (mistake.text).');
    }

    if (ex.type === 'choice') {
      if (!Array.isArray(ex.options) || ex.options.length < 2) p('нужно минимум 2 варианта ответа.');
      else {
        if (typeof ex.answer !== 'number' || ex.answer % 1 !== 0 || ex.answer < 0 || ex.answer >= ex.options.length) {
          p('ответ ' + JSON.stringify(ex.answer) + ' не из вариантов.');
        }
        if (ex.mistake && ex.mistake.option != null) {
          if (ex.mistake.option < 0 || ex.mistake.option >= ex.options.length) p('mistake.option вне вариантов.');
          if (ex.mistake.option === ex.answer) p('частая ошибка совпадает с верным ответом.');
        }
      }
    } else if (ex.type === 'spot') {
      var w = ex.work;
      if (!Array.isArray(w) || w.length < 3 || w.length > 6 || w.some(function (x) { return typeof x !== 'string' || !x.trim(); })) p('work: нужно 3–6 непустых строк решения.');
      else {
        if (typeof ex.answer !== 'number' || ex.answer % 1 !== 0 || ex.answer < 0 || ex.answer >= w.length) p('answer не указывает на строку work.');
        if (ex.mistake && ex.mistake.option != null) {
          if (typeof ex.mistake.option !== 'number' || ex.mistake.option % 1 !== 0 || ex.mistake.option < 0 || ex.mistake.option >= w.length) p('mistake.option вне строк work.');
          else if (ex.mistake.option === ex.answer) p('частая ошибка совпадает с неверной строкой.');
        } else p('для spot нужен mistake.option (строка, которую часто выбирают зря).');
      }
    } else if (ex.type === 'number') {
      if (typeof ex.answer !== 'number' || !isFinite(ex.answer)) p('ответ должен быть числом.');
      if (typeof ex.tolerance !== 'number' || ex.tolerance < 0) p('tolerance должен быть числом ≥ 0.');
      if (ex.mistake && ex.mistake.value != null) {
        var tol = ex.mistake.tolerance != null ? ex.mistake.tolerance : ex.tolerance;
        if (Math.abs(ex.mistake.value - ex.answer) <= tol) p('частая ошибка совпадает с верным ответом.');
      }
    } else if (ex.type === 'case') {
      if (!ex.intro) p('у кейса нет вводной (intro).');
      if (!Array.isArray(ex.parts) || ex.parts.length < Rules.cases.minParts) p('в кейсе должно быть минимум ' + Rules.cases.minParts + ' шага (parts).');
      else ex.parts.forEach(function (_, i) { checkExercise(Adaptive.casePart(ex, i), kind, problems); });
    } else if (ex.type === 'sheet') {
      checkSheetTask(ex, p);
    } else if (ex.type === 'text') {
      if (!Array.isArray(ex.answers) || !ex.answers.length) p('нужен непустой список допустимых ответов (answers).');
    } else {
      p('неизвестный тип «' + ex.type + '».');
    }
  }

  // Тренажёр головоломок: не меньше Rules.logic.minPerTopic задач на тему, внутри темы — от простых к сложным,
  // подсказки различаются, варианты ответа не повторяются
  function checkTrainer(D, problems) {
    var L = Rules.logic, byTopic = {};
    (D.logic || []).forEach(function (e) {
      if (e.id.indexOf(L.orderedPrefix) === 0) (byTopic[e.topic] = byTopic[e.topic] || []).push(e);
      if (Array.isArray(e.hints) && (e.hints.some(function (h) { return typeof h !== 'string' || !h.trim(); }) || e.hints[0] === e.hints[1])) {
        problems.push('Задача «' + e.id + '»: подсказки должны быть непустыми и разными.');
      }
    });
    L.trainerTopics.forEach(function (t) {
      if (!has(D.topics, t)) problems.push('Тема тренажёра «' + t + '» не существует.');
      var list = byTopic[t] || [];
      if (list.length < L.minPerTopic) problems.push('Тема «' + t + '»: задач тренажёра ' + list.length + ', а нужно не меньше ' + L.minPerTopic + '.');
      for (var i = 1; i < list.length; i++) {
        if (list[i].difficulty < list[i - 1].difficulty) { problems.push('Тема «' + t + '»: задача «' + list[i].id + '» проще предыдущей — порядок должен идти от простых к сложным.'); break; }
      }
    });
    (D.exercises || []).concat(D.logic || []).forEach(function (e) {
      if (e.type === 'choice' && Array.isArray(e.options)) {
        var seen = {};
        e.options.forEach(function (o) { var k = String(o).trim().toLowerCase(); if (seen[k]) problems.push('Задача «' + e.id + '»: вариант ответа «' + o + '» повторяется.'); seen[k] = true; });
      }
    });
  }


  // Карта знаний: связи между существующими темами, без петель, дублей и циклов
  function checkMap(D, problems) {
    var links = D.topicLinks || [], ids = {}, seen = {};
    (D.topics || []).forEach(function (t) { ids[t.id] = true; });
    var edges = {};
    links.forEach(function (l, i) {
      var name = 'Карта знаний, связь #' + (i + 1);
      if (!Array.isArray(l) || l.length !== 2) { problems.push(name + ': нужна пара [от, к].'); return; }
      if (!ids[l[0]] || !ids[l[1]]) { problems.push(name + ': тема «' + (!ids[l[0]] ? l[0] : l[1]) + '» не существует.'); return; }
      if (l[0] === l[1]) { problems.push(name + ': тема связана сама с собой («' + l[0] + '»).'); return; }
      if (seen[l.join('>')]) { problems.push(name + ': связь «' + l[0] + ' → ' + l[1] + '» повторяется.'); return; }
      seen[l.join('>')] = true;
    });
    if (problems.some(function (p) { return p.indexOf('Карта знаний') === 0; })) return;
    var g = Adaptive.topicGraph(), state = {};
    (function () {
      function visit(id, path) {
        if (state[id] === 2) return false;
        if (state[id] === 1) { problems.push('Карта знаний: цикл зависимостей — ' + path.slice(path.indexOf(id)).concat(id).join(' → ') + '.'); return true; }
        state[id] = 1;
        for (var i = 0; i < g.unlocks[id].length; i++) if (visit(g.unlocks[id][i], path.concat(id))) return true;
        state[id] = 2;
        return false;
      }
      Object.keys(g.needs).some(function (id) { return visit(id, []); });
    })();
  }

  // Словарь: уникальные id, непустые term/def, существующий урок, формы (термин и синонимы) не повторяются между терминами
  function checkGlossary(D, problems) {
    var list = D.glossary || [], ids = {}, forms = {}, lessons = {};
    (D.lessons || []).forEach(function (l) { lessons[l.id] = true; });
    var norm = function (s) { return String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); };
    var R = Rules.glossary;
    if (list.length < R.minTerms || list.length > R.maxTerms) problems.push('Словарь: терминов ' + list.length + ', а должно быть от ' + R.minTerms + ' до ' + R.maxTerms + '.');
    list.forEach(function (g, i) {
      var name = 'Словарь, термин «' + (g && g.id || '#' + (i + 1)) + '»';
      if (!g || !g.id) { problems.push('Словарь, термин #' + (i + 1) + ': нет id.'); return; }
      if (ids[g.id]) problems.push(name + ': id повторяется.');
      ids[g.id] = true;
      if (!g.term || !String(g.term).trim()) problems.push(name + ': пустой term.');
      if (!g.def || !String(g.def).trim()) problems.push(name + ': пустое определение.');
      if (!lessons[g.lessonId]) problems.push(name + ': урок «' + g.lessonId + '» не существует.');
      if (g.aliases !== undefined && !Array.isArray(g.aliases)) { problems.push(name + ': aliases должен быть массивом.'); return; }
      var own = {};
      [g.term].concat(g.aliases || []).forEach(function (f) {
        var k = norm(f);
        if (!k) { problems.push(name + ': пустой синоним.'); return; }
        if (own[k]) return;
        own[k] = true;
        if (forms[k] && forms[k] !== g.id) problems.push(name + ': «' + f + '» уже есть у термина «' + forms[k] + '».');
        else forms[k] = g.id;
      });
    });
  }

  // Достижения: уникальные id, существующая группа и метрика, целый положительный порог
  function checkAchievements(D, problems) {
    var seen = {}, groups = {};
    (D.achievementGroups || []).forEach(function (g) { groups[g.id] = true; });
    (D.achievements || []).forEach(function (a, i) {
      var name = 'Достижение «' + (a && a.id || '#' + (i + 1)) + '»';
      if (!a || !a.id) { problems.push('Достижение #' + (i + 1) + ': нет id.'); return; }
      if (seen[a.id]) problems.push(name + ': id повторяется.');
      seen[a.id] = true;
      if (!groups[a.group]) problems.push(name + ': группа «' + a.group + '» не описана в DATA.achievementGroups.');
      if (!window.Adaptive || !Adaptive.METRICS || typeof Adaptive.METRICS[a.metric] !== 'function') problems.push(name + ': неизвестная метрика «' + a.metric + '».');
      if (typeof a.target !== 'number' || a.target % 1 !== 0 || a.target < 1) problems.push(name + ': порог (target) должен быть целым числом ≥ 1.');
      if (!a.title || !a.desc || !a.icon) problems.push(name + ': нужны icon, title и desc.');
    });
  }

  // «Мой бюджет»: категории и ориентир заданы корректно
  function checkBudgetRules(problems) {
    var R = Rules.budget, ids = {}, types = { need: 1, want: 1, save: 1 };
    (R.categories || []).forEach(function (c) {
      if (!c.id || ids[c.id]) problems.push('Rules.budget.categories: id «' + c.id + '» пустой или повторяется.');
      ids[c.id] = true;
      if (!c.title) problems.push('Rules.budget.categories: у «' + c.id + '» нет названия.');
      if (!types[c.type]) problems.push('Rules.budget.categories: у «' + c.id + '» неизвестный тип «' + c.type + '» (need / want / save).');
    });
    if (!ids.other) problems.push('Rules.budget.categories: нужна запасная категория с id «other».');
    if (!(R.categories || []).some(function (c) { return c.type === 'save'; })) problems.push('Rules.budget.categories: нужна хотя бы одна категория типа save.');
    var gs = R.guide.need + R.guide.want + R.guide.save;
    if (gs !== 100) problems.push('Rules.budget.guide: сумма ориентира должна быть 100%, сейчас ' + gs + '%.');
  }

  // «Проверка предложения банка»: варианты капитализации и значения по умолчанию заданы корректно
  function checkBankRules(problems) {
    var R = Rules.bank, ids = {};
    (R.capOptions || []).forEach(function (c) {
      if (!c.id || ids[c.id]) problems.push('Rules.bank.capOptions: id «' + c.id + '» пустой или повторяется.');
      ids[c.id] = true;
      if (!c.title) problems.push('Rules.bank.capOptions: у «' + c.id + '» нет названия.');
      if (typeof c.months !== 'number' || c.months < 0 || c.months % 1 !== 0) problems.push('Rules.bank.capOptions: у «' + c.id + '» months — целое число ≥ 0.');
    });
    if (!(R.capOptions || []).some(function (c) { return c.months === 0; })) problems.push('Rules.bank.capOptions: нужен вариант без капитализации (months: 0).');
    var d = R.defaults || {};
    if (!ids[(d.deposit || {}).cap]) problems.push('Rules.bank.defaults.deposit.cap: неизвестная капитализация «' + (d.deposit || {}).cap + '».');
    if (window.Bank) {
      ['deposit', 'loan'].forEach(function (k) {
        var e = Bank.check(k, d[k] || {});
        if (e.length) problems.push('Rules.bank.defaults.' + k + ': ' + e.join(' '));
      });
    }
  }

  V.run = function () {
    var problems = [];
    var D = window.DATA;
    if (!D) return ['Данные (window.DATA) не загружены.'];

    dupes(D.blocks, 'Блоки', problems);
    dupes(D.modules, 'Модули', problems);
    dupes(D.topics, 'Темы', problems);
    dupes(D.lessons, 'Уроки', problems);
    dupes((D.exercises || []).concat(D.logic || []), 'Задачи', problems);

    (D.modules || []).forEach(function (m) {
      if (!has(D.blocks, m.blockId)) problems.push('Модуль «' + m.id + '»: блок «' + m.blockId + '» не существует.');
    });
    (D.topics || []).forEach(function (t) {
      if (t.kind !== 'logic') {
        if (!has(D.blocks, t.blockId)) problems.push('Тема «' + t.id + '»: блок «' + t.blockId + '» не существует.');
        if (!has(D.lessons, t.lessonId)) problems.push('Тема «' + t.id + '»: урок «' + t.lessonId + '» не существует.');
      }
    });
    (D.lessons || []).forEach(function (l) {
      if (!has(D.modules, l.moduleId)) problems.push('Урок «' + l.id + '»: модуль «' + l.moduleId + '» не существует.');
      if (!has(D.topics, l.topic)) problems.push('Урок «' + l.id + '»: тема «' + l.topic + '» не существует.');
      if (!Array.isArray(l.sections) || !l.sections.length) problems.push('Урок «' + l.id + '»: нет теории (sections).');
      (l.sections || []).forEach(function (s) {
        if (s.calc && !(Rules.calculators && Rules.calculators[s.calc])) problems.push('Урок «' + l.id + '»: калькулятор «' + s.calc + '» не описан в Rules.calculators.');
        if (!s.html && !s.calc) problems.push('Урок «' + l.id + '»: раздел «' + s.title + '» пуст.');
        if (s.check !== undefined) {
          var c = s.check, w = 'Урок «' + l.id + '», раздел «' + s.title + '»: «Проверь себя» — ';
          if (!c || typeof c !== 'object') { problems.push(w + 'не объект.'); return; }
          if (typeof c.q !== 'string' || !c.q.trim()) problems.push(w + 'пустой вопрос.');
          var os = Array.isArray(c.o) ? c.o : [];
          if (os.length !== 3 || os.some(function (x) { return typeof x !== 'string' || !x.trim(); })) problems.push(w + 'нужно ровно 3 непустых варианта.');
          else if (os.some(function (x, i) { return os.indexOf(x) !== i; })) problems.push(w + 'варианты повторяются.');
          if (typeof c.a !== 'number' || c.a % 1 !== 0 || c.a < 0 || c.a >= os.length) problems.push(w + 'a — не индекс варианта.');
          if (typeof c.why !== 'string' || !c.why.trim()) problems.push(w + 'пустое пояснение.');
        }
      });
      var own = (D.exercises || []).filter(function (e) { return e.lessonId === l.id; });
      var n = own.length;
      var R = own.length && own.every(function (e) { return e.type === 'sheet'; }) ? Rules.sheet.lessonTasks : Rules.lessonExercises;
      if (n < R.min || n > R.max) problems.push('Урок «' + l.id + '»: задач ' + n + ', а должно быть от ' + R.min + ' до ' + R.max + '.');
    });
    (D.exercises || []).forEach(function (e) { checkExercise(e, 'exercise', problems); });
    (D.logic || []).forEach(function (e) { checkExercise(e, 'logic', problems); });
    checkTrainer(D, problems);
    checkGenerators(D, problems);
    checkMap(D, problems);
    checkAchievements(D, problems);
    checkGlossary(D, problems);
    checkBudgetRules(problems);
    checkBankRules(problems);
    return problems;
  };

  // Генератор вариантов: каждый шаблон прогоняем Rules.variants.validateSamples раз на детерминированном rng —
  // все варианты должны проходить обычную проверку задачи, а ответ — быть конечным числом
  function checkGenerators(D, problems) {
    var seen = {};
    Object.keys(D.generators || {}).forEach(function (tid) {
      var t = (D.topics || []).filter(function (x) { return x.id === tid; })[0];
      if (!t) { problems.push('Генератор: тема «' + tid + '» не существует.'); return; }
      D.generators[tid].forEach(function (g) {
        if (!g.id || seen[g.id]) { problems.push('Генератор темы «' + tid + '»: шаблон без id или id «' + g.id + '» повторяется.'); return; }
        seen[g.id] = true;
        var seed = 1;
        var rng = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
        var before = problems.length;
        for (var k = 0; k < (t.tool === 'excel' ? Rules.variants.validateSheetSamples : Rules.variants.validateSamples) && problems.length === before; k++) {
          try {
            var gx = Adaptive.makeFromTemplate(tid, g, rng);
            checkExercise(gx, t.kind === 'logic' ? 'logic' : 'exercise', problems);
            if (t.kind === 'logic' && gx.hints && (gx.hints[0] === gx.hints[1] || !gx.hints[0] || !gx.hints[1])) problems.push('Генератор «' + g.id + '»: подсказки должны быть непустыми и разными.');
          } catch (e) { problems.push('Генератор «' + g.id + '»: ошибка при сборке варианта — ' + e.message); }
        }
      });
    });
  }

  // Рисует красный баннер в контейнере; возвращает список проблем.
  V.showBanner = function (container) {
    var problems = V.run();
    if (!problems.length || !container) return problems;
    var box = document.createElement('div');
    box.className = 'banner banner-error';
    box.setAttribute('role', 'alert');
    var h = document.createElement('strong');
    h.textContent = 'Ошибки в данных уроков (' + problems.length + '):';
    var ul = document.createElement('ul');
    problems.forEach(function (msg) {
      var li = document.createElement('li');
      li.textContent = msg;
      ul.appendChild(li);
    });
    box.appendChild(h);
    box.appendChild(ul);
    container.appendChild(box);
    return problems;
  };

  window.Validate = V;
})();
