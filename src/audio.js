// =============================================================================
// VIRTUOFFICE AUDIO ENGINE
// -----------------------------------------------------------------------------
// Procedural SFX/BGM plus the title/results music track.
// Audio starts only after a user gesture because browsers block autoplay.
// =============================================================================

import corporateBgmUrl from '../bgm/Corporate.mp3';

class VirtuOfficeAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.muted = false;
    this.bgmRunning = false;
    this.bgmTimer = null;
    this.noiseBuffer = null;
    this.titleBgm = new Audio(corporateBgmUrl);
    this.titleBgm.loop = true;
    this.titleBgm.preload = 'auto';
    this.titleBgm.volume = .34;
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.musicGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.master.gain.value = this.muted ? 0 : 0.82;
    this.musicGain.gain.value = 0.20;
    this.sfxGain.gain.value = 0.52;

    this.musicGain.connect(this.master);
    this.sfxGain.connect(this.master);
    this.master.connect(this.ctx.destination);

    this.noiseBuffer = this.makeNoiseBuffer(1.0);
    return this.ctx;
  }

  async unlock() {
    const ctx = this.ensure();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try { await ctx.resume(); } catch (_) {}
    }
    return ctx.state === 'running';
  }

  setMuted(value) {
    this.muted = Boolean(value);
    this.titleBgm.muted = this.muted;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.82, this.ctx.currentTime, 0.025);
    }
    return this.muted;
  }

  toggleMuted() {
    return this.setMuted(!this.muted);
  }

  isMuted() { return this.muted; }

  makeNoiseBuffer(seconds = 1) {
    if (!this.ctx) return null;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * seconds));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  tone({
    freq = 440,
    type = 'sine',
    duration = .12,
    volume = .16,
    when = 0,
    attack = .006,
    release = .06,
    destination = this.sfxGain,
    detune = 0,
    endFreq = null
  } = {}) {
    if (!this.ctx || !destination || this.muted) return;
    const now = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.detune.setValueAtTime(detune, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), now + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + release);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(now);
    osc.stop(now + duration + release + .03);
  }

  noise({ duration = .12, volume = .08, when = 0, cutoff = 3000, highpass = 120 } = {}) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime + when;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = cutoff;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = highpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(.0002, volume), now);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    src.connect(hp);
    hp.connect(lp);
    lp.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + .02);
  }

  chord(notes, when = 0, duration = .35, volume = .05, destination = this.musicGain, type = 'sine') {
    notes.forEach((freq, i) => this.tone({
      freq,
      type,
      duration,
      volume: volume / Math.max(1, notes.length * .65),
      when: when + i * .012,
      attack: .04,
      release: .28,
      destination
    }));
  }

  async startBgm() {
    await this.unlock();
    if (!this.ctx || this.bgmRunning) return;
    this.bgmRunning = true;
    this.scheduleBgmLoop();
  }

  async startTitleBgm() {
    await this.unlock();
    if (this.muted) return;
    this.bgmRunning = false;
    if (this.bgmTimer) clearTimeout(this.bgmTimer);
    this.bgmTimer = null;
    this.titleBgm.muted = false;
    this.titleBgm.volume = .34;
    try { await this.titleBgm.play(); } catch (_) {}
  }

  stopTitleBgm() {
    this.titleBgm.pause();
    this.titleBgm.currentTime = 0;
  }

  scheduleBgmLoop() {
    if (!this.bgmRunning || !this.ctx) return;

    // Soft office-tech loop in C major / A minor. The sparse arrangement keeps
    // speech prompts and interaction SFX audible during gameplay.
    const t = .08;
    const progression = [
      [130.81, 164.81, 196.00], // C3 E3 G3
      [110.00, 130.81, 164.81], // A2 C3 E3
      [146.83, 174.61, 220.00], // D3 F3 A3
      [98.00, 123.47, 146.83]   // G2 B2 D3-ish
    ];

    progression.forEach((ch, i) => {
      const base = t + i * 1.0;
      this.chord(ch, base, .58, .042, this.musicGain, 'sine');
      this.tone({ freq: ch[0] * 2, type: 'triangle', duration: .12, volume: .018, when: base + .50, attack: .01, release: .12, destination: this.musicGain });
      this.tone({ freq: ch[1] * 2, type: 'triangle', duration: .10, volume: .014, when: base + .74, attack: .01, release: .10, destination: this.musicGain });
    });

    this.bgmTimer = window.setTimeout(() => this.scheduleBgmLoop(), 3920);
  }

  stopBgm() {
    this.bgmRunning = false;
    if (this.bgmTimer) clearTimeout(this.bgmTimer);
    this.bgmTimer = null;
    this.stopTitleBgm();
  }

  async playSfx(name) {
    await this.unlock();
    if (!this.ctx || this.muted) return;

    switch (name) {
      case 'ui_click':
        this.tone({ freq: 520, type: 'triangle', duration: .045, volume: .10, endFreq: 680 });
        break;
      case 'ui_cancel':
        this.tone({ freq: 360, type: 'sine', duration: .08, volume: .08, endFreq: 250 });
        break;
      case 'npc':
        this.tone({ freq: 260, type: 'triangle', duration: .07, volume: .075 });
        this.tone({ freq: 330, type: 'triangle', duration: .07, volume: .065, when: .075 });
        break;
      case 'pc_power':
        this.tone({ freq: 90, type: 'sine', duration: .32, volume: .11, endFreq: 240 });
        this.tone({ freq: 880, type: 'sine', duration: .06, volume: .045, when: .28 });
        break;
      case 'inspect':
        this.tone({ freq: 720, type: 'sine', duration: .07, volume: .07 });
        this.tone({ freq: 940, type: 'sine', duration: .05, volume: .05, when: .06 });
        break;
      case 'cable':
        this.noise({ duration: .05, volume: .05, cutoff: 2500, highpass: 500 });
        this.tone({ freq: 180, type: 'square', duration: .045, volume: .05, when: .035 });
        break;
      case 'console':
        this.tone({ freq: 440, type: 'square', duration: .035, volume: .055 });
        this.tone({ freq: 590, type: 'square', duration: .035, volume: .04, when: .045 });
        break;
      case 'folder':
        this.noise({ duration: .14, volume: .055, cutoff: 5200, highpass: 800 });
        this.tone({ freq: 460, type: 'sine', duration: .035, volume: .035, when: .03 });
        break;
      case 'printer':
        this.noise({ duration: .18, volume: .06, cutoff: 1700, highpass: 80 });
        [0, .07, .14, .22].forEach((w, i) => this.tone({ freq: 115 + i * 12, type: 'square', duration: .04, volume: .035, when: w }));
        break;
      case 'move':
        this.noise({ duration: .08, volume: .045, cutoff: 900, highpass: 50 });
        this.tone({ freq: 105, type: 'sine', duration: .10, volume: .07, endFreq: 72 });
        break;
      case 'place':
        this.tone({ freq: 185, type: 'triangle', duration: .07, volume: .075, endFreq: 135 });
        this.tone({ freq: 480, type: 'sine', duration: .035, volume: .035, when: .05 });
        break;
      case 'bottle':
        this.tone({ freq: 780, type: 'sine', duration: .045, volume: .06 });
        this.noise({ duration: .07, volume: .025, cutoff: 6000, highpass: 1600 });
        this.tone({ freq: 1120, type: 'sine', duration: .05, volume: .035, when: .055 });
        break;
      case 'box':
        this.noise({ duration: .12, volume: .055, cutoff: 850, highpass: 70 });
        this.tone({ freq: 82, type: 'sine', duration: .11, volume: .07, endFreq: 64 });
        break;
      case 'phone':
        this.tone({ freq: 720, type: 'sine', duration: .05, volume: .065 });
        this.tone({ freq: 960, type: 'sine', duration: .07, volume: .06, when: .075 });
        this.tone({ freq: 1220, type: 'sine', duration: .09, volume: .045, when: .15 });
        break;
      case 'shutdown':
        this.tone({ freq: 520, type: 'sine', duration: .16, volume: .065, endFreq: 180 });
        this.tone({ freq: 130, type: 'sine', duration: .26, volume: .055, when: .10, endFreq: 55 });
        break;
      case 'check':
        this.tone({ freq: 920, type: 'triangle', duration: .045, volume: .065 });
        this.tone({ freq: 1240, type: 'triangle', duration: .06, volume: .04, when: .05 });
        break;
      case 'error':
        this.tone({ freq: 165, type: 'sawtooth', duration: .13, volume: .08, endFreq: 118 });
        this.tone({ freq: 115, type: 'square', duration: .09, volume: .035, when: .06 });
        break;
      case 'success':
        [523.25, 659.25, 783.99].forEach((f, i) => this.tone({ freq: f, type: 'sine', duration: .12, volume: .065, when: i * .075 }));
        break;
      case 'level_complete':
        [392.00, 523.25, 659.25, 783.99].forEach((f, i) => this.tone({ freq: f, type: 'triangle', duration: .18, volume: .07, when: i * .085, release: .18 }));
        break;
      case 'result':
        this.chord([261.63, 329.63, 392.00, 493.88], 0, .65, .18, this.sfxGain, 'sine');
        this.tone({ freq: 1046.5, type: 'sine', duration: .24, volume: .05, when: .28, release: .35 });
        break;
      default:
        this.playSfx('ui_click');
        break;
    }
  }

  interactionSound(targetId = '') {
    const id = String(targetId).toLowerCase();
    if (id === 'boss' || id === 'raka' || id === 'mira' || id === 'senior' || id === 'junior' || id === 'hungry_npc') return 'npc';
    if (id === 'main_pc') return 'pc_power';
    if (id.includes('monitor') || id.includes('power_panel')) return 'inspect';
    if (id.includes('hdmi') || id === 'power_cable') return 'cable';
    if (id.includes('strategy_')) return 'console';
    if (id.startsWith('file_')) return 'folder';
    if (id.startsWith('printer_')) return 'printer';
    if (id.startsWith('layout_')) return 'move';
    if (id.startsWith('accessory_')) return 'place';
    if (id.includes('water_bottle')) return 'bottle';
    if (id.startsWith('box_')) return 'box';
    if (id === 'smartphone') return 'phone';
    if (id === 'shutdown_button') return 'shutdown';
    if (id.startsWith('check_')) return 'check';
    return 'ui_click';
  }

  async playInteraction(targetId) {
    return this.playSfx(this.interactionSound(targetId));
  }
}

export const audio = new VirtuOfficeAudio();
