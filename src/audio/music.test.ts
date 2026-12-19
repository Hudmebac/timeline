import { describe, expect, it } from 'vitest';
import { MUSIC_CHORDS, MUSIC_SCALE, midiToFreq, pickBellPhrase } from './music';

const D_AEOLIAN_PCS = new Set([2, 4, 5, 7, 9, 10, 0]); // D E F G A Bb C

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('ambient music material', () => {
  it('uses an eight-chord D minor progression with valid sub and pad notes', () => {
    expect(MUSIC_CHORDS).toHaveLength(8);
    expect(MUSIC_CHORDS.map((c) => c.name)).toEqual(['Dm9', 'Bbmaj9', 'Fmaj9', 'Cadd9', 'Dm11', 'Gm9', 'Bbmaj7', 'C69']);
    for (const chord of MUSIC_CHORDS) {
      expect(chord.tones.length).toBeGreaterThanOrEqual(5);
      expect(chord.tones.every((m) => D_AEOLIAN_PCS.has(((m % 12) + 12) % 12))).toBe(true);
      expect(chord.root).toBeLessThan(Math.min(...chord.tones));
      expect(chord.root).toBeGreaterThanOrEqual(28);
    }
    expect(MUSIC_SCALE.every((m) => D_AEOLIAN_PCS.has(m % 12))).toBe(true);
    expect(midiToFreq(69)).toBeCloseTo(440, 8);
    expect(midiToFreq(81)).toBeCloseTo(880, 8);
    expect(midiToFreq(38)).toBeCloseTo(73.42, 1);
  });

  it('picks bell phrases in range from chord tones or D minor only', () => {
    const scaleSet = new Set(MUSIC_SCALE);
    for (let seed = 1; seed <= 40; seed += 1) {
      const random = seeded(seed);
      const chord = MUSIC_CHORDS[seed % MUSIC_CHORDS.length];
      const chordHigh = new Set(chord.tones.map((m) => m + 24).filter((m) => m >= 72 && m <= 88));
      const phrase = pickBellPhrase(chord, random, true);
      expect(phrase.length).toBeGreaterThanOrEqual(1);
      expect(phrase.length).toBeLessThanOrEqual(2);
      expect(phrase[0].offset).toBe(0);
      expect(phrase[0].velocity).toBeGreaterThanOrEqual(0.75);
      expect(phrase[0].velocity).toBeLessThanOrEqual(1);
      for (const note of phrase) {
        expect(Number.isInteger(note.midi)).toBe(true);
        expect(note.midi).toBeGreaterThanOrEqual(62);
        expect(note.midi).toBeLessThanOrEqual(88);
        expect(scaleSet.has(note.midi) || chordHigh.has(note.midi)).toBe(true);
        expect(note.velocity).toBeGreaterThan(0);
        expect(note.velocity).toBeLessThanOrEqual(1);
      }
      if (phrase.length === 2) {
        expect(phrase[1].offset).toBeGreaterThan(0.2);
        expect(phrase[1].velocity).toBeLessThan(phrase[0].velocity);
      }
    }
    // With pairs disabled every phrase is a single note.
    for (let seed = 1; seed <= 10; seed += 1) {
      const phrase = pickBellPhrase(MUSIC_CHORDS[0], seeded(seed), false);
      expect(phrase).toHaveLength(1);
    }
  });
});
