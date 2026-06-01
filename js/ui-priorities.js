// Окно "Priorities" (сессия 30): невыполненные задачи с приоритетом СО ВСЕХ активных проектов,
// сгруппированные по приоритету 1/2/3. Клик по задаче — выбрать активной и закрыть окно.
const UIPriorities = (function () {
  let _onSelect = null;

  function _esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  function open(projects) {
    _render(projects);
    const m = document.getElementById('modal-priorities');
    if (m) m.classList.remove('hidden');
  }

  function close() {
    const m = document.getElementById('modal-priorities');
    if (m) m.classList.add('hidden');
  }

  function _render(projects) {
    const root = document.getElementById('priorities-content');
    if (!root) return;

    // Невыполненные задачи с приоритетом 1/2/3 из активных проектов
    const items = [];
    getActiveProjects(projects).forEach(function (p) {
      p.subtasks.forEach(function (t) {
        if (t.status === 'done') return;
        const prio = parseInt(t.priority);
        if (!(prio >= 1 && prio <= 3)) return;
        items.push({ project: p, task: t, prio: prio });
      });
    });

    let html = '';
    [1, 2, 3].forEach(function (level) {
      const group = items.filter(function (x) { return x.prio === level; });
      if (group.length === 0) return;
      html += '<div class="prio-group">' +
        '<div class="prio-group-head">' +
          '<span class="task-prio task-prio-' + level + '">' + level + '</span>' +
          'Приоритет ' + level +
          '<span class="prio-group-count">(' + group.length + ')</span>' +
        '</div>' +
        group.map(_taskRow).join('') +
      '</div>';
    });

    root.innerHTML = html || '<div class="prio-empty">Нет невыполненных задач с приоритетом.</div>';
  }

  function _taskRow(item) {
    const t = item.task, p = item.project;
    const factSec = t.totalSeconds || 0;
    const targetMin = parseInt(t.targetMinutes) || 0;
    const factText = factSec >= 60 ? formatSecondsReports(factSec) : '0 мин';
    const timeText = targetMin > 0 ? (factText + ' / ' + formatMinutes(targetMin)) : factText;
    return '<div class="prio-task" data-task-id="' + t.id + '" data-project-id="' + p.id + '">' +
      '<span class="task-prio task-prio-' + item.prio + '">' + item.prio + '</span>' +
      '<div class="prio-task-info">' +
        '<div class="prio-task-name">' + _esc(t.name) + '</div>' +
        '<div class="prio-task-meta">' +
          '<span class="prio-task-project" style="color:' + p.color + '">' + _esc(p.name) + '</span>' +
          ' · ' + _esc(timeText) +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function init() {
    const closeBtn = document.getElementById('btn-close-priorities');
    if (closeBtn) closeBtn.addEventListener('click', close);

    const overlay = document.getElementById('modal-priorities');
    if (overlay) overlay.addEventListener('click', function (e) { if (e.target === this) close(); });

    // Делегирование клика по задаче
    const root = document.getElementById('priorities-content');
    if (root) {
      root.addEventListener('click', function (e) {
        const row = e.target.closest('.prio-task');
        if (!row) return;
        const taskId = row.dataset.taskId;
        const projectId = row.dataset.projectId;
        close();
        if (_onSelect) _onSelect(taskId, projectId);
      });
    }
  }

  return {
    init: init,
    open: open,
    close: close,
    onSelect: function (cb) { _onSelect = cb; },
  };
})();
