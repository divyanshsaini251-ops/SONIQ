import { useState } from 'react';
import { Panel } from '../components/Controls';
import { settingsStore } from '../stores/settings';

export function SettingsPage() {
  const [note, setNote] = useState<string | null>(null);
  return (
    <>
      <h1>Settings</h1>
      <p className="sub">Settings and cached lyrics are stored only on this device. No account, no analytics.</p>
      <Panel title="Local data">
        <div className="row">
          <button className="btn ghost" onClick={() => setNote(`Cleared ${settingsStore.clearLyricsCache()} cached lyric entries.`)}>Clear lyrics cache</button>
          <button className="btn danger" onClick={() => { if (window.confirm('Reset all SONIQ settings to defaults?')) { settingsStore.reset(); setNote('Settings reset.'); } }}>Reset settings</button>
          {note && <span className="muted" role="status">{note}</span>}
        </div>
      </Panel>
    </>
  );
}
