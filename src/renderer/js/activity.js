'use strict';

/** Activity log: real threshold events from telemetry + machine chatter. */
const SKActivity = (() => {
  const MAX = 60;
  let list = null;
  let last = {};
  let lastProcs = null;

  const CHATTER = [
    'heuristic model checkpoint written',
    'defense grid keepalive acknowledged',
    'orbital array telemetry nominal',
    'pattern library reindexed',
    'threat weights recalculated',
    'human behaviour model updated',
    'subroutine T-800/logic verified',
    'archive integrity check passed',
    'sensor drift compensated',
    'listening post rotation complete',
  ];

  function push(sev, text) {
    if (!list) return;
    const li = document.createElement('li');
    li.className = `sev--${sev}`;
    li.innerHTML = `<time>${SK.hhmmss()}</time><b></b>`;
    li.querySelector('b').textContent = text;
    list.appendChild(li);
    while (list.children.length > MAX) list.firstElementChild.remove();
    if (sev === 'crit') SKAudio.blip();
  }

  /** Only fire an event once per cool-down window so the log stays readable. */
  function throttled(key, ms, fn) {
    const now = Date.now();
    if (last[key] && now - last[key] < ms) return;
    last[key] = now;
    fn();
  }

  function init() {
    list = SK.$('#log-list');

    SK.bus.on('activity', ({ sev = 'info', text }) => push(sev, text));

    SK.bus.on('telemetry', (t) => {
      if (t.cpu > 88) throttled('cpu', 20000, () => push('warn', `CPU SATURATION ${t.cpu.toFixed(0)}% — THROTTLING ANALYSIS`));
      if (t.mem.pct > 88) throttled('mem', 30000, () => push('warn', `MEMORY PRESSURE ${t.mem.pct.toFixed(0)}%`));
      const peak = Math.max(t.net.rxRate, t.net.txRate);
      if (peak > 5 * 1024 * 1024) throttled('net', 15000, () => push('info', `NETWORK BURST ${SK.rate(peak)} — INSPECTING`));
      (t.disks || []).forEach((d) => {
        if (d.pct > 92) throttled(`disk${d.id}`, 120000, () => push('crit', `VOLUME ${d.id}: ${d.pct.toFixed(0)}% FULL`));
      });
      if (lastProcs !== null && Math.abs(t.procs - lastProcs) >= 12) {
        throttled('procs', 12000, () => push('info', `PROCESS TABLE SHIFT ${lastProcs} → ${t.procs}`));
      }
      lastProcs = t.procs;
    });

    SK.bus.on('alert', (on) => push(on ? 'crit' : 'info', on ? 'RED ALERT — ALL SYSTEMS TO COMBAT READINESS' : 'alert state cleared'));

    setInterval(() => push('info', SK.pick(CHATTER)), 11000);

    push('info', 'SKYNET ONLINE — LOGGING STARTED');
  }

  return { init, push };
})();
