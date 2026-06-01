// Индикатор отдыха (концепция: ритм отдыха считается от человека, а не от задачи).
// Отдельный счётчик, который идёт вниз сквозь все задачи и НЕ сбрасывается при их смене.
// Сбрасывается только когда человек вернулся в ACTION после перерыва, или сменил Work Duration.
const Rest = (function () {
  const KEY = (typeof KEYS !== 'undefined' && KEYS.REST) ? KEYS.REST : 'pomo_rest';
  let _threshold = 25 * 60;     // порог (= Work Duration), сек
  let _remaining = _threshold;  // сколько осталось до перерыва, сек (может уйти в 0/минус)
  let _firedZero = false;       // уже сыграли сигнал в этом цикле?
  let _onChange = null;         // (remaining, firedZero) => void
  let _onZero = null;           // () => void — сыграть звук "пора отдохнуть"

  function _save() {
    try {
      localStorage.setItem(KEY, JSON.stringify({ remaining: _remaining, firedZero: _firedZero }));
    } catch (e) {}
  }

  function _load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && typeof s.remaining === 'number') {
        _remaining = s.remaining;
        _firedZero = !!s.firedZero;
        return true;
      }
    } catch (e) {}
    return false;
  }

  function _notify() {
    if (_onChange) _onChange(_remaining, _firedZero);
  }

  return {
    // settings.workDuration задаёт порог. Восстанавливает прошлое состояние из localStorage.
    init(settings) {
      _threshold = ((settings && settings.workDuration) || 25) * 60;
      if (!_load()) {
        _remaining = _threshold;
        _firedZero = false;
      } else if (_remaining > _threshold) {
        // порог мог уменьшиться между сессиями — не показываем больше порога
        _remaining = _threshold;
      }
      _notify();
    },

    // Вызывается раз в секунду, пока идёт работа (ACTION + running, включая overtime).
    tick() {
      _remaining -= 1;
      if (_remaining <= 0 && !_firedZero) {
        _firedZero = true;
        if (_onZero) _onZero();   // главный сигнал "пора отдохнуть"
      }
      _save();
      _notify();
    },

    // Новый цикл работы (вернулся в ACTION после перерыва).
    reset() {
      _remaining = _threshold;
      _firedZero = false;
      _save();
      _notify();
    },

    // Сменился Work Duration в настройках. Сбрасываем цикл ТОЛЬКО если порог реально изменился.
    setThreshold(minutes) {
      const next = ((minutes) || 25) * 60;
      if (next === _threshold) return;
      _threshold = next;
      _remaining = _threshold;
      _firedZero = false;
      _save();
      _notify();
    },

    onChange(cb) { _onChange = cb; },
    onZero(cb)   { _onZero = cb; },
  };
})();
