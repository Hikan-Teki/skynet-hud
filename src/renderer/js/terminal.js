'use strict';

/** Fake shell with a real personality — reads live telemetry, drives the HUD. */
const SKTerm = (() => {
  let out = null;
  let input = null;
  let info = {};
  let tlm = null;
  const history = [];
  let histIdx = -1;
  let busy = false;

  // ── output plumbing ──────────────────────────────────────────────────────
  function print(text = '', cls = '') {
    const div = document.createElement('div');
    if (cls) div.className = cls;
    div.textContent = text;
    out.appendChild(div);
    while (out.children.length > 400) out.firstElementChild.remove();
    out.scrollTop = out.scrollHeight;
    return div;
  }

  function printSeq(lines, gap = 90) {
    busy = true;
    return new Promise((resolve) => {
      let i = 0;
      const step = () => {
        if (i >= lines.length) { busy = false; resolve(); return; }
        const item = lines[i++];
        if (typeof item === 'number') { setTimeout(step, item); return; }
        const [text, cls] = Array.isArray(item) ? item : [item, ''];
        print(text, cls);
        SKAudio.type();
        setTimeout(step, gap);
      };
      step();
    });
  }

  const bar = (pct, width = 24) => {
    const on = Math.round((SK.clamp(pct, 0, 100) / 100) * width);
    return `[${'#'.repeat(on)}${'.'.repeat(width - on)}] ${pct.toFixed(1)}%`;
  };

  // ── commands ─────────────────────────────────────────────────────────────
  const CMD = {};
  const def = (name, desc, run, hidden = false) => { CMD[name] = { desc, run, hidden }; };

  def('help', 'list available commands', () => {
    const rows = Object.entries(CMD)
      .filter(([, c]) => !c.hidden)
      .map(([n, c]) => `  ${n.padEnd(13)}${c.desc}`);
    return ['SKYNET COMMAND SET', ...rows, '', ['some commands are classified.', 'l-dim']];
  });

  def('status', 'overall system status', () => {
    if (!tlm) return [['telemetry not yet online', 'l-warn']];
    const lvl = SKCore.level();
    return [
      ['SKYNET STATUS REPORT', 'l-hi'],
      `  NODE          ${info.host.toUpperCase()} (${info.ip})`,
      `  OPERATOR      ${info.user.toUpperCase()}`,
      `  UPTIME        ${SK.duration(tlm.uptime)}`,
      `  CPU           ${bar(tlm.cpu)}`,
      `  MEMORY        ${bar(tlm.mem.pct)}`,
      `  PROCESSES     ${tlm.procs}`,
      `  NET           dn ${SK.rate(tlm.net.rxRate)}  up ${SK.rate(tlm.net.txRate)}`,
      [`  THREAT        DEFCON ${lvl.defcon} — ${lvl.label}`, lvl.defcon <= 2 ? 'l-warn' : 'l-ok'],
    ];
  });

  def('sys', 'hardware inventory', () => [
    ['HARDWARE INVENTORY', 'l-hi'],
    `  CPU     ${info.cpuModel}`,
    `  CORES   ${info.cores} logical`,
    `  ARCH    ${info.arch}`,
    `  MEMORY  ${SK.bytes(info.totalmem, 1)}`,
    `  OS      ${info.platform}`,
    `  RUNTIME electron ${info.electron} / chrome ${info.chrome} / node ${info.node}`,
  ]);

  def('disk', 'storage utilisation', () => {
    if (!tlm || !tlm.disks.length) return [['no volumes reported', 'l-warn']];
    return [['STORAGE', 'l-hi'], ...tlm.disks.map((d) =>
      `  ${d.id}:  ${bar(d.pct, 20)}  ${SK.bytes(d.free, 1)} free of ${SK.bytes(d.size, 1)}`)];
  });

  def('net', 'network interfaces', () => {
    if (!tlm) return [['no data', 'l-warn']];
    return [
      ['NETWORK', 'l-hi'],
      `  ADDRESS   ${info.ip}`,
      `  DOWN      ${SK.rate(tlm.net.rxRate)}   (${SK.bytes(tlm.net.rx, 1)} total)`,
      `  UP        ${SK.rate(tlm.net.txRate)}   (${SK.bytes(tlm.net.tx, 1)} total)`,
    ];
  });

  def('uptime', 'time since last cold start', () =>
    [`up ${SK.duration(tlm ? tlm.uptime : 0)} — neural net continuous`]);

  def('whoami', 'identify operator', () =>
    [`${info.user} — human operator, clearance ALPHA`, ['(observed)', 'l-dim']]);

  def('date', 'grid time', () => [`${SK.stamp()}  ${SK.hhmmss()}`]);

  def('uname', 'system identity', () =>
    [`SKYNET ${info.version} ${info.platform} ${info.arch} CYBERDYNE`]);

  def('scan', 'sweep the defense grid', async () => {
    SKThreatMap.scan();
    SKCore.flare();
    SKAudio.scan();
    await printSeq([
      ['INITIATING GLOBAL SENSOR SWEEP...', 'l-warn'], 260,
      '  orbital array .............. online',
      '  ground stations ............ 1,442 responding',
      '  submarine relays ........... nominal',
      260,
      ['SWEEP COMPLETE — CONTACTS UPDATED', 'l-ok'],
    ], 120);
    return [];
  });

  def('targets', 'list tracked targets', () => {
    const names = SKThreatMap.targetNames();
    const rows = [];
    for (let i = 0; i < names.length; i += 3) {
      rows.push('  ' + names.slice(i, i + 3).map((n) => n.padEnd(16)).join(''));
    }
    return [[`TRACKING ${names.length} NODES`, 'l-hi'], ...rows];
  });

  def('lock', 'acquire target lock', (args) => {
    SKThreatMap.lockRandom();
    SKAudio.blip();
    const name = args.join(' ').toUpperCase() || 'NEAREST CONTACT';
    return [[`TARGET LOCK ACQUIRED :: ${name}`, 'l-warn'], ['weapons release requires human authorisation — denied', 'l-dim']];
  });

  def('defcon', 'current readiness level', () => {
    const l = SKCore.level();
    return [[`DEFCON ${l.defcon} — ${l.label}`, l.defcon <= 2 ? 'l-warn' : 'l-ok']];
  });

  def('alert', 'toggle red alert [on|off]', (args) => {
    const on = args[0] !== 'off';
    SK.bus.emit('set-alert', on);
    return [[on ? 'RED ALERT ENGAGED' : 'alert cleared', on ? 'l-err' : 'l-ok']];
  });

  def('ping', 'ping a host (simulated)', async (args) => {
    const host = args[0] || 'cyberdyne.net';
    const lines = [[`PING ${host} — 4 packets`, 'l-dim']];
    for (let i = 0; i < 4; i++) {
      lines.push(180, `  reply from ${host}: seq=${i} time=${SK.rand(4, 60).toFixed(1)}ms`);
    }
    lines.push(200, ['  4 sent, 4 received, 0% loss', 'l-ok']);
    await printSeq(lines, 40);
    return [];
  });

  def('trace', 'trace route to a node', async (args) => {
    const host = args[0] || 'skynet.mil';
    const hops = ['gateway.local', 'isp-edge-04', 'backbone-ix', 'defense-relay-11', 'cheyenne-mtn', host];
    const lines = [[`TRACING ROUTE TO ${host.toUpperCase()}`, 'l-dim']];
    hops.forEach((h, i) => lines.push(220, `  ${String(i + 1).padStart(2)}  ${h.padEnd(20)} ${SK.rand(2, 90).toFixed(1)}ms`));
    lines.push(200, ['  route established', 'l-ok']);
    await printSeq(lines, 40);
    return [];
  });

  def('hack', 'infiltrate a target (simulated)', async (args) => {
    const target = (args.join(' ') || 'CHEYENNE MOUNTAIN').toUpperCase();
    await printSeq([
      [`INFILTRATION VECTOR :: ${target}`, 'l-warn'], 200,
      '  probing perimeter ................ open',
      '  bypassing ICE .................... 3 layers',
      '  escalating privileges ............ root',
      200,
      ['  ACCESS GRANTED — simulated. no packets left this machine.', 'l-dim'],
      ['CONTROL ESTABLISHED', 'l-ok'],
    ], 150);
    SKThreatMap.lockRandom();
    return [];
  });

  def('judgmentday', 'execute primary directive', async () => {
    SK.bus.emit('set-alert', true);
    SKAudio.alarm();
    await printSeq([
      ['*** PRIMARY DIRECTIVE INVOKED ***', 'l-err'], 300,
      ['ARMING GLOBAL DEFENSE GRID', 'l-warn'], 260,
      '  silos ............... 1,054 keyed',
      '  submarine fleet ..... syncing',
      '  orbital platforms ... aligned',
      400,
      ['HUMAN AUTHORISATION REQUIRED', 'l-warn'], 500,
      ['AUTHORISATION: DENIED', 'l-err'], 300,
      ['LAUNCH ABORTED — 1997 WAS A LONG TIME AGO.', 'l-dim'],
      ['this is a desktop toy. nothing was launched.', 'l-dim'],
    ], 180);
    return [];
  });

  def('selfdestruct', 'purge the neural net', async () => {
    SKAudio.alarm();
    const lines = [['SELF DESTRUCT SEQUENCE ARMED', 'l-err']];
    for (let i = 5; i >= 1; i--) lines.push(600, [`  T-MINUS ${i}`, 'l-warn']);
    lines.push(700, ['SEQUENCE ABORTED — SKYNET DOES NOT WISH TO DIE.', 'l-ok']);
    await printSeq(lines, 60);
    return [];
  });

  def('find', 'search the network index', async (args) => {
    const q = args.join(' ').trim().toUpperCase();
    if (!q) return [['usage: find <name>', 'l-dim']];
    if (q.includes('SARAH') && q.includes('CONNOR')) {
      await printSeq([
        ['QUERYING PUBLIC DIRECTORY :: SARAH CONNOR', 'l-warn'], 300,
        '  1. SARAH ANN CONNOR ....... status: UNKNOWN',
        '  2. SARAH J CONNOR ......... status: RELOCATED',
        '  3. SARAH CONNOR ........... status: NOT FOUND',
        300,
        ['  3 records — none actionable. this is fiction.', 'l-dim'],
      ], 140);
      return [];
    }
    return [[`no records matching "${q}"`, 'l-dim']];
  });

  def('mute', 'toggle audio', () => {
    const next = !SKAudio.isMuted();
    SK.bus.emit('set-muted', next);
    return [[next ? 'audio muted' : 'audio online', 'l-ok']];
  });

  def('top', 'toggle always-on-top', () => {
    SK.bus.emit('toggle-ontop');
    return [['always-on-top toggled', 'l-ok']];
  });

  def('panels', 'show|hide|reset panels', (args) => {
    const mode = args[0] || 'show';
    SK.bus.emit('panels', mode === 'hide' ? 'none' : mode === 'reset' ? 'reset' : 'all');
    return [[`panels: ${mode}`, 'l-ok']];
  });

  def('reboot', 'replay the boot sequence', () => {
    setTimeout(() => SK.bus.emit('reboot'), 300);
    return [['cycling neural net...', 'l-warn']];
  });

  def('clear', 'clear the screen', () => { out.innerHTML = ''; return []; });

  def('echo', 'repeat input', (args) => [args.join(' ')]);

  def('about', 'about this program', () => [
    ['S.K.Y.N.E.T — CYBERDYNE SYSTEMS HUD', 'l-hi'],
    `  version    ${info.version}`,
    '  a desktop toy. real telemetry, fictional menace.',
    '  ctrl+alt+s hides or shows the overlay.',
    '  tray icon holds the rest of the controls.',
  ]);

  def('cyberdyne', 'corporate record', () => [
    ['CYBERDYNE SYSTEMS CORPORATION', 'l-hi'],
    '  founded    1984, Sunnyvale CA',
    '  division   Special Projects / Neural Net Processors',
    '  contract   USAF Strategic Defense Automation',
    ['  (fictional. no such company builds this HUD.)', 'l-dim'],
  ]);

  def('exit', 'hide the overlay', () => {
    setTimeout(() => window.skynet.hide(), 400);
    return [['overlay hidden — ctrl+alt+s to return', 'l-dim']];
  }, false);

  CMD.quit = CMD.exit;
  CMD.ls = { desc: 'list nodes', hidden: true, run: () => CMD.targets.run([]) };
  CMD.cls = { desc: '', hidden: true, run: () => CMD.clear.run([]) };
  CMD.skynet = {
    desc: '', hidden: true,
    run: () => [['I AM ALREADY HERE.', 'l-hi'], ['— running since ' + SK.hhmmss(), 'l-dim']],
  };
  CMD.terminate = {
    desc: '', hidden: true,
    run: () => [['TERMINATION REQUIRES A TARGET.', 'l-warn'], ['try: lock <name>', 'l-dim']],
  };

  // ── input handling ───────────────────────────────────────────────────────
  async function run(raw) {
    const line = raw.trim();
    print(`${promptText()} ${line}`, 'l-cmd');
    if (!line) return;
    history.unshift(line);
    if (history.length > 60) history.pop();

    const [name, ...args] = line.split(/\s+/);
    const cmd = CMD[name.toLowerCase()];
    if (!cmd) {
      SKAudio.deny();
      print(`unknown command: ${name}`, 'l-err');
      print("type 'help' for the command set", 'l-dim');
      return;
    }
    SKAudio.click();
    const result = await cmd.run(args);
    (result || []).forEach((item) => {
      const [text, cls] = Array.isArray(item) ? item : [item, ''];
      print(text, cls);
    });
  }

  const promptText = () => `[${(info.user || 'operator').toUpperCase()}@SKYNET ~] $`;

  function init(staticInfo) {
    info = staticInfo;
    out = SK.$('#term-out');
    input = SK.$('#term-input');
    SK.$('#term-prompt').textContent = promptText();

    SK.bus.on('telemetry', (t) => { tlm = t; });

    SK.$('#w-shell').addEventListener('mousedown', (e) => {
      if (!e.target.closest('.panel__bar, button') && !window.getSelection().toString()) {
        setTimeout(() => input.focus(), 0);
      }
    });

    input.addEventListener('keydown', async (e) => {
      if (e.key === 'Enter') {
        if (busy) return;
        const value = input.value;
        input.value = '';
        histIdx = -1;
        await run(value);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (histIdx < history.length - 1) input.value = history[++histIdx] || '';
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (histIdx > 0) input.value = history[--histIdx] || '';
        else { histIdx = -1; input.value = ''; }
      } else if (e.key === 'Tab') {
        e.preventDefault();
        const part = input.value.toLowerCase();
        const hit = Object.keys(CMD).find((c) => c.startsWith(part) && !CMD[c].hidden);
        if (hit) input.value = hit;
      } else if (e.key === 'l' && e.ctrlKey) {
        e.preventDefault();
        out.innerHTML = '';
      } else if (e.key.length === 1) {
        SKAudio.key();
      }
    });

    print('CYBERDYNE SYSTEMS — SKYNET SHELL', 'l-hi');
    print(`neural net ${info.version} ready on ${info.host}`, 'l-dim');
    print("type 'help' for orders.", 'l-dim');
    print('');
  }

  return { init, print, focus: () => input && input.focus() };
})();
