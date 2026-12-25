/**
 * ViewModel for the log viewer.
 *
 * Owns all presentation state — selected function, display toggles, and filter
 * rules — and derives the filtered, ordered list the View renders. The View
 * (`LogViewer`) holds no business logic; it reads this surface and calls its
 * commands.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSstDevLogs } from "./useSstDevLogs";
import {
  defaultDisplayOptions,
  loadDisplayOptions,
  saveDisplayOptions,
  type DisplayField,
  type DisplayOptions,
} from "./displayFields";
import {
  applyFilters,
  newRule,
  type FilterCombinator,
  type FilterKey,
  type FilterOp,
  type FilterRule,
} from "./filters";
import {
  loadCustomLabels,
  newCustomLabel,
  saveCustomLabels,
  type CustomLabel,
} from "./customLabels";
import { tauriExportRepository, type ExportRepository } from "./exportRepository";
import { useStreamProblems } from "./useStreamProblems";
import type { StreamRepository } from "./streamRepository";
import type { Invocation } from "./types";

export function useLogViewerViewModel(
  exportRepo: ExportRepository = tauriExportRepository,
  streamRepo?: StreamRepository,
) {
  const logs = useSstDevLogs();
  const stream = useStreamProblems(streamRepo);

  const [viewMode, setViewMode] = useState<"board" | "activity">("board");

  const [selected, setSelected] = useState<string | "all">("all");
  const [display, setDisplay] = useState<DisplayOptions>(loadDisplayOptions);
  const [rules, setRules] = useState<FilterRule[]>([]);
  const [combinator, setCombinator] = useState<FilterCombinator>("and");
  const [customLabels, setCustomLabels] = useState<CustomLabel[]>(loadCustomLabels);
  const [inspectedId, setInspectedId] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<"idle" | "exporting" | "error">("idle");

  // Persist display toggles + custom labels across sessions (best-effort).
  useEffect(() => saveDisplayOptions(display), [display]);
  useEffect(() => saveCustomLabels(customLabels), [customLabels]);

  const functions = useMemo(
    () => Object.keys(logs.byFunction).sort(),
    [logs.byFunction],
  );

  const shown = useMemo(() => {
    const base = selected === "all" ? logs.all : logs.byFunction[selected] ?? [];
    return applyFilters(base, rules, combinator).slice().reverse(); // newest first
  }, [selected, logs.all, logs.byFunction, rules, combinator]);

  /** Count after filtering, for the selected scope. */
  const shownCount = shown.length;

  /* ── inspection (right-hand detail panel) ──────────────────────────────── */

  // Resolve by id against live data so the panel reflects late-arriving state
  // (SST re-sends the same invocation `id` as it completes).
  const inspected = useMemo<Invocation | null>(
    () => (inspectedId ? logs.all.find((i) => i.id === inspectedId) ?? null : null),
    [inspectedId, logs.all],
  );

  const inspect = useCallback((inv: Invocation) => setInspectedId(inv.id), []);
  const closeInspector = useCallback(() => setInspectedId(null), []);

  /* ── display commands ──────────────────────────────────────────────────── */

  const toggleField = useCallback((key: DisplayField) => {
    setDisplay((d) => ({ ...d, [key]: !d[key] }));
  }, []);

  const resetDisplay = useCallback(() => {
    setDisplay(defaultDisplayOptions());
  }, []);

  /* ── custom-label commands ─────────────────────────────────────────────── */

  const addCustomLabel = useCallback(() => {
    setCustomLabels((ls) => [...ls, newCustomLabel()]);
  }, []);

  const updateCustomLabel = useCallback((id: string, expr: string) => {
    setCustomLabels((ls) => ls.map((l) => (l.id === id ? { ...l, expr } : l)));
  }, []);

  const removeCustomLabel = useCallback((id: string) => {
    setCustomLabels((ls) => ls.filter((l) => l.id !== id));
  }, []);

  /* ── filter commands ───────────────────────────────────────────────────── */

  const addRule = useCallback(() => {
    setRules((rs) => [...rs, newRule()]);
  }, []);

  const updateRule = useCallback(
    (id: string, patch: Partial<Pick<FilterRule, "key" | "op" | "value" | "expr">>) => {
      setRules((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    },
    [],
  );

  const removeRule = useCallback((id: string) => {
    setRules((rs) => rs.filter((r) => r.id !== id));
  }, []);

  const clearRules = useCallback(() => setRules([]), []);

  /* ── export ────────────────────────────────────────────────────────────── */

  /** Export the currently-shown invocations (post-filter) to a JSON file. */
  const exportShown = useCallback(async () => {
    if (shown.length === 0 || exportStatus === "exporting") return;
    setExportStatus("exporting");
    try {
      await exportRepo.exportInvocations(shown, logs.info);
      setExportStatus("idle");
    } catch {
      setExportStatus("error");
      setTimeout(() => setExportStatus("idle"), 2000);
    }
  }, [shown, logs.info, exportRepo, exportStatus]);

  return {
    // connection / data
    status: logs.status,
    info: logs.info,
    totalCount: logs.all.length,
    byFunction: logs.byFunction,
    functions,

    // selection
    selected,
    select: setSelected,

    // derived list
    shown,
    shownCount,

    // export
    exportStatus,
    exportShown,

    // view mode (case board vs. raw activity firehose)
    viewMode,
    setViewMode,

    // stream problems (errors/builds the /socket feed can't show)
    problems: stream.problems,
    streamStatus: stream.streamStatus,
    dismissProblem: stream.dismissProblem,
    clearProblems: stream.clearProblems,

    // inspection panel
    inspected,
    inspect,
    closeInspector,

    // display toggles
    display,
    toggleField,
    resetDisplay,

    // custom labels
    customLabels,
    addCustomLabel,
    updateCustomLabel,
    removeCustomLabel,

    // filters
    rules,
    combinator,
    setCombinator,
    addRule,
    updateRule,
    removeRule,
    clearRules,

    // passthrough
    clearAll: logs.clearAll,
  };
}

export type LogViewerViewModel = ReturnType<typeof useLogViewerViewModel>;
export type { DisplayField, FilterKey, FilterOp };
