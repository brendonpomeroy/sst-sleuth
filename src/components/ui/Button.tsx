import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-hov shadow-card",
  secondary: "bg-surface-3 text-fg border-line hover:border-accent",
  ghost: "bg-transparent text-fg-dim hover:text-fg hover:bg-surface-2",
  danger: "bg-error text-white hover:brightness-110",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  children: ReactNode;
}

/** Design-system button. One clear lead: prefer `primary` for the next action. */
export function Button({ variant = "secondary", className = "", children, ...rest }: ButtonProps) {
  return (
    <button
      className={`inline-flex cursor-pointer items-center gap-2 rounded-sm border border-transparent px-4 py-2 font-ui text-sm font-medium transition active:translate-y-px ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
