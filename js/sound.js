// Два генерируемых звука через Web Audio API (сессия 27), без внешних файлов.
// ЗВУК 1 "target достигнут": серия коротких писков beep-beep-beep, 10 с, громкость нарастает.
// ЗВУК 2 "пора отдохнуть": мягкий протяжный низкий тон, 10 с, громкость нарастает.
// Звуки НЕ накладываются: новый сигнал глушит предыдущий (_stopActive).
const Sound = (function () {
  let _enabled = true;
  let _ctx = null;
  let _active = null;   // { master, oscs: [...] } — текущий проигрываемый звук

  function _ensureCtx() {
    if (!_ctx) {
      try { _ctx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) {}
    }
    return _ctx;
  }

  // Разблокировка аудио при первом взаимодействии пользователя
  ['click', 'keydown'].forEach(function (ev) {
    document.addEventListener(ev, function () {
      const ctx = _ensureCtx();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(function () {});
    }, { capture: true });
  });

  // Заглушить текущий звук (быстрый fade-out), чтобы не накладывался на новый
  function _stopActive() {
    if (!_active || !_ctx) { _active = null; return; }
    const now = _ctx.currentTime;
    try {
      const g = _active.master.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(0, now + 0.06);
    } catch (e) {}
    _active.oscs.forEach(function (o) { try { o.stop(now + 0.08); } catch (e) {} });
    _active = null;
  }

  // ── ЗВУК 1: beep-beep-beep, 10 с, нарастание громкости (square, средне-высокий) ──
  function _scheduleBeeps(ctx, master, oscs) {
    const now = ctx.currentTime;
    const dur = 10;
    // мастер-огибающая: тихо → громко на протяжении звука + короткий fade-out в конце
    master.gain.setValueAtTime(0.02, now);
    master.gain.exponentialRampToValueAtTime(0.85, now + dur - 0.2);
    master.gain.linearRampToValueAtTime(0.0001, now + dur);

    const beepEvery = 0.45;
    const beepDur = 0.12;
    const freq = 880;   // A5 — бодрый средне-высокий
    for (let t = 0; t < dur - beepDur; t += beepEvery) {
      const start = now + t;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.5, start + 0.012);   // быстрая атака
      g.gain.exponentialRampToValueAtTime(0.0001, start + beepDur); // спад → "писк"
      osc.connect(g);
      g.connect(master);
      osc.start(start);
      osc.stop(start + beepDur + 0.03);
      oscs.push(osc);
    }
  }

  // ── ЗВУК 2: мягкий протяжный тон, 10 с, нарастание громкости (sine, низкий, спокойный) ──
  function _scheduleTone(ctx, master, oscs) {
    const now = ctx.currentTime;
    const dur = 10;
    master.gain.setValueAtTime(0.01, now);
    master.gain.exponentialRampToValueAtTime(0.5, now + dur - 0.3);
    master.gain.linearRampToValueAtTime(0.0001, now + dur);  // мягкий fade-out

    // Низкий тёплый аккорд (ниже, чем биперы) — две синусоиды
    [{ f: 196.0, v: 0.6 }, { f: 261.6, v: 0.3 }].forEach(function (t) {  // G3 + C4
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = t.f;
      g.gain.value = t.v;
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.1);
      oscs.push(osc);
    });
  }

  function _playWith(scheduleFn) {
    const ctx = _ensureCtx();
    if (!ctx) return;
    const run = function () {
      _stopActive();                       // не накладываем на предыдущий
      const master = ctx.createGain();
      master.connect(ctx.destination);
      const oscs = [];
      scheduleFn(ctx, master, oscs);
      _active = { master: master, oscs: oscs };
    };
    if (ctx.state === 'suspended') ctx.resume().then(run).catch(function () {});
    else run();
  }

  return {
    setEnabled(v)       { _enabled = !!v; },
    // Основные сигналы (учитывают переключатель Sound)
    playTargetReached() { if (_enabled) _playWith(_scheduleBeeps); },  // target задачи достигнут
    playRestDue()       { if (_enabled) _playWith(_scheduleTone); },   // пора отдохнуть
    playBreakEnd()      { if (_enabled) _playWith(_scheduleBeeps); },  // конец перерыва — alert
    playTaskDone()      { if (_enabled) _playWith(_scheduleTone); },   // ✓ задача выполнена
    // Тест-кнопки (играют всегда, игнорируя переключатель)
    previewTarget()     { _playWith(_scheduleBeeps); },
    previewRest()       { _playWith(_scheduleTone); },
  };
})();
