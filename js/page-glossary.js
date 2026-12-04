/* Словарь терминов: поиск (по термину и синонимам, без регистра и «ё») и алфавитный список со ссылкой на урок. */
App.init('progress', function (root) {
  var el = App.el;

  root.appendChild(el('div', { class: 'crumbs' }, [el('a', { href: 'index.html', text: '← Маршрут' })]));
  root.appendChild(el('h1', { text: '📖 Словарь' }));
  root.appendChild(el('p', { class: 'lead', text: 'Короткие определения терминов из уроков. Числа и примеры учебные, без привязки к стране.' }));

  var input = el('input', { class: 'input', type: 'search', id: 'gl-search', placeholder: 'Найти термин…', autocomplete: 'off', 'aria-label': 'Поиск по словарю' });
  var count = el('p', { class: 'muted small', 'aria-live': 'polite' });
  var list = el('div', { class: 'gl-list' });
  root.appendChild(el('div', { class: 'input-row gl-search' }, [input]));
  root.appendChild(count);
  root.appendChild(list);

  function entry(g) {
    var lesson = Adaptive.lesson(g.lessonId);
    return el('article', { class: 'gl-item card', id: g.id }, [
      el('h3', { text: g.term }),
      el('p', { text: g.def }),
      g.aliases && g.aliases.length ? el('p', { class: 'muted small', text: 'Ещё: ' + g.aliases.slice(0, 4).join(', ') }) : null,
      lesson ? el('a', { class: 'btn btn-soft', href: 'lesson.html?id=' + lesson.id, text: 'Открыть урок' }) : null,
      lesson ? el('span', { class: 'muted small', text: ' ' + lesson.title }) : null
    ]);
  }

  function draw() {
    var found = Glossary.search(input.value);
    list.innerHTML = '';
    count.textContent = input.value.trim() ? 'Найдено: ' + found.length + ' из ' + DATA.glossary.length : 'Терминов: ' + found.length;
    if (!found.length) { list.appendChild(el('p', { class: 'card muted', text: 'Ничего не найдено. Попробуй другое слово или часть слова.' })); return; }
    var letter = '';
    found.forEach(function (g) {
      var l = g.term.charAt(0).toUpperCase();
      if (l !== letter) { letter = l; list.appendChild(el('h2', { class: 'gl-letter', text: letter })); }
      list.appendChild(entry(g));
    });
  }

  // ссылка glossary.html#id подсвечивает термин
  function focusHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    if (!id) return;
    var n = document.getElementById(id);
    if (!n || !n.classList.contains('gl-item')) return;
    n.classList.add('hit');
    n.scrollIntoView({ block: 'center' });
  }

  input.addEventListener('input', draw);
  draw();
  focusHash();
});
