/* Wippix Desktop v0.9.0 — Pro Studio Sound Engine (Harmonic Glass Synthesis + Cinematic Startup Chime) */
(() => {
  "use strict";

  const AUDIO_KEY = "desktop.pro-audio.v1";
  const DEFAULT_PREFS = {
    enabled: true,
    startupEnabled: true,
    profile: "pro-glass", // "pro-glass" | "minimal" | "studio-warm"
    volume: 0.72
  };

  let ctx = null;
  let masterGain = null;
  let reverbNode = null;

  function loadPrefs() {
    try {
      const parsed = JSON.parse(localStorage.getItem(AUDIO_KEY) || "null");
      return { ...DEFAULT_PREFS, ...(parsed && typeof parsed === "object" ? parsed : {}) };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  let prefs = loadPrefs();

  function savePrefs(next) {
    prefs = { ...prefs, ...next };
    try { localStorage.setItem(AUDIO_KEY, JSON.stringify(prefs)); } catch {}
    if (masterGain && ctx) {
      masterGain.gain.setTargetAtTime(prefs.enabled ? Math.max(0.01, Math.min(1, prefs.volume)) : 0.0001, ctx.currentTime, 0.02);
    }
    window.dispatchEvent(new CustomEvent("wippix:audio-prefs", { detail: { ...prefs } }));
    return { ...prefs };
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = prefs.enabled ? prefs.volume : 0.0001;

      // Soft stereo algorithmic impulse for lush studio air
      try {
        const rate = ctx.sampleRate;
        const len = Math.floor(rate * 1.15);
        const impulse = ctx.createBuffer(2, len, rate);
        for (let ch = 0; ch < 2; ch++) {
          const data = impulse.getChannelData(ch);
          for (let i = 0; i < len; i++) {
            const decay = Math.pow(1 - i / len, 3.2);
            data[i] = (Math.random() * 2 - 1) * decay * 0.28;
          }
        }
        reverbNode = ctx.createConvolver();
        reverbNode.buffer = impulse;
        const wetGain = ctx.createGain();
        wetGain.gain.value = 0.26;
        reverbNode.connect(wetGain);
        wetGain.connect(masterGain);
      } catch {}

      masterGain.connect(ctx.destination);
    }
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone({
    freq = 440,
    endFreq = null,
    type = "sine",
    duration = 0.12,
    attack = 0.006,
    gain = 0.14,
    delay = 0,
    wet = 0.25,
    filterHz = 5200
  }) {
    const ac = ensureContext();
    if (!ac || !masterGain) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const env = ac.createGain();
    const filter = ac.createBiquadFilter();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterHz, now);
    filter.Q.value = 0.8;

    const profileScale = prefs.profile === "minimal" ? 0.65 : prefs.profile === "studio-warm" ? 0.92 : 1.0;
    const peak = Math.max(0.0005, gain * profileScale);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(masterGain);
    if (reverbNode && wet > 0.02) {
      const send = ac.createGain();
      send.gain.value = wet;
      env.connect(send);
      send.connect(reverbNode);
    }

    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  /**
   * Signature Wippix Desktop Pro Startup Chime:
   * Resonant F-major9 crystalline chord with warm analog sub bloom and airy glass harmonic tail.
   */
  function playStartup(force = false) {
    if (!force && (!prefs.enabled || !prefs.startupEnabled)) return;
    const warm = prefs.profile === "studio-warm";
    // Deep velvet sub root (F2 -> F3 bloom)
    playTone({ freq: 87.31, type: "sine", duration: 1.95, attack: 0.045, gain: 0.22, filterHz: 320, wet: 0.2 });
    playTone({ freq: 174.61, type: "triangle", duration: 1.85, attack: 0.04, gain: warm ? 0.14 : 0.11, filterHz: 900, wet: 0.35 });
    // Lush Fmaj9 glass chord (A3, C4, E4, G4, C5)
    const chord = [
      { f: 220.0, d: 0.02, g: 0.11 },
      { f: 261.63, d: 0.04, g: 0.12 },
      { f: 329.63, d: 0.065, g: 0.10 },
      { f: 392.0, d: 0.095, g: 0.09 },
      { f: 523.25, d: 0.13, g: 0.075 }
    ];
    chord.forEach(({ f, d, g }) => {
      playTone({ freq: f, type: "sine", duration: 1.75, attack: 0.035, gain: g, delay: d, filterHz: warm ? 2400 : 4800, wet: 0.55 });
    });
    // Crystalline glass top shimmer (G5 + A5)
    if (prefs.profile !== "minimal") {
      playTone({ freq: 783.99, type: "sine", duration: 1.25, attack: 0.08, gain: 0.042, delay: 0.16, filterHz: 6400, wet: 0.72 });
      playTone({ freq: 1046.5, type: "sine", duration: 1.05, attack: 0.11, gain: 0.024, delay: 0.22, filterHz: 7200, wet: 0.78 });
    }
  }

  function play(kind = "click") {
    if (!prefs.enabled) return;
    const k = String(kind || "click").toLowerCase();
    const warm = prefs.profile === "studio-warm";
    switch (k) {
      case "startup":
      case "boot":
        playStartup(false);
        break;
      case "pop":
      case "dock":
        playTone({ freq: 380, endFreq: 640, type: "sine", duration: 0.075, attack: 0.004, gain: 0.11, wet: 0.22 });
        playTone({ freq: 760, endFreq: 980, type: "sine", duration: 0.055, attack: 0.004, gain: 0.045, delay: 0.012, wet: 0.3 });
        break;
      case "open":
      case "launch":
        playTone({ freq: 329.63, endFreq: 440, type: "sine", duration: 0.16, attack: 0.008, gain: 0.11, wet: 0.38 });
        playTone({ freq: 523.25, endFreq: 659.25, type: "sine", duration: 0.19, attack: 0.012, gain: 0.08, delay: 0.035, wet: 0.45 });
        break;
      case "close":
      case "minimize":
        playTone({ freq: 520, endFreq: 260, type: "sine", duration: 0.13, attack: 0.005, gain: 0.095, filterHz: 1800, wet: 0.28 });
        break;
      case "notification":
      case "ping":
        playTone({ freq: 587.33, type: "sine", duration: 0.26, attack: 0.006, gain: 0.13, wet: 0.5 });
        playTone({ freq: 880.0, type: "sine", duration: 0.34, attack: 0.008, gain: 0.11, delay: 0.085, wet: 0.58 });
        playTone({ freq: 1174.66, type: "sine", duration: 0.28, attack: 0.01, gain: 0.045, delay: 0.12, wet: 0.65 });
        break;
      case "unlock":
      case "confirm":
        playTone({ freq: 392.0, type: "sine", duration: 0.22, attack: 0.008, gain: 0.11, wet: 0.42 });
        playTone({ freq: 523.25, type: "sine", duration: 0.26, attack: 0.01, gain: 0.10, delay: 0.055, wet: 0.48 });
        playTone({ freq: 659.25, type: "sine", duration: 0.32, attack: 0.012, gain: 0.08, delay: 0.11, wet: 0.55 });
        break;
      case "lock":
        playTone({ freq: 240, endFreq: 130, type: "triangle", duration: 0.09, attack: 0.003, gain: 0.13, filterHz: 1100, wet: 0.15 });
        playTone({ freq: 480, endFreq: 310, type: "sine", duration: 0.07, attack: 0.003, gain: 0.06, delay: 0.025, wet: 0.2 });
        break;
      case "error":
      case "warn":
        playTone({ freq: 185, endFreq: 155, type: "triangle", duration: 0.11, attack: 0.005, gain: 0.13, filterHz: 700, wet: 0.12 });
        playTone({ freq: 165, endFreq: 135, type: "triangle", duration: 0.13, attack: 0.005, gain: 0.11, delay: 0.09, filterHz: 650, wet: 0.12 });
        break;
      case "switch":
      case "toggle":
        playTone({ freq: warm ? 460 : 580, endFreq: warm ? 620 : 740, type: "sine", duration: 0.048, attack: 0.003, gain: 0.085, wet: 0.18 });
        break;
      case "click":
      case "tap":
      default:
        playTone({ freq: warm ? 520 : 680, endFreq: warm ? 380 : 480, type: "sine", duration: 0.036, attack: 0.002, gain: 0.065, filterHz: 2600, wet: 0.12 });
        break;
    }
  }

  // Wire into global Wippix audio hooks cleanly
  window.WippixProAudio = {
    play,
    playStartup,
    getPrefs: () => ({ ...prefs }),
    setPrefs: savePrefs
  };
  window.playWippixSound = play;
  window.playUISound = play;

  // Trigger pro startup chime once on boot when desktop entrance fires (respects startupEnabled)
  let startupPlayed = false;
  const origEntrance = window.playWippixDesktopEntrance;
  window.addEventListener("DOMContentLoaded", () => {
    const wrapped = window.playWippixDesktopEntrance;
    if (typeof wrapped === "function" && !wrapped.__proAudioWrapped) {
      const next = function (...args) {
        if (!startupPlayed) {
          startupPlayed = true;
          playStartup(false);
        }
        return wrapped.apply(this, args);
      };
      next.__proAudioWrapped = true;
      window.playWippixDesktopEntrance = next;
    } else if (!startupPlayed && typeof origEntrance === "function") {
      startupPlayed = true;
      playStartup(false);
    }
  });
})();
