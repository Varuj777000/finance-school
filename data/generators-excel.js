/* Генераторы вариантов Excel-заданий (type: 'sheet'). Поля — как у DATA.mk.group(...).sheet: cells, fmt, expect, sol, vary, tol, steps, m.
   Ожидаемые значения считаются здесь прямой формулой на JS, а не движком; validate.js сверяет их с эталоном. */
window.DATA = window.DATA || {};
DATA.generators = DATA.generators || {};

(function () {
  var G = DATA.generators, f = DATA.genHelpers.f;
  function r2(x) { return Math.round(x * 100) / 100; }
  function shuffled(R, arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = R.int(0, i), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function rub(list) { var o = {}; list.forEach(function (a) { o[a] = 'rub'; }); return o; }
  function sumOf(a) { return a.reduce(function (s, x) { return s + x; }, 0); }

  G['excel-basics'] = [
    { id: 'xb-a', d: 1, make: function (R) {
      var v = [0, 1, 2, 3, 4].map(function () { return R.int(3, 40) * 100; }), s = sumOf(v), fm = rub(['B2', 'B3', 'B4', 'B5', 'B6', 'B7']);
      return { type: 'sheet', q: 'В ячейке B7 посчитай сумму всех расходов.',
        cells: { A1: 'Статья', B1: 'Сумма', A2: 'Продукты', B2: v[0], A3: 'Транспорт', B3: v[1], A4: 'Связь', B4: v[2], A5: 'Кафе', B5: v[3], A6: 'Прочее', B6: v[4], A7: 'Итого' },
        fmt: fm, expect: { B7: s }, sol: [['B7', '=SUM(B2:B6)']], vary: ['B2:B6'],
        steps: ['Начни формулу со знака «=».', 'Сложи диапазон: =SUM(B2:B6).'],
        m: ['B7', s - v[4], 'Диапазон не дотянули до конца: =SUM(B2:B5) пропускает B6.'] };
    } },
    { id: 'xb-b', d: 1, make: function (R) {
      var p = R.int(8, 60) * 100, d = R.pick([0.05, 0.1, 0.15, 0.2, 0.25, 0.3]);
      return { type: 'sheet', q: 'В B3 посчитай цену к оплате после скидки (размер скидки лежит в B2).',
        cells: { A1: 'Цена', B1: p, A2: 'Скидка', B2: d, A3: 'К оплате' },
        fmt: { B1: 'rub', B2: 'pct', B3: 'rub' }, expect: { B3: r2(p * (1 - d)) }, sol: [['B3', '=B1*(1-B2)']], vary: ['B1:B2'],
        steps: ['Скидка — это доля от цены.', 'Остаётся (1 − скидка): =B1*(1-B2).'],
        m: ['B3', r2(p - d), 'Скидку вычли как рубли: =B1-B2. Скидка — доля, поэтому нужно умножать.'] };
    } },
    { id: 'xb-c', d: 1, make: function (R) {
      var a = R.int(20, 90) * 1000, g = R.pick([0.05, 0.1, 0.2, 0.25, 0.4]), b = a * (1 + g);
      return { type: 'sheet', q: 'В B3 посчитай, на сколько процентов выросла выручка.',
        cells: { A1: 'Было', B1: a, A2: 'Стало', B2: r2(b), A3: 'Рост' },
        fmt: { B1: 'rub', B2: 'rub', B3: 'pct' }, expect: { B3: Math.round(g * 1e6) / 1e6 }, sol: [['B3', '=(B2-B1)/B1']], vary: ['B1:B2'], tol: 0.0001,
        steps: ['Рост — это разница, делённая на старое значение.', '=(B2-B1)/B1.'],
        m: ['B3', Math.round((b - a) / b * 1e6) / 1e6, 'Разницу разделили на новое значение. База сравнения — старое значение.'] };
    } },
    { id: 'xb-d', d: 1, make: function (R) {
      var cells = { A1: 'Товар', B1: 'Кол-во', C1: 'Цена', D1: 'Сумма' }, expect = {}, fm = {};
      ['Ручки', 'Тетради', 'Папки', 'Линейки'].forEach(function (n, i) {
        var r = i + 2, q = R.int(2, 12), p = R.int(2, 30) * 10;
        cells['A' + r] = n; cells['B' + r] = q; cells['C' + r] = p; expect['D' + r] = q * p; fm['C' + r] = 'rub'; fm['D' + r] = 'rub';
      });
      return { type: 'sheet', q: 'В D2 посчитай сумму по первой строке и протяни формулу до D5.',
        cells: cells, fmt: fm, expect: expect, sol: [['D2', '=B2*C2', 'D5']], vary: ['B2:C5'],
        steps: ['Сумма = количество × цена: =B2*C2.', 'Протяни формулу вниз: ссылки сдвинутся сами.'],
        m: ['D2', null, 'Если писать в формуле числа вместо ссылок, протягивание даст неверный результат.'] };
    } }
  ];

  G['excel-functions'] = [
    { id: 'xf-a', d: 2, make: function (R) {
      var v = [0, 1, 2, 3, 4].map(function () { return R.int(5, 90) * 100; }), s = sumOf(v), cells = { A1: 'День', B1: 'Выручка', A7: 'Среднее' }, fm = { B7: 'rub' };
      v.forEach(function (x, i) { cells['A' + (i + 2)] = 'День ' + (i + 1); cells['B' + (i + 2)] = x; fm['B' + (i + 2)] = 'rub'; });
      return { type: 'sheet', q: 'В B7 посчитай среднюю выручку функцией AVERAGE.',
        cells: cells, fmt: fm, expect: { B7: r2(s / 5) }, sol: [['B7', '=AVERAGE(B2:B6)']], vary: ['B2:B6'],
        steps: ['AVERAGE сама складывает и делит на число значений.', '=AVERAGE(B2:B6).'],
        m: ['B7', s, 'SUM даёт сумму, а нужно среднее.'] };
    } },
    { id: 'xf-b', d: 2, make: function (R) {
      var plan = R.int(5, 20) * 10000, rate = R.pick([0.03, 0.05, 0.1]), step = 5000;
      var deltas = [1, -1, R.pick([-2, 0, 2]), R.pick([-3, 3])];
      var cells = { A1: 'Менеджер', B1: 'Продажи', C1: 'Премия', D1: 'План', E1: plan, D2: 'Ставка', E2: rate }, expect = {}, fm = { E1: 'rub', E2: 'pct' };
      ['Анна', 'Борис', 'Вера', 'Глеб'].forEach(function (n, i) {
        var r = i + 2, s = plan + deltas[i] * step;
        cells['A' + r] = n; cells['B' + r] = s; expect['C' + r] = s >= plan ? r2(s * rate) : 0; fm['B' + r] = 'rub'; fm['C' + r] = 'rub';
      });
      return { type: 'sheet', q: 'В C2 посчитай премию: если продажи не меньше плана (E1), то продажи × ставку (E2), иначе 0. Протяни формулу до C5.',
        cells: cells, fmt: fm, expect: expect, sol: [['C2', '=IF(B2>=$E$1,B2*$E$2,0)', 'C5']], vary: ['B2:B5', 'E1:E2'],
        steps: ['IF(условие; если да; если нет).', 'План и ставку закрепи знаком $: $E$1 и $E$2.', '=IF(B2>=$E$1,B2*$E$2,0).'],
        m: ['C2', null, 'Без знаков $ при протягивании ссылки уедут на пустые ячейки.'] };
    } },
    { id: 'xf-c', d: 2, make: function (R) {
      var kinds = ['Еда', 'Транспорт', 'Досуг'], order = shuffled(R, [0, 1, 2, 0, 1, 2]), cat = R.int(0, 2), cells = { A1: 'Категория', B1: 'Сумма', D1: 'Выбрана', E1: kinds[cat], D2: 'Итого' }, fm = { E2: 'rub' }, all = 0, s = 0;
      order.forEach(function (k, i) { var v = R.int(3, 40) * 100, r = i + 2; cells['A' + r] = kinds[k]; cells['B' + r] = v; fm['B' + r] = 'rub'; all += v; if (k === cat) s += v; });
      return { type: 'sheet', q: 'В E2 посчитай сумму расходов выбранной категории (она в E1) функцией SUMIF.',
        cells: cells, fmt: fm, expect: { E2: s }, sol: [['E2', '=SUMIF(A2:A7,E1,B2:B7)']], vary: ['B2:B7'],
        steps: ['SUMIF(где_искать; критерий; что_складывать).', '=SUMIF(A2:A7,E1,B2:B7).'],
        m: ['E2', all, 'Это сумма всех расходов: условие не сработало.'] };
    } }
  ];

  G['excel-finance'] = [
    { id: 'xn-a', d: 3, make: function (R) {
      var S = R.int(10, 100) * 10000, y = R.pick([0.1, 0.12, 0.15, 0.18]), n = R.pick([12, 24, 36, 48]), i = y / 12, pay = r2(S * i / (1 - Math.pow(1 + i, -n)));
      return { type: 'sheet', q: 'В B5 посчитай ежемесячный платёж по кредиту функцией PMT. Платёж должен быть положительным.',
        cells: { A1: 'Сумма кредита', B1: S, A2: 'Ставка в год', B2: y, A3: 'Срок, мес.', B3: n, A5: 'Платёж' },
        fmt: { B1: 'rub', B2: 'pct', B5: 'rub' }, expect: { B5: pay }, sol: [['B5', '=-PMT(B2/12,B3,B1)']], vary: ['B1:B3'],
        steps: ['Ставка годовая, платежи месячные: B2/12.', 'PMT возвращает минус, поэтому ставим минус перед функцией.'],
        m: ['B5', -pay, 'PMT возвращает отрицательное число. Поставь минус перед функцией.'] };
    } },
    { id: 'xn-b', d: 3, make: function (R) {
      var p = R.int(2, 20) * 1000, y = R.pick([0.06, 0.08, 0.12]), n = R.pick([3, 5, 10]), i = y / 12, m = n * 12, fv = r2(p * (Math.pow(1 + i, m) - 1) / i);
      return { type: 'sheet', q: 'В B5 посчитай, сколько накопится при ежемесячных взносах, функцией FV.',
        cells: { A1: 'Взнос в месяц', B1: p, A2: 'Ставка в год', B2: y, A3: 'Срок, лет', B3: n, A5: 'Накоплено' },
        fmt: { B1: 'rub', B2: 'pct', B5: 'rub' }, expect: { B5: fv }, sol: [['B5', '=FV(B2/12,B3*12,-B1)']], vary: ['B1:B3'],
        steps: ['Ставка в месяц: B2/12, периодов: B3*12.', 'Взнос идёт со знаком минус: =FV(B2/12,B3*12,-B1).'],
        m: ['B5', p * m, 'Это только внесённые деньги, без процентов.'] };
    } },
    { id: 'xn-c', d: 3, make: function (R) {
      var S = R.int(5, 50) * 10000, y = R.pick([0.05, 0.08, 0.1, 0.12]), n = R.int(2, 15), fv = r2(S * Math.pow(1 + y, n));
      return { type: 'sheet', q: 'В B5 посчитай итог вклада со сложным процентом и ежегодной капитализацией.',
        cells: { A1: 'Сумма', B1: S, A2: 'Ставка', B2: y, A3: 'Лет', B3: n, A5: 'Итог' },
        fmt: { B1: 'rub', B2: 'pct', B5: 'rub' }, expect: { B5: fv }, sol: [['B5', '=B1*(1+B2)^B3']], vary: ['B1:B3'],
        steps: ['Каждый год сумма умножается на (1 + ставка).', '=B1*(1+B2)^B3.'],
        m: ['B5', r2(S * (1 + y * n)), 'Это простой процент. Здесь проценты начисляются на проценты.'] };
    } }
  ];

  G['excel-analysis'] = [
    { id: 'xa-a', d: 4, make: function (R) {
      var r = R.pick([0.08, 0.1, 0.12, 0.15]), I = R.int(5, 30) * 10000, cf = [0, 1, 2].map(function () { return R.int(3, 16) * 10000; });
      var npv = r2(-I + cf[0] / (1 + r) + cf[1] / Math.pow(1 + r, 2) + cf[2] / Math.pow(1 + r, 3));
      return { type: 'sheet', q: 'В B7 посчитай NPV проекта. Вложение (год 0) лежит в B2 со знаком «минус», потоки следующих лет — в B3:B5.',
        cells: { A1: 'Ставка', B1: r, A2: 'Вложение', B2: -I, A3: 'Год 1', B3: cf[0], A4: 'Год 2', B4: cf[1], A5: 'Год 3', B5: cf[2], A7: 'NPV' },
        fmt: { B1: 'pct', B2: 'rub', B3: 'rub', B4: 'rub', B5: 'rub', B7: 'rub' }, expect: { B7: npv }, sol: [['B7', '=B2+NPV(B1,B3:B5)']], vary: ['B1:B5'],
        steps: ['NPV дисконтирует потоки, начиная с первого периода.', 'Вложение сегодня прибавляем отдельно: =B2+NPV(B1,B3:B5).'],
        m: ['B7', r2((-I + cf[0] / (1 + r) + cf[1] / Math.pow(1 + r, 2) + cf[2] / Math.pow(1 + r, 3)) / (1 + r)), 'Вложение попало внутрь NPV и оказалось продисконтировано на год.'] };
    } },
    { id: 'xa-b', d: 4, make: function (R) {
      var names = ['Старт', 'Базовый', 'Плюс', 'Про'], cells = { A1: 'Тариф', B1: 'Цена', D1: 'Выбран', D2: 'Цена' }, fm = { E2: 'rub' }, p = [], w = R.int(0, 3);
      names.forEach(function (n, i) { var v = (i + 1) * R.int(3, 6) * 100; p.push(v); cells['A' + (i + 2)] = n; cells['B' + (i + 2)] = v; fm['B' + (i + 2)] = 'rub'; });
      cells.E1 = names[w];
      return { type: 'sheet', q: 'В E2 найди цену выбранного тарифа (он в E1) функцией VLOOKUP.',
        cells: cells, fmt: fm, expect: { E2: p[w] }, sol: [['E2', '=VLOOKUP(E1,A2:B5,2,FALSE)']], vary: ['B2:B5'],
        steps: ['VLOOKUP(что; где; номер_столбца; FALSE).', 'Цена во 2-м столбце таблицы: =VLOOKUP(E1,A2:B5,2,FALSE).'],
        m: ['E2', null, 'Без FALSE функция ищет приблизительно и на несортированном списке ошибается.'] };
    } },
    { id: 'xa-c', d: 4, make: function (R) {
      var I = R.int(5, 20) * 10000, cf = [0, 1, 2].map(function () { return Math.round(I * (R.int(40, 70) / 100) / 1000) * 1000; }), flows = [-I].concat(cf), lo = -0.9, hi = 5;
      function npv(x) { return flows.reduce(function (s, v, k) { return s + v / Math.pow(1 + x, k); }, 0); }
      for (var i = 0; i < 200; i++) { var mid = (lo + hi) / 2; if (npv(mid) > 0) lo = mid; else hi = mid; }
      return { type: 'sheet', q: 'В B6 посчитай внутреннюю норму доходности проекта функцией IRR. Вложение — B1 (минус), потоки — B2:B4.',
        cells: { A1: 'Вложение', B1: -I, A2: 'Год 1', B2: cf[0], A3: 'Год 2', B3: cf[1], A4: 'Год 3', B4: cf[2], A6: 'IRR' },
        fmt: { B1: 'rub', B2: 'rub', B3: 'rub', B4: 'rub', B6: 'pct' }, expect: { B6: Math.round(lo * 1e6) / 1e6 }, sol: [['B6', '=IRR(B1:B4)']], vary: ['B2:B4'], tol: 0.001,
        steps: ['IRR — ставка, при которой NPV равен нулю.', 'В диапазон входят все потоки, включая вложение: =IRR(B1:B4).'],
        m: ['B6', null, 'Если не включить вложение, у ряда нет отрицательного потока и IRR не считается.'] };
    } }
  ];
})();
