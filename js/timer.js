// Движок состояния таймера — чистый секундомер по задаче.
// Считает вверх с момента START. Большой круг показывает накопленное по задаче
// (task.totalSeconds) относительно target — это считается в app.js. Авто-конца НЕТ.
const Timer = (function () {
  let _state = {
    taskId: null,
    projectId: null,
    status: 'idle',          // idle | running | paused | finished
    elapsedSeconds: 0,        // секунды текущей сессии (для истории)
    sessionStartedAt: null,
  };
  let _interval = null;
  let _tickCbs = [];

  function _tick() {
    _state.elapsedSeconds += 1;
    _tickCbs.forEach(cb => cb(_state.elapsedSeconds, 'running'));
  }

  return {
    load(activeState) {
      if (!activeState) return;
      _state.taskId    = activeState.taskId;
      _state.projectId = activeState.projectId;
      _state.elapsedSeconds = 0;        // новая сессия после перезагрузки
      _state.sessionStartedAt = null;
      // После перезагрузки всегда на паузе/idle — не докручиваем время, что прошло при закрытой вкладке.
      _state.status = (activeState.status === 'running' || activeState.status === 'paused')
        ? 'paused' : (activeState.status || 'idle');
    },

    start(taskId, projectId) {
      if (_interval) clearInterval(_interval);
      _state.taskId = taskId;
      _state.projectId = projectId;
      _state.status = 'running';
      _state.sessionStartedAt = Date.now();
      _state.elapsedSeconds = 0;                       // новая сессия
      _interval = setInterval(_tick, 1000);
      _tickCbs.forEach(cb => cb(_state.elapsedSeconds, 'running'));
    },

    resume() {
      if (_state.status !== 'paused') return;
      if (_interval) clearInterval(_interval);
      _state.status = 'running';
      _state.sessionStartedAt = Date.now();
      _interval = setInterval(_tick, 1000);
      _tickCbs.forEach(cb => cb(_state.elapsedSeconds, 'running'));
    },

    pause() {
      if (_state.status !== 'running') return;
      clearInterval(_interval);
      _interval = null;
      _state.status = 'paused';
      _state.sessionStartedAt = null;
      _tickCbs.forEach(cb => cb(_state.elapsedSeconds, 'paused'));
    },

    stop() {
      clearInterval(_interval);
      _interval = null;
      _state.status = 'idle';
      _state.elapsedSeconds = 0;
      _state.sessionStartedAt = null;
      _tickCbs.forEach(cb => cb(_state.elapsedSeconds, 'idle'));
    },

    setTask(taskId, projectId) {
      _state.taskId = taskId;
      _state.projectId = projectId;
      if (_state.status === 'idle' || _state.status === 'finished') {
        _state.status = 'idle';
        _state.elapsedSeconds = 0;
      }
    },

    resetForNewTask() {
      clearInterval(_interval);
      _interval = null;
      _state.taskId = null;
      _state.projectId = null;
      _state.status = 'idle';
      _state.elapsedSeconds = 0;
      _tickCbs.forEach(cb => cb(_state.elapsedSeconds, 'idle'));
    },

    getState() {
      return Object.assign({}, _state);
    },

    onTick(cb) { _tickCbs.push(cb); },
  };
})();
