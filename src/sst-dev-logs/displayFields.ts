/**
 * Display-field model: which pieces of an invocation the viewer renders.
 *
 * Pure, React-free. The ViewModel owns the live on/off state (a
 * `DisplayOptions`); the View reads it to decide what to show in each row.
 */

/** A toggleable piece of information shown in an invocation row. */
export type DisplayField =
  | "fnLabel"
  | "rawPath"
  | "timestamp"
  | "duration"
  | "requestId"
  | "coldStart";

export interface DisplayFieldDef {
  key: DisplayField;
  /** Human label shown on the toggle chip. */
  label: string;
  /** Whether the field is visible by default. */
  on: boolean;
}

/** Source of truth for the available display toggles, in render order. */
export const DISPLAY_FIELDS: readonly DisplayFieldDef[] = [
  { key: "fnLabel", label: "Function", on: true },
  { key: "rawPath", label: "Raw path", on: false },
  { key: "timestamp", label: "Time", on: true },
  { key: "duration", label: "Duration", on: true },
  { key: "requestId", label: "Request ID", on: true },
  { key: "coldStart", label: "Cold start", on: false },
];

/** Visibility state for every display field. */
export type DisplayOptions = Record<DisplayField, boolean>;

export function defaultDisplayOptions(): DisplayOptions {
  return Object.fromEntries(
    DISPLAY_FIELDS.map((f) => [f.key, f.on]),
  ) as DisplayOptions;
}

const STORAGE_KEY = "sst-dev-logs.display";

/** Load persisted toggles, falling back to defaults for any missing key. */
export function loadDisplayOptions(): DisplayOptions {
  const defaults = defaultDisplayOptions();
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<DisplayOptions>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function saveDisplayOptions(options: DisplayOptions): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(options));
  } catch {
    // Persistence is best-effort; ignore quota/availability errors.
  }
}
