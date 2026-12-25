/**
 * ViewModel for the activity firehose.
 *
 * Owns the accumulated, bounded list of `ActivityEvent`s from both feeds and the
 * filter state (source + free text), and derives the newest-first list the View
 * renders. The connection is opened on mount and torn down on unmount, so the
 * extra socket/stream subscriptions only exist while the firehose is on screen.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  tauriActivityRepository,
  type ActivityRepository,
} from "./activityRepository";
import type { ActivityEvent, ActivitySource } from "./activityEvents";
import type { ConnectionStatus } from "./types";

/** Cap retained events to bound memory on a busy stage. */
const MAX_EVENTS = 2000;

export type SourceFilter = "all" | ActivitySource;

export function useActivityLog(repo: ActivityRepository = tauriActivityRepository) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [socketStatus, setSocketStatus] = useState<ConnectionStatus>("connecting");
  const [streamStatus, setStreamStatus] = useState<ConnectionStatus>("connecting");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [query, setQuery] = useState("");
  const [paused, setPaused] = useState(false);

  // Read paused without re-subscribing the connection each toggle.
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    let active = true;
    let cleanup = () => {};

    repo
      .connect({
        onEvents: (incoming) => {
          if (pausedRef.current) return; // freeze the feed while paused
          setEvents((cur) => {
            const next = cur.concat(incoming);
            return next.length > MAX_EVENTS ? next.slice(-MAX_EVENTS) : next;
          });
        },
        onSocketStatus: setSocketStatus,
        onStreamStatus: setStreamStatus,
      })
      .then((c) => {
        if (active) cleanup = c;
        else c();
      })
      .catch(() => {
        setSocketStatus("closed");
        setStreamStatus("closed");
      });

    return () => {
      active = false;
      cleanup();
    };
  }, [repo]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events
      .filter((e) => sourceFilter === "all" || e.source === sourceFilter)
      .filter(
        (e) =>
          !q ||
          e.summary.toLowerCase().includes(q) ||
          e.type.toLowerCase().includes(q) ||
          (e.functionId ?? "").toLowerCase().includes(q),
      )
      .slice()
      .reverse(); // newest first
  }, [events, sourceFilter, query]);

  const clear = useCallback(() => setEvents([]), []);

  return {
    events: shown,
    totalCount: events.length,
    shownCount: shown.length,
    socketStatus,
    streamStatus,
    sourceFilter,
    setSourceFilter,
    query,
    setQuery,
    paused,
    setPaused,
    clear,
  };
}

export type ActivityLogViewModel = ReturnType<typeof useActivityLog>;
