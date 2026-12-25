/**
 * Unified activity model for the firehose: a single normalized record for an
 * event from *either* feed — the `/socket` WebSocket or the `/stream` bus.
 *
 * Pure, React-free. The repository feeds raw frames/lines through the
 * normalizers here; the ViewModel accumulates and filters `ActivityEvent`s; the
 * View renders them. Each normalizer is total and defensive — a malformed input
 * yields a best-effort row (or null), never a throw.
 */

import { fnLabel } from "./format";
import type { RawSocketEvent } from "./client";
import type { Invocation } from "./types";

export type ActivitySource = "socket" | "stream";
export type ActivityTone = "error" | "ok" | "info" | "neutral";

export interface ActivityEvent {
  /** Stable unique key (monotonic): `${source}:${seq}`. */
  id: string;
  /** Monotonic arrival order. */
  seq: number;
  /** Arrival time (epoch ms). */
  at: number;
  source: ActivitySource;
  /** Wire event type, e.g. `invocation`, `aws.FunctionLogEvent`, `cli.dev`. */
  type: string;
  functionId?: string;
  /** One-line human summary. */
  summary: string;
  tone: ActivityTone;
  /** Original payload, for the expandable detail. */
  raw: unknown;
}

/* ── helpers ─────────────────────────────────────────────────────────────── */

function pick(obj: Record<string, unknown>, ...names: string[]): unknown {
  for (const n of names) if (obj[n] != null) return obj[n];
  return undefined;
}
function str(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}
function short(id: string | undefined): string {
  return id ? id.slice(0, 8) : "";
}

/* ── /socket normalizer ──────────────────────────────────────────────────── */

/**
 * Normalize one raw socket frame into activity rows. The `invocation` snapshot
 * (the full array sent on connect) collapses to a single summary row; live
 * single-invocation updates each become their own row.
 */
export function socketEventToActivities(
  evt: RawSocketEvent,
  nextSeq: () => number,
  at: number,
): ActivityEvent[] {
  const make = (
    type: string,
    summary: string,
    tone: ActivityTone,
    raw: unknown,
    functionId?: string,
  ): ActivityEvent => {
    const seq = nextSeq();
    return { id: `socket:${seq}`, seq, at, source: "socket", type, summary, tone, raw, functionId };
  };

  if (evt.type === "invocation") {
    const list = Array.isArray(evt.properties) ? (evt.properties as Invocation[]) : [evt.properties as Invocation];
    // Bulk snapshot (replayed on every connect) — one row, not hundreds.
    if (list.length > 1) {
      return [make("invocation", `snapshot · ${list.length} invocations replayed`, "neutral", evt.properties)];
    }
    const inv = list[0];
    if (!inv || typeof inv !== "object") return [];
    const fn = fnLabel(inv.source ?? "");
    const errs = Array.isArray(inv.errors) ? inv.errors.length : 0;
    const tone: ActivityTone = errs > 0 ? "error" : inv.end ? "ok" : "info";
    const state = errs > 0 ? `errored (${errs})` : inv.end ? "done" : "running";
    return [make("invocation", `${fn} · ${short(inv.id)} · ${state}`, tone, inv, inv.source)];
  }

  if (evt.type === "cli.dev") {
    const p = (evt.properties ?? {}) as Record<string, unknown>;
    return [make("cli.dev", `handshake · ${str(p.app) ?? "?"} / ${str(p.stage) ?? "?"}`, "info", evt.properties)];
  }

  return [make(evt.type, evt.type, "neutral", evt.properties)];
}

/* ── /stream normalizer ──────────────────────────────────────────────────── */

/** Normalize one raw `/stream` NDJSON line into an activity row, or null. */
export function streamLineToActivity(line: string, seq: number, at: number): ActivityEvent | null {
  let json: unknown;
  try {
    json = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof json !== "object" || json === null) return null;
  const { type, event } = json as { type?: unknown; event?: unknown };
  if (typeof type !== "string") return null;
  const ev = (typeof event === "object" && event !== null ? event : {}) as Record<string, unknown>;

  const functionId = str(pick(ev, "FunctionID", "functionId"));
  const fn = functionId ? fnLabel(functionId) : "";

  let summary = type;
  let tone: ActivityTone = "neutral";

  switch (type) {
    case "aws.FunctionInvokedEvent":
      summary = `invoke · ${fn} · ${short(str(pick(ev, "RequestID", "requestId")))}`;
      tone = "info";
      break;
    case "aws.FunctionResponseEvent":
      summary = `response · ${fn}`;
      tone = "ok";
      break;
    case "aws.FunctionErrorEvent": {
      const msg = str(pick(ev, "errorMessage", "ErrorMessage")) ?? "error";
      summary = `ERROR · ${fn} · ${msg}`;
      tone = "error";
      break;
    }
    case "aws.FunctionLogEvent": {
      const ln = str(pick(ev, "Line", "line")) ?? "";
      summary = `log · ${fn} · ${ln}`;
      // Surface log lines that look like errors even when SST tags them as logs.
      tone = /error|exception|not a function|unhandled|throw/i.test(ln) ? "error" : "neutral";
      break;
    }
    case "aws.FunctionBuildEvent": {
      const errors = pick(ev, "Errors", "errors");
      const n = Array.isArray(errors) ? errors.length : 0;
      summary = n > 0 ? `build failed · ${fn} · ${n} error(s)` : `build ok · ${fn}`;
      tone = n > 0 ? "error" : "ok";
      break;
    }
    default:
      summary = fn ? `${type} · ${fn}` : type;
      tone = type.includes("Error") || type.includes("Failed") ? "error" : "info";
  }

  return { id: `stream:${seq}`, seq, at, source: "stream", type, functionId, summary, tone, raw: json };
}
