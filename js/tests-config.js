/* =============================================
   РЕЕСТР ТЕСТОВ — tests-config.js
   Чтобы добавить тест:
   1. Создай папку tests/<id>/questions.js
   2. Добавь объект в массив TESTS_CONFIG
   ============================================= */
const TESTS_CONFIG = [
  {
    id:            'welding',
    title:         'Сварочные работы',
    description:   'Теория и практика сварки металлов',
    icon:          '🔥',
    available:     true,
    questionsFile: 'tests/welding/questions.js'
    /* ── Шаблон для следующего теста: ─────────
    ,{
      id:            'test-id',
      title:         'Название теста',
      description:   'Описание',
      icon:          '🧪',
      available:     true,
      questionsFile: 'tests/test-id/questions.js'
    }
    ────────────────────────────────────────── */
  }
];
