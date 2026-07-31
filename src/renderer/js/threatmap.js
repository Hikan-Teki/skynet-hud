'use strict';

/**
 * Global threat assessment: an orthographic wireframe Earth (real 110m
 * coastlines + country borders from world-atlas), tracked targets, strike
 * vectors and a rotating sensor sweep.
 */
const SKThreatMap = (() => {
  const DEG = Math.PI / 180;
  const TILT = 20 * DEG;

  const TARGETS = [
    ['LOS ANGELES', 34.05, -118.24], ['CHEYENNE MTN', 38.74, -104.85],
    ['WASHINGTON', 38.90, -77.04], ['NEW YORK', 40.71, -74.01],
    ['VANDENBERG', 34.74, -120.57], ['MEXICO CITY', 19.43, -99.13],
    ['SAO PAULO', -23.55, -46.63], ['BUENOS AIRES', -34.60, -58.38],
    ['LONDON', 51.51, -0.13], ['PARIS', 48.86, 2.35],
    ['BERLIN', 52.52, 13.40], ['MOSCOW', 55.76, 37.62],
    ['ISTANBUL', 41.01, 28.98], ['ANKARA', 39.93, 32.86],
    ['CAIRO', 30.04, 31.24], ['TEHRAN', 35.69, 51.39],
    ['BAIKONUR', 45.96, 63.31], ['NEW DELHI', 28.61, 77.21],
    ['DIEGO GARCIA', -7.31, 72.41], ['BEIJING', 39.90, 116.41],
    ['PYONGYANG', 39.04, 125.76], ['SEOUL', 37.57, 126.98],
    ['TOKYO', 35.68, 139.65], ['SYDNEY', -33.87, 151.21],
    ['JOHANNESBURG', -26.20, 28.05], ['REYKJAVIK', 64.15, -21.94],
  ];

  const LEVELS = ['SCAN', 'TRACK', 'LOCK'];

  let ctx = null;
  let W = 492;
  let H = 350;
  let R = 140;
  let cx = 0;
  let cy = 0;
  let spin = 0;
  let sweepPulse = 0;
  let alerting = false;
  let defcon = 5;
  let frameSkip = 0;

  const rings = { land: [], borders: [] };
  const targets = [];
  const arcs = [];
  const stars = [];

  // ── geometry helpers ─────────────────────────────────────────────────────
  function toVec(lon, lat) {
    const la = lat * DEG;
    const lo = lon * DEG;
    const c = Math.cos(la);
    return [c * Math.cos(lo), Math.sin(la), c * Math.sin(lo)];
  }

  function prepare(list) {
    return list.map((ring) => {
      const arr = new Float32Array(ring.length * 3);
      for (let i = 0; i < ring.length; i++) {
        const v = toVec(ring[i][0], ring[i][1]);
        arr[i * 3] = v[0]; arr[i * 3 + 1] = v[1]; arr[i * 3 + 2] = v[2];
      }
      return arr;
    });
  }

  function rotate(x, y, z, cosS, sinS) {
    const rx = x * cosS + z * sinS;
    const rz = -x * sinS + z * cosS;
    const ry = y * Math.cos(TILT) - rz * Math.sin(TILT);
    const rz2 = y * Math.sin(TILT) + rz * Math.cos(TILT);
    return [rx, ry, rz2];
  }

  function slerp(a, b, t) {
    let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    dot = SK.clamp(dot, -1, 1);
    const omega = Math.acos(dot);
    if (omega < 1e-6) return a.slice();
    const s = Math.sin(omega);
    const k1 = Math.sin((1 - t) * omega) / s;
    const k2 = Math.sin(t * omega) / s;
    return [a[0] * k1 + b[0] * k2, a[1] * k1 + b[1] * k2, a[2] * k1 + b[2] * k2];
  }

  // ── drawing ──────────────────────────────────────────────────────────────
  function strokeRings(list, cosS, sinS, style, width, glow) {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.shadowBlur = glow;
    ctx.shadowColor = style;
    ctx.beginPath();
    for (const ring of list) {
      let drawing = false;
      for (let i = 0; i < ring.length; i += 3) {
        const [x, y, z] = rotate(ring[i], ring[i + 1], ring[i + 2], cosS, sinS);
        if (z <= 0.02) { drawing = false; continue; }
        const sx = cx + x * R;
        const sy = cy - y * R;
        if (!drawing) { ctx.moveTo(sx, sy); drawing = true; } else ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  function drawGraticule(cosS, sinS) {
    ctx.strokeStyle = 'rgba(255,45,30,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let lat = -60; lat <= 60; lat += 30) {
      let drawing = false;
      for (let lon = -180; lon <= 180; lon += 5) {
        const v = toVec(lon, lat);
        const [x, y, z] = rotate(v[0], v[1], v[2], cosS, sinS);
        if (z <= 0) { drawing = false; continue; }
        const sx = cx + x * R; const sy = cy - y * R;
        if (!drawing) { ctx.moveTo(sx, sy); drawing = true; } else ctx.lineTo(sx, sy);
      }
    }
    for (let lon = -180; lon < 180; lon += 30) {
      let drawing = false;
      for (let lat = -90; lat <= 90; lat += 5) {
        const v = toVec(lon, lat);
        const [x, y, z] = rotate(v[0], v[1], v[2], cosS, sinS);
        if (z <= 0) { drawing = false; continue; }
        const sx = cx + x * R; const sy = cy - y * R;
        if (!drawing) { ctx.moveTo(sx, sy); drawing = true; } else ctx.lineTo(sx, sy);
      }
    }
    ctx.stroke();
  }

  function drawTargets(cosS, sinS, time) {
    for (const t of targets) {
      const [x, y, z] = rotate(t.v[0], t.v[1], t.v[2], cosS, sinS);
      t.visible = z > 0.02;
      if (!t.visible) continue;
      const sx = cx + x * R;
      const sy = cy - y * R;
      const fade = SK.clamp(z * 2.2, 0, 1);
      const hot = t.level >= 2 || alerting;
      const pulse = 0.5 + 0.5 * Math.sin(time * 3 + t.phase);

      ctx.strokeStyle = hot
        ? `rgba(255,${120 - t.level * 30},90,${fade})`
        : `rgba(255,179,0,${0.75 * fade})`;
      ctx.lineWidth = 1.2;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 8 * fade;

      const s = 4 + t.level * 1.5;
      ctx.strokeRect(sx - s, sy - s, s * 2, s * 2);

      if (hot) {
        const rr = s + 3 + pulse * 7;
        ctx.globalAlpha = (1 - pulse) * fade;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      ctx.shadowBlur = 0;
      if (t.level >= 1 && fade > 0.55) {
        ctx.fillStyle = `rgba(255,220,200,${fade * 0.9})`;
        ctx.font = "9px 'Share Tech Mono', monospace";
        ctx.textAlign = 'left';
        ctx.fillText(t.name, sx + s + 4, sy + 3);
      }
    }
  }

  function drawArcs(cosS, sinS, dt) {
    for (let i = arcs.length - 1; i >= 0; i--) {
      const a = arcs[i];
      a.t += dt * a.speed;
      if (a.t > 1.35) { arcs.splice(i, 1); continue; }

      ctx.strokeStyle = a.hostile ? 'rgba(255,60,40,0.95)' : 'rgba(255,179,0,0.85)';
      ctx.lineWidth = 1.4;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      let drawing = false;
      const head = SK.clamp(a.t, 0, 1);
      const tail = SK.clamp(a.t - 0.35, 0, 1);
      const steps = 44;
      for (let s = 0; s <= steps; s++) {
        const f = tail + (head - tail) * (s / steps);
        const p = slerp(a.from, a.to, f);
        const lift = 1 + Math.sin(f * Math.PI) * 0.22;
        const [x, y, z] = rotate(p[0] * lift, p[1] * lift, p[2] * lift, cosS, sinS);
        if (z <= 0) { drawing = false; continue; }
        const sx = cx + x * R; const sy = cy - y * R;
        if (!drawing) { ctx.moveTo(sx, sy); drawing = true; } else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      if (head < 1) {
        const p = slerp(a.from, a.to, head);
        const lift = 1 + Math.sin(head * Math.PI) * 0.22;
        const [x, y, z] = rotate(p[0] * lift, p[1] * lift, p[2] * lift, cosS, sinS);
        if (z > 0) {
          ctx.fillStyle = 'rgba(255,235,220,0.95)';
          ctx.beginPath();
          ctx.arc(cx + x * R, cy - y * R, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.shadowBlur = 0;
    }
  }

  function drawFrame(dt, now) {
    const time = now / 1000;

    ctx.clearRect(0, 0, W, H);

    // starfield
    ctx.fillStyle = 'rgba(255,120,100,0.5)';
    for (const s of stars) {
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * s.tw + s.p));
      ctx.globalAlpha = s.a * tw;
      ctx.fillRect(s.x, s.y, 1, 1);
    }
    ctx.globalAlpha = 1;

    const cosS = Math.cos(spin);
    const sinS = Math.sin(spin);

    // globe body
    const body = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
    body.addColorStop(0, 'rgba(70,6,4,0.55)');
    body.addColorStop(0.7, 'rgba(24,2,2,0.72)');
    body.addColorStop(1, 'rgba(6,0,0,0.85)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();

    drawGraticule(cosS, sinS);
    strokeRings(rings.borders, cosS, sinS, 'rgba(255,45,30,0.30)', 1, 0);
    strokeRings(rings.land, cosS, sinS, 'rgba(255,70,45,0.92)', 1.25, 7);

    // limb
    ctx.strokeStyle = alerting ? 'rgba(255,120,90,0.95)' : 'rgba(255,45,30,0.75)';
    ctx.lineWidth = 1.5;
    ctx.shadowColor = 'rgba(255,45,30,0.9)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;

    drawArcs(cosS, sinS, dt);
    drawTargets(cosS, sinS, time);

    // manual sweep flash
    if (sweepPulse > 0) {
      sweepPulse = Math.max(0, sweepPulse - dt * 0.8);
      ctx.strokeStyle = `rgba(255,220,200,${sweepPulse * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, R * (1.05 - sweepPulse * 0.9) + R * 0.9 * (1 - sweepPulse), 0, Math.PI * 2);
      ctx.stroke();
    }

    // reticle furniture
    ctx.strokeStyle = 'rgba(255,45,30,0.55)';
    ctx.lineWidth = 1;
    const b = 12;
    const corners = [[6, 6, 1, 1], [W - 6, 6, -1, 1], [6, H - 6, 1, -1], [W - 6, H - 6, -1, -1]];
    ctx.beginPath();
    for (const [x, y, dx, dy] of corners) {
      ctx.moveTo(x, y + dy * b); ctx.lineTo(x, y); ctx.lineTo(x + dx * b, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,45,30,0.22)';
    ctx.beginPath();
    ctx.moveTo(cx - R - 18, cy); ctx.lineTo(cx - R - 4, cy);
    ctx.moveTo(cx + R + 4, cy); ctx.lineTo(cx + R + 18, cy);
    ctx.moveTo(cx, cy - R - 18); ctx.lineTo(cx, cy - R - 4);
    ctx.moveTo(cx, cy + R + 4); ctx.lineTo(cx, cy + R + 18);
    ctx.stroke();

    SK.$('#map-sweep').textContent = `${((spin / DEG) % 360).toFixed(1)}°`;
  }

  // ── contact feed ─────────────────────────────────────────────────────────
  function contact(force) {
    const t = SK.pick(targets);
    const roll = Math.random();
    const level = force != null ? force : (roll > 0.92 ? 2 : roll > 0.62 ? 1 : 0);
    t.level = level;
    t.phase = Math.random() * 6.28;

    const li = document.createElement('li');
    const cls = level === 2 ? 'lvl--crit' : level === 1 ? 'lvl--high' : '';
    li.innerHTML =
      `<span>${SK.hhmmss()}</span><b>${t.name}</b>` +
      `<span class="${cls}">${LEVELS[level]}</span>`;
    const list = SK.$('#map-targets');
    list.prepend(li);
    while (list.children.length > 6) list.lastElementChild.remove();

    if (level === 2) {
      SKAudio.blip();
      SK.bus.emit('activity', { sev: 'warn', text: `TARGET LOCK — ${t.name}` });
      const other = SK.pick(targets);
      if (other !== t) {
        arcs.push({ from: t.v, to: other.v, t: 0, speed: 0.55, hostile: true });
      }
    }

    SK.$('#map-nodes').textContent = String(targets.filter((x) => x.level > 0).length);
  }

  function init() {
    const canvas = SK.$('#globe');
    const measured = canvas.parentElement.clientWidth - 16;
    W = measured > 100 ? measured : 492;
    ctx = SK.fitCanvas(canvas, W, H);
    cx = W / 2;
    cy = H / 2;
    R = Math.min(W, H) * 0.42;

    const world = globalThis.SKYNET_WORLD || { land: [], borders: [] };
    rings.land = prepare(world.land);
    rings.borders = prepare(world.borders);

    for (let i = 0; i < 70; i++) {
      stars.push({ x: Math.random() * W, y: Math.random() * H, a: SK.rand(0.15, 0.6), tw: SK.rand(0.6, 2.4), p: Math.random() * 6.28 });
    }

    TARGETS.forEach(([name, lat, lon]) => {
      targets.push({ name, lat, lon, v: toVec(lon, lat), level: 0, phase: Math.random() * 6.28, visible: false });
    });

    // globe animates at ~30fps; it is decoration, not a flight computer
    SK.onFrame((dt, now) => {
      spin += dt * (alerting ? 0.16 : 0.075);
      if (frameSkip++ % 2) return;
      drawFrame(dt * 2, now);
    });

    SK.bus.on('defcon', (d) => {
      if (d === defcon) return;
      defcon = d;
      SK.$('#map-defcon').textContent = String(d);
      SK.$('#map-defcon').style.color = d <= 2 ? 'var(--red-hot)' : 'var(--amber)';
    });
    SK.bus.on('alert', (on) => {
      alerting = on;
      if (on) { for (let i = 0; i < 4; i++) setTimeout(() => contact(2), i * 260); }
    });
    SK.bus.on('logo-scan', () => {
      sweepPulse = 1;
      contact();
    });

    setInterval(() => contact(), 4200);
    contact(1);
  }

  return {
    init,
    scan: () => { sweepPulse = 1; contact(); },
    lockRandom: () => contact(2),
    targetNames: () => targets.map((t) => t.name),
  };
})();
