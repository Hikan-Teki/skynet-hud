'use strict';

/** Wires the modules together and manages overlay-level behaviour. */
(async function main() {
  const api = window.skynet;
  const info = await api.info();

  const PANELS = ['telemetry', 'threat', 'shell', 'log'];
  let alerting = false;
  let alertTimer = null;
  let dragging = false;
  let interactive = null;

  // ── module boot ──────────────────────────────────────────────────────────
  SKBoot.init();
  SKDrag.init();
  SKCore.init(info);
  SKTelemetry.init(info);
  SKThreatMap.init();
  SKTerm.init(info);
  SKActivity.init();

  api.onTelemetry((t) => SK.bus.emit('telemetry', t));

  // ── panel visibility ─────────────────────────────────────────────────────
  const visible = { ...{ telemetry: true, threat: true, shell: true, log: true }, ...SK.store.get('panels', {}) };

  function applyPanels() {
    PANELS.forEach((name) => {
      const el = SK.$(`#w-${name}`);
      if (!el) return;
      el.classList.toggle('widget--hidden', !visible[name]);
      const btn = SK.$(`.dock__btn[data-toggle="${name}"]`);
      if (btn) btn.classList.toggle('dock__btn--on', !!visible[name]);
    });
    SK.store.set('panels', visible);
  }

  function togglePanel(name, force) {
    const next = force == null ? !visible[name] : force;
    if (next === visible[name]) return;
    visible[name] = next;
    const el = SK.$(`#w-${name}`);
    if (next) {
      el.classList.remove('widget--hidden');
      // replay the materialise animation
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      SKAudio.open();
    } else {
      SKAudio.close();
    }
    applyPanels();
  }

  SK.$$('[data-close]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      togglePanel(btn.closest('.widget').dataset.widget, false);
    });
  });

  // ── dock ─────────────────────────────────────────────────────────────────
  SK.$('#dock').addEventListener('click', (e) => {
    const btn = e.target.closest('.dock__btn');
    if (!btn) return;
    if (btn.dataset.toggle) { togglePanel(btn.dataset.toggle); return; }

    switch (btn.dataset.act) {
      case 'alert': setAlert(!alerting); break;
      case 'audio': setMuted(!SKAudio.isMuted()); break;
      case 'ontop': toggleOnTop(); break;
      case 'quit': api.quit(); break;
      default: break;
    }
  });

  // ── alert state ──────────────────────────────────────────────────────────
  function setAlert(on) {
    if (on === alerting) return;
    alerting = on;
    document.body.classList.toggle('alert', on);
    SK.$('#alert-flash').classList.toggle('alert-flash--on', on);
    SK.$('.dock__btn[data-act="alert"]').classList.toggle('dock__btn--on', on);
    SK.bus.emit('alert', on);
    clearTimeout(alertTimer);
    if (on) {
      SKAudio.alarm();
      alertTimer = setTimeout(() => setAlert(false), 22000);
    }
  }
  SK.bus.on('set-alert', setAlert);

  // ── audio + window state ─────────────────────────────────────────────────
  function setMuted(muted) {
    SKAudio.setMuted(muted);
    api.setMuted(muted);
    SK.$('.dock__btn[data-act="audio"]').classList.toggle('dock__btn--on', !muted);
    if (!muted) SKAudio.humOn();
  }
  SK.bus.on('set-muted', setMuted);

  let onTop = !!(info.settings && info.settings.alwaysOnTop);
  function toggleOnTop(force) {
    onTop = force == null ? !onTop : force;
    api.setAlwaysOnTop(onTop);
    SK.$('.dock__btn[data-act="ontop"]').classList.toggle('dock__btn--on', onTop);
    SK.bus.emit('activity', { sev: 'info', text: onTop ? 'OVERLAY PINNED ABOVE ALL WINDOWS' : 'overlay returned to desktop layer' });
  }
  SK.bus.on('toggle-ontop', () => toggleOnTop());

  SK.bus.on('panels', (mode) => {
    if (mode === 'all') PANELS.forEach((p) => togglePanel(p, true));
    else if (mode === 'none') PANELS.forEach((p) => togglePanel(p, false));
    else if (mode === 'reset') { SKDrag.reset(); PANELS.forEach((p) => togglePanel(p, true)); }
  });
  SK.bus.on('reboot', () => SKBoot.run(info));

  // ── click-through hit testing ────────────────────────────────────────────
  // The overlay covers the whole desktop, so anything that is not a widget has
  // to pass its clicks through to whatever is underneath.
  function setInteractive(v) {
    if (v === interactive) return;
    interactive = v;
    api.setInteractive(v);
  }

  SK.bus.on('dragging', (v) => { dragging = v; if (v) setInteractive(true); });

  window.addEventListener('mousemove', (e) => {
    if (dragging) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    setInteractive(!!(el && el.closest('.hit')));
  }, { passive: true });

  window.addEventListener('blur', () => { if (!dragging) setInteractive(false); });

  // ── keyboard ─────────────────────────────────────────────────────────────
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (document.activeElement === SK.$('#term-input')) SK.$('#term-input').blur();
      else api.hide();
    }
  });

  // First gesture unlocks WebAudio (Chromium autoplay policy).
  const unlock = () => {
    SKAudio.unlock();
    if (!SKAudio.isMuted()) SKAudio.humOn();
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('pointerdown', unlock);

  // ── main-process events ──────────────────────────────────────────────────
  api.onPanels((mode) => SK.bus.emit('panels', mode));
  api.onReboot(() => SKBoot.run(info));
  api.onAlert(() => setAlert(true));
  api.onMuted((muted) => setMuted(muted));
  api.onShown(() => SKDrag.applyLayout());
  api.onDisplayChanged(() => setTimeout(() => SKDrag.applyLayout(), 60));

  // ── go ───────────────────────────────────────────────────────────────────
  applyPanels();
  SKAudio.setMuted(!!(info.settings && info.settings.muted));
  toggleOnTop(onTop);

  SK.bus.on('boot-complete', () => {
    SK.$$('.widget').forEach((el, i) => {
      el.style.animationDelay = `${i * 110}ms`;
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
    });
    SKActivity.push('info', `OPERATOR ${info.user.toUpperCase()} ACKNOWLEDGED`);
  });

  SKBoot.run(info);
})();
