import type { GameSettings } from '../game/settings';
import { MUSIC_CHORDS, midiToFreq, pickBellPhrase } from './music';

type SfxName =
  | 'create'
  | 'upgrade'
  | 'research'
  | 'researchDone'
  | 'stabilise'
  | 'anomaly'
  | 'discovery'
  | 'event'
  | 'success'
  | 'danger'
  | 'decide'
  | 'terminate'
  | 'achievement'
  | 'merge';

/**
 * Procedural Web Audio soundscape. No audio files are needed.
 *
 * The graph is kept small and gentle so it runs cleanly on phone speakers:
 * - A slow eight-chord D minor progression with one warm wave per pad tone,
 *   a soft bass an octave above the chord root and a quiet high halo.
 * - Sparse bell phrases in harmony through a simple low-passed echo.
 * - A seamless, low-level noise bed with no running modulators.
 * - A quiet fifth drone that follows stability and load.
 *
 * There is no convolution reverb, compressor or filter modulation loop: these
 * are the costly parts that tend to underrun and crackle on small devices.
 * The context asks for a larger buffer (latencyHint 'playback'), the master
 * chain trims rumble below 60 Hz and softens the top end, and audio stays
 * silent until a user gesture calls unlock().
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private melodyBus: GainNode | null = null;
  private delayInput: GainNode | null = null;
  private tensionGain: GainNode | null = null;
  private tensionFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private activePadFilter: BiquadFilterNode | null = null;
  private padWave: PeriodicWave | null = null;
  private bellWave: PeriodicWave | null = null;
  private started = false;
  private settings: GameSettings;
  private tension = 0.1;
  private pulseTimer: number | null = null;
  private pulseIndex = 0;
  private musicTimer: number | null = null;
  private nextChordAt = 0;
  private nextBellAt = 0;
  private chordIndex = 0;
  private currentChordTones: number[] = MUSIC_CHORDS[0].tones;
  private moodMenu = true;

  constructor(settings: GameSettings) {
    this.settings = { ...settings };
  }

  get isStarted(): boolean {
    return this.started;
  }

  get isRunning(): boolean {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    if (!this.ctx || !this.musicBus || !this.sfxBus || !this.uiBus || !this.master) return;
    const now = this.ctx.currentTime;
    const masterLevel = settings.muted ? 0 : 0.85;
    this.master.gain.setTargetAtTime(masterLevel, now, 0.06);
    this.musicBus.gain.setTargetAtTime(settings.music * 0.62, now, 0.1);
    this.sfxBus.gain.setTargetAtTime(settings.sfx * 0.65, now, 0.06);
    this.uiBus.gain.setTargetAtTime(settings.ui * 0.5, now, 0.06);
    this.applyTexture(now);
  }

  /** Soft style mutes everything except the slow pads: bells, pulse, noise bed and tension drone fade out. */
  private applyTexture(now: number): void {
    const soft = this.settings.musicStyle === 'soft';
    if (this.melodyBus) this.melodyBus.gain.setTargetAtTime(soft ? 0 : 1, now, 0.15);
    if (this.noiseGain) this.noiseGain.gain.setTargetAtTime(soft ? 0 : 0.018 + this.tension * 0.03, now, soft ? 0.4 : 1.8);
    if (this.tensionGain) this.tensionGain.gain.setTargetAtTime(soft ? 0 : this.tension * 0.18, now, soft ? 0.4 : 2.0);
  }

  /** Call only from a user gesture (click / key press / pointer down). */
  async unlock(): Promise<void> {
    if (this.started) {
      if (this.ctx && this.ctx.state === 'suspended') {
        try {
          await this.ctx.resume();
        } catch {
          // Browser may still refuse; ignore silently.
        }
      }
      return;
    }
    try {
      const Ctor: typeof AudioContext | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      let ctx: AudioContext;
      try {
        // A larger playback buffer gives the phone more time per block, which
        // avoids the dropouts that sound like crackle. Latency does not matter here.
        ctx = new Ctor({ latencyHint: 'playback' });
      } catch {
        ctx = new Ctor();
      }
      this.ctx = ctx;
      this.buildGraph(ctx);
      this.started = true;
      this.applySettings(this.settings);
      if (ctx.state === 'suspended') await ctx.resume();
      this.startPulse();
      this.startMusic();
    } catch {
      // Audio is a progressive enhancement; the game works without it.
      this.started = false;
    }
  }

  /** Current pad brightness in Hz; tension darkens the pad. */
  private padBrightness(): number {
    if (this.moodMenu) return 900;
    return 900 - this.tension * 240;
  }

  private setWave(osc: OscillatorNode, wave: PeriodicWave | null, fallback: OscillatorType): void {
    if (wave) osc.setPeriodicWave(wave);
    else osc.type = fallback;
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.settings.muted ? 0 : 0.85;

    // Speaker-friendly master chain: trim rumble below 60 Hz and soften the top
    // end. Levels are set low enough that no limiter is needed.
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 60;
    lowCut.Q.value = 0.5;
    const softTop = ctx.createBiquadFilter();
    softTop.type = 'lowpass';
    softTop.frequency.value = 6500;
    softTop.Q.value = 0.4;
    master.connect(lowCut);
    lowCut.connect(softTop);
    softTop.connect(ctx.destination);
    this.master = master;

    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const ui = ctx.createGain();
    music.gain.value = this.settings.music * 0.62;
    sfx.gain.value = this.settings.sfx * 0.65;
    ui.gain.value = this.settings.ui * 0.5;
    music.connect(master);
    sfx.connect(master);
    ui.connect(master);
    this.musicBus = music;
    this.sfxBus = sfx;
    this.uiBus = ui;

    // Gate for bells, their echo and the game pulse. Fades to zero in Soft style.
    const melodyBus = ctx.createGain();
    melodyBus.gain.value = this.settings.musicStyle === 'soft' ? 0 : 1;
    melodyBus.connect(music);
    this.melodyBus = melodyBus;

    // Warm timbres built from a few harmonics, so each note needs one oscillator.
    try {
      this.padWave = ctx.createPeriodicWave(
        new Float32Array([0, 0, 0, 0, 0, 0]),
        new Float32Array([0, 1, 0.28, 0.1, 0.04, 0.015]),
      );
      this.bellWave = ctx.createPeriodicWave(
        new Float32Array([0, 0, 0, 0]),
        new Float32Array([0, 1, 0.2, 0.05]),
      );
    } catch {
      this.padWave = null;
      this.bellWave = null;
    }

    // Simple echo for bell notes: one delay with a soft low-pass in the feedback path.
    try {
      const delayInput = ctx.createGain();
      delayInput.gain.value = 1;
      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = 0.42;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.26;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1500;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.3;
      delayInput.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(delayWet);
      delayWet.connect(melodyBus);
      this.delayInput = delayInput;
    } catch {
      this.delayInput = null;
    }

    // Quiet airy noise bed. A short seamless loop with one gentle low-pass and
    // no running modulators. The tail is crossfaded into the start so the loop
    // has no click at the seam.
    try {
      const rate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(rate * 3));
      const fade = Math.min(Math.floor(rate * 0.25), Math.floor(length / 4));
      const buffer = ctx.createBuffer(1, length, rate);
      const raw = new Float32Array(length + fade);
      let last = 0;
      for (let i = 0; i < raw.length; i += 1) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        raw[i] = last * 1.8;
      }
      const data = buffer.getChannelData(0);
      data.set(raw.subarray(0, length));
      for (let k = 0; k < fade; k += 1) {
        const x = k / fade;
        data[length - fade + k] = raw[length - fade + k] * (1 - x) + raw[k] * x;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'lowpass';
      nFilter.frequency.value = 520;
      nFilter.Q.value = 0.4;
      const nGain = ctx.createGain();
      nGain.gain.value = this.settings.musicStyle === 'soft' ? 0 : 0.018 + this.tension * 0.03;
      src.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(music);
      src.start();
      this.noiseGain = nGain;
    } catch {
      // Noise bed is optional.
    }

    // Tension layer: a quiet warm fifth drone (A3 + D4) that swells with
    // instability. It is consonant with every chord, so high tension adds
    // weight instead of roughness.
    const tensionGain = ctx.createGain();
    tensionGain.gain.value = this.settings.musicStyle === 'soft' ? 0 : this.tension * 0.18;
    tensionGain.connect(music);
    this.tensionGain = tensionGain;
    const t1 = ctx.createOscillator();
    this.setWave(t1, this.padWave, 'triangle');
    t1.frequency.value = 220; // A3
    const t2 = ctx.createOscillator();
    t2.type = 'sine';
    t2.frequency.value = 293.66; // D4
    t2.detune.value = 4;
    const tFilter = ctx.createBiquadFilter();
    tFilter.type = 'lowpass';
    tFilter.frequency.value = 480 + this.tension * 320;
    tFilter.Q.value = 0.4;
    this.tensionFilter = tFilter;
    const tGain1 = ctx.createGain();
    tGain1.gain.value = 0.05;
    const tGain2 = ctx.createGain();
    tGain2.gain.value = 0.045;
    t1.connect(tGain1);
    t2.connect(tGain2);
    tGain1.connect(tFilter);
    tGain2.connect(tFilter);
    tFilter.connect(tensionGain);
    t1.start();
    t2.start();
  }

  // ── Generative ambient music ───────────────────────────────────────────────

  private startMusic(): void {
    if (this.musicTimer !== null || !this.ctx) return;
    this.nextChordAt = this.ctx.currentTime + 0.4;
    this.nextBellAt = this.ctx.currentTime + 3.0;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 250);
    this.scheduleMusic();
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.isRunning) return;
    const now = ctx.currentTime;
    // After a throttled tab or a busy frame, skip missed slots instead of
    // bunching notes in the past (which causes clicks).
    if (this.nextChordAt < now + 0.05) this.nextChordAt = now + 0.3;
    if (this.nextBellAt < now + 0.05) this.nextBellAt = now + 0.4;
    const horizon = now + 2.2;

    while (this.nextChordAt < horizon) {
      this.scheduleChord(this.nextChordAt);
      this.nextChordAt += this.moodMenu ? 10.5 : 9.0;
    }
    if (this.settings.musicStyle !== 'soft') {
      while (this.nextBellAt < horizon) {
        this.scheduleBellPhrase(this.nextBellAt);
        const slow = this.moodMenu ? 1.3 : 1 + this.tension * 0.45;
        this.nextBellAt += (2.2 + Math.random() * 2.6) * slow;
      }
    }
  }

  private scheduleChord(when: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus) return;
    const chord = MUSIC_CHORDS[this.chordIndex % MUSIC_CHORDS.length];
    this.chordIndex += 1;
    this.currentChordTones = chord.tones;
    const hold = this.moodMenu ? 10.5 : 9.0;
    const attack = 3.2;
    const release = 4.8;
    const end = when + hold + release;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.linearRampToValueAtTime(1, when + attack);
    out.gain.setValueAtTime(1, when + hold);
    out.gain.linearRampToValueAtTime(0.0001, when + hold + release);
    out.connect(this.musicBus);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.padBrightness();
    filter.Q.value = 0.5;
    filter.connect(out);
    this.activePadFilter = filter;

    // Soft bass root, one octave above the stored root so phone speakers stay clean.
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = midiToFreq(chord.root + 12);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.09;
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(when);
    sub.stop(end + 0.2);

    // Warm pad: one oscillator per chord tone, slightly detuned and spread across stereo.
    chord.tones.forEach((midi, i) => {
      const pan = ctx.createStereoPanner();
      const side = i % 2 === 0 ? 1 : -1;
      pan.pan.value = side * (0.18 + (i / Math.max(1, chord.tones.length)) * 0.28);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 0.055 - Math.min(0.015, i * 0.003);
      const osc = ctx.createOscillator();
      this.setWave(osc, this.padWave, 'triangle');
      osc.frequency.value = midiToFreq(midi);
      osc.detune.value = i % 2 === 0 ? -5 : 5;
      osc.connect(voiceGain);
      voiceGain.connect(pan);
      pan.connect(filter);
      osc.start(when);
      osc.stop(end + 0.2);
    });

    // Quiet high halo an octave above the top chord tone for an airy harmony.
    const top = chord.tones[chord.tones.length - 1] + 12;
    const halo = ctx.createOscillator();
    halo.type = 'sine';
    halo.frequency.value = midiToFreq(top);
    halo.detune.value = 3;
    const haloGain = ctx.createGain();
    haloGain.gain.value = 0.012;
    const haloPan = ctx.createStereoPanner();
    haloPan.pan.value = -0.2;
    halo.connect(haloGain);
    haloGain.connect(haloPan);
    haloPan.connect(filter);
    halo.start(when);
    halo.stop(end + 0.2);
  }

  private scheduleBellPhrase(when: number): void {
    const chord = MUSIC_CHORDS.find((c) => c.tones === this.currentChordTones) ?? MUSIC_CHORDS[0];
    const allowPair = this.moodMenu ? Math.random() < 0.4 : Math.random() < 0.75;
    const phrase = pickBellPhrase(chord, Math.random, allowPair);
    for (const note of phrase) this.playBell(note.midi, when + note.offset, note.velocity);
  }

  private playBell(midi: number, when: number, velocity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.melodyBus || !ctx.createStereoPanner) return;
    const freq = midiToFreq(Math.max(60, Math.min(96, midi)));
    const duration = this.moodMenu ? 3.8 : 3.2;
    const peak = 0.05 * velocity;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + 0.06);
    out.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 0.9 - 0.45;
    out.connect(pan);
    pan.connect(this.melodyBus);
    if (this.delayInput) pan.connect(this.delayInput);

    const fundamental = ctx.createOscillator();
    this.setWave(fundamental, this.bellWave, 'sine');
    fundamental.frequency.value = freq;
    fundamental.connect(out);

    // Soft fifth above adds a gentle bell harmony.
    const fifth = ctx.createOscillator();
    fifth.type = 'sine';
    fifth.frequency.value = freq * 1.5;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.09;
    fifth.connect(fifthGain);
    fifthGain.connect(out);

    fundamental.start(when);
    fifth.start(when);
    fundamental.stop(when + duration + 0.08);
    fifth.stop(when + duration + 0.08);
  }

  private startPulse(): void {
    if (this.pulseTimer !== null) return;
    this.pulseTimer = window.setInterval(() => {
      if (!this.isRunning || !this.melodyBus || !this.ctx) return;
      if (this.moodMenu || this.settings.musicStyle === 'soft') return;
      // A soft sonar ping in D minor that becomes a touch more present with tension.
      const notes = [293.66, 349.23, 392.0, 440.0, 392.0, 349.23];
      const note = notes[this.pulseIndex % notes.length];
      this.pulseIndex += 1;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note, t);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.012 + this.tension * 0.015, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
      osc.connect(g);
      g.connect(this.melodyBus);
      osc.start(t);
      osc.stop(t + 2.2);
    }, 2600);
  }

  /** Menu = calm ambient mode. In game, tension follows stability and load. */
  setMood(menu: boolean, stability = 100, loadRatio = 0.2): void {
    this.moodMenu = menu;
    if (menu) {
      this.tension = 0.08;
    } else {
      const fromStability = Math.max(0, (78 - stability) / 78);
      const fromLoad = Math.max(0, (loadRatio - 0.72) / 0.35);
      this.tension = Math.min(1, Math.max(0, Math.max(fromStability, fromLoad) * 0.9 + 0.05));
    }
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const t = this.tension;
    if (this.activePadFilter) this.activePadFilter.frequency.setTargetAtTime(this.padBrightness(), now, 2.0);
    if (this.tensionFilter) this.tensionFilter.frequency.setTargetAtTime(480 + t * 320, now, 2.0);
    this.applyTexture(now);
  }

  // ── Interface sounds ────────────────────────────────────────────────────────

  private blip(
    bus: GainNode | null,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.08,
    delay = 0,
  ): void {
    if (!this.ctx || !bus || !this.isRunning) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t + duration);
    const g = ctx.createGain();
    const attack = Math.min(0.03, duration * 0.35);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(g);
    g.connect(bus);
    osc.start(t);
    osc.stop(t + duration + 0.03);
  }

  private noiseSweep(bus: GainNode | null, duration: number, fromFreq: number, toFreq: number, volume = 0.06, delay = 0): void {
    if (!this.ctx || !bus || !this.isRunning) return;
    try {
      const ctx = this.ctx;
      const t = ctx.currentTime + delay;
      const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.8;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.0;
      filter.frequency.setValueAtTime(fromFreq, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, toFreq), t + duration);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(volume, t + duration * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      src.connect(filter);
      filter.connect(g);
      g.connect(bus);
      src.start(t);
      src.stop(t + duration + 0.05);
    } catch {
      // Ignore buffer errors.
    }
  }

  uiClick(): void {
    this.blip(this.uiBus, 720, 560, 0.06, 'sine', 0.06);
  }

  uiTab(): void {
    this.blip(this.uiBus, 480, 620, 0.065, 'triangle', 0.05);
  }

  uiDeny(): void {
    this.blip(this.uiBus, 220, 165, 0.13, 'triangle', 0.06);
  }

  uiToggle(on: boolean): void {
    this.blip(this.uiBus, on ? 520 : 620, on ? 740 : 400, 0.07, 'sine', 0.05);
  }

  playSfx(name: SfxName): void {
    if (!this.ctx || !this.sfxBus || !this.isRunning) return;
    const bus = this.sfxBus;
    switch (name) {
      case 'create':
        this.blip(bus, 392, 587.33, 0.28, 'sine', 0.085);
        this.blip(bus, 587.33, 880, 0.32, 'sine', 0.06, 0.09);
        this.noiseSweep(bus, 0.4, 500, 1800, 0.022);
        break;
      case 'upgrade':
        this.blip(bus, 523.25, 783.99, 0.16, 'triangle', 0.08);
        this.blip(bus, 783.99, 1046.5, 0.18, 'sine', 0.045, 0.07);
        break;
      case 'merge':
        this.blip(bus, 329.63, 220, 0.35, 'sine', 0.07);
        this.blip(bus, 246.94, 329.63, 0.45, 'sine', 0.06, 0.18);
        break;
      case 'research':
        this.blip(bus, 440, 660, 0.14, 'sine', 0.06);
        this.blip(bus, 660, 880, 0.18, 'sine', 0.045, 0.08);
        break;
      case 'researchDone':
        this.blip(bus, 523.25, 523.25, 0.18, 'sine', 0.075);
        this.blip(bus, 659.25, 659.25, 0.18, 'sine', 0.075, 0.12);
        this.blip(bus, 783.99, 1046.5, 0.5, 'sine', 0.075, 0.24);
        break;
      case 'stabilise':
        this.noiseSweep(bus, 0.45, 1200, 240, 0.032);
        this.blip(bus, 660, 440, 0.35, 'sine', 0.055);
        break;
      case 'anomaly':
        this.blip(bus, 196, 155.56, 0.32, 'triangle', 0.045);
        this.blip(bus, 196, 155.56, 0.32, 'triangle', 0.045, 0.42);
        this.blip(bus, 110, 110, 0.6, 'sine', 0.07);
        break;
      case 'discovery':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.blip(bus, f, f * 1.01, 0.5, 'sine', 0.05, i * 0.11));
        this.noiseSweep(bus, 0.7, 2400, 5200, 0.014, 0.1);
        break;
      case 'event':
        this.blip(bus, 293.66, 293.66, 0.5, 'triangle', 0.06);
        this.blip(bus, 440, 440, 0.6, 'sine', 0.045, 0.16);
        break;
      case 'decide':
        this.blip(bus, 220, 220, 0.9, 'sine', 0.075);
        this.blip(bus, 329.63, 329.63, 0.9, 'sine', 0.045, 0.02);
        this.noiseSweep(bus, 0.6, 900, 300, 0.024);
        break;
      case 'success':
        this.blip(bus, 440, 554.37, 0.2, 'sine', 0.07);
        this.blip(bus, 554.37, 659.25, 0.3, 'sine', 0.06, 0.14);
        break;
      case 'achievement':
        [440, 554.37, 659.25, 880].forEach((f, i) => this.blip(bus, f, f, 0.42, 'triangle', 0.05, i * 0.09));
        break;
      case 'danger':
        this.blip(bus, 130.81, 98, 0.7, 'sine', 0.075);
        this.blip(bus, 196, 174.61, 0.4, 'triangle', 0.03, 0.05);
        break;
      case 'terminate':
        this.blip(bus, 330, 110, 0.55, 'triangle', 0.07);
        this.noiseSweep(bus, 0.4, 700, 150, 0.024);
        break;
    }
  }

  dispose(): void {
    if (this.pulseTimer !== null) window.clearInterval(this.pulseTimer);
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.pulseTimer = null;
    this.musicTimer = null;
    try {
      this.ctx?.close();
    } catch {
      // Ignore.
    }
    this.started = false;
    this.ctx = null;
  }
}
