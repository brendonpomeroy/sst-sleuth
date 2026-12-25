/**
 * SstDevLogClient — connects to the local `sst dev` WebSocket and accumulates
 * function invocations.
 *
 *   - Tries a list of socket URLs in round-robin order.
 *   - On close/error, retries after 3s.
 *   - Parses each message as `{ type, properties }`.
 *
 * Protocol (verified against a live SST v3 `sst dev`):
 *   - `cli.dev`     properties: { app, stage, region }   (handshake)
 *   - `invocation`  properties: Invocation[]              (full objects)
 *
 * The CLI sends *complete* invocation objects, re-sending the same `id` as the
 * invocation progresses (invoked → logs → success/error). We upsert by `id`
 * rather than reducing granular events.
 *
 * Framework-agnostic: subscribe() gives you a snapshot on every change.
 * A React wrapper lives in `useSstDevLogs.ts`.
 */

import type {
  CliDevProps,
  ConnectionStatus,
  DevInfo,
  DevLogSnapshot,
  FunctionID,
  Invocation,
  SstDevEvent,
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
  /** Optional logger for connection lifecycle and raw messages. */
  onLog?: (msg: string) => void;
}

type Listener = (snapshot: DevLogSnapshot) => void;

/** A raw, undecoded `{ type, properties }` frame — for an activity firehose. */
export interface RawSocketEvent {
  type: string;
  properties: unknown;
}
type RawListener = (event: RawSocketEvent) => void;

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
  private info: DevInfo = {};
  private byFunction: Record<FunctionID, Invocation[]> = {};
  private all: Invocation[] = [];
  /** Fast upsert lookup: requestID -> live invocation object (shared with the arrays). */
  private byId = new Map<string, Invocation>();
  /** Stable snapshot reference; only rebuilt when state changes (required by useSyncExternalStore). */
  private cached: DevLogSnapshot = { status: "connecting", info: {}, all: [], byFunction: {} };

  private readonly listeners = new Set<Listener>();
  private readonly rawListeners = new Set<RawListener>();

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

  /**
   * Subscribe to every raw `{ type, properties }` frame as it arrives — the
   * undecoded feed behind the upserted invocation view. Used by the activity
   * firehose; returns an unsubscribe function.
   */
  subscribeRaw(listener: RawListener): () => void {
    this.rawListeners.add(listener);
    return () => this.rawListeners.delete(listener);
  }

  /** Clear all accumulated invocations (UI "clear" button). */
  clearAll(): void {
    this.byFunction = {};
    this.all = [];
    this.byId.clear();
    this.emit();
  }

  /** Clear invocations for one function. */
  clearFunction(functionID: FunctionID): void {
    delete this.byFunction[functionID];
    this.all = this.all.filter((i) => {
      if (i.source === functionID) {
        this.byId.delete(i.id);
        return false;
      }
      return true;
    });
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

    // Fan out the raw frame first — the firehose sees every type, including the
    // ones the invocation switch below ignores.
    if (this.rawListeners.size > 0) {
      const raw: RawSocketEvent = { type: evt.type, properties: (evt as { properties?: unknown }).properties };
      for (const l of this.rawListeners) l(raw);
    }

    switch (evt.type) {
      case "invocation": {
        const props = evt.properties as Invocation[] | Invocation;
        const list = Array.isArray(props) ? props : [props];
        let changed = false;
        for (const raw of list) changed = this.upsert(raw) || changed;
        if (changed) this.emit();
        break;
      }
      case "cli.dev": {
        const p = evt.properties as CliDevProps;
        this.info = { app: p?.app, stage: p?.stage, region: p?.region };
        this.emit();
        break;
      }
      default:
        // Unhandled event type — surface raw for protocol drift debugging.
        this.onLog?.(`unhandled event: ${evt.type}`);
        return;
    }
  }

  /** Insert or update an invocation by id. Returns true if state changed. */
  private upsert(raw: Invocation): boolean {
    if (!raw || typeof raw.id !== "string" || typeof raw.source !== "string") return false;

    const normalized: Invocation = {
      id: raw.id,
      source: raw.source,
      start: typeof raw.start === "number" ? raw.start : Date.now(),
      end: typeof raw.end === "number" ? raw.end : undefined,
      cold: raw.cold ?? false,
      input: raw.input,
      output: raw.output,
      errors: Array.isArray(raw.errors) ? raw.errors : [],
      logs: Array.isArray(raw.logs) ? raw.logs : [],
      report: raw.report,
    };

    const existing = this.byId.get(raw.id);
    if (existing) {
      // Mutate in place: the same object lives in `all` and `byFunction`,
      // so one assign updates both views.
      Object.assign(existing, normalized);
      return true;
    }

    this.byId.set(raw.id, normalized);
    this.all.push(normalized);
    this.listFor(raw.source).push(normalized);
    this.trim(raw.source);
    return true;
  }

  private listFor(functionID: FunctionID): Invocation[] {
    let list = this.byFunction[functionID];
    if (!list) {
      list = [];
      this.byFunction[functionID] = list;
    }
    return list;
  }

  private trim(functionID: FunctionID): void {
    const list = this.byFunction[functionID];
    if (list.length <= this.maxPerFunction) return;
    const removed = list.splice(0, list.length - this.maxPerFunction);
    const removedIds = new Set(removed.map((i) => i.id));
    for (const id of removedIds) this.byId.delete(id);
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
    this.cached = { status: this.status, info: this.info, all: this.all, byFunction: this.byFunction };
    for (const l of this.listeners) l(this.cached);
  }
}
