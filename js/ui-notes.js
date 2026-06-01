// Модуль панели заметок задачи.
// Два режима: РЕДАКТИРОВАНИЕ (textarea при фокусе) и ПРОСМОТР (div с кликабельными ссылками).
// Безопасность: текст пользователя НЕ вставляется через innerHTML. Просмотр строится
// через createTextNode/createElement('a') + textContent — XSS невозможен.
const UINotes = (function () {
  let _onSave = null;
  let _currentTaskId = null;
  let _saveTimer = null;
  const SAVE_DEBOUNCE_MS = 300;

  function setTask(task) {
    const panel = document.getElementById('notes-panel');
    if (!panel) return;

    // Перед сменой задачи — флашим pending-debounce и выходим из edit-режима
    _flushPendingSave();
    _exitEditMode();

    if (!task) {
      panel.style.display = 'none';
      _currentTaskId = null;
      return;
    }

    _currentTaskId = task.id;
    panel.style.display = '';

    const nameEl = document.getElementById('notes-task-name');
    if (nameEl) nameEl.textContent = task.name || '';   // SAFE: textContent

    const ta = document.getElementById('notes-textarea');
    if (ta) ta.value = task.notes || '';
    _renderView(task.notes || '');                       // стартуем в режиме просмотра
  }

  // ── Безопасный рендер просмотра: текст + кликабельные ссылки на своих местах ──
  // Регексп ловит только http://* и https://*; javascript:/data:/file: исключены.
  function _renderView(text) {
    const view = document.getElementById('notes-view');
    if (!view) return;

    // Полная очистка без innerHTML
    while (view.firstChild) view.removeChild(view.firstChild);

    if (!text || !text.trim()) {
      const span = document.createElement('span');
      span.className = 'notes-view-empty';
      span.textContent = 'Нет заметок. Кликни, чтобы добавить.';
      view.appendChild(span);
      return;
    }

    const regex = /\bhttps?:\/\/[^\s<>"'\\]+/g;
    let lastIndex = 0;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const rawStart = m.index;
      // Срезаем хвостовую пунктуацию (обычно не часть URL)
      const url = m[0].replace(/[.,);:!?]+$/, '');
      if (!url) continue;
      const rawEnd = rawStart + url.length;

      // Текст до ссылки (включая пунктуацию, оставшуюся от прошлой ссылки)
      if (rawStart > lastIndex) {
        view.appendChild(document.createTextNode(text.slice(lastIndex, rawStart)));
      }

      const a = document.createElement('a');
      a.href = url;                          // только http/https из regex
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = url;                   // SAFE: textContent не парсит HTML
      view.appendChild(a);

      lastIndex = rawEnd;
      regex.lastIndex = rawEnd;              // продолжаем сканировать после обрезанного URL
    }

    // Остаток текста после последней ссылки
    if (lastIndex < text.length) {
      view.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
  }

  function _enterEditMode() {
    const body = document.getElementById('notes-body');
    const ta = document.getElementById('notes-textarea');
    if (!body || !ta) return;
    body.classList.add('editing');
    ta.focus();
    const len = ta.value.length;
    try { ta.setSelectionRange(len, len); } catch (e) {}
  }

  function _exitEditMode() {
    const body = document.getElementById('notes-body');
    if (body) body.classList.remove('editing');
  }

  function _flushPendingSave() {
    if (_saveTimer) {
      clearTimeout(_saveTimer);
      _saveTimer = null;
      const ta = document.getElementById('notes-textarea');
      if (_onSave && _currentTaskId && ta) _onSave(_currentTaskId, ta.value);
    }
  }

  function _init() {
    const ta = document.getElementById('notes-textarea');
    const view = document.getElementById('notes-view');
    if (!ta || !view) return;

    // Клик в области просмотра → редактирование.
    // Клик по ссылке — НЕ переключаем, даём ссылке открыться в новой вкладке.
    view.addEventListener('click', function (e) {
      if (e.target.closest('a')) return;
      _enterEditMode();
    });

    // Набор текста → debounce-сохранение (живой бэкап на случай краша)
    ta.addEventListener('input', function () {
      if (_saveTimer) clearTimeout(_saveTimer);
      const taskId = _currentTaskId;
      const value = this.value;
      _saveTimer = setTimeout(function () {
        _saveTimer = null;
        if (_onSave && taskId) _onSave(taskId, value);
      }, SAVE_DEBOUNCE_MS);
    });

    // Уход фокуса → сохранить, перерисовать просмотр, выйти из edit
    ta.addEventListener('blur', function () {
      _flushPendingSave();
      _renderView(ta.value);
      _exitEditMode();
    });

    // На случай закрытия вкладки с pending-debounce
    window.addEventListener('beforeunload', _flushPendingSave);
  }

  return {
    init: _init,
    setTask,
    onSave(cb) { _onSave = cb; },
  };
})();
