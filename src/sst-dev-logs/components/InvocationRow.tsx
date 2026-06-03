import { EvidenceTag } from "../../components/ui/EvidenceTag";
import { invocationStatus } from "../filters";
import { duration, fnLabel, invocationTone, statusGlyph, toneVar } from "../format";
import { isActiveLabel, resolveLabel, type CustomLabel } from "../customLabels";
import type { DisplayOptions } from "../displayFields";
import type { Invocation } from "../types";

interface InvocationRowProps {
  inv: Invocation;
  /** Which fields the viewer is configured to show. */
  display: DisplayOptions;
  /** User-defined dot-path labels to resolve against this invocation. */
  customLabels: CustomLabel[];
  /** Whether this row is the one open in the detail panel. */
  selected: boolean;
  /** Open this invocation in the right-hand detail panel. */
  onSelect: () => void;
}

/**
 * One invocation as a case-file row: a status-coloured left border and a
 * clickable summary line of the enabled evidence fields. Clicking opens the
 * full case file in the right-hand detail panel.
 */
export function InvocationRow({ inv, display, customLabels, selected, onSelect }: InvocationRowProps) {
  const status = invocationStatus(inv);
  const accent = toneVar(invocationTone(inv));
  const labels = customLabels.filter(isActiveLabel);

  return (
    <button
      onClick={onSelect}
      aria-pressed={selected}
      className={`animate-row-in flex w-full shrink-0 cursor-pointer items-center gap-3 overflow-hidden rounded-md border bg-surface px-3 py-2.5 text-left shadow-card transition ${
        selected ? "border-accent ring-1 ring-accent" : "border-line hover:border-accent/60"
      }`}
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <span style={{ color: accent }} className="font-mono">
        {statusGlyph(status)}
      </span>

      {display.fnLabel && <span className="font-semibold">{fnLabel(inv.source)}</span>}
      {display.rawPath && (
        <code className="max-w-[360px] truncate font-mono text-[11px] text-fg-faint" title={inv.source}>
          {inv.source}
        </code>
      )}
      {labels.map((label) => (
        <code
          key={label.id}
          title={label.expr}
          className="max-w-[240px] truncate rounded-xs border border-dashed border-line bg-surface-2 px-2 py-1 font-mono text-[11px] text-fg-dim"
        >
          {resolveLabel(inv, label.expr)}
        </code>
      ))}
      {display.coldStart && inv.cold && <EvidenceTag label="cold start" />}
      {display.timestamp && (
        <span className="font-mono text-xs text-fg-faint">
          {new Date(inv.start).toLocaleTimeString()}
        </span>
      )}

      <span className="ml-auto" />
      {display.duration && (
        <span className="font-mono text-xs text-fg-dim">{duration(inv)}</span>
      )}
      {display.requestId && (
        <code className="font-mono text-[11px] text-fg-faint">{inv.id.slice(0, 8)}</code>
      )}

      <span aria-hidden className="font-mono text-fg-faint">
        ›
      </span>
    </button>
  );
}
