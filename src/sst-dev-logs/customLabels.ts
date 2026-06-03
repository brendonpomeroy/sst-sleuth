/**
 * Custom labels: user-authored dot-path expressions that pull an arbitrary
 * value out of an invocation and render it as an extra column in a row.
 *
 * Pure, React-free. The ViewModel owns the live list; the View edits the
 * expressions and renders `resolveLabel` for each row.
 *
 * An expression is a dot-path resolved against the invocation. The optional
 * `event` prefix aliases the invocation root, so both of these are equivalent:
 *
 *   event.input.rawPath
 *   input.rawPath
 *
 * Array indices and keys with dashes work as plain segments
 * (`input.Records.0.s3.object.key`, `input.headers.x-forwarded-for`). Anything
 * that fails to resolve to a primitive falls back to `INVALID_LABEL`.
 */

import type { Invocation } from "./types";

/** Shown when an expression is empty, malformed, or resolves to nothing. */
export const INVALID_LABEL = "Invalid Label";

/** A user-defined label: a stable id plus the dot-path expression. */
export interface CustomLabel {
  /** Stable key for React lists / updates. */
  id: string;
  /** Dot-path expression, e.g. "event.input.rawPath". */
  expr: string;
}

let nextLabelId = 0;

export function newCustomLabel(): CustomLabel {
  nextLabelId += 1;
  return { id: `label-${nextLabelId}`, expr: "" };
}

/** An expression with no path imposes nothing and isn't rendered. */
export function isActiveLabel(label: CustomLabel): boolean {
  return label.expr.trim() !== "";
}

/**
 * Resolve a dot-path expression against an invocation to its primitive value as
 * a string, or `undefined` when the path is empty/malformed, a key is missing,
 * or the value isn't a primitive (objects/arrays can't be a one-line value).
 *
 * Used by both custom labels (rendering) and custom filters (matching); the two
 * differ only in how they treat the `undefined` case.
 */
export function resolveValue(inv: Invocation, expr: string): string | undefined {
  const segments = expr
    .trim()
    .split(".")
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length === 0) return undefined;

  // Optional `event` alias for the invocation root.
  const path = segments[0] === "event" ? segments.slice(1) : segments;
  if (path.length === 0) return undefined;

  let cur: unknown = inv;
  for (const seg of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }

  if (cur === null || cur === undefined || typeof cur === "object") {
    return undefined;
  }
  return String(cur);
}

/**
 * Resolve an expression for display. Falls back to `INVALID_LABEL` when the
 * path resolves to nothing, so a label always renders something.
 */
export function resolveLabel(inv: Invocation, expr: string): string {
  return resolveValue(inv, expr) ?? INVALID_LABEL;
}

/* ── persistence ─────────────────────────────────────────────────────────── */

const STORAGE_KEY = "sst-dev-logs.customLabels";

export function loadCustomLabels(): CustomLabel[] {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (l): l is CustomLabel =>
          typeof l === "object" &&
          l !== null &&
          typeof (l as CustomLabel).id === "string" &&
          typeof (l as CustomLabel).expr === "string",
      )
      .map((l) => {
        // Keep the id generator ahead of any restored ids to avoid collisions.
        const n = Number.parseInt(l.id.replace(/^label-/, ""), 10);
        if (Number.isFinite(n) && n > nextLabelId) nextLabelId = n;
        return { id: l.id, expr: l.expr };
      });
  } catch {
    return [];
  }
}

export function saveCustomLabels(labels: CustomLabel[]): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(labels));
  } catch {
    // Persistence is best-effort; ignore quota/availability errors.
  }
}
