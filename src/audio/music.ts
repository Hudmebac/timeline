/**
 * Generative ambient music material. Kept free of Web Audio so the harmony and
 * note selection can be unit-tested in Node.
 */

export interface MusicChord {
  name: string;
  root: number; // MIDI note for the sub/bass voice
  tones: number[]; // MIDI notes for the pad voices
}

/** Eight-chord D minor (Aeolian) progression: Dm9 – B♭maj9 – Fmaj9 – Cadd9 – Dm11 – Gm9 – B♭maj7 – C6/9. */
export const MUSIC_CHORDS: MusicChord[] = [
  { name: 'Dm9', root: 38, tones: [50, 53, 57, 60, 64] },
  { name: 'Bbmaj9', root: 34, tones: [46, 50, 53, 57, 60, 62] },
  { name: 'Fmaj9', root: 41, tones: [48, 53, 57, 60, 64, 67] },
  { name: 'Cadd9', root: 36, tones: [43, 48, 52, 55, 62, 64] },
  { name: 'Dm11', root: 38, tones: [50, 53, 57, 60, 64, 67] },
  { name: 'Gm9', root: 31, tones: [43, 46, 50, 53, 57, 62] },
  { name: 'Bbmaj7', root: 34, tones: [46, 50, 53, 57, 62] },
  { name: 'C69', root: 36, tones: [48, 52, 55, 57, 62, 64] },
];

/** D natural minor (Aeolian) scale from D4 to E6, used for sparse bell melodies. */
export const MUSIC_SCALE: number[] = [62, 64, 65, 67, 69, 70, 72, 74, 76, 77, 79, 81, 82, 84, 86, 88];

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface BellNote {
  midi: number;
  offset: number; // seconds after the phrase start
  velocity: number; // 0..1
}

const HARMONY_INTERVALS = new Set([3, 4, 5, 7, 8, 9]); // thirds, fourths, fifths and sixths

/**
 * Pick a sparse bell phrase from the current chord and the D minor scale.
 * The first note is a chord tone 65% of the time; an optional second note
 * answers shortly after, preferring a chord tone a third, fifth or sixth away
 * so the pair forms a soft harmony.
 */
export function pickBellPhrase(chord: MusicChord, random: () => number, allowPair: boolean): BellNote[] {
  const chordHigh = chord.tones.map((m) => m + 24).filter((m) => m >= 72 && m <= 88);
  const chordPool = chordHigh.length > 0 ? chordHigh : MUSIC_SCALE;
  const pick = (): number => {
    const pool = random() < 0.65 ? chordPool : MUSIC_SCALE;
    return pool[Math.floor(random() * pool.length) % pool.length];
  };
  const first = pick();
  const phrase: BellNote[] = [{ midi: first, offset: 0, velocity: 0.75 + random() * 0.25 }];
  if (allowPair && random() < 0.5) {
    const harmony = chordHigh.filter((m) => m !== first && HARMONY_INTERVALS.has(Math.abs(m - first) % 12));
    const others = chordHigh.filter((m) => m !== first);
    const options = harmony.length > 0 ? harmony : others;
    const pool = options.length > 0 ? options : MUSIC_SCALE;
    const second = pool[Math.floor(random() * pool.length) % pool.length];
    phrase.push({
      midi: second,
      offset: 0.24 + random() * 0.22,
      velocity: 0.45 + random() * 0.15,
    });
  }
  return phrase;
}
