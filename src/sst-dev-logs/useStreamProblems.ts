/**
 * ViewModel slice for `/stream` problems.
 *
 * Owns the accumulated list of `StreamProblem`s (errors + build failures that
 * the `/socket` invocation feed structurally can't show), dedupes them by their
 * stable id, and tracks per-id dismissal. Composed into `useLogViewerViewModel`
 * so the View sees one ViewModel surface.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  tauriStreamRepository,
  type StreamRepository,
} from "./streamRepository";
import type { StreamProblem } from "./streamEvents";
import type { ConnectionStatus } from "./types";

/** Cap retained problems to bound memory in a long-running session. */
const MAX_PROBLEMS = 200;

export function useStreamProblems(repo: StreamRepository = tauriStreamRepository) {
  const [problems, setProblems] = useState<StreamProblem[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [status, setStatus] = useState<ConnectionStatus>("connecting");

  useEffect(() => {
    let active = true;
    let cleanup = () => {};

    repo
      .connect({
        onProblem: (p) =>
          setProblems((cur) => {
            if (cur.some((x) => x.id === p.id)) return cur; // dedup re-sends
            const next = [...cur, p];
            return next.length > MAX_PROBLEMS ? next.slice(-MAX_PROBLEMS) : next;
          }),
        onStatus: setStatus,
      })
      .then((c) => {
        if (active) cleanup = c;
        else c(); // unmounted before connect resolved — tear down immediately
      })
      .catch(() => setStatus("closed"));

    return () => {
      active = false;
      cleanup();
    };
  }, [repo]);

  const visible = useMemo(
    () => problems.filter((p) => !dismissed.has(p.id)),
    [problems, dismissed],
  );

  const dismissProblem = useCallback((id: string) => {
    setDismissed((s) => new Set(s).add(id));
  }, []);

  const clearProblems = useCallback(() => {
    setProblems([]);
    setDismissed(new Set());
  }, []);

  return {
    problems: visible,
    streamStatus: status,
    dismissProblem,
    clearProblems,
  };
}
