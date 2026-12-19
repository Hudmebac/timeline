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
 * Ambient music is generated live: a slow eight-chord D minor progression with
 * warm triangle/sine pads, a soft bass an octave above the chord root, gentle
 * bell melodies in harmony through stereo echo and a dark reverb, plus a
 * seamless airy noise bed. A quiet fifth drone follows global stability and
 * load. The master chain trims low rumble for small speakers, softens the top
 * and limits peaks so the mix stays smooth. Audio stays silent until a user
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
    const masterLevel = settings.muted ? 0 : 0.9;
    this.master.gain.setTargetAtTime(masterLevel, now, 0.05);
    this.musicBus.gain.setTargetAtTime(settings.music * 0.66, now, 0.08);
    this.sfxBus.gain.setTargetAtTime(settings.sfx * 0.68, now, 0.05);
    this.uiBus.gain.setTargetAtTime(settings.ui * 0.5, now, 0.05);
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

  private makeReverbImpulse(ctx: AudioContext, seconds = 2.8, decay = 3.1): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(rate * seconds));
    const buffer = ctx.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < length; i += 1) {
        const white = Math.random() * 2 - 1;
        // Dark noise tail: a one-pole lowpass keeps the reverb warm.
        last = last * 0.68 + white * 0.32;
        data[i] = last * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  /** Current pad brightness in Hz; tension darkens the pad. */
  private padBrightness(): number {
    if (this.moodMenu) return 880;
    return 880 - this.tension * 220;
  }

  private buildGraph(ctx: AudioContext): void {
    const master = ctx.createGain();
    master.gain.value = this.settings.muted ? 0 : 0.9;

    // Speaker-friendly master chain: trim rumble below 55 Hz for small speakers,
    // soften the very top, then limit peaks so overlapping pads never clip.
    const lowCut = ctx.createBiquadFilter();
    lowCut.type = 'highpass';
    lowCut.frequency.value = 55;
    lowCut.Q.value = 0.6;
    const softTop = ctx.createBiquadFilter();
    softTop.type = 'lowpass';
    softTop.frequency.value = 7600;
    softTop.Q.value = 0.4;
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.knee.value = 24;
    compressor.ratio.value = 2.5;
    compressor.attack.value = 0.02;
    compressor.release.value = 0.35;
    master.connect(lowCut);
    lowCut.connect(softTop);
    softTop.connect(compressor);
    compressor.connect(ctx.destination);
    this.master = master;

    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const ui = ctx.createGain();
    music.gain.value = this.settings.music * 0.66;
    sfx.gain.value = this.settings.sfx * 0.68;
    ui.gain.value = this.settings.ui * 0.5;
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
      wet.gain.value = 0.32;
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
      feedback.gain.value = 0.26;
      const delayFilter = ctx.createBiquadFilter();
      delayFilter.type = 'lowpass';
      delayFilter.frequency.value = 1600;
      const delayWet = ctx.createGain();
      delayWet.gain.value = 0.32;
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

    // Airy cosmic noise bed with slow filter and gain motion. The tail is
    // crossfaded into the start so the loop has no click at the seam.
    try {
      const rate = ctx.sampleRate;
      const length = Math.max(1, Math.floor(rate * 4));
      const fade = Math.min(Math.floor(rate * 0.3), Math.floor(length / 4));
      const buffer = ctx.createBuffer(2, length, rate);
      for (let channel = 0; channel < 2; channel += 1) {
        const raw = new Float32Array(length + fade);
        let last = 0;
        for (let i = 0; i < raw.length; i += 1) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          raw[i] = last * 2.2;
        }
        const data = buffer.getChannelData(channel);
        data.set(raw.subarray(0, length));
        for (let k = 0; k < fade; k += 1) {
          const x = k / fade;
          data[length - fade + k] = raw[length - fade + k] * (1 - x) + raw[k] * x;
        }
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      const nFilter = ctx.createBiquadFilter();
      nFilter.type = 'bandpass';
      nFilter.frequency.value = 500;
      nFilter.Q.value = 0.45;
      const nGain = ctx.createGain();
      nGain.gain.value = 0.028 + this.tension * 0.045;
      src.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(music);
      if (this.reverbSend) nGain.connect(this.reverbSend);
      const airLfo = ctx.createOscillator();
      airLfo.frequency.value = 0.021;
      const airLfoGain = ctx.createGain();
      airLfoGain.gain.value = 140;
      airLfo.connect(airLfoGain);
      airLfoGain.connect(nFilter.frequency);
      airLfo.start();
      const gainLfo = ctx.createOscillator();
      gainLfo.frequency.value = 0.033;
      const gainLfoDepth = ctx.createGain();
      gainLfoDepth.gain.value = 0.012;
      gainLfo.connect(gainLfoDepth);
      gainLfoDepth.connect(nGain.gain);
      gainLfo.start();
      src.start();
      this.noiseGain = nGain;
    } catch {
      // Noise bed is optional.
    }

    // Tension layer: a quiet warm fifth drone (A3 + D4) that swells with
    // instability. It is consonant with every chord, so high tension adds
    // weight instead of roughness.
    const tensionGain = ctx.createGain();
    tensionGain.gain.value = this.tension * 0.22;
    tensionGain.connect(music);
    if (this.reverbSend) tensionGain.connect(this.reverbSend);
    this.tensionGain = tensionGain;
    const t1 = ctx.createOscillator();
    t1.type = 'triangle';
    t1.frequency.value = 220; // A3
    const t2 = ctx.createOscillator();
    t2.type = 'sine';
    t2.frequency.value = 293.66; // D4
    t2.detune.value = 4;
    const tFilter = ctx.createBiquadFilter();
    tFilter.type = 'lowpass';
    tFilter.frequency.value = 520 + this.tension * 380;
    tFilter.Q.value = 0.5;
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
    while (this.nextBellAt < horizon) {
      this.scheduleBellPhrase(this.nextBellAt);
      const slow = this.moodMenu ? 1.3 : 1 + this.tension * 0.45;
      this.nextBellAt += (2.2 + Math.random() * 2.6) * slow;
    }
  }

  private scheduleChord(when: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.reverbSend) return;
    const chord = MUSIC_CHORDS[this.chordIndex % MUSIC_CHORDS.length];
    this.chordIndex += 1;
    this.currentChordTones = chord.tones;
    const hold = this.moodMenu ? 10.5 : 9.0;
    const attack = 3.0;
    const release = 4.6;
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
    filter.Q.value = 0.6;
    filter.connect(out);
    this.activePadFilter = filter;

    // Slow filter motion gives each chord a breathing, living feel.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045 + Math.random() * 0.035;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 130;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(when);
    lfo.stop(end + 0.2);

    // Soft bass root, one octave above the stored root so phone speakers stay clean.
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = midiToFreq(chord.root + 12);
    const subGain = ctx.createGain();
    subGain.gain.value = 0.085;
    sub.connect(subGain);
    subGain.connect(out);
    sub.start(when);
    sub.stop(end + 0.2);

    // Warm pad: a triangle body with a slightly detuned sine for each chord tone,
    // spread across stereo. Triangle and sine have few high harmonics, so the pad
    // stays soft on small speakers.
    chord.tones.forEach((midi, i) => {
      const pan = ctx.createStereoPanner();
      const side = i % 2 === 0 ? 1 : -1;
      pan.pan.value = side * (0.16 + (i / Math.max(1, chord.tones.length)) * 0.3);
      const voiceGain = ctx.createGain();
      voiceGain.gain.value = 0.036 + (i === 0 ? 0.008 : 0);
      const body = ctx.createOscillator();
      body.type = 'triangle';
      body.frequency.value = midiToFreq(midi);
      body.detune.value = -4 - i * 1.0;
      const warm = ctx.createOscillator();
      warm.type = 'sine';
      warm.frequency.value = midiToFreq(midi);
      warm.detune.value = 5 + i * 1.1;
      const warmGain = ctx.createGain();
      warmGain.gain.value = 0.7;
      body.connect(voiceGain);
      warm.connect(warmGain);
      warmGain.connect(voiceGain);
      voiceGain.connect(pan);
      pan.connect(filter);
      body.start(when);
      warm.start(when);
      body.stop(end + 0.2);
      warm.stop(end + 0.2);
    });

    // Quiet high halo an octave above the top chord tone for an airy harmony.
    const top = chord.tones[chord.tones.length - 1] + 12;
    const halo = ctx.createOscillator();
    halo.type = 'sine';
    halo.frequency.value = midiToFreq(top);
    halo.detune.value = 3;
    const haloGain = ctx.createGain();
    haloGain.gain.value = 0.014;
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
    if (!ctx || !this.musicBus || !ctx.createStereoPanner) return;
    const freq = midiToFreq(Math.max(60, Math.min(96, midi)));
    const duration = this.moodMenu ? 3.6 : 3.0;
    const peak = 0.045 * velocity;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, when);
    out.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), when + 0.05);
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
    overtone.frequency.value = freq * 2.002;
    const oGain = ctx.createGain();
    oGain.gain.value = 0.1;
    overtone.connect(oGain);
    oGain.connect(out);

    // Soft fifth above adds a gentle bell harmony.
    const fifth = ctx.createOscillator();
    fifth.type = 'sine';
    fifth.frequency.value = freq * 1.5;
    const fifthGain = ctx.createGain();
    fifthGain.gain.value = 0.07;
    fifth.connect(fifthGain);
    fifthGain.connect(out);

    fundamental.start(when);
    overtone.start(when);
    fifth.start(when);
    fundamental.stop(when + duration + 0.08);
    overtone.stop(when + duration + 0.08);
    fifth.stop(when + duration + 0.08);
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
      g.gain.exponentialRampToValueAtTime(0.016 + this.tension * 0.02, t + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
      osc.connect(g);
      g.connect(this.musicBus);
      if (this.reverbSend) g.connect(this.reverbSend);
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
    if (this.activePadFilter) this.activePadFilter.frequency.setTargetAtTime(this.padBrightness(), now, 1.8);
    if (this.tensionGain) this.tensionGain.gain.setTargetAtTime(t * 0.22, now, 1.8);
    if (this.tensionFilter) this.tensionFilter.frequency.setTargetAtTime(520 + t * 380, now, 1.8);
    if (this.noiseGain) this.noiseGain.gain.setTargetAtTime(0.028 + t * 0.045, now, 1.6);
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
