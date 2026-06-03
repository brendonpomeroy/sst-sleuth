import type { InputHTMLAttributes } from "react";

/** Design-system text input; focus glows with the lamplight spot colour. */
export function TextInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`rounded-sm border border-line bg-surface px-3 py-1.5 font-mono text-xs text-fg transition placeholder:text-fg-faint focus:border-accent focus:outline-none ${className}`}
      {...rest}
    />
  );
}
