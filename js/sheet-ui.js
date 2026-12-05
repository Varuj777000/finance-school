/* Таблица для заданий type: 'sheet': сетка с движком формул (Sheet), проверка и разбор.
   Общая для Excel-тренажёра и экзамена (подключается в excel.html и practice.html). */
(function () {
  var S = Sheet, el = function () { return App.el.apply(App, arguments); }; // App берём при вызове: файл грузится и там, где интерфейса нет
  var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  function rawToText(raw) {
    if (raw === null || raw === undefined) return '';
    return typeof raw === 'number' ? String(raw).replace('.', ',') : String(raw);
  }

  // =====================================================================
  //  Сетка
  // =====================================================================
  function createGrid(task, onChange) {
    var model = S.buildTaskModel(task), locked = S.lockedCells(task), goals = {};
    Object.keys(task.expect).forEach(function (a) { goals[a.toUpperCase()] = true; });
    var cols = model.cols, rows = model.rows;
    var anchor = { c: 1, r: 1 }, focus = { c: 1, r: 1 };
    var readOnly = false, dirty = false, dragging = false, fillDrag = null, rangeMode = false;
    var tds = {};

    var nameBox = el('span', { class: 'sheet-name' });
    var bar = el('input', { type: 'text', class: 'sheet-formula', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Строка формул' });
    var scroll = el('div', { class: 'sheet-scroll', tabindex: '0', role: 'grid', 'aria-label': 'Таблица' });
    var handle = el('span', { class: 'fill-handle', title: 'Потяни, чтобы скопировать формулу' });
    var hint = el('p', { class: 'sheet-hint', 'aria-live': 'polite' });

    function sel() {
      return { c1: Math.min(anchor.c, focus.c), r1: Math.min(anchor.r, focus.r), c2: Math.max(anchor.c, focus.c), r2: Math.max(anchor.r, focus.r) };
    }
    function addrOf(c, r) { return S.addr(c, r); }
    function activeAddr() { return addrOf(anchor.c, anchor.r); }
    function flash(msg) { hint.textContent = msg; }

    // ----- таблица -----
    var table = el('table', { class: 'sheet-grid' });
    var head = el('tr', {}, [el('th', { class: 'corner' })]);
    for (var c = 1; c <= cols; c++) head.appendChild(el('th', { class: 'colh', text: S.colName(c) }));
    table.appendChild(el('thead', {}, head));
    var tbody = el('tbody');
    for (var r = 1; r <= rows; r++) {
      var tr = el('tr', {}, [el('th', { class: 'rowh', text: String(r) })]);
      for (var cc = 1; cc <= cols; cc++) {
        (function (c, r) {
          var a = addrOf(c, r);
          var td = el('td', { 'role': 'gridcell' });
          td.cellCol = c; td.cellRow = r;
          td.addEventListener('pointerdown', function (e) {
            if (e.target === handle) return;
            if (e.shiftKey || rangeMode) { focus = { c: c, r: r }; } else { anchor = { c: c, r: r }; focus = { c: c, r: r }; }
            dragging = e.pointerType === 'mouse';
            paintSelection(); syncBar();
            if (coarse && !rangeMode && !readOnly && !locked[a]) bar.focus(); else if (!coarse) scroll.focus();
          });
          td.addEventListener('pointerenter', function () {
            if (dragging) { focus = { c: c, r: r }; paintSelection(); syncBar(); }
          });
          td.addEventListener('dblclick', function () { if (!readOnly && !locked[a]) bar.focus(); });
          tds[a] = td;
          tr.appendChild(td);
        })(cc, r);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);
    scroll.appendChild(table);

    function refresh() {
      Object.keys(tds).forEach(function (a) {
        var v = model.get(a), td = tds[a], cls = [];
        td.textContent = S.formatValue(v, model.fmt(a));
        if (v instanceof S.SheetError) cls.push('err'); else if (typeof v === 'number') cls.push('num'); else if (typeof v === 'boolean') cls.push('bool');
        if (locked[a]) cls.push('locked');
        if (goals[a]) cls.push('goal');
        td.className = cls.join(' ');
      });
      paintSelection();
    }

    var lastSelCells = [];
    function paintSelection() {
      lastSelCells.forEach(function (td) { td.classList.remove('sel'); td.classList.remove('active'); td.classList.remove('preview'); });
      lastSelCells = [];
      var s = sel();
      for (var r = s.r1; r <= s.r2; r++) for (var c = s.c1; c <= s.c2; c++) {
        var td = tds[addrOf(c, r)];
        td.classList.add('sel');
        if (c === anchor.c && r === anchor.r) td.classList.add('active');
        lastSelCells.push(td);
      }
      if (fillDrag && fillDrag.dst) {
        for (var rr = fillDrag.dst.r1; rr <= fillDrag.dst.r2; rr++) for (var cc2 = fillDrag.dst.c1; cc2 <= fillDrag.dst.c2; cc2++) {
          var t2 = tds[addrOf(cc2, rr)];
          if (!t2.classList.contains('sel')) { t2.classList.add('preview'); lastSelCells.push(t2); }
        }
      }
      var corner = tds[addrOf(s.c2, s.r2)];
      if (!readOnly) corner.appendChild(handle); else if (handle.parent || handle.parentNode) handle.remove();
      nameBox.textContent = (s.c1 === s.c2 && s.r1 === s.r2) ? activeAddr() : addrOf(s.c1, s.r1) + ':' + addrOf(s.c2, s.r2);
    }

    function syncBar() {
      var a = activeAddr();
      bar.value = rawToText(model.raw(a));
      bar.readOnly = readOnly || !!locked[a];
      dirty = false;
      if (locked[a]) flash('Это исходные данные — их менять нельзя.'); else flash('');
    }

    function commit() {
      if (!dirty || readOnly) { dirty = false; return; }
      var a = activeAddr();
      if (locked[a]) { dirty = false; return; }
      var p = S.parseInput(bar.value);
      model.setRaw(a, p.raw);
      if (p.fmt) model.setFmt(a, p.fmt);
      dirty = false;
      refresh();
      if (onChange) onChange();
    }

    function move(dc, dr, extend) {
      var pt = extend ? focus : anchor;
      var nc = Math.max(1, Math.min(cols, pt.c + dc)), nr = Math.max(1, Math.min(rows, pt.r + dr));
      if (extend) focus = { c: nc, r: nr }; else { anchor = { c: nc, r: nr }; focus = { c: nc, r: nr }; }
      paintSelection(); syncBar();
      var td = tds[addrOf(nc, nr)];
      if (td && td.scrollIntoView) td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    // ----- заполнение -----
    function fillRect(src, dst) {
      if (readOnly) return;
      var n = model.fill(src, dst, function (a) { return !!locked[a]; });
      refresh();
      if (n && onChange) onChange();
    }
    function fillDirection(down) {
      var s = sel(), src, dst = s;
      if (down) src = (s.r1 === s.r2) ? (s.r1 > 1 ? { c1: s.c1, c2: s.c2, r1: s.r1 - 1, r2: s.r1 - 1 } : null) : { c1: s.c1, c2: s.c2, r1: s.r1, r2: s.r1 };
      else src = (s.c1 === s.c2) ? (s.c1 > 1 ? { r1: s.r1, r2: s.r2, c1: s.c1 - 1, c2: s.c1 - 1 } : null) : { r1: s.r1, r2: s.r2, c1: s.c1, c2: s.c1 };
      if (!src) return flash('Нечего копировать: выше (левее) нет ячейки.');
      fillRect(src, dst);
      syncBar();
    }

    handle.addEventListener('pointerdown', function (e) {
      e.preventDefault(); e.stopPropagation();
      fillDrag = { src: sel(), dst: null };
    });
    document.addEventListener('pointermove', function (e) {
      if (!fillDrag || !document.elementFromPoint) return;
      var node = document.elementFromPoint(e.clientX, e.clientY);
      while (node && node.cellCol === undefined) node = node.parentNode;
      if (!node) return;
      var src = fillDrag.src, dr = node.cellRow - src.r2, dc = node.cellCol - src.c2;
      if (dr > 0 && dr >= dc) fillDrag.dst = { c1: src.c1, c2: src.c2, r1: src.r1, r2: node.cellRow };
      else if (dc > 0) fillDrag.dst = { r1: src.r1, r2: src.r2, c1: src.c1, c2: node.cellCol };
      else fillDrag.dst = null;
      paintSelection();
    });
    document.addEventListener('pointerup', function () {
      dragging = false;
      if (!fillDrag) return;
      var f = fillDrag;
      fillDrag = null;
      if (f.dst) {
        fillRect(f.src, f.dst);
        anchor = { c: f.dst.c1, r: f.dst.r1 }; focus = { c: f.dst.c2, r: f.dst.r2 };
        syncBar();
      }
      paintSelection();
    });

    // ----- клавиатура: сетка -----
    scroll.addEventListener('keydown', function (e) {
      if (e.target !== scroll) return;
      var k = e.key, ctrl = e.ctrlKey || e.metaKey;
      if (k === 'ArrowDown') { e.preventDefault(); move(0, 1, e.shiftKey); }
      else if (k === 'ArrowUp') { e.preventDefault(); move(0, -1, e.shiftKey); }
      else if (k === 'ArrowLeft') { e.preventDefault(); move(-1, 0, e.shiftKey); }
      else if (k === 'ArrowRight') { e.preventDefault(); move(1, 0, e.shiftKey); }
      else if (k === 'Enter') { e.preventDefault(); move(0, e.shiftKey ? -1 : 1, false); }
      else if (k === 'Tab') { e.preventDefault(); move(e.shiftKey ? -1 : 1, 0, false); }
      else if (k === 'F2') { e.preventDefault(); if (!bar.readOnly) bar.focus(); }
      else if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault();
        if (readOnly) return;
        var s = sel();
        for (var r = s.r1; r <= s.r2; r++) for (var c = s.c1; c <= s.c2; c++) { var a = addrOf(c, r); if (!locked[a]) model.setRaw(a, null); }
        refresh(); syncBar();
        if (onChange) onChange();
      }
      else if (ctrl && (k === 'd' || k === 'D' || k === 'в' || k === 'В')) { e.preventDefault(); fillDirection(true); }
      else if (ctrl && (k === 'r' || k === 'R' || k === 'к' || k === 'К')) { e.preventDefault(); fillDirection(false); }
      else if (k.length === 1 && !ctrl && !e.altKey) {
        e.preventDefault();
        if (readOnly || locked[activeAddr()]) return flash('Это исходные данные — их менять нельзя.');
        bar.value = k; dirty = true; bar.focus();
      }
    });

    // ----- клавиатура: строка формул -----
    bar.addEventListener('input', function () { dirty = true; });
    bar.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'Enter') { e.preventDefault(); commit(); move(0, 1, false); scroll.focus(); }
      else if (k === 'Tab') { e.preventDefault(); commit(); move(e.shiftKey ? -1 : 1, 0, false); scroll.focus(); }
      else if (k === 'ArrowDown' || k === 'ArrowUp') { e.preventDefault(); commit(); move(0, k === 'ArrowDown' ? 1 : -1, false); scroll.focus(); }
      else if (k === 'Escape') { e.preventDefault(); syncBar(); scroll.focus(); }
    });
    bar.addEventListener('blur', function () { commit(); });

    // ----- панель инструментов -----
    function setFormat(f) {
      if (readOnly) return;
      var s = sel();
      for (var r = s.r1; r <= s.r2; r++) for (var c = s.c1; c <= s.c2; c++) { var a = addrOf(c, r); if (!locked[a]) model.setFmt(a, f); }
      refresh();
    }
    var rangeBtn = el('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-pressed': 'false', title: 'Касание расширяет выделение (удобно на телефоне)', text: '▦ Диапазон',
      onclick: function () { rangeMode = !rangeMode; rangeBtn.classList.toggle('on', rangeMode); rangeBtn.setAttribute('aria-pressed', rangeMode ? 'true' : 'false'); } });
    var toolbar = el('div', { class: 'sheet-tools', role: 'toolbar', 'aria-label': 'Инструменты таблицы' }, [
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Формат: обычный', text: '123', onclick: function () { setFormat('general'); } }),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Формат: рубли', text: '₽', onclick: function () { setFormat('rub'); } }),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Формат: проценты', text: '%', onclick: function () { setFormat('pct'); } }),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Копировать формулу вниз (Ctrl+D)', text: '⤓ Вниз', onclick: function () { fillDirection(true); } }),
      el('button', { type: 'button', class: 'btn btn-ghost btn-sm', title: 'Копировать формулу вправо (Ctrl+R)', text: '⇥ Вправо', onclick: function () { fillDirection(false); } }),
      rangeBtn
    ]);

    var node = el('div', { class: 'sheet' }, [
      toolbar,
      el('div', { class: 'sheet-barrow' }, [nameBox, el('span', { class: 'sheet-fx', 'aria-hidden': 'true', text: 'fx' }), bar]),
      scroll, hint
    ]);

    refresh(); syncBar();
    return {
      node: node, model: model,
      setReadOnly: function (v) { readOnly = v; syncBar(); paintSelection(); node.classList.toggle('readonly', v); },
      commitPending: commit,
      reset: function () {
        var fresh = S.buildTaskModel(task);
        Object.keys(model.cells).forEach(function (a) { model.setRaw(a, null); model.cells[a].fmt = 'general'; });
        Object.keys(fresh.cells).forEach(function (a) { model.setRaw(a, fresh.cells[a].raw); model.cells[a].fmt = fresh.cells[a].fmt; });
        refresh(); syncBar();
      }
    };
  }

  // =====================================================================
  //  Одно задание: таблица + проверка + разбор
  // =====================================================================
  function download(name, text, type) {
    var blob = new Blob([text], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function mountTask(box, task, hooks) {
    box.innerHTML = '';
    var attempts = 0, finished = false;
    var topic = Adaptive.topic(task.topic);
    var feedback = el('div', { class: 'feedback', 'aria-live': 'polite' });
    var tryMsg = el('p', { class: 'ex-error', role: 'alert' });
    var grid = createGrid(task, function () { tryMsg.textContent = ''; });

    var checkBtn = el('button', { type: 'button', class: 'btn btn-primary', text: 'Проверить', onclick: check });
    var skipBtn = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Не знаю', onclick: function () { finish(false, true); } });
    var resetBtn = el('button', { type: 'button', class: 'btn btn-ghost', text: 'Сбросить', onclick: function () { if (!finished) grid.reset(); } });
    var csvBtn = el('button', { type: 'button', class: 'btn btn-soft', text: 'Скачать CSV', title: 'Открывается в Excel',
      onclick: function () { download(task.id + '.csv', S.toCSV(grid.model), 'text/csv;charset=utf-8'); } });

    var card = el('div', { class: 'ex fade-in' }, [
      el('div', { class: 'ex-meta' }, [
        el('span', { class: 'chip chip-topic', text: topic ? topic.title : task.topic }),
        el('span', { class: 'diff', title: 'Уровень ' + task.difficulty + ' из ' + Rules.sheet.levels, text: 'Уровень ' + task.difficulty }),
        task.generated ? el('span', { class: 'chip chip-variant', title: 'Задание собрано заново: новые числа, тот же приём', text: '🔄 Новый вариант' }) : null
      ]),
      el('p', { class: 'ex-q', text: task.question }),
      el('p', { class: 'muted small', text: 'Ячейки-цели обведены пунктиром. Тёмные ячейки — исходные данные. Ответ должен быть формулой (начинается с «=»), которая берёт данные из таблицы.' }),
      grid.node, tryMsg,
      el('div', { class: 'ex-actions' }, [checkBtn, skipBtn, resetBtn, csvBtn]),
      feedback
    ]);
    box.appendChild(card);

    function check() {
      if (finished) return;
      grid.commitPending();
      attempts++;
      var res = S.checkTask(task, grid.model);
      if (res.ok) return finish(true, false, res);
      if (attempts >= Rules.sheet.attempts) return finish(false, false, res);
      tryMsg.textContent = '';
      feedback.className = 'feedback fade-in bad';
      feedback.innerHTML = '';
      feedback.appendChild(el('p', { class: 'fb-head', text: '✘ Пока не то (попытка ' + attempts + ' из ' + Rules.sheet.attempts + ')' }));
      feedback.appendChild(el('ul', { class: 'reasons' }, res.reasons.map(function (t) { return el('li', { text: t }); })));
      feedback.appendChild(el('p', { class: 'muted small', text: 'Исправь формулы и нажми «Проверить» ещё раз.' }));
    }

    function finish(correct, dontKnow, res) {
      if (finished) return;
      finished = true;
      grid.commitPending();
      res = res || S.checkTask(task, grid.model);
      grid.setReadOnly(true);
      checkBtn.disabled = true; skipBtn.disabled = true; resetBtn.disabled = true;
      feedback.className = 'feedback fade-in ' + (correct ? 'ok' : 'bad');
      if (correct) App.confetti(feedback);
      feedback.innerHTML = '';
      feedback.appendChild(el('p', { class: 'fb-head', text: correct ? '✔ Верно!' : (dontKnow ? '🤔 Ничего страшного — разберём вместе' : '✘ Пока неверно') }));
      if (!correct && !dontKnow && res.reasons.length) {
        feedback.appendChild(el('ul', { class: 'reasons' }, res.reasons.map(function (t) { return el('li', { text: t }); })));
      }
      feedback.appendChild(el('h4', { text: 'Эталонная формула' }));
      feedback.appendChild(el('ul', { class: 'solution' }, task.solutions.map(function (s) {
        return el('li', {}, [el('b', { text: s.at + (s.to ? ':' + s.to : '') + '  ' }), el('code', { text: s.formula }), s.to ? el('span', { class: 'muted small', text: '  (протянуть вниз/вправо до ' + s.to + ')' }) : null]);
      })));
      feedback.appendChild(el('h4', { text: 'Разбор по шагам' }));
      feedback.appendChild(el('ol', { class: 'steps' }, task.steps.map(function (t) { return el('li', { text: t }); })));
      if (task.mistake && task.mistake.text) {
        feedback.appendChild(el('div', { class: 'mistake' + (res.matchedMistake ? ' hit' : '') }, [
          el('strong', { text: res.matchedMistake ? '⚠ Ты попал именно в эту ошибку' : 'Частая ошибка' }),
          el('p', { text: task.mistake.text })
        ]));
      }
      Store.recordAnswer({ exId: task.id, topicId: task.topic, correct: correct, dontKnow: !!dontKnow, q: task.question, mine: null, right: task.solutions[0].formula });
      if (hooks.onResult) hooks.onResult({ correct: correct, dontKnow: !!dontKnow });
      if (hooks.onNext) {
        var next = el('button', { type: 'button', class: 'btn btn-accent', text: hooks.nextLabel || 'Дальше →', onclick: hooks.onNext });
        feedback.appendChild(next);
        next.focus();
      }
    }
  }

  window.SheetUI = { mountTask: mountTask };
})();
