const KEYS = {
  SETTINGS: 'pomo_settings',
  PROJECTS: 'pomo_projects',
  ACTIVE:   'pomo_active',
  HISTORY:  'pomo_history',
  DAILY:    'pomo_daily',   // { "YYYY-MM-DD": { taskId: seconds } }
  REST:     'pomo_rest',    // индикатор отдыха: { remaining, firedZero } (сессия 17)
};

const DEFAULT_SETTINGS = {
  workDuration: 25,
  shortBreak: 5,
  longBreak: 15,
  soundEnabled: true,
};

function getSettings() {
  try { return Object.assign({}, DEFAULT_SETTINGS, JSON.parse(localStorage.getItem(KEYS.SETTINGS))); }
  catch { return Object.assign({}, DEFAULT_SETTINGS); }
}
function saveSettings(s) { localStorage.setItem(KEYS.SETTINGS, JSON.stringify(s)); }

function getProjects() {
  try { return JSON.parse(localStorage.getItem(KEYS.PROJECTS)) || []; }
  catch { return []; }
}
function saveProjects(p) { localStorage.setItem(KEYS.PROJECTS, JSON.stringify(p)); }

function getActive() {
  try { return JSON.parse(localStorage.getItem(KEYS.ACTIVE)); }
  catch { return null; }
}
function saveActive(a) { localStorage.setItem(KEYS.ACTIVE, JSON.stringify(a)); }
function clearActive() { localStorage.removeItem(KEYS.ACTIVE); }

function getHistory() {
  try { return JSON.parse(localStorage.getItem(KEYS.HISTORY)) || []; }
  catch { return []; }
}
function addHistoryEntry(entry) {
  const h = getHistory();
  h.push(entry);
  if (h.length > 1000) h.splice(0, h.length - 1000);
  localStorage.setItem(KEYS.HISTORY, JSON.stringify(h));
}
function clearAllData() {
  Object.values(KEYS).forEach(k => localStorage.removeItem(k));
}

// ── Daily fact accrual (per day, per task) ──
function _todayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function getDaily() {
  try { return JSON.parse(localStorage.getItem(KEYS.DAILY)) || {}; }
  catch { return {}; }
}
function saveDaily(d) { localStorage.setItem(KEYS.DAILY, JSON.stringify(d)); }
function addDailySeconds(taskId, seconds) {
  if (!taskId || !seconds) return;
  const d = getDaily();
  const day = _todayKey();
  if (!d[day]) d[day] = {};
  d[day][taskId] = (d[day][taskId] || 0) + seconds;
  saveDaily(d);
}
// сумма секунд за период (массив YYYY-MM-DD) для задачи
function sumDailyForTask(taskId, dateKeys) {
  const d = getDaily();
  let s = 0;
  dateKeys.forEach(k => {
    if (d[k] && d[k][taskId]) s += d[k][taskId];
  });
  return s;
}
// массив последних N дат включая сегодня (YYYY-MM-DD)
function lastNDateKeys(n) {
  const arr = [];
  const base = new Date();
  for (let i = 0; i < n; i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i);
    arr.push(d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0'));
  }
  return arr;
}
