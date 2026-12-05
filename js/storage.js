/* Единственный модуль, который работает с localStorage. Остальной код — только через window.Store. */
(function () {
  var KEY = 'financeSchool.v1';
  var state = null;
  var persistent = true;
  var Store = {};

  function blank() {
    return {
      version: 1,
      createdAt: Date.now(),
      lessons: {},     // id -> {done, best, attempts, completedAt}
      topics: {},      // id -> {attempts, correct, wrong, priority, recent[], lastAt, review:{step, due:'YYYY-MM-DD'}}
      exercises: {},   // id -> {seen, correct, wrong, last, lastAt}
      days: {},        // 'YYYY-MM-DD' -> {answered, correct, t?:{тема:[ответов, верно без подсказки, верно с подсказкой]}, cleared?}
      logic: {},       // 'YYYY-MM-DD' -> {exId, done, correct, hints}
      puzzle: {},      // 'YYYY-MM-DD' -> {offset} («Задача дня» на главной: сколько раз нажали «Следующая»)
      notebook: {},    // «Тетрадь ошибок»: id задачи -> {topicId, firstAt, lastAt, wrong, streak, q, mine, right, dk}
      budget: emptyBudget(), // «Мой бюджет»: {income:[{id,name,amount}], expenses:[{id,name,cat,amount}], goal:{name,target,saved,monthly,rate,inflation}}
      finplan: emptyFinplan(), // «Мой финансовый план»: {debts:[{id,name,balance,rate,payment}], cushionSaved, cushionMonths, extra, strategy, reached}
      achievements: {},// id достижения -> 'YYYY-MM-DD' (когда получено; остаётся навсегда)
      counts: { unaided: 0, variants: 0, run: 0, runBest: 0 }, // новые верные без подсказок, из них «новые варианты», серия подряд, лучшая серия
      placement: null, // входная диагностика: {date, known:[id уроков, отмеченных пройденными]}
      exams: {},       // экзамены: id блока -> {best, last, attempts, passed}
      plan: {},        // 'YYYY-MM-DD' -> {шаг: {ref}}: что из «Плана на сегодня» выполнено (review, notebook, lesson, train, puzzle)
      cleared: 0,      // сколько задач ушло из тетради (решены верно Rules.notebook.clearStreak раз подряд)
      settings: { trainingMinutes: Rules.training.defaultMinutes, solveFirst: Rules.solveFirst.defaultOn, weekGoalDays: Rules.goals.defaultDays, placementHidden: false }
    };
  }

  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }

  // ---------- «Мой бюджет»: пустая модель и очистка чужих данных ----------
  function emptyBudget() {
    var R = Rules.budget;
    return { income: [], expenses: [], goal: { name: '', target: 0, saved: 0, monthly: 0, rate: R.defaultRate, inflation: R.defaultInflation } };
  }

  function money(v, max) { v = +v; return isFinite(v) && v > 0 ? Math.round(Math.min(v, max) * 100) / 100 : 0; }

  function sanitizeBudget(raw) {
    var out = emptyBudget(), R = Rules.budget, seen = {};
    if (!isObj(raw)) return out;
    function lines(list, withCat) {
      var res = [];
      if (!Array.isArray(list)) return res;
      list.slice(0, R.maxLines).forEach(function (l, i) {
        if (!isObj(l)) return;
        var id = typeof l.id === 'string' && /^[\w-]{1,24}$/.test(l.id) && !seen[l.id] ? l.id : 'l' + i + Math.random().toString(36).slice(2, 6);
        seen[id] = true;
        var line = { id: id, name: typeof l.name === 'string' ? l.name.slice(0, R.nameMax) : '', amount: money(l.amount, R.maxAmount) };
        if (withCat) line.cat = R.categories.some(function (c) { return c.id === l.cat; }) ? l.cat : 'other';
        res.push(line);
      });
      return res;
    }
    out.income = lines(raw.income, false);
    out.expenses = lines(raw.expenses, true);
    if (isObj(raw.goal)) {
      var g = raw.goal;
      out.goal.name = typeof g.name === 'string' ? g.name.slice(0, R.nameMax) : '';
      out.goal.target = money(g.target, R.maxAmount);
      out.goal.saved = money(g.saved, R.maxAmount);
      out.goal.monthly = money(g.monthly, R.maxAmount);
      if (typeof g.rate === 'number' && isFinite(g.rate)) out.goal.rate = Math.round(Math.min(Math.max(g.rate, 0), R.maxRate) * 100) / 100;
      if (typeof g.inflation === 'number' && isFinite(g.inflation)) out.goal.inflation = Math.round(Math.min(Math.max(g.inflation, 0), R.maxRate) * 100) / 100;
    }
    return out;
  }

  // ---------- «Мой финансовый план» ----------
  function emptyFinplan() {
    return { debts: [], cushionSaved: 0, cushionMonths: Rules.finplan.cushionMonths.def, extra: 0, strategy: 'avalanche', reached: 0, cushionSet: false };
  }
  function sanitizeFinplan(raw) {
    var out = emptyFinplan(), R = Rules.finplan, seen = {};
    if (!isObj(raw)) return out;
    if (Array.isArray(raw.debts)) raw.debts.slice(0, R.maxDebts).forEach(function (d, i) {
      if (!isObj(d)) return;
      var id = typeof d.id === 'string' && /^[\w-]{1,24}$/.test(d.id) && !seen[d.id] ? d.id : 'd' + i + Math.random().toString(36).slice(2, 6);
      seen[id] = true;
      var rate = +d.rate;
      out.debts.push({ id: id, name: typeof d.name === 'string' ? d.name.slice(0, R.nameMax) : '', balance: money(d.balance, R.maxAmount),
        rate: isFinite(rate) && rate > 0 ? Math.round(Math.min(rate, R.maxRate) * 100) / 100 : 0, payment: money(d.payment, R.maxAmount) });
    });
    out.cushionSaved = money(raw.cushionSaved, R.maxAmount);
    out.extra = money(raw.extra, R.maxAmount);
    var m = Math.round(+raw.cushionMonths);
    if (isFinite(m)) out.cushionMonths = Math.min(Math.max(m, R.cushionMonths.min), R.cushionMonths.max);
    if (R.strategies.some(function (x) { return x.id === raw.strategy; })) out.strategy = raw.strategy;
    out.cushionSet = raw.cushionSet === true;
    var r = Math.floor(+raw.reached);
    out.reached = isFinite(r) ? Math.min(Math.max(r, 0), R.steps) : 0;
    return out;
  }

  // ---------- очистка вложенных записей: битая чинится или выбрасывается ----------
  function nn(v, d) { return typeof v === 'number' && isFinite(v) && v >= 0 ? v : (d || 0); }
  function cleanRecords(s) {
    var DATE = /^\d{4}-\d{2}-\d{2}$/;
    Object.keys(s.topics).forEach(function (id) {
      var t = s.topics[id];
      if (!isObj(t)) { delete s.topics[id]; return; }
      t.attempts = nn(t.attempts); t.correct = nn(t.correct); t.wrong = nn(t.wrong); t.lastAt = nn(t.lastAt);
      t.priority = typeof t.priority === 'number' && isFinite(t.priority) ? t.priority : 0;
      t.recent = Array.isArray(t.recent) ? t.recent.filter(function (x) { return typeof x === 'number' && isFinite(x); }) : [];
    });
    Object.keys(s.exercises).forEach(function (id) {
      var e = s.exercises[id];
      if (!isObj(e)) { delete s.exercises[id]; return; }
      e.seen = nn(e.seen); e.correct = nn(e.correct); e.wrong = nn(e.wrong); e.lastAt = nn(e.lastAt);
      e.last = typeof e.last === 'number' && isFinite(e.last) ? e.last : null;
    });
    Object.keys(s.lessons).forEach(function (id) {
      var l = s.lessons[id];
      if (!isObj(l)) { delete s.lessons[id]; return; }
      l.done = l.done === true; l.best = nn(l.best); l.attempts = nn(l.attempts); l.completedAt = nn(l.completedAt);
    });
    Object.keys(s.days).forEach(function (k) {
      var d = s.days[k];
      if (!DATE.test(k) || !isObj(d)) { delete s.days[k]; return; }
      d.answered = nn(d.answered); d.correct = nn(d.correct);
      if (d.t !== undefined && !isObj(d.t)) delete d.t;
      if (d.cleared !== undefined && typeof d.cleared !== 'number') delete d.cleared;
    });
    Object.keys(s.logic).forEach(function (k) { if (!isObj(s.logic[k])) delete s.logic[k]; });
    Object.keys(s.puzzle).forEach(function (k) { if (!isObj(s.puzzle[k])) delete s.puzzle[k]; });
    Object.keys(s.notebook).forEach(function (id) {
      var n = s.notebook[id];
      if (!isObj(n) || typeof n.topicId !== 'string') { delete s.notebook[id]; return; }
      n.firstAt = nn(n.firstAt); n.lastAt = nn(n.lastAt); n.wrong = nn(n.wrong, 1); n.streak = nn(n.streak);
    });
    Object.keys(s.plan).forEach(function (k) {
      if (!DATE.test(k) || !isObj(s.plan[k])) { delete s.plan[k]; return; }
      Object.keys(s.plan[k]).forEach(function (st) { if (!isObj(s.plan[k][st])) delete s.plan[k][st]; });
    });
  }

  function sanitize(raw) {
    var s = blank();
    if (!isObj(raw)) return s;
    ['lessons', 'topics', 'exercises', 'days', 'logic', 'puzzle', 'notebook', 'plan'].forEach(function (k) {
      if (isObj(raw[k])) s[k] = raw[k];
    });
    cleanRecords(s);
    if (typeof raw.cleared === 'number' && raw.cleared >= 0) s.cleared = raw.cleared;
    if (isObj(raw.exams)) Object.keys(raw.exams).forEach(function (id) {
      var e = raw.exams[id];
      if (isObj(e) && typeof e.best === 'number' && e.best >= 0 && e.best <= 100 && typeof e.passed === 'boolean') {
        s.exams[id] = { best: e.best, last: typeof e.last === 'number' ? e.last : e.best, attempts: typeof e.attempts === 'number' && e.attempts >= 0 ? Math.floor(e.attempts) : 1, passed: e.passed };
      }
    });
    // достижения: только {id: 'YYYY-MM-DD'}; счётчики — неотрицательные числа
    s.budget = sanitizeBudget(raw.budget);
    s.finplan = sanitizeFinplan(raw.finplan);
    s.achievements = {};
    if (isObj(raw.achievements)) Object.keys(raw.achievements).forEach(function (id) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(String(raw.achievements[id]))) s.achievements[id] = raw.achievements[id];
    });
    if (isObj(raw.counts)) Object.keys(s.counts).forEach(function (k) {
      if (typeof raw.counts[k] === 'number' && raw.counts[k] >= 0 && isFinite(raw.counts[k])) s.counts[k] = Math.floor(raw.counts[k]);
    });
    if (s.counts.runBest < s.counts.run) s.counts.runBest = s.counts.run;
    // расписание повторения: оставляем только корректное {step, due:'YYYY-MM-DD'}, иначе пересоздастся
    Object.keys(s.topics).forEach(function (id) {
      var t = s.topics[id], r = isObj(t) ? t.review : null;
      if (isObj(t) && r !== undefined && !(isObj(r) && typeof r.step === 'number' && r.step >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(String(r.due)))) delete t.review;
    });
    if (isObj(raw.placement) && /^\d{4}-\d{2}-\d{2}$/.test(String(raw.placement.date)) && Array.isArray(raw.placement.known)) {
      var seenK = {};
      s.placement = { date: raw.placement.date, known: raw.placement.known.filter(function (id) { if (typeof id !== 'string' || seenK[id]) return false; seenK[id] = 1; return true; }) };
    }
    if (isObj(raw.settings) && typeof raw.settings.placementHidden === 'boolean') s.settings.placementHidden = raw.settings.placementHidden;
    if (typeof raw.createdAt === 'number') s.createdAt = raw.createdAt;
    if (isObj(raw.settings) && Rules.training.allowedMinutes.indexOf(raw.settings.trainingMinutes) >= 0) {
      s.settings.trainingMinutes = raw.settings.trainingMinutes;
    }
    if (isObj(raw.settings) && typeof raw.settings.solveFirst === 'boolean') s.settings.solveFirst = raw.settings.solveFirst;
    if (isObj(raw.settings) && Rules.goals.allowedDays.indexOf(raw.settings.weekGoalDays) >= 0) s.settings.weekGoalDays = raw.settings.weekGoalDays;
    return s;
  }

  function backend() {
    try {
      var ls = window.localStorage;
      ls.setItem('__fs_test', '1');
      ls.removeItem('__fs_test');
      return ls;
    } catch (e) { return null; }
  }

  function load() {
    var ls = backend();
    persistent = !!ls;
    var raw = null;
    if (ls) {
      try { raw = JSON.parse(ls.getItem(KEY)); } catch (e) { raw = null; }
    }
    state = sanitize(raw);
  }

  function ensure() { if (!state) load(); return state; }

  function save() {
    var ls = backend();
    persistent = !!ls;
    if (!ls) return;
    try { ls.setItem(KEY, JSON.stringify(state)); } catch (e) { persistent = false; }
  }

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  // ---------- даты ----------
  Store.now = function () { return new Date(); };

  Store.dateKey = function (d) {
    d = d || Store.now();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  };

  function keyToDate(key) {
    var p = key.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2], 12);
  }

  Store.addDays = function (key, n) {
    var d = keyToDate(key);
    d.setDate(d.getDate() + n);
    return Store.dateKey(d);
  };

  Store.isPersistent = function () { ensure(); return persistent; };

  // ---------- чтение ----------
  Store.topic = function (id) {
    var t = ensure().topics[id];
    if (!t) return { attempts: 0, correct: 0, wrong: 0, priority: 0, recent: [], lastAt: 0 };
    return { attempts: t.attempts, correct: t.correct, wrong: t.wrong, priority: t.priority, recent: (t.recent || []).slice(), lastAt: t.lastAt };
  };

  // Расписание повторения темы. У тем, где ответы были до появления расписания, считаем «виртуально»:
  // шаг 0, срок — через Rules.review.intervals[0] дней после последнего ответа
  function virtualReview(t) {
    if (!t || !t.attempts) return null;
    return { step: 0, due: Store.addDays(Store.dateKey(new Date(t.lastAt || Store.now().getTime())), Rules.review.intervals[0]) };
  }

  Store.review = function (topicId) {
    var t = ensure().topics[topicId], r = t && (t.review || virtualReview(t));
    return r ? { step: r.step, due: r.due } : null;
  };

  // id тем, по которым уже были ответы (у них есть расписание)
  Store.reviewTopics = function () {
    var tp = ensure().topics;
    return Object.keys(tp).filter(function (id) { return tp[id].attempts > 0; });
  };

  Store.exercise = function (id) {
    var e = ensure().exercises[id];
    if (!e) return { seen: 0, correct: 0, wrong: 0, last: null, lastAt: 0 };
    return { seen: e.seen, correct: e.correct, wrong: e.wrong, last: e.last, lastAt: e.lastAt };
  };

  Store.lesson = function (id) {
    var l = ensure().lessons[id];
    if (!l) return { done: false, best: 0, attempts: 0, completedAt: 0 };
    return { done: !!l.done, best: l.best || 0, attempts: l.attempts || 0, completedAt: l.completedAt || 0, placed: !!l.placed };
  };

  Store.days = function () { return JSON.parse(JSON.stringify(ensure().days)); };

  Store.day = function (key) {
    var d = ensure().days[key];
    return d ? { answered: d.answered, correct: d.correct } : { answered: 0, correct: 0 };
  };

  // Разбивка дня по темам: {тема: {a: ответов, c: верно без подсказки, h: верно с подсказкой}}. Повреждённое пропускаем
  Store.dayTopics = function (key) {
    var d = ensure().days[key], out = {};
    if (!isObj(d) || !isObj(d.t)) return out;
    Object.keys(d.t).forEach(function (id) {
      var v = d.t[id];
      if (Array.isArray(v) && v.length === 3 && v.every(function (x) { return typeof x === 'number' && x >= 0; })) out[id] = { a: v[0], c: v[1], h: v[2] };
    });
    return out;
  };

  Store.dayCleared = function (key) {
    var d = ensure().days[key];
    return isObj(d) && typeof d.cleared === 'number' ? d.cleared : 0;
  };

  Store.settings = function () { return JSON.parse(JSON.stringify(ensure().settings)); };

  Store.logicDaily = function (key) {
    var r = ensure().logic[key];
    return r ? JSON.parse(JSON.stringify(r)) : null;
  };

  Store.puzzleOffset = function (key) {
    var p = ensure().puzzle[key];
    return p && typeof p.offset === 'number' ? p.offset : 0;
  };

  Store.totals = function () {
    var days = ensure().days, a = 0, c = 0;
    Object.keys(days).forEach(function (k) { a += days[k].answered; c += days[k].correct; });
    return { answered: a, correct: c };
  };

  // Хук для интерфейса (App ставит сюда проверку достижений): вызывается после записи ответа и зачтённого/нет урока
  Store.onChange = null;
  function fireChange() { if (typeof Store.onChange === 'function') { try { Store.onChange(); } catch (e) { /* интерфейс не должен ломать запись */ } } }

  // ---------- достижения ----------
  // «Мой бюджет»: чтение копией, запись — только через очистку (сумма ≥ 0, известные категории, ограниченные списки)
  Store.budget = function () { return JSON.parse(JSON.stringify(ensure().budget)); };
  Store.setBudget = function (b) { ensure().budget = sanitizeBudget(b); save(); };

  // «Мой финансовый план»: чтение копией, запись — через очистку
  Store.finplan = function () { return JSON.parse(JSON.stringify(ensure().finplan)); };
  Store.setFinplan = function (o) { ensure().finplan = sanitizeFinplan(o); save(); };

  Store.achievements = function () { return JSON.parse(JSON.stringify(ensure().achievements)); };
  Store.counts = function () { return JSON.parse(JSON.stringify(ensure().counts)); };
  Store.unlockAchievement = function (id, key) {
    var s = ensure();
    if (s.achievements[id]) return;
    s.achievements[id] = key;
    save();
  };

  // ---------- тетрадь ошибок ----------
  function clip(v, n) { return v == null ? null : String(v).slice(0, n); }

  // Результат по задаче из тетради: верно — серия растёт (и задача уходит), неверно — серия с нуля
  function noteResult(s, id, ok, now, hinted) {
    var n = s.notebook[id];
    if (!n) return;
    n.lastAt = now;
    if (ok && hinted) return; // верно, но с подсказкой: серию не двигаем
    if (ok) {
      n.streak = (n.streak || 0) + 1;
      if (n.streak >= Rules.notebook.clearStreak) {
        delete s.notebook[id]; s.cleared = (s.cleared || 0) + 1;
        var dk = Store.dateKey(), dd = s.days[dk] || (s.days[dk] = { answered: 0, correct: 0 });
        dd.cleared = (dd.cleared || 0) + 1;
      }
    } else {
      n.streak = 0;
      n.wrong = (n.wrong || 0) + 1;
    }
  }

  Store.notebook = function () {
    var nb = ensure().notebook;
    return Object.keys(nb).map(function (id) {
      var n = nb[id];
      return { id: id, topicId: n.topicId, firstAt: n.firstAt || 0, lastAt: n.lastAt || 0, wrong: n.wrong || 1, streak: n.streak || 0,
        q: n.q || '', mine: n.mine == null ? null : n.mine, right: n.right || '', dk: !!n.dk };
    });
  };

  Store.notebookCleared = function () { return ensure().cleared || 0; };

  // Результат повторного решения «другим вариантом» (id — запись в тетради)
  Store.notebookResult = function (id, correct, hinted) {
    noteResult(ensure(), id, !!correct, Store.now().getTime(), !!hinted);
    save();
  };

  Store.notebookDismiss = function (id) {
    delete ensure().notebook[id];
    save();
  };

  // ---------- запись ----------
  // a: {exId, topicId, correct, dontKnow, q?, mine?, right?, skipNotebook?} — q/mine/right нужны для тетради ошибок
  Store.recordAnswer = function (a) {
    var s = ensure();
    var ok = !!a.correct && !a.dontKnow;
    var hinted = ok && (a.hints || 0) > 0; // верно, но с подсказкой (Rules.hints)
    var now = Store.now().getTime();
    var P = Rules.priority;

    var t = s.topics[a.topicId];
    if (!t) t = s.topics[a.topicId] = { attempts: 0, correct: 0, wrong: 0, priority: 0, recent: [], lastAt: 0 };
    var rv = t.review || virtualReview(t); // расписание до этого ответа
    t.attempts++;
    if (ok) t.correct++; else t.wrong++;
    t.priority = clamp(t.priority + (ok ? (hinted ? Rules.hints.priorityOnCorrect : P.onCorrect) : (a.dontKnow ? P.onDontKnow : P.onWrong)), P.min, P.max);
    t.recent.push(hinted ? Rules.hints.recentCredit : (ok ? 1 : 0));
    while (t.recent.length > Rules.status.recentWindow) t.recent.shift();
    t.lastAt = now;

    // Расписание: ошибка — повтор завтра с шага 0; верно в срок (или позже) — шаг вперёд; верно раньше срока — без изменений
    var today = Store.dateKey(), I = Rules.review.intervals;
    if (!ok || !rv) rv = { step: 0, due: Store.addDays(today, I[0]) };
    else if (!hinted && rv.due <= today) { var st = Math.min(rv.step + 1, I.length - 1); rv = { step: st, due: Store.addDays(today, I[st]) }; }
    t.review = { step: rv.step, due: rv.due };

    var prevLast = s.exercises[a.exId] ? s.exercises[a.exId].last : null; // как решалась раньше (для «новых» решений)
    var e = s.exercises[a.exId];
    if (!e) e = s.exercises[a.exId] = { seen: 0, correct: 0, wrong: 0, last: null, lastAt: 0 };
    e.seen++;
    if (ok) e.correct++; else e.wrong++;
    e.last = hinted ? Rules.hints.recentCredit : (ok ? 1 : 0);
    e.lastAt = now;

    // счётчики достижений: считаем НОВЫЕ верные решения без подсказок. Повтор уже решённой верно задачи ни в счёт, ни в обрыв серии;
    // варианты генератора (id gen-…) всегда новые. Ошибка, «Не знаю» и подсказка обрывают серию
    var isGen = a.exId.indexOf('gen-') === 0, fresh = isGen || prevLast !== 1, c = s.counts;
    if (!ok || hinted) c.run = 0;
    else if (fresh) {
      c.unaided++; c.run++;
      if (c.run > c.runBest) c.runBest = c.run;
      if (isGen) c.variants++;
    }

    var key = Store.dateKey();
    var d = s.days[key];
    if (!d) d = s.days[key] = { answered: 0, correct: 0 };
    d.answered++;
    if (ok) d.correct++;
    // разбивка дня по темам (для сводки недели) и подрезка старой разбивки
    if (!isObj(d.t)) d.t = {};
    var dt = Array.isArray(d.t[a.topicId]) ? d.t[a.topicId] : (d.t[a.topicId] = [0, 0, 0]);
    dt[0]++;
    if (ok) dt[hinted ? 2 : 1]++;
    var oldest = Store.addDays(key, -Rules.week.keepTopicDays);
    Object.keys(s.days).forEach(function (k) { if (k < oldest && isObj(s.days[k]) && s.days[k].t) delete s.days[k].t; });

    if (!a.skipNotebook) {
      var nb = s.notebook[a.exId];
      if (!ok) {
        if (!nb) nb = s.notebook[a.exId] = { topicId: a.topicId, firstAt: now, wrong: 0, streak: 0 };
        nb.wrong = (nb.wrong || 0) + 1;
        nb.streak = 0;
        nb.lastAt = now;
        nb.dk = !!a.dontKnow;
        if (a.q != null) nb.q = clip(a.q, Rules.notebook.maxText);
        nb.mine = a.dontKnow ? null : clip(a.mine, Rules.notebook.maxText);
        if (a.right != null) nb.right = clip(a.right, Rules.notebook.maxText);
      } else if (nb) {
        noteResult(s, a.exId, true, now, hinted);
      }
    }
    save();
    fireChange();
  };

  // ---------- план на сегодня ----------
  function markPlan(s, key, step, ref) {
    if (!isObj(s.plan[key])) s.plan[key] = {};
    s.plan[key][step] = { ref: ref || null };
    var keys = Object.keys(s.plan).sort();
    while (keys.length > Rules.plan.keepDays) delete s.plan[keys.shift()];
  }

  Store.planDone = function (key, step, ref) { markPlan(ensure(), key, step, ref); save(); };

  Store.planState = function (key) {
    var p = ensure().plan[key];
    return isObj(p) ? JSON.parse(JSON.stringify(p)) : {};
  };

  Store.completeLesson = function (id, percent, passed) {
    var s = ensure();
    var l = s.lessons[id] || (s.lessons[id] = { done: false, best: 0, attempts: 0, completedAt: 0 });
    l.attempts++;
    l.best = Math.max(l.best, percent);
    if (passed && !l.done) { l.done = true; l.completedAt = Store.now().getTime(); }
    if (passed && l.placed) delete l.placed; // честно пройден заново — теперь считается в достижениях
    if (passed) markPlan(s, Store.dateKey(), 'lesson', id);
    save();
    fireChange();
  };

  // Урок «уже знаю» по диагностике: считается пройденным, но только подряд с начала модуля (предыдущий урок уже пройден).
  // best = Rules.placement.bestOnPlaced (зачёт, не 100%: «идеально» не засчитываем), attempts не растёт, completedAt = сейчас, placed: true.
  // Возвращает true, если урок отмечен.
  Store.markLessonKnown = function (id) {
    var s = ensure(), l = (DATA.lessons || []).filter(function (x) { return x.id === id; })[0];
    if (!l || (s.lessons[id] && s.lessons[id].done)) return false;
    var list = DATA.lessons.filter(function (x) { return x.moduleId === l.moduleId; }), i = list.indexOf(l);
    if (i > 0 && !(s.lessons[list[i - 1].id] && s.lessons[list[i - 1].id].done)) return false;
    var r = s.lessons[id] || (s.lessons[id] = { done: false, best: 0, attempts: 0, completedAt: 0 });
    r.done = true; r.placed = true;
    r.best = Math.max(r.best || 0, Rules.placement.bestOnPlaced);
    r.completedAt = Store.now().getTime();
    save();
    fireChange();
    return true;
  };

  Store.placement = function () {
    var p = ensure().placement;
    return isObj(p) ? { date: p.date, known: p.known.slice() } : null;
  };
  Store.setPlacement = function (known) {
    ensure().placement = { date: Store.dateKey(), known: known.slice() };
    save();
  };
  Store.lessonPlaced = function (id) { var l = ensure().lessons[id]; return !!(l && l.done && l.placed); };

  // Экзамен по блоку: лучший результат и «сдан» остаются навсегда
  Store.exam = function (id) {
    var e = ensure().exams[id];
    return isObj(e) ? { best: e.best, last: e.last, attempts: e.attempts, passed: e.passed } : { best: 0, last: 0, attempts: 0, passed: false };
  };

  Store.recordExam = function (id, percent) {
    var s = ensure(), e = s.exams[id] || (s.exams[id] = { best: 0, last: 0, attempts: 0, passed: false });
    e.attempts++;
    e.last = percent;
    e.best = Math.max(e.best, percent);
    if (percent >= Rules.exam.passPercent) e.passed = true;
    save();
    fireChange();
  };

  Store.setSetting = function (k, v) {
    ensure().settings[k] = v;
    save();
  };

  Store.setLogicDaily = function (key, patch) {
    var s = ensure();
    var cur = isObj(s.logic[key]) ? s.logic[key] : {};
    s.logic[key] = Object.assign({}, cur, patch);
    save();
  };

  Store.setPuzzleOffset = function (key, n) {
    ensure().puzzle[key] = { offset: n };
    save();
  };

  // ---------- серия дней ----------
  Store.streak = function () {
    var days = ensure().days, min = Rules.streak.minAnswersPerDay;
    var active = Object.keys(days).filter(function (k) { return days[k].answered >= min; }).sort();
    var set = {};
    active.forEach(function (k) { set[k] = true; });

    var today = Store.dateKey();
    var cursor = set[today] ? today : Store.addDays(today, -1);
    var current = 0;
    while (set[cursor]) { current++; cursor = Store.addDays(cursor, -1); }

    var best = 0, run = 0, prev = null;
    active.forEach(function (k) {
      run = (prev && Store.addDays(prev, 1) === k) ? run + 1 : 1;
      if (run > best) best = run;
      prev = k;
    });
    return { current: current, best: best, activeToday: !!set[today] };
  };

  // ---------- экспорт / импорт ----------
  Store.exportJSON = function () {
    return JSON.stringify({ app: 'finance-school', exportedAt: new Date().toISOString(), data: ensure() }, null, 2);
  };

  Store.importJSON = function (text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { return { ok: false, error: 'Файл не похож на JSON.' }; }
    if (!isObj(parsed)) return { ok: false, error: 'Неверная структура файла.' };
    var data = parsed.app === 'finance-school' ? parsed.data : parsed;
    if (!isObj(data) || !isObj(data.topics) || !isObj(data.lessons) || !isObj(data.days)) {
      return { ok: false, error: 'В файле нет данных прогресса школы.' };
    }
    state = sanitize(data);
    save();
    return { ok: true };
  };

  Store.reset = function () { state = blank(); save(); };

  window.Store = Store;
})();
