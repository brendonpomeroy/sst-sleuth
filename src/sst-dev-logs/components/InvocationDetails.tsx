import { invocationStatus, safeStringify } from "../filters";
import { frameText } from "../format";
import type { Invocation } from "../types";

/** Expanded evidence for one invocation: logs, errors, input and output. */
export function InvocationDetails({ inv }: { inv: Invocation }) {
  return (
    <div className="border-t border-line-soft px-3 pb-3">
      {inv.logs.length > 0 && (
        <Code className="text-fg-dim">{inv.logs.map((l) => l.message).join("")}</Code>
      )}

      {inv.errors.map((e, i) => (
        <Code key={i} className="text-error">
          {e.error}: {e.message}
          {"\n"}
          {(e.stack ?? []).map(frameText).join("\n")}
        </Code>
      ))}

      {inv.input !== undefined && <Detail label="input" value={inv.input} />}
      {inv.output !== undefined && <Detail label="output" value={inv.output} />}

      <Detail label="raw" value={inv} />

      <div className="mt-2 font-mono text-[11px] text-fg-faint">status: {invocationStatus(inv)}</div>
    </div>
  );
}

/** A monospace evidence block on the ink-deep code surface. */
function Code({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <pre
      className={`mt-2.5 overflow-auto rounded-sm border border-line bg-canvas p-2 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap ${className}`}
    >
      {children}
    </pre>
  );
}

function Detail({ label, value }: { label: string; value: unknown }) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer font-mono text-xs text-fg-faint select-none">
        {label}
      </summary>
      <Code className="text-fg-dim">{safeStringify(value)}</Code>
    </details>
  );
}
