const UITimer = (function () {
  const CIRCUMFERENCE = 2 * Math.PI * 118; // r=118

  let _totalSeconds = 0;

  function pad(n) { return String(n).padStart(2, '0'); }

  // ── WORK: большой круг = накопленное по задаче / target, растёт вверх (сессия 23) ──
  // accruedSeconds = task.totalSeconds; targetSeconds = task.targetMinutes*60.
  // Дуга = min(1, accrued/target). overtime (accrued > target) → дуга полная, БЕЗ смены цвета.
  function renderWork(accruedSeconds, targetSeconds, status, mode) {
    const acc = Math.max(0, accruedSeconds || 0);
    const mm = Math.floor(acc / 60);   // может быть > 59 (секундомер)
    const ss = acc % 60;

    const mmEl = document.getElementById('timer-mm');
    const ssEl = document.getElementById('timer-ss');
    if (mmEl) mmEl.textContent = pad(mm);
    if (ssEl) ssEl.textContent = pad(ss);

    // строка target под временем: "/ 10 мин" (или пусто, если target не задан)
    const tEl = document.getElementById('timer-target');
    if (tEl) {
      tEl.textContent = (targetSeconds > 0)
        ? ('/ ' + formatMinutes(Math.round(targetSeconds / 60)))
        : '';
    }

    // OVERTIME (сессия 26): накопленное СТАЛО БОЛЬШЕ target → круг и цифры становятся КРАСНЫМИ.
    const isOvertime = (targetSeconds > 0) && (acc > targetSeconds);
    _setDigitsColor(isOvertime);

    // дуга
    const arc = document.getElementById('timer-arc');
    if (arc) {
      const ratio = (targetSeconds > 0) ? Math.min(1, acc / targetSeconds) : 0;
      arc.style.strokeDasharray = CIRCUMFERENCE;
      arc.style.strokeDashoffset = CIRCUMFERENCE * (1 - ratio);
      arc.style.stroke = isOvertime ? 'var(--accent-coral)' : 'var(--accent-mint)';
    }

    _updateControls(status, mode || 'work');
  }

  // Цвет цифр в центре круга: красный при overtime, иначе дефолтный.
  // Двоеточие (.timer-dots) красим отдельно — у него свой цвет в CSS (мятный).
  function _setDigitsColor(overtime) {
    const digitsEl = document.getElementById('timer-digits');
    if (digitsEl) digitsEl.style.color = overtime ? 'var(--accent-coral)' : '';
    const dotsEl = document.querySelector('#timer-digits .timer-dots');
    if (dotsEl) dotsEl.style.color = overtime ? 'var(--accent-coral)' : '';
  }

  // ── BREAK (shortBreak/longBreak): обратный отсчёт ──
  function update(remainingSeconds, status, mode, totalSecondsForMode) {
    _totalSeconds = totalSecondsForMode || _totalSeconds;

    const absSecs = Math.max(0, remainingSeconds);
    const mm = Math.floor(absSecs / 60);
    const ss = absSecs % 60;

    const mmEl = document.getElementById('timer-mm');
    const ssEl = document.getElementById('timer-ss');
    if (mmEl) mmEl.textContent = pad(mm);
    if (ssEl) ssEl.textContent = pad(ss);

    // в break-режиме target-строка скрыта, цвет цифр — дефолтный (не overtime)
    const tEl = document.getElementById('timer-target');
    if (tEl) tEl.textContent = '';
    _setDigitsColor(false);

    const arc = document.getElementById('timer-arc');
    if (arc && _totalSeconds > 0) {
      const ratio = Math.max(0, remainingSeconds / _totalSeconds);
      arc.style.strokeDasharray = CIRCUMFERENCE;
      arc.style.strokeDashoffset = CIRCUMFERENCE * (1 - ratio);
    }
    if (arc) {
      arc.style.stroke = '#4A90D9';   // синий для перерыва
    }

    _updateControls(status, mode);
  }

  // mode tabs + start/pause/finish кнопки
  function _updateControls(status, mode) {
    document.querySelectorAll('.btn-mode').forEach(b => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });

    const btn = document.getElementById('btn-start-pause');
    if (btn) {
      btn.className = 'btn-start-pause state-' + status;
      if (status === 'running') btn.textContent = 'PAUSE';
      else if (status === 'paused') btn.textContent = 'RESUME';
      else btn.textContent = 'START';
    }

    const finishBtn = document.getElementById('btn-finish');
    if (finishBtn) {
      finishBtn.disabled = (status !== 'running' && status !== 'paused');
    }
  }

  function setTaskLabel(taskName, projectName) {
    const el = document.getElementById('active-task-label');
    if (!el) return;
    if (taskName) {
      el.innerHTML = 'Focus: <span>' + _esc(taskName) + '</span>'
        + (projectName ? ' <span style="color:var(--text-dim)">· ' + _esc(projectName) + '</span>' : '');
    } else {
      el.textContent = 'Click a task to focus on it →';
    }
  }

  function _esc(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return {
    update,
    renderWork,
    setTaskLabel,
    setTotalSeconds(n) { _totalSeconds = n; },
  };
})();
