/* Словарь терминов: поиск и подсветка терминов в тексте урока. Подключён в lesson.html и glossary.html.
   Данные — DATA.glossary (data/glossary.js); числа — Rules.glossary. Определения вставляются только через textContent. */
(function () {
  var G = {};
  var cache = null;

  // Без регистра и без «ё»: длина строки не меняется, поэтому индексы совпадают с исходным текстом
  G.fold = function (s) { return String(s).toLowerCase().replace(/ё/g, 'е'); };
  // Для поиска: ещё и без лишних пробелов
  G.norm = function (s) { return G.fold(s).replace(/\s+/g, ' ').trim(); };

  function letter(ch) { return !!ch && /[a-zа-я0-9_$]/.test(ch); }

  // Все термины по алфавиту (русская сортировка)
  G.sorted = function () {
    return (DATA.glossary || []).slice().sort(function (a, b) { return G.fold(a.term).localeCompare(G.fold(b.term), 'ru'); });
  };

  G.byId = function (id) {
    var list = DATA.glossary || [];
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  };

  // Поиск по термину и синонимам (подстрока); пустой запрос — весь словарь
  G.search = function (query) {
    var q = G.norm(query || '');
    if (!q) return G.sorted();
    return G.sorted().filter(function (g) {
      return [g.term].concat(g.aliases || []).some(function (f) { return G.norm(f).indexOf(q) >= 0; });
    });
  };

  // Формы для подсветки: термин и синонимы, длинные раньше коротких
  function forms() {
    if (cache) return cache;
    var min = Rules.glossary.minFormLen, list = [];
    (DATA.glossary || []).forEach(function (g) {
      [g.term].concat(g.aliases || []).forEach(function (f) {
        var n = G.fold(f).replace(/\s*\(.*\)\s*$/, '').trim(); // «процентный пункт (п.п.)» → «процентный пункт»
        if (n.length >= min) list.push({ id: g.id, form: n });
      });
    });
    list.sort(function (a, b) { return b.form.length - a.form.length; });
    return (cache = list);
  }
  G.reset = function () { cache = null; };

  // Первое вхождение термина в тексте (целое слово/фраза), id которого ещё не в used. → {start, end, id} | null
  G.find = function (text, used) {
    var t = G.fold(text), best = null;
    forms().forEach(function (f) {
      if (used[f.id]) return;
      var from = 0, i;
      while ((i = t.indexOf(f.form, from)) >= 0) {
        var end = i + f.form.length;
        if (!letter(t.charAt(i - 1)) && !letter(t.charAt(end))) {
          if (!best || i < best.start || (i === best.start && end > best.end)) best = { start: i, end: end, id: f.id };
          break;
        }
        from = i + 1;
      }
    });
    return best;
  };

  var SKIP = /^(CODE|PRE|A|BUTTON|SCRIPT|STYLE|INPUT|TEXTAREA|SELECT|SVG)$/;

  // Оборачивает первое вхождение каждого термина в кнопки .term. roots — узлы одного раздела (общий used).
  // Не трогает code/a/button и уже размеченные узлы. Возвращает число обёрнутых терминов.
  G.mark = function (roots, doc) {
    doc = doc || document;
    var used = {}, count = 0;
    [].concat(roots).forEach(function (root) {
      if (!root) return;
      var walker = doc.createTreeWalker(root, 4, {
        acceptNode: function (n) {
          for (var p = n.parentNode; p && p !== root.parentNode; p = p.parentNode) {
            if (p.nodeType === 1 && (SKIP.test(p.nodeName.toUpperCase()) || (p.classList && p.classList.contains('term')))) return 2;
          }
          return /\S/.test(n.nodeValue) ? 1 : 2;
        }
      });
      var nodes = [], n;
      while ((n = walker.nextNode())) nodes.push(n);
      nodes.forEach(function (node) {
        var text = node.nodeValue, pos = 0, frag = null, m;
        while ((m = G.find(text.slice(pos), used))) {
          frag = frag || doc.createDocumentFragment();
          var s = pos + m.start, e = pos + m.end;
          if (s > pos) frag.appendChild(doc.createTextNode(text.slice(pos, s)));
          var b = doc.createElement('button');
          b.type = 'button';
          b.className = 'term';
          b.setAttribute('data-term', m.id);
          b.setAttribute('aria-expanded', 'false');
          b.setAttribute('aria-haspopup', 'dialog');
          b.textContent = text.slice(s, e);
          frag.appendChild(b);
          used[m.id] = true;
          count++;
          pos = e;
        }
        if (frag) {
          if (pos < text.length) frag.appendChild(doc.createTextNode(text.slice(pos)));
          node.parentNode.replaceChild(frag, node);
        }
      });
    });
    return count;
  };

  // Всплывающая карточка для кнопок .term внутри container. Одна карточка на страницу.
  G.attach = function (container, currentLessonId) {
    var el = App.el, card = null, openBtn = null;

    function close(focusBack) {
      if (!card) return;
      var b = openBtn;
      card.remove();
      card = null;
      openBtn = null;
      if (b) { b.setAttribute('aria-expanded', 'false'); if (focusBack) b.focus(); }
    }
    function place() {
      var r = openBtn.getBoundingClientRect(), W = document.documentElement.clientWidth;
      var w = card.offsetWidth, left = Math.min(Math.max(r.left, 8), Math.max(8, W - w - 8));
      var top = r.bottom + Rules.glossary.cardGap, below = true;
      if (top + card.offsetHeight > window.innerHeight && r.top - card.offsetHeight - Rules.glossary.cardGap > 0) { top = r.top - card.offsetHeight - Rules.glossary.cardGap; below = false; }
      card.style.left = Math.round(left + window.pageXOffset) + 'px';
      card.style.top = Math.round(top + window.pageYOffset) + 'px';
      card.setAttribute('data-side', below ? 'below' : 'above');
    }
    function open(btn) {
      var g = G.byId(btn.getAttribute('data-term'));
      if (!g) return;
      close(false);
      var links = [];
      if (g.lessonId && g.lessonId !== currentLessonId) links.push(el('a', { href: 'lesson.html?id=' + g.lessonId, text: 'Открыть урок' }));
      links.push(el('a', { href: 'glossary.html#' + g.id, text: 'В словаре →' }));
      card = el('div', { class: 'term-card', role: 'dialog', 'aria-label': 'Определение: ' + g.term }, [
        el('b', { class: 'term-card-title', text: g.term }),
        el('p', { text: g.def }),
        el('div', { class: 'term-card-links' }, links)
      ]);
      document.body.appendChild(card);
      openBtn = btn;
      btn.setAttribute('aria-expanded', 'true');
      place();
    }

    container.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('button.term') : null;
      if (!b || !container.contains(b)) return;
      if (b === openBtn) close(false); else open(b);
    });
    document.addEventListener('click', function (e) {
      if (!card) return;
      if (card.contains(e.target) || (e.target.closest && e.target.closest('button.term'))) return;
      close(false);
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && card) close(true); });
    window.addEventListener('resize', function () { if (card) place(); });
    return { close: close };
  };

  window.Glossary = G;
})();
