document.addEventListener('DOMContentLoaded', function () {

  // ── State ──────────────────────────────────────────────────────────────
  let projects = getProjects();
  let settings = getSettings();
  let activeTaskId = null;
  let activeProjectId = null;
  let currentMode = 'work';

  // ── Init sound ────────────────────────────────────────────────────────
  Sound.setEnabled(settings.soundEnabled !== false);

  // ── Init timer ─────────────────────────────────────────────────────────
  Timer.init(settings);

  // ── Init rest indicator (суммарная работа сквозь все задачи) ──
  Rest.onChange(_renderRest);
  Rest.onZero(function () { Sound.playRestDue(); });   // единственный сигнал "пора отдохнуть"
  Rest.init(settings);

  const savedActive = getActive();
  if (savedActive && savedActive.taskId) {
    const found = findTask(projects, savedActive.taskId);
    if (found && found.task.status === 'active') {
      activeTaskId = savedActive.taskId;
      activeProjectId = savedActive.projectId;
      currentMode = savedActive.mode || 'work';
      Timer.load(savedActive);
      UITimer.setTotalSeconds(_modeSeconds(currentMode));
    } else {
      clearActive();
    }
  }

  // ── Initial render ─────────────────────────────────────────────────────
  UITimer.setTotalSeconds(_modeSeconds(currentMode));
  _renderCircle();

  if (activeTaskId) {
    const found = findTask(projects, activeTaskId);
    if (found) UITimer.setTaskLabel(found.task.name, found.project.name);
  }

  UISidebar.render(projects, activeTaskId);
  UISettings.render(settings);
  UIModals.init();
  UISettings.init();
  UINotes.init();
  UIPriorities.init();

  // Если при загрузке есть активная задача — открываем для неё заметки
  if (activeTaskId) {
    const _initFound = findTask(projects, activeTaskId);
    if (_initFound) UINotes.setTask(_initFound.task);
  }

  // ── Sidebar resizer ────────────────────────────────────────────────────
  (function () {
    const resizer = document.getElementById('sidebar-resizer');
    const sidebar = document.getElementById('sidebar');
    const MIN_W = 180, MAX_W = 520;
    const savedW = parseInt(localStorage.getItem('pomo_sidebar_width'));
    if (savedW && savedW >= MIN_W && savedW <= MAX_W) {
      sidebar.style.width = savedW + 'px';
    }
    resizer.addEventListener('mousedown', function (e) {
      e.preventDefault();
      const startX = e.clientX;
      const startW = sidebar.getBoundingClientRect().width;
      resizer.classList.add('dragging');
      function onMove(e) {
        const w = Math.min(MAX_W, Math.max(MIN_W, startW + e.clientX - startX));
        sidebar.style.width = w + 'px';
      }
      function onUp() {
        resizer.classList.remove('dragging');
        localStorage.setItem('pomo_sidebar_width', Math.round(sidebar.getBoundingClientRect().width));
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      }
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  })();

  // ── Timer callbacks ────────────────────────────────────────────────────
  Timer.onTick(function (value, status) {
    if (currentMode === 'work') {
      // Накопитель: +1 сек к задаче каждый тик (work + running)
      if (status === 'running' && activeTaskId) {
        const before = findTask(projects, activeTaskId);
        const prevAccrued = before ? (before.task.totalSeconds || 0) : 0;
        const targetSec   = before ? (parseInt(before.task.targetMinutes) || 0) * 60 : 0;

        projects = addSecondsToTask(projects, activeTaskId, 1);
        saveProjects(projects);
        addDailySeconds(activeTaskId, 1);   // дневной счётчик для Reports
        Rest.tick();                         // индикатор отдыха — независим, считает суммарную работу

        // target ЗАДАЧИ достигнут — отдельный звук, один раз при пересечении порога
        if (targetSec > 0 && prevAccrued < targetSec && (prevAccrued + 1) >= targetSec) {
          Sound.playTargetReached();
        }
        UISidebar.updateTaskStats(projects);
      }
      _renderWorkCircle(status);             // круг = накопленное по задаче / target
    } else {
      // BREAK: обратный отсчёт
      UITimer.update(value, status, currentMode, _modeSeconds(currentMode));
    }

    saveActive(Object.assign(Timer.getState(), { mode: currentMode }));
  });

  // Перерыв (short/long) достиг 0 — останавливаемся, играем звук
  Timer.onFinish(function (session) {
    const found = findTask(projects, session.taskId);
    if (found) {
      session.projectName = found.project.name;
      session.taskName    = found.task.name;
    }
    addHistoryEntry(session);
    Sound.playBreakEnd();
    saveActive(Object.assign(Timer.getState(), { mode: currentMode, status: 'finished' }));
  });

  // ── Custom tooltip ────────────────────────────────────────────────────
  (function () {
    const tip = document.createElement('div');
    tip.id = 'custom-tooltip';
    Object.assign(tip.style, {
      position: 'fixed', zIndex: '9999',
      background: 'var(--bg-surface)', border: '1px solid var(--border)',
      color: 'var(--text-primary)', fontFamily: 'var(--font-sans)',
      fontSize: '12px', padding: '8px 12px', borderRadius: '8px',
      maxWidth: '520px', lineHeight: '1.55', pointerEvents: 'none',
      display: 'none', whiteSpace: 'normal', wordBreak: 'break-word',
      boxShadow: '0 4px 16px rgba(0,0,0,0.4)'
    });
    document.body.appendChild(tip);

    document.addEventListener('mouseover', function (e) {
      const el = e.target.closest('[data-tooltip]');
      if (!el) return;
      const text = el.getAttribute('data-tooltip');
      if (!text) return;
      tip.textContent = text;
      tip.style.display = 'block';
      const rect = el.getBoundingClientRect();
      const tipW = 520;
      let left = rect.right + 10;
      if (left + tipW > window.innerWidth - 8) left = rect.left - tipW - 10;
      tip.style.left = Math.max(8, left) + 'px';
      tip.style.top = (rect.top + rect.height / 2) + 'px';
      tip.style.transform = 'translateY(-50%)';
    });

    document.addEventListener('mouseout', function (e) {
      const el = e.target.closest('[data-tooltip]');
      if (!el) return;
      if (!e.relatedTarget || !e.relatedTarget.closest('[data-tooltip]')) {
        tip.style.display = 'none';
      }
    });
  })();

  // ── Mode switcher ──────────────────────────────────────────────────────
  document.querySelectorAll('.btn-mode').forEach(btn => {
    btn.addEventListener('click', function () {
      if (Timer.getState().status === 'running') return;
      const prevMode = currentMode;
      currentMode = this.dataset.mode;
      UITimer.setTotalSeconds(_modeSeconds(currentMode));
      Timer.switchMode(currentMode);
      _renderCircle();
      // Вернулся в ACTION после перерыва → новый цикл работы, индикатор отдыха обнуляется
      if (currentMode === 'work' && prevMode !== 'work') Rest.reset();
      if (activeTaskId) saveActive(Object.assign(Timer.getState(), { mode: currentMode }));
    });
  });

  // ── Start/Pause button ─────────────────────────────────────────────────
  document.getElementById('btn-start-pause').addEventListener('click', function () {
    const state = Timer.getState();
    if (state.status === 'idle' || state.status === 'finished') {
      if (!activeTaskId && currentMode === 'work') {
        alert('Please click a task first to focus on it.');
        return;
      }
      UITimer.setTotalSeconds(_modeSeconds(currentMode));
      Timer.start(activeTaskId, activeProjectId);
    } else if (state.status === 'running') {
      Timer.pause();
    } else if (state.status === 'paused') {
      Timer.resume();
    }
  });

  // ── Stop/Reset button ──────────────────────────────────────────────────
  document.getElementById('btn-stop').addEventListener('click', function () {
    Timer.stop();
    clearActive();
    activeTaskId = null;
    activeProjectId = null;
    UITimer.setTaskLabel(null);
    UINotes.setTask(null);
    _renderCircle();
    UISidebar.render(projects, null);
  });

  // ── FINISH button — завершает сессию вручную (в т.ч. из overtime) ──────
  document.getElementById('btn-finish').addEventListener('click', function () {
    const state = Timer.getState();
    if (state.status !== 'running' && state.status !== 'paused') return;

    // Запишем сессию работы в историю (для экспорта). Наработанное уже в задаче (копилось непрерывно).
    if (currentMode === 'work' && activeTaskId && state.elapsedSeconds > 0) {
      const f = findTask(projects, activeTaskId);
      addHistoryEntry({
        id: 'sess_' + Date.now(),
        projectId: activeProjectId,
        projectName: f ? f.project.name : '',
        taskId: activeTaskId,
        taskName: f ? f.task.name : '',
        mode: 'work',
        durationSeconds: state.elapsedSeconds,
        completedAt: Date.now(),
      });
    }

    // FINISH — без звука (сессия 28). Наработанное уже в задаче, история записана выше.
    Timer.stop();

    if (activeTaskId) {
      Timer.setTask(activeTaskId, activeProjectId);
      saveActive({
        taskId: activeTaskId, projectId: activeProjectId,
        mode: currentMode, status: 'idle',
        remainingSeconds: _modeSeconds(currentMode),
        elapsedSeconds: 0, sessionStartedAt: null
      });
      const found = findTask(projects, activeTaskId);
      if (found) {
        UITimer.setTaskLabel(found.task.name, found.project.name);
        UINotes.setTask(found.task);
      }
    }

    _renderCircle();
    UISidebar.render(projects, activeTaskId);
  });

  // ── Sidebar events ─────────────────────────────────────────────────────
  UISidebar.onTaskSelect(function (taskId, projectId) {
    _selectTask(taskId, projectId);
  });

  UISidebar.onNewTask(function (projectId) { UIModals.openNewTask(projectId); });

  UISidebar.onArchiveProject(function (projectId, unarchive) {
    if (unarchive) {
      projects = unarchiveProject(projects, projectId);
    } else {
      if (activeProjectId === projectId) _clearActiveTask();
      projects = archiveProject(projects, projectId);
    }
    saveProjects(projects);
    UISidebar.render(projects, activeTaskId);
  });

  UISidebar.onCompleteTask(function (taskId) {
    Sound.playTaskDone();
    projects = completeSubtask(projects, taskId);
    saveProjects(projects);
    if (activeTaskId === taskId) {
      _clearActiveTask();
    }
    UISidebar.render(projects, activeTaskId);
  });

  UISidebar.onDeleteProject(function (projectId, projectName) {
    if (!confirm('Удалить проект "' + projectName + '"?\n\nВсе задачи проекта будут удалены. Историю сессий это не затронет.')) return;
    if (activeProjectId === projectId) {
      _clearActiveTask();
    }
    projects = deleteProject(projects, projectId);
    saveProjects(projects);
    UISidebar.render(projects, activeTaskId);
  });

  UISidebar.onDeleteTask(function (taskId, taskName) {
    if (!confirm('Удалить задачу "' + taskName + '"?\n\nЭто действие нельзя отменить.')) return;
    if (activeTaskId === taskId) {
      _clearActiveTask();
    }
    projects = deleteTask(projects, taskId);
    saveProjects(projects);
    UISidebar.render(projects, activeTaskId);
  });

  // ── New project button ─────────────────────────────────────────────────
  document.getElementById('btn-new-project').addEventListener('click', function () {
    UIModals.openNewProject();
  });

  // ── Modal callbacks ────────────────────────────────────────────────────
  UIModals.onProjectSubmit(function ({ name, color }) {
    const project = createProject(name, color);
    projects = projects.concat([project]);
    saveProjects(projects);
    UISidebar.render(projects, activeTaskId);
    setTimeout(() => {
      const el = document.querySelector('[data-project-id="' + project.id + '"]');
      if (el) el.classList.add('open');
    }, 50);
  });

  UIModals.onTaskSubmit(function ({ projectId, name, priority, targetMinutes, notes, editingId }) {
    if (editingId) {
      // редактирование существующей задачи (имя/priority/target/заметки)
      projects = updateSubtask(projects, editingId, { name, targetMinutes, priority, notes });
      saveProjects(projects);
      UISidebar.render(projects, activeTaskId);
      // если открыт Reports — перерисуем его тоже
      if (_isReportsTabActive()) UIReports.render(projects);
      // обновим лейбл и заметки активной задачи (заметки синхронны с блоком ЗАМЕТКИ)
      if (activeTaskId === editingId) {
        const found = findTask(projects, editingId);
        if (found) {
          UITimer.setTaskLabel(found.task.name, found.project.name);
          UINotes.setTask(found.task);   // синхронизирует заметки на главном экране
        }
      }
      return;
    }
    // создание новой задачи
    const task = createSubtask(projectId, name, targetMinutes, priority, notes);
    projects = addSubtask(projects, projectId, task);
    saveProjects(projects);
    UISidebar.render(projects, activeTaskId);
    setTimeout(() => {
      const el = document.querySelector('[data-project-id="' + projectId + '"]');
      if (el) el.classList.add('open');
    }, 50);
  });

  // ── Drag-and-drop переупорядочивание проектов ──
  UISidebar.onReorderProjects(function (sourceId, targetId, position) {
    projects = reorderProject(projects, sourceId, targetId, position);
    saveProjects(projects);
    UISidebar.render(projects, activeTaskId);
  });

  // ── Сохранение заметок задачи ──
  // НЕ перерисовываем сайдбар — заметки не отображаются там, а render() сорвал бы фокус textarea.
  UINotes.onSave(function (taskId, notesText) {
    projects = updateSubtask(projects, taskId, { notes: notesText });
    saveProjects(projects);
  });

  // ── Drag-and-drop переупорядочивание задач внутри проекта ──
  UISidebar.onReorderTasks(function (projectId, sourceTaskId, targetTaskId, position) {
    projects = reorderTask(projects, projectId, sourceTaskId, targetTaskId, position);
    saveProjects(projects);
    UISidebar.render(projects, activeTaskId);
  });

  // ── Переключатель сортировки по приоритету → перерисовать с актуальными данными ──
  UISidebar.onSortChange(function () {
    UISidebar.render(projects, activeTaskId);
  });

  // ── Кнопка Priorities → окно со всеми приоритетными задачами ──
  document.getElementById('btn-priorities').addEventListener('click', function () {
    UIPriorities.open(projects);
  });
  UIPriorities.onSelect(function (taskId, projectId) {
    _selectTask(taskId, projectId);   // выбрать задачу активной (окно закрывается само)
  });

  // ── Edit task (✎ в сайдбаре или "Задать" из Reports) ──
  UISidebar.onEditTask(function (taskId) {
    const found = findTask(projects, taskId);
    if (!found) return;
    UIModals.openEditTask(Object.assign({}, found.task, { projectId: found.project.id }));
  });

  // ── Settings panel toggle + Settings/Reports tab switch ────────────────
  const btnSettings   = document.getElementById('btn-settings');
  const panelTimer    = document.getElementById('panel-timer');
  const panelSettings = document.getElementById('panel-settings');
  const tabSettings   = document.getElementById('tab-settings');
  const tabReports    = document.getElementById('tab-reports');
  const settingsContent = document.getElementById('settings-content');
  const reportsContent  = document.getElementById('reports-content');

  function _openSettings() {
    panelSettings.classList.add('active');
    panelTimer.style.display = 'none';
    btnSettings.classList.add('active');
    UISettings.render(settings);
    _showSettingsTab();   // по умолчанию открываем вкладку Settings
  }

  function _closeSettings() {
    panelSettings.classList.remove('active');
    panelTimer.style.display = '';
    btnSettings.classList.remove('active');
  }

  function _showSettingsTab() {
    tabSettings.classList.add('active');
    tabReports.classList.remove('active');
    settingsContent.style.display = '';
    reportsContent.style.display = 'none';
  }

  function _showReportsTab() {
    tabReports.classList.add('active');
    tabSettings.classList.remove('active');
    settingsContent.style.display = 'none';
    reportsContent.style.display = '';
    UIReports.render(projects);
  }

  function _isReportsTabActive() {
    return tabReports && tabReports.classList.contains('active') && panelSettings.classList.contains('active');
  }

  btnSettings.addEventListener('click', function () {
    panelSettings.classList.contains('active') ? _closeSettings() : _openSettings();
  });
  tabSettings.addEventListener('click', _showSettingsTab);
  tabReports.addEventListener('click', _showReportsTab);

  document.getElementById('btn-back-settings').addEventListener('click', _closeSettings);

  // ── Settings callbacks ─────────────────────────────────────────────────
  UISettings.onSettingsChange(function (newSettings) {
    settings = newSettings;
    saveSettings(settings);
    Sound.setEnabled(settings.soundEnabled !== false);
    Timer.init(settings);
    Rest.setThreshold(settings.workDuration);   // Work Duration задаёт порог индикатора (сброс только если изменился)
    if (Timer.getState().status === 'idle' || Timer.getState().status === 'finished') {
      UITimer.setTotalSeconds(_modeSeconds(currentMode));
      _renderCircle();
    }
  });

  UISettings.onExportMd(function () {
    const blob = new Blob([_buildMd(getHistory())], { type: 'text/markdown' });
    _download(blob, 'pomodoro-export-' + _today() + '.md');
  });

  UISettings.onExportCsv(function () {
    const blob = new Blob([_buildCsv(getHistory())], { type: 'text/csv' });
    _download(blob, 'pomodoro-export-' + _today() + '.csv');
  });

  UISettings.onExportJson(function () {
    const data = {
      version: 2,
      exportedAt: _today(),
      projects: getProjects(),
      history: getHistory(),
      daily: getDaily(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    _download(blob, 'pomodoro-backup-' + _today() + '.json');
  });

  UISettings.onImportJson(function (jsonText) {
    try {
      const data = JSON.parse(jsonText);
      if (!data.version || !Array.isArray(data.projects)) {
        alert('Неверный формат файла. Ожидается бэкап pomodoro-backup-*.json.');
        return;
      }
      const pCount = data.projects.length;
      const tCount = data.projects.reduce(function (n, p) { return n + (p.subtasks ? p.subtasks.length : 0); }, 0);
      if (!confirm('Импортировать ' + pCount + ' проектов и ' + tCount + ' задач?\n\nТекущие данные будут ЗАМЕНЕНЫ. Это действие нельзя отменить.')) return;
      saveProjects(data.projects);
      if (Array.isArray(data.history)) {
        localStorage.setItem(KEYS.HISTORY, JSON.stringify(data.history));
      }
      if (data.daily && typeof data.daily === 'object') {
        localStorage.setItem(KEYS.DAILY, JSON.stringify(data.daily));
      }
      location.reload();
    } catch (e) {
      alert('Ошибка чтения файла: ' + e.message);
    }
  });

  // ── Helpers ────────────────────────────────────────────────────────────
  function _modeSeconds(mode) {
    if (mode === 'shortBreak') return settings.shortBreak * 60;
    if (mode === 'longBreak')  return settings.longBreak * 60;
    return settings.workDuration * 60;
  }

  // Рендер большого круга по текущему режиму.
  function _renderCircle() {
    const st = Timer.getState();
    if (currentMode === 'work') {
      _renderWorkCircle(st.status);
    } else {
      UITimer.update(st.remainingSeconds, st.status, currentMode, _modeSeconds(currentMode));
    }
  }

  // Выбор задачи активной (из сайдбара ИЛИ из окна Priorities).
  function _selectTask(taskId, projectId) {
    const state = Timer.getState();
    if ((state.status === 'running' || state.status === 'paused') && state.taskId && state.taskId !== taskId) {
      const found = findTask(projects, state.taskId);
      const name = found ? found.task.name : 'current task';
      if (!confirm('Timer is running for "' + name + '".\nSwitch to the selected task? Current session will be discarded.')) return;
    }

    activeTaskId = taskId;
    activeProjectId = projectId;
    Timer.resetForNewTask();
    Timer.setTask(taskId, projectId);
    UITimer.setTotalSeconds(_modeSeconds(currentMode));
    _renderCircle();   // круг показывает накопленное/target ВЫБРАННОЙ задачи

    const found = findTask(projects, taskId);
    if (found) {
      UITimer.setTaskLabel(found.task.name, found.project.name);
      UINotes.setTask(found.task);
    }

    saveActive({ taskId: taskId, projectId: projectId, mode: currentMode, status: 'idle', remainingSeconds: _modeSeconds(currentMode), elapsedSeconds: 0, sessionStartedAt: null });
    UISidebar.render(projects, activeTaskId);
  }

  // Снять фокус с активной задачи и сбросить таймер в idle (archive/complete/delete активной).
  function _clearActiveTask() {
    Timer.resetForNewTask();
    activeTaskId = null;
    activeProjectId = null;
    clearActive();
    UITimer.setTaskLabel(null);
    UINotes.setTask(null);
    _renderCircle();
  }

  // WORK: круг = накопленное по активной задаче (task.totalSeconds) / её target.
  function _renderWorkCircle(status) {
    let accrued = 0, targetSec = 0;
    if (activeTaskId) {
      const found = findTask(projects, activeTaskId);
      if (found) {
        accrued = found.task.totalSeconds || 0;
        targetSec = (parseInt(found.task.targetMinutes) || 0) * 60;
      }
    }
    UITimer.renderWork(accrued, targetSec, status || Timer.getState().status, 'work');
  }

  // MM:SS из секунд (>=0)
  function _fmtMMSS(total) {
    const s = Math.max(0, Math.floor(total));
    const m = Math.floor(s / 60);
    return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  // Рендер индикатора отдыха. remaining>0 → "До перерыва: MM:SS"; иначе → "Пора отдохнуть".
  function _renderRest(remaining, fired) {
    const wrapEl  = document.getElementById('rest-indicator');
    const labelEl = document.getElementById('rest-label');
    const timeEl  = document.getElementById('rest-time');
    if (!wrapEl) return;
    if (remaining > 0) {
      wrapEl.classList.remove('rest-due');
      if (labelEl) labelEl.textContent = 'До перерыва:';
      if (timeEl) { timeEl.style.display = ''; timeEl.textContent = _fmtMMSS(remaining); }
    } else {
      wrapEl.classList.add('rest-due');
      if (labelEl) labelEl.textContent = 'Пора отдохнуть';
      if (timeEl) timeEl.style.display = 'none';
    }
  }

  function _today() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
  }

  function _fmtDate(ts) {
    const d = new Date(ts);
    return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0')
      + ' ' + String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
  }

  function _buildMd(history) {
    let out = '# Pomodoro Sessions Export\nExported: ' + _today() + '\n\n';
    if (!history.length) return out + '_No sessions yet._\n';
    out += '| Date | Project | Task | Duration | Mode |\n';
    out += '|------|---------|------|----------|------|\n';
    history.forEach(s => {
      const dur = Math.round(s.durationSeconds / 60) + ' min';
      out += '| ' + _fmtDate(s.completedAt) + ' | ' + (s.projectName||'') + ' | ' + (s.taskName||'') + ' | ' + dur + ' | ' + (s.mode||'work') + ' |\n';
    });
    return out;
  }

  function _buildCsv(history) {
    let out = 'date,project,task,duration_min,mode\n';
    history.forEach(s => {
      const dur = Math.round(s.durationSeconds / 60);
      out += [_fmtDate(s.completedAt), s.projectName||'', s.taskName||'', dur, s.mode||'work']
        .map(v => '"' + String(v).replace(/"/g,'""') + '"').join(',') + '\n';
    });
    return out;
  }

  function _download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.click();
    URL.revokeObjectURL(url);
  }
});
