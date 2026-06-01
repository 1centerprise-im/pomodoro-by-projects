const UIModals = (function () {
  let _onProjectSubmit = null;
  let _onTaskSubmit = null;
  let _selectedColor = '#00C896';
  let _editingTaskId = null;   // null = create mode; id = edit mode

  function openNewProject() {
    _selectedColor = '#00C896';
    document.getElementById('input-project-name').value = '';
    document.querySelectorAll('.color-option').forEach(el => {
      el.classList.toggle('selected', el.dataset.color === _selectedColor);
    });
    document.getElementById('modal-new-project').classList.remove('hidden');
    document.getElementById('input-project-name').focus();
  }

  function closeNewProject() {
    document.getElementById('modal-new-project').classList.add('hidden');
  }

  function openNewTask(projectId) {
    _editingTaskId = null;
    document.getElementById('modal-task-title').textContent = 'New Task';
    document.getElementById('btn-submit-task').textContent = 'Add Task';
    document.getElementById('input-task-name').value = '';
    document.getElementById('input-task-priority').value = '2';   // default priority
    document.getElementById('input-task-target').value = '';
    document.getElementById('input-task-notes').value = '';
    document.getElementById('input-task-project-id').value = projectId;
    _clearTargetError();
    document.getElementById('modal-new-task').classList.remove('hidden');
    _autoGrowName();
    document.getElementById('input-task-name').focus();
  }

  function openEditTask(task) {
    _editingTaskId = task.id;
    document.getElementById('modal-task-title').textContent = 'Edit Task';
    document.getElementById('btn-submit-task').textContent = 'Save';
    document.getElementById('input-task-name').value = task.name || '';
    document.getElementById('input-task-priority').value = String(task.priority || 2);
    document.getElementById('input-task-target').value = task.targetMinutes || '';
    document.getElementById('input-task-notes').value = task.notes || '';
    document.getElementById('input-task-project-id').value = task.projectId || '';
    _clearTargetError();
    document.getElementById('modal-new-task').classList.remove('hidden');
    _autoGrowName();
    document.getElementById('input-task-name').focus();
  }

  function closeNewTask() {
    document.getElementById('modal-new-task').classList.add('hidden');
    _editingTaskId = null;
    _clearTargetError();
  }

  function _clearTargetError() {
    const inp = document.getElementById('input-task-target');
    if (inp) inp.classList.remove('input-error');
    const err = document.getElementById('input-task-target-error');
    if (err) err.style.display = 'none';
  }
  function _showTargetError(msg) {
    const inp = document.getElementById('input-task-target');
    if (inp) inp.classList.add('input-error');
    const err = document.getElementById('input-task-target-error');
    if (err) { err.textContent = msg; err.style.display = 'block'; }
  }

  // Авто-рост textarea имени задачи (растёт вниз по вводу, дальше — прокрутка)
  function _autoGrowName() {
    const el = document.getElementById('input-task-name');
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 170) + 'px';
  }

  function _init() {
    // color picker
    document.getElementById('color-picker').addEventListener('click', function (e) {
      const opt = e.target.closest('.color-option');
      if (!opt) return;
      _selectedColor = opt.dataset.color;
      document.querySelectorAll('.color-option').forEach(el => {
        el.classList.toggle('selected', el.dataset.color === _selectedColor);
      });
    });

    // submit project
    document.getElementById('btn-submit-project').addEventListener('click', _submitProject);
    document.getElementById('input-project-name').addEventListener('keydown', e => {
      if (e.key === 'Enter') _submitProject();
    });

    // cancel project
    document.getElementById('btn-cancel-project').addEventListener('click', closeNewProject);
    document.getElementById('modal-new-project').addEventListener('click', function (e) {
      if (e.target === this) closeNewProject();
    });

    // submit task
    document.getElementById('btn-submit-task').addEventListener('click', _submitTask);
    // Имя задачи теперь многострочное (textarea): Enter = перенос строки, НЕ отправка.
    // Авто-рост по мере ввода.
    document.getElementById('input-task-name').addEventListener('input', _autoGrowName);
    document.getElementById('input-task-target').addEventListener('keydown', e => {
      if (e.key === 'Enter') _submitTask();
    });
    document.getElementById('input-task-target').addEventListener('input', _clearTargetError);

    // cancel task
    document.getElementById('btn-cancel-task').addEventListener('click', closeNewTask);
    document.getElementById('modal-new-task').addEventListener('click', function (e) {
      if (e.target === this) closeNewTask();
    });
  }

  function _submitProject() {
    const name = document.getElementById('input-project-name').value.trim();
    if (!name) { document.getElementById('input-project-name').focus(); return; }
    closeNewProject();
    if (_onProjectSubmit) _onProjectSubmit({ name, color: _selectedColor });
  }

  function _submitTask() {
    const name = document.getElementById('input-task-name').value.trim();
    if (!name) { document.getElementById('input-task-name').focus(); return; }

    const targetRaw = document.getElementById('input-task-target').value.trim();
    const targetMinutes = parseInt(targetRaw);
    if (!targetRaw || isNaN(targetMinutes) || targetMinutes < 1) {
      _showTargetError('Укажи Target в минутах (число ≥ 1)');
      document.getElementById('input-task-target').focus();
      return;
    }

    const priority = parseInt(document.getElementById('input-task-priority').value) || 2;
    const notes = document.getElementById('input-task-notes').value;
    const projectId = document.getElementById('input-task-project-id').value;
    const editingId = _editingTaskId;
    closeNewTask();
    if (_onTaskSubmit) _onTaskSubmit({ projectId, name, priority, targetMinutes, notes, editingId });
  }

  return {
    init: _init,
    openNewProject,
    closeNewProject,
    openNewTask,
    openEditTask,
    closeNewTask,
    onProjectSubmit(cb) { _onProjectSubmit = cb; },
    onTaskSubmit(cb) { _onTaskSubmit = cb; },
  };
})();
