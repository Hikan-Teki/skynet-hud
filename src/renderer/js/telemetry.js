'use strict';

/** Live system telemetry: radial gauges, storage bars, network graph. */
const SKTelemetry = (() => {
  const TAU = Math.PI * 2;
  const START = Math.PI * 0.75;   // gauge arc start
  const SWEEP = Math.PI * 1.5;    // 270°

  const gauges = {};
  const rxHist = new Array(64).fill(0);
  const txHist = new Array(64).fill(0);
  let netCtx = null;
  let diskEls = new Map();

  function makeGauge(canvas, label, colour) {
    const size = 128;
    const ctx = SK.fitCanvas(canvas, size, size);
    return { ctx, size, label, colour, value: 0, target: 0, sub: '' };
  }

  function drawGauge(g) {
    const { ctx, size } = g;
    const r = size / 2;
    const radius = r - 13;
    ctx.clearRect(0, 0, size, size);

    // tick ring
    ctx.save();
    ctx.translate(r, r);
    for (let i = 0; i <= 40; i++) {
      const a = START + (i / 40) * SWEEP;
      const major = i % 5 === 0;
      const on = i / 40 <= g.value / 100;
      ctx.strokeStyle = on
        ? (g.value > 85 ? 'rgba(255,120,90,0.95)' : 'rgba(255,45,30,0.9)')
        : 'rgba(255,45,30,0.18)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.shadowColor = on ? 'rgba(255,40,25,0.9)' : 'transparent';
      ctx.shadowBlur = on ? 8 : 0;
      const r1 = radius - (major ? 9 : 6);
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
      ctx.lineTo(Math.cos(a) * radius, Math.sin(a) * radius);
      ctx.stroke();
    }

    // value arc
    ctx.shadowBlur = 14;
    ctx.shadowColor = 'rgba(255,40,25,0.85)';
    ctx.strokeStyle = g.colour;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius - 14, START, START + SWEEP * (g.value / 100));
    ctx.stroke();

    // faint backing arc
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,40,25,0.12)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 14, START, START + SWEEP);
    ctx.stroke();
    ctx.restore();

    // numerals
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(255,40,25,0.9)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = '#ffe9e6';
    ctx.font = "700 30px 'Orbitron', monospace";
    const digits = g.value.toFixed(0);
    const dw = ctx.measureText(digits).width;
    ctx.fillText(digits, r - 5, r - 4);
    ctx.font = "12px 'Share Tech Mono', monospace";
    ctx.fillStyle = 'rgba(255,90,70,0.95)';
    ctx.textAlign = 'left';
    ctx.fillText('%', r - 5 + dw / 2 + 3, r + 4);
    ctx.textAlign = 'center';
    if (g.sub) {
      ctx.shadowBlur = 6;
      ctx.font = "11px 'Share Tech Mono', monospace";
      ctx.fillStyle = 'rgba(255,120,95,0.9)';
      ctx.fillText(g.sub, r, r + 22);
    }
    ctx.shadowBlur = 0;
  }

  function drawNet() {
    if (!netCtx) return;
    const w = 320;
    const h = 56;
    const ctx = netCtx;
    ctx.clearRect(0, 0, w, h);

    // grid
    ctx.strokeStyle = 'rgba(255,40,30,0.13)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (h / 4) * i + 0.5;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    for (let i = 1; i < 8; i++) {
      const x = (w / 8) * i + 0.5;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }

    const peak = Math.max(64 * 1024, ...rxHist, ...txHist);
    const scale = (v) => h - (Math.log10(1 + v) / Math.log10(1 + peak)) * (h - 3);

    const series = (data, stroke, fill) => {
      ctx.beginPath();
      data.forEach((v, i) => {
        const x = (i / (data.length - 1)) * w;
        const y = scale(v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.beginPath();
      data.forEach((v, i) => {
        const x = (i / (data.length - 1)) * w;
        const y = scale(v);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.shadowColor = stroke;
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.shadowBlur = 0;
    };

    series(txHist, 'rgba(255,179,0,0.95)', 'rgba(255,179,0,0.10)');
    series(rxHist, 'rgba(255,45,30,0.95)', 'rgba(255,45,30,0.13)');
  }

  function updateDisks(disks) {
    const host = SK.$('#tlm-disks');
    const seen = new Set();
    disks.forEach((d) => {
      seen.add(d.id);
      let row = diskEls.get(d.id);
      if (!row) {
        row = document.createElement('div');
        row.className = 'disk';
        row.innerHTML =
          `<span class="disk__id">${d.id}:</span>` +
          '<span class="disk__bar"><i class="disk__fill"></i></span>' +
          '<span class="disk__val"></span>';
        host.appendChild(row);
        diskEls.set(d.id, row);
      }
      const fill = row.querySelector('.disk__fill');
      fill.style.width = `${d.pct.toFixed(1)}%`;
      fill.classList.toggle('disk__fill--hot', d.pct > 88);
      row.querySelector('.disk__val').textContent = `${SK.bytes(d.free, 0)} FREE`;
    });
    diskEls.forEach((row, id) => {
      if (!seen.has(id)) { row.remove(); diskEls.delete(id); }
    });
  }

  function init(info) {
    gauges.cpu = makeGauge(SK.$('#gauge-cpu'), 'CPU', 'rgba(255,45,30,0.95)');
    gauges.mem = makeGauge(SK.$('#gauge-mem'), 'MEM', 'rgba(255,140,60,0.95)');
    netCtx = SK.fitCanvas(SK.$('#net-graph'), 320, 56);

    SK.$('#tlm-host').textContent = info.host.toUpperCase();
    SK.$('#tlm-cores').textContent = `${info.cores}x`;

    SK.onFrame((dt) => {
      let dirty = false;
      Object.values(gauges).forEach((g) => {
        const next = SK.lerp(g.value, g.target, SK.clamp(dt * 3.4, 0, 1));
        if (Math.abs(next - g.value) > 0.01) { g.value = next; dirty = true; }
      });
      if (dirty) Object.values(gauges).forEach(drawGauge);
    });

    SK.bus.on('telemetry', (t) => {
      gauges.cpu.target = t.cpu;
      gauges.cpu.sub = `${info.cores} CORES`;
      gauges.mem.target = t.mem.pct;
      gauges.mem.sub = `${SK.bytes(t.mem.used, 1)} / ${SK.bytes(t.mem.total, 0)}`;

      SK.$('#tlm-procs').textContent = t.procs || '—';
      SK.$('#tlm-uptime').textContent = SK.duration(t.uptime);

      updateDisks(t.disks || []);

      rxHist.push(t.net.rxRate); rxHist.shift();
      txHist.push(t.net.txRate); txHist.shift();
      SK.$('#net-rx').textContent = SK.rate(t.net.rxRate);
      SK.$('#net-tx').textContent = SK.rate(t.net.txRate);
      drawNet();
    });

    Object.values(gauges).forEach(drawGauge);
    drawNet();
  }

  return { init };
})();
