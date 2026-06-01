function createProject(name, color) {
  return {
    id: 'proj_' + Date.now(),
    name: name.trim(),
    color: color || '#00C896',
    archived: false,
    createdAt: Date.now(),
    subtasks: [],
  };
}

function archiveProject(projects, projectId) {
  return projects.map(p => p.id === projectId ? Object.assign({}, p, { archived: true }) : p);
}

function unarchiveProject(projects, projectId) {
  return projects.map(p => p.id === projectId ? Object.assign({}, p, { archived: false }) : p);
}

function deleteProject(projects, projectId) {
  return projects.filter(p => p.id !== projectId);
}

// Переставить задачу внутри своего проекта (drag-and-drop).
// position: 'before' | 'after'. Если target принадлежит другому проекту — no-op.
function reorderTask(projects, projectId, sourceTaskId, targetTaskId, position) {
  if (!sourceTaskId || !targetTaskId || sourceTaskId === targetTaskId) return projects;
  return projects.map(p => {
    if (p.id !== projectId) return p;
    const tasks = p.subtasks.slice();
    const sIdx = tasks.findIndex(t => t.id === sourceTaskId);
    if (sIdx === -1) return p;
    const [src] = tasks.splice(sIdx, 1);
    let tIdx = tasks.findIndex(t => t.id === targetTaskId);
    if (tIdx === -1) return p;
    if (position === 'after') tIdx += 1;
    tasks.splice(tIdx, 0, src);
    return Object.assign({}, p, { subtasks: tasks });
  });
}

// Переставить проект относительно другого (drag-and-drop)
// position: 'before' | 'after'
// Архивные проекты остаются на своих местах в общем массиве.
function reorderProject(projects, sourceId, targetId, position) {
  if (!sourceId || !targetId || sourceId === targetId) return projects;
  const result = projects.slice();
  const sIdx = result.findIndex(p => p.id === sourceId);
  if (sIdx === -1) return projects;
  const [source] = result.splice(sIdx, 1);
  let tIdx = result.findIndex(p => p.id === targetId);
  if (tIdx === -1) return projects;
  if (position === 'after') tIdx += 1;
  result.splice(tIdx, 0, source);
  return result;
}

function deleteTask(projects, taskId) {
  return projects.map(p => Object.assign({}, p, {
    subtasks: p.subtasks.filter(t => t.id !== taskId)
  }));
}

function _clampPriority(p) {
  const n = parseInt(p);
  if (isNaN(n)) return 2;
  return Math.min(3, Math.max(1, n));   // 1 / 2 / 3
}

function createSubtask(projectId, name, targetMinutes, priority, notes) {
  const tm = Math.max(1, parseInt(targetMinutes) || 0);
  return {
    id: 'task_' + Date.now(),
    projectId: projectId,
    name: name.trim(),
    targetMinutes: tm,           // Target в минутах (обязателен при создании)
    priority: _clampPriority(priority),  // 1/2/3 (с сессии 24; отображение позже)
    totalSeconds: 0,
    notes: notes != null ? String(notes) : '',   // заметки (с сессии 14, в модалке — с 24)
    status: 'active',
    createdAt: Date.now(),
  };
}

// обновить имя / target / priority / notes существующей задачи
function updateSubtask(projects, taskId, patch) {
  return projects.map(p => Object.assign({}, p, {
    subtasks: p.subtasks.map(t => {
      if (t.id !== taskId) return t;
      const next = Object.assign({}, t);
      if (patch.name != null) next.name = String(patch.name).trim();
      if (patch.targetMinutes != null) next.targetMinutes = Math.max(1, parseInt(patch.targetMinutes) || 0);
      if (patch.priority != null) next.priority = _clampPriority(patch.priority);
      if (patch.notes != null) next.notes = String(patch.notes);  // без trim — пробелы в заметках значимы
      return next;
    })
  }));
}

function addSubtask(projects, projectId, task) {
  return projects.map(p => {
    if (p.id !== projectId) return p;
    return Object.assign({}, p, { subtasks: p.subtasks.concat([task]) });
  });
}

function completeSubtask(projects, taskId) {
  return projects.map(p => Object.assign({}, p, {
    subtasks: p.subtasks.map(t =>
      t.id === taskId ? Object.assign({}, t, { status: 'done' }) : t
    )
  }));
}

// накопитель: прибавляем секунды каждый тик
function addSecondsToTask(projects, taskId, seconds) {
  return projects.map(p => Object.assign({}, p, {
    subtasks: p.subtasks.map(t =>
      t.id === taskId ? Object.assign({}, t, { totalSeconds: t.totalSeconds + seconds }) : t
    )
  }));
}

function findTask(projects, taskId) {
  for (const project of projects) {
    const task = project.subtasks.find(t => t.id === taskId);
    if (task) return { project, task };
  }
  return null;
}

function getActiveProjects(projects) {
  return projects.filter(p => !p.archived);
}

function getArchivedProjects(projects) {
  return projects.filter(p => p.archived);
}

// Минуты → "3 ч" / "1 ч 30 мин" / "45 мин"
function formatMinutes(totalMinutes) {
  const m0 = Math.max(0, parseInt(totalMinutes) || 0);
  if (m0 === 0) return '0 мин';
  const h = Math.floor(m0 / 60);
  const m = m0 % 60;
  if (h === 0) return m + ' мин';
  if (m === 0) return h + ' ч';
  return h + ' ч ' + m + ' мин';
}

// Секунды → "3 ч" / "1 ч 30 мин" / "45 мин" / "0 мин" (для Reports — всегда показываем)
function formatSecondsReports(totalSeconds) {
  const s = Math.max(0, parseInt(totalSeconds) || 0);
  if (s < 60) return '0 мин';
  return formatMinutes(Math.floor(s / 60));
}

// Цвет полосы прогресса по проценту (фактSec / targetSec * 100)
function progressColor(pct) {
  if (pct <= 100) return 'var(--accent-mint)';     // зелёный (мятный)
  if (pct <= 120) return '#f5c542';                // жёлтый (мягкое превышение)
  return 'var(--accent-coral)';                    // красный (большое превышение)
}
