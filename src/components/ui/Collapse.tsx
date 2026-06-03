import { useEffect, useState, type ReactNode } from "react";

interface CollapseProps {
  /** When true the content animates open; when false it animates shut. */
  open: boolean;
  children: ReactNode;
  className?: string;
}

/**
 * Smoothly expands/collapses its content's height with no measuring — the
 * `grid-template-rows: 0fr → 1fr` trick animates intrinsic height for free.
 *
 * Children are lazily mounted: they appear when opening and unmount only after
 * the closing animation finishes, so expensive bodies aren't rendered while
 * collapsed yet the shrink still animates. Honours `prefers-reduced-motion`.
 */
export function Collapse({ open, children, className = "" }: CollapseProps) {
  const [render, setRender] = useState(open);

  useEffect(() => {
    if (open) setRender(true);
  }, [open]);

  return (
    <div
      className={`grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none ${className}`}
      style={{ gridTemplateRows: open ? "1fr" : "0fr" }}
      onTransitionEnd={(e) => {
        // Only react to our own grid transition, not a child's bubbled one.
        if (e.target === e.currentTarget && !open) setRender(false);
      }}
    >
      <div className="min-h-0 overflow-hidden">{render ? children : null}</div>
    </div>
  );
}
