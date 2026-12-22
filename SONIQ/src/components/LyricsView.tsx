import type { CSSProperties } from 'react';
import type { LyricLine, LyricWord } from '../types/lyrics';
import type { LyricsSettings } from '../types/settings';
import { findActiveLineIndex, wordProgress } from '../services/lyrics/sync';

const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Each style is a distinct per-word rendering function, not a re-skin. */
function wordStyle(s: LyricsSettings, p: number, lineState: 'past' | 'active' | 'next'): CSSProperties {
  const glow = (s.glow / 100) * 18;
  const isActive = p > 0 && p < 1;
  const baseColor = lineState === 'next' ? s.upcomingColor : p >= 1 ? s.inactiveColor : s.upcomingColor;

  switch (s.style) {
    case 'karaoke': {
      const pct = (p * 100).toFixed(1);
      return {
        backgroundImage: `linear-gradient(90deg, ${s.activeColor} ${pct}%, ${lineState === 'past' ? s.inactiveColor : baseColor} ${pct}%)`,
        WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent',
        filter: isActive && glow ? `drop-shadow(0 0 ${glow}px ${s.activeColor})` : undefined,
      };
    }
    case 'floating':
      return {
        color: isActive || p >= 1 ? (isActive ? s.activeColor : s.inactiveColor) : s.upcomingColor,
        transform: `translateY(${((1 - ease(Math.min(1, p * 2))) * 14).toFixed(1)}px)`,
        opacity: 0.35 + 0.65 * Math.min(1, p * 3),
        textShadow: isActive && glow ? `0 0 ${glow}px ${s.activeColor}` : undefined,
      };
    case 'fade':
      return {
        color: isActive ? s.activeColor : p >= 1 ? s.inactiveColor : s.upcomingColor,
        opacity: lineState === 'next' ? 0.4 : 0.2 + 0.8 * ease(p),
        textShadow: isActive && glow ? `0 0 ${glow}px ${s.activeColor}` : undefined,
      };
    case 'typewriter':
      return {
        color: s.activeColor,
        opacity: p > 0 ? 1 : 0,
        clipPath: `inset(0 ${((1 - p) * 100).toFixed(1)}% 0 0)`,
        textShadow: glow ? `0 0 ${glow / 2}px ${s.activeColor}` : undefined,
      };
    case 'minimal':
    default:
      return { color: isActive ? s.activeColor : p >= 1 ? s.inactiveColor : s.upcomingColor };
  }
}

function Line({ line, position, s, state }: { line: LyricLine; position: number; s: LyricsSettings; state: 'past' | 'active' | 'next' }) {
  const lineStyle: CSSProperties = {
    opacity: state === 'active' ? 1 : state === 'past' ? 0.45 : 0.6,
    transform: state === 'active' ? 'none' : 'scale(0.94)',
    transformOrigin: s.align === 'center' ? 'center' : s.align,
    minHeight: `${s.lineHeight}em`,
  };
  return (
    <div className="lyric-line" style={lineStyle}>
      {line.words.map((w: LyricWord, i) => {
        const p = state === 'past' ? 1 : state === 'next' ? 0 : wordProgress(w, position);
        return <span key={i} className="lyric-word" style={wordStyle(s, p, state)}>{w.text}</span>;
      })}
    </div>
  );
}

export function LyricsView({ lines, position, settings }: { lines: LyricLine[]; position: number; settings: LyricsSettings }) {
  const active = findActiveLineIndex(lines, position);
  const from = Math.max(0, active - 1);
  const visible = lines.slice(from, from + 4);
  return (
    <div
      className="lyrics"
      style={{
        fontFamily: `'${settings.fontFamily}', system-ui, sans-serif`,
        fontSize: settings.fontSize,
        fontWeight: settings.fontWeight,
        letterSpacing: `${settings.letterSpacing}px`,
        lineHeight: settings.lineHeight,
        textAlign: settings.align,
        opacity: settings.opacity / 100,
      }}
    >
      {visible.map((line, i) => {
        const idx = from + i;
        const state = idx < active ? 'past' : idx === active ? 'active' : 'next';
        return <Line key={idx} line={line} position={position} s={settings} state={state} />;
      })}
    </div>
  );
}
