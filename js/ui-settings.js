const UISettings = (function () {
  let _onSettingsChange = null;
  let _onExportMd  = null;
  let _onExportCsv = null;
  let _onExportJson = null;
  let _onImportJson = null;

  function _buildSelect(id, options, value) {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.innerHTML = options.map(o =>
      '<option value="' + o + '"' + (o === value ? ' selected' : '') + '>' + o + ' min</option>'
    ).join('');
  }

  function renderSettings(settings) {
    const workOpts = [];
    for (let i = 10; i <= 60; i += 5) workOpts.push(i);
    _buildSelect('sel-work', workOpts, settings.workDuration);

    _buildSelect('sel-short', [1, 3, 5, 7], settings.shortBreak);

    const longOpts = [];
    for (let i = 10; i <= 30; i += 5) longOpts.push(i);
    _buildSelect('sel-long', longOpts, settings.longBreak);

    const chk = document.getElementById('chk-sound-enabled');
    if (chk) chk.checked = settings.soundEnabled !== false;
  }

  function _init() {
    document.getElementById('tab-settings').addEventListener('click', function () {
      this.classList.add('active');
    });

    // Save settings
    document.getElementById('btn-save-settings').addEventListener('click', function () {
      const s = {
        workDuration: parseInt(document.getElementById('sel-work').value),
        shortBreak:   parseInt(document.getElementById('sel-short').value),
        longBreak:    parseInt(document.getElementById('sel-long').value),
        soundEnabled: document.getElementById('chk-sound-enabled').checked,
      };
      Sound.setEnabled(s.soundEnabled);
      if (_onSettingsChange) _onSettingsChange(s);
      _flash(this, 'Saved!');
    });

    // Sound toggle — live update
    document.getElementById('chk-sound-enabled').addEventListener('change', function () {
      Sound.setEnabled(this.checked);
    });

    // Тест звуков (играют всегда, независимо от переключателя Sound)
    const btnPrevTarget = document.getElementById('btn-preview-target');
    if (btnPrevTarget) btnPrevTarget.addEventListener('click', function () { Sound.previewTarget(); });
    const btnPrevRest = document.getElementById('btn-preview-rest');
    if (btnPrevRest) btnPrevRest.addEventListener('click', function () { Sound.previewRest(); });

    // Clear all data
    document.getElementById('btn-clear-data').addEventListener('click', function () {
      if (confirm('Delete ALL data? This cannot be undone.')) {
        clearAllData();
        location.reload();
      }
    });

    // Export buttons
    document.getElementById('btn-export-md').addEventListener('click', function () {
      if (_onExportMd) _onExportMd();
    });
    document.getElementById('btn-export-csv').addEventListener('click', function () {
      if (_onExportCsv) _onExportCsv();
    });
    document.getElementById('btn-export-json').addEventListener('click', function () {
      if (_onExportJson) _onExportJson();
    });

    // Import
    document.getElementById('btn-import-json').addEventListener('click', function () {
      document.getElementById('input-import-file').click();
    });
    document.getElementById('input-import-file').addEventListener('change', function (e) {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function (ev) {
        if (_onImportJson) _onImportJson(ev.target.result);
        e.target.value = '';
      };
      reader.readAsText(file);
    });
  }

  function _flash(btn, text) {
    const orig = btn.textContent;
    btn.textContent = text;
    setTimeout(() => { btn.textContent = orig; }, 1400);
  }

  return {
    init: _init,
    render: renderSettings,
    onSettingsChange(cb) { _onSettingsChange = cb; },
    onExportMd(cb)   { _onExportMd   = cb; },
    onExportCsv(cb)  { _onExportCsv  = cb; },
    onExportJson(cb) { _onExportJson = cb; },
    onImportJson(cb) { _onImportJson = cb; },
  };
})();
