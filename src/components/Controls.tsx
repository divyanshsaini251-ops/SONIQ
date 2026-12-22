import type { ReactNode } from 'react';

export function Slider(props: { label: string; value: number; min: number; max: number; step?: number; unit?: string; onChange: (v: number) => void }) {
  const { label, value, min, max, step = 1, unit = '', onChange } = props;
  return (
    <label className="field">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span>{value}{unit}</span>
    </label>
  );
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="field plain">
      <span>{label}</span>
      <div className="color-pair">
        <input type="color" aria-label={`${label} picker`} value={value} onChange={(e) => onChange(e.target.value)} />
        <input
          type="text"
          aria-label={`${label} hex`}
          defaultValue={value}
          key={value}
          maxLength={7}
          onBlur={(e) => HEX.test(e.target.value) ? onChange(e.target.value) : (e.target.value = value)}
        />
      </div>
    </div>
  );
}

export function Segmented<T extends string | number>(props: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="group">
      {props.options.map((o) => (
        <button key={String(o.value)} aria-pressed={o.value === props.value} onClick={() => props.onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}

export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return <section className="glass">{title && <h2>{title}</h2>}{children}</section>;
}
