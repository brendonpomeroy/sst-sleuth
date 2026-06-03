/**
 * Pure presentation helpers for invocation rows — React-free formatting and
 * the mapping from connection / invocation states to design-system pill tones.
 */

import type { PillTone } from "../components/ui/StatusPill";
import { invocationStatus, type InvocationStatus } from "./filters";
import type { ConnectionStatus, Invocation } from "./types";

/** Last element of an array, or undefined. */
export function last<T>(arr: T[]): T | undefined {
  return arr.length ? arr[arr.length - 1] : undefined;
}

/** Short label from a function URN/id, e.g. ".../MyFunction" -> "MyFunction". */
export function fnLabel(functionID: string): string {
  const byUrn = last(functionID.split("::"));
  if (byUrn && byUrn !== functionID) return byUrn;
  return last(functionID.split(/[/:]/)) || functionID;
}

/** Human-readable duration, or "running…" while in flight. */
export function duration(inv: Invocation): string {
  if (inv.end === undefined) return "running…";
  const ms = inv.report?.duration ?? inv.end - inv.start;
  return `${ms}ms`;
}

/** A stack frame may arrive as `{ raw }` or a plain string. */
export function frameText(frame: { raw: string } | string): string {
  return typeof frame === "string" ? frame : frame.raw;
}

/** Glyph shown at the head of an invocation row. */
export function statusGlyph(status: InvocationStatus): string {
  return status === "error" ? "✕" : status === "running" ? "•" : "✓";
}

const TONE_VAR: Record<PillTone, string> = {
  ok: "var(--ok)",
  pending: "var(--pending)",
  error: "var(--error)",
  info: "var(--info)",
  neutral: "var(--text-faint)",
};

/** The CSS variable backing a pill tone — for inline accents (e.g. left borders). */
export function toneVar(tone: PillTone): string {
  return TONE_VAR[tone];
}

/** Map an invocation's derived status to a design-system pill tone. */
export function invocationTone(inv: Invocation): PillTone {
  switch (invocationStatus(inv)) {
    case "success":
      return "ok";
    case "running":
      return "pending";
    case "error":
      return "error";
  }
}

/** Map the live client's connection status to a pill tone. */
export function connectionTone(status: ConnectionStatus): PillTone {
  return status === "open" ? "ok" : status === "connecting" ? "pending" : "error";
}
