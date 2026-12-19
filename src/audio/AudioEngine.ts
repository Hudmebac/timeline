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
 * Ambient music is generated live: a slow four-chord D minor progression with
 * warm detuned pads, a soft sub voice, sparse bell melodies through stereo
 * echo and a generated reverb, plus an airy noise bed. A dissonant tension
 * layer follows global stability and load. Audio stays silent until a user
 * gesture calls unlock().
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private uiBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delayInput: GainNode | null = null;
  private tensionGain: GainNode | null = null;
  private tensionFilter: BiquadFilterNode | null = null;
  private noiseGain: GainNode | null = null;
  private activePadFilter: BiquadFilterNode | null = null;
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
    const mute = settings.muted ? 0 : 1;
    this.master.gain.setTargetAtTime(mute, now, 0.05);
    this.musicBus.gain.setTargetAtTime(settings.music * 0.8, now, 0.08);
    this.sfxBus.gain.setTargetAtTime(settings.sfx * 0.8, now, 0.05);
    this.uiBus.gain.setTargetAtTime(settings.ui * 0.55, now, 0.05);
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
      const ctx = new Ctor();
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

  private makeReverbImpulse(ctx: AudioContext, seconds = 3.4, decay = 2.9): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        // Slightly dark noise tail: a one-pole lowpass keeps the reverb warm.
        last = last * 0.55 + white * 0.45;
        data[i] = last * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  /** Current pad brightness in Hz; tension darkens the pad while adding dissonance. */
  private padBrightness(): number {
    if (this.moodMenu) return 900;
    return 900 - this.tension * 260;
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.settings.muted ? 0 : 1;
    // Gentle limiter keeps overlapping pads and bells from clipping.
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 20;
    compressor.ratio.value = 3;
    compressor.attack.value = 0.01;
    compressor.release.value = 0.3;
    master.connect(compressor);
    compressor.connect(ctx.destination);
    this.master = master;

    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const ui = ctx.createGain();
    music.connect(master);
    sfx.connect(master);
    ui.connect(master);
    this.musicBus = music;
    this.sfxBus = sfx;
    this.uiBus = ui;

    // Generated reverb: instruments send a copy here, the wet signal returns to the music bus.
    try {
      const convolver = ctx.createConvolver();
      convolver.buffer = this.makeReverbImpulse(ctx);
      const wet = ctx.createGain();
      wet.gain.value = 0.36;
      const reverbSend = ctx.createGain();
      reverbSend.gain.value = 1;
      reverbSend.connect(convolver);
      convolver.connect(wet);
      wet.connect(music);
      this.reverbSend = reverbSend;
    } catch {
      this.reverbSend = null;
    }

    // Stereo echo for bell notes, with a soft lowpass in the feedback path.
    try {
      const delayInput = ctx.createGain();
      delayInput.gain.value = 1;
      const delay = ctx.createDelay(1.5);
      delay.delayTime.value = 0.42;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.3;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1900;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.36;
      delayInput.connect(delay);
      delay.connect(delayFilter);
      delayFilter.connect(feedback);
      feedback.connect(delay);
      delayFilter.connect(delayWet);
      delayWet.connect(music);
      if (this.reverbSend) delayWet.connect(this.reverbSend);
      this.delayInput = delayInput;
    } catch {
      this.delayInput = null;
    }

    // Airy cosmic noise bed with slow filter and gain motion.
    try {
      const length = Math.max(1, Math.floor(ctx.sampleRate * 4));
      const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
      for (let channel = 0; channel < 2; channel += 1) {
        const data = buffer.getChannelData(channel);
        let last = 0;
        for (let i = 0; i < length; i += 1) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.0;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 480;
      nFilter.Q.value = 0.5;
      const nGain = ctx.createGain();
      nGain.gain.value = 0.045 + this.tension * 0.075;
      src.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(music);
      if (this.reverbSend) nGain.connect(this.reverbSend);
      const airLfo = ctx.createOscillator();
      airLfo.frequency.value = 0.021;
      const airLfoGain = ctx.createGain();
      airLfoGain.gain.value = 160;
      airLfo.connect(airLfoGain);
      airLfoGain.connect(nFilter.frequency);
      airLfo.start();
      const gainLfo = ctx.createOscillator();
      gainLfo.frequency.value = 0.033;
      const gainLfoDepth = ctx.createGain();
      gainLfoDepth.gain.value = 0.018;
      gainLfo.connect(gainLfoDepth);
      gainLfoDepth.connect(nGain.gain);
      gainLfo.start();
      src.start();
      this.noiseGain = nGain;
    } catch {
      // Noise bed is optional.
    }

    // Tension layer: a quiet dissonant pair that rises with instability.
    const tensionGain = ctx.createGain();
    tensionGain.gain.value = this.tension * 0.32;
    tensionGain.connect(music);
    if (this.reverbSend) tensionGain.connect(this.reverbSend);
    this.tensionGain = tensionGain;
    const t1 = ctx.createOscillator();
    t1.type = 'sawtooth';
    t1.frequency.value = 311.13; // Eb4
    const t2 = ctx.createOscillator();
    t2.type = 'sine';
    t2.frequency.value = 329.63; // E4
    const tFilter = ctx.createBiquadFilter();
    tFilter.type = 'lowpass';
    tFilter.frequency.value = 760 + this.tension * 520;
    tFilter.Q.value = 0.7;
    this.tensionFilter = tFilter;
    const tGain1 = ctx.createGain();
    tGain1.gain.value = 0.04;
    const tGain2 = ctx.createGain();
    tGain2.gain.value = 0.055;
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
    this.nextChordAt = this.ctx.currentTime + 0.35;
    this.nextBellAt = this.ctx.currentTime + 2.8;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 220);
    this.scheduleMusic();
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.isRunning) return;
    const now = ctx.currentTime;
    // After a throttled background tab, skip past missed slots instead of bunching them.
    if (this.nextChordAt < now - 0.5) this.nextChordAt = now + 0.2;
    if (this.nextBellAt < now - 0.5) this.nextBellAt = now + 1.0;
    const horizon = now + 1.4;

    while (this.nextChordAt < horizon) {
      this.scheduleChord(this.nextChordAt);
      this.nextChordAt += this.moodMenu ? 10.5 : 9.0;
    }
    while (this.nextBellAt < horizon) {
      this.scheduleBellPhrase(this.nextBellAt);
      const slow = this.moodMenu ? 1.3 : 1 + this.tension * 0.45;
      this.nextBellAt += (1.9 + Math.random() * 2.5) * slow;
    }
  }

  private scheduleChord(when: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.reverbSend) return;
    const chord = MUSIC_CHORDS[this.chordIndex % MUSIC_CHORDS.length];
    this.chordIndex += 1;
    this.currentChordTones = chord.tones;
    const hold = this.moodMenu ? 10.5 : 9.0;
    const attack = 2.6;
    const release = 4.2;
    const end = when + hold + release;

    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.linearRampToValueAtTime(1, when + attack);
    out.gain.setValueAtTime(1, when + hold);
    out.gain.linearRampToValueAtTime(0.0001, when + hold + release);
    out.connect(this.musicBus);
    out.connect(this.reverbSend);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.padBrightness();
    filter.Q.value = 0.7;
    filter.connect(out);
    this.activePadFilter = filter;

    // Slow filter motion gives each chord a breathing, living feel.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045 + Math.random() * 0.035;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 170;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(when);
    lfo.stop(end + 0.2);

    // Soft sub/bass root.
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = midiToFreq(chord.root);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.11;
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(when);
    sub.stop(end + 0.2);

    // Warm pad: two slightly detuned oscillators per chord tone, spread across stereo.
    chord.tones.forEach((midi, i) => {
      const pan = ctx.createStereoPanner();
      const side = i % 2 === 0 ? 1 : -1;
      pan.pan.value = side * (0.16 + (i / Math.max(1, chord.tones.length)) * 0.3);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 0.04 + (i === 0 ? 0.012 : 0);
      const saw = ctx.createOscillator();
      saw.type = 'sawtooth';
      saw.frequency.value = midiToFreq(midi);
      saw.detune.value = -5 - i * 1.2;
      const tri = ctx.createOscillator();
      tri.type = 'triangle';
      tri.frequency.value = midiToFreq(midi);
      tri.detune.value = 6 + i * 1.1;
      const triGain = ctx.createGain();
      triGain.gain.value = 0.65;
      saw.connect(voiceGain);
      tri.connect(triGain);
      triGain.connect(voiceGain);
      voiceGain.connect(pan);
      pan.connect(filter);
      saw.start(when);
      tri.start(when);
      saw.stop(end + 0.2);
      tri.stop(end + 0.2);
    });
  }

  private scheduleBellPhrase(when: number): void {
    const chord = MUSIC_CHORDS.find((c) => c.tones === this.currentChordTones) ?? MUSIC_CHORDS[0];
    const allowPair = this.moodMenu ? Math.random() < 0.35 : true;
    const phrase = pickBellPhrase(chord, Math.random, allowPair);
    for (const note of phrase) this.playBell(note.midi, when + note.offset, note.velocity);
  }

  private playBell(midi: number, when: number, velocity: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !ctx.createStereoPanner) return;
    const freq = midiToFreq(Math.max(60, Math.min(96, midi)));
    const duration = this.moodMenu ? 3.2 : 2.5;
    const peak = 0.062 * velocity;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + 0.018);
    out.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 0.9 - 0.45;
    out.connect(pan);
    pan.connect(this.musicBus);
    if (this.reverbSend) pan.connect(this.reverbSend);
    if (this.delayInput) pan.connect(this.delayInput);

    const fundamental = ctx.createOscillator();
    fundamental.type = 'sine';
    fundamental.frequency.value = freq;
    const fGain = ctx.createGain();
    fGain.gain.value = 0.72;
    fundamental.connect(fGain);
    fGain.connect(out);

    const overtone = ctx.createOscillator();
    overtone.type = 'triangle';
    overtone.frequency.value = freq * 2.004;
    const oGain = ctx.createGain();
    oGain.gain.value = 0.13;
    overtone.connect(oGain);
    oGain.connect(out);

    fundamental.start(when);
    overtone.start(when);
    fundamental.stop(when + duration + 0.08);
    overtone.stop(when + duration + 0.08);
  }

  private startPulse(): void {
    if (this.pulseTimer !== null) return;
    this.pulseTimer = window.setInterval(() => {
      if (!this.isRunning || !this.musicBus || !this.ctx) return;
      if (this.moodMenu) return;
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
      g.gain.exponentialRampToValueAtTime(0.022 + this.tension * 0.028, t + 0.08);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.9);
      osc.connect(g);
      g.connect(this.musicBus);
      if (this.reverbSend) g.connect(this.reverbSend);
      osc.start(t);
      osc.stop(t + 2.0);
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
    if (this.activePadFilter) this.activePadFilter.frequency.setTargetAtTime(this.padBrightness(), now, 1.8);
    if (this.tensionGain) this.tensionGain.gain.setTargetAtTime(t * 0.32, now, 1.8);
    if (this.tensionFilter) this.tensionFilter.frequency.setTargetAtTime(760 + t * 520, now, 1.8);
    if (this.noiseGain) this.noiseGain.gain.setTargetAtTime(0.045 + t * 0.075, now, 1.6);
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
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + Math.min(0.02, duration * 0.25));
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
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 1.2;
      filter.frequency.setValueAtTime(fromFreq, t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, toFreq), t + duration);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(volume, t + duration * 0.2);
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
    this.blip(this.uiBus, 760, 560, 0.055, 'sine', 0.09);
  }

  uiTab(): void {
    this.blip(this.uiBus, 480, 640, 0.06, 'triangle', 0.07);
  }

  uiDeny(): void {
    this.blip(this.uiBus, 220, 160, 0.12, 'triangle', 0.08);
  }

  uiToggle(on: boolean): void {
    this.blip(this.uiBus, on ? 520 : 620, on ? 760 : 400, 0.07, 'sine', 0.07);
  }

  playSfx(name: SfxName): void {
    if (!this.ctx || !this.sfxBus || !this.isRunning) return;
    const bus = this.sfxBus;
    switch (name) {
      case 'create':
        this.blip(bus, 392, 587.33, 0.28, 'sine', 0.11);
        this.blip(bus, 587.33, 880, 0.32, 'sine', 0.08, 0.09);
        this.noiseSweep(bus, 0.4, 500, 1800, 0.035);
        break;
      case 'upgrade':
        this.blip(bus, 523.25, 783.99, 0.16, 'triangle', 0.1);
        this.blip(bus, 783.99, 1046.5, 0.18, 'sine', 0.06, 0.07);
        break;
      case 'merge':
        this.blip(bus, 329.63, 220, 0.35, 'sine', 0.09);
        this.blip(bus, 246.94, 329.63, 0.45, 'sine', 0.08, 0.18);
        break;
      case 'research':
        this.blip(bus, 440, 660, 0.14, 'sine', 0.08);
        this.blip(bus, 660, 880, 0.18, 'sine', 0.06, 0.08);
        break;
      case 'researchDone':
        this.blip(bus, 523.25, 523.25, 0.18, 'sine', 0.1);
        this.blip(bus, 659.25, 659.25, 0.18, 'sine', 0.1, 0.12);
        this.blip(bus, 783.99, 1046.5, 0.5, 'sine', 0.1, 0.24);
        break;
      case 'stabilise':
        this.noiseSweep(bus, 0.45, 1200, 240, 0.055);
        this.blip(bus, 660, 440, 0.35, 'sine', 0.07);
        break;
      case 'anomaly':
        this.blip(bus, 196, 155.56, 0.32, 'sawtooth', 0.055);
        this.blip(bus, 196, 155.56, 0.32, 'sawtooth', 0.055, 0.42);
        this.blip(bus, 92.5, 92.5, 0.6, 'sine', 0.09);
        break;
      case 'discovery':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this.blip(bus, f, f * 1.01, 0.5, 'sine', 0.065, i * 0.11));
        this.noiseSweep(bus, 0.7, 2400, 5200, 0.022, 0.1);
        break;
      case 'event':
        this.blip(bus, 293.66, 293.66, 0.5, 'triangle', 0.08);
        this.blip(bus, 440, 440, 0.6, 'sine', 0.06, 0.16);
        break;
      case 'decide':
        this.blip(bus, 220, 220, 0.9, 'sine', 0.1);
        this.blip(bus, 329.63, 329.63, 0.9, 'sine', 0.06, 0.02);
        this.noiseSweep(bus, 0.6, 900, 300, 0.04);
        break;
      case 'success':
        this.blip(bus, 440, 554.37, 0.2, 'sine', 0.09);
        this.blip(bus, 554.37, 659.25, 0.3, 'sine', 0.08, 0.14);
        break;
      case 'achievement':
        [440, 554.37, 659.25, 880].forEach((f, i) => this.blip(bus, f, f, 0.42, 'triangle', 0.07, i * 0.09));
        break;
      case 'danger':
        this.blip(bus, 98, 73.42, 0.7, 'sine', 0.13);
        this.blip(bus, 196, 174.61, 0.4, 'sawtooth', 0.04, 0.05);
        break;
      case 'terminate':
        this.blip(bus, 330, 110, 0.55, 'triangle', 0.09);
        this.noiseSweep(bus, 0.4, 700, 150, 0.04);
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
