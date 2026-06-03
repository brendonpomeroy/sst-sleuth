import { useEffect, useState, type ReactNode } from "react";

/**
 * Grows its child from zero to full height once, on first mount, using the
 * `grid-template-rows: 0fr → 1fr` trick (no measuring). A freshly-inserted list
 * item then pushes its neighbours aside smoothly instead of teleporting them.
 *
 * One-shot: after the open it holds at full height and never animates again, so
 * ordinary re-renders are free. Pair with the `animate-row-in` fade for a row
 * that both expands and settles in. Honours `prefers-reduced-motion`.
 */
export function Appear({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    // Flip on the frame after mount so the 0fr → 1fr transition actually runs.
    const id = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${className}`}
      style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
    >
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
