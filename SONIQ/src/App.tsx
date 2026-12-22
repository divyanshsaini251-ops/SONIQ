import { useEffect, useState } from 'react';
import { MiniPlayer } from './components/MiniPlayer';
import { Sidebar, type PageId } from './components/Sidebar';
import { useNowPlaying } from './hooks/useMediaSessions';
import { initAudio } from './services/audio/audioStore';
import { Appearance } from './pages/Appearance';
import { AmbientStudio } from './pages/AmbientStudio';
import { AudioSources } from './pages/AudioSources';
import { Home } from './pages/Home';
import { LyricsStudio } from './pages/LyricsStudio';
import { SettingsPage } from './pages/SettingsPage';
import { Visualizer } from './pages/Visualizer';

export default function App() {
  const [page, setPage] = useState<PageId>('home');
  const np = useNowPlaying();

  useEffect(() => {
    const ready = initAudio();
    return () => {
      void ready.then((off) => off());
    };
  }, []);

  return (
    <div className="app">
      <Sidebar page={page} onNavigate={setPage} />
      <main>
        {page === 'home' && <Home np={np} />}
        {page === 'lyrics' && <LyricsStudio />}
        {page === 'ambient' && <AmbientStudio />}
        {page === 'visualizer' && <Visualizer />}
        {page === 'appearance' && <Appearance />}
        {page === 'sources' && <AudioSources np={np} />}
        {page === 'settings' && <SettingsPage />}
      </main>
      <MiniPlayer np={np} />
    </div>
  );
}
