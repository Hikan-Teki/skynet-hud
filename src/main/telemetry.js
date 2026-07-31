'use strict';

const os = require('os');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');

/**
 * Real system telemetry.
 *
 * CPU + RAM come from node's `os` module (cheap, no process spawn).
 * Disk + network counters come from a single long-lived PowerShell sidecar that
 * prints one JSON line per second — far cheaper than re-spawning powershell on
 * every tick, and it keeps the console window hidden.
 */
class Telemetry extends EventEmitter {
  constructor() {
    super();
    this.tickMs = 1000;
    this.cpuPrev = this._cpuSample();
    this.state = {
      cpu: 0,
      cpuHistory: new Array(60).fill(0),
      mem: { used: 0, total: os.totalmem(), pct: 0 },
      disks: [],
      net: { rx: 0, tx: 0, rxRate: 0, txRate: 0 },
      netHistory: new Array(60).fill(0),
      uptime: 0,
      procs: 0,
    };
    this.static = {
      host: os.hostname(),
      user: os.userInfo().username,
      platform: `${os.type()} ${os.release()}`,
      arch: os.arch(),
      cores: os.cpus().length,
      cpuModel: (os.cpus()[0] || {}).model || 'UNKNOWN',
      totalmem: os.totalmem(),
      ip: this._localIp(),
    };
    this._ps = null;
    this._timer = null;
    this._lastNet = null;
  }

  start() {
    if (this._timer) return;
    this._timer = setInterval(() => this._tick(), this.tickMs);
    this._startSidecar();
  }

  stop() {
    clearInterval(this._timer);
    this._timer = null;
    if (this._ps) {
      try { this._ps.kill(); } catch (_) { /* already gone */ }
      this._ps = null;
    }
  }

  _localIp() {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name] || []) {
        if (net.family === 'IPv4' && !net.internal) return net.address;
      }
    }
    return '127.0.0.1';
  }

  _cpuSample() {
    let idle = 0;
    let total = 0;
    for (const cpu of os.cpus()) {
      for (const type of Object.keys(cpu.times)) total += cpu.times[type];
      idle += cpu.times.idle;
    }
    return { idle, total };
  }

  _tick() {
    const now = this._cpuSample();
    const dIdle = now.idle - this.cpuPrev.idle;
    const dTotal = now.total - this.cpuPrev.total;
    this.cpuPrev = now;
    const cpu = dTotal > 0 ? Math.max(0, Math.min(100, (1 - dIdle / dTotal) * 100)) : 0;

    const total = os.totalmem();
    const used = total - os.freemem();

    this.state.cpu = cpu;
    this.state.cpuHistory = this.state.cpuHistory.slice(1).concat(cpu);
    this.state.mem = { used, total, pct: (used / total) * 100 };
    this.state.uptime = os.uptime();

    this.emit('data', this.state);
  }

  _startSidecar() {
    // One PowerShell process, emitting a JSON line per second.
    const script = `
$ErrorActionPreference = 'SilentlyContinue'
$i = 0
$disks = @()
while ($true) {
  if ($i % 15 -eq 0) {
    $disks = @(Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" | ForEach-Object {
      @{ id = $_.DeviceID; size = [double]$_.Size; free = [double]$_.FreeSpace }
    })
  }
  $rx = [double]0; $tx = [double]0
  foreach ($ni in [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces()) {
    if ($ni.OperationalStatus -eq 'Up' -and $ni.NetworkInterfaceType -ne 'Loopback') {
      $s = $ni.GetIPv4Statistics()
      $rx += [double]$s.BytesReceived
      $tx += [double]$s.BytesSent
    }
  }
  $procs = @(Get-Process).Count
  $payload = @{ disks = $disks; rx = $rx; tx = $tx; procs = $procs }
  ConvertTo-Json -InputObject $payload -Compress -Depth 4
  [Console]::Out.Flush()
  Start-Sleep -Milliseconds 1000
  $i++
}`.trim();

    let ps;
    try {
      ps = spawn('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
        '-OutputFormat', 'Text', '-Command', script,
      ], { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch (_) {
      return; // no powershell: CPU/RAM still work, disks/net stay empty
    }
    this._ps = ps;

    let buf = '';
    ps.stdout.setEncoding('utf8');
    ps.stdout.on('data', (chunk) => {
      buf += chunk;
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (!line.startsWith('{')) continue;
        try { this._ingest(JSON.parse(line)); } catch (_) { /* partial/garbled line */ }
      }
    });
    ps.on('exit', () => { this._ps = null; });
  }

  _ingest(payload) {
    const now = Date.now();
    if (Array.isArray(payload.disks)) {
      this.state.disks = payload.disks
        .filter((d) => d && d.size > 0)
        .map((d) => ({
          id: String(d.id || '?').replace(':', ''),
          size: d.size,
          free: d.free,
          used: d.size - d.free,
          pct: ((d.size - d.free) / d.size) * 100,
        }));
    }
    if (typeof payload.procs === 'number') this.state.procs = payload.procs;

    if (typeof payload.rx === 'number') {
      if (this._lastNet) {
        const dt = Math.max(0.25, (now - this._lastNet.t) / 1000);
        this.state.net = {
          rx: payload.rx,
          tx: payload.tx,
          rxRate: Math.max(0, (payload.rx - this._lastNet.rx) / dt),
          txRate: Math.max(0, (payload.tx - this._lastNet.tx) / dt),
        };
        const peak = Math.max(this.state.net.rxRate, this.state.net.txRate);
        this.state.netHistory = this.state.netHistory.slice(1).concat(peak);
      }
      this._lastNet = { t: now, rx: payload.rx, tx: payload.tx };
    }
  }
}

module.exports = { Telemetry };
