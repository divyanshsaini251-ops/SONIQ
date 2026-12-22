import { AudioLines, Home, Mic2, Palette, Radio, Settings as Cog, Sparkles, type LucideIcon } from 'lucide-react';
import { LogoMark } from './Logo';

export type PageId = 'home' | 'lyrics' | 'ambient' | 'visualizer' | 'appearance' | 'sources' | 'settings';

const ITEMS: { id: PageId; label: string; icon: LucideIcon }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'lyrics', label: 'Lyrics Studio', icon: Mic2 },
  { id: 'ambient', label: 'Ambient Studio', icon: Sparkles },
  { id: 'visualizer', label: 'Visualizer', icon: AudioLines },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'sources', label: 'Audio Sources', icon: Radio },
  { id: 'settings', label: 'Settings', icon: Cog },
];

export function Sidebar({ page, onNavigate }: { page: PageId; onNavigate: (p: PageId) => void }) {
  return (
    <nav className="sidebar" aria-label="Main">
      <div className="logo">
        <LogoMark />
        <div>
          <b>SONIQ</b>
          <small>Music, Made Atmospheric</small>
        </div>
      </div>
      {ITEMS.map(({ id, label, icon: Icon }) => (
        <button key={id} className="nav-btn" aria-current={page === id ? 'page' : undefined} onClick={() => onNavigate(id)}>
          <Icon /> <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
