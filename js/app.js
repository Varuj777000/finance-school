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

  var NAV = [
    { page: 'index', href: 'index.html', label: 'Маршрут' },
    { page: 'practice', href: 'practice.html', label: 'Практика' },
    { page: 'excel', href: 'excel.html', label: 'Excel' },
    { page: 'budget', href: 'budget.html', label: 'Бюджет' },
    { page: 'progress', href: 'progress.html', label: 'Прогресс' }
  ];

  function buildHeader(active) {
    var el = App.el;
    var nav = el('nav', { class: 'nav', 'aria-label': 'Разделы' }, NAV.map(function (n) {
      return el('a', { href: n.href, class: n.page === active ? 'active' : null, 'aria-current': n.page === active ? 'page' : null, text: n.label });
    }));
    var brand = el('a', { class: 'brand', href: 'index.html' }, [
      el('span', { class: 'brand-mark', 'aria-hidden': 'true', text: '₽' }),
      el('span', { text: 'Финансовая школа' })
    ]);
    return el('header', { class: 'site-header' }, el('div', { class: 'container header-row' }, [brand, nav]));
  }

  // page — ключ страницы для подсветки меню, render(root) — отрисовка содержимого
  App.init = function (page, render) {
    document.body.insertBefore(buildHeader(page), document.body.firstChild);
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
    Store.onChange = function () { setTimeout(App.announce, 0); };
    App.announce();
  };

  window.App = App;
})();
