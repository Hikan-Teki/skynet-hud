'use strict';

/**
 * Everything you hear is synthesised on the fly — no audio files ship with the
 * app. Oscillators + noise buffers through a master gain that the tray/dock
 * mute toggle rides.
 */
const SKAudio = (() => {
  let ctx = null;
  let master = null;
  let muted = false;
  let hum = null;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function noiseBuffer(seconds = 1) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Short pitched blip. */
  function tone({ freq = 440, dur = 0.08, type = 'square', gain = 0.06, slide = 0, delay = 0 }) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Filtered noise burst — keystrokes, static, glitches. */
  function burst({ dur = 0.05, gain = 0.05, freq = 1800, q = 1.2, delay = 0 }) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(Math.max(0.12, dur));
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  const api = {
    setMuted(v) {
      muted = !!v;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
      if (muted && hum) api.humOff();
    },
    isMuted: () => muted,
    unlock: () => ensure(),

    key: () => burst({ dur: 0.028, gain: 0.035, freq: 2600 + Math.random() * 900, q: 2 }),
    type: () => burst({ dur: 0.018, gain: 0.02, freq: 3000 + Math.random() * 1200, q: 3 }),
    click: () => { tone({ freq: 1180, dur: 0.045, gain: 0.05 }); burst({ dur: 0.03, gain: 0.03, freq: 2200 }); },
    open: () => { tone({ freq: 320, dur: 0.09, gain: 0.05, slide: 520 }); tone({ freq: 880, dur: 0.07, gain: 0.03, delay: 0.06 }); },
    close: () => tone({ freq: 700, dur: 0.09, gain: 0.045, slide: -480 }),
    blip: () => tone({ freq: 1560, dur: 0.05, gain: 0.035, type: 'sine' }),
    deny: () => { tone({ freq: 180, dur: 0.16, gain: 0.07, type: 'sawtooth' }); tone({ freq: 120, dur: 0.2, gain: 0.06, type: 'square', delay: 0.05 }); },

    scan: () => {
      for (let i = 0; i < 5; i++) tone({ freq: 620 + i * 190, dur: 0.05, gain: 0.03, delay: i * 0.045 });
      burst({ dur: 0.35, gain: 0.02, freq: 900, q: 0.7, delay: 0.05 });
    },

    boot: () => {
      if (!ensure()) return;
      tone({ freq: 110, dur: 1.4, gain: 0.05, type: 'sawtooth', slide: 60 });
      [0, 0.18, 0.36].forEach((d, i) => tone({ freq: 440 + i * 220, dur: 0.12, gain: 0.045, delay: d }));
      burst({ dur: 0.6, gain: 0.025, freq: 500, q: 0.6, delay: 0.1 });
    },

    alarm: () => {
      if (!ensure() || muted) return;
      for (let i = 0; i < 4; i++) {
        tone({ freq: 700, dur: 0.32, gain: 0.055, type: 'sawtooth', slide: 420, delay: i * 0.42 });
        tone({ freq: 1100, dur: 0.30, gain: 0.03, type: 'square', slide: -520, delay: i * 0.42 + 0.02 });
      }
    },

    /** Low mains-style hum for that "big machine in the room" feeling. */
    humOn() {
      if (!ensure() || muted || hum) return;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = 55;
      osc2.type = 'sine'; osc2.frequency.value = 110.4;
      g.gain.value = 0.0001;
      g.gain.setTargetAtTime(0.018, ctx.currentTime, 1.2);
      osc.connect(g); osc2.connect(g); g.connect(master);
      osc.start(); osc2.start();
      hum = { osc, osc2, g };
    },
    humOff() {
      if (!hum) return;
      const { osc, osc2, g } = hum;
      hum = null;
      g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
      setTimeout(() => { try { osc.stop(); osc2.stop(); } catch (_) { /* stopped */ } }, 900);
    },
  };

  return api;
})();
