/* Адаптивность: статусы тем, приоритеты, блокировки, подбор задач. Числа — в Rules, состояние — через Store. */
(function () {
  var A = {};

  function find(list, id) {
    for (var i = 0; i < (list || []).length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // ---------- доступ к данным ----------
  A.block = function (id) { return find(DATA.blocks, id); };
  A.module = function (id) { return find(DATA.modules, id); };
  A.lesson = function (id) { return find(DATA.lessons, id); };
  A.topic = function (id) { return find(DATA.topics, id); };
  A.exercise = function (id) { return find(DATA.exercises, id) || find(DATA.logic, id); };

  // Шаг кейса как обычная задача (id вида th5-08#2)
  A.casePart = function (ex, i) {
    var p = ex.parts[i], out = { id: ex.id + '#' + (i + 1), topic: ex.topic, lessonId: ex.lessonId, difficulty: ex.difficulty };
    Object.keys(p).forEach(function (k) { out[k] = p[k]; });
    return out;
  };

  A.lessonsOfModule = function (moduleId) {
    return (DATA.lessons || []).filter(function (l) { return l.moduleId === moduleId; });
  };

  A.lessonsOfBlock = function (blockId) {
    return (DATA.lessons || []).filter(function (l) {
      var m = A.module(l.moduleId);
      return m && m.blockId === blockId;
    });
  };

  A.isSheetLesson = function (lessonId) {
    var list = A.exercisesOfLesson(lessonId);
    return list.length > 0 && list.every(function (e) { return e.type === 'sheet'; });
  };

  A.exercisesOfLesson = function (lessonId) {
    return (DATA.exercises || []).filter(function (e) { return e.lessonId === lessonId; });
  };

  // ---------- блоки и уроки ----------
  A.blockStats = function (blockId) {
    var lessons = A.lessonsOfBlock(blockId);
    var done = lessons.filter(function (l) { return Store.lesson(l.id).done; }).length;
    return { total: lessons.length, done: done, pct: lessons.length ? Math.round(done / lessons.length * 100) : 0 };
  };

  // Блок «начат»: в нём есть пройденный урок или ответы по его темам
  A.blockStarted = function (blockId) {
    if (A.lessonsOfBlock(blockId).some(function (l) { return Store.lesson(l.id).done; })) return true;
    return (DATA.topics || []).some(function (t) { return t.blockId === blockId && Store.topic(t.id).attempts > 0; });
  };

  // «Липкое» правило: открытый однажды блок не закрывается, даже если в предыдущем появились новые уроки
  A.blockUnlocked = function (blockId) {
    var idx = DATA.blocks.indexOf(A.block(blockId));
    if (idx <= 0) return idx === 0;
    if (A.blockStarted(blockId)) return true;
    var prev = DATA.blocks[idx - 1];
    var s = A.blockStats(prev.id);
    return s.total > 0 && s.pct >= Rules.blockUnlockPercent && A.blockUnlocked(prev.id);
  };

  A.lessonUnlocked = function (lessonId) {
    var l = A.lesson(lessonId);
    if (!l) return false;
    var m = A.module(l.moduleId);
    if (!m || !A.blockUnlocked(m.blockId)) return false;
    if (!Rules.sequentialLessons) return true;
    var list = A.lessonsOfModule(l.moduleId);
    var i = list.indexOf(l);
    return i <= 0 || Store.lesson(list[i - 1].id).done;
  };

  A.nextLesson = function (lessonId) {
    var l = A.lesson(lessonId);
    var list = A.lessonsOfModule(l.moduleId);
    return list[list.indexOf(l) + 1] || null;
  };

  A.overallPct = function () {
    var total = 0, done = 0;
    DATA.blocks.forEach(function (b) { var s = A.blockStats(b.id); total += s.total; done += s.done; });
    return total ? Math.round(done / total * 100) : 0;
  };

  // ---------- статус темы ----------
  A.topicAccuracy = function (topicId) {
    var t = Store.topic(topicId);
    return t.attempts ? t.correct / t.attempts : null;
  };

  A.topicStatus = function (topicId) {
    var t = Store.topic(topicId), S = Rules.status;
    if (!t.attempts) return 'new';
    var recent = t.recent;
    var recentAcc = recent.length ? recent.reduce(function (a, b) { return a + b; }, 0) / recent.length : 0;
    if (t.priority >= S.weakPriority || (recent.length >= S.weakMinAttempts && recentAcc < S.weakAccuracy)) return 'weak';
    var lastN = recent.slice(-S.masteredLastN);
    var allRight = lastN.length >= S.masteredLastN && lastN.every(function (x) { return x === 1; });
    if (t.attempts >= S.masteredMinAttempts && t.correct / t.attempts >= S.masteredAccuracy && allRight && t.priority <= S.masteredMaxPriority) {
      return 'mastered';
    }
    return 'normal';
  };

  A.weakTopics = function () {
    return DATA.topics
      .filter(function (t) { return A.topicStatus(t.id) === 'weak'; })
      .map(function (t) { return { topic: t, priority: Store.topic(t.id).priority, accuracy: A.topicAccuracy(t.id) }; })
      .sort(function (a, b) { return b.priority - a.priority; });
  };

  // ---------- веса ----------
  A.topicWeight = function (topicId) {
    return Rules.weights.statusBase[A.topicStatus(topicId)] + Store.topic(topicId).priority * Rules.weights.perPriority;
  };

  A.exerciseWeight = function (ex) {
    var F = Rules.exerciseFactors, st = Store.exercise(ex.id);
    var f = 1;
    if (!st.seen) f *= F.neverSeen;
    if (st.last === 0) f *= F.lastWrong;
    if (st.seen && Store.now().getTime() - st.lastAt < F.recentHours * 3600000) f *= F.seenRecently;
    return A.topicWeight(ex.topic) * f;
  };

  function weightedIndex(weights, rng) {
    var total = weights.reduce(function (a, b) { return a + b; }, 0);
    var r = rng() * total;
    for (var i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r < 0) return i;
    }
    return weights.length - 1;
  }

  // ---------- тренировка ----------
  // Темы, из которых можно брать задачи: урок пройден или по теме уже были ответы.
  A.availableTopics = function () {
    return DATA.topics.filter(function (t) {
      if (t.kind === 'logic') return false;
      // темы, где есть только задания-таблицы, решаются в excel.html и в обычную тренировку не попадают
      if (!(DATA.exercises || []).some(function (e) { return e.topic === t.id && e.type !== 'sheet'; })) return false;
      return (t.lessonId && Store.lesson(t.lessonId).done) || Store.topic(t.id).attempts > 0;
    });
  };

  A.exerciseCost = function (ex) { return Rules.training.minutesPerDifficulty[ex.difficulty] || 2; };

  // ---------- генератор вариантов (data/generators.js) ----------
  A.hasGenerators = function (topicId) { return !!(DATA.generators && (DATA.generators[topicId] || []).length); };

  // Случайности для шаблона: pick / int / chance поверх rng
  function genHelper(rng) {
    var H = Object.create(DATA.genHelpers || {});
    H.pick = function (arr) { return arr[Math.floor(rng() * arr.length)]; };
    H.int = function (a, b) { return a + Math.floor(rng() * (b - a + 1)); };
    H.chance = function (p) { return rng() < p; };
    return H;
  }

  function shuffled(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; }
    return a;
  }

  // Делает задачу из шаблона: статистика копится по id шаблона ('gen-<id>'), тема — общая с обычными задачами
  A.makeFromTemplate = function (topicId, tpl, rng) {
    rng = rng || Math.random;
    var s = tpl.make(genHelper(rng)), t = A.topic(topicId) || {}, r6 = function (x) { return Math.round(x * 1e6) / 1e6; };
    var ex = { id: 'gen-' + tpl.id, topic: topicId, lessonId: t.lessonId, type: s.type, difficulty: tpl.d, question: s.q, steps: s.steps, generated: true };
    if (s.h) ex.hints = s.h;
    if (s.type === 'sheet') {
      ex.sheet = { cells: s.cells, fmt: s.fmt || {} };
      ex.expect = s.expect;
      ex.solutions = s.sol.map(function (x) { return { at: x[0], formula: x[1], to: x[2] }; });
      ex.vary = s.vary || [];
      if (s.tol != null) ex.tolerance = s.tol;
      if (s.m) ex.mistake = { cell: s.m[0], value: s.m[1], text: s.m[2] };
    } else if (s.type === 'choice') {
      var order = shuffled(s.o.map(function (_, i) { return i; }), rng);
      ex.options = order.map(function (i) { return s.o[i]; });
      ex.answer = order.indexOf(s.a);
      if (s.m) ex.mistake = { option: s.m[0] === s.a ? null : order.indexOf(s.m[0]), text: s.m[1] };
    } else {
      ex.answer = r6(s.a);
      ex.tolerance = s.tol || 0;
      if (s.unit) ex.unit = s.unit;
      if (s.m) {
        var mt = s.m[2] != null ? s.m[2] : ex.tolerance;
        // если «ошибочное» число случайно совпало с ответом — оставляем только текст
        ex.mistake = { text: s.m[1] };
        if (Math.abs(s.m[0] - ex.answer) > Math.max(mt, ex.tolerance) + 1e-9) { ex.mistake.value = r6(s.m[0]); ex.mistake.tolerance = mt; }
      }
    }
    return ex;
  };

  // Новый вариант задачи по теме; шаблоны с ошибкой и ещё не решавшиеся — чаще (те же множители, что у задач)
  A.generate = function (topicId, rng, skip) {
    rng = rng || Math.random;
    var list = ((DATA.generators || {})[topicId] || []).filter(function (g) { return !skip || !skip(g); });
    if (!list.length) return null;
    var tpl = list[weightedIndex(list.map(function (g) { return A.exerciseWeight({ id: 'gen-' + g.id, topic: topicId }); }), rng)];
    return A.makeFromTemplate(topicId, tpl, rng);
  };

  // ---------- цели и достижения ----------
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  // Начало календарной недели (Rules.goals.weekStart) для даты
  function weekStartOf(key) {
    var p = key.split('-'), d = new Date(+p[0], +p[1] - 1, +p[2], 12);
    return Store.addDays(key, -((d.getDay() - Rules.goals.weekStart + 7) % 7));
  }

  // Цель недели: сколько дней с занятиями на этой (календарной) неделе против цели Store.settings().weekGoalDays
  A.weekGoal = function (key) {
    key = key || Store.dateKey();
    var goal = Store.settings().weekGoalDays, start = weekStartOf(key), days = Store.days(), min = Rules.streak.minAnswersPerDay;
    var list = [], done = 0, possible = 0;
    for (var i = 0; i < 7; i++) {
      var k = Store.addDays(start, i), d = days[k], active = !!(d && d.answered >= min);
      if (active) done++; else if (k >= key) possible++;
      list.push({ key: k, active: active, today: k === key, future: k > key });
    }
    return { goal: goal, done: done, met: done >= goal, left: Math.max(0, goal - done), possible: possible, reachable: done + possible >= goal, days: list };
  };

  // Сколько календарных недель выполнено: дней с занятиями не меньше max(цель, Rules.goals.achievementMinDays) — занизить цель нельзя
  A.goalWeeksMet = function () {
    var days = Store.days(), need = Math.max(Store.settings().weekGoalDays, Rules.goals.achievementMinDays), min = Rules.streak.minAnswersPerDay, weeks = {};
    Object.keys(days).forEach(function (k) {
      var d = days[k];
      if (!DATE_RE.test(k) || !d || !(d.answered >= min)) return;
      var w = weekStartOf(k);
      weeks[w] = (weeks[w] || 0) + 1;
    });
    return Object.keys(weeks).filter(function (w) { return weeks[w] >= need; }).length;
  };

  // Метрики для достижений (DATA.achievements[].metric)
  A.METRICS = {
    streakBest: function () { return Store.streak().best; },
    activeDays: function () {
      var days = Store.days(), min = Rules.streak.minAnswersPerDay;
      return Object.keys(days).filter(function (k) { return DATE_RE.test(k) && days[k] && days[k].answered >= min; }).length;
    },
    cleanRun: function () { return Store.counts().runBest; },
    unaided: function () { return Store.counts().unaided; },
    variants: function () { return Store.counts().variants; },
    // уроки, отмеченные по диагностике (placed), в достижениях не считаются
    lessons: function () { return (DATA.lessons || []).filter(function (l) { var s = Store.lesson(l.id); return s.done && !s.placed; }).length; },
    lessonsPerfect: function () { return (DATA.lessons || []).filter(function (l) { var s = Store.lesson(l.id); return s.best >= 100 && !s.placed; }).length; },
    blocks: function () { return DATA.blocks.filter(function (b) { var s = A.blockStats(b.id); return s.total > 0 && s.pct >= 100 && A.lessonsOfBlock(b.id).some(function (l) { return !Store.lesson(l.id).placed; }); }).length; },
    mastered: function () { return DATA.topics.filter(function (t) { return A.topicStatus(t.id) === 'mastered'; }).length; },
    notebookCleared: function () { return Store.notebookCleared(); },
    reviewStrong: function () {
      var strong = Rules.review.intervals.length - 2; // шаг «через три недели» и дальше
      return Store.reviewTopics().filter(function (id) { var r = Store.review(id); return r && r.step >= strong; }).length;
    },
    logicSolved: function () { return A.logicProgress().solved; },
    goalWeeks: function () { return A.goalWeeksMet(); },
    // честно: дошёл до итога по шагам, в бюджете есть доход, в шаге 2 подушка указана (число или «нет подушки»)
    finplan: function () {
      var p = Store.finplan(), income = Store.budget().income.reduce(function (a, l) { return a + (+l.amount || 0); }, 0);
      return p.reached >= Rules.finplan.steps && p.cushionSet && income > 0 ? 1 : 0;
    },
    exams: function () { return DATA.blocks.filter(function (b) { return Store.exam(b.id).passed; }).length; }
  };

  // Все достижения с текущим значением, прогрессом и датой получения
  A.achievements = function () {
    var vals = {}, got = Store.achievements();
    return (DATA.achievements || []).map(function (a) {
      if (!(a.metric in vals)) vals[a.metric] = A.METRICS[a.metric] ? A.METRICS[a.metric]() : 0;
      var v = vals[a.metric], on = got[a.id] || null;
      return { id: a.id, group: a.group, icon: a.icon, title: a.title, desc: a.desc, metric: a.metric, target: a.target,
        value: v, unlockedOn: on, done: !!on || v >= a.target, pct: on ? 100 : Math.min(100, Math.floor(Math.min(v, a.target) / a.target * 100)) };
    });
  };

  // Записать новые достижения (метрика достигла порога) и вернуть их; полученное остаётся навсегда
  A.checkAchievements = function () {
    var today = Store.dateKey(), fresh = [];
    A.achievements().forEach(function (a) {
      if (!a.unlockedOn && a.value >= a.target) { Store.unlockAchievement(a.id, today); a.unlockedOn = today; fresh.push(a); }
    });
    return fresh;
  };

  // ---------- карта знаний ----------
  // Граф тем: needs[id] — на что опирается тема, unlocks[id] — что на ней держится. Связи внутри модуля —
  // по порядку уроков, между модулями — DATA.topicLinks (data/map.js)
  A.topicGraph = function () {
    var needs = {}, unlocks = {};
    DATA.topics.forEach(function (t) { needs[t.id] = []; unlocks[t.id] = []; });
    function link(from, to) {
      if (!needs[to] || !unlocks[from] || from === to || needs[to].indexOf(from) >= 0) return;
      needs[to].push(from);
      unlocks[from].push(to);
    }
    DATA.modules.forEach(function (m) {
      var ls = A.lessonsOfModule(m.id);
      for (var i = 1; i < ls.length; i++) link(ls[i - 1].topic, ls[i].topic);
    });
    (DATA.topicLinks || []).forEach(function (l) { link(l[0], l[1]); });
    return { needs: needs, unlocks: unlocks };
  };

  // Состояние темы на карте: locked (урок закрыт) / new / weak / normal / mastered; due — пора повторять; nb — ошибок в тетради
  A.topicNode = function (t) {
    var key, locked = t.kind !== 'logic' && !!t.lessonId && !A.lessonUnlocked(t.lessonId);
    key = locked ? 'locked' : A.topicStatus(t.id);
    var r = Store.review(t.id);
    return { key: key, acc: A.topicAccuracy(t.id), attempts: Store.topic(t.id).attempts,
      due: !!(r && r.due <= Store.dateKey() && key !== 'locked'),
      nb: Store.notebook().filter(function (n) { return n.topicId === t.id; }).length };
  };

  // Слабое звено: слабая тема, от которой напрямую зависит больше всего тем (не меньше Rules.map.keystoneMinUnlocks)
  A.keystone = function () {
    var g = A.topicGraph(), best = null;
    DATA.topics.forEach(function (t) {
      if (A.topicStatus(t.id) !== 'weak') return;
      var n = g.unlocks[t.id].length;
      if (n >= Rules.map.keystoneMinUnlocks && (!best || n > best.count)) best = { topic: t, count: n };
    });
    return best;
  };

  // ---------- сводка недели ----------
  function plural(n, one, few, many) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? one : (a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many);
  }

  // Ссылка «Тренировать» для темы (так же, как на странице «Прогресс»)
  A.trainHref = function (t) {
    return t.kind === 'logic' ? 'practice.html?mode=series&topic=' + t.id : (t.tool === 'excel' ? 'excel.html?topic=' : 'practice.html?topic=') + t.id;
  };

  // Дни окна: count дней, самый новый — на from дней раньше key (from = 0 — сегодня). От старых к новым
  function keysBack(key, from, count) {
    var out = [];
    for (var i = from + count - 1; i >= from; i--) out.push(Store.addDays(key, -i));
    return out;
  }

  // Точность по теме: верные без подсказки — 1, с подсказкой — Rules.hints.recentCredit
  function topicAcc(v) { return v.a ? (v.c + v.h * Rules.hints.recentCredit) / v.a : null; }

  function aggregate(keys) {
    var days = Store.days(), r = { answered: 0, correct: 0, active: 0, cleared: 0, hinted: 0, topics: {}, perDay: [] };
    keys.forEach(function (k) {
      var d = days[k] || {}, ans = +d.answered || 0, cor = +d.correct || 0;
      r.answered += ans;
      r.correct += cor;
      if (ans >= Rules.streak.minAnswersPerDay) r.active++;
      r.cleared += Store.dayCleared(k);
      r.perDay.push({ key: k, answered: ans, correct: cor });
      var tp = Store.dayTopics(k);
      Object.keys(tp).forEach(function (id) {
        var v = r.topics[id] || (r.topics[id] = { a: 0, c: 0, h: 0 });
        v.a += tp[id].a; v.c += tp[id].c; v.h += tp[id].h;
        r.hinted += tp[id].h;
      });
    });
    r.acc = r.answered ? r.correct / r.answered : null;
    return r;
  }

  // Сводка: последние Rules.week.days дней (включая key) против предыдущих стольких же
  A.weekSummary = function (key) {
    key = key || Store.dateKey();
    var W = Rules.week, n = W.days;
    var curKeys = keysBack(key, 0, n), prevKeys = keysBack(key, n, n);
    var cur = aggregate(curKeys), prev = aggregate(prevKeys);
    var rows = [], up = [], down = [], shaky = [];

    Object.keys(cur.topics).forEach(function (id) {
      var t = A.topic(id);
      if (!t) return;
      var c = cur.topics[id], p = prev.topics[id] || { a: 0, c: 0, h: 0 }, ca = topicAcc(c), pa = p.a ? topicAcc(p) : null;
      var row = { topic: t, answered: c.a, acc: ca, prevAnswered: p.a, prevAcc: pa, delta: null };
      if (pa != null && c.a >= W.minAnswers && p.a >= W.minAnswers) {
        row.delta = ca - pa;
        if (row.delta >= W.deltaPct) up.push(row); else if (row.delta <= -W.deltaPct) down.push(row);
      }
      if (c.a >= W.minAnswers && ca < Rules.status.weakAccuracy) shaky.push(row);
      rows.push(row);
    });
    rows.sort(function (a, b) { return b.answered - a.answered; });
    up.sort(function (a, b) { return b.delta - a.delta; });
    down.sort(function (a, b) { return a.delta - b.delta; });
    shaky.sort(function (a, b) { return a.acc - b.acc; });

    var lessons = (DATA.lessons || []).filter(function (l) {
      var at = Store.lesson(l.id).completedAt;
      if (!at) return false;
      var k = Store.dateKey(new Date(at));
      return k >= curKeys[0] && k <= curKeys[n - 1];
    });

    // советы: что сделать на следующей неделе (по важности)
    var recs = [], due = A.dueTopics().filter(function (x) { return x.topic.tool !== 'excel'; });
    if (!cur.answered) {
      recs.push({ text: 'За ' + n + ' ' + plural(n, 'день', 'дня', 'дней') + ' не было ни одного ответа. Начни с плана на сегодня: он соберёт повторение, ошибки и урок.', href: 'index.html', btn: 'К плану' });
    } else {
      if (due.length) recs.push({ text: 'Пора повторить ' + due.length + ' ' + plural(due.length, 'тему', 'темы', 'тем') + ': чем дольше пауза, тем больше забывается.', href: 'practice.html?mode=review', btn: 'Повторить' });
      var weakest = shaky[0] || down[0];
      if (weakest) {
        recs.push({ text: 'Подтяни «' + weakest.topic.title + '»: ' + (shaky[0] ? 'верных ответов за период ' : 'точность просела до ') + Math.round(weakest.acc * 100) + '%. Короткая тренировка по этой теме поможет.', href: A.trainHref(weakest.topic), btn: 'Тренировать' });
      }
      var nb = A.notebookEntries().length;
      if (nb) recs.push({ text: 'В тетради ошибок ' + nb + ' ' + plural(nb, 'задача', 'задачи', 'задач') + '. Разбери их, пока помнишь условия.', href: 'practice.html?mode=notebook', btn: 'Разобрать' });
      if (cur.active <= Math.floor(n / 3)) recs.push({ text: 'Дней с занятиями — ' + cur.active + ' из ' + n + '. Знания держатся лучше, когда занимаешься понемногу каждый день, а не долго раз в неделю.', href: null, btn: null });
    }
    if (!recs.length) recs.push({ text: 'Всё идёт хорошо. Держи ритм и иди по плану на сегодня.', href: 'index.html', btn: 'К плану' });

    return { days: n, from: curKeys[0], to: curKeys[n - 1], prevFrom: prevKeys[0], prevTo: prevKeys[n - 1],
      cur: cur, prev: prev, hasPrev: prev.answered > 0, rows: rows.slice(0, W.topicRows), up: up, down: down, shaky: shaky, lessons: lessons,
      recs: recs.slice(0, W.maxRecommendations) };
  };

  // ---------- план на сегодня ----------
  // Шаги дня по порядку: повторение → ошибки → урок → тренировка (если нечего повторять) → задача дня.
  // Отметки «выполнено» хранит Store.plan; выполненный шаг остаётся в списке, даже если работы по нему больше нет.
  function taskWord(n) {
    var a = n % 10, b = n % 100;
    return a === 1 && b !== 11 ? 'задача' : (a >= 2 && a <= 4 && (b < 12 || b > 14) ? 'задачи' : 'задач');
  }

  A.dailyPlan = function (key) {
    key = key || Store.dateKey();
    var done = Store.planState(key), P = Rules.plan, steps = [];
    function add(id, title, desc, minutes, href) { steps.push({ id: id, title: title, desc: desc, minutes: minutes, href: href, done: !!done[id] }); }

    var due = A.dueTopics().filter(function (x) { return x.topic.tool !== 'excel'; });
    if (due.length || done.review) {
      var rt = Math.min(due.length, Rules.review.maxTopics);
      add('review', 'Повторение', done.review ? 'сделано' : due.slice(0, Rules.review.homeShow).map(function (x) { return x.topic.title; }).join(' · ') + (due.length > Rules.review.homeShow ? ' · …' : ''),
        rt * Rules.review.perTopic * P.minutesPerTask, 'practice.html?mode=review');
    }

    var nb = A.notebookEntries();
    if (nb.length || done.notebook) {
      add('notebook', 'Тетрадь ошибок', done.notebook ? 'сделано' : nb.length + ' ' + taskWord(nb.length) + ' к повторному решению',
        Math.min(nb.length, Rules.notebook.sessionSize) * P.minutesPerTask, 'practice.html?mode=notebook');
    }

    var lessonRef = done.lesson && done.lesson.ref ? A.lesson(done.lesson.ref) : null;
    var next = (DATA.lessons || []).filter(function (l) { return A.lessonUnlocked(l.id) && !Store.lesson(l.id).done; })[0];
    if (done.lesson) add('lesson', 'Урок: ' + (lessonRef ? lessonRef.title : 'пройден'), 'сделано', 0, 'lesson.html?id=' + (lessonRef ? lessonRef.id : ''));
    else if (next) add('lesson', 'Урок: ' + next.title, next.minutes + ' мин · новая тема', next.minutes, 'lesson.html?id=' + next.id);

    if (done.train || (!due.length && !nb.length && A.availableTopics().length && !done.review && !done.notebook)) {
      add('train', 'Тренировка', done.train ? 'сделано' : 'слабые темы первыми', P.trainMinutes, 'practice.html');
    }

    add('puzzle', 'Задача дня', done.puzzle ? 'сделано' : 'головоломка на логику', done.puzzle ? 0 : P.puzzleMinutes, 'index.html#puzzle');

    var left = steps.filter(function (x) { return !x.done; });
    return { steps: steps, left: left, minutes: left.reduce(function (a, x) { return a + x.minutes; }, 0), total: steps.length, doneCount: steps.length - left.length };
  };

  A.nextPlanStep = function (key) { return A.dailyPlan(key).left[0] || null; };

  // ---------- повторение по расписанию ----------
  function daysBetween(a, b) {
    var pa = a.split('-'), pb = b.split('-');
    return Math.round((Date.UTC(+pb[0], +pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], +pa[1] - 1, +pa[2])) / 86400000);
  }

  // Темы, которые пора повторять (срок наступил): сначала самые просроченные, при равенстве — с меньшим шагом
  A.dueTopics = function () {
    var today = Store.dateKey();
    return Store.reviewTopics().map(function (id) { return { topic: A.topic(id), review: Store.review(id) }; })
      .filter(function (x) { return x.topic && x.review && x.review.due <= today; })
      .map(function (x) { x.late = daysBetween(x.review.due, today); return x; })
      .sort(function (a, b) { return b.late - a.late || a.review.step - b.review.step; });
  };

  // Ближайшее повторение среди тем, срок которых ещё не наступил: {topic, review, inDays} или null
  A.nextReview = function () {
    var today = Store.dateKey(), best = null;
    Store.reviewTopics().forEach(function (id) {
      var r = Store.review(id), t = A.topic(id);
      if (!t || !r || r.due <= today) return;
      if (!best || r.due < best.review.due) best = { topic: t, review: r, inDays: daysBetween(today, r.due) };
    });
    return best;
  };

  // n задач одной темы: те же веса, что везде; уже решённые верно — новыми вариантами; когда задачи кончились — вариантами
  A.reviewTasks = function (topicId, n, rng) {
    rng = rng || Math.random;
    var V = Rules.variants, t = A.topic(topicId);
    var pool = (t && t.kind === 'logic' ? (DATA.logic || []) : (DATA.exercises || [])).filter(function (e) { return e.topic === topicId && e.type !== 'sheet'; });
    var out = [], perTpl = {}, gens = A.hasGenerators(topicId);
    var free = function (g) { return (perTpl['gen-' + g.id] || 0) >= V.maxPerTemplate; };
    for (var guard = 0; out.length < n && guard < 50; guard++) {
      var ex = null;
      if (pool.length) { ex = pool[weightedIndex(pool.map(A.exerciseWeight), rng)]; pool.splice(pool.indexOf(ex), 1); }
      if (gens && V.enabled && (!ex || (A.isKnown(ex) && rng() < V.replaceKnown))) ex = A.generate(topicId, rng, free) || ex;
      if (!ex) break;
      if (ex.generated) perTpl[ex.id] = (perTpl[ex.id] || 0) + 1;
      out.push(ex);
    }
    return out.sort(function (a, b) { return a.difficulty - b.difficulty; });
  };

  // Сессия повторения: до maxTopics самых просроченных тем по perTopic задач, темы чередуются (по кругу).
  // Задания-таблицы (excel-темы) решаются в excel.html — их возвращаем отдельно в skipped
  A.reviewSession = function (rng) {
    var R = Rules.review, lists = [], skipped = [], topics = [];
    A.dueTopics().forEach(function (x) {
      if (x.topic.tool === 'excel') { skipped.push(x.topic); return; }
      if (topics.length >= R.maxTopics) return;
      var tasks = A.reviewTasks(x.topic.id, R.perTopic, rng);
      if (tasks.length) { lists.push(tasks); topics.push(x.topic); }
    });
    var tasks = [];
    for (var i = 0; lists.some(function (l) { return i < l.length; }); i++) {
      lists.forEach(function (l) { if (i < l.length) tasks.push(l[i]); });
    }
    return { tasks: tasks, topics: topics, skipped: skipped };
  };

  // ---------- тетрадь ошибок ----------
  // Запись тетради — задание-таблица? (такие решаются в excel.html)
  A.isSheetEntry = function (id) {
    if (id.indexOf('gen-') === 0) { var f = A.findTemplate(id.slice(4)); return !!f && (A.topic(f.topicId) || {}).tool === 'excel'; }
    return (A.exercise(id) || {}).type === 'sheet';
  };

  A.findTemplate = function (genId) {
    var tops = Object.keys(DATA.generators || {});
    for (var i = 0; i < tops.length; i++) {
      var list = DATA.generators[tops[i]];
      for (var j = 0; j < list.length; j++) if (list[j].id === genId) return { topicId: tops[i], tpl: list[j] };
    }
    return null;
  };

  // Задача для записи тетради. Обычная — как была; после первого верного повтора (Rules.notebook.variantAfterStreak)
  // заменяется новым вариантом той же темы и сложности, чтобы не отвечать по памяти. Сгенерированная — новый вариант шаблона.
  A.notebookTask = function (n, rng) {
    rng = rng || Math.random;
    if (n.id.indexOf('gen-') === 0) {
      var f = A.findTemplate(n.id.slice(4));
      return f ? A.makeFromTemplate(f.topicId, f.tpl, rng) : null;
    }
    var ex = A.exercise(n.id);
    if (!ex || ex.type === 'sheet') return ex || null;
    if (n.streak >= Rules.notebook.variantAfterStreak && A.hasGenerators(ex.topic)) {
      var all = DATA.generators[ex.topic], same = all.filter(function (g) { return g.d === ex.difficulty; }), pool = same.length ? same : all;
      return A.makeFromTemplate(ex.topic, pool[Math.floor(rng() * pool.length)], rng);
    }
    return ex;
  };

  // Записи тетради: сначала те, что ещё ни разу не решены повторно, потом самые давние. Задания-таблицы решаются в excel.html
  A.notebookEntries = function (topicId) {
    return Store.notebook().filter(function (n) { return !topicId || n.topicId === topicId; })
      .sort(function (a, b) { return a.streak - b.streak || a.lastAt - b.lastAt; });
  };

  A.notebookSession = function (topicId, rng) {
    var out = [];
    A.notebookEntries(topicId).forEach(function (n) {
      if (out.length >= Rules.notebook.sessionSize) return;
      var ex = A.notebookTask(n, rng);
      if (ex && ex.type !== 'sheet') out.push({ entry: n, ex: ex });
    });
    return out;
  };

  // Задачу, которую ученик уже решил верно, заменяем новым вариантом — чтобы не отвечать по памяти
  A.isKnown = function (ex) { var st = Store.exercise(ex.id); return st.seen > 0 && st.last === 1; };

  A.buildSession = function (opts) {
    var rng = opts.rng || Math.random;
    var T = Rules.training, V = Rules.variants;
    var topicIds = opts.topicId ? [opts.topicId] : A.availableTopics().map(function (t) { return t.id; });
    var pool = (DATA.exercises || []).filter(function (e) { return e.type !== 'sheet' && topicIds.indexOf(e.topic) >= 0; });
    var tasks = [], used = 0, perTopic = {}, perTpl = {};
    var tplFree = function (g) { return (perTpl['gen-' + g.id] || 0) >= V.maxPerTemplate; };
    function add(ex) {
      tasks.push(ex);
      used += A.exerciseCost(ex);
      perTopic[ex.topic] = (perTopic[ex.topic] || 0) + 1;
      if (ex.generated) perTpl[ex.id] = (perTpl[ex.id] || 0) + 1;
    }

    while (pool.length) {
      var fits = pool.filter(function (e) { return used + A.exerciseCost(e) <= opts.minutes; });
      if (!fits.length) break;
      var underCap = fits.filter(function (e) { return (perTopic[e.topic] || 0) < T.maxPerTopic; });
      var cands = underCap.length ? underCap : fits;
      var ex = cands[weightedIndex(cands.map(A.exerciseWeight), rng)];
      pool.splice(pool.indexOf(ex), 1);
      if (V.enabled && A.isKnown(ex) && A.hasGenerators(ex.topic) && rng() < V.replaceKnown) {
        var g = A.generate(ex.topic, rng, tplFree);
        if (g && used + A.exerciseCost(g) <= opts.minutes) ex = g;
      }
      add(ex);
    }

    // обычные задачи закончились, а время ещё есть — добираем новыми вариантами
    if (V.enabled) {
      var genTopics = topicIds.filter(A.hasGenerators);
      for (var guard = 0; genTopics.length && guard < V.maxFillTries; guard++) {
        var tid = genTopics[weightedIndex(genTopics.map(A.topicWeight), rng)];
        var gx = A.generate(tid, rng, tplFree);
        if (!gx || used + A.exerciseCost(gx) > opts.minutes) continue;
        add(gx);
      }
    }
    return { tasks: tasks, minutes: Math.round(used) };
  };

  // ---------- экзамен по блоку ----------
  A.examTopics = function (blockId) {
    return DATA.topics.filter(function (t) { return t.blockId === blockId && t.lessonId && t.tool !== 'excel'; });
  };

  A.examOpen = function (blockId) {
    var s = A.blockStats(blockId);
    return s.total > 0 && s.pct >= Rules.exam.openPercent && A.examTopics(blockId).length > 0;
  };

  // Excel-темы блока: из них в экзамен идут задания-таблицы
  A.examSheetTopics = function (blockId) {
    return DATA.topics.filter(function (t) { return t.blockId === blockId && t.lessonId && t.tool === 'excel'; });
  };

  // Смешанные задачи по темам блока: темы идут по кругу, по возможности новые варианты. Кейсы не входят.
  // Если в блоке есть Excel-темы, последние Rules.exam.sheetTasks задач — таблицы (по одной на тему)
  A.buildExam = function (blockId, rng) {
    rng = rng || Math.random;
    var E = Rules.exam, topics = shuffled(A.examTopics(blockId), rng), out = [], used = {};
    var sheets = shuffled(A.examSheetTopics(blockId), rng).slice(0, E.sheetTasks).map(function (t) {
      var g = A.generate(t.id, rng);
      if (g) return g;
      var pool = (DATA.exercises || []).filter(function (e) { return e.topic === t.id && e.type === 'sheet'; });
      return pool.length ? pool[Math.floor(rng() * pool.length)] : null;
    }).filter(Boolean);
    var limit = E.tasks - sheets.length;
    var fresh = function (g) { return used['gen-' + g.id]; };
    function next(t) {
      var g = A.generate(t.id, rng, fresh);
      if (g) { used[g.id] = true; return g; }
      var pool = (DATA.exercises || []).filter(function (e) { return e.topic === t.id && !used[e.id] && ['choice', 'number', 'text', 'spot'].indexOf(e.type) >= 0; });
      if (!pool.length) return null;
      var ex = pool[Math.floor(rng() * pool.length)];
      used[ex.id] = true;
      return ex;
    }
    for (var round = 0; round < E.maxPerTopic; round++) {
      topics.forEach(function (t) { if (out.length < limit) { var x = next(t); if (x) out.push(x); } });
    }
    sheets.sort(function (a, b) { return a.difficulty - b.difficulty; });
    return shuffled(out, rng).concat(sheets);
  };

  // ---------- входная диагностика ----------
  // Уроки диагностики: блоки Rules.placement.blocks, без Excel, в порядке данных
  A.placementLessons = function () {
    return (DATA.lessons || []).filter(function (l) {
      var m = A.module(l.moduleId), t = A.topic(l.topic);
      return m && Rules.placement.blocks.indexOf(m.blockId) >= 0 && !(t && t.tool === 'excel') && !A.isSheetLesson(l.id);
    });
  };

  // По tasksPerLesson задач на урок: лёгкие/средние, новые варианты генератора (разные шаблоны), иначе обычные задачи урока.
  // Кейсы и таблицы не берутся. Порядок — по урокам.
  A.buildPlacement = function (rng) {
    rng = rng || Math.random;
    var P = Rules.placement, out = [];
    var plain = function (e) { return ['choice', 'number', 'text', 'spot'].indexOf(e.type) >= 0; };
    A.placementLessons().forEach(function (l) {
      var picked = [], usedTpl = {}, usedId = {};
      var tpls = shuffled(((DATA.generators || {})[l.topic] || []).filter(function (g) { return g.d <= P.maxDifficulty; }), rng);
      tpls.forEach(function (g) {
        if (picked.length >= P.tasksPerLesson || usedTpl[g.id]) return;
        var ex = A.makeFromTemplate(l.topic, g, rng);
        if (!plain(ex)) return;
        usedTpl[g.id] = true; usedId[ex.id] = true; ex.lessonId = l.id; picked.push(ex);
      });
      var pool = A.exercisesOfLesson(l.id).filter(plain);
      var easy = shuffled(pool.filter(function (e) { return e.difficulty <= P.maxDifficulty; }), rng).concat(shuffled(pool.filter(function (e) { return e.difficulty > P.maxDifficulty; }), rng));
      easy.forEach(function (e) { if (picked.length < P.tasksPerLesson && !usedId[e.id]) { usedId[e.id] = true; picked.push(e); } });
      picked.sort(function (a, b) { return a.difficulty - b.difficulty; });
      out = out.concat(picked);
    });
    return out;
  };

  // Уроки с выполненным порогом: все задачи урока в диагностике решены верно (knownCorrect)
  A.placementKnown = function (results) {
    var by = {};
    results.forEach(function (r) { var x = by[r.lessonId] || (by[r.lessonId] = { n: 0, ok: 0 }); x.n++; if (r.correct) x.ok++; });
    return A.placementLessons().filter(function (l) { var x = by[l.id]; return x && x.n >= Rules.placement.tasksPerLesson && x.ok >= Rules.placement.knownCorrect; }).map(function (l) { return l.id; });
  };

  // Отмечает выбранные уроки пройденными: только подряд с начала модуля и только в открытых блоках. Возвращает id отмеченных
  A.applyPlacement = function (ids) {
    var marked = [];
    A.placementLessons().forEach(function (l) {
      var m = A.module(l.moduleId);
      if (ids.indexOf(l.id) < 0 || !A.blockUnlocked(m.blockId)) return;
      if (Store.markLessonKnown(l.id)) marked.push(l.id);
    });
    Store.setPlacement(marked);
    return marked;
  };

  // Показывать ли на главной приглашение: ни одного ответа, диагностики не было, не скрыто
  A.placementOffer = function () {
    var days = Store.days(), any = Object.keys(days).some(function (k) { return days[k] && days[k].answered > 0; });
    return !any && !Store.placement() && !Store.settings().placementHidden;
  };

  // ---------- логика дня ----------
  A.pickLogicDaily = function (dateKey, rng) {
    rng = rng || Math.random;
    var rec = Store.logicDaily(dateKey);
    var existing = rec && A.exercise(rec.exId);
    if (existing) return existing;

    var all = DATA.logic || [];
    if (!all.length) return null;
    var unseen = all.filter(function (e) { return !Store.exercise(e.id).seen; });
    var pool = unseen.length ? unseen : all;
    var ex = pool[weightedIndex(pool.map(A.exerciseWeight), rng)];
    Store.setLogicDaily(dateKey, { exId: ex.id, done: false });
    return ex;
  };

  // ---------- «Задача дня» (главная) и режим «Серия» ----------
  function dayNumber(key) { var p = key.split('-'); return Math.floor(Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000); }
  function gcd(a, b) { return b ? gcd(b, a % b) : a; }

  // Шаг по пулу: не меньше Rules.logic.dailyStep и взаимно простой с размером пула — соседние дни различаются, пока не пройден весь пул
  A.dailyStep = function (n) { var s = Rules.logic.dailyStep; while (gcd(s, n) !== 1) s++; return s; };

  A.dailyIndex = function (dateKey, offset) {
    var n = (DATA.logic || []).length;
    if (!n) return -1;
    return (dayNumber(dateKey) * A.dailyStep(n) + (offset || 0)) % n;
  };

  A.dailyPuzzle = function (dateKey, offset) {
    var i = A.dailyIndex(dateKey, offset);
    return i < 0 ? null : DATA.logic[i];
  };

  A.logicProgress = function () {
    var list = DATA.logic || [];
    return { total: list.length, solved: list.filter(function (e) { return Store.exercise(e.id).correct > 0; }).length };
  };

  A.logicTopics = function () {
    return DATA.topics.filter(function (t) { return t.kind === 'logic' && (DATA.logic || []).some(function (e) { return e.topic === t.id; }); });
  };

  // n задач темы: выбор по тем же весам, что и везде (слабые/новые/ошибочные чаще), порядок — от простых к сложным
  A.buildSeries = function (topicId, n, rng) {
    rng = rng || Math.random;
    var V = Rules.variants, pool = (DATA.logic || []).filter(function (e) { return e.topic === topicId; }), out = [], perTpl = {};
    var full = function (g) { return (perTpl['gen-' + g.id] || 0) >= Rules.logic.seriesMaxPerTemplate; };
    var variant = function () { var g = V.enabled ? A.generate(topicId, rng, full) : null; if (g) perTpl[g.id] = (perTpl[g.id] || 0) + 1; return g; };
    while (pool.length && out.length < n) {
      var ex = pool[weightedIndex(pool.map(A.exerciseWeight), rng)];
      pool.splice(pool.indexOf(ex), 1);
      if (A.isKnown(ex) && rng() < V.replaceKnown) ex = variant() || ex; // решённую верно заменяем новым вариантом
      out.push(ex);
    }
    while (out.length < n) { var more = variant(); if (!more) break; out.push(more); } // обычные кончились
    return out.map(function (e, i) { return { e: e, i: i }; })
      .sort(function (a, b) { return a.e.difficulty - b.e.difficulty || a.i - b.i; })
      .map(function (x) { return x.e; });
  };

  window.Adaptive = A;
})();
