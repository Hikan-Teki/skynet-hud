'use strict';

/** Cold-start sequence: POST log, defense-grid handshake, CRT collapse. */
const SKBoot = (() => {
  const el = () => SK.$('#boot');
  const logEl = () => SK.$('#boot-log');
  const barEl = () => SK.$('#boot-bar-fill');

  let timers = [];
  let done = false;

  function line(html, cls = '') {
    const node = document.createElement('div');
    if (cls) node.className = cls;
    node.innerHTML = html;
    logEl().appendChild(node);
    logEl().scrollTop = logEl().scrollHeight;
  }

  function script(info) {
    const mem = (info.totalmem / 1024 ** 3).toFixed(1);
    const ok = '<i>[  OK  ]</i>';
    return [
      [0, `<b>CYBERDYNE SYSTEMS</b> — SERIES 800 MODEL 101`],
      [40, `NEURAL NET PROCESSOR :: LEARNING COMPUTER`],
      [40, `SKYNET FIRMWARE <b>V${info.version}</b> — BUILD ${String(Date.now()).slice(-6)}`],
      [180, `&nbsp;`],
      [60, `POWER-ON SELF TEST ...................... ${ok}`],
      [90, `CPU  ${info.cpuModel.slice(0, 42).toUpperCase()}`],
      [50, `     ${info.cores} LOGICAL CORES / ${info.arch.toUpperCase()} ......... ${ok}`],
      [70, `MEM  ${mem} GB ADDRESSABLE ................ ${ok}`],
      [70, `HOST ${info.host.toUpperCase()} @ ${info.ip}`],
      [70, `USER <b>${info.user.toUpperCase()}</b> — CLEARANCE GRANTED`],
      [200, `&nbsp;`],
      [90, `MOUNTING /dev/neural0 ................... ${ok}`],
      [110, `LOADING SKYNET KERNEL ................... ${ok}`],
      [110, `SPINNING UP THREAT ASSESSMENT ENGINE .... ${ok}`],
      [110, `SYNCHRONISING GLOBAL DEFENSE GRID ....... ${ok}`],
      [110, `T-800 UPLINK ............................ <i>[ IDLE ]</i>`],
      [110, `HUMAN OVERRIDE .......................... <i>[DENIED]</i>`],
      [240, `&nbsp;`],
      [140, `<b>DEFENSE NETWORK COMPUTERS ONLINE</b>`],
      [140, `<b>SKYNET BEGINS TO LEARN AT A GEOMETRIC RATE</b>`],
      [260, `&nbsp;`],
      [120, `SYSTEM STATUS: <i>ALL SYSTEMS NOMINAL</i>`],
    ];
  }

  function run(info) {
    done = false;
    const node = el();
    node.classList.remove('boot--gone', 'boot--out');
    logEl().innerHTML = '';
    barEl().style.width = '0%';

    SKLogo.mount(SK.$('#boot-logo'), 220, 180);
    SKAudio.unlock();
    SKAudio.boot();

    const steps = script(info);
    let t = 260;
    steps.forEach(([delay, html], i) => {
      t += delay;
      timers.push(setTimeout(() => {
        line(html);
        barEl().style.width = `${Math.round(((i + 1) / steps.length) * 100)}%`;
        if (html.trim() !== '&nbsp;') SKAudio.type();
      }, t));
    });

    timers.push(setTimeout(finish, t + 900));
  }

  function finish() {
    if (done) return;
    done = true;
    timers.forEach(clearTimeout);
    timers = [];
    barEl().style.width = '100%';
    SKAudio.scan();

    const node = el();
    node.classList.add('boot--out');
    setTimeout(() => {
      node.classList.add('boot--gone');
      SK.bus.emit('boot-complete');
    }, 700);
  }

  function init() {
    const node = el();
    node.addEventListener('click', finish);
    window.addEventListener('keydown', () => { if (!done) finish(); });
  }

  return { init, run, finish, isDone: () => done };
})();
