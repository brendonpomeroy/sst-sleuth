import { fnLabel } from "../format";
import type { StreamProblem } from "../streamEvents";

/**
 * Surfaces problems from the `/stream` feed that the `/socket` invocation board
 * structurally can't show: handlers that throw at import time (no invocation is
 * ever created) and build failures. Voice: dry, noir — these are leads the case
 * board missed.
 */
export function ProblemsBanner({
  problems,
  onDismiss,
  onClear,
}: {
  problems: StreamProblem[];
  onDismiss: (id: string) => void;
  onClear: () => void;
}) {
  if (problems.length === 0) return null;

  return (
    <section className="border-b border-error/30 bg-error/5 px-3 py-2">
      <header className="mb-2 flex items-center gap-2">
        <span className="font-mono text-xs text-error">✕</span>
        <span className="font-ui text-xs font-semibold text-fg-dim">
          {problems.length} problem{problems.length === 1 ? "" : "s"} off the board
        </span>
        <span className="font-mono text-[11px] text-fg-faint">
          — never reached the invocation feed
        </span>
        <button
          onClick={onClear}
          className="ml-auto cursor-pointer font-ui text-[11px] text-fg-faint hover:text-fg-dim"
        >
          dismiss all
        </button>
      </header>

      <ul className="flex flex-col gap-1.5">
        {problems.map((p) => (
          <li
            key={p.id}
            className="flex items-start gap-3 rounded-md border border-error/30 bg-surface px-3 py-2"
            style={{ borderLeft: "3px solid var(--error)" }}
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-fg">{fnLabel(p.functionId)}</span>
                {p.kind === "runtime-error" && p.bootstrap && (
                  <span className="rounded-xs border border-error/40 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide text-error">
                    never invoked
                  </span>
                )}
                <span className="font-mono text-[11px] text-fg-faint">
                  {p.kind === "build-error" ? "build failed" : p.errorType}
                </span>
              </div>

              {p.kind === "runtime-error" ? (
                <>
                  <p className="mt-1 font-mono text-xs text-error/90">{p.errorMessage}</p>
                  {p.trace.length > 0 && (
                    <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-fg-faint">
                      {p.trace.join("\n")}
                    </pre>
                  )}
                </>
              ) : (
                <ul className="mt-1 flex flex-col gap-0.5">
                  {p.errors.map((err, i) => (
                    <li key={i} className="font-mono text-xs text-error/90">
                      {err}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <button
              onClick={() => onDismiss(p.id)}
              aria-label="Dismiss problem"
              className="shrink-0 cursor-pointer font-mono text-fg-faint hover:text-fg-dim"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
