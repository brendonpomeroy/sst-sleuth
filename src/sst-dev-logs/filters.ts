/**
 * Filter model for invocation rows.
 *
 * Pure, React-free. A filter is a list of `KEY <op> VALUE` rules combined with
 * a single AND/OR combinator. The ViewModel owns the live rules; the View edits
 * them; `applyFilters` does the actual matching.
 */

import { resolveValue } from "./customLabels";
import type { Invocation } from "./types";

/* ── status / stringify (shared with the View) ──────────────────────────── */

export type InvocationStatus = "running" | "success" | "error";

export function invocationStatus(inv: Invocation): InvocationStatus {
  if (inv.end === undefined) return "running";
  return inv.errors.length > 0 ? "error" : "success";
}

export function safeStringify(v: unknown): string {
  if (v === undefined) return "";
  try {
    return typeof v === "string" ? v : JSON.stringify(v, null, 2);
  } catch {
    return String(v);
  }
}

/* ── filterable keys ─────────────────────────────────────────────────────── */

/**
 * The fields a filter rule can match against. `custom` resolves a user-authored
 * dot-path (carried on `FilterRule.expr`) — the same expressions as labels.
 */
export type FilterKey =
  | "function"
  | "requestId"
  | "status"
  | "logs"
  | "input"
  | "output"
  | "error"
  | "custom";

export interface FilterKeyDef {
  key: FilterKey;
  label: string;
}

export const FILTER_KEYS: readonly FilterKeyDef[] = [
  { key: "function", label: "Function" },
  { key: "requestId", label: "Request ID" },
  { key: "status", label: "Status" },
  { key: "logs", label: "Logs" },
  { key: "input", label: "Input" },
  { key: "output", label: "Output" },
  { key: "error", label: "Error" },
  { key: "custom", label: "Custom path" },
];

/** Extract the text a rule matches against for its field. */
function fieldText(inv: Invocation, rule: FilterRule): string {
  switch (rule.key) {
    case "function":
      return inv.source;
    case "requestId":
      return inv.id;
    case "status":
      return invocationStatus(inv);
    case "logs":
      return inv.logs.map((l) => l.message).join("");
    case "input":
      return safeStringify(inv.input);
    case "output":
      return safeStringify(inv.output);
    case "error":
      return inv.errors.map((e) => `${e.error}: ${e.message}`).join("\n");
    case "custom":
      // An unresolved path matches against the empty string.
      return resolveValue(inv, rule.expr ?? "") ?? "";
  }
}

/* ── operators ───────────────────────────────────────────────────────────── */

export type FilterOp =
  | "contains"
  | "notContains"
  | "equals"
  | "notEquals"
  | "regex"
  | "gt"
  | "gte"
  | "lt"
  | "lte";

export interface FilterOpDef {
  op: FilterOp;
  label: string;
}

export const FILTER_OPS: readonly FilterOpDef[] = [
  { op: "contains", label: "contains" },
  { op: "notContains", label: "does not contain" },
  { op: "equals", label: "equals" },
  { op: "notEquals", label: "does not equal" },
  { op: "regex", label: "matches regex" },
  { op: "gt", label: "greater than" },
  { op: "gte", label: "greater or equal" },
  { op: "lt", label: "less than" },
  { op: "lte", label: "less or equal" },
];

/** The comparators that compare numerically rather than as text. */
const NUMERIC_OPS = new Set<FilterOp>(["gt", "gte", "lt", "lte"]);

/* ── rules ───────────────────────────────────────────────────────────────── */

export interface FilterRule {
  /** Stable key for React lists / updates. */
  id: string;
  key: FilterKey;
  op: FilterOp;
  value: string;
  /** Dot-path expression, only used when `key` is `custom`. */
  expr?: string;
}

export type FilterCombinator = "and" | "or";

let nextRuleId = 0;

export function newRule(): FilterRule {
  nextRuleId += 1;
  return { id: `rule-${nextRuleId}`, key: "function", op: "contains", value: "" };
}

/** A rule with no value — or a custom rule with no path — imposes no constraint. */
export function isActiveRule(rule: FilterRule): boolean {
  if (rule.value.trim() === "") return false;
  if (rule.key === "custom" && (rule.expr ?? "").trim() === "") return false;
  return true;
}

function ruleMatches(inv: Invocation, rule: FilterRule): boolean {
  const raw = fieldText(inv, rule);

  if (NUMERIC_OPS.has(rule.op)) {
    // Numeric comparison; non-numeric operands on either side never match.
    const a = Number(raw.trim());
    const b = Number(rule.value.trim());
    if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
    switch (rule.op) {
      case "gt":
        return a > b;
      case "gte":
        return a >= b;
      case "lt":
        return a < b;
      case "lte":
        return a <= b;
    }
  }

  if (rule.op === "regex") {
    // Case-insensitive; an invalid pattern is treated as matching nothing.
    try {
      return new RegExp(rule.value, "i").test(raw);
    } catch {
      return false;
    }
  }

  const hay = raw.toLowerCase();
  const needle = rule.value.trim().toLowerCase();
  switch (rule.op) {
    case "contains":
      return hay.includes(needle);
    case "notContains":
      return !hay.includes(needle);
    case "equals":
      return hay === needle;
    case "notEquals":
      return hay !== needle;
    default:
      return false;
  }
}

/**
 * Filter `list` by `rules` joined with `combinator`. Empty-valued rules are
 * ignored; if no active rules remain, the list passes through untouched.
 */
export function applyFilters(
  list: Invocation[],
  rules: FilterRule[],
  combinator: FilterCombinator,
): Invocation[] {
  const active = rules.filter(isActiveRule);
  if (active.length === 0) return list;
  return list.filter((inv) =>
    combinator === "and"
      ? active.every((r) => ruleMatches(inv, r))
      : active.some((r) => ruleMatches(inv, r)),
  );
}
