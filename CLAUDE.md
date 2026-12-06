# Финансовая школа — архитектура и правила

Учебный сайт для одного ученика-новичка. Русский интерфейс. Подробности работы функций — в коде и `tests/`; здесь только правила и карта.

## Жёсткие ограничения
- Только чистые HTML/CSS/JS. Без сборки, npm, внешних библиотек, шрифтов, CDN, обращений к API и ИИ.
- Работает при двойном клике на `index.html` (`file://`) и на GitHub Pages: **никаких `fetch`, ES-модулей, `.json`-данных**. Данные — в `.js`, кладутся в `window.DATA`.
- Весь прогресс — в `localStorage` **только через `js/storage.js`** (`window.Store`).
- Дизайн: CSS-переменные в `:root`, светлая/тёмная тема через `prefers-color-scheme`, адаптив. Новые стили — в `css/style.css`, цвета только через переменные.
- Все числа настройки (пороги, веса, минуты, проценты, диапазоны ползунков) — только в `js/rules.js` (`window.Rules`).
- Стиль кода: ES5 внутри IIFE, глобальные `Rules, Store, Adaptive, Validate, App, Exercises, DATA`. Комментарии на русском, короткие. Текст из данных — через `textContent`; `innerHTML` только для `sections[].html/example` (наш контент).
- **Схемы в уроках:** встроенный `<figure class="fig"><svg viewBox role="img" aria-label>…</svg><figcaption>` в `sections[].html`; цвета только классами `.fig-*` из `css/style.css` (никаких `fill=`/`stroke=`/`style=` с цветом), числа на схемах считать честно; проверяет `tests/figures.test.js`.
- **Правила контента:** всё учебное, без привязки к стране (ставки, налоги, курсы, пенсии, страховки — условные примеры, так и сказано в тексте); без реальных компаний, фондов, брокеров, законов; никаких советов, что покупать/куда вкладывать, и прогнозов курса — объясняем расчёт и риск. В налогах оптимизация (законные вычеты) отделена от уклонения.

## Структура
- Страницы-оболочки (9, в корне; **одинаковый список data/core-скриптов**): `index, lesson, practice, progress, excel, budget, bank, glossary, finplan .html`.
- `data/`: `blocks.js` (DATA.blocks/modules/topics), `dsl.js` (`DATA.mk.group(...)`), `lessons/<модуль>.js`, `exercises/<модуль>.js` (+ `logic.js`, `logic2.js` — раздел «Логика»), `generators*.js` (шаблоны вариантов), `map.js` (`DATA.topicLinks`), `glossary.js`, `achievements.js`.
- Модули: блок `base` — `percent`, `numbers`; `money` — `money`, `protect`, `excel`; `thinking` — `thinking`, `data`; `spec` — `invest`, `business` (+ урок `business-3`), `life`. Уроки и задачи — в `data/lessons|exercises/<id>.js` (`business-3` лежит в `life.js`).
- `js/`: ядро `rules, storage, adaptive, validate, app, exercises` и `sheet-engine` (движок формул); спец-скрипты: `sheet-ui` (excel, practice), `calculators` (lesson), `glossary` (lesson, glossary), `map` (progress), `budget` (budget, finplan), `bank`, `finplan`; `page-<имя>.js` — логика страницы; `practice/` — режимы `train, logic, series, review, notebook, exam, placement` (`Practice.modes.<имя> = function (root, params)`; общее и `window.Practice` — в `page-practice.js`).
- `tools/bump-version.js`, `tests/`.
- **Порядок скриптов:** `data/*` → `rules` → `sheet-engine` → `storage` → `adaptive` → `validate` → `app` → `exercises` → (спец-скрипты страницы) → `page-*`. Новый data-файл или ядро-скрипт добавляй **во все .html в корне** одним набором (`tests/pages.test.js` сверяет). Строку вставляй рядом с родственными файлами (lessons к lessons, generators к generators), а не в конец — меньше конфликтов слияния.
- **Версия `?v=`:** перед выкладкой запускай `node tools/bump-version.js` — он ставит один `?v=` на все `script src` и `link href` во всех html. Новые файлы подключай с любым `?v=`; `pages.test.js` проверит единую версию. Тесты читают src регуляркой `([^"?]+)(?:\?[^"]*)?`.

## Модель данных
Иерархия **блок → модуль → урок**; урок связан с **темой**; задачи привязаны к теме и (обычные) к уроку.
- Блок `{id,title,desc}` — 4: `base → money → thinking → spec`. Следующий блок открывается, когда у предыдущего `pct >= Rules.blockUnlockPercent`. **Открытие «липкое»:** `Adaptive.blockUnlocked` считает блок открытым, если он «начат» (`blockStarted`: пройденный урок или ответы по его темам), — добавление уроков в блок ничего не закрывает.
- Модуль `{id,blockId,title,desc}`; уроки внутри идут по порядку.
- Тема `{id, kind:'money'|'logic', title, blockId, lessonId, tool?:'excel'}` (у `logic` блока и урока нет).
- Урок `{id,moduleId,topic,minutes,title,lead,sections:[{title,html,example,calc?,check}]}`. Строго **8–10 задач** (`Rules.lessonExercises`); у Excel-уровней — `Rules.sheet.lessonTasks`.
- **`check` — у каждого раздела** (тест требует): `{q, o:[3 различных варианта], a, why}`; проверяет понимание раздела, неверные варианты — типичные заблуждения, верный не пересказан в `q`. Ничего не пишется в Store.
- Задача `{id,topic,lessonId,type,difficulty:1..3,question,steps:[...],mistake:{text,...}}`:
  - `choice`: `options`, `answer` (индекс), `mistake.option`; `number`: `answer`, `tolerance` (только на округление), `unit`, `mistake.value(+tolerance)`; `text`: `answers`, `contains`, `mistake.answers` (сравнение без регистра, пробелов, знаков, «ё»).
  - `case`: `title`, `intro`, `parts` (≥ `Rules.cases.minParts` шагов-задач со своими `steps`/`mistake`; `group.case({...})`). Кейс — обычное задание урока; в Store пишется **одна** запись по `ex.id` (верно, если доля верных шагов ≥ `Rules.cases.passPercent`); шаг даёт `Adaptive.casePart(ex,i)` (id вида `xxx#2`).
  - `spot` («Найди ошибку в решении»): `work` (3–6 строк, ровно одна неверная), `answer` (индекс неверной строки), `mistake.option` (строка, которую часто выбирают зря, ≠ `answer`), `steps` (что не так и как верно); `group.spot({d,q,w,a,steps,m:[idx,текст]})`; строки — radiogroup, «сначала сам» не скрывает; подсказки без шагов разбора (`hintsFor`), в тетради `mine/right` = «Строка N: …».
  - `sheet` — см. Excel. Логика: те же типы, без `lessonId`, **ровно 2 различные подсказки** `hints`.
- `steps` — разбор после ответа; `mistake.text` — «частая ошибка» (подсвечивается, если выбрана именно она). Числовые ответы считай **независимо от данных** (прямой формулой в тестах).

## Состояние (Store)
Поля: `lessons, topics, exercises, days, logic, puzzle, notebook, plan, budget, finplan, achievements, counts, placement, exams, cleared, settings` (схема — `blank()` в `js/storage.js`). Данные меняют только методы `Store`: `recordAnswer, completeLesson, markLessonKnown, setSetting, setLogicDaily, setPuzzleOffset, notebookResult/notebookDismiss, setBudget, setFinplan, setPlacement, recordExam, unlockAchievement, importJSON/exportJSON/reset`. Ввод проходит через `sanitize*` (мусор отбрасывается). Несовместимое изменение схемы — повысь `version` и допиши миграцию в `sanitize`; новые необязательные поля `version` не меняют (`sanitize` подставляет пустые значения старым сохранениям). Новое поле входит в экспорт/импорт и `reset`. `Store.onChange` — хук после `recordAnswer/completeLesson` (ошибки глотаются).

## Адаптивность (`js/adaptive.js`)
Статус темы `new / weak / normal / mastered` (`Rules.status`). Ошибка → `priority += Rules.priority.onWrong` («Не знаю» — `onDontKnow`), верный уменьшает. Вес темы = `statusBase + priority·perPriority`, вес задачи × `exerciseFactors`. `buildSession` набирает задачи на 30/45/60 минут (`Rules.training.minutesPerDifficulty`) из тем с пройденным уроком или уже начатых; задания-таблицы в обычную тренировку не входят.

## Как добавить
- **Урок в модуль:** урок в `data/lessons/<модуль>.js` (уникальный `id`, существующие `moduleId`/`topic`; все разделы с `check`); новая тема — в `DATA.topics` с `lessonId`, `blockId`; `DATA.mk.group('<lessonId>','<topicId>','<префикс>')` в `data/exercises/<модуль>.js`, 8–10 задач от простых к сложным, у каждой `steps` и `m`; межмодульные связи — в `data/map.js`; термины — в `glossary.js`. Открой страницу: красного баннера (`Validate.run()`) быть не должно.
- **Модуль:** запись в `DATA.modules`, файлы `lessons/<id>.js`, `exercises/<id>.js` (при необходимости `generators-<id>.js`), подключить во все html; блоки уже заведены.
- **Тип упражнения:** ветка в `Exercises.check`, `answerText`, `render` и в `Validate.checkExercise`; опиши поля здесь.
- **Шаблон варианта:** объект в `DATA.generators[topicId]` (см. «Генератор вариантов»).
- **Калькулятор:** ключ в `Rules.calculators` (диапазоны только там), функция расчёта и записи `VIEWS`/`FIELDS` в `calculators.js`; в разделе урока `calc: '<имя>'`. Сейчас: `compound, effective, loan, npv, inflation, payback`; `Calculators.*` — чистые функции + `render(name)`.
- **Достижение:** запись в `data/achievements.js`; новая метрика — функция в `Adaptive.METRICS`.
- **Задание-таблица / функция Excel:** см. Excel.

## Тесты (`tests/`)
`node tests/run.js` (нужен только Node; код выхода 1 при провале); один набор — `node tests/<имя>.test.js`. Наборы `*.test.js` загружают скрипты в `vm` с поддельным `localStorage`, печатают `OK`/`FAIL`; итог считает `run.js` (новый набор находится сам). Наборы: generators, variants, hints, hints-leak, solve-first, notebook, review, plan, week, map, goals, exam, placement, selfcheck, storage, pages, glossary, budget, bank, finplan, protect, invest, life, numbers, data-module. Сдавать работу — только при зелёном `node tests/run.js`.

## Как работает команда
- **Лидер (Opus)** ведёт план, ставит задачи и принимает работу (тесты, `Validate`, браузер); код сам не пишет.
- **Работники (Sonnet)** делают задачу в своей копии (worktree), сдают только при зелёном `node tests/run.js`; коммит по-русски с последней строкой `Co-Authored-By: ...`; отчёт до 150 слов.
- Параллельные задачи не правят одни и те же файлы; новые строки в списках скриптов — рядом с родственными, а не в конец.

## Готовые функции (кратко)
**Генератор вариантов** (`data/generators*.js`): `DATA.generators[topic] = [{id,d,make(R)}]`; `make` возвращает `{type:'number'|'choice', q, a, steps, m:[...]}` (число: `tol?`, `unit?`; choice: `o`); ответ, разбор и ошибка считаются прямой формулой в шаблоне. Логика добавляет `h:[2 подсказки]` и проверяет единственность решения перебором; Excel — `{type:'sheet', cells, fmt, expect, sol, vary, ...}` (`excel.html?variant=<тема>`, `?task=gen-<шаблон>`). `Adaptive.makeFromTemplate` → `id='gen-<шаблон>'`, `generated:true`; `buildSession`/`buildSeries` заменяют решённые верно задачи вариантами (`Rules.variants`). `checkGenerators` в `validate.js` прогоняет шаблоны. `generators-concepts.js` идёт после `generators.js` (берёт `DATA.genHelpers`); налоговые шаблоны — с пометкой «условная ставка».

**Тетрадь ошибок** (`mode=notebook`, `Rules.notebook`): `Store.notebook[id]={topicId,firstAt,lastAt,wrong,streak,q,mine,right,dk}` создаёт `recordAnswer` при ошибке/«Не знаю» (нужны `q,mine,right`); `clearStreak` верных подряд — запись удаляется (`cleared++`). С `variantAfterStreak` повтор идёт новым вариантом. Варианты и личные задачи — с `{skipNotebook:true}`; таблицы решаются в Excel.

**Повторение** (`mode=review`, `Rules.review`): `topics[id].review={step,due}` обновляет `recordAnswer` (ошибка → шаг 0; верно в срок → шаг вперёд; раньше срока — без изменений). `Adaptive.dueTopics/nextReview/reviewTasks/reviewSession`; Excel-темы не входят.

**План на сегодня** (главная, `Rules.plan`): `Adaptive.dailyPlan(key)` — шаги `review → notebook → lesson → train → puzzle`; выполненный шаг остаётся в списке (`Store.plan[дата][шаг]={ref}`; отмечают `completeLesson` и итоги режимов). `App.planNext()` — «Дальше по плану».

**Логика, «Задача дня», «Серия»** (`logic.js`, `logic2.js`, `Rules.logic`): задач на тему ≥ `minPerTopic`, внутри темы сложность не убывает, ровно 2 подсказки, **ответ единственный** (дедукции и рыцари/лжецы проверяются перебором); старые `lg-*` не менять. `Adaptive.dailyPuzzle(dateKey, offset)` детерминированна по дате; `buildSeries(topic, n, rng)`; валидатор — `checkTrainer`.

**Подсказки** (`Rules.hints`): `Exercises.hintsFor(ex)` — свои `hints` или построенные из `steps` (без последнего и не дальше шага, где назван итог — `leaksAnswer`), ≤ `maxAuto`; пиши `steps` так, чтобы итог не появлялся рано. Верный ответ с подсказкой **не двигает прогресс** (`priorityOnCorrect`, `recentCredit` 0,5, не сдвигает `review`, не растит серию тетради, в уроке `lessonCredit` 0,5); неверный — обычный. В кейсах, Excel и диагностике подсказок нет.

**Режим «сначала сам»** (`Rules.solveFirst`): варианты `choice` скрыты до «Показать варианты»; написанный ответ ни с чем не сравнивается и не записывается (барьер против узнавания). `settings.solveFirst`; `Exercises.render(..., {solveFirst:false})` отключает.

**Сводка недели** (`progress.html#week`, `Rules.week`): `Adaptive.weekSummary(key)` сравнивает 7 дней с предыдущими 7; данные `days[дата].t={тема:[ответов, верно, верно с подсказкой]}` пишет `recordAnswer` (старше `keepTopicDays` подрезается), `Store.dayTopics/dayCleared` пропускают повреждённое.

**Карта знаний** (`progress.html#map`, `js/map.js`, `data/map.js`, `Rules.map`): `Adaptive.topicGraph()` — связи внутри модуля выводятся из порядка уроков, между модулями — `DATA.topicLinks=[[от,к],...]` (валидатор `checkMap`: темы существуют, нет дублей и **циклов**); `topicNode`, `keystone()` (слабое звено).

**Цели и достижения** (`progress.html#goals`, `Rules.goals`, `data/achievements.js`): `weekGoal(key)` — календарная неделя, занятие = день с ≥ `Rules.streak.minAnswersPerDay` ответов. Достижение получено при `Adaptive.METRICS[metric]() >= target`; `checkAchievements()` пишет `Store.achievements[id]=дата` — **навсегда**. **Честность:** `counts={unaided,variants,run,runBest}` растут только от **новых** верных решений **без подсказок** (повтор уже решённой верно — ни в счёт, ни в обрыв серии; ошибка, «Не знаю» и подсказка обрывают `run`; варианты всегда новые); `goalWeeks` требует ≥ `max(цель, achievementMinDays)` дней; метрики `lessons/lessonsPerfect/blocks` не считают уроки с `placed`. Тост — `App.announce()` через `Store.onChange`; `validate.js` — `checkAchievements`.

**Экзамен** (`mode=exam[&block=ID]`, `Rules.exam`): открыт при пройденных уроках блока (`Adaptive.examOpen`); `buildExam` берёт темы по кругу, по возможности варианты, без кейсов и подсказок; в «Деньгах» последние `sheetTasks` — задания-таблицы. `Store.recordExam(id,pct)` → `{best,last,attempts,passed}` (`best/passed` не ухудшаются); **экзамен ничего не блокирует**.

**Входная диагностика** (`mode=placement`, `Rules.placement`): `buildPlacement` — по `tasksPerLesson` задач на урок блоков `base`, `money` (без Excel); ответы **не пишутся** (`{record:false, hints:false}`); `applyPlacement(ids)` → `Store.markLessonKnown` (`done`, `placed`, `best=bestOnPlaced`; отмечается цепочка с начала модуля, «дыра» обрывает); честное прохождение снимает `placed`. Карточка на главной, пока нет ответов и не нажато «Не надо» (`settings.placementHidden`).

**Excel-тренажёр** (`excel.html`, модуль `excel`, уровни `excel-1…4`; `Rules.sheet`): задание `type:'sheet'` (`group.sheet({...})`): `sheet.cells` (непустые заблокированы), `sheet.fmt`, `expect`, `solutions` (`[ячейка,'=формула',до?]`), `vary`, `tolerance`, `noRefs`, `steps`, `mistake:{cell,value,text}`. `Sheet.checkTask` проверяет **результат**: в целях формулы со ссылками, значение = `expect`, формула ведёт себя как эталонная на `vary × varyFactors`; попыток `Rules.sheet.attempts`; `Validate` требует, чтобы эталон проходил проверку, а готовые числа — нет. `expect` считай отдельно от движка. Движок `js/sheet-engine.js` без `eval` (токенизатор → AST, кэш и граф зависимостей, ошибки `#ДЕЛ/0!` и др., CSV с `;`); функция = одна запись `Sheet.register('NAME',{min,max,lazy?,fn})` + проверка в тестах против независимого расчёта. Ответы идут в `Store.recordAnswer`; UI — `page-excel.js`, `SheetUI.mountTask`.

**Мой бюджет** (`budget.html`, `js/budget.js`, `Rules.budget`): `Store.budget()/setBudget` (`{income,expenses,goal}`, суммы в месяц, очистка `sanitizeBudget`); `Budget.*` — чистые функции (`totals`, `split`, `monthsToGoal`, `goalScenarios`, `insights` — нейтральные, `task`). Категории и ориентир 50/30/20 — `Rules.budget` (учебный, не рекомендация). Задачи по своим числам (`my-share/free/months`, плашка «Твои числа») идут в статистику темы, но **не в тетрадь**.

**Проверка банка** (`bank.html`, `js/bank.js`, `Rules.bank`): вклад (`Bank.deposit`, `depositCompare`: капитализация, налог, эффективная и реальная ставка) и кредит (`Bank.loan`: аннуитет/дифф., комиссии, полная стоимость бисекцией); ввод проверяет `Bank.check`; **ничего не сохраняется**; вердикты нейтральные.

**Финплан** (`finplan.html`, `js/finplan.js`, `Rules.finplan`): мастер из шагов (доходы и расходы из бюджета → подушка → долги → цель → отчёт с печатью). `Store.finplan()/setFinplan` (`{debts,cushionSaved,cushionMonths,extra,strategy,reached}`); `FinPlan.cushion/debtLoad/payoff` (лавина или снежный ком, помесячная симуляция)/`compare`/`insights`; достижение `finplan` — по `reached` и честным условиям метрики.

**Словарь** (`glossary.html`, `data/glossary.js`, `js/glossary.js`, `Rules.glossary`): `{id,term,def,aliases,lessonId}`, число терминов в границах `minTerms…maxTerms` (при росте подними максимум); все падежи и синонимы — в `aliases` (формы не повторяются между терминами); `Glossary.mark` подсвечивает первое вхождение в `.prose`/`.example` урока; общие слова без нужды не добавляй.

## Оформление, доступность, печать (`css/style.css`, `Rules.ui`)
- Палитра `--primary`/`--accent` + акценты; белый текст только на «плотных» цветах через `--on-strong`. Анимации (`App.countUp`, `reveal`, `App.confetti`, тряска/pop ответа) отключаются при `prefers-reduced-motion`. На телефоне (≤720px) меню — панель внизу экрана.
- `App.init(page, render)` ставит на `body` класс `page-<ключ>`, ссылку «Перейти к содержимому» (`.skip-link`), `#app` фокусируемый. В задачах заголовок результата `.fb-head` и вопрос `.ex-q` получают фокус программно (не при `autofocus:false`); варианты — `radiogroup` со стрелками.
- Печать: `@media print` в конце css; конспект урока — `body.page-lesson`, отчёт финплана — без шапки и вкладок.

## Готово
Каркас и 4 блока; модули percent, numbers, money, protect, excel, thinking, data, invest, business, life; раздел «Логика» и задача дня; генераторы вариантов; тетрадь, повторение, план дня, сводка недели, карта, достижения, экзамен, диагностика, «Проверь себя»; бюджет, банк, финплан, словарь; доступность, печать, версии `?v=`.
