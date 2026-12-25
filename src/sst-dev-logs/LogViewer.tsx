/**
 * Live viewer for the local `sst dev` stream — the Sleuth case board.
 *
 * A dumb View: all presentation logic lives in `useLogViewerViewModel`; all
 * styling derives from the design tokens in `index.css` via Tailwind utilities
 * and the shared `components/ui` primitives. This file only wires the ViewModel
 * to design-system components.
 *
 *   import { LogViewer } from "./sst-dev-logs/LogViewer";
 *   export default function App() { return <LogViewer />; }
 */

import { useLogViewerViewModel } from "./useLogViewerViewModel";
import { Appear } from "../components/ui/Appear";
import { Segmented } from "../components/ui/Segmented";
import { ActivityLog } from "./components/ActivityLog";
import { EmptyState } from "./components/EmptyState";
import { FunctionSidebar } from "./components/FunctionSidebar";
import { InvocationPanel } from "./components/InvocationPanel";
import { InvocationRow } from "./components/InvocationRow";
import { LogViewerHeader } from "./components/LogViewerHeader";
import { ProblemsBanner } from "./components/ProblemsBanner";
import { Toolbar } from "./components/Toolbar";

export function LogViewer() {
  const vm = useLogViewerViewModel();

  return (
    <div className="flex h-screen flex-col font-ui text-sm text-fg">
      <LogViewerHeader
        status={vm.status}
        info={vm.info}
        shownCount={vm.shownCount}
        totalCount={vm.totalCount}
        onClear={vm.clearAll}
        onExport={vm.exportShown}
        exportStatus={vm.exportStatus}
      />

      <div className="flex items-center gap-3 border-b border-line-soft bg-surface/50 px-3 py-1.5">
        <Segmented
          value={vm.viewMode}
          options={[
            { value: "board", label: "case board" },
            { value: "activity", label: "activity" },
          ]}
          onChange={vm.setViewMode}
        />
        <span className="font-mono text-[11px] text-fg-faint">
          {vm.viewMode === "board"
            ? "/socket invocations"
            : "all events · /socket + /stream"}
        </span>
      </div>

      {vm.viewMode === "activity" ? (
        <ActivityLog />
      ) : (
        <>
          <Toolbar vm={vm} />

          <ProblemsBanner
            problems={vm.problems}
            onDismiss={vm.dismissProblem}
            onClear={vm.clearProblems}
          />

          <div className="flex min-h-0 flex-1">
            <FunctionSidebar
              functions={vm.functions}
              byFunction={vm.byFunction}
              totalCount={vm.totalCount}
              selected={vm.selected}
              status={vm.status}
              onSelect={vm.select}
            />

            <main className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
              {vm.shown.map((inv) => (
                <Appear key={inv.id}>
                  <InvocationRow
                    inv={inv}
                    display={vm.display}
                    customLabels={vm.customLabels}
                    selected={vm.inspected?.id === inv.id}
                    onSelect={() => vm.inspect(inv)}
                  />
                </Appear>
              ))}

              {vm.shown.length === 0 &&
                (vm.totalCount > 0 ? (
                  <EmptyState
                    title="No matches."
                    hint="No invocations match the current filters. Loosen a rule or clear them."
                  />
                ) : (
                  <EmptyState
                    title={vm.status === "open" ? "No leads yet." : "Cold trail."}
                    hint={
                      vm.status === "open"
                        ? "Trigger a function in your dev stage and its invocations land here."
                        : "Lost the connection to `localhost:13557`. Waiting for `sst dev`…"
                    }
                  />
                ))}
            </main>
          </div>

          <InvocationPanel inv={vm.inspected} onClose={vm.closeInspector} />
        </>
      )}
    </div>
  );
}
