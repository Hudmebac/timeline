export type MusicStyle = 'full' | 'soft';

export interface GameSettings {
  music: number;
  musicStyle: MusicStyle;
  sfx: number;
  ui: number;
  muted: boolean;
  quality: 'low' | 'medium' | 'high';
  reduceMotion: boolean;
  showFps: boolean;
}

export const SETTINGS_STORAGE_KEY = 'helios.timelines.settings';

export const DEFAULT_SETTINGS: GameSettings = {
  music: 0.55,
  musicStyle: 'full',
  sfx: 0.65,
  ui: 0.5,
  muted: false,
  quality: 'high',
  reduceMotion: false,
  showFps: false,
};

export function clampVolume(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : fallback;
}

export function loadSettings(): GameSettings {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return { ...DEFAULT_SETTINGS };
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_SETTINGS };
    return {
      music: clampVolume(parsed.music, DEFAULT_SETTINGS.music),
      musicStyle: parsed.musicStyle === 'soft' || parsed.musicStyle === 'full' ? parsed.musicStyle : DEFAULT_SETTINGS.musicStyle,
      sfx: clampVolume(parsed.sfx, DEFAULT_SETTINGS.sfx),
      ui: clampVolume(parsed.ui, DEFAULT_SETTINGS.ui),
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
      quality: ['low', 'medium', 'high'].includes(String(parsed.quality))
        ? (parsed.quality as GameSettings['quality'])
        : DEFAULT_SETTINGS.quality,
      reduceMotion: typeof parsed.reduceMotion === 'boolean' ? parsed.reduceMotion : DEFAULT_SETTINGS.reduceMotion,
      showFps: typeof parsed.showFps === 'boolean' ? parsed.showFps : DEFAULT_SETTINGS.showFps,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function persistSettings(settings: GameSettings): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Settings simply will not persist if storage is blocked.
  }
}
