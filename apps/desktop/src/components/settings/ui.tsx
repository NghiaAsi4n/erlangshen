import type { ReactNode } from "react";

export const CONTROL = "shrink-0 rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-[13px] hover:bg-hover disabled:opacity-50";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-9 last:mb-0">
      <h3 className="mb-1 text-[15px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

export function Row({ label, hint, children }: { label: string; hint?: string; children?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line py-3.5 last:border-b-0">
      <div className="min-w-0">
        <div className="text-[13.5px]">{label}</div>
        {hint && <div className="text-[12.5px] break-words text-faint">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (next: boolean) => void }) {
  return (
    <Row label={label} hint={hint}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${checked ? "justify-end bg-link" : "justify-start bg-active"}`}
      >
        <span className="h-4 w-4 rounded-full bg-white shadow-sm" />
      </button>
    </Row>
  );
}

export function Select<T extends string>({ label, hint, value, options, onChange }: { label: string; hint?: string; value: T; options: Array<[T, string]>; onChange: (next: T) => void }) {
  return (
    <Row label={label} hint={hint}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className={CONTROL}>
        {options.map(([id, name]) => (
          <option key={id} value={id}>{name}</option>
        ))}
      </select>
    </Row>
  );
}

export function Table({ head, rows }: { head: string[]; rows: Array<{ key: string | number; cells: ReactNode[] }> }) {
  return (
    <table className="w-full text-left text-[13px]">
      <thead className="text-faint">
        <tr>
          {head.map((h, i) => (
            <th key={i} className="border-b border-line py-2 pr-3 font-normal">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} className="border-b border-line last:border-b-0">
            {row.cells.map((cell, i) => (
              <td key={i} className="py-2.5 pr-3 align-middle break-words">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
