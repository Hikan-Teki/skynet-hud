'use strict';

/** The Cyberdyne mark, drawn live so it can breathe, scan and flare. */
const SKLogo = (() => {
  function geometry(w, h) {
    const pad = w * 0.05;
    const tw = w - pad * 2;
    const th = Math.min(h - pad * 2, tw * 0.8);
    const top = (h - th) / 2;
    return {
      apex: { x: w / 2, y: top },
      bl: { x: pad, y: top + th },
      br: { x: w - pad, y: top + th },
      w: tw,
      h: th,
      top,
    };
  }

  function trianglePath(ctx, g, inset = 0) {
    const k = 1 - inset;
    const cx = g.apex.x;
    const cy = g.top + g.h * 0.62;
    const p = (pt) => ({ x: cx + (pt.x - cx) * k, y: cy + (pt.y - cy) * k });
    const a = p(g.apex); const b = p(g.br); const c = p(g.bl);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(c.x, c.y);
    ctx.closePath();
  }

  /**
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} w  css width
   * @param {number} h  css height
   * @param {{time:number, pulse:number, alert:boolean, intensity:number}} s
   */
  function draw(ctx, w, h, s) {
    const g = geometry(w, h);
    const time = s.time || 0;
    const pulse = s.pulse || 0;          // 0..1, decays after a click
    const inten = s.intensity == null ? 1 : s.intensity;
    const breathe = 0.86 + Math.sin(time * 1.6) * 0.07 + pulse * 0.5;

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // outer bloom
    ctx.shadowColor = s.alert ? 'rgba(255,90,60,0.95)' : 'rgba(255,30,20,0.85)';
    ctx.shadowBlur = (18 + pulse * 46) * inten;

    const grad = ctx.createLinearGradient(0, g.top, 0, g.top + g.h);
    const hot = Math.min(255, 210 + pulse * 45);
    grad.addColorStop(0, `rgba(${hot},${40 + pulse * 90},${28 + pulse * 70},${breathe * inten})`);
    grad.addColorStop(0.55, `rgba(${Math.min(255, 236 + pulse * 19)},22,16,${breathe * inten})`);
    grad.addColorStop(1, `rgba(${150 + pulse * 60},8,6,${breathe * inten})`);
    ctx.fillStyle = grad;
    trianglePath(ctx, g);
    ctx.fill();

    // crisp edge
    ctx.shadowBlur = 10 * inten;
    ctx.lineWidth = Math.max(1, w * 0.012);
    ctx.strokeStyle = `rgba(255,${110 + pulse * 100},${90 + pulse * 90},${0.9 * inten})`;
    ctx.stroke();

    // the Y division
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = 'destination-out';
    ctx.lineCap = 'round';
    ctx.lineWidth = w * 0.062;
    const cx = g.apex.x;
    const cy = g.top + g.h * 0.60;
    const t = 0.42;
    const arm = (corner) => ({
      x: g.apex.x + (corner.x - g.apex.x) * t,
      y: g.apex.y + (corner.y - g.apex.y) * t,
    });
    const l = arm(g.bl); const r = arm(g.br);
    ctx.beginPath();
    ctx.moveTo(cx, cy); ctx.lineTo(cx, g.top + g.h);
    ctx.moveTo(cx, cy); ctx.lineTo(l.x, l.y);
    ctx.moveTo(cx, cy); ctx.lineTo(r.x, r.y);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';

    // scan band travelling down the mark
    const scanY = g.top + ((time * 0.22) % 1) * g.h;
    ctx.save();
    trianglePath(ctx, g);
    ctx.clip();
    const band = ctx.createLinearGradient(0, scanY - 10, 0, scanY + 10);
    band.addColorStop(0, 'rgba(255,220,200,0)');
    band.addColorStop(0.5, `rgba(255,225,205,${0.28 * inten})`);
    band.addColorStop(1, 'rgba(255,220,200,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, scanY - 10, w, 20);

    // faint horizontal circuit rules
    ctx.strokeStyle = `rgba(0,0,0,${0.16 * inten})`;
    ctx.lineWidth = 1;
    for (let y = g.top; y < g.top + g.h; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
      ctx.stroke();
    }
    ctx.restore();

    // click flare: expanding outline
    if (pulse > 0.01) {
      ctx.globalAlpha = pulse * 0.8;
      ctx.strokeStyle = 'rgba(255,190,170,0.9)';
      ctx.lineWidth = 2;
      ctx.shadowColor = 'rgba(255,60,40,0.9)';
      ctx.shadowBlur = 24;
      trianglePath(ctx, g, -(1 - pulse) * 0.35);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  }

  /** Wire a canvas to the animated mark; returns { flare() }. */
  function mount(canvas, cssW, cssH, opts = {}) {
    const ctx = SK.fitCanvas(canvas, cssW, cssH);
    const state = { time: 0, pulse: 0, alert: false, intensity: opts.intensity == null ? 1 : opts.intensity };
    SK.onFrame((dt) => {
      state.time += dt;
      state.pulse = Math.max(0, state.pulse - dt * 1.8);
      draw(ctx, cssW, cssH, state);
    });
    SK.bus.on('alert', (on) => { state.alert = on; });
    return {
      flare: () => { state.pulse = 1; },
      state,
    };
  }

  return { draw, mount, geometry };
})();
