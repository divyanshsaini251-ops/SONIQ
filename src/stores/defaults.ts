import type { ColorTheme, Settings } from '../types/settings';

export const FONT_FAMILIES = [
  'Inter', 'Manrope', 'Space Grotesk', 'Montserrat', 'Outfit',
  'DM Sans', 'Poppins', 'Roboto', 'Orbitron', 'Rajdhani',
] as const;

export const PRESET_THEMES: ColorTheme[] = [
  { id: 'violet-dream', name: 'Violet Dream', activeColor: '#c4a1ff', inactiveColor: '#6d5a94', upcomingColor: '#3f3556' },
  { id: 'midnight-blue', name: 'Midnight Blue', activeColor: '#8ab4ff', inactiveColor: '#4c628f', upcomingColor: '#2a3550' },
  { id: 'cyber-cyan', name: 'Cyber Cyan', activeColor: '#4ff3ff', inactiveColor: '#2c8a94', upcomingColor: '#1b4a50' },
  { id: 'aurora-green', name: 'Aurora Green', activeColor: '#7dffb3', inactiveColor: '#3f8f66', upcomingColor: '#25503a' },
  { id: 'rose-gold', name: 'Rose Gold', activeColor: '#ffc2b0', inactiveColor: '#9a6f66', upcomingColor: '#58403b' },
  { id: 'crimson-night', name: 'Crimson Night', activeColor: '#ff6b81', inactiveColor: '#8f3c49', upcomingColor: '#4f2229' },
  { id: 'arctic-white', name: 'Arctic White', activeColor: '#ffffff', inactiveColor: '#8a93a6', upcomingColor: '#4a5163' },
  { id: 'sunset', name: 'Sunset', activeColor: '#ffb86b', inactiveColor: '#a0643f', upcomingColor: '#5a3825' },
];

export const DEFAULT_SETTINGS: Settings = {
  version: 1,
  lyrics: {
    style: 'karaoke',
    fontFamily: 'Inter',
    fontSize: 40,
    fontWeight: 700,
    activeColor: PRESET_THEMES[0].activeColor,
    inactiveColor: PRESET_THEMES[0].inactiveColor,
    upcomingColor: PRESET_THEMES[0].upcomingColor,
    glow: 40,
    letterSpacing: 0,
    lineHeight: 1.3,
    align: 'center',
    opacity: 100,
    offsetMs: 0,
  },
  themeId: 'violet-dream',
  customThemes: [],
};
