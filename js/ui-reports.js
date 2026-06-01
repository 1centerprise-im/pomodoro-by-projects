// Reports — drill-down отчёт из трёх уровней (сессия 31). Без графиков, только списки и числа.
// Уровень 1: обзор проектов · Уровень 2: задачи проекта · Уровень 3: детали задачи.
// Переключатель периода (Сегодня/Неделя/Месяц/Всё время) влияет на все цифры времени.
const UIReports = (function () {
  let _period = 'all';    // all | today | week | month  (по умолчанию "Всё время")
  let _level = 1;         // 1 | 2 | 3
  let _projectId = null;
  let _taskId = null;
  let _projects = [];

  function _esc(s) {
    return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  // ── Время за выбранный период ──
  function _taskSecs(task) {
    if (_period === 'all') return task.totalSeconds || 0;           // всё время = кумулятив задачи
    const n = _period === 'week' ? 7 : (_period === 'month' ? 30 : 1);
    return sumDailyForTask(task.id, lastNDateKeys(n));              // период = сумма из pomo_daily
  }
  function _projectSecs(project) {
    return project.subtasks.reduce((s, t) => s + _taskSecs(t), 0);
  }

  // секунды → "8 ч 34 мин" / "45 мин" / "0 мин"
  function _fmtSecs(sec) {
    return (sec && sec >= 60) ? formatMinutes(Math.floor(sec / 60)) : '0 мин';
  }
  // отклонение со знаком: "-1 ч 26 мин" / "+30 мин" / "0 мин"
  function _fmtSigned(devSec) {
    const abs = Math.abs(devSec);
    if (abs < 60) return '0 мин';
    return (devSec < 0 ? '-' : '+') + formatMinutes(Math.floor(abs / 60));
  }
  function _periodLabel() {
    if (_period === 'today') return 'за сегодня';
    if (_period === 'week')  return 'за неделю';
    if (_period === 'month') return 'за месяц';
    return 'за всё время';
  }

  // ── Мини-график по дням недели (только при периоде "Неделя", на Уровне 1) ──
  const _WD = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  function _weekday(key) {
    const p = key.split('-');
    return _WD[new Date(+p[0], +p[1] - 1, +p[2]).getDay()];
  }
  // компактная подпись над столбиком: "2ч" / "47м" / "" (если 0)
  function _chartLabel(sec) {
    if (sec < 60) return '';
    const m = Math.floor(sec / 60);
    return m < 60 ? (m + 'м') : (Math.floor(m / 60) + 'ч');
  }
  function _weekChart() {
    const keys = lastNDateKeys(7).slice().reverse();   // старые → сегодня (сегодня справа)
    const daily = getDaily();
    const days = keys.map(function (k) {
      const obj = daily[k] || {};
      let s = 0;
      for (const id in obj) s += obj[id];
      return { key: k, secs: s };
    });
    const max = days.reduce(function (m, d) { return Math.max(m, d.secs); }, 0);
    const todayKey = lastNDateKeys(1)[0];

    const bars = days.map(function (d) {
      const h = (max > 0 && d.secs > 0) ? Math.max(4, Math.round(d.secs / max * 100)) : 0;
      const isToday = d.key === todayKey;
      const tip = _weekday(d.key) + ' · ' + (d.secs >= 60 ? formatMinutes(Math.floor(d.secs / 60)) : '0 мин');
      return '<div class="rwc-day' + (isToday ? ' is-today' : '') + '" title="' + _esc(tip) + '">' +
        '<div class="rwc-val">' + _chartLabel(d.secs) + '</div>' +
        '<div class="rwc-track"><div class="rwc-fill" style="height:' + h + '%"></div></div>' +
        '<div class="rwc-wd">' + _weekday(d.key) + '</div>' +
      '</div>';
    }).join('');

    return '<div class="reports-week-chart">' + bars + '</div>';
  }

  // Точка входа из app.js — открыть Reports на Уровне 1 (обзор проектов)
  function render(projects) {
    _projects = projects || [];
    _level = 1;
    _projectId = null;
    _taskId = null;
    _paint();
  }

  function _paint() {
    const root = document.getElementById('reports-content');
    if (!root) return;
    let html = _periodTabs();
    if (_level === 2)      html += _renderL2();
    else if (_level === 3) html += _renderL3();
    else                   html += _renderL1();
    root.innerHTML = html;
    _bind(root);
  }

  function _periodTabs() {
    const opts = [['today', 'Сегодня'], ['week', 'Неделя'], ['month', 'Месяц'], ['all', 'Всё время']];
    return '<div class="reports-period-tabs">' +
      opts.map(function (o) {
        return '<button class="reports-period-tab' + (_period === o[0] ? ' active' : '') +
               '" data-period="' + o[0] + '">' + o[1] + '</button>';
      }).join('') +
    '</div>';
  }

  // ── Уровень 1: обзор проектов (включая архивные), сортировка по времени ──
  function _renderL1() {
    const rows = _projects.map(function (p) { return { p: p, secs: _projectSecs(p) }; })
                          .sort(function (a, b) { return b.secs - a.secs; });

    // Общая сумма времени по всем проектам за выбранный период (пересчёт на каждый период)
    const grandTotal = rows.reduce(function (s, r) { return s + r.secs; }, 0);
    let html = '<div class="reports-total-head">' +
      '<span class="reports-total-label">Все проекты · ' + _periodLabel() + '</span>' +
      '<span class="reports-total-time">' + _esc(_fmtSecs(grandTotal)) + '</span>' +
    '</div>';
    if (_period === 'week') html += _weekChart();   // график по дням недели
    if (rows.length === 0) return html + '<div class="reports-empty">Нет проектов.</div>';

    html += '<div class="reports-list">';
    rows.forEach(function (r) {
      const arch = r.p.archived ? '<span class="rep-arch">архив</span>' : '';
      html += '<div class="rep-row rep-clickable" data-go-project="' + r.p.id + '">' +
        '<span class="rep-dot" style="background:' + r.p.color + '"></span>' +
        '<div class="rep-main"><span class="rep-row-name">' + _esc(r.p.name) + '</span>' + arch + '</div>' +
        '<span class="rep-row-time">' + _esc(_fmtSecs(r.secs)) + '</span>' +
        '<span class="rep-chevron">›</span>' +
      '</div>';
    });
    html += '</div>';
    return html;
  }

  // ── Уровень 2: задачи проекта ──
  function _renderL2() {
    const project = _projects.find(function (p) { return p.id === _projectId; });
    if (!project) { _level = 1; return _renderL1(); }   // проект исчез → назад на L1

    const total = _projectSecs(project);
    let html = '<button class="reports-back" data-back="1">← Назад</button>';
    html += '<div class="reports-l2-head">' +
      '<span class="rep-dot" style="background:' + project.color + '"></span>' +
      '<span class="reports-l2-name">' + _esc(project.name) + '</span>' +
      '<span class="reports-l2-time">' + _esc(_fmtSecs(total)) + '</span>' +
    '</div>';
    html += '<div class="reports-meta">' + _periodLabel() + '</div>';

    if (project.subtasks.length === 0) return html + '<div class="reports-empty">В проекте нет задач.</div>';

    html += '<div class="reports-list">';
    project.subtasks.forEach(function (t) {
      const secs = _taskSecs(t);
      const targetMin = parseInt(t.targetMinutes) || 0;
      const targetSec = targetMin * 60;
      const pct = targetSec > 0 ? Math.round(secs / targetSec * 100) : 0;
      const isDone = t.status === 'done';
      const color = targetSec > 0 ? progressColor(pct) : 'var(--text-muted)';
      const targetText = targetMin > 0 ? _esc(formatMinutes(targetMin)) : '—';
      const pctText = targetSec > 0 ? (pct + '%') : '—';
      const doneMark = isDone ? '<span class="rep-done">✓</span>' : '';
      html += '<div class="rep-row rep-clickable' + (isDone ? ' is-done' : '') + '" data-go-task="' + t.id + '">' +
        '<span class="rep-task-main">' +
          '<span class="rep-task-line"><span class="rep-row-name">' + _esc(t.name) + '</span>' + doneMark + '</span>' +
          '<span class="rep-task-sub">Факт: ' + _esc(_fmtSecs(secs)) + ' · Target: ' + targetText + '</span>' +
        '</span>' +
        '<span class="rep-row-pct" style="color:' + color + '">' + pctText + '</span>' +
        '<span class="rep-chevron">›</span>' +
      '</div>';
    });
    html += '</div>';
    return html;
  }

  // ── Уровень 3: детали задачи ──
  function _renderL3() {
    const project = _projects.find(function (p) { return p.id === _projectId; });
    if (!project) { _level = 1; return _renderL1(); }
    const task = project.subtasks.find(function (t) { return t.id === _taskId; });
    if (!task) { _level = 2; return _renderL2(); }

    const secs = _taskSecs(task);
    const targetMin = parseInt(task.targetMinutes) || 0;
    const targetSec = targetMin * 60;
    const pct = targetSec > 0 ? Math.round(secs / targetSec * 100) : 0;
    const dev = secs - targetSec;
    const color = targetSec > 0 ? progressColor(pct) : 'var(--text-muted)';
    const isDone = task.status === 'done';

    let html = '<button class="reports-back" data-back="2">← Назад</button>';
    html += '<div class="reports-l3">';
    html += '<div class="reports-l3-title">' + _esc(task.name) +
            (isDone ? ' <span class="rep-done">✓ выполнено</span>' : '') + '</div>';
    html += '<div class="reports-l3-project">' +
              '<span class="rep-dot" style="background:' + project.color + '"></span>' +
              _esc(project.name) +
            '</div>';
    html += '<div class="reports-meta">' + _periodLabel() + '</div>';
    html += '<div class="reports-l3-stats">';
    html += _statRow('Факт', _fmtSecs(secs));
    html += _statRow('Target', targetMin > 0 ? formatMinutes(targetMin) : 'не задан');
    html += _statRow('Прогресс', targetSec > 0 ? (pct + '%') : '—', targetSec > 0 ? color : null);
    if (targetSec > 0) html += _statRow('Отклонение', _fmtSigned(dev), color);
    html += '</div>';

    if (task.notes && task.notes.trim()) {
      html += '<div class="reports-l3-notes-label">Заметки</div>';
      html += '<div class="reports-l3-notes">' + _esc(task.notes) + '</div>';
    }
    html += '</div>';
    return html;
  }

  function _statRow(label, value, color) {
    return '<div class="rep-stat">' +
      '<span class="rep-stat-label">' + label + '</span>' +
      '<span class="rep-stat-val"' + (color ? ' style="color:' + color + '"' : '') + '>' + _esc(value) + '</span>' +
    '</div>';
  }

  function _bind(root) {
    root.querySelectorAll('.reports-period-tab').forEach(function (b) {
      b.addEventListener('click', function () { _period = this.dataset.period; _paint(); });
    });
    root.querySelectorAll('[data-go-project]').forEach(function (el) {
      el.addEventListener('click', function () { _projectId = this.dataset.goProject; _level = 2; _paint(); });
    });
    root.querySelectorAll('[data-go-task]').forEach(function (el) {
      el.addEventListener('click', function () { _taskId = this.dataset.goTask; _level = 3; _paint(); });
    });
    root.querySelectorAll('[data-back]').forEach(function (el) {
      el.addEventListener('click', function () { _level = parseInt(this.dataset.back); _paint(); });
    });
  }

  return {
    render: render,
  };
})();
