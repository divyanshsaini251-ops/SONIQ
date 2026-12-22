import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Panel } from '../components/Controls';
import { PRESET_THEMES } from '../stores/defaults';
import { settingsStore, useSettings } from '../stores/settings';

export function Appearance() {
  const { themeId, customThemes } = useSettings();
  const [name, setName] = useState('');
  const all = [...PRESET_THEMES, ...customThemes];
  return (
    <>
      <h1>Appearance</h1>
      <p className="sub">Colour themes for lyrics. Pick one, then fine-tune it in Lyrics Studio.</p>
      <Panel title="Themes">
        <div className="swatches">
          {all.map((t) => (
            <div key={t.id} style={{ position: 'relative' }}>
              <button className="swatch" style={{ width: '100%' }} aria-pressed={t.id === themeId} onClick={() => settingsStore.applyTheme(t.id)}>
                <div style={{ marginBottom: 8 }}>
                  <i style={{ background: t.activeColor }} /><i style={{ background: t.inactiveColor }} /><i style={{ background: t.upcomingColor }} />
                </div>
                {t.name}
              </button>
              {t.id.startsWith('custom-') && (
                <button className="btn ghost" aria-label={`Delete ${t.name}`} style={{ position: 'absolute', top: 6, right: 6, padding: 4 }} onClick={() => settingsStore.deleteTheme(t.id)}><Trash2 size={13} /></button>
              )}
            </div>
          ))}
        </div>
      </Panel>
      <div style={{ height: 18 }} />
      <Panel title="Save current colours as a theme">
        <div className="row">
          <input type="text" placeholder="Theme name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          <button className="btn" onClick={() => { settingsStore.saveCurrentAsTheme(name); setName(''); }}>Save theme</button>
        </div>
      </Panel>
    </>
  );
}
