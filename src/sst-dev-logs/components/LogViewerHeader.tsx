import { BrandMark } from "../../components/BrandMark";
import { ThemeToggle } from "../../components/ThemeToggle";
import { Button } from "../../components/ui/Button";
import { StatusPill } from "../../components/ui/StatusPill";
import { connectionTone } from "../format";
import type { ConnectionStatus, DevInfo } from "../types";

/** Detective-voiced label for each connection state. */
const STATUS_LABEL: Record<ConnectionStatus, string> = {
  open: "on the case · connected",
  connecting: "tailing lead · connecting",
  closed: "cold trail · closed",
};

interface LogViewerHeaderProps {
  status: ConnectionStatus;
  info: DevInfo;
  /** Count after filtering. */
  shownCount: number;
  /** Total captured, before filtering. */
  totalCount: number;
  onClear: () => void;
  /** Export the currently-shown invocations to a JSON file. */
  onExport: () => void;
  exportStatus: "idle" | "exporting" | "error";
}

export function LogViewerHeader({
  status,
  info,
  shownCount,
  totalCount,
  onClear,
  onExport,
  exportStatus,
}: LogViewerHeaderProps) {
  const countLabel =
    shownCount === totalCount
      ? `${totalCount} on file`
      : `${shownCount} / ${totalCount} on file`;
  return (
    <header className="flex items-center gap-4 border-b border-line-soft bg-surface/70 px-4 py-2.5 backdrop-blur-md">
      <span className="flex items-center gap-2 font-semibold tracking-tight">
        <BrandMark className="h-6 w-6 text-accent" />
        Sleuth
      </span>

      <StatusPill tone={connectionTone(status)} pulse={status === "connecting"}>
        {STATUS_LABEL[status]}
      </StatusPill>

      {info.app && (
        <span className="font-mono text-xs text-fg-faint">
          {info.app}
          {info.stage ? ` / ${info.stage}` : ""}
        </span>
      )}

      <span className="ml-auto font-mono text-xs text-fg-dim">{countLabel}</span>
      <ThemeToggle />
      <Button
        variant="secondary"
        onClick={onExport}
        disabled={shownCount === 0 || exportStatus === "exporting"}
        title="Export the invocations in the current view to a JSON file"
        className="disabled:cursor-not-allowed disabled:opacity-50"
      >
        {exportStatus === "exporting"
          ? "Exporting…"
          : exportStatus === "error"
            ? "Export failed"
            : "Export JSON"}
      </Button>
      <Button variant="secondary" onClick={onClear}>
        Clear evidence
      </Button>
    </header>
  );
}
