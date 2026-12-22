import { Panel } from '../components/Controls';

/** Honest placeholder for modules that have not been built yet. No fake controls. */
export function Planned({ title, phase, items }: { title: string; phase: string; items: string[] }) {
  return (
    <>
      <h1>{title}</h1>
      <p className="sub">This module is not built yet. It is planned for {phase}, and no controls are shown until they do real work.</p>
      <Panel title="What will live here">
        <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.9 }} className="muted">
          {items.map((i) => <li key={i}>{i}</li>)}
        </ul>
      </Panel>
    </>
  );
}
