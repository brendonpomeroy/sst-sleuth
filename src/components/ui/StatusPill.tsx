import type { ReactNode } from "react";

/** Semantic tone — maps to a connection / invocation state colour token. */
export type PillTone = "ok" | "pending" | "error" | "info" | "neutral";

const TONE_VAR: Record<PillTone, string> = {
  ok: "var(--ok)",
  pending: "var(--pending)",
  error: "var(--error)",
  info: "var(--info)",
  neutral: "var(--text-faint)",
};

interface StatusPillProps {
  tone: PillTone;
  /** Pulse the dot — use for transient states (connecting / running). */
  pulse?: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Mono status pill with a leading state dot. The tint, border and dot all
 * derive from a single tone token via `color-mix`, so it stays correct in
 * both themes.
 */
export function StatusPill({ tone, pulse = false, children, className = "" }: StatusPillProps) {
  const c = TONE_VAR[tone];
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-xs font-medium ${className}`}
      style={{
        color: c,
        background: `color-mix(in srgb, ${c} 12%, transparent)`,
        borderColor: `color-mix(in srgb, ${c} 35%, transparent)`,
      }}
    >
      <span
        className={`h-2 w-2 shrink-0 rounded-full ${pulse ? "animate-pulse" : ""}`}
        style={{ background: c }}
      />
      {children}
    </span>
  );
}
