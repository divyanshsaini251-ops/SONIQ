export type LyricStyleId = 'karaoke' | 'floating' | 'fade' | 'typewriter' | 'minimal' | 'stack3d' | 'bounce' | 'aurora';
export type TextAlign = 'left' | 'center' | 'right';

export interface LyricsSettings {
  style: LyricStyleId;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  activeColor: string;
  inactiveColor: string;
  upcomingColor: string;
  glow: number;
  letterSpacing: number;
  lineHeight: number;
  align: TextAlign;
  opacity: number;
  /** Positive = lyrics appear earlier. */
  offsetMs: number;
}

export interface ColorTheme {
  id: string;
  name: string;
  activeColor: string;
  inactiveColor: string;
  upcomingColor: string;
}

export interface Settings {
  version: 1;
  lyrics: LyricsSettings;
  themeId: string;
  customThemes: ColorTheme[];
}
