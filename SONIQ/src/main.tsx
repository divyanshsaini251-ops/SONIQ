import React from 'react';
import ReactDOM from 'react-dom/client';
import { getCurrentWindow } from '@tauri-apps/api/window';
import App from './App';
import { AmbientOverlay } from './pages/AmbientOverlay';
import { LyricsOverlay } from './pages/LyricsOverlay';
import './styles/fonts';
import './styles/global.css';

function windowLabel(): string {
  try {
    return getCurrentWindow().label;
  } catch {
    return 'main'; // plain browser during development
  }
}

const label = windowLabel();
const isOverlay = label === 'lyrics-overlay' || label === 'ambient-overlay';
if (isOverlay) document.documentElement.classList.add('overlay-window');

function Root() {
  if (label === 'lyrics-overlay') return <LyricsOverlay />;
  if (label === 'ambient-overlay') return <AmbientOverlay />;
  return <App />;
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
);
