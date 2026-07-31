'use strict';

/** Shared helpers + a tiny event bus every module talks through. */
const SK = (() => {
  const listeners = new Map();

  const bus = {
    on(evt, fn) {
      if (!listeners.has(evt)) listeners.set(evt, new Set());
      listeners.get(evt).add(fn);
      return () => listeners.get(evt).delete(fn);
    },
    emit(evt, payload) {
      const set = listeners.get(evt);
      if (set) set.forEach((fn) => { try { fn(payload); } catch (e) { console.error(e); } });
    },
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  const pad = (n, w = 2) => String(Math.floor(n)).padStart(w, '0');

  function bytes(n, digits = 1) {
    if (!isFinite(n) || n <= 0) return '0 B';
    const units = ['B', 'K', 'M', 'G', 'T', 'P'];
    const i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    const v = n / Math.pow(1024, i);
    return `${v.toFixed(i === 0 ? 0 : digits)} ${units[i]}`;
  }

  const rate = (n) => `${bytes(n)}/s`;

  function duration(sec) {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return d > 0 ? `${d}d ${pad(h)}:${pad(m)}` : `${pad(h)}:${pad(m)}:${pad(sec % 60)}`;
  }

  function hhmmss(date = new Date()) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const stamp = (d = new Date()) =>
    `${DAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${pad(d.getDate())} ${d.getFullYear()}`;

  /** Single shared rAF loop — every module registers a callback instead of
   *  spinning up its own, which keeps the overlay cheap. */
  const frameCbs = new Set();
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(100, now - last) / 1000;
    last = now;
    frameCbs.forEach((fn) => { try { fn(dt, now); } catch (e) { console.error(e); } });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  const onFrame = (fn) => { frameCbs.add(fn); return () => frameCbs.delete(fn); };

  /** Crisp canvas on HiDPI displays. */
  function fitCanvas(canvas, cssW, cssH) {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  const store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(`skynet.${key}`);
        return raw === null ? fallback : JSON.parse(raw);
      } catch (_) { return fallback; }
    },
    set(key, value) {
      try { localStorage.setItem(`skynet.${key}`, JSON.stringify(value)); } catch (_) { /* quota */ }
    },
    del(key) {
      try { localStorage.removeItem(`skynet.${key}`); } catch (_) { /* ignore */ }
    },
  };

  return {
    bus, $, $$, clamp, lerp, rand, pick, pad, bytes, rate, duration, hhmmss, stamp,
    onFrame, fitCanvas, store, MONTHS, DAYS,
  };
})();
