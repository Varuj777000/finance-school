/* Store: очистка чужих данных, старые сохранения, экспорт/импорт, запись ответов, серия дней.
   Грузятся только rules.js и storage.js; у каждого сценария свой «браузер» (vm + поддельный localStorage). */
var fs = require('fs'), path = require('path'), vm = require('vm');
var root = process.argv[2] || path.join(__dirname, '..');
var KEY = 'financeSchool.v1';

function ok(c, m) { console.log((c ? 'OK  ' : 'FAIL') + ' ' + m); }
function note(m) { console.log('NOTE ' + m); }

// raw — строка для localStorage (или undefined — пусто)
function mk(raw) {
  var st = {};
  if (raw !== undefined) st[KEY] = raw;
  var c = { console: console, localStorage: {
    getItem: function (k) { return k in st ? st[k] : null; },
    setItem: function (k, v) { st[k] = String(v); },
    removeItem: function (k) { delete st[k]; } } };
  c.window = c; vm.createContext(c);
  ['js/rules.js', 'js/storage.js'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), c, { filename: f }); });
  c.st = st;
  c.run = function (code) { return vm.runInContext(code, c); };
  return c;
}
function J(x) { return JSON.stringify(x); }
// состояние как видит его сайт (через экспорт), без метки времени
function snap(c) { return J(JSON.parse(c.run('Store.exportJSON()')).data); }
function safe(f) { try { return { v: f() }; } catch (e) { return { err: e.message }; } }

var c = mk();
var R = c.run('Rules');
var blankSnap = snap(c);

// ---------- 1. мусор целиком ----------
var garbage = ['{не json', '', 'null', '42', '"строка"', '[]', '[1,2]', 'true', '{}', '{"topics":5}', '{"version":"x"}'];
garbage.forEach(function (g) {
  var r = safe(function () { var k = mk(g); return snap(k) + '|' + J(k.run('Store.streak()')) + '|' + J(k.run('Store.totals()')); });
  ok(!r.err, 'мусор «' + g + '» в localStorage: Store грузится' + (r.err ? ' (' + r.err + ')' : ''));
  var k2 = mk(g), s = JSON.parse(k2.run('Store.exportJSON()')).data;
  s.createdAt = 0;
  ok(J(Object.keys(s).sort()) === J(Object.keys(JSON.parse(blankSnap)).sort()), 'мусор «' + g + '»: набор полей как у чистого состояния');
});
var broken = mk('{не json');
ok(broken.run('Store.isPersistent()') === true, 'битая строка: хранилище считается рабочим');
broken.run("Store.recordAnswer({exId:'e',topicId:'t',correct:true})");
ok(broken.run("JSON.parse(localStorage.getItem('" + KEY + "')).days") !== undefined && J(Object.keys(JSON.parse(broken.st[KEY]).days).length) === '1', 'после битой строки запись перезаписывает её нормальным JSON');
ok(mk('{"topics":5}').run('Object.keys(Store.exportJSON?JSON.parse(Store.exportJSON()).data.topics:{}).length') === 0, 'topics: число вместо объекта -> пустой объект');

// ---------- 2. мусор в каждом поле ----------
var junk = [null, 'text', 7, -5, NaN, [], [1, 'a'], true, { x: 1 }, { '__proto__': 1, 'чужой': { a: 1 } }];
var objFields = ['lessons', 'topics', 'exercises', 'days', 'logic', 'puzzle', 'notebook', 'plan', 'exams', 'achievements', 'counts', 'settings', 'budget'];
var typeOk = true, bad = [];
objFields.forEach(function (f) {
  junk.forEach(function (jv) {
    var raw = {}; raw[f] = jv;
    var r = safe(function () {
      var k = mk(J(raw));
      var s = JSON.parse(k.run('Store.exportJSON()')).data;
      k.run('Store.streak(); Store.totals(); Store.notebook(); Store.budget(); Store.settings(); Store.counts(); Store.achievements();');
      return s;
    });
    if (r.err) { bad.push(f + '=' + J(jv) + ': ' + r.err); return; }
    var s = r.v;
    if (!s[f] || typeof s[f] !== 'object' || Array.isArray(s[f])) { bad.push(f + '=' + J(jv) + ': не объект'); return; }
  });
});
ok(bad.length === 0, 'мусор в каждом объектном поле (' + objFields.length + ' полей x ' + junk.length + ' значений): загрузка и чтение не падают, поле остаётся объектом' + (bad.length ? ' — ' + bad.slice(0, 3).join('; ') : ''));

// чужие ключи на верхнем уровне не попадают в состояние
var foreign = JSON.parse(mk(J({ чужое: 1, topics: {}, hack: { a: 1 }, lessons: {}, days: {} })).run('Store.exportJSON()')).data;
ok(foreign['чужое'] === undefined && foreign.hack === undefined, 'чужие ключи верхнего уровня отбрасываются');

// cleared, createdAt
[-3, 'x', NaN, null, [], {}].forEach(function (v) {
  ok(mk(J({ cleared: v })).run('Store.notebookCleared()') === 0, 'cleared = ' + J(v) + ' -> 0');
});
ok(mk(J({ cleared: 4 })).run('Store.notebookCleared()') === 4, 'cleared = 4 сохраняется');
var ca = JSON.parse(mk(J({ createdAt: 'вчера' })).run('Store.exportJSON()')).data.createdAt;
ok(typeof ca === 'number' && ca > 1e12, 'createdAt-строка заменяется текущим временем');
ok(JSON.parse(mk(J({ createdAt: 12345 })).run('Store.exportJSON()')).data.createdAt === 12345, 'числовой createdAt сохраняется');

// счётчики
var cn = mk(J({ counts: { unaided: -1, variants: 'a', run: 5, runBest: 2, лишний: 9, count: NaN } })).run('Store.counts()');
ok(cn.unaided === 0 && cn.variants === 0 && cn.run === 5 && cn.runBest === 5 && cn['лишний'] === undefined, 'counts: отрицательные/строки -> 0, runBest не меньше run, чужие ключи убраны');
cn = mk(J({ counts: { unaided: 2.7, variants: Infinity } })).run('Store.counts()');
ok(cn.unaided === 2 && cn.variants === 0, 'counts: дробное округляется вниз, Infinity отбрасывается (null в JSON -> 0)');

// достижения
var ach = mk(J({ achievements: { a: '2026-01-02', b: 'вчера', c: 5, d: null, e: '2026-1-2' } })).run('Store.achievements()');
ok(J(ach) === J({ a: '2026-01-02' }), 'achievements: остаются только даты YYYY-MM-DD');

// экзамены
var ex = mk(J({ exams: { a: { best: 80, passed: true, attempts: 3, last: 70 }, b: { best: 150, passed: true }, c: { best: -1, passed: false }, d: { best: 50 }, e: 5, f: { best: 60, passed: false, attempts: -2 }, g: { best: 55, passed: false, last: 'x' } } }));
ok(J(ex.run("Store.exam('a')")) === J({ best: 80, last: 70, attempts: 3, passed: true }), 'exams: корректная запись читается как есть');
ok(ex.run("Store.exam('b').attempts") === 0 && ex.run("Store.exam('c').attempts") === 0 && ex.run("Store.exam('d').attempts") === 0 && ex.run("Store.exam('e').attempts") === 0, 'exams: best вне 0..100, без passed, не объект -> отброшены');
ok(ex.run("Store.exam('f').attempts") === 1 && ex.run("Store.exam('g').last") === 55, 'exams: отрицательные attempts -> 1, странный last -> best');

// настройки
var se = mk(J({ settings: { trainingMinutes: 999, solveFirst: 'да', weekGoalDays: 100, лишнее: 1 } })).run('Store.settings()');
ok(se.trainingMinutes === R.training.defaultMinutes && se.solveFirst === R.solveFirst.defaultOn && se.weekGoalDays === R.goals.defaultDays && se['лишнее'] === undefined, 'settings: недопустимые значения -> по умолчанию, чужие ключи убраны');
se = mk(J({ settings: { trainingMinutes: R.training.allowedMinutes[R.training.allowedMinutes.length - 1], solveFirst: !R.solveFirst.defaultOn, weekGoalDays: R.goals.allowedDays[R.goals.allowedDays.length - 1] } })).run('Store.settings()');
ok(se.trainingMinutes === R.training.allowedMinutes[R.training.allowedMinutes.length - 1] && se.solveFirst === !R.solveFirst.defaultOn && se.weekGoalDays === R.goals.allowedDays[R.goals.allowedDays.length - 1], 'settings: допустимые значения сохраняются');

// расписание повторения
var rv = mk(J({ topics: {
  a: { attempts: 1, correct: 1, wrong: 0, priority: 0, recent: [1], lastAt: 1, review: { step: 2, due: '2026-03-01' } },
  b: { attempts: 1, correct: 1, wrong: 0, priority: 0, recent: [1], lastAt: 1, review: { step: -1, due: '2026-03-01' } },
  c: { attempts: 1, correct: 1, wrong: 0, priority: 0, recent: [1], lastAt: 1, review: { step: 1, due: 'завтра' } },
  d: { attempts: 1, correct: 1, wrong: 0, priority: 0, recent: [1], lastAt: 1, review: 'x' } } }));
ok(J(rv.run("Store.review('a')")) === J({ step: 2, due: '2026-03-01' }), 'review: корректное расписание сохраняется');
ok(['b', 'c', 'd'].every(function (id) { var r = rv.run("Store.review('" + id + "')"); return r && r.step === 0 && /^\d{4}-\d{2}-\d{2}$/.test(r.due); }), 'review: некорректное отбрасывается, считается «виртуально» (шаг 0)');

// бюджет
var bu = mk(J({ budget: {
  income: [{ id: 'a', name: 'Зарплата', amount: '1000.456' }, 'мусор', null, { id: 'a', name: 5, amount: -3 }],
  expenses: [{ id: 'x', name: 'еда', cat: 'нет-такой', amount: NaN }, { name: 'н'.repeat(500), cat: 'other', amount: 1e30 }],
  goal: { name: 7, target: 'abc', saved: -1, monthly: 5, rate: 1e9, inflation: 'x' } } })).run('Store.budget()');
var Rb = R.budget;
ok(bu.income.length === 2 && bu.income[0].amount === 1000.46 && bu.income[1].amount === 0 && bu.income[0].id !== bu.income[1].id, 'budget: числовая строка принимается, мусорные строки пропущены, повтор id заменён');
ok(bu.expenses[0].cat === 'other' && bu.expenses[0].amount === 0 && bu.expenses[1].amount === Rb.maxAmount && bu.expenses[1].name.length === Rb.nameMax, 'budget: категория -> other, NaN -> 0, суммы и названия ограничены');
ok(bu.goal.name === '' && bu.goal.target === 0 && bu.goal.saved === 0 && bu.goal.monthly === 5 && bu.goal.rate === Rb.maxRate && bu.goal.inflation === Rb.defaultInflation, 'budget.goal: мусор -> нули/по умолчанию, ставка не выше maxRate');
var many = []; for (var i = 0; i < Rb.maxLines + 20; i++) many.push({ id: 'i' + i, name: 'n', amount: 1 });
ok(mk(J({ budget: { income: many } })).run('Store.budget().income.length') === Rb.maxLines, 'budget: не больше maxLines строк');
var sb = mk();
sb.run("Store.setBudget('ерунда')");
ok(J(sb.run('Store.budget()')) === J(JSON.parse(blankSnap).budget), 'setBudget(строка) -> пустой бюджет');

// ---------- 3. внутренние записи: известные пробелы очистки ----------
function clean(raw, code) { return safe(function () { return mk(J(raw)).run(code); }); }
ok(!clean({ topics: { a: 5, b: null, c: { recent: 'x', attempts: 'y' } } }, "Store.recordAnswer({exId:'e',topicId:'a',correct:true}); Store.recordAnswer({exId:'e',topicId:'c',correct:false}); Store.topic('b')").err, 'topics: не-объекты выбрасываются, recordAnswer не падает');
ok(clean({ topics: { c: { recent: 'x', attempts: -4 } } }, "Store.topic('c').recent.length + Store.topic('c').attempts").v === 0, 'topics: recent не массив -> [], attempts < 0 -> 0');
var dr = { days: { '2026-01-01': null, '2026-01-02': 5, 'мусор': { answered: 1, correct: 1 }, '2026-01-03': { answered: 'x', correct: -1, t: 7 } } };
ok(!clean(dr, 'Store.streak(); Store.totals(); Store.dayTopics("2026-01-03")').err && J(clean(dr, 'Object.keys(Store.days())').v) === '["2026-01-03"]' && clean(dr, 'Store.totals().answered').v === 0, 'days: битые записи и ключи не-даты выбрасываются, числа чинятся, streak/totals не падают');
ok(!clean({ exercises: { a: 3, b: null, c: { seen: 'x' } } }, "Store.exercise('a'); Store.recordAnswer({exId:'c',topicId:'t',correct:true}); Store.recordAnswer({exId:'a',topicId:'t',correct:false})").err && clean({ exercises: { a: 3 } }, "Store.exercise('a').seen").v === 0, 'exercises: не-объекты выбрасываются, битые поля чинятся');
ok(!clean({ lessons: { a: 3, b: null, c: { done: 'да', best: 'x' } } }, "Store.completeLesson('a',100,true); Store.completeLesson('c',50,false)").err && clean({ lessons: { c: { done: 'да' } } }, "Store.lesson('c').done").v === false, 'lessons: не-объекты выбрасываются, done только true');
var nbr = { notebook: { a: 7, b: { topicId: 5 }, c: { topicId: 't', streak: 'x', wrong: -1 } } };
ok(!clean(nbr, "Store.notebook(); Store.notebookResult('c', true); Store.recordAnswer({exId:'c',topicId:'t',correct:false})").err && clean(nbr, 'Store.notebook().length').v === 1, 'notebook: записи без темы и не-объекты выбрасываются');
ok(clean({ exams: { a: { best: 'x', passed: true }, b: 5, c: null } }, "Store.exam('a').attempts + Store.exam('b').attempts + Store.exam('c').attempts").v === 0, 'exams: битые записи выбрасываются');
var plr = { plan: { '2026-01-01': { review: 5, lesson: { ref: 'l' } }, 'мусор': {}, '2026-01-02': 3 } };
ok(!clean(plr, "Store.planState('2026-01-01'); Store.planDone('2026-01-01','train')").err && J(clean(plr, "Store.planState('2026-01-01')").v) === '{"lesson":{"ref":"l"}}', 'plan: битые шаги и даты выбрасываются');
ok(!clean({ logic: { '2026-01-01': 5, '2026-01-02': null }, puzzle: { a: 'x', '2026-01-01': null } }, "Store.logicDaily('2026-01-01'); Store.setLogicDaily('2026-01-01',{done:true}); Store.puzzleOffset('2026-01-01'); Store.setPuzzleOffset('a',2)").err && clean({ logic: { x: 5 } }, "Store.logicDaily('x')").v === null, 'logic/puzzle: не-объекты выбрасываются, чтение и запись не падают');
// то, что должно держаться: массив/строка в записи темы не ломает чтение
ok(!safe(function () { var k = mk(J({ topics: { a: 'x' }, exercises: { b: [] }, lessons: { l: 5 } })); k.run("Store.topic('a'); Store.exercise('b'); Store.lesson('l'); Store.review('a')"); }).err, 'чтение записей-не-объектов (topic/exercise/lesson/review) не падает');

// ---------- 4. старое сохранение без новых полей ----------
var old = { version: 1, createdAt: 1700000000000,
  lessons: { 'percent-1': { done: true, best: 100, attempts: 1, completedAt: 5 } },
  topics: { 'pct-basic': { attempts: 4, correct: 3, wrong: 1, priority: 1, recent: [1, 0, 1, 1], lastAt: 1700000000000 } },
  exercises: { p1: { seen: 2, correct: 1, wrong: 1, last: 1, lastAt: 1700000000000 } },
  days: { '2026-01-10': { answered: 4, correct: 3 } }, logic: {}, settings: { trainingMinutes: 30 } };
var ok1 = mk(J(old));
var os = JSON.parse(ok1.run('Store.exportJSON()')).data;
ok(J(os.notebook) === '{}' && J(os.plan) === '{}' && J(os.achievements) === '{}' && J(os.exams) === '{}' && J(os.puzzle) === '{}' && os.cleared === 0, 'старое сохранение: notebook/plan/achievements/exams/puzzle/cleared пустые');
ok(J(os.counts) === J({ unaided: 0, variants: 0, run: 0, runBest: 0 }), 'старое сохранение: counts нулевые');
ok(J(os.budget) === J(JSON.parse(blankSnap).budget), 'старое сохранение: пустой бюджет');
ok(os.settings.solveFirst === R.solveFirst.defaultOn && os.settings.weekGoalDays === R.goals.defaultDays && os.settings.trainingMinutes === 30, 'старое сохранение: недостающие настройки по умолчанию, trainingMinutes сохранён');
ok(ok1.run("Store.lesson('percent-1').done") === true && ok1.run("Store.topic('pct-basic').attempts") === 4 && ok1.run("Store.exercise('p1').seen") === 2 && ok1.run("Store.day('2026-01-10').answered") === 4 && os.createdAt === 1700000000000, 'старое сохранение: прежние данные на месте');
var orv = ok1.run("Store.review('pct-basic')");
ok(orv && orv.step === 0 && orv.due === ok1.run("Store.addDays(Store.dateKey(new Date(1700000000000)), " + R.review.intervals[0] + ")"), 'старое сохранение: review считается виртуально (шаг 0, последний ответ + интервал)');
ok(ok1.run("Store.dayTopics('2026-01-10')") && J(ok1.run("Store.dayTopics('2026-01-10')")) === '{}' && ok1.run("Store.dayCleared('2026-01-10')") === 0, 'старое сохранение: дни без t/cleared читаются пустыми');
ok(ok1.run("Store.notebook().length") === 0 && ok1.run("Store.planState('2026-01-10')") && J(ok1.run("Store.planState('2026-01-10')")) === '{}', 'старое сохранение: тетрадь и план пусты');
ok1.run("Store.recordAnswer({exId:'p1',topicId:'pct-basic',correct:false})");
ok(ok1.run('Store.notebook().length') === 1, 'старое сохранение: после ответа всё продолжает работать');

// ---------- 5. экспорт -> сброс -> импорт ----------
var a = mk();
a.run("Store.recordAnswer({exId:'e1',topicId:'t1',correct:false,q:'Вопрос?',mine:'1',right:'2'})");
a.run("Store.recordAnswer({exId:'e2',topicId:'t1',correct:true})");
a.run("Store.recordAnswer({exId:'gen-x',topicId:'t2',correct:true,hints:1})");
a.run("Store.completeLesson('l1', 90, true)");
a.run("Store.recordExam('b', 85)");
a.run("Store.setSetting('solveFirst', false)");
a.run("Store.setPuzzleOffset('2026-01-01', 3); Store.setLogicDaily('2026-01-01', {exId:'x', done:true})");
a.run("Store.setBudget({income:[{id:'i1',name:'ЗП',amount:100}],expenses:[{id:'e1',name:'Еда',cat:'other',amount:30}],goal:{name:'Цель',target:500}})");
a.run("Store.unlockAchievement('first', '2026-01-02')");
var before = snap(a), dump = a.run('Store.exportJSON()');
ok(JSON.parse(dump).app === 'finance-school', 'экспорт: метка app');
a.run('Store.reset()');
ok(snap(a) !== before && JSON.parse(snap(a)).days && Object.keys(JSON.parse(snap(a)).days).length === 0, 'reset: прогресс очищен');
ok(a.run("Store.importJSON(" + J(dump) + ").ok") === true, 'импорт своего экспорта принят');
ok(snap(a) === before, 'экспорт -> reset -> импорт: состояние то же');
ok(J(JSON.parse(a.st[KEY])) === J(JSON.parse(before)), 'после импорта то же лежит в localStorage');
var b = mk();
ok(b.run("Store.importJSON(" + J(dump) + ").ok") === true && snap(b) === before, 'импорт в чистый браузер даёт то же состояние');
var plain = J(JSON.parse(dump).data);
ok(mk().run("Store.importJSON(" + J(plain) + ").ok") === true, 'импорт «голого» состояния без обёртки app принят');
var b2 = mk(); b2.run("Store.importJSON(" + J(dump) + ")");
b2.run("Store.importJSON(" + J(b2.run('Store.exportJSON()')) + ")");
ok(snap(b2) === before, 'повторный экспорт/импорт ничего не меняет');

// ---------- 6. отказ при плохом импорте ----------
var bads = ['{не json', '', 'null', '5', '"s"', '[]', '{}', '{"app":"other","data":{}}', '{"app":"finance-school"}', '{"app":"finance-school","data":5}',
  '{"app":"finance-school","data":{"topics":{}}}', '{"topics":{},"lessons":{}}', '{"topics":[],"lessons":{},"days":{}}', '{"чужое":1}'];
bads.forEach(function (t) {
  var k = mk();
  k.run("Store.recordAnswer({exId:'e',topicId:'t',correct:true})");
  var s0 = snap(k), raw0 = k.st[KEY];
  var res = k.run('Store.importJSON(' + J(t) + ')');
  ok(res.ok === false && typeof res.error === 'string' && res.error.length > 0 && snap(k) === s0 && k.st[KEY] === raw0, 'импорт «' + t.slice(0, 40) + '» отклонён с сообщением, состояние и localStorage не тронуты');
});
// импорт с мусорными полями — принят, но очищен
var k3 = mk();
var res3 = k3.run('Store.importJSON(' + J(J({ topics: {}, lessons: {}, days: {}, counts: { unaided: -4 }, settings: { trainingMinutes: 1 }, achievements: { a: 'x' } })) + ')');
ok(res3.ok === true && k3.run('Store.counts().unaided') === 0 && k3.run('Store.settings().trainingMinutes') === R.training.defaultMinutes && J(k3.run('Store.achievements()')) === '{}', 'импорт с мусорными полями принимается, но очищается');

// ---------- 7. recordAnswer: согласованность days / topics / exercises ----------
var fixed = new Date(2026, 5, 10, 15, 0, 0);
function clocked(d) { var k = mk(); k.fixed = d; k.run('Store.now = function () { return fixed; }'); return k; }
var r = clocked(fixed);
var T = "'topicA'";
r.run("Store.recordAnswer({exId:'x1',topicId:" + T + ",correct:true})");
r.run("Store.recordAnswer({exId:'x1',topicId:" + T + ",correct:false,q:'q',mine:'m',right:'r'})");
r.run("Store.recordAnswer({exId:'x2',topicId:" + T + ",correct:true,hints:2})");
r.run("Store.recordAnswer({exId:'x3',topicId:" + T + ",correct:false,dontKnow:true})");
r.run("Store.recordAnswer({exId:'x4',topicId:'topicB',correct:true,dontKnow:true})");
var day = r.run("Store.day('2026-06-10')"), tp = r.run("Store.topic('topicA')"), tb = r.run("Store.topic('topicB')");
ok(day.answered === 5 && day.correct === 2, 'день: 5 ответов, 2 верных (верно с подсказкой считается верным, «не знаю» — нет)');
ok(tp.attempts === 4 && tp.correct === 2 && tp.wrong === 2 && tb.attempts === 1 && tb.correct === 0 && tb.wrong === 1, 'темы: attempts = correct + wrong, «не знаю» с correct:true -> ошибка');
ok(J(tp.recent) === J([1, 0, R.hints.recentCredit, 0]), 'тема: recent = [1, 0, кредит подсказки, 0]');
var dt = r.run("Store.dayTopics('2026-06-10')");
ok(dt.topicA.a === 4 && dt.topicA.c === 1 && dt.topicA.h === 1 && dt.topicB.a === 1 && dt.topicB.c === 0, 'разбивка дня по темам: ответов 4, верно без подсказки 1, с подсказкой 1');
ok(r.run("Store.exercise('x1').seen") === 2 && r.run("Store.exercise('x1').correct") === 1 && r.run("Store.exercise('x1').wrong") === 1 && r.run("Store.exercise('x1').last") === 0, 'задача: seen/correct/wrong и last = результат последнего ответа');
ok(r.run("Store.exercise('x2').last") === R.hints.recentCredit, 'задача с подсказкой: last = кредит подсказки');
var sumTopics = tp.attempts + tb.attempts, sumEx = ['x1', 'x2', 'x3', 'x4'].reduce(function (s, id) { return s + r.run("Store.exercise('" + id + "').seen"); }, 0);
ok(sumTopics === day.answered && sumEx === day.answered, 'сумма по темам = сумма по задачам = ответов за день');
ok(J(r.run('Store.totals()')) === J({ answered: 5, correct: 2 }), 'totals совпадает с днём');
var P = R.priority;
var pr = 0; [P.onCorrect, P.onWrong, R.hints.priorityOnCorrect, P.onDontKnow].forEach(function (dlt) { pr = Math.max(P.min, Math.min(P.max, pr + dlt)); });
ok(tp.priority === pr, 'приоритет темы: правила применяются по очереди с ограничением min/max');
var nbk = r.run('Store.notebook()');
ok(nbk.length === 3 && nbk.some(function (n) { return n.id === 'x1' && n.q === 'q' && n.mine === 'm' && n.right === 'r'; }) && nbk.some(function (n) { return n.id === 'x3' && n.dk === true && n.mine === null; }), 'тетрадь: ошибка и «не знаю» (в т.ч. correct:true + dontKnow) записаны с вопросом и ответами');
ok(r.run("Store.review('topicA').step") === 0 && r.run("Store.review('topicA').due") === '2026-06-' + (10 + R.review.intervals[0]), 'ошибка ставит повторение на шаг 0');
// skipNotebook
var sk = clocked(fixed); sk.run("Store.recordAnswer({exId:'z',topicId:'t',correct:false,skipNotebook:true})");
ok(sk.run('Store.notebook().length') === 0, 'skipNotebook: тетрадь не трогается');
// счётчик подряд: повтор известной верно задачи не растит
var cc = clocked(fixed);
cc.run("Store.recordAnswer({exId:'q',topicId:'t',correct:true})"); cc.run("Store.recordAnswer({exId:'q',topicId:'t',correct:true})");
ok(cc.run('Store.counts().unaided') === 1 && cc.run('Store.counts().run') === 1, 'counts: повтор верно решённой задачи не засчитывается');
cc.run("Store.recordAnswer({exId:'q2',topicId:'t',correct:false})");
ok(cc.run('Store.counts().run') === 0 && cc.run('Store.counts().runBest') === 1, 'counts: ошибка обрывает серию, лучшая остаётся');
// пересохранение: данные переживают «перезагрузку страницы»
var rl = mk(r.st[KEY]);
ok(rl.run("Store.day('2026-06-10').answered") === 5 && rl.run("Store.topic('topicA').attempts") === 4, 'данные переживают перезагрузку (читаются из localStorage)');
// подрезка разбивки старше keepTopicDays
var tr = clocked(fixed);
var olds = {}, oldKey = '2026-' + '01-01';
tr.run("Store.importJSON(" + J(J({ topics: {}, lessons: {}, days: { '2026-01-01': { answered: 3, correct: 2, t: { a: [3, 2, 0] } } } })) + ")");
tr.run("Store.recordAnswer({exId:'q',topicId:'t',correct:true})");
ok(tr.run("Store.day('2026-01-01').answered") === 3 && J(tr.run("Store.dayTopics('2026-01-01')")) === '{}', 'разбивка старше keepTopicDays подрезана, итоги дня целы');
// completeLesson и recordExam
var cl = clocked(fixed);
cl.run("Store.completeLesson('l', 60, false)"); ok(cl.run("Store.lesson('l').done") === false && cl.run("Store.lesson('l').best") === 60, 'урок не зачтён при passed=false');
cl.run("Store.completeLesson('l', 40, true)"); ok(cl.run("Store.lesson('l').done") === true && cl.run("Store.lesson('l').best") === 60 && cl.run("Store.lesson('l').attempts") === 2, 'урок: best не ухудшается, попытки считаются');
ok(cl.run("Store.planState('2026-06-10').lesson.ref") === 'l', 'зачтённый урок отмечается в плане дня');
cl.run("Store.recordExam('b', " + (R.exam.passPercent + 5) + ")"); cl.run("Store.recordExam('b', 10)");
ok(cl.run("Store.exam('b').passed") === true && cl.run("Store.exam('b').best") === R.exam.passPercent + 5 && cl.run("Store.exam('b').last") === 10 && cl.run("Store.exam('b').attempts") === 2, 'экзамен: passed и best не ухудшаются, last — последний');
// план: хранится keepDays последних дней
var pl = clocked(fixed);
for (var d = 1; d <= R.plan.keepDays + 5; d++) pl.run("Store.planDone('2026-01-" + (d < 10 ? '0' : '') + d + "', 'review')".replace("2026-01-", d > 28 ? '2026-02-' : '2026-01-'));
ok(Object.keys(JSON.parse(pl.st[KEY]).plan).length <= R.plan.keepDays, 'план: хранится не больше keepDays дней');

// ---------- 8. серия дней ----------
function streakWith(days, today) {
  var k = clocked(today || fixed), o = {};
  days.forEach(function (d) { o[d] = { answered: 1, correct: 1 }; });
  k.run("Store.importJSON(" + J(J({ topics: {}, lessons: {}, days: o })) + ")");
  return k.run('Store.streak()');
}
var s;
s = streakWith(['2026-06-08', '2026-06-09', '2026-06-10']);
ok(s.current === 3 && s.best === 3 && s.activeToday === true, 'серия: три дня подряд, включая сегодня = 3');
s = streakWith(['2026-06-08', '2026-06-09']);
ok(s.current === 2 && s.activeToday === false, 'серия: вчера занимался, сегодня ещё нет — серия жива (2)');
s = streakWith(['2026-06-07', '2026-06-08']);
ok(s.current === 0 && s.best === 2, 'серия: пропущен вчерашний день — текущая 0, лучшая 2');
s = streakWith(['2026-06-01', '2026-06-02', '2026-06-03', '2026-06-04', '2026-06-08', '2026-06-10']);
ok(s.current === 1 && s.best === 4, 'серия: пропуск обрывает цепочку (текущая 1, лучшая 4)');
s = streakWith(['2026-06-09', '2026-06-10', '2026-06-11'], new Date(2026, 5, 10, 9));
ok(s.current === 3 || s.current >= 2, 'серия: «завтрашний» день в данных не ломает расчёт');
s = streakWith(['2026-05-31', '2026-06-01'], new Date(2026, 5, 1, 9));
ok(s.current === 2, 'серия: переход через границу месяца (31 мая -> 1 июня)');
s = streakWith(['2025-12-31', '2026-01-01'], new Date(2026, 0, 1, 9));
ok(s.current === 2, 'серия: переход через границу года');
s = streakWith([], fixed);
ok(s.current === 0 && s.best === 0 && s.activeToday === false, 'серия: без занятий всё нули');
var zs = clocked(fixed); zs.run("Store.importJSON(" + J(J({ topics: {}, lessons: {}, days: { '2026-06-10': { answered: 0, correct: 0 } } })) + ")");
ok(zs.run('Store.streak().current') === 0, 'серия: день с нулём ответов не считается занятием');
// серия через recordAnswer и «прошло два дня»
var live = clocked(new Date(2026, 5, 10, 12));
live.run("Store.recordAnswer({exId:'a',topicId:'t',correct:true})");
ok(live.run('Store.streak().current') === 1, 'серия: ответ сегодня = 1');
live.fixed = new Date(2026, 5, 11, 12); live.run('Store.now = function () { return fixed; }');
ok(live.run('Store.streak().current') === 1 && live.run('Store.streak().activeToday') === false, 'на следующий день серия ещё 1, но сегодня не занимался');
live.run("Store.recordAnswer({exId:'b',topicId:'t',correct:true})");
ok(live.run('Store.streak().current') === 2, 'на следующий день после ответа серия 2');
live.fixed = new Date(2026, 5, 14, 12); live.run('Store.now = function () { return fixed; }');
ok(live.run('Store.streak().current') === 0 && live.run('Store.streak().best') === 2, 'после пропуска дня серия обрывается (0), лучшая 2');
live.run("Store.recordAnswer({exId:'c',topicId:'t',correct:true})");
ok(live.run('Store.streak().current') === 1 && live.run('Store.streak().best') === 2, 'новая серия начинается с 1');

// ---------- 9. даты ----------
ok(c.run("Store.dateKey(new Date(2026, 0, 5))") === '2026-01-05' && c.run("Store.addDays('2026-01-31', 1)") === '2026-02-01' && c.run("Store.addDays('2026-03-01', -1)") === '2026-02-28' && c.run("Store.addDays('2024-03-01', -1)") === '2024-02-29', 'dateKey / addDays: границы месяцев и високосный год');

// ---------- 10. работа без localStorage ----------
var nols = { console: console, localStorage: { getItem: function () { throw new Error('denied'); }, setItem: function () { throw new Error('denied'); }, removeItem: function () { throw new Error('denied'); } } };
nols.window = nols; vm.createContext(nols);
['js/rules.js', 'js/storage.js'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), nols); });
var rn = safe(function () { vm.runInContext("Store.recordAnswer({exId:'e',topicId:'t',correct:true}); Store.totals().answered", nols); return vm.runInContext("[Store.isPersistent(), Store.totals().answered]", nols); });
ok(!rn.err && rn.v[0] === false && rn.v[1] === 1, 'localStorage недоступен: Store работает в памяти, isPersistent() = false');
var qe = { console: console, localStorage: (function () { var st = {}; return { getItem: function (k) { return st[k] || null; }, setItem: function (k) { if (k === KEY) throw new Error('quota'); st[k] = v; }, removeItem: function () {} }; })() };
qe.window = qe; vm.createContext(qe);
['js/rules.js', 'js/storage.js'].forEach(function (f) { vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), qe); });
var rq = safe(function () { vm.runInContext("Store.recordAnswer({exId:'e',topicId:'t',correct:true})", qe); return vm.runInContext("Store.isPersistent()", qe); });
ok(!rq.err, 'переполнение localStorage при записи не роняет recordAnswer');
