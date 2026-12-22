import { useEffect, useState } from 'react';
import { MiniPlayer } from './components/MiniPlayer';
import { Sidebar, type PageId } from './components/Sidebar';
import { openMusic } from './components/WebPlayerPanel';
import { useNowPlaying } from './hooks/useMediaSessions';
import { useSystemIntegration } from './hooks/useSystemIntegration';
import { initAudio } from './services/audio/audioStore';
import { IS_DESKTOP } from './services/platform';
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
  useSystemIntegration(np);

  useEffect(() => {
    const ready = initAudio();
    return () => {
      void ready.then((off) => off());
    };
  }, []);

  return (
    <div
      className="app"
      // Web build: drop songs anywhere to play them.
      onDragOver={IS_DESKTOP ? undefined : (e) => e.preventDefault()}
      onDrop={IS_DESKTOP ? undefined : (e) => {
        e.preventDefault();
        if (e.dataTransfer.files.length) void openMusic([...e.dataTransfer.files]);
      }}
    >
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
