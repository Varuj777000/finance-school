/* Движок упражнений: choice / number / text / spot (найди ошибку в решении). Проверка + отрисовка + разбор после ответа. */
(function () {
  var Ex = {}, uid = 0;

  // ---------- проверка ----------
  Ex.parseNumber = function (raw) {
    var s = String(raw == null ? '' : raw)
      .replace(/[^\d.,+\-−\s ]/g, '')
      .replace(/[\s ]/g, '')
      .replace('−', '-')
      .replace(',', '.');
    if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return NaN;
    return Number(s);
  };

  Ex.normText = function (s) {
    return String(s == null ? '' : s).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, '');
  };

  // raw: для choice — индекс варианта, для number/text — строка.
  // Возвращает {invalid} или {correct, matchedMistake}.
  Ex.check = function (ex, raw) {
    var m = ex.mistake || {};
    if (ex.type === 'choice' || ex.type === 'spot') {
      if (typeof raw !== 'number') return { invalid: true };
      return { correct: raw === ex.answer, matchedMistake: m.option != null && raw === m.option && raw !== ex.answer };
    }
    if (ex.type === 'number') {
      var v = Ex.parseNumber(raw);
      if (isNaN(v)) return { invalid: true };
      var tol = ex.tolerance || 0;
      var correct = Math.abs(v - ex.answer) <= tol + 1e-9;
      var mtol = m.tolerance != null ? m.tolerance : tol;
      return { correct: correct, matchedMistake: !correct && m.value != null && Math.abs(v - m.value) <= mtol + 1e-9 };
    }
    var n = Ex.normText(raw);
    if (!n) return { invalid: true };
    var inList = function (list) { return (list || []).some(function (a) { return Ex.normText(a) === n; }); };
    var ok = inList(ex.answers) || (ex.contains || []).some(function (k) { return n.indexOf(Ex.normText(k)) >= 0; });
    return { correct: ok, matchedMistake: !ok && inList(m.answers) };
  };

  Ex.answerText = function (ex) {
    if (ex.type === 'choice') return ex.options[ex.answer];
    if (ex.type === 'spot') return Ex.pickText(ex, ex.answer);
    if (ex.type === 'number') return String(ex.answer).replace('.', ',') + (ex.unit ? ' ' + ex.unit : '');
    return ex.answers[0];
  };

  // Текст выбранного варианта (для spot — «Строка N: ...»); для тетради и ответа
  Ex.pickText = function (ex, i) {
    if (ex.type === 'spot') return typeof i === 'number' && ex.work[i] != null ? 'Строка ' + (i + 1) + ': ' + ex.work[i] : String(i);
    return typeof i === 'number' ? ex.options[i] : i;
  };

  // Называется ли в тексте итоговое число числовой задачи (в любом формате: 1 080 / 1080 / 12,5). Малые целые (< 10)
  // не проверяем: они встречаются в тексте просто так, а подсказки из-за них пропадали бы
  Ex.leaksAnswer = function (ex, text) {
    if (ex.type !== 'number' || typeof ex.answer !== 'number') return false;
    var a = Math.abs(ex.answer);
    if (a < 10 && a % 1 === 0) return false;
    var forms = [String(a), String(a).replace('.', ',')];
    if (a >= 1000) forms.push(String(Math.round(a)).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
    return forms.some(function (f) {
      var re = new RegExp('(^|[^\\d,.])' + f.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '[\\s\u00a0]') + '(?![\\d]|[.,]\\d)');
      return re.test(String(text));
    });
  };

  // Подсказки задачи: [{t, lessonId?}]. Свои (ex.hints) — как есть; иначе из разбора: ориентир с ссылкой на урок,
  // затем шаги разбора по одному, но без последнего (в нём обычно ответ)
  Ex.hintsFor = function (ex) {
    if (ex.hints && ex.hints.length) return ex.hints.map(function (t) { return { t: t }; });
    if (!Rules.hints.auto || !ex.steps || !ex.steps.length) return [];
    var topic = Adaptive.topic(ex.topic), out = [];
    // spot: разбор называет ошибочную строку, поэтому шаги не выдаём — только общий приём проверки
    if (ex.type === 'spot') {
      return [{ t: 'Проверяй строки по очереди: откуда взято каждое число и верно ли применено правило? Ошибка не в условии, а в одном из шагов.',
        lessonId: ex.lessonId && Adaptive.lesson(ex.lessonId) ? ex.lessonId : null }];
    }
    out.push({ t: 'Это задача на тему «' + (topic ? topic.title : ex.topic) + '». Что в условии дано и что нужно найти? Какой приём из урока здесь работает?',
      lessonId: ex.lessonId && Adaptive.lesson(ex.lessonId) ? ex.lessonId : null });
    // шаги по одному, но не дальше первого, где уже называется итоговое число
    var steps = ex.steps.slice(0, ex.steps.length - 1);
    for (var i = 0; i < steps.length && !Ex.leaksAnswer(ex, steps[i]); i++) out.push({ t: 'Шаг ' + (i + 1) + ' разбора: ' + steps[i] });
    return out.slice(0, Rules.hints.maxAuto);
  };

  // ---------- отрисовка ----------
  // opts: {hints:bool, record:bool=true, skipNotebook:bool, onResult(res), onNext(), nextLabel, autofocus:bool=true}
  // Кейс: несколько шагов-задач подряд; итог записывается одной записью (верно, если ≥ Rules.cases.passPercent шагов)
  function renderCase(box, ex, opts) {
    var el = App.el, n = ex.parts.length, results = [];
    var topic = Adaptive.topic(ex.topic);
    box.innerHTML = '';
    var stepInfo = el('span', { class: 'muted small' });
    var stepBox = el('div', { class: 'ex-box' });
    var head = el('div', { class: 'ex case-head fade-in' }, [
      el('div', { class: 'ex-meta' }, [
        el('span', { class: 'chip chip-done', text: 'Кейс' }),
        el('span', { class: 'chip chip-topic', text: topic ? topic.title : ex.topic }),
        stepInfo
      ]),
      el('h3', { text: ex.title })
    ].concat(String(ex.intro).split('\n').map(function (t) { return el('p', { class: 'case-intro', text: t }); })));
    box.appendChild(head);
    box.appendChild(stepBox);

    function show(i) {
      stepInfo.textContent = 'Шаг ' + (i + 1) + ' из ' + n;
      Ex.render(stepBox, Adaptive.casePart(ex, i), {
        record: false,
        hints: false,
        nextLabel: i < n - 1 ? 'Следующий шаг →' : 'Итог кейса',
        onResult: function (r) { results[i] = !!r.correct; },
        onNext: function () { if (i < n - 1) show(i + 1); else done(); }
      });
    }
    function done() {
      var ok = results.filter(Boolean).length, pct = Math.round(ok / n * 100), passed = pct >= Rules.cases.passPercent;
      if (opts.record !== false) Store.recordAnswer({ exId: ex.id, topicId: ex.topic, correct: passed, dontKnow: false, q: ex.title, mine: null, right: 'кейс: ' + ok + ' из ' + n + ' шагов верно' });
      stepBox.innerHTML = '';
      stepInfo.textContent = '';
      var card = el('div', { class: 'feedback fade-in ' + (passed ? 'ok' : 'bad') }, [
        el('p', { class: 'fb-head', text: (passed ? '✔ Кейс решён' : '✘ Кейс пока не решён') + ': верных шагов ' + ok + ' из ' + n }),
        el('p', { class: 'muted', text: passed ? 'Хорошая работа: ты провёл весь анализ от начала до вывода.' : 'Нужно минимум ' + Rules.cases.passPercent + '% верных шагов. Перечитай теорию и попробуй в следующий раз.' })
      ]);
      stepBox.appendChild(card);
      if (opts.onResult) opts.onResult({ correct: passed, dontKnow: false, caseScore: pct });
      if (opts.onNext) {
        var next = el('button', { type: 'button', class: 'btn btn-accent', text: opts.nextLabel || 'Дальше →', onclick: opts.onNext });
        card.appendChild(next);
        next.focus();
      }
    }
    show(0);
  }

  Ex.render = function (box, ex, opts) {
    opts = opts || {};
    if (ex.type === 'case') return renderCase(box, ex, opts);
    var el = App.el;
    var answered = false, hintsUsed = 0, selected = null;
    var optBtns = [], input = null, gate = null, gateInput = null, committed = '';

    box.innerHTML = '';
    var topic = Adaptive.topic(ex.topic);
    var dots = '●'.repeat(ex.difficulty) + '○'.repeat(3 - ex.difficulty);
    var card = el('div', { class: 'ex fade-in' });
    card.appendChild(el('div', { class: 'ex-meta' }, [
      el('span', { class: 'chip chip-topic', text: topic ? topic.title : ex.topic }),
      ex.personal ? el('span', { class: 'chip chip-variant', title: 'Задача собрана из чисел твоего бюджета', text: '📒 Твои числа' }) : null,
      ex.generated ? el('span', { class: 'chip chip-variant', title: 'Задача собрана заново: новые числа, тот же приём', text: '🔄 Новый вариант' }) : null,
      el('span', { class: 'diff', title: 'Сложность ' + ex.difficulty + ' из 3', text: dots })
    ]));
    var qId = 'exq-' + (++uid);
    var qNode = el('p', { class: 'ex-q', id: qId, tabindex: '-1', text: ex.question });
    card.appendChild(qNode);

    var error = el('p', { class: 'ex-error', role: 'alert' });
    var feedback = el('div', { class: 'feedback', 'aria-live': 'polite' });
    var checkBtn = el('button', { type: 'button', class: 'btn btn-primary', text: 'Проверить', onclick: submit });
    var skipBtn = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Не знаю', onclick: function () { finish({ correct: false, dontKnow: true, matchedMistake: false }); } });

    // подсказки: свои (логика, два шага) или автоматические (ориентир + шаги разбора без последнего)
    var hintList = opts.hints === false ? [] : Ex.hintsFor(ex);
    if (hintList.length) {
      var hintBox = el('div', { class: 'hints' }), hintNote = null;
      var hintBtn = el('button', { type: 'button', class: 'btn btn-soft', text: '💡 Подсказка (1 из ' + hintList.length + ')' });
      hintBtn.addEventListener('click', function () {
        var h = hintList[hintsUsed];
        hintsUsed++;
        var parts = [el('b', { text: 'Подсказка ' + hintsUsed + '. ' }), h.t];
        if (h.lessonId) parts.push(' ', el('a', { href: 'lesson.html?id=' + h.lessonId, target: '_blank', rel: 'noopener', text: 'Открыть урок ↗' }));
        hintBox.appendChild(el('p', { class: 'hint fade-in' }, parts));
        if (!hintNote) hintNote = el('p', { class: 'hint-note muted small', text: 'С подсказкой верный ответ засчитывается не полностью: тема от него не станет «освоенной», а задача вернётся.' });
        hintBox.appendChild(hintNote); // всегда в конце, после последней подсказки
        if (hintsUsed >= hintList.length) hintBtn.remove();
        else hintBtn.textContent = '💡 Подсказка (' + (hintsUsed + 1) + ' из ' + hintList.length + ')';
      });
      card.appendChild(hintBox);
      card.appendChild(hintBtn);
    }

    if (ex.type === 'choice' || ex.type === 'spot') {
      var isSpot = ex.type === 'spot';
      var list = el('div', { class: 'opts' + (isSpot ? ' spot-work' : ''), role: 'radiogroup', 'aria-labelledby': qId });
      (isSpot ? ex.work : ex.options).forEach(function (text, i) {
        var b = el('button', { type: 'button', class: 'opt', role: 'radio', 'aria-checked': 'false', tabindex: i === 0 ? '0' : '-1' }, [
          el('span', { class: 'opt-key', text: isSpot ? String(i + 1) : String.fromCharCode(1040 + i) }),
          el('span', { class: 'opt-text', text: text })
        ]);
        function choose() {
          if (answered) return;
          selected = i;
          optBtns.forEach(function (x, j) {
            x.classList.toggle('selected', j === i);
            x.setAttribute('aria-checked', j === i ? 'true' : 'false');
            x.tabIndex = j === i ? 0 : -1;
          });
          error.textContent = '';
        }
        b.addEventListener('click', choose);
        // стрелки двигают выбор по группе, как у настоящего radiogroup
        b.addEventListener('keydown', function (e) {
          var d = (e.key === 'ArrowDown' || e.key === 'ArrowRight') ? 1 : ((e.key === 'ArrowUp' || e.key === 'ArrowLeft') ? -1 : 0);
          if (!d || answered) return;
          e.preventDefault();
          var to = optBtns[(i + d + optBtns.length) % optBtns.length];
          to.focus();
          to.click();
        });
        optBtns.push(b);
        list.appendChild(b);
      });
      // «Сначала сам»: варианты скрыты, пока ученик не решит и не нажмёт «Показать варианты»
      if (!isSpot && opts.solveFirst !== false && Store.settings().solveFirst) {
        list.classList.add('is-hidden');
        checkBtn.disabled = true;
        gateInput = el('input', { type: 'text', class: 'input', autocomplete: 'off', maxlength: Rules.solveFirst.maxAnswerLength,
          placeholder: 'Твой ответ', 'aria-label': 'Твой ответ до просмотра вариантов' });
        gateInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') reveal(); });
        gate = el('div', { class: 'solve-gate' }, [
          el('p', { class: 'solve-note', text: '✍ Сначала реши сам: на бумаге или в уме. Варианты скрыты, чтобы ответ не подсказывали. Записать свой ответ можно по желанию.' }),
          gateInput,
          el('div', { class: 'ex-actions' }, [
            el('button', { type: 'button', class: 'btn btn-soft', text: 'Показать варианты', onclick: reveal }),
            el('button', { type: 'button', class: 'btn btn-ghost btn-sm', text: 'Выключить режим', title: 'Варианты будут показываться сразу. Включить снова можно на странице «Практика».',
              onclick: function () { Store.setSetting('solveFirst', false); reveal(); } })
          ])
        ]);
        card.appendChild(gate);
      }
      card.appendChild(list);
    } else {
      input = el('input', { type: 'text', class: 'input', autocomplete: 'off', inputmode: ex.type === 'number' ? 'decimal' : 'text',
        placeholder: ex.type === 'number' ? 'Введи число' : 'Введи ответ', 'aria-labelledby': qId });
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
      var row = el('div', { class: 'input-row' }, [input, ex.unit ? el('span', { class: 'unit', text: ex.unit }) : null]);
      card.appendChild(row);
    }

    card.appendChild(error);
    card.appendChild(el('div', { class: 'ex-actions' }, [checkBtn, skipBtn]));
    card.appendChild(feedback);
    box.appendChild(card);
    // новый вопрос: фокус на нём (в числовых задачах сразу в поле, оно подписано вопросом)
    if (opts.autofocus !== false) (input || gateInput || qNode).focus();

    // Показать варианты (запоминаем, что ученик успел написать до этого)
    function reveal() {
      if (!gate) return;
      committed = gateInput.value.trim();
      gate.remove();
      gate = null;
      optBtns[0].parentNode.classList.remove('is-hidden');
      if (!answered) checkBtn.disabled = false;
    }

    function submit() {
      if (answered) return;
      var isPick = ex.type === 'choice' || ex.type === 'spot';
      var raw = isPick ? selected : input.value;
      var res = Ex.check(ex, raw);
      if (res.invalid) {
        error.textContent = ex.type === 'spot' ? 'Выбери строку с ошибкой.' : ex.type === 'choice' ? 'Выбери вариант ответа.' : (ex.type === 'number' ? 'Введи число, например 25 или 12,5.' : 'Введи ответ.');
        return;
      }
      res.dontKnow = false;
      res.userAnswer = raw;
      finish(res);
    }

    function finish(res) {
      if (gate) reveal(); // «Не знаю» до показа вариантов — всё равно показываем, какой верный
      answered = true;
      res.hintsUsed = hintsUsed;
      res.committed = committed;
      error.textContent = '';
      checkBtn.disabled = true;
      skipBtn.disabled = true;
      if (input) input.disabled = true;
      optBtns.forEach(function (b, i) {
        b.disabled = true;
        // spot: при промахе неверная строка помечается как «ошибка», а не зелёным
        if (i === ex.answer) b.classList.add(isSpot && !res.correct ? 'flaw' : 'correct');
        else if (i === selected && !res.correct) b.classList.add('wrong');
      });
      if (input) input.classList.add(res.correct ? 'ok' : 'bad');

      var head = res.dontKnow ? 'Ничего страшного — разберём вместе' : (res.correct ? 'Верно!' : 'Пока неверно');
      feedback.className = 'feedback fade-in ' + (res.correct ? 'ok' : 'bad');
      if (res.correct) App.confetti(feedback);
      var headNode = el('p', { class: 'fb-head', tabindex: '-1' }, [(res.correct ? '✔ ' : (res.dontKnow ? '🤔 ' : '✘ ')) + head]);
      feedback.appendChild(headNode);
      if (!res.correct) {
        feedback.appendChild(el('p', { class: 'fb-answer' }, ['Правильный ответ: ', el('b', { text: Ex.answerText(ex) })]));
      }
      if (hintsUsed && res.correct) {
        feedback.appendChild(el('p', { class: 'fb-hinted muted' }, '💡 Подсказок использовано: ' + hintsUsed + ' — ответ засчитан частично.'));
      }
      if (committed) {
        feedback.appendChild(el('p', { class: 'fb-committed' }, ['Твой ответ до вариантов: ', el('b', { text: committed }), res.correct ? '' : ' — сравни с разбором ниже: где решение разошлось.']));
      }
      feedback.appendChild(el('h4', { text: 'Разбор по шагам' }));
      feedback.appendChild(el('ol', { class: 'steps' }, ex.steps.map(function (s) { return el('li', { text: s }); })));
      if (ex.mistake && ex.mistake.text) {
        feedback.appendChild(el('div', { class: 'mistake' + (res.matchedMistake ? ' hit' : '') }, [
          el('strong', { text: res.matchedMistake ? '⚠ Ты попал именно в эту ошибку' : 'Частая ошибка' }),
          el('p', { text: ex.mistake.text })
        ]));
      }
      if (opts.record !== false) {
        Store.recordAnswer({ exId: ex.id, topicId: ex.topic, correct: res.correct, dontKnow: res.dontKnow, skipNotebook: !!opts.skipNotebook, hints: hintsUsed,
          q: ex.question, mine: (ex.type === 'choice' || ex.type === 'spot') ? Ex.pickText(ex, res.userAnswer) : res.userAnswer, right: Ex.answerText(ex) });
      }
      if (opts.onResult) opts.onResult(res);
      if (opts.onNext) {
        var next = el('button', { type: 'button', class: 'btn btn-accent', text: opts.nextLabel || 'Дальше →', onclick: opts.onNext });
        feedback.appendChild(next);
      }
      // после «Проверить» фокус на заголовок результата (его читает экранный диктор)
      headNode.focus();
    }
  };

  window.Exercises = Ex;
})();
