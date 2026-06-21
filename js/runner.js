'use strict';
/* ====================================================
   RUNNER.JS — универсальный движок тестов
   Работает с любым tests/<id>/questions.js
   ==================================================== */

// ── КОНСТАНТЫ ──────────────────────────────────────
const DIFF_MAP = { 3: 3, 4: 2, 5: 1 }; // grade level → difficulty value

const GRADING = {
  // [минимальный % → итоговая оценка]
  3: [[50, 3], [0, 2]],
  4: [[50, 4], [30, 3], [0, 2]],
  5: [[70, 5], [50, 4], [30, 3], [0, 2]]
};

const GRADE_INFO = {
  2: { label: 'Неудовлетворительно', color: '#E03030', icon: '😔', bg: 'rgba(224,48,48,0.08)'  },
  3: { label: 'Удовлетворительно',   color: '#2980b9', icon: '📘', bg: 'rgba(41,128,185,0.08)' },
  4: { label: 'Хорошо',             color: '#b8760a', icon: '📙', bg: 'rgba(183,118,10,0.08)'  },
  5: { label: 'Отлично',            color: '#3355CC', icon: '🏆', bg: 'rgba(51,85,204,0.08)'   }
};

const LETTERS = ['А', 'Б', 'В', 'Г'];

// ── СОСТОЯНИЕ ──────────────────────────────────────
const S = {
  testId:       null,
  testConfig:   null,
  name:         '',
  group:        '',
  level:        null,   // выбранная оценка: 3, 4 или 5
  questions:    [],     // отфильтрованные вопросы
  current:      0,
  score:        0,
  answered:     false,
  selected:     null,   // индекс выбранного варианта (до Проверить)
  checkPhase:   false,  // false = ждём «Проверить», true = ждём «Далее»
  hintsUsed:    0,
  hintLimit:    0,
  startTime:    null,
  elapsed:      0,
  timerInterval:null,
  log:          []      // [{q, chosen, correct, isRight}]
};

// ── УТИЛИТЫ ────────────────────────────────────────
const $  = id  => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);

function showScreen(id) {
  $$('.screen').forEach(el => el.classList.remove('active'));
  $(id)?.classList.add('active');
}
function openModal(id)  { $(id)?.classList.remove('hidden'); }
function closeModal(id) { $(id)?.classList.add('hidden'); }

function fmtTime(sec) {
  return `${String(Math.floor(sec / 60)).padStart(2,'0')}:${String(sec % 60).padStart(2,'0')}`;
}

function esc(str) {
  const d = document.createElement('div');
  d.textContent = str || '';
  return d.innerHTML;
}

function calcGrade(level, pct) {
  for (const [min, g] of GRADING[level]) {
    if (pct >= min) return g;
  }
  return 2;
}

function shakeEl(id) {
  const el = $(id);
  if (!el) return;
  el.classList.remove('shake');
  void el.offsetWidth;
  el.classList.add('shake');
}

// ── ИНИЦИАЛИЗАЦИЯ ──────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const params = new URLSearchParams(location.search);
  S.testId = params.get('test');

  if (!S.testId || typeof TESTS_CONFIG === 'undefined') {
    return showErr('Не удалось определить тест. Вернитесь на главную.');
  }
  S.testConfig = TESTS_CONFIG.find(t => t.id === S.testId);
  if (!S.testConfig) return showErr('Тест не найден в реестре.');

  document.title = S.testConfig.title + ' — Тестовые формы';
  $('entry-icon').textContent  = S.testConfig.icon || '📋';
  $('entry-title').textContent = S.testConfig.title;
  $('entry-desc').textContent  = S.testConfig.description || '';

  // Загружаем questions.js динамически
  const script   = document.createElement('script');
  script.src     = S.testConfig.questionsFile;
  script.onload  = onQuestionsLoaded;
  script.onerror = () => showErr('Не удалось загрузить файл вопросов.');
  document.head.appendChild(script);

  // Привязываем все события
  bindEvents();
});

function onQuestionsLoaded() {
  if (!window.TEST_QUESTIONS?.length) {
    return showErr('Вопросы для этого теста ещё не добавлены.');
  }
  showScreen('s-entry');
}

function showErr(msg) {
  $$('.screen').forEach(el => el.classList.remove('active'));
  $('err-msg').textContent = msg;
  $('s-error').classList.add('active');
}

// ── СОБЫТИЯ ────────────────────────────────────────
function bindEvents() {

  // Entry screen
  $('btn-prep').addEventListener('click', openPrepScreen);
  $('btn-select-grade').addEventListener('click', () => {
    if (!validateEntry()) return;
    openGradeModal();
  });

  // Prep screen
  $('btn-back-prep').addEventListener('click', () => showScreen('s-entry'));
  $$('.prep-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      $$('.prep-filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      renderPrepList(btn.dataset.filter);
    });
  });

  // Grade modal
  $$('.grade-card').forEach(card => {
    card.addEventListener('click', () => {
      $$('.grade-card').forEach(c => c.classList.remove('selected'));
      card.classList.add('selected');
      S.level = parseInt(card.dataset.grade);
      $('btn-start-test').disabled = false;
    });
  });
  $('btn-start-test').addEventListener('click',  startTest);
  $('btn-close-grade').addEventListener('click', () => closeModal('m-grade'));

  // Test screen
  $('hint-btn').addEventListener('click', onHint);
  $('exp-toggle-btn').addEventListener('click', () => {
    const exps = $('wrong-exps');
    const isHidden = exps.style.display === 'none';
    exps.style.display = isHidden ? 'block' : 'none';
    $('exp-toggle-btn').querySelector('span').textContent = isHidden ? 'Скрыть объяснения' : 'Показать объяснения';
  });

  // btn-next — двухфазная кнопка: «Проверить» → «Далее/Завершить»
  $('btn-next').addEventListener('click', () => {
    if (!S.checkPhase && S.selected !== null) {
      doCheck();
    } else if (S.checkPhase) {
      onNext();
    }
  });

  // Report
  $('btn-retake').addEventListener('click', () => {
    resetState();
    showScreen('s-entry');
  });
  $('btn-home').addEventListener('click', () => { location.href = 'index.html'; });
  $('btn-print').addEventListener('click', () => window.print());

  // Anti-cheat modals
  $('btn-continue-warn').addEventListener('click', () => closeModal('m-warn1'));
  $('btn-restart-warn').addEventListener('click', () => {
    closeModal('m-warn2');
    AntiCheat.stop();
    stopTimer();
    resetState();
    showScreen('s-entry');
  });
}

// ── ЭКРАН ВХОДА ────────────────────────────────────
function validateEntry() {
  S.name  = $('inp-name').value.trim();
  S.group = $('inp-group').value.trim();
  if (!S.name)  { shakeEl('inp-name');  $('inp-name').focus();  return false; }
  if (!S.group) { shakeEl('inp-group'); $('inp-group').focus(); return false; }
  return true;
}

// ── ЭКРАН ПОДГОТОВКИ ───────────────────────────────
function openPrepScreen() {
  $$('.prep-filter-btn').forEach(b => b.classList.toggle('active', b.dataset.filter === 'all'));
  renderPrepList('all');
  showScreen('s-prep');
}

function renderPrepList(filterVal) {
  const list = $('prep-list');
  list.innerHTML = '';

  const groups = { 1: [], 2: [], 3: [] };
  window.TEST_QUESTIONS.forEach(q => {
    const d = q.difficulty ?? 3;
    (groups[d] || groups[3]).push(q);
  });

  const LEVEL_META = {
    1: { label: '🟦 Оценка 5 — Продвинутый', cls: 'g5', grade: '5' },
    2: { label: '🟨 Оценка 4 — Средний',     cls: 'g4', grade: '4' },
    3: { label: '🟩 Оценка 3 — Базовый',     cls: 'g3', grade: '3' }
  };

  [1, 2, 3].forEach(diff => {
    if (!groups[diff].length) return;
    const meta = LEVEL_META[diff];
    if (filterVal !== 'all' && filterVal !== meta.grade) return;

    const section = document.createElement('div');
    section.className = 'prep-section';

    const heading = document.createElement('div');
    heading.className = `prep-section-head ${meta.cls}`;
    heading.textContent = meta.label;
    section.appendChild(heading);

    groups[diff].forEach((q, idx) => {
      const card = document.createElement('div');
      card.className = 'prep-q-card';
      const opts = q.options.map((opt, i) => `
        <div class="prep-opt${i === q.correct ? ' prep-opt-correct' : ''}">
          <span class="prep-letter${i === q.correct ? ' prep-letter-ok' : ''}">${LETTERS[i]}</span>
          <span>${esc(opt)}</span>
          ${i === q.correct ? '<span class="prep-check">✓</span>' : ''}
        </div>`).join('');
      card.innerHTML = `
        <p class="prep-q-num">Вопрос ${idx + 1}</p>
        <p class="prep-q-text">${esc(q.text)}</p>
        <div class="prep-opts">${opts}</div>
        ${q.hint ? `<div class="prep-hint">💡 ${esc(q.hint)}</div>` : ''}`;
      section.appendChild(card);
    });

    list.appendChild(section);
  });

  showScreen('s-prep');
}

// ── МОДАЛЬНОЕ ОКНО ВЫБОРА ОЦЕНКИ ───────────────────
function openGradeModal() {
  S.level = null;
  $('btn-start-test').disabled = true;
  $$('.grade-card').forEach(c => c.classList.remove('selected'));

  const counts = { 3: 0, 4: 0, 5: 0 };
  window.TEST_QUESTIONS.forEach(q => {
    const d = q.difficulty ?? 3;
    if (d === 3) counts[3]++;
    else if (d === 2) counts[4]++;
    else if (d === 1) counts[5]++;
  });

  const getCountText = (level, diff) => {
    const total = counts[level];
    const limit = window.TEST_SETTINGS?.selectCounts?.[diff];
    if (limit && limit < total) {
      return `${limit} вопр. (из ${total})`;
    }
    return `${total} вопр.`;
  };

  $('g3-count').textContent = getCountText(3, 3);
  $('g4-count').textContent = getCountText(4, 2);
  $('g5-count').textContent = getCountText(5, 1);

  openModal('m-grade');
}

// ── СТАРТ ТЕСТА ────────────────────────────────────
function startTest() {
  if (!S.level) return;
  closeModal('m-grade');

  const diff = DIFF_MAP[S.level];
  let pool = (window.TEST_QUESTIONS || []).filter(q => (q.difficulty ?? 3) === diff);

  if (!pool.length) {
    alert(`Вопросы для оценки ${S.level} ещё не добавлены.`);
    openModal('m-grade');
    return;
  }

  // Перемешиваем массив случайным образом (Fisher-Yates)
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }

  // Ограничиваем количество вопросов, если задано в TEST_SETTINGS
  const limit = window.TEST_SETTINGS?.selectCounts?.[diff];
  if (limit && limit < pool.length) {
    pool = pool.slice(0, limit);
  }

  S.questions  = pool;
  S.hintLimit  = Math.ceil(pool.length * 0.3);
  S.hintsUsed  = 0;

  S.current    = 0;
  S.score      = 0;
  S.answered   = false;
  S.selected   = null;
  S.checkPhase = false;
  S.log        = [];

  $('test-name').textContent  = S.name;
  $('test-badge').textContent = `На оценку ${S.level}`;
  $('test-badge').className   = `test-badge g${S.level}`;

  showScreen('s-test');
  startTimer();
  AntiCheat.start(onFirstViolation, onSecondViolation);
  renderQuestion();
}

// ── ТАЙМЕР ─────────────────────────────────────────
function startTimer() {
  S.elapsed   = 0;
  S.startTime = Date.now();
  updateTimer();
  S.timerInterval = setInterval(updateTimer, 1000);
}

function stopTimer() {
  clearInterval(S.timerInterval);
  S.timerInterval = null;
}

function updateTimer() {
  S.elapsed = Math.floor((Date.now() - S.startTime) / 1000);
  $('test-timer').textContent = fmtTime(S.elapsed);
}

// ── РЕНДЕР ВОПРОСА ─────────────────────────────────
function renderQuestion() {
  S.answered   = false;
  S.selected   = null;
  S.checkPhase = false;
  const q     = S.questions[S.current];
  const total = S.questions.length;

  $('q-num').textContent     = `Вопрос ${S.current + 1}`;
  $('q-text').textContent    = q.text;
  $('q-counter').textContent = `${S.current + 1} / ${total}`;
  $('q-score').textContent   = `Верно: ${S.score}`;
  $('progress-fill').style.width = `${(S.current / total) * 100}%`;

  // Сброс UI
  const hintsLeft = S.hintLimit - S.hintsUsed;
  const hasHint   = q.hint && hintsLeft > 0;
  $('hint-btn').style.display  = (q.hint && S.hintLimit > 0) ? 'inline-flex' : 'none';
  $('hint-btn').disabled       = !hasHint;
  $('hint-btn').title          = hasHint ? `Подсказок осталось: ${hintsLeft}` : 'Подсказки исчерпаны';
  $('hint-counter').textContent = S.hintLimit > 0
    ? `💡 ${hintsLeft} / ${S.hintLimit}`
    : '';
  $('hint-counter').style.display = S.hintLimit > 0 ? 'inline' : 'none';
  $('hint-box').className      = 'hint-box';
  $('hint-box').textContent    = '';
  $('feedback-wrap').className = 'feedback-wrap';
  $('feedback-main').textContent = '';
  $('feedback-main').style.display = '';
  $('wrong-exps').innerHTML    = '';
  $('wrong-exps').style.display = 'none';
  $('exp-toggle-btn').style.display = 'none';
  $('exp-toggle-btn').querySelector('span').textContent = 'Показать объяснения';
  $('btn-next').className      = 'btn-next'; // скрыт

  // Варианты ответов
  const ul = $('options-list');
  ul.innerHTML = '';
  q.options.forEach((opt, i) => {
    const li  = document.createElement('li');
    const btn = document.createElement('button');
    btn.type      = 'button';
    btn.className = 'option-btn';
    btn.innerHTML = `<span class="option-letter">${LETTERS[i]}</span><span>${esc(opt)}</span>`;
    btn.addEventListener('click', () => onOptionSelect(i));
    li.appendChild(btn);
    ul.appendChild(li);
  });

  // Анимация
  const card = $('question-card');
  card.style.animation = 'none';
  requestAnimationFrame(() => { card.style.animation = 'fadeInUp 0.3s ease both'; });
}

// ── ВЫБОР ВАРИАНТА (до нажатия «Проверить») ────────
function onOptionSelect(i) {
  if (S.answered) return;
  S.selected = i;

  // Подсвечиваем выбранный вариант
  $$('#options-list .option-btn').forEach((btn, idx) => {
    btn.classList.toggle('selected-opt', idx === i);
  });

  // Показываем кнопку «Проверить»
  const btnNext = $('btn-next');
  btnNext.textContent = 'Проверить';
  btnNext.className   = 'btn-next show check-mode';
}

// ── ПРОВЕРКА ОТВЕТА (первая фаза нажатия кнопки) ──
function doCheck() {
  if (S.selected === null || S.answered) return;
  S.checkPhase = true;
  selectAnswer(S.selected);

  // Меняем кнопку на «Далее» или «Завершить»
  const isLast = S.current === S.questions.length - 1;
  const btnNext = $('btn-next');
  const svgCheck = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>`;
  const svgArrow = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>`;
  btnNext.innerHTML = isLast ? `Завершить ${svgCheck}` : `Далее ${svgArrow}`;
  btnNext.className = 'btn-next show';
}

// ── ОЦЕНКА ОТВЕТА (вызывается из doCheck) ──────────
function selectAnswer(chosen) {
  if (S.answered) return;
  S.answered = true;

  const q       = S.questions[S.current];
  const correct = q.correct;
  const isRight = chosen === correct;
  const btns    = $$('#options-list .option-btn');

  // Убираем подсветку «выбранного» и блокируем все кнопки
  btns.forEach(b => {
    b.classList.remove('selected-opt');
    b.disabled = true;
  });

  if (isRight) {
    S.score++;
    btns[chosen].classList.add('correct');
    $('feedback-main').className   = 'feedback-main ok';
    $('feedback-main').textContent = '';
    $('feedback-main').style.display = 'none';
  } else {
    btns[chosen].classList.add('wrong');
    btns[correct].classList.add('correct');
    $('feedback-main').className = 'feedback-main err';
    $('feedback-main').textContent = '';
    $('feedback-main').style.display = 'none';

    let hasExps = false;
    q.explanations?.forEach((exp, i) => {
      if (!exp || i === correct) return;
      hasExps = true;
      let cleanExp = exp.replace(/^Неправильно:\s*/i, '').replace(/^✗\s*Неверно\.?\s*/i, '');
      const div = document.createElement('div');
      div.className = 'wrong-exp';
      div.innerHTML = `<strong>${LETTERS[i]})</strong> ${esc(cleanExp)}`;
      $('wrong-exps').appendChild(div);
    });
    
    if (hasExps) {
      $('exp-toggle-btn').style.display = 'inline-flex';
    }
  }

  S.log.push({ q, chosen, correct, isRight });
  $('q-score').textContent     = `Верно: ${S.score}`;
  $('feedback-wrap').className = 'feedback-wrap show';
  $('hint-box').className      = 'hint-box'; // скрыть подсказку
  $('hint-btn').style.display  = 'none';
  $('hint-counter').style.display = 'none';
}

// ── ПОДСКАЗКА ──────────────────────────────────────
function onHint() {
  if (S.answered) return;
  if (S.hintsUsed >= S.hintLimit) return;
  const q = S.questions[S.current];
  if (!q.hint) return;

  S.hintsUsed++;
  $('hint-box').textContent = q.hint;
  $('hint-box').className   = 'hint-box show';

  const hintsLeft = S.hintLimit - S.hintsUsed;
  $('hint-counter').textContent = `💡 ${hintsLeft} / ${S.hintLimit}`;

  if (hintsLeft <= 0) {
    $('hint-btn').style.display = 'none';
  } else {
    $('hint-btn').disabled = false;
    $('hint-btn').title = `Подсказок осталось: ${hintsLeft}`;
    // После показа подсказки скрываем кнопку до след. вопроса
    $('hint-btn').style.display = 'none';
  }
}

function onNext() {
  if (!S.answered) return;
  S.current++;
  if (S.current < S.questions.length) {
    renderQuestion();
  } else {
    finishTest();
  }
}

// ── ЗАВЕРШЕНИЕ ТЕСТА ───────────────────────────────
function finishTest() {
  stopTimer();
  AntiCheat.stop();

  const total = S.questions.length;
  const pct   = total ? Math.round((S.score / total) * 100) : 0;
  const grade = calcGrade(S.level, pct);

  showScreen('s-report');
  renderReport(grade, pct, total);
}

// ── ОТЧЁТ ──────────────────────────────────────────
function renderReport(grade, pct, total) {
  const info = GRADE_INFO[grade];
  const dateStr = new Date().toLocaleString('ru-RU', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });

  // Шапка отчёта
  $('rep-date').textContent       = dateStr;
  $('rep-student').textContent    = S.name;
  $('rep-group').textContent      = S.group;
  $('rep-test-title').textContent = S.testConfig.title;
  $('rep-level').textContent      = `На оценку ${S.level}`;

  // Итоги
  $('rep-time').textContent    = fmtTime(S.elapsed);
  $('rep-score').textContent   = `${S.score} / ${total}`;
  $('rep-pct').textContent     = pct + '%';

  // Оценка
  $('rep-grade-icon').textContent  = info.icon;
  $('rep-grade-num').textContent   = grade;
  $('rep-grade-num').style.color   = info.color;
  $('rep-grade-label').textContent = info.label;
  const block = $('rep-grade-block');
  if (block) block.style.background = info.bg;

  // Шкала баллов удалена для компактности

  // Таблица вопросов удалена

  // Кнопки
  if (grade <= 2) {
    $('btn-retake').style.display = 'inline-flex';
    $('btn-home').style.display   = 'none';
    $('rep-advice').style.display = 'block';
  } else {
    $('btn-retake').style.display = 'none';
    $('btn-home').style.display   = 'inline-flex';
    $('rep-advice').style.display = 'none';
  }
}

// ── СБРОС СОСТОЯНИЯ ────────────────────────────────
function resetState() {
  stopTimer();
  S.level      = null;
  S.current    = 0;
  S.score      = 0;
  S.answered   = false;
  S.selected   = null;
  S.checkPhase = false;
  S.hintsUsed  = 0;
  S.hintLimit  = 0;
  S.log        = [];
  S.elapsed    = 0;
}

// ── АНТИЧИТ-КОЛБЭКИ ────────────────────────────────
function onFirstViolation()  { openModal('m-warn1'); }
function onSecondViolation() {
  AntiCheat.stop();
  stopTimer();
  openModal('m-warn2');
}
