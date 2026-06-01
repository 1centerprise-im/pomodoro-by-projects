// Движок состояния таймера (сессия 23 — новая логика).
// WORK ('work'): СЕКУНДОМЕР вверх. Большой круг показывает накопленное по задаче
//   (task.totalSeconds) относительно target — это считается в app.js. Авто-конца НЕТ.
// BREAK ('shortBreak'/'longBreak'): ОБРАТНЫЙ отсчёт от длительности перерыва; при 0 → onFinish.
const Timer = (function () {
  let _settings = { workDuration: 25, shortBreak: 5, longBreak: 15 };
  let _state = {
    taskId: null,
    projectId: null,
    mode: 'work',
    status: 'idle',          // idle | running | paused | finished
    remainingSeconds: 25 * 60, // используется ТОЛЬКО в break-режимах (countdown)
    elapsedSeconds: 0,         // секунды текущей сессии (для истории)
    sessionStartedAt: null,
  };
  let _interval = null;
  let _tickCbs = [];
  let _finishCbs = [];

  function _modeSeconds(mode) {
    if (mode === 'shortBreak') return _settings.shortBreak * 60;
    if (mode === 'longBreak')  return _settings.longBreak * 60;
    return _settings.workDuration * 60;
  }

  function _disp() {
    return _state.mode === 'work' ? _state.elapsedSeconds : _state.remainingSeconds;
  }

  function _tick() {
    if (_state.mode === 'work') {
      // СЕКУНДОМЕР вверх — без авто-конца. Круг рисуется из task.totalSeconds (app.js).
      _state.elapsedSeconds += 1;
      _tickCbs.forEach(cb => cb(_state.elapsedSeconds, 'running'));
      return;
    }
    // BREAK: обратный отсчёт
    _state.remainingSeconds -= 1;
    _state.elapsedSeconds += 1;
    if (_state.remainingSeconds <= 0) {
      _state.remainingSeconds = 0;
      _finishBreak();
      return;
    }
    _tickCbs.forEach(cb => cb(_state.remainingSeconds, _state.status));
  }

  function _finishBreak() {
    clearInterval(_interval);
    _interval = null;
    _state.status = 'finished';
    const session = {
      id: 'sess_' + Date.now(),
      projectId: _state.projectId,
      taskId: _state.taskId,
      mode: _state.mode,
      durationSeconds: _state.elapsedSeconds,
      completedAt: Date.now(),
    };
    _finishCbs.forEach(cb => cb(session));
    _tickCbs.forEach(cb => cb(0, 'finished'));
  }

  return {
    init(settings) {
      _settings = settings;
      if (_state.mode !== 'work') _state.remainingSeconds = _modeSeconds(_state.mode);
    },

    load(activeState) {
      if (!activeState) return;
      _state.taskId    = activeState.taskId;
      _state.projectId = activeState.projectId;
      _state.mode      = activeState.mode || 'work';
      _state.elapsedSeconds = 0;        // новая сессия после перезагрузки
      _state.sessionStartedAt = null;
      // После перезагрузки всегда на паузе/idle — не докручиваем время, что прошло при закрытой вкладке.
      if (_state.mode === 'work') {
        _state.remainingSeconds = 0;
        _state.status = (activeState.status === 'running' || activeState.status === 'paused')
          ? 'paused' : (activeState.status || 'idle');
      } else {
        _state.remainingSeconds = activeState.remainingSeconds != null
          ? activeState.remainingSeconds : _modeSeconds(_state.mode);
        _state.status = activeState.status === 'running' ? 'paused' : (activeState.status || 'idle');
      }
    },

    start(taskId, projectId) {
      if (_interval) clearInterval(_interval);
      _state.taskId = taskId;
      _state.projectId = projectId;
      _state.status = 'running';
      _state.sessionStartedAt = Date.now();
      _state.elapsedSeconds = 0;                       // новая сессия
      if (_state.mode !== 'work' && _state.remainingSeconds <= 0) {
        _state.remainingSeconds = _modeSeconds(_state.mode);
      }
      _interval = setInterval(_tick, 1000);
      _tickCbs.forEach(cb => cb(_disp(), 'running'));
    },

    resume() {
      if (_state.status !== 'paused') return;
      if (_interval) clearInterval(_interval);
      _state.status = 'running';
      _state.sessionStartedAt = Date.now();
      _interval = setInterval(_tick, 1000);
      _tickCbs.forEach(cb => cb(_disp(), 'running'));
    },

    pause() {
      if (_state.status !== 'running') return;
      clearInterval(_interval);
      _interval = null;
      _state.status = 'paused';
      _state.sessionStartedAt = null;
      _tickCbs.forEach(cb => cb(_disp(), 'paused'));
    },

    stop() {
      clearInterval(_interval);
      _interval = null;
      _state.status = 'idle';
      _state.elapsedSeconds = 0;
      _state.sessionStartedAt = null;
      _state.remainingSeconds = _modeSeconds(_state.mode);
      _tickCbs.forEach(cb => cb(_disp(), 'idle'));
    },

    switchMode(mode) {
      if (_state.status === 'running') return;
      clearInterval(_interval);
      _interval = null;
      _state.mode = mode;
      _state.status = 'idle';
      _state.elapsedSeconds = 0;
      _state.remainingSeconds = _modeSeconds(mode);
      _tickCbs.forEach(cb => cb(_disp(), 'idle'));
    },

    setTask(taskId, projectId) {
      _state.taskId = taskId;
      _state.projectId = projectId;
      if (_state.status === 'idle' || _state.status === 'finished') {
        _state.status = 'idle';
        _state.elapsedSeconds = 0;
        _state.remainingSeconds = _modeSeconds(_state.mode);
      }
    },

    resetForNewTask() {
      clearInterval(_interval);
      _interval = null;
      _state.taskId = null;
      _state.projectId = null;
      _state.status = 'idle';
      _state.elapsedSeconds = 0;
      _state.remainingSeconds = _modeSeconds(_state.mode);
      _tickCbs.forEach(cb => cb(_disp(), 'idle'));
    },

    getState() {
      return Object.assign({}, _state);
    },

    onTick(cb)    { _tickCbs.push(cb); },
    onFinish(cb)  { _finishCbs.push(cb); },
  };
})();
