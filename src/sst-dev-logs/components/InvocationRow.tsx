import { useState } from "react";
import { EvidenceTag } from "../../components/ui/EvidenceTag";
import { invocationStatus } from "../filters";
import { duration, fnLabel, invocationTone, statusGlyph, toneVar } from "../format";
import { InvocationDetails } from "./InvocationDetails";
import { isActiveLabel, resolveLabel, type CustomLabel } from "../customLabels";
import type { DisplayOptions } from "../displayFields";
import type { Invocation } from "../types";

interface InvocationRowProps {
  inv: Invocation;
  /** Which fields the viewer is configured to show. */
  display: DisplayOptions;
  /** User-defined dot-path labels to resolve against this invocation. */
  customLabels: CustomLabel[];
}

/**
 * One invocation as a case-file row: a status-coloured left border, a clickable
 * summary line of the enabled evidence fields, and an expandable body.
 */
export function InvocationRow({ inv, display, customLabels }: InvocationRowProps) {
  const [open, setOpen] = useState(false);
  const status = invocationStatus(inv);
  const accent = toneVar(invocationTone(inv));
  const labels = customLabels.filter(isActiveLabel);

  return (
    <div
      className="shrink-0 overflow-hidden rounded-md border border-line bg-surface shadow-card"
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left"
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
      </button>

      {open && <InvocationDetails inv={inv} />}
    </div>
  );
}
