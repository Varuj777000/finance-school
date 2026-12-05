/* Общий каркас страниц: DOM-помощник, шапка, баннеры. */
(function () {
  var App = {};

  function append(node, kids) {
    if (kids == null || kids === false) return;
    if (Array.isArray(kids)) { kids.forEach(function (k) { append(node, k); }); return; }
    node.appendChild(typeof kids === 'object' ? kids : document.createTextNode(String(kids)));
  }

  // el('div', {class:'x', onclick: fn, text:'..', html:'..'}, [children])
  App.el = function (tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') n.className = v;
        else if (k === 'html') n.innerHTML = v;
        else if (k === 'text') n.textContent = v;
        else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? '' : v);
      });
    }
    append(n, kids);
    return n;
  };

  // Кнопка «Дальше по плану» (или сообщение, что план выполнен). Вызывать после Store.planDone / завершения урока
  App.planNext = function () {
    var next = Adaptive.nextPlanStep();
    return next
      ? App.el('a', { class: 'btn btn-accent', href: next.href, text: 'Дальше по плану: ' + next.title + ' →' })
      : App.el('p', { class: 'plan-finished', text: '🎉 План на сегодня выполнен!' });
  };

  // Всплывающее уведомление внизу экрана (само исчезает через Rules.goals.toastMs, клик закрывает)
  App.toast = function (kids) {
    var box = document.getElementById('toast-box');
    if (!box) { box = App.el('div', { id: 'toast-box', class: 'toast-box', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(box); }
    var node = App.el('div', { class: 'toast fade-in' }, kids);
    node.addEventListener('click', function (e) { if (e.target.tagName !== 'A') node.remove(); });
    box.appendChild(node);
    setTimeout(function () { node.remove(); }, Rules.goals.toastMs);
  };

  // Проверить достижения и показать уведомление о новых (одно, если их сразу несколько)
  App.announce = function () {
    var fresh = Adaptive.checkAchievements();
    if (!fresh.length) return;
    var a = fresh[0];
    App.toast([
      App.el('b', { text: '🏆 ' + a.icon + ' ' + a.title }),
      fresh.length > 1 ? App.el('span', { text: ' и ещё ' + (fresh.length - 1) }) : null,
      ' ',
      App.el('a', { href: 'progress.html#goals', text: 'Все достижения' })
    ]);
  };

  // Семь точек недели: закрашена — день с занятиями, кольцо — сегодня
  App.goalDots = function (g) {
    var names = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
    return App.el('div', { class: 'goal-dots', role: 'img', 'aria-label': 'Занятия по дням недели: ' + g.done + ' из ' + g.goal }, g.days.map(function (d, i) {
      var p = d.key.split('-'), dow = new Date(+p[0], +p[1] - 1, +p[2], 12).getDay();
      return App.el('span', { class: 'goal-dot' + (d.active ? ' on' : '') + (d.today ? ' today' : '') + (d.future ? ' future' : ''), title: d.key }, [
        App.el('i'), App.el('small', { text: names[(dow + 6) % 7] })
      ]);
    }));
  };

  App.param = function (name) { return new URLSearchParams(location.search).get(name); };

  App.statusLabel = { new: 'Новая', weak: 'Слабая', normal: 'В норме', mastered: 'Освоена' };

  App.pctText = function (v) { return Math.round(v * 100) + '%'; };

  App.dayWord = function (n) {
    var m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return 'день';
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня';
    return 'дней';
  };

  App.progressBar = function (pct) {
    return App.el('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': pct, 'aria-valuemin': 0, 'aria-valuemax': 100 },
      App.el('span', { style: 'width:' + pct + '%' }));
  };

  // ---------- «живой» интерфейс: числа, появление при прокрутке, конфетти (числа — Rules.ui) ----------
  function calm() { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }

  // Число в узле «набегает» от нуля (только для текста вида «12» или «85%»)
  App.countUp = function (node) {
    var m = /^(\d+)(%?)$/.exec(node.textContent);
    if (!m || !+m[1] || calm() || !window.requestAnimationFrame) return;
    var to = +m[1], t0 = null;
    function step(t) {
      if (t0 === null) t0 = t;
      var k = Math.min(1, (t - t0) / Rules.ui.countMs);
      node.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))) + m[2];
      if (k < 1) requestAnimationFrame(step);
    }
    node.textContent = '0' + m[2];
    requestAnimationFrame(step);
  };

  // Блоки ниже экрана плавно въезжают при прокрутке. Трогаем только то, что сейчас не видно
  function reveal(root) {
    if (calm() || !window.IntersectionObserver) return;
    var io = new IntersectionObserver(function (items) {
      items.forEach(function (it) {
        if (!it.isIntersecting) return;
        it.target.classList.add('in');
        io.unobserve(it.target);
      });
    }, { rootMargin: Rules.ui.revealMargin });
    var nodes = root.querySelectorAll('.card, .block-card, .tile, .ach, .map-col, .quick-card, .puzzle-day');
    Array.prototype.forEach.call(nodes, function (n) {
      if (n.parentNode.closest('.reveal') || n.getBoundingClientRect().top < window.innerHeight) return;
      n.classList.add('reveal');
      io.observe(n);
    });
  }

  // Конфетти из верхней середины узла (верный ответ)
  App.confetti = function (target) {
    if (calm() || !target) return;
    var U = Rules.ui, r = target.getBoundingClientRect();
    var box = App.el('div', { class: 'confetti', 'aria-hidden': 'true',
      style: 'left:' + Math.round(r.left + r.width / 2) + 'px;top:' + Math.round(Math.min(Math.max(r.top, 0), window.innerHeight - U.confettiSpread / 2)) + 'px' });
    for (var i = 0; i < U.confettiPieces; i++) {
      var a = Math.PI * (0.1 + 0.8 * Math.random()), d = U.confettiSpread * (0.4 + 0.6 * Math.random());
      box.appendChild(App.el('i', { class: 'c' + (i % 5),
        style: '--dx:' + Math.round(Math.cos(a) * d) + 'px;--dy:' + Math.round(-Math.sin(a) * d) + 'px;--rot:' + Math.round(Math.random() * 720 - 360) + 'deg' }));
    }
    document.body.appendChild(box);
    setTimeout(function () { box.remove(); }, U.confettiMs);
  };

  var NAV = [
    { page: 'index', href: 'index.html', label: 'Маршрут', icon: '🧭' },
    { page: 'practice', href: 'practice.html', label: 'Практика', icon: '🎯' },
    { page: 'excel', href: 'excel.html', label: 'Excel', icon: '📊' },
    { page: 'budget', href: 'budget.html', label: 'Бюджет', icon: '💰' },
    { page: 'progress', href: 'progress.html', label: 'Прогресс', icon: '📈' }
  ];

  // Серия дней в шапке: обновляется после каждого ответа
  var streakChip = null;
  function updateStreak() {
    if (!streakChip) return;
    var n = Store.streak().current;
    streakChip.className = 'streak-chip' + (n > 0 ? ' on' : '');
    streakChip.setAttribute('title', 'Серия: ' + n + ' ' + App.dayWord(n) + ' подряд');
    streakChip.lastChild.textContent = ' ' + n;
  }

  function buildHeader(active) {
    var el = App.el;
    var nav = el('nav', { class: 'nav', 'aria-label': 'Разделы' }, NAV.map(function (n) {
      return el('a', { href: n.href, class: n.page === active ? 'active' : null, 'aria-current': n.page === active ? 'page' : null, 'aria-label': n.label }, [
        el('span', { class: 'nav-ico', 'aria-hidden': 'true', text: n.icon }), el('span', { text: n.label })
      ]);
    }));
    var brand = el('a', { class: 'brand', href: 'index.html' }, [
      el('span', { class: 'brand-mark', 'aria-hidden': 'true', text: '₽' }),
      el('span', { text: 'Финансовая школа' })
    ]);
    streakChip = el('a', { class: 'streak-chip', href: 'progress.html#goals' }, [el('span', { 'aria-hidden': 'true', text: '🔥' }), ' 0']);
    updateStreak();
    return el('header', { class: 'site-header' }, el('div', { class: 'container header-row' }, [brand, nav, streakChip]));
  }

  // page — ключ страницы для подсветки меню, render(root) — отрисовка содержимого
  App.init = function (page, render) {
    document.body.classList.add('page-' + page);
    document.body.insertBefore(buildHeader(page), document.body.firstChild);
    // ссылка «Перейти к содержимому»: первая в порядке табуляции, видна только при фокусе
    var main = document.getElementById('app');
    if (main) {
      main.setAttribute('tabindex', '-1');
      document.body.insertBefore(App.el('a', { class: 'skip-link', href: '#app', text: 'Перейти к содержимому',
        onclick: function (e) { e.preventDefault(); main.focus(); } }), document.body.firstChild);
    }
    var banners = document.getElementById('banner');
    var root = document.getElementById('app');
    root.innerHTML = '';

    var problems = Validate.showBanner(banners);
    if (!Store.isPersistent()) {
      banners.appendChild(App.el('div', { class: 'banner banner-warn', role: 'status',
        text: 'Браузер не разрешает сохранять данные: прогресс сохранится только до закрытия вкладки.' }));
    }
    render(root, problems);
    // новые достижения: сразу после каждого ответа/урока и при открытии страницы (догоняем то, что получено вне страницы)
    Store.onChange = function () { updateStreak(); setTimeout(App.announce, 0); };
    App.announce();
    Array.prototype.forEach.call(root.querySelectorAll('.tile b, .hero-facts b, .ring span'), App.countUp);
    reveal(root);
  };

  window.App = App;
})();
