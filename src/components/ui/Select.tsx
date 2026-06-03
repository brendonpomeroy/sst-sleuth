import type { SelectHTMLAttributes } from "react";

/**
 * Design-system select control. The native chevron is removed
 * (`appearance-none`) and replaced with a token-coloured one; the popup menu
 * itself follows the theme via the `color-scheme` token set in `index.css`.
 */
export function Select({ className = "", children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={`relative inline-flex ${className}`}>
      <select
        className="w-full cursor-pointer appearance-none rounded-sm border border-line bg-surface py-1.5 pr-7 pl-2 font-mono text-xs text-fg transition focus:border-accent focus:outline-none"
        {...rest}
      >
        {children}
      </select>
      <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[9px] text-fg-faint">
        ▼
      </span>
    </div>
  );
}
