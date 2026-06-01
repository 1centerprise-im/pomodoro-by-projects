const UISidebar = (function () {
  let _onTaskSelect = null;
  let _onNewTask = null;
  let _onArchiveProject = null;
  let _onCompleteTask = null;
  let _onDeleteProject = null;
  let _onDeleteTask = null;
  let _onEditTask = null;
  let _onReorderProjects = null;
  let _onReorderTasks = null;
  let _openProjectIds = new Set();
  let _dragProjectId = null;
  let _dragTaskId = null;
  let _dragTaskProjectId = null;
  // Показывать ли выполненные задачи (по умолчанию скрыты). Только визуально — данные целы.
  let _showDone = (function () {
    try { return localStorage.getItem('pomo_show_done') === '1'; } catch (e) { return false; }
  })();
  // Сортировать ли задачи по приоритету внутри проекта (переключатель, переживает перезагрузку).
  let _sortByPriority = (function () {
    try { return localStorage.getItem('pomo_sort_priority') === '1'; } catch (e) { return false; }
  })();
  let _onSortChange = null;   // app.js перерисует сайдбар актуальными данными

  // Ранг приоритета для сортировки: 1/2/3, без приоритета → в конец.
  function _prioRank(t) {
    const p = parseInt(t.priority);
    return (p >= 1 && p <= 3) ? p : 4;
  }

  // Палитра мягких фоновых тинтов для проектов (циклически по индексу).
  // Используется, чтобы соседние проекты не сливались на одном тёмном фоне,
  // даже если у них одинаковый project.color (тот по-прежнему задаёт точку слева).
  const _projectTintPalette = ['#00C896', '#FF6B6B', '#4A90D9', '#F5A623', '#9B59B6'];

  function renderSidebar(projects, activeTaskId) {
    // auto-open the project containing the active task
    if (activeTaskId) {
      const allProjects = projects;
      const found = allProjects.find(p => p.subtasks.some(t => t.id === activeTaskId));
      if (found) _openProjectIds.add(found.id);
    }

    const active = getActiveProjects(projects);
    const archived = getArchivedProjects(projects);

    _renderProjectList(active, activeTaskId);
    _renderArchiveList(archived, activeTaskId);

    const archiveSection = document.getElementById('archive-section');
    if (archiveSection) {
      archiveSection.style.display = archived.length > 0 ? '' : 'none';
    }
    const archiveCount = document.getElementById('archive-count');
    if (archiveCount) archiveCount.textContent = archived.length > 0 ? '(' + archived.length + ')' : '';

    _updateDoneCount(active);   // счётчик выполненных в кнопке-переключателе
    _applyShowDone();           // применяем класс скрытия (CSS) + состояние кнопки
    _applySortBtn();            // состояние кнопки сортировки по приоритету
  }

  function _applySortBtn() {
    const btn = document.getElementById('btn-sort-prio');
    if (btn) {
      btn.classList.toggle('active', _sortByPriority);
      btn.title = _sortByPriority ? 'Сортировка по приоритету: ВКЛ (нажми, чтобы вернуть обычный порядок)' : 'Сортировать по приоритету';
    }
  }

  // Скрытие выполненных задач — чисто визуальное (CSS), данные не трогаем.
  // Done-задачи рендерятся в DOM с классом .done; класс .hide-done на .sidebar-scroll их прячет.
  function _applyShowDone() {
    const scroll = document.querySelector('.sidebar-scroll');
    if (scroll) scroll.classList.toggle('hide-done', !_showDone);
    const btn = document.getElementById('btn-toggle-done');
    if (btn) {
      btn.classList.toggle('active', _showDone);
      btn.title = _showDone ? 'Скрыть выполненные' : 'Показать выполненные';
    }
  }

  // Счётчик выполненных задач в активных проектах (для бейджа в кнопке)
  function _updateDoneCount(activeProjects) {
    let n = 0;
    activeProjects.forEach(p => p.subtasks.forEach(t => { if (t.status === 'done') n++; }));
    const el = document.getElementById('done-count');
    if (el) el.textContent = n > 0 ? '(' + n + ')' : '';
    const btn = document.getElementById('btn-toggle-done');
    if (btn) btn.style.display = n > 0 ? '' : 'none';   // прячем кнопку, если выполненных нет
  }

  function _renderProjectList(projects, activeTaskId) {
    const el = document.getElementById('project-list');
    if (!el) return;
    if (projects.length === 0) {
      el.innerHTML = '<div style="padding:16px;font-size:12px;color:var(--text-muted);text-align:center;">No projects yet</div>';
      return;
    }
    el.innerHTML = projects.map((p, i) => _projectHTML(p, activeTaskId, false, i)).join('');
    _bindProjectEvents(el);
    _restoreOpenState(el);
    _attachDnD(el);                  // D&D: переупорядочивание проектов
    _attachTaskDnD(el);              // D&D: переупорядочивание задач внутри проекта
  }

  function _renderArchiveList(projects, activeTaskId) {
    const el = document.getElementById('archive-list');
    if (!el) return;
    el.innerHTML = projects.map((p, i) => _projectHTML(p, activeTaskId, true, i)).join('');
    _bindProjectEvents(el);
    _restoreOpenState(el);
  }

  function _restoreOpenState(container) {
    _openProjectIds.forEach(id => {
      const el = container.querySelector('[data-project-id="' + id + '"]');
      if (el) el.classList.add('open');
    });
  }

  function _projectHTML(project, activeTaskId, isArchived, idx) {
    const statsText = _projectStatsText(project);
    // Мягкий фон-тинт по индексу из палитры (~7% непрозрачности, 8-знач. hex)
    const tintColor = _projectTintPalette[(idx || 0) % _projectTintPalette.length];
    const tintStyle = ' style="background-color:' + tintColor + '12;"';

    const archiveBtn = isArchived
      ? '<button class="btn-project-action archive" data-action="unarchive" data-id="' + project.id + '" title="Восстановить">↩</button>'
      : '<button class="btn-project-action archive" data-action="archive" data-id="' + project.id + '" title="Архивировать">⊡</button>';

    const deleteBtn = '<button class="btn-project-action delete" data-action="delete-project" data-id="' + project.id + '" data-name="' + _esc(project.name) + '" title="Удалить проект">🗑</button>';

    // Сортировка по приоритету — над КОПИЕЙ (хранилище/исходный порядок не трогаем).
    // sort стабилен → задачи одного приоритета сохраняют исходный порядок.
    let subtasks = project.subtasks;
    if (_sortByPriority) {
      subtasks = project.subtasks.slice().sort((a, b) => _prioRank(a) - _prioRank(b));
    }
    const tasks = subtasks.map(t => _taskHTML(t, activeTaskId)).join('');
    const addInline = isArchived ? '' :
      '<button class="btn-add-task-inline" data-action="add-task" data-id="' + project.id + '" title="Добавить задачу">+</button>';

    return '<div class="project-item" data-project-id="' + project.id + '"' + tintStyle + '>' +
      '<div class="project-header" data-toggle="' + project.id + '">' +
        '<span class="project-color-dot" style="background:' + project.color + '"></span>' +
        '<span class="project-name" data-tooltip="' + _esc(project.name) + '">' + _esc(project.name) + '</span>' +
        '<span class="project-stats">' + statsText + '</span>' +
        '<span class="project-actions">' + archiveBtn + deleteBtn + '</span>' +
        '<span class="project-toggle">▶</span>' +
      '</div>' +
      '<div class="task-list">' +
        tasks +
        addInline +
      '</div>' +
    '</div>';
  }

  // Сумма факт/target по всем задачам проекта → текст для project-stats
  // Формат: "7 мин / 2 ч" (без слов "Факт:"/"Target:")
  function _projectStatsText(project) {
    const totalSecs = project.subtasks.reduce((s, t) => s + (t.totalSeconds || 0), 0);
    const totalTargetMin = project.subtasks.reduce((s, t) => s + (parseInt(t.targetMinutes) || 0), 0);
    const factText = totalSecs < 60 ? '0 мин' : formatSecondsReports(totalSecs);
    if (totalTargetMin > 0) {
      return factText + ' / ' + formatMinutes(totalTargetMin);
    }
    if (totalSecs >= 60) return factText;
    return '';
  }

  function _taskHTML(task, activeTaskId) {
    const isFocused = task.id === activeTaskId;
    const isDone = task.status === 'done';
    const cls = ['task-item', isFocused ? 'focused' : '', isDone ? 'done' : ''].filter(Boolean).join(' ');

    // Цветная метка приоритета: 1 красный / 2 жёлтый / 3 серый. Только у невыполненных с приоритетом.
    const p = parseInt(task.priority);
    const prioBadge = (!isDone && p >= 1 && p <= 3)
      ? '<span class="task-prio task-prio-' + p + '" title="Приоритет ' + p + '">' + p + '</span>'
      : '';

    return '<div class="' + cls + '" data-task-id="' + task.id + '" data-project-id="' + task.projectId + '">' +
      '<div class="task-item-row">' +
        '<span class="task-focus-dot"></span>' + prioBadge +
        '<span class="task-name" data-tooltip="' + _esc(task.name) + '">' + _esc(task.name) + '</span>' +
        '<button class="btn-edit-task" data-action="edit-task" data-id="' + task.id + '" title="Редактировать">✎</button>' +
        '<button class="btn-done-task" data-action="done-task" data-id="' + task.id + '" title="Выполнено">✓</button>' +
        '<button class="btn-delete-task" data-action="delete-task" data-id="' + task.id + '" data-name="' + _esc(task.name) + '" title="Удалить задачу">🗑</button>' +
      '</div>' +
      '<div class="task-progress">' + _progressHTML(task) + '</div>' +
    '</div>';
  }

  // Полоса прогресса (или плейсхолдер, если target не задан)
  function _progressHTML(task) {
    const target = parseInt(task.targetMinutes) || 0;
    const factSec = task.totalSeconds || 0;

    if (target <= 0) {
      return '<span class="no-target-text">Target не задан</span>' +
             '<button class="btn-set-target" data-action="edit-task" data-id="' + task.id + '">Задать</button>';
    }

    const targetSec = target * 60;
    const pct = (factSec / targetSec) * 100;
    const fillPct = Math.min(100, Math.max(0, pct));
    const color = progressColor(pct);
    const factText = formatSecondsReports(factSec);
    const targetText = formatMinutes(target);
    const pctText = Math.round(pct) + '%';
    const timeText = factText + ' / ' + targetText;
    const tip = 'Target: ' + targetText + ' · Факт: ' + factText + ' · ' + pctText;

    return '<div class="bar-track" data-tooltip="' + _esc(tip) + '">' +
             '<div class="bar-fill" style="width:' + fillPct + '%; background:' + color + ';"></div>' +
           '</div>' +
           '<span class="bar-time">' + timeText + '</span>' +
           '<span class="bar-percent" style="color:' + color + ';">' + pctText + '</span>';
  }

  // ── Drag-and-drop переупорядочивание проектов (только активные) ──
  function _attachDnD(container) {
    container.querySelectorAll('.project-item').forEach(item => {
      const header = item.querySelector('.project-header');
      if (!header) return;
      header.setAttribute('draggable', 'true');

      header.addEventListener('dragstart', function (e) {
        // не начинать drag если клик пришёл на action-кнопку
        if (e.target.closest('[data-action]')) {
          e.preventDefault();
          return;
        }
        _dragProjectId = item.dataset.projectId;
        item.classList.add('dragging');
        try {
          e.dataTransfer.setData('text/plain', _dragProjectId);
          e.dataTransfer.effectAllowed = 'move';
        } catch (err) {}
      });

      header.addEventListener('dragend', function () {
        item.classList.remove('dragging');
        _clearDropIndicators(container);
        _dragProjectId = null;
      });
    });

    container.addEventListener('dragover', function (e) {
      if (!_dragProjectId) return;
      const targetItem = e.target.closest('.project-item');
      if (!targetItem) return;
      if (targetItem.dataset.projectId === _dragProjectId) return;
      e.preventDefault();
      try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
      const rect = targetItem.getBoundingClientRect();
      const isAbove = e.clientY < rect.top + rect.height / 2;
      _clearDropIndicators(container);
      targetItem.classList.add(isAbove ? 'drag-over-top' : 'drag-over-bottom');
    });

    container.addEventListener('dragleave', function (e) {
      // если ушли за пределы контейнера — снять индикаторы
      if (!container.contains(e.relatedTarget)) _clearDropIndicators(container);
    });

    container.addEventListener('drop', function (e) {
      if (!_dragProjectId) return;
      const targetItem = e.target.closest('.project-item');
      if (!targetItem || targetItem.dataset.projectId === _dragProjectId) return;
      e.preventDefault();
      const rect = targetItem.getBoundingClientRect();
      const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
      const targetId = targetItem.dataset.projectId;
      const srcId = _dragProjectId;
      _clearDropIndicators(container);
      _dragProjectId = null;
      if (_onReorderProjects) _onReorderProjects(srcId, targetId, position);
    });
  }

  function _clearDropIndicators(container) {
    container.querySelectorAll('.project-item.drag-over-top, .project-item.drag-over-bottom')
      .forEach(el => el.classList.remove('drag-over-top', 'drag-over-bottom'));
  }

  // ── Drag-and-drop задач внутри проекта (только в пределах одного проекта) ──
  function _attachTaskDnD(container) {
    if (_sortByPriority) return;   // при сортировке по приоритету ручной порядок задач отключён
    container.querySelectorAll('.task-list').forEach(taskList => {
      const projectEl = taskList.closest('.project-item');
      if (!projectEl) return;
      const projectId = projectEl.dataset.projectId;

      taskList.querySelectorAll('.task-item').forEach(item => {
        item.setAttribute('draggable', 'true');

        item.addEventListener('dragstart', function (e) {
          // не начинать drag если клик пришёл на action-кнопку
          if (e.target.closest('[data-action]')) {
            e.preventDefault();
            return;
          }
          _dragTaskId = item.dataset.taskId;
          _dragTaskProjectId = projectId;
          item.classList.add('dragging-task');
          try {
            e.dataTransfer.setData('text/plain', _dragTaskId);
            e.dataTransfer.effectAllowed = 'move';
          } catch (err) {}
          e.stopPropagation();   // чтобы не сработал project D&D
        });

        item.addEventListener('dragend', function () {
          item.classList.remove('dragging-task');
          _clearTaskDropIndicators(container);
          _dragTaskId = null;
          _dragTaskProjectId = null;
        });
      });

      taskList.addEventListener('dragover', function (e) {
        if (!_dragTaskId) return;
        if (_dragTaskProjectId !== projectId) return;   // не пускаем между проектами
        const targetItem = e.target.closest('.task-item');
        if (!targetItem) return;
        if (targetItem.dataset.taskId === _dragTaskId) return;
        e.preventDefault();
        e.stopPropagation();
        try { e.dataTransfer.dropEffect = 'move'; } catch (err) {}
        const rect = targetItem.getBoundingClientRect();
        const isAbove = e.clientY < rect.top + rect.height / 2;
        _clearTaskDropIndicators(taskList);
        targetItem.classList.add(isAbove ? 'task-drag-over-top' : 'task-drag-over-bottom');
      });

      taskList.addEventListener('dragleave', function (e) {
        if (!taskList.contains(e.relatedTarget)) _clearTaskDropIndicators(taskList);
      });

      taskList.addEventListener('drop', function (e) {
        if (!_dragTaskId) return;
        if (_dragTaskProjectId !== projectId) return;
        const targetItem = e.target.closest('.task-item');
        if (!targetItem || targetItem.dataset.taskId === _dragTaskId) return;
        e.preventDefault();
        e.stopPropagation();
        const rect = targetItem.getBoundingClientRect();
        const position = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
        const targetId = targetItem.dataset.taskId;
        const srcId = _dragTaskId;
        const pid = projectId;
        _clearTaskDropIndicators(taskList);
        _dragTaskId = null;
        _dragTaskProjectId = null;
        if (_onReorderTasks) _onReorderTasks(pid, srcId, targetId, position);
      });
    });
  }

  function _clearTaskDropIndicators(container) {
    container.querySelectorAll('.task-drag-over-top, .task-drag-over-bottom')
      .forEach(el => el.classList.remove('task-drag-over-top', 'task-drag-over-bottom'));
  }

  function _bindProjectEvents(container) {
    // project header toggle
    container.querySelectorAll('[data-toggle]').forEach(el => {
      el.addEventListener('click', function (e) {
        if (e.target.closest('[data-action]')) return;
        const projectEl = this.closest('.project-item');
        projectEl.classList.toggle('open');
        const pid = projectEl.dataset.projectId;
        if (projectEl.classList.contains('open')) _openProjectIds.add(pid);
        else _openProjectIds.delete(pid);
      });
    });

    // task click → focus
    container.querySelectorAll('.task-item').forEach(el => {
      el.addEventListener('click', function (e) {
        if (e.target.closest('[data-action]')) return;
        const taskId = this.dataset.taskId;
        const projectId = this.dataset.projectId;
        if (_onTaskSelect) _onTaskSelect(taskId, projectId);
      });
    });

    // action buttons
    container.querySelectorAll('[data-action]').forEach(btn => {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        const action = this.dataset.action;
        const id = this.dataset.id;
        if (action === 'add-task' && _onNewTask) _onNewTask(id);
        if (action === 'archive' && _onArchiveProject) _onArchiveProject(id);
        if (action === 'unarchive' && _onArchiveProject) _onArchiveProject(id, true);
        if (action === 'done-task' && _onCompleteTask) _onCompleteTask(id);
        if (action === 'delete-project' && _onDeleteProject) _onDeleteProject(id, this.dataset.name);
        if (action === 'delete-task' && _onDeleteTask) _onDeleteTask(id, this.dataset.name);
        if (action === 'edit-task' && _onEditTask) _onEditTask(id);
      });
    });
  }

  function _esc(str) {
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // archive toggle button + collapse/expand all + show-done toggle
  document.addEventListener('DOMContentLoaded', function () {
    const toggle = document.getElementById('archive-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        const section = document.getElementById('archive-section');
        section.classList.toggle('archive-open');
      });
    }

    // Переключатель "Показать/скрыть выполненные" — мгновенно через CSS-класс, без перерендера.
    const doneToggle = document.getElementById('btn-toggle-done');
    if (doneToggle) {
      doneToggle.addEventListener('click', function () {
        _showDone = !_showDone;
        try { localStorage.setItem('pomo_show_done', _showDone ? '1' : '0'); } catch (e) {}
        _applyShowDone();
      });
    }

    // Переключатель "Сортировать по приоритету" — требует перерисовки (порядок задач меняется).
    const sortBtn = document.getElementById('btn-sort-prio');
    if (sortBtn) {
      sortBtn.addEventListener('click', function () {
        _sortByPriority = !_sortByPriority;
        try { localStorage.setItem('pomo_sort_priority', _sortByPriority ? '1' : '0'); } catch (e) {}
        _applySortBtn();
        if (_onSortChange) _onSortChange();   // app.js перерисует с актуальными projects
      });
    }

    const collapseBtn = document.getElementById('btn-collapse-all');
    if (collapseBtn) {
      collapseBtn.addEventListener('click', function () {
        const allEls = Array.from(document.querySelectorAll('#project-list .project-item'));
        const allOpen = allEls.every(el => el.classList.contains('open'));
        allEls.forEach(el => {
          const pid = el.dataset.projectId;
          if (allOpen) {
            el.classList.remove('open');
            _openProjectIds.delete(pid);
          } else {
            el.classList.add('open');
            _openProjectIds.add(pid);
          }
        });
      });
    }
  });

  // Лёгкое обновление: только цифры/полоса прогресса, без перестройки DOM (каждую секунду)
  function updateTaskStats(projects) {
    projects.forEach(function (project) {
      // обновляем stats проекта (суммарный факт/target)
      const projEl = document.querySelector('[data-project-id="' + project.id + '"]');
      if (projEl) {
        const statsEl = projEl.querySelector(':scope > .project-header > .project-stats');
        if (statsEl) statsEl.textContent = _projectStatsText(project);
      }
      // обновляем прогресс каждой задачи
      project.subtasks.forEach(function (task) {
        const taskEl = document.querySelector('[data-task-id="' + task.id + '"]');
        if (taskEl) {
          const progEl = taskEl.querySelector(':scope > .task-progress');
          if (progEl) progEl.innerHTML = _progressHTML(task);
        }
      });
    });
  }

  return {
    render: renderSidebar,
    updateTaskStats: updateTaskStats,
    onTaskSelect(cb) { _onTaskSelect = cb; },
    onNewTask(cb) { _onNewTask = cb; },
    onArchiveProject(cb) { _onArchiveProject = cb; },
    onCompleteTask(cb) { _onCompleteTask = cb; },
    onDeleteProject(cb) { _onDeleteProject = cb; },
    onDeleteTask(cb) { _onDeleteTask = cb; },
    onEditTask(cb) { _onEditTask = cb; },
    onReorderProjects(cb) { _onReorderProjects = cb; },
    onReorderTasks(cb) { _onReorderTasks = cb; },
    onSortChange(cb) { _onSortChange = cb; },
  };
})();
