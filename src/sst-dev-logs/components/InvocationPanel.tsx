import { useEffect, useState } from "react";
import { StatusPill } from "../../components/ui/StatusPill";
import { Segmented } from "../../components/ui/Segmented";
import { invocationStatus, safeStringify } from "../filters";
import { duration, fnLabel, frameText, invocationTone, statusGlyph, toneVar } from "../format";
import type { Invocation } from "../types";

type Tab = "input" | "output" | "logs" | "raw";

const STATUS_LABEL: Record<ReturnType<typeof invocationStatus>, string> = {
  running: "running",
  success: "success",
  error: "error",
};

/**
 * Right-hand detail panel ("case file") for a single invocation: identity and
 * timing metadata up top, any errors surfaced as a banner, and a tabbed body
 * for input, output, logs, and the raw JSON. Slides in over a dimmed backdrop;
 * dismiss with the close button, a backdrop click, or Escape.
 */
export function InvocationPanel({ inv, onClose }: { inv: Invocation | null; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("input");

  useEffect(() => {
    if (!inv) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [inv, onClose]);

  if (!inv) return null;

  const status = invocationStatus(inv);
  const accent = toneVar(invocationTone(inv));

  const body =
    tab === "input"
      ? safeStringify(inv.input) || "— no input —"
      : tab === "output"
        ? safeStringify(inv.output) || (status === "running" ? "— still running —" : "— no output —")
        : tab === "logs"
          ? inv.logs.map((l) => l.message).join("") || "— no logs —"
          : JSON.stringify(inv, null, 2);

  return (
    <>
      <div className="animate-fade-in fixed inset-0 z-40 bg-black/40" onClick={onClose} aria-hidden />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={`Invocation ${fnLabel(inv.source)}`}
        className="animate-panel-in fixed top-0 right-0 z-50 flex h-screen w-[clamp(380px,42vw,640px)] flex-col border-l border-line bg-surface shadow-card"
      >
        {/* identity */}
        <header className="flex items-start gap-3 border-b border-line px-4 py-3">
          <span style={{ color: accent }} className="mt-0.5 font-mono text-lg leading-none">
            {statusGlyph(status)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="truncate text-base font-semibold">{fnLabel(inv.source)}</h2>
              <StatusPill tone={invocationTone(inv)} pulse={status === "running"}>
                {STATUS_LABEL[status]}
              </StatusPill>
            </div>
            <code className="block truncate font-mono text-[11px] text-fg-faint" title={inv.source}>
              {inv.source}
            </code>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded-sm px-2 py-1 font-mono text-fg-faint transition hover:bg-surface-2 hover:text-fg"
          >
            ✕
          </button>
        </header>

        {/* timing / report metadata */}
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-b border-line px-4 py-3">
          <Meta label="request id" value={inv.id} mono />
          <Meta label="duration" value={duration(inv)} />
          <Meta label="started" value={new Date(inv.start).toLocaleString()} />
          <Meta label="ended" value={inv.end ? new Date(inv.end).toLocaleString() : "—"} />
          {inv.cold && <Meta label="cold start" value="yes" />}
          {inv.report && <Meta label="memory" value={`${inv.report.memory} MB`} />}
          {inv.report && <Meta label="init" value={`${inv.report.init} ms`} />}
          {inv.report && <Meta label="billed size" value={String(inv.report.size)} />}
        </div>

        {/* errors */}
        {inv.errors.length > 0 && (
          <div className="border-b border-line px-4 py-3">
            {inv.errors.map((e, i) => (
              <pre
                key={i}
                className="overflow-auto rounded-sm border border-error/40 bg-canvas p-2 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-error"
              >
                {e.error}: {e.message}
                {(e.stack ?? []).length > 0 && "\n"}
                {(e.stack ?? []).map(frameText).join("\n")}
              </pre>
            ))}
          </div>
        )}

        {/* tabbed payloads */}
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
          <Segmented<Tab>
            value={tab}
            onChange={setTab}
            options={[
              { value: "input", label: "Input" },
              { value: "output", label: "Output" },
              { value: "logs", label: "Logs" },
              { value: "raw", label: "Raw JSON" },
            ]}
          />
          <CopyButton text={body} />
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-4">
          <pre className="overflow-auto font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-fg-dim">
            {body}
          </pre>
        </div>
      </aside>
    </>
  );
}

function Meta({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="font-mono text-[10px] tracking-wide text-fg-faint uppercase">{label}</div>
      <div className={`truncate text-xs text-fg ${mono ? "font-mono" : ""}`} title={value}>
        {value}
      </div>
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    });
  };

  return (
    <button
      onClick={copy}
      className="shrink-0 cursor-pointer rounded-sm border border-line px-2.5 py-1 font-mono text-xs text-fg-dim transition hover:border-accent hover:text-fg"
    >
      {copied ? "copied" : "copy"}
    </button>
  );
}
