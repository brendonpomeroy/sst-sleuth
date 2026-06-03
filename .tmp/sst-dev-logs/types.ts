/**
 * Types for the SST local-dev log stream.
 *
 * When you run `sst dev`, the SST CLI runs a local server that exposes a
 * WebSocket. The Console SPA connects to it and renders function invocations
 * live. These types describe that wire protocol (reconstructed from the Console
 * bundle) and the accumulated client-side state.
 *
 * Wire format: every message is JSON of the form `{ type, properties }`.
 */

/** A function's identity in the dev stream (its URN / functionID). */
export type FunctionID = string;

/* ── Raw wire events (properties payloads) ──────────────────────────────── */

export interface FunctionInvokedProps {
  functionID: FunctionID;
  requestID: string;
  /** The event/input the function was invoked with. */
  event: unknown;
}

export interface WorkerStdoutProps {
  functionID: FunctionID;
  message: string;
}

export interface FunctionSuccessProps {
  functionID: FunctionID;
  requestID: string;
  /** The function's response body. */
  body: unknown;
}

export interface FunctionErrorProps {
  functionID: FunctionID;
  requestID: string;
  errorType: string;
  errorMessage: string;
  /** Stack frames as raw strings. */
  trace: string[];
}

export interface LogClearedProps {
  /** functionID whose logs were cleared. */
  source: FunctionID;
}

/** Discriminated union of the events we handle. Unknown types are ignored. */
export type SstDevEvent =
  | { type: "function.invoked"; properties: FunctionInvokedProps }
  | { type: "worker.stdout"; properties: WorkerStdoutProps }
  | { type: "function.success"; properties: FunctionSuccessProps }
  | { type: "function.error"; properties: FunctionErrorProps }
  | { type: "log.cleared"; properties: LogClearedProps }
  | { type: "cli.dev"; properties: unknown }
  | { type: string; properties: unknown };

/* ── Accumulated client-side state ──────────────────────────────────────── */

export interface InvocationLogLine {
  id: string;
  message: string;
  /** epoch ms */
  timestamp: number;
}

export interface InvocationError {
  id: string;
  error: string; // errorType
  message: string; // errorMessage
  stack: { raw: string }[];
  failed: true;
}

/**
 * A single function invocation, built up as events arrive.
 * Matches the shape the Console accumulates per requestID.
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
  cold: boolean;
  /** invocation input/event */
  input?: unknown;
  /** response body on success */
  output?: unknown;
  errors: InvocationError[];
  logs: InvocationLogLine[];
}

export type ConnectionStatus = "connecting" | "open" | "closed";

/** Snapshot handed to subscribers on every change. */
export interface DevLogSnapshot {
  status: ConnectionStatus;
  /** All invocations, newest last, across every function. */
  all: Invocation[];
  /** Invocations grouped by functionID. */
  byFunction: Record<FunctionID, Invocation[]>;
}
