/* Маршрут: блоки → модули → уроки; темы (topics) связывают уроки и задачи. */
window.DATA = window.DATA || {};

DATA.blocks = [
  { id: 'base',     title: 'База',                 desc: 'Проценты, доли и уверенная работа с числами в быту.' },
  { id: 'money',    title: 'Деньги',               desc: 'Бюджет, вклады, кредиты и инфляция — как устроены личные деньги.' },
  { id: 'thinking', title: 'Финансовое мышление',  desc: 'Риск, выгода и типичные ловушки при принятии решений.' },
  { id: 'spec',     title: 'Специализация',        desc: 'Углубление в выбранное направление.' }
];

DATA.modules = [
  { id: 'percent', blockId: 'base', title: 'Проценты', desc: 'От «что такое процент» до сложного процента.' },
  { id: 'numbers', blockId: 'base', title: 'Числа и графики', desc: 'Пропорции и масштаб, среднее и медиана, чтение графиков и диаграмм.' },
  { id: 'money', blockId: 'money', title: 'Деньги', desc: 'Инфляция, вклады, кредиты, налоги и личный бюджет.' },
  { id: 'protect', blockId: 'money', title: 'Защита денег', desc: 'Мошенники и пирамиды, подушка безопасности, выход из долгов.' },
  { id: 'excel', blockId: 'money', title: 'Excel', desc: 'Таблицы и формулы для личных и рабочих финансов.' },
  { id: 'thinking', blockId: 'thinking', title: 'Финансовое мышление', desc: 'Отчёты, маржа, вероятность, риск, дисконтирование и ловушки решений.' },
  { id: 'data', blockId: 'thinking', title: 'Данные и решения', desc: 'Выборка и ошибка выжившего, корреляция и причина, проверка цифр в рекламе.' },
  { id: 'invest', blockId: 'spec', title: 'Основы инвестиций', desc: 'Акции и облигации, фонды и комиссии, диверсификация, доходность.' },
  { id: 'business', blockId: 'spec', title: 'Бизнес в цифрах', desc: 'Показатели компании, юнит-экономика и кассовые разрывы.' },
  { id: 'life', blockId: 'spec', title: 'Валюта, страховка, длинные цели', desc: 'Курсы и валютный риск, страхование, накопления на десятилетия.' }
];

DATA.topics = [
  { id: 'pct-share',    kind: 'money', title: 'Доля и процент',               blockId: 'base', lessonId: 'percent-1' },
  { id: 'pct-of-num',   kind: 'money', title: 'Процент от числа',             blockId: 'base', lessonId: 'percent-2' },
  { id: 'pct-change',   kind: 'money', title: 'Рост и падение на %',          blockId: 'base', lessonId: 'percent-3' },
  { id: 'pct-chain',    kind: 'money', title: 'Последовательные изменения',   blockId: 'base', lessonId: 'percent-4' },
  { id: 'pct-points',   kind: 'money', title: 'Проценты и процентные пункты', blockId: 'base', lessonId: 'percent-5' },
  { id: 'pct-interest', kind: 'money', title: 'Простой и сложный процент',    blockId: 'base', lessonId: 'percent-6' },
  { id: 'numbers-ratio',   kind: 'money', title: 'Пропорции и масштаб',      blockId: 'base', lessonId: 'numbers-1' },
  { id: 'numbers-average', kind: 'money', title: 'Среднее, медиана, мода',   blockId: 'base', lessonId: 'numbers-2' },
  { id: 'numbers-charts',  kind: 'money', title: 'Графики и диаграммы',      blockId: 'base', lessonId: 'numbers-3' },

  { id: 'money-inflation', kind: 'money', title: 'Инфляция и реальная стоимость', blockId: 'money', lessonId: 'money-1' },
  { id: 'money-rule72',    kind: 'money', title: 'Сложный процент и правило 72',  blockId: 'money', lessonId: 'money-2' },
  { id: 'money-effrate',   kind: 'money', title: 'Эффективная ставка',            blockId: 'money', lessonId: 'money-3' },
  { id: 'money-loans',     kind: 'money', title: 'Кредиты и переплата',           blockId: 'money', lessonId: 'money-4' },
  { id: 'money-compare',   kind: 'money', title: 'Вклад или кредит',              blockId: 'money', lessonId: 'money-5' },
  { id: 'money-tax',       kind: 'money', title: 'Налоги',                        blockId: 'money', lessonId: 'money-6' },
  { id: 'money-budget',    kind: 'money', title: 'Личный и корпоративный бюджет', blockId: 'money', lessonId: 'money-7' },

  { id: 'protect-scams',   kind: 'money', title: 'Мошенники и пирамиды',   blockId: 'money', lessonId: 'protect-1' },
  { id: 'protect-cushion', kind: 'money', title: 'Подушка безопасности',   blockId: 'money', lessonId: 'protect-2' },
  { id: 'protect-debt',    kind: 'money', title: 'Как выбраться из долгов', blockId: 'money', lessonId: 'protect-3' },

  { id: 'excel-basics',    kind: 'money', tool: 'excel', title: 'Excel: формулы и ссылки',      blockId: 'money', lessonId: 'excel-1' },
  { id: 'excel-functions', kind: 'money', tool: 'excel', title: 'Excel: функции и условия',     blockId: 'money', lessonId: 'excel-2' },
  { id: 'excel-finance',   kind: 'money', tool: 'excel', title: 'Excel: финансовые модели',     blockId: 'money', lessonId: 'excel-3' },
  { id: 'excel-analysis',  kind: 'money', tool: 'excel', title: 'Excel: анализ проектов',       blockId: 'money', lessonId: 'excel-4' },

  { id: 'think-reports',  kind: 'money', title: 'Три отчёта компании',            blockId: 'thinking', lessonId: 'think-1' },
  { id: 'think-margin',   kind: 'money', title: 'Маржа и точка безубыточности',   blockId: 'thinking', lessonId: 'think-2' },
  { id: 'think-ev',       kind: 'money', title: 'Вероятность и ожидаемое значение', blockId: 'thinking', lessonId: 'think-3' },
  { id: 'think-risk',     kind: 'money', title: 'Риск и доходность',              blockId: 'thinking', lessonId: 'think-4' },
  { id: 'think-discount', kind: 'money', title: 'Дисконтирование, NPV и IRR',     blockId: 'thinking', lessonId: 'think-5' },
  { id: 'think-biases',   kind: 'money', title: 'Когнитивные ловушки',            blockId: 'thinking', lessonId: 'think-6' },

  { id: 'data-sample', kind: 'money', title: 'Выборка и ошибка выжившего',   blockId: 'thinking', lessonId: 'data-1' },
  { id: 'data-cause',  kind: 'money', title: 'Корреляция — не причина',      blockId: 'thinking', lessonId: 'data-2' },
  { id: 'data-decide', kind: 'money', title: 'Решение по данным',            blockId: 'thinking', lessonId: 'data-3' },

  { id: 'invest-assets',    kind: 'money', title: 'Акции и облигации',      blockId: 'spec', lessonId: 'invest-1' },
  { id: 'invest-fees',      kind: 'money', title: 'Фонды и комиссии',       blockId: 'spec', lessonId: 'invest-2' },
  { id: 'invest-diversify', kind: 'money', title: 'Диверсификация',         blockId: 'spec', lessonId: 'invest-3' },
  { id: 'invest-yield',     kind: 'money', title: 'Доходность и реклама',   blockId: 'spec', lessonId: 'invest-4' },

  { id: 'business-ratios', kind: 'money', title: 'Показатели компании', blockId: 'spec', lessonId: 'business-1' },
  { id: 'business-unit',   kind: 'money', title: 'Юнит-экономика',      blockId: 'spec', lessonId: 'business-2' },
  { id: 'business-cash',   kind: 'money', title: 'Кассовые разрывы',    blockId: 'spec', lessonId: 'business-3' },
  { id: 'life-currency',   kind: 'money', title: 'Валюта и курсы',      blockId: 'spec', lessonId: 'life-1' },
  { id: 'life-insurance',  kind: 'money', title: 'Страхование',         blockId: 'spec', lessonId: 'life-2' },
  { id: 'life-longterm',   kind: 'money', title: 'Длинные цели',        blockId: 'spec', lessonId: 'life-3' },

  { id: 'logic-series',    kind: 'logic', title: 'Числовые ряды' },
  { id: 'logic-syllogism', kind: 'logic', title: 'Силлогизмы' },
  { id: 'logic-fallacy',   kind: 'logic', title: 'Ошибки в рассуждениях' },
  { id: 'logic-conditions', kind: 'logic', title: 'Рассуждения с условиями' },
  { id: 'logic-probability', kind: 'logic', title: 'Парадоксы вероятности' },
  { id: 'logic-sequences', kind: 'logic', title: 'Ряды чисел и фигур' },
  { id: 'logic-deduction', kind: 'logic', title: 'Дедукция' },
  { id: 'logic-liars', kind: 'logic', title: 'Рыцари и лжецы' },
  { id: 'logic-weights', kind: 'logic', title: 'Взвешивания и переливания' },
  { id: 'logic-lateral', kind: 'logic', title: 'Нестандартные задачи' },
  { id: 'logic-spatial', kind: 'logic', title: 'Пространственные задачи' }
];
