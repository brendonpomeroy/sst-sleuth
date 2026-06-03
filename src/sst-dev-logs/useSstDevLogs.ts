/**
 * React hook around SstDevLogClient.
 *
 * Usage:
 *   const { status, all, byFunction, clearAll } = useSstDevLogs();
 *
 * The hook owns one client for the component's lifetime, starts it on mount,
 * and stops it on unmount.
 */

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { SstDevLogClient, type SstDevLogClientOptions } from "./client";
import type { DevLogSnapshot } from "./types";

export interface UseSstDevLogsResult extends DevLogSnapshot {
  clearAll: () => void;
  clearFunction: (functionID: string) => void;
}

export function useSstDevLogs(options: SstDevLogClientOptions = {}): UseSstDevLogsResult {
  // Keep one client instance for the component's lifetime.
  const clientRef = useRef<SstDevLogClient | null>(null);
  if (clientRef.current === null) {
    clientRef.current = new SstDevLogClient(options);
  }
  const client = clientRef.current;

  useEffect(() => {
    client.start();
    return () => client.stop();
  }, [client]);

  const subscribe = useMemo(() => client.subscribe.bind(client), [client]);
  const getSnapshot = useMemo(() => client.snapshot.bind(client), [client]);
  const snapshot = useSyncExternalStore<DevLogSnapshot>(subscribe, getSnapshot, getSnapshot);

  return {
    ...snapshot,
    clearAll: () => client.clearAll(),
    clearFunction: (id: string) => client.clearFunction(id),
  };
}
