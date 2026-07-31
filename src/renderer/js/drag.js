'use strict';

/** Draggable widgets with edge/neighbour snapping and persisted layout. */
const SKDrag = (() => {
  const SNAP = 9;
  const MARGIN = 16;
  let dragging = null;

  /** Composition: telemetry column left, core + map down the middle, log right.
   *  Stacks are measured from the live panels so nothing floats in a gap. */
  function defaults() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const right = (w) => Math.max(MARGIN, vw - w - MARGIN);
    const heightOf = (name, fallback) => {
      const el = SK.$(`#w-${name}`);
      const h = el && el.offsetHeight;
      return h > 40 ? h : fallback;
    };

    const coreH = heightOf('core', 250);
    const tlmH = heightOf('telemetry', 470);

    return {
      telemetry: { x: MARGIN, y: MARGIN },
      core: { x: Math.round(vw / 2 - 235), y: MARGIN },
      log: { x: right(396), y: MARGIN },
      threat: { x: Math.round(vw / 2 - 260), y: Math.min(MARGIN + coreH + 18, vh - 520) },
      shell: { x: MARGIN, y: Math.min(MARGIN + tlmH + 12, vh - 360) },
    };
  }

  function layout() {
    return { ...defaults(), ...SK.store.get('layout', {}) };
  }

  function save(name, pos) {
    const l = SK.store.get('layout', {});
    l[name] = pos;
    SK.store.set('layout', l);
  }

  function place(el, pos) {
    const maxX = window.innerWidth - el.offsetWidth - 4;
    const maxY = window.innerHeight - el.offsetHeight - 4;
    const x = SK.clamp(pos.x, 4, Math.max(4, maxX));
    const y = SK.clamp(pos.y, 4, Math.max(4, maxY));
    el.style.left = `${Math.round(x)}px`;
    el.style.top = `${Math.round(y)}px`;
    return { x, y };
  }

  function applyLayout(l = layout()) {
    SK.$$('.widget').forEach((el) => {
      const name = el.dataset.widget;
      if (l[name]) place(el, l[name]);
    });
  }

  function snapTargets(self) {
    const edges = { x: [MARGIN, window.innerWidth - self.offsetWidth - MARGIN], y: [MARGIN, window.innerHeight - self.offsetHeight - MARGIN] };
    SK.$$('.widget').forEach((el) => {
      if (el === self || el.classList.contains('widget--hidden')) return;
      const r = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      edges.x.push(r.x, r.x + r.w, r.x + r.w + 12, r.x - self.offsetWidth - 12);
      edges.y.push(r.y, r.y + r.h, r.y + r.h + 12, r.y - self.offsetHeight - 12);
    });
    return edges;
  }

  function snap(value, candidates) {
    let best = value;
    let bestDist = SNAP;
    for (const c of candidates) {
      const d = Math.abs(value - c);
      if (d < bestDist) { bestDist = d; best = c; }
    }
    return best;
  }

  function beginDrag(e, el) {
    if (e.button !== 0) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const originX = el.offsetLeft;
    const originY = el.offsetTop;
    const targets = snapTargets(el);
    let moved = false;

    dragging = el;
    el.classList.add('widget--dragging');
    SK.bus.emit('dragging', true);
    raise(el);

    const move = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 3) moved = true;
      const pos = place(el, {
        x: snap(originX + dx, targets.x),
        y: snap(originY + dy, targets.y),
      });
      el._pos = pos;
    };

    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      el.classList.remove('widget--dragging');
      dragging = null;
      SK.bus.emit('dragging', false);
      if (moved) {
        save(el.dataset.widget, el._pos || { x: el.offsetLeft, y: el.offsetTop });
        SKAudio.blip();
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
  }

  let zTop = 10;
  function raise(el) {
    zTop += 1;
    el.style.zIndex = String(zTop);
  }

  function init() {
    applyLayout();
    SK.$$('.widget').forEach((el) => {
      const handle = el.querySelector('[data-drag]') || el.querySelector('.core__frame');
      if (handle) handle.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button, input, .term__out')) return;
        beginDrag(e, el);
      });
      el.addEventListener('pointerdown', () => raise(el), true);
    });

    window.addEventListener('resize', () => applyLayout());
  }

  return {
    init,
    applyLayout,
    isDragging: () => !!dragging,
    reset() {
      SK.store.del('layout');
      applyLayout(defaults());
    },
    place,
    defaults,
  };
})();
