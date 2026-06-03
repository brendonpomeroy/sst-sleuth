import { fnLabel } from "../format";
import type { ConnectionStatus, FunctionID, Invocation } from "../types";

interface FunctionSidebarProps {
  functions: FunctionID[];
  byFunction: Record<FunctionID, Invocation[]>;
  totalCount: number;
  selected: string | "all";
  status: ConnectionStatus;
  onSelect: (id: string | "all") => void;
}

/** Left rail: the case roster — every function in the dev stage, plus "all". */
export function FunctionSidebar({
  functions,
  byFunction,
  totalCount,
  selected,
  status,
  onSelect,
}: FunctionSidebarProps) {
  return (
    <nav className="w-56 shrink-0 overflow-y-auto border-r border-line-soft p-1.5">
      <FnRow
        label="All functions"
        count={totalCount}
        active={selected === "all"}
        onClick={() => onSelect("all")}
      />
      {functions.map((id) => (
        <FnRow
          key={id}
          className="animate-row-in"
          label={fnLabel(id)}
          count={byFunction[id]?.length ?? 0}
          active={selected === id}
          onClick={() => onSelect(id)}
        />
      ))}
      {functions.length === 0 && (
        <p className="p-3 font-mono text-xs leading-relaxed text-fg-faint">
          {status === "open"
            ? "On the case. No leads yet — trigger a function in your dev stage."
            : "Cold trail. Waiting for `sst dev` on localhost:13557…"}
        </p>
      )}
    </nav>
  );
}

function FnRow(props: {
  label: string;
  count: number;
  active: boolean;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      onClick={props.onClick}
      title={props.label}
      className={`flex w-full cursor-pointer items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-sm transition ${
        props.active ? "bg-accent/15 text-fg" : "text-fg-dim hover:bg-surface-2 hover:text-fg"
      } ${props.className ?? ""}`}
    >
      <span className="flex-1 truncate">{props.label}</span>
      <span className="rounded-full bg-surface-3 px-2 font-mono text-[11px] text-fg-faint">
        {props.count}
      </span>
    </button>
  );
}
