/**
 * Types for the SST local-dev log stream.
 *
 * When you run `sst dev`, the SST CLI runs a local server that exposes a
 * WebSocket. The Console SPA connects to it and renders function invocations
 * live. These types describe that wire protocol and the accumulated
 * client-side state.
 *
 * Wire format: every message is JSON of the form `{ type, properties }`.
 *
 * NOTE: verified against a live `sst dev` (SST v3) socket. The CLI does NOT
 * send granular `function.invoked` / `worker.stdout` / `function.success`
 * events. Instead it sends a single `invocation` event whose `properties` is
 * an array of *complete* invocation objects, re-sent (with the same `id`) each
 * time an invocation's state changes. The client upserts them by `id`.
 */

/** A function's identity in the dev stream (its URN / functionID). */
export type FunctionID = string;

/* ── Accumulated / wire invocation shape ────────────────────────────────── */

export interface InvocationLogLine {
  id: string;
  message: string;
  /** epoch ms */
  timestamp: number;
}

export interface InvocationError {
  id?: string;
  /** errorType */
  error: string;
  /** errorMessage */
  message: string;
  /** Stack frames. SST sends `{ raw }[]`; tolerate plain strings too. */
  stack?: ({ raw: string } | string)[];
  failed?: boolean;
}

/** Lambda-style execution report SST attaches when an invocation completes. */
export interface InvocationReport {
  duration: number;
  init: number;
  size: number;
  memory: number;
  xray: string;
}

/**
 * A single function invocation. This is the object SST sends in the
 * `invocation` event's `properties` array — we store it largely as-is.
 */
export interface Invocation {
  /** requestID */
  id: string;
  /** functionID the invocation belongs to */
  source: FunctionID;
  /** epoch ms when invoked */
  start: number;
  /** epoch ms when it succeeded/failed; undefined while running */
  end?: number;
  /** SST doesn't derive cold starts from this stream; defaults to false. */
  cold: boolean;
  /** invocation input/event */
  input?: unknown;
  /** response body on success */
  output?: unknown;
  errors: InvocationError[];
  logs: InvocationLogLine[];
  report?: InvocationReport;
}

/* ── Raw wire events ────────────────────────────────────────────────────── */

/** Sent once on connect: identifies the app/stage `sst dev` is running. */
export interface CliDevProps {
  app: string;
  stage: string;
  region: string;
}

/** Discriminated union of the events we handle. Unknown types are ignored. */
export type SstDevEvent =
  | { type: "invocation"; properties: Invocation[] | Invocation }
  | { type: "cli.dev"; properties: CliDevProps }
  | { type: string; properties: unknown };

/* ── Accumulated client-side state ──────────────────────────────────────── */

export type ConnectionStatus = "connecting" | "open" | "closed";

/** App/stage info from the `cli.dev` handshake. */
export interface DevInfo {
  app?: string;
  stage?: string;
  region?: string;
}

/** Snapshot handed to subscribers on every change. */
export interface DevLogSnapshot {
  status: ConnectionStatus;
  info: DevInfo;
  /** All invocations, newest last, across every function. */
  all: Invocation[];
  /** Invocations grouped by functionID. */
  byFunction: Record<FunctionID, Invocation[]>;
}
