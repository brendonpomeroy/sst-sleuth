/**
 * SstDevLogClient — connects to the local `sst dev` WebSocket and accumulates
 * function invocations.
 *
 * Behaviour mirrors the SST Console SPA:
 *   - Tries a list of socket URLs in round-robin order.
 *   - On close/error, retries after 3s.
 *   - Parses each message as `{ type, properties }` and reduces it into
 *     per-invocation state keyed by requestID.
 *
 * Framework-agnostic: subscribe() gives you a snapshot on every change.
 * A React wrapper lives in `useSstDevLogs.ts`.
 */

import type {
  ConnectionStatus,
  DevLogSnapshot,
  FunctionErrorProps,
  FunctionID,
  FunctionInvokedProps,
  FunctionSuccessProps,
  Invocation,
  LogClearedProps,
  SstDevEvent,
  WorkerStdoutProps,
} from "./types";

/** Default socket URLs the SST CLI listens on, in priority order. */
export const DEFAULT_DEV_SOCKET_URLS = [
  "ws://localhost:13557/socket",
  "wss://localhost:13557/socket",
  "wss://localhost:14557/socket",
] as const;

const RECONNECT_MS = 3000;

export interface SstDevLogClientOptions {
  /** Override the socket URL list (e.g. a custom port). */
  urls?: readonly string[];
  /** Reconnect delay in ms. Default 3000. */
  reconnectMs?: number;
  /** Cap stored invocations per function to bound memory. Default 500. */
  maxPerFunction?: number;
  /** Inject a WebSocket implementation (tests / non-browser). Defaults to global. */
  webSocketImpl?: typeof WebSocket;
  /** Optional logger for connection lifecycle. */
  onLog?: (msg: string) => void;
}

type Listener = (snapshot: DevLogSnapshot) => void;

export class SstDevLogClient {
  private readonly urls: readonly string[];
  private readonly reconnectMs: number;
  private readonly maxPerFunction: number;
  private readonly WS: typeof WebSocket;
  private readonly onLog?: (msg: string) => void;

  private ws: WebSocket | null = null;
  private urlIndex = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private stopped = false;

  private status: ConnectionStatus = "connecting";
  private byFunction: Record<FunctionID, Invocation[]> = {};
  private all: Invocation[] = [];
  /** Stable snapshot reference; only rebuilt when state changes (required by useSyncExternalStore). */
  private cached: DevLogSnapshot = { status: "connecting", all: [], byFunction: {} };

  private readonly listeners = new Set<Listener>();

  constructor(opts: SstDevLogClientOptions = {}) {
    this.urls = opts.urls?.length ? opts.urls : DEFAULT_DEV_SOCKET_URLS;
    this.reconnectMs = opts.reconnectMs ?? RECONNECT_MS;
    this.maxPerFunction = opts.maxPerFunction ?? 500;
    const impl = opts.webSocketImpl ?? (globalThis as { WebSocket?: typeof WebSocket }).WebSocket;
    if (!impl) throw new Error("No WebSocket implementation available; pass options.webSocketImpl.");
    this.WS = impl;
    this.onLog = opts.onLog;
  }

  /** Open the connection and start receiving. */
  start(): void {
    this.stopped = false;
    this.connect();
  }

  /** Close the connection and stop reconnecting. */
  stop(): void {
    this.stopped = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.setStatus("closed");
  }

  /** Subscribe to snapshots. Returns an unsubscribe function. */
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot());
    return () => this.listeners.delete(listener);
  }

  /** Current immutable snapshot (stable reference between changes). */
  snapshot(): DevLogSnapshot {
    return this.cached;
  }

  /** Clear all accumulated invocations (UI "clear" button). */
  clearAll(): void {
    this.byFunction = {};
    this.all = [];
    this.emit();
  }

  /** Clear invocations for one function. */
  clearFunction(functionID: FunctionID): void {
    delete this.byFunction[functionID];
    this.all = this.all.filter((i) => i.source !== functionID);
    this.emit();
  }

  /* ── connection ──────────────────────────────────────────────────────── */

  private connect(): void {
    if (this.stopped) return;
    const url = this.urls[this.urlIndex % this.urls.length];
    this.urlIndex++;
    this.onLog?.(`connecting to ${url}`);
    this.setStatus("connecting");

    let ws: WebSocket;
    try {
      ws = new this.WS(url);
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      this.onLog?.(`connected to ${url}`);
      this.setStatus("open");
    };
    ws.onmessage = (e: MessageEvent) => this.handleMessage(e.data);
    ws.onclose = () => {
      this.setStatus("closed");
      this.scheduleReconnect();
    };
    ws.onerror = () => {
      // onclose usually follows; guard against environments that only fire error.
      this.scheduleReconnect();
    };
  }

  private scheduleReconnect(): void {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectMs);
  }

  /* ── message handling ────────────────────────────────────────────────── */

  private handleMessage(data: unknown): void {
    let evt: SstDevEvent;
    try {
      evt = JSON.parse(String(data)) as SstDevEvent;
    } catch {
      return;
    }
    if (!evt || typeof evt.type !== "string") return;

    switch (evt.type) {
      case "function.invoked":
        this.onInvoked(evt.properties as FunctionInvokedProps);
        break;
      case "worker.stdout":
        this.onStdout(evt.properties as WorkerStdoutProps);
        break;
      case "function.success":
        this.onSuccess(evt.properties as FunctionSuccessProps);
        break;
      case "function.error":
        this.onError(evt.properties as FunctionErrorProps);
        break;
      case "log.cleared":
        this.clearFunction((evt.properties as LogClearedProps).source);
        return; // clearFunction already emits
      default:
        return; // unhandled event type
    }
    this.emit();
  }

  private listFor(functionID: FunctionID): Invocation[] {
    let list = this.byFunction[functionID];
    if (!list) {
      list = [];
      this.byFunction[functionID] = list;
    }
    return list;
  }

  /** Find the most recent still-running invocation for a function. */
  private findLive(functionID: FunctionID): Invocation | undefined {
    const list = this.byFunction[functionID];
    if (!list) return undefined;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].end === undefined) return list[i];
    }
    return undefined;
  }

  private onInvoked(p: FunctionInvokedProps): void {
    const invocation: Invocation = {
      id: p.requestID,
      source: p.functionID,
      start: Date.now(),
      cold: false,
      input: p.event,
      errors: [],
      logs: [],
    };
    const list = this.listFor(p.functionID);
    list.push(invocation);
    this.all.push(invocation);
    this.trim(p.functionID);
  }

  private onStdout(p: WorkerStdoutProps): void {
    const live = this.findLive(p.functionID);
    if (!live) return;
    live.logs.push({
      id: Math.random().toString(36).slice(2),
      message: p.message,
      timestamp: Date.now(),
    });
  }

  private onSuccess(p: FunctionSuccessProps): void {
    const live = this.findLive(p.functionID);
    if (!live) return;
    live.end = Date.now();
    live.output = p.body;
  }

  private onError(p: FunctionErrorProps): void {
    const live = this.findLive(p.functionID);
    if (!live) return;
    live.end = Date.now();
    live.errors.push({
      id: live.id,
      error: p.errorType,
      message: p.errorMessage,
      stack: (p.trace ?? []).map((raw) => ({ raw })),
      failed: true,
    });
  }

  private trim(functionID: FunctionID): void {
    const list = this.byFunction[functionID];
    if (list.length <= this.maxPerFunction) return;
    const removed = list.splice(0, list.length - this.maxPerFunction);
    const removedIds = new Set(removed.map((i) => i.id));
    this.all = this.all.filter((i) => !(i.source === functionID && removedIds.has(i.id)));
  }

  /* ── notify ──────────────────────────────────────────────────────────── */

  private setStatus(status: ConnectionStatus): void {
    if (this.status === status) return;
    this.status = status;
    this.emit();
  }

  private emit(): void {
    // Rebuild the cached snapshot with fresh references so consumers see a change.
    this.all = this.all.slice();
    this.byFunction = { ...this.byFunction };
    this.cached = { status: this.status, all: this.all, byFunction: this.byFunction };
    for (const l of this.listeners) l(this.cached);
  }
}
