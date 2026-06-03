import type { ReactNode } from "react";

interface EvidenceTagProps {
  /** The label / category (e.g. "req", "region"). */
  label: ReactNode;
  /** Optional emphasised value, rendered in the accent colour. */
  value?: ReactNode;
  className?: string;
}

/** Dashed mono chip for a piece of machine-emitted evidence (id, region, timing…). */
export function EvidenceTag({ label, value, className = "" }: EvidenceTagProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-xs border border-dashed border-line bg-surface-2 px-2 py-1 font-mono text-[11.5px] text-fg-dim ${className}`}
    >
      {label}
      {value !== undefined && <b className="font-semibold text-accent">{value}</b>}
    </span>
  );
}
