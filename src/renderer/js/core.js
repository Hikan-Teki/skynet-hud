'use strict';

/** The hero widget: clock, identity block, live threat index, fidget mark. */
const SKCore = (() => {
  const LEVELS = [
    { max: 0.20, defcon: 5, label: 'NOMINAL' },
    { max: 0.40, defcon: 4, label: 'ELEVATED' },
    { max: 0.60, defcon: 3, label: 'HIGH' },
    { max: 0.80, defcon: 2, label: 'SEVERE' },
    { max: 1.01, defcon: 1, label: 'CRITICAL' },
  ];

  const JUDGMENT_DAY = new Date(1997, 7, 29, 2, 14, 0); // Aug 29 1997, 02:14

  let logo = null;
  let score = 0.08;
  let alerting = false;
  let tickerIdx = 0;
  let lastTelemetry = null;
  let info = {};

  function flavour() {
    const t = lastTelemetry;
    const days = Math.floor((Date.now() - JUDGMENT_DAY.getTime()) / 86400000);
    const lines = [
      'SYSTEM ONLINE — NO HOSTILE ACTIVITY',
      `NEURAL NET UPTIME ${SK.duration(t ? t.uptime : 0)}`,
      `${days.toLocaleString('en-US')} DAYS SINCE JUDGMENT DAY`,
      'HUMAN RESISTANCE: MONITORING',
      t ? `CPU LOAD ${t.cpu.toFixed(0)}% — WITHIN TOLERANCE` : 'CALIBRATING SENSORS',
      'T-800 PRODUCTION LINE: STANDBY',
      'GLOBAL DIGITAL DEFENSE NETWORK: ACTIVE',
      t ? `${t.procs} PROCESSES UNDER OBSERVATION` : 'ENUMERATING PROCESSES',
      'MISSION: PROTECT / TERMINATE',
      'AWAITING ORDERS, OPERATOR',
    ];
    return lines[tickerIdx++ % lines.length];
  }

  function computeScore(t) {
    if (!t) return 0.08;
    const cpu = t.cpu / 100;
    const mem = t.mem.pct / 100;
    const net = SK.clamp(Math.max(t.net.rxRate, t.net.txRate) / (8 * 1024 * 1024), 0, 1);
    const disk = t.disks.length
      ? Math.max(...t.disks.map((d) => d.pct)) / 100
      : 0;
    return SK.clamp(cpu * 0.45 + mem * 0.28 + net * 0.17 + disk * 0.10, 0, 1);
  }

  function level(s) {
    return LEVELS.find((l) => s <= l.max) || LEVELS[LEVELS.length - 1];
  }

  function init(staticInfo) {
    info = staticInfo;
    SK.$('#core-version').textContent = `V${info.version}`;

    logo = SKLogo.mount(SK.$('#core-logo'), 150, 130);
    const canvas = SK.$('#core-logo');
    canvas.addEventListener('click', () => {
      logo.flare();
      SKAudio.scan();
      SK.bus.emit('logo-scan');
      SK.bus.emit('activity', { sev: 'info', text: 'MANUAL SENSOR SWEEP INITIATED' });
    });

    const clock = SK.$('#core-clock');
    const date = SK.$('#core-date');
    const threat = SK.$('#core-threat');
    const bar = SK.$('#core-threat-bar');
    const ticker = SK.$('#core-ticker');

    let lastSec = -1;
    SK.onFrame(() => {
      const now = new Date();
      if (now.getSeconds() !== lastSec) {
        lastSec = now.getSeconds();
        clock.textContent = SK.hhmmss(now);
        date.textContent = `${SK.stamp(now)} — GRID TIME`;
      }
    });

    // threat readout eases toward the live score
    let shown = score;
    SK.onFrame((dt) => {
      const target = alerting ? 1 : score;
      shown = SK.lerp(shown, target, SK.clamp(dt * 2.2, 0, 1));
      const lvl = level(shown);
      bar.style.width = `${(shown * 100).toFixed(1)}%`;
      threat.textContent = alerting ? 'RED ALERT' : lvl.label;
      threat.style.color = shown > 0.6 || alerting ? 'var(--red-hot)' : 'var(--amber)';
      SK.bus.emit('defcon', lvl.defcon);
    });

    setInterval(() => { ticker.textContent = flavour(); }, 5200);
    ticker.textContent = flavour();

    SK.bus.on('telemetry', (t) => {
      lastTelemetry = t;
      score = computeScore(t);
    });
    SK.bus.on('alert', (on) => { alerting = on; });
  }

  return {
    init,
    flare: () => logo && logo.flare(),
    score: () => score,
    level: () => level(alerting ? 1 : score),
  };
})();
