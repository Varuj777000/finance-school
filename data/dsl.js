/* Мини-помощник для компактной записи задач. На выходе — обычные объекты (см. CLAUDE.md). */
window.DATA = window.DATA || {};

DATA.mk = {
  // lessonId может быть null (задачи на логику). prefix даёт id вида p1-01, p1-02 ...
  group: function (lessonId, topic, prefix) {
    var n = 0;
    function base(type, o) {
      n++;
      var ex = {
        id: prefix + '-' + (n < 10 ? '0' : '') + n,
        topic: topic,
        type: type,
        difficulty: o.d,
        question: o.q
      };
      if (lessonId) ex.lessonId = lessonId;
      if (o.h) ex.hints = o.h;
      return ex;
    }
    return {
      // o: {d, q, o:[варианты], a:индекс, steps:[...], m:[индекс_частой_ошибки, текст], h:[подсказка1, подсказка2]}
      choice: function (o) {
        var ex = base('choice', o);
        ex.options = o.o;
        ex.answer = o.a;
        ex.steps = o.steps;
        if (o.m) ex.mistake = { option: o.m[0], text: o.m[1] };
        return ex;
      },
      // Найди ошибку в решении. o: {d, q, w:[3–6 строк решения], a:индекс неверной строки, steps, m:[индекс_частого_ложного_выбора, текст]}
      spot: function (o) {
        var ex = base('spot', o);
        ex.work = o.w;
        ex.answer = o.a;
        ex.steps = o.steps;
        if (o.m) ex.mistake = { option: o.m[0], text: o.m[1] };
        return ex;
      },
      // o: {d, q, a:число, tol, unit, steps, m:[ошибочное_число, текст, допуск?]}
      num: function (o) {
        var ex = base('number', o);
        ex.answer = o.a;
        ex.tolerance = o.tol || 0;
        if (o.unit) ex.unit = o.unit;
        ex.steps = o.steps;
        if (o.m) {
          ex.mistake = { value: o.m[0], text: o.m[1] };
          if (o.m[2] != null) ex.mistake.tolerance = o.m[2];
        }
        return ex;
      },
      // Кейс из нескольких шагов. o: {d, title, intro, parts:[{t:'num'|'choice', q, steps, a, tol, unit, m, o}]}
      // (num: a, tol, unit, m:[значение, текст, допуск?]; choice: o:[варианты], a:индекс, m:[индекс, текст])
      case: function (o) {
        var ex = base('case', { d: o.d, q: o.title });
        ex.title = o.title;
        ex.intro = o.intro;
        ex.parts = o.parts.map(function (p) {
          var x = { question: p.q, steps: p.steps };
          if (p.t === 'choice') {
            x.type = 'choice'; x.options = p.o; x.answer = p.a;
            if (p.m) x.mistake = { option: p.m[0], text: p.m[1] };
          } else {
            x.type = 'number'; x.answer = p.a; x.tolerance = p.tol || 0;
            if (p.unit) x.unit = p.unit;
            if (p.m) { x.mistake = { value: p.m[0], text: p.m[1] }; if (p.m[2] != null) x.mistake.tolerance = p.m[2]; }
          }
          return x;
        });
        return ex;
      },
      // Задание в мини-таблице. o: {d:уровень 1..4, q, cells:{A1:..}, fmt:{B2:'rub'|'pct'}, expect:{B7:число|строка|bool},
      //   sol:[[ячейка, '=формула', до_ячейки?]], vary:['B2:B6'], tol, noRefs, steps, m:[ячейка, значение, текст]}
      sheet: function (o) {
        var ex = base('sheet', o);
        ex.sheet = { cells: o.cells, fmt: o.fmt || {} };
        ex.expect = o.expect;
        ex.solutions = o.sol.map(function (s) { return { at: s[0], formula: s[1], to: s[2] }; });
        ex.vary = o.vary || [];
        if (o.tol != null) ex.tolerance = o.tol;
        if (o.noRefs) ex.noRefs = true;
        ex.steps = o.steps;
        if (o.m) ex.mistake = { cell: o.m[0], value: o.m[1], text: o.m[2] };
        return ex;
      },
      // o: {d, q, a:[допустимые ответы], c:[ключевые подстроки], steps, m:[[ответы_ошибки], текст]}
      text: function (o) {
        var ex = base('text', o);
        ex.answers = o.a;
        if (o.c) ex.contains = o.c;
        ex.steps = o.steps;
        if (o.m) ex.mistake = { answers: o.m[0], text: o.m[1] };
        return ex;
      }
    };
  }
};
