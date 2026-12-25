import { Button } from "../../components/ui/Button";
import { Segmented } from "../../components/ui/Segmented";
import { StatusPill } from "../../components/ui/StatusPill";
import { TextInput } from "../../components/ui/TextInput";
import { connectionTone } from "../format";
import { useActivityLog, type SourceFilter } from "../useActivityLog";
import type { ActivityEvent, ActivityTone } from "../activityEvents";
import { EmptyState } from "./EmptyState";

/** Tone → spot colour for the row dot and accent. */
const TONE_COLOR: Record<ActivityTone, string> = {
  error: "var(--error)",
  ok: "var(--ok)",
  info: "var(--info)",
  neutral: "var(--color-fg-faint)",
};

const SOURCE_OPTIONS: { value: SourceFilter; label: string }[] = [
  { value: "all", label: "both" },
  { value: "socket", label: "socket" },
  { value: "stream", label: "stream" },
];

/**
 * The activity firehose: every event from both feeds — `/socket` invocations
 * and the full `/stream` bus (logs, lifecycle, deploy, errors) — newest first,
 * filterable by source and free text. A dumb View over `useActivityLog`.
 */
export function ActivityLog() {
  const vm = useActivityLog();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* filter / control bar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-line-soft bg-surface/60 px-3 py-2">
        <Segmented value={vm.sourceFilter} options={SOURCE_OPTIONS} onChange={vm.setSourceFilter} />
        <TextInput
          value={vm.query}
          onChange={(e) => vm.setQuery(e.target.value)}
          placeholder="filter by text, type, function…"
          className="w-64"
        />

        <span className="flex items-center gap-1.5">
          <StatusPill tone={connectionTone(vm.socketStatus)} pulse={vm.socketStatus === "connecting"}>
            socket
          </StatusPill>
          <StatusPill tone={connectionTone(vm.streamStatus)} pulse={vm.streamStatus === "connecting"}>
            stream
          </StatusPill>
        </span>

        <span className="ml-auto font-mono text-xs text-fg-dim">
          {vm.shownCount === vm.totalCount
            ? `${vm.totalCount} events`
            : `${vm.shownCount} / ${vm.totalCount} events`}
        </span>
        <Button variant="ghost" onClick={() => vm.setPaused(!vm.paused)}>
          {vm.paused ? "Resume" : "Pause"}
        </Button>
        <Button variant="secondary" onClick={vm.clear}>
          Clear
        </Button>
      </div>

      {/* feed */}
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {vm.events.length === 0 ? (
          <EmptyState
            title="Quiet on the wire."
            hint="No events match. Trigger a function, loosen the filter, or check the connection."
          />
        ) : (
          <ul className="divide-y divide-line-soft">
            {vm.events.map((e) => (
              <ActivityRow key={e.id} event={e} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ActivityRow({ event }: { event: ActivityEvent }) {
  const color = TONE_COLOR[event.tone];
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-1.5 hover:bg-surface-2">
          <span className="font-mono text-[11px] text-fg-faint tabular-nums">
            {new Date(event.at).toLocaleTimeString()}
          </span>
          <span
            className="shrink-0 rounded-xs px-1.5 py-0.5 font-mono text-[10px] uppercase"
            style={{
              color: event.source === "stream" ? "var(--info)" : "var(--accent)",
              background: `color-mix(in srgb, ${event.source === "stream" ? "var(--info)" : "var(--accent)"} 12%, transparent)`,
            }}
          >
            {event.source}
          </span>
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
          <code className="shrink-0 font-mono text-[11px] text-fg-faint">{event.type}</code>
          <span className="truncate font-mono text-xs" style={{ color }}>
            {event.summary}
          </span>
          <span aria-hidden className="ml-auto font-mono text-fg-faint transition group-open:rotate-90">
            ›
          </span>
        </summary>
        <pre className="max-h-80 overflow-auto border-t border-line-soft bg-surface-2 px-4 py-2 font-mono text-[11px] text-fg-dim">
          {JSON.stringify(event.raw, null, 2)}
        </pre>
      </details>
    </li>
  );
}
