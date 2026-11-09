/* Карта знаний: темы колонками-модулями, цвет — состояние, клик — подробности, «слабое звено» сверху.
   Граф берётся из Adaptive.topicGraph (порядок уроков + DATA.topicLinks). Подключён только в progress.html. */
(function () {
  var K = {};
  var LABEL = { locked: 'Закрыта', new: 'Новая', weak: 'Слабая', normal: 'В норме', mastered: 'Освоена' };
  var ORDER = ['mastered', 'normal', 'weak', 'new', 'locked'];

  K.render = function () {
    var el = App.el, graph = Adaptive.topicGraph(), nodes = {}, buttons = {}, selected = null;
    DATA.topics.forEach(function (t) { nodes[t.id] = Adaptive.topicNode(t); });

    function title(id) { var t = Adaptive.topic(id); return t ? t.title : id; }
    function daysTo(key) { return Math.round((new Date(key + 'T12:00:00') - new Date(Store.dateKey() + 'T12:00:00')) / 86400000); }

    var detail = el('div', { class: 'map-detail', 'aria-live': 'polite' });
    var section = el('section', { class: 'card fade-in map', id: 'map' }, [
      el('h2', { text: 'Карта знаний' }),
      el('p', { class: 'muted', text: 'Темы идут сверху вниз: каждая опирается на предыдущую. Нажми на тему — увидишь, на что она опирается и что на ней держится.' })
    ]);

    // ---------- легенда со счётчиками ----------
    var counts = {};
    DATA.topics.forEach(function (t) { counts[nodes[t.id].key] = (counts[nodes[t.id].key] || 0) + 1; });
    section.appendChild(el('div', { class: 'map-legend' }, ORDER.filter(function (k) { return counts[k]; }).map(function (k) {
      return el('span', { class: 'map-key st-' + k }, [LABEL[k] + ' · ' + counts[k]]);
    }).concat([el('span', { class: 'map-key-note', text: '🔁 пора повторить · 📓 есть ошибки' })])));

    // ---------- слабое звено ----------
    var key = Adaptive.keystone();
    if (key) {
      section.appendChild(el('div', { class: 'map-insight' }, [
        el('span', {}, [el('b', { text: '⚠ Слабое звено: «' + key.topic.title + '». ' }),
          'От неё напрямую зависят ' + key.count + ' ' + (key.count < 5 ? 'темы' : 'тем') + ', поэтому подтянуть её стоит в первую очередь.']),
        el('button', { class: 'btn btn-soft btn-sm', type: 'button', text: 'Показать', onclick: function () { select(key.topic.id, true); } })
      ]));
    }

    section.appendChild(detail);

    // ---------- сетка модулей ----------
    function nodeButton(t) {
      var n = nodes[t.id], marks = [];
      if (n.due) marks.push('🔁');
      if (n.nb) marks.push('📓 ' + n.nb);
      var sub = n.key === 'locked' ? '🔒 закрыта' : (n.attempts ? Math.round(n.acc * 100) + '% · ответов ' + n.attempts : LABEL[n.key]);
      var b = el('button', { type: 'button', class: 'map-node st-' + n.key, 'aria-pressed': 'false', onclick: function () { select(t.id); } }, [
        el('b', { text: t.title }),
        el('small', { text: sub + (marks.length ? '  ' + marks.join(' ') : '') })
      ]);
      buttons[t.id] = b;
      return b;
    }

    var grid = el('div', { class: 'map-grid' });
    DATA.modules.forEach(function (m) {
      var chain = el('ol', { class: 'map-chain' });
      Adaptive.lessonsOfModule(m.id).forEach(function (l) {
        var t = Adaptive.topic(l.topic);
        if (t) chain.appendChild(el('li', {}, nodeButton(t)));
      });
      var block = Adaptive.block(m.blockId);
      grid.appendChild(el('div', { class: 'map-col' }, [
        el('h3', {}, [m.title, el('small', { class: 'muted', text: block && block.title !== m.title ? '  ' + block.title : '' })]),
        chain
      ]));
    });
    var logic = DATA.topics.filter(function (t) { return t.kind === 'logic'; });
    if (logic.length) {
      grid.appendChild(el('div', { class: 'map-col map-col-logic' }, [
        el('h3', {}, ['Логика', el('small', { class: 'muted', text: '  независимые темы' })]),
        el('div', { class: 'map-free' }, logic.map(nodeButton))
      ]));
    }
    section.appendChild(grid);

    // ---------- подробности выбранной темы ----------
    function chips(ids) {
      return el('span', { class: 'map-refs' }, ids.map(function (id) {
        return el('button', { type: 'button', class: 'map-ref st-' + nodes[id].key, text: title(id), onclick: function () { select(id, true); } });
      }));
    }

    function lockReason(t) {
      var l = Adaptive.lesson(t.lessonId), m = l && Adaptive.module(l.moduleId);
      if (!m) return 'Тема пока закрыта.';
      if (!Adaptive.blockUnlocked(m.blockId)) { var b = Adaptive.block(m.blockId), i = DATA.blocks.indexOf(b); return 'Откроется после блока «' + DATA.blocks[i - 1].title + '».'; }
      var list = Adaptive.lessonsOfModule(m.id), prev = list[list.indexOf(l) - 1];
      return prev ? 'Откроется после урока «' + prev.title + '».' : 'Тема пока закрыта.';
    }

    function renderDetail() {
      detail.innerHTML = '';
      if (!selected) {
        detail.appendChild(el('p', { class: 'muted', text: 'Выбери тему на карте: здесь появятся статус, точность, связи и что делать дальше.' }));
        return;
      }
      var t = Adaptive.topic(selected), n = nodes[selected], l = t.lessonId ? Adaptive.lesson(t.lessonId) : null;
      var m = l ? Adaptive.module(l.moduleId) : null, b = m ? Adaptive.block(m.blockId) : null;
      detail.appendChild(el('div', { class: 'map-dhead' }, [
        el('h3', { text: t.title }),
        el('span', { class: 'chip st-chip st-' + n.key, text: LABEL[n.key] })
      ]));
      detail.appendChild(el('p', { class: 'muted small', text: t.kind === 'logic' ? 'Раздел «Логика»' : (b && m && b.title !== m.title ? b.title + ' · ' : '') + (m ? m.title : '') }));

      var lines = [];
      if (n.key === 'locked') lines.push('🔒 ' + lockReason(t));
      else if (!n.attempts) lines.push('Ответов по теме ещё не было.');
      else lines.push('Ответов: ' + n.attempts + ' · точность ' + Math.round(n.acc * 100) + '%.');
      var r = Store.review(t.id);
      if (r && n.key !== 'locked') {
        var d = daysTo(r.due);
        lines.push(d <= 0 ? '🔁 Пора повторять' + (d < 0 ? ' (срок прошёл ' + (-d) + ' ' + App.dayWord(-d) + ' назад)' : '') + '.' : 'Следующее повторение: ' + (d === 1 ? 'завтра' : 'через ' + d + ' ' + App.dayWord(d)) + '.');
      }
      if (n.nb) lines.push('📓 В тетради ошибок: ' + n.nb + '.');
      lines.forEach(function (x) { detail.appendChild(el('p', { class: 'map-dline', text: x })); });

      var needs = graph.needs[selected], next = graph.unlocks[selected];
      var weakNeeds = needs.filter(function (id) { return nodes[id].key === 'weak'; });
      if (weakNeeds.length) detail.appendChild(el('p', { class: 'map-warn' }, ['⚠ Сначала подтяни: ', chips(weakNeeds), ' — на ней держится эта тема.']));
      if (needs.length) detail.appendChild(el('p', { class: 'map-dline' }, [el('b', { text: 'Опирается на: ' }), chips(needs)]));
      if (next.length) detail.appendChild(el('p', { class: 'map-dline' }, [el('b', { text: 'Открывает: ' }), chips(next)]));
      if (!needs.length && !next.length) detail.appendChild(el('p', { class: 'muted small', text: 'Эта тема самостоятельная: ни от чего не зависит и ничего не блокирует.' }));

      var acts = [];
      if (l && n.key !== 'locked') acts.push(el('a', { class: 'btn btn-soft btn-sm', href: 'lesson.html?id=' + l.id, text: Store.lesson(l.id).done ? 'Перечитать урок' : 'Открыть урок' }));
      if (n.key !== 'locked' && (t.kind === 'logic' || n.attempts || (l && Store.lesson(l.id).done))) acts.push(el('a', { class: 'btn btn-accent btn-sm', href: Adaptive.trainHref(t), text: 'Тренировать' }));
      if (n.due && t.tool !== 'excel') acts.push(el('a', { class: 'btn btn-ghost btn-sm', href: 'practice.html?mode=review', text: 'Повторить' }));
      if (n.nb) acts.push(el('a', { class: 'btn btn-ghost btn-sm', href: 'practice.html?mode=notebook', text: 'Ошибки' }));
      if (acts.length) detail.appendChild(el('div', { class: 'cta left' }, acts));
    }

    function select(id, reveal) {
      selected = selected === id && !reveal ? null : id;
      Object.keys(buttons).forEach(function (tid) {
        var b = buttons[tid];
        b.classList.toggle('selected', tid === selected);
        b.classList.toggle('rel-need', !!selected && graph.needs[selected].indexOf(tid) >= 0);
        b.classList.toggle('rel-next', !!selected && graph.unlocks[selected].indexOf(tid) >= 0);
        b.setAttribute('aria-pressed', tid === selected ? 'true' : 'false');
      });
      renderDetail();
      if (selected && detail.scrollIntoView) {
        var r = detail.getBoundingClientRect();
        if (r.top < 0 || r.bottom > window.innerHeight) detail.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      }
    }

    renderDetail();
    var start = App.param('topic');
    if (start && nodes[start]) select(start, true);
    return section;
  };

  window.KnowledgeMap = K;
})();
