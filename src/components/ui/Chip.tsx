import type { ReactNode } from "react";

interface ChipProps {
  label: ReactNode;
  active: boolean;
  onClick: () => void;
}

/** Toggle chip for display options — accent-filled when on, with a check. */
export function Chip({ label, active, onClick }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`cursor-pointer rounded-full border px-3 py-1 font-mono text-xs transition ${
        active
          ? "border-accent bg-accent/15 text-fg"
          : "border-line text-fg-dim hover:border-accent hover:text-fg"
      }`}
    >
      {active ? "✓ " : ""}
      {label}
    </button>
  );
}
