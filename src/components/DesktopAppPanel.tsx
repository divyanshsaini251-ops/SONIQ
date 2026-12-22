import type { ReactNode } from 'react';
import { Download } from 'lucide-react';
import { Panel } from './Controls';
import { DOWNLOAD_URL } from '../services/platform';

/** Web build: stands in for a feature that needs the Windows app. */
export function DesktopAppPanel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Panel title={title}>
      <p className="muted" style={{ margin: '0 0 12px', fontSize: 13, lineHeight: 1.6 }}>{children}</p>
      <a className="btn" href={DOWNLOAD_URL} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
        <Download size={14} /> Get the Windows app
      </a>
    </Panel>
  );
}
