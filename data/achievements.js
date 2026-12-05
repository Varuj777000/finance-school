/* Достижения. Каждое — порог по метрике (см. Adaptive.METRICS). Только за реальный прогресс, а не за клики:
   - cleanRun / unaided / variants считают лишь НОВЫЕ верные решения без подсказок (повтор уже решённой задачи не в счёт);
   - goalWeeks учитывает недели с занятиями не меньше max(цель, Rules.goals.achievementMinDays) дней.
   Полученное достижение остаётся навсегда (дата хранится в Store), даже если метрика потом упадёт. */
window.DATA = window.DATA || {};

DATA.achievementGroups = [
  { id: 'habit', title: 'Привычка' },
  { id: 'clean', title: 'Чистое решение' },
  { id: 'study', title: 'Учёба' },
  { id: 'memory', title: 'Память' },
  { id: 'logic', title: 'Логика и новое' }
];

DATA.achievements = [
  // Привычка
  { id: 'streak-3',  group: 'habit', icon: '🔥', title: 'Три дня подряд',     desc: 'Занимайся 3 дня подряд.',                   metric: 'streakBest', target: 3 },
  { id: 'streak-7',  group: 'habit', icon: '🔥', title: 'Неделя без пропусков', desc: 'Занимайся 7 дней подряд.',                metric: 'streakBest', target: 7 },
  { id: 'streak-14', group: 'habit', icon: '🔥', title: 'Две недели подряд',   desc: 'Занимайся 14 дней подряд.',                 metric: 'streakBest', target: 14 },
  { id: 'streak-30', group: 'habit', icon: '🔥', title: 'Месяц подряд',        desc: 'Занимайся 30 дней подряд.',                 metric: 'streakBest', target: 30 },
  { id: 'days-10',   group: 'habit', icon: '📆', title: 'Десять дней учёбы',   desc: 'Набери 10 дней с занятиями (не обязательно подряд).', metric: 'activeDays', target: 10 },
  { id: 'days-30',   group: 'habit', icon: '📆', title: 'Тридцать дней учёбы', desc: 'Набери 30 дней с занятиями.',               metric: 'activeDays', target: 30 },
  { id: 'goal-1',    group: 'habit', icon: '🎯', title: 'Цель недели выполнена', desc: 'Выполни цель по дням хотя бы за одну неделю.', metric: 'goalWeeks', target: 1 },
  { id: 'goal-4',    group: 'habit', icon: '🎯', title: 'Четыре недели с целью', desc: 'Выполни цель недели 4 раза.',             metric: 'goalWeeks', target: 4 },

  // Чистое решение
  { id: 'clean-10',  group: 'clean', icon: '⚡', title: 'Десять без ошибок',   desc: '10 новых задач подряд — верно и без подсказок.', metric: 'cleanRun', target: 10 },
  { id: 'clean-25',  group: 'clean', icon: '⚡', title: 'Двадцать пять без ошибок', desc: '25 новых задач подряд — верно и без подсказок.', metric: 'cleanRun', target: 25 },
  { id: 'clean-50',  group: 'clean', icon: '⚡', title: 'Полсотни без ошибок', desc: '50 новых задач подряд — верно и без подсказок.', metric: 'cleanRun', target: 50 },
  { id: 'unaided-100', group: 'clean', icon: '✅', title: 'Сто верных самому', desc: '100 новых задач решено верно без подсказок.', metric: 'unaided', target: 100 },
  { id: 'unaided-500', group: 'clean', icon: '✅', title: 'Пятьсот верных самому', desc: '500 новых задач решено верно без подсказок.', metric: 'unaided', target: 500 },

  // Учёба
  { id: 'lesson-1',  group: 'study', icon: '🎓', title: 'Первый урок',         desc: 'Пройди первый урок.',                        metric: 'lessons', target: 1 },
  { id: 'lesson-10', group: 'study', icon: '🎓', title: 'Десять уроков',       desc: 'Пройди 10 уроков.',                          metric: 'lessons', target: 10 },
  { id: 'lesson-20', group: 'study', icon: '🎓', title: 'Двадцать уроков',     desc: 'Пройди 20 уроков.',                          metric: 'lessons', target: 20 },
  { id: 'perfect-1', group: 'study', icon: '💯', title: 'Урок на 100%',        desc: 'Пройди урок без единой ошибки и подсказки.', metric: 'lessonsPerfect', target: 1 },
  { id: 'perfect-5', group: 'study', icon: '💯', title: 'Пять уроков на 100%', desc: 'Пройди 5 уроков на 100%.',                   metric: 'lessonsPerfect', target: 5 },
  { id: 'block-1',   group: 'study', icon: '🏁', title: 'Первый блок пройден', desc: 'Пройди все уроки первого блока.',            metric: 'blocks', target: 1 },
  { id: 'block-2',   group: 'study', icon: '🏁', title: 'Два блока пройдено',  desc: 'Пройди все уроки двух блоков.',              metric: 'blocks', target: 2 },
  { id: 'block-3',   group: 'study', icon: '🏁', title: 'Три блока пройдено',  desc: 'Пройди все уроки трёх блоков.',              metric: 'blocks', target: 3 },
  { id: 'exam-1',    group: 'study', icon: '🎓', title: 'Первый экзамен сдан', desc: 'Сдай экзамен по любому блоку.',              metric: 'exams', target: 1 },
  { id: 'exam-all',  group: 'study', icon: '🎓', title: 'Все экзамены сданы',  desc: 'Сдай экзамены по всем четырём блокам.',      metric: 'exams', target: 4 },
  { id: 'mastered-1',  group: 'study', icon: '⭐', title: 'Первая освоенная тема', desc: 'Доведи одну тему до статуса «Освоена».', metric: 'mastered', target: 1 },
  { id: 'mastered-5',  group: 'study', icon: '⭐', title: 'Пять тем освоено',  desc: 'Доведи пять тем до статуса «Освоена».',      metric: 'mastered', target: 5 },
  { id: 'mastered-10', group: 'study', icon: '⭐', title: 'Десять тем освоено', desc: 'Доведи десять тем до статуса «Освоена».',   metric: 'mastered', target: 10 },

  // Память
  { id: 'review-1',  group: 'memory', icon: '🧠', title: 'Тема закрепилась',    desc: 'Дойди в одной теме до повторения через три недели и дольше.', metric: 'reviewStrong', target: 1 },
  { id: 'review-3',  group: 'memory', icon: '🧠', title: 'Три темы в памяти',   desc: 'Доведи три темы до повторений раз в три недели и реже.',      metric: 'reviewStrong', target: 3 },
  { id: 'review-8',  group: 'memory', icon: '🧠', title: 'Восемь тем в памяти', desc: 'Доведи восемь тем до повторений раз в три недели и реже.',    metric: 'reviewStrong', target: 8 },
  { id: 'notebook-5',  group: 'memory', icon: '📓', title: 'Пять ошибок исправлено',    desc: 'Исправь 5 ошибок из тетрадки: дважды подряд верно.',  metric: 'notebookCleared', target: 5 },
  { id: 'notebook-20', group: 'memory', icon: '📓', title: 'Двадцать ошибок исправлено', desc: 'Исправь 20 ошибок из тетрадки.',                      metric: 'notebookCleared', target: 20 },
  { id: 'notebook-50', group: 'memory', icon: '📓', title: 'Пятьдесят ошибок исправлено', desc: 'Исправь 50 ошибок из тетрадки.',                     metric: 'notebookCleared', target: 50 },

  // Логика и новое
  { id: 'logic-10',  group: 'logic', icon: '🧩', title: 'Десять головоломок',   desc: 'Реши верно 10 разных задач на логику.',     metric: 'logicSolved', target: 10 },
  { id: 'logic-50',  group: 'logic', icon: '🧩', title: 'Пятьдесят головоломок', desc: 'Реши верно 50 разных задач на логику.',    metric: 'logicSolved', target: 50 },
  { id: 'logic-100', group: 'logic', icon: '🧩', title: 'Сто головоломок',      desc: 'Реши верно 100 разных задач на логику.',    metric: 'logicSolved', target: 100 },
  { id: 'variant-10',  group: 'logic', icon: '🔄', title: 'Десять новых вариантов',  desc: 'Реши верно без подсказок 10 «новых вариантов» задач.',  metric: 'variants', target: 10 },
  { id: 'variant-50',  group: 'logic', icon: '🔄', title: 'Пятьдесят новых вариантов', desc: 'Реши верно без подсказок 50 «новых вариантов».',      metric: 'variants', target: 50 },
  { id: 'variant-200', group: 'logic', icon: '🔄', title: 'Двести новых вариантов',  desc: 'Реши верно без подсказок 200 «новых вариантов».',        metric: 'variants', target: 200 },

  // Итоговый проект
  { id: 'finplan', group: 'logic', icon: '🧭', title: 'Составил финансовый план', desc: 'Пройди все 5 шагов «Моего финансового плана» до итогового отчёта.', metric: 'finplan', target: 1 }
];
