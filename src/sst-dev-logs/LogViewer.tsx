/**
 * Minimal live log viewer for the local `sst dev` stream.
 *
 * Intentionally dependency-free (inline styles, no CSS framework) so it drops
 * into any React + Tauri project. Treat it as a starting point to restyle.
 *
 *   import { LogViewer } from "./sst-dev-logs/LogViewer";
 *   export default function App() { return <LogViewer />; }
 */

import { useMemo, useState } from "react";
import { useSstDevLogs } from "./useSstDevLogs";
import type { Invocation } from "./types";

/** Last element of an array, or undefined. */
function last<T>(arr: T[]): T | undefined {
  return arr.length ? arr[arr.length - 1] : undefined;
}

/** Short label from a function URN/id, e.g. ".../MyFunction" -> "MyFunction". */
function fnLabel(functionID: string): string {
  const byUrn = last(functionID.split("::"));
  if (byUrn && byUrn !== functionID) return byUrn;
  return last(functionID.split(/[/:]/)) || functionID;
}

function duration(inv: Invocation): string {
  if (inv.end === undefined) return "running…";
  const ms = inv.report?.duration ?? inv.end - inv.start;
  return `${ms}ms`;
}

/** A stack frame may arrive as `{ raw }` or a plain string. */
function frameText(frame: { raw: string } | string): string {
  return typeof frame === "string" ? frame : frame.raw;
}

function statusColor(status: string): string {
  return status === "open" ? "#3fb950" : status === "connecting" ? "#d29922" : "#f85149";
}

export function LogViewer() {
  const { status, info, all, byFunction, clearAll } = useSstDevLogs();
  const [selected, setSelected] = useState<string | "all">("all");

  const functions = useMemo(() => Object.keys(byFunction).sort(), [byFunction]);

  const shown = useMemo(() => {
    const list = selected === "all" ? all : byFunction[selected] ?? [];
    return list.slice().reverse(); // newest first
  }, [selected, all, byFunction]);

  return (
    <div style={S.root}>
      <header style={S.header}>
        <span style={{ ...S.dot, background: statusColor(status) }} />
        <strong>sst dev logs</strong>
        {info.app && (
          <span style={S.muted}>
            {info.app}
            {info.stage ? ` / ${info.stage}` : ""}
          </span>
        )}
        <span style={{ marginRight: "auto" }} />
        <span style={S.muted}>{all.length} invocations</span>
        <button style={S.btn} onClick={clearAll}>
          Clear
        </button>
      </header>

      <div style={S.body}>
        <nav style={S.sidebar}>
          <FnRow
            label="All functions"
            count={all.length}
            active={selected === "all"}
            onClick={() => setSelected("all")}
          />
          {functions.map((id) => (
            <FnRow
              key={id}
              label={fnLabel(id)}
              count={byFunction[id]?.length ?? 0}
              active={selected === id}
              onClick={() => setSelected(id)}
            />
          ))}
          {functions.length === 0 && (
            <p style={{ ...S.muted, padding: 12 }}>
              {status === "open"
                ? "Connected. Waiting for invocations — trigger a function in your dev stage."
                : "Waiting for `sst dev` on localhost:13557…"}
            </p>
          )}
        </nav>

        <main style={S.list}>
          {shown.map((inv) => (
            <InvocationCard key={inv.id} inv={inv} showFn={selected === "all"} />
          ))}
        </main>
      </div>
    </div>
  );
}

function FnRow(props: { label: string; count: number; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={props.onClick}
      style={{ ...S.fnRow, ...(props.active ? S.fnRowActive : null) }}
      title={props.label}
    >
      <span style={S.ellipsis}>{props.label}</span>
      <span style={S.badge}>{props.count}</span>
    </button>
  );
}

function InvocationCard({ inv, showFn }: { inv: Invocation; showFn: boolean }) {
  const [open, setOpen] = useState(false);
  const failed = inv.errors.length > 0;
  const running = inv.end === undefined;
  const accent = failed ? "#f85149" : running ? "#d29922" : "#3fb950";

  return (
    <div style={{ ...S.card, borderLeft: `3px solid ${accent}` }}>
      <button style={S.cardHead} onClick={() => setOpen((v) => !v)}>
        <span style={{ color: accent }}>{failed ? "✕" : running ? "•" : "✓"}</span>
        {showFn && <span style={S.cardFn}>{fnLabel(inv.source)}</span>}
        <span style={S.muted}>{new Date(inv.start).toLocaleTimeString()}</span>
        <span style={{ ...S.muted, marginLeft: "auto" }}>{duration(inv)}</span>
        <code style={S.reqId}>{inv.id.slice(0, 8)}</code>
      </button>

      {open && (
        <div style={S.cardBody}>
          {inv.logs.length > 0 && (
            <pre style={S.logs}>
              {inv.logs.map((l) => l.message).join("")}
            </pre>
          )}
          {inv.errors.map((e, i) => (
            <pre key={i} style={S.error}>
              {e.error}: {e.message}
              {"\n"}
              {(e.stack ?? []).map(frameText).join("\n")}
            </pre>
          ))}
          {inv.input !== undefined && (
            <Detail label="input" value={inv.input} />
          )}
          {inv.output !== undefined && (
            <Detail label="output" value={inv.output} />
          )}
        </div>
      )}
    </div>
  );
}

function Detail({ label, value }: { label: string; value: unknown }) {
  return (
    <details style={{ marginTop: 6 }}>
      <summary style={S.muted}>{label}</summary>
      <pre style={S.json}>{safeStringify(value)}</pre>
    </details>
  );
}

function safeStringify(v: unknown): string {
  try {
    return typeof v === "string" ? v : JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

const mono =
  'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';

const S: Record<string, React.CSSProperties> = {
  root: {
    display: "flex",
    flexDirection: "column",
    height: "100vh",
    color: "#e6edf3",
    background: "#0d1117",
    fontFamily: "system-ui, sans-serif",
    fontSize: 13,
  },
  header: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "10px 14px",
    borderBottom: "1px solid #21262d",
  },
  dot: { width: 9, height: 9, borderRadius: "50%", display: "inline-block" },
  muted: { color: "#8b949e" },
  btn: {
    background: "#21262d",
    color: "#e6edf3",
    border: "1px solid #30363d",
    borderRadius: 6,
    padding: "4px 10px",
    cursor: "pointer",
  },
  body: { display: "flex", flex: 1, minHeight: 0 },
  sidebar: {
    width: 220,
    borderRight: "1px solid #21262d",
    overflowY: "auto",
    padding: 6,
    flexShrink: 0,
  },
  fnRow: {
    display: "flex",
    alignItems: "center",
    gap: 8,
    width: "100%",
    background: "transparent",
    color: "#e6edf3",
    border: "none",
    borderRadius: 6,
    padding: "7px 9px",
    cursor: "pointer",
    textAlign: "left",
  },
  fnRowActive: { background: "#1f6feb33" },
  ellipsis: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 },
  badge: {
    background: "#21262d",
    color: "#8b949e",
    borderRadius: 10,
    padding: "1px 7px",
    fontSize: 11,
  },
  list: { flex: 1, overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 8 },
  card: { background: "#161b22", border: "1px solid #21262d", borderRadius: 8, overflow: "hidden" },
  cardHead: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    width: "100%",
    background: "transparent",
    color: "#e6edf3",
    border: "none",
    padding: "9px 12px",
    cursor: "pointer",
    textAlign: "left",
  },
  cardFn: { fontWeight: 600 },
  reqId: { color: "#8b949e", fontFamily: mono, fontSize: 11 },
  cardBody: { padding: "0 12px 12px", borderTop: "1px solid #21262d" },
  logs: {
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    fontFamily: mono,
    fontSize: 12,
    margin: "10px 0 0",
    color: "#c9d1d9",
  },
  error: {
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    fontFamily: mono,
    fontSize: 12,
    margin: "10px 0 0",
    color: "#ff7b72",
  },
  json: {
    whiteSpace: "pre-wrap",
    wordBreak: "break-word",
    fontFamily: mono,
    fontSize: 12,
    background: "#0d1117",
    border: "1px solid #21262d",
    borderRadius: 6,
    padding: 8,
    marginTop: 6,
  },
};
