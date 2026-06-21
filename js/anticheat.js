/* =============================================
   ANTI-CHEAT MODULE — общий для всех тестов
   Исправлено: только visibilitychange, без blur
   (blur фикировал и возврат на вкладку)
   ============================================= */
window.AntiCheat = (() => {
  let _active     = false;
  let _violations = 0;
  let _onFirst    = null;
  let _onSecond   = null;
  let _lastFire   = 0; // debounce: защита от двойного срабатывания

  function fire() {
    if (!_active) return;
    const now = Date.now();
    // Игнорируем повторное срабатывание в течение 1.5 с
    if (now - _lastFire < 1500) return;
    _lastFire = now;

    _violations++;
    if (_violations === 1) _onFirst?.();
    else                   _onSecond?.();
  }

  // Срабатывает только при УХОДЕ со вкладки (hidden=true)
  // Возврат (hidden=false) — не считается нарушением
  function onVisibility() {
    if (document.hidden) fire();
  }

  function onBeforeUnload(e) {
    if (!_active) return;
    e.preventDefault();
    e.returnValue = 'Выход во время теста — результат будет сброшен.';
  }

  return {
    start(onFirst, onSecond) {
      _onFirst    = onFirst;
      _onSecond   = onSecond;
      _violations = 0;
      _lastFire   = Date.now(); // не считать первый запуск нарушением
      _active     = true;
      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('beforeunload', onBeforeUnload);
    },
    stop() {
      _active = false;
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onBeforeUnload);
    },
    get violations() { return _violations; }
  };
})();
