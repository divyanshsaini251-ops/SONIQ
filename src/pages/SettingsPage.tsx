import { useEffect, useState } from 'react';
import { Panel } from '../components/Controls';
import { useTakenShortcuts } from '../hooks/useSystemIntegration';
import { IS_DESKTOP } from '../services/platform';
import { setGamingMode } from '../services/system/actions';
import { availableShortcuts, shortcutLabel } from '../services/system/shortcuts';
import { GAMING_FPS, updateSystemPrefs, useSystemPrefs } from '../services/system/systemPrefs';
import { settingsStore } from '../stores/settings';

function Toggle({ label, hint, checked, disabled, onChange }: { label: string; hint: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="toggle-row">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <b>{label}</b>
        <span className="muted">{hint}</span>
      </span>
    </label>
  );
}

/** Start with Windows, through the autostart plugin. */
function useAutostart(): [boolean | null, (on: boolean) => Promise<string | null>] {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  useEffect(() => {
    if (!IS_DESKTOP) return;
    import('@tauri-apps/plugin-autostart').then((a) => a.isEnabled()).then(setEnabled, () => setEnabled(false));
  }, []);
  const set = async (on: boolean) => {
    try {
      const a = await import('@tauri-apps/plugin-autostart');
      await (on ? a.enable() : a.disable());
      setEnabled(await a.isEnabled());
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : String(e);
    }
  };
  return [enabled, set];
}

export function SettingsPage() {
  const [note, setNote] = useState<string | null>(null);
  const prefs = useSystemPrefs();
  const taken = useTakenShortcuts();
  const [autostart, setAutostart] = useAutostart();

  return (
    <>
      <h1>Settings</h1>
      <p className="sub">Settings and cached lyrics are stored only on this device. No account, no analytics.</p>
      <div className="stack" style={{ maxWidth: 760 }}>
        <Panel title="Performance">
          <Toggle
            label="Gaming Mode"
            hint={`Caps lighting and visualizer at ${GAMING_FPS} FPS and half resolution to leave GPU for your game.${IS_DESKTOP ? ' The lyrics overlay locks in place and lets clicks pass through to the game.' : ''}`}
            checked={prefs.gamingMode}
            onChange={(on) => void setGamingMode(on)}
          />
        </Panel>

        {IS_DESKTOP && (
          <Panel title="Windows">
            <Toggle
              label="Start with Windows"
              hint="SONIQ opens quietly in the tray when you sign in."
              checked={autostart === true}
              disabled={autostart === null}
              onChange={(on) => void setAutostart(on).then((err) => err && setNote(`Could not change start-up setting: ${err}`))}
            />
            <Toggle
              label="Keep running in the tray"
              hint="Closing the window hides SONIQ next to the clock instead of quitting. Right-click the tray icon to quit."
              checked={prefs.closeToTray}
              onChange={(closeToTray) => updateSystemPrefs({ closeToTray })}
            />
          </Panel>
        )}

        <Panel title="Keyboard shortcuts">
          <Toggle
            label="Enable shortcuts"
            hint={IS_DESKTOP ? 'They work everywhere, even while a game has focus.' : 'They work while this page is open and focused.'}
            checked={prefs.shortcuts}
            onChange={(shortcuts) => updateSystemPrefs({ shortcuts })}
          />
          <table className="shortcuts">
            <tbody>
              {availableShortcuts().map((s) => {
                const busy = taken.some((t) => t.id === s.id);
                return (
                  <tr key={s.id} className={prefs.shortcuts ? undefined : 'muted'}>
                    <td>{s.label}</td>
                    <td><kbd>{shortcutLabel(s.accelerator)}</kbd>{busy && <span className="chip warn" style={{ marginLeft: 8 }}>Used by another app</span>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Panel>

        <Panel title="Local data">
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn ghost" onClick={() => setNote(`Cleared ${settingsStore.clearLyricsCache()} cached lyric entries.`)}>Clear lyrics cache</button>
            <button className="btn danger" onClick={() => { if (window.confirm('Reset all SONIQ settings to defaults?')) { settingsStore.reset(); setNote('Settings reset.'); } }}>Reset settings</button>
          </div>
        </Panel>
        {note && <p className="muted" role="status" style={{ margin: 0 }}>{note}</p>}
      </div>
    </>
  );
}
