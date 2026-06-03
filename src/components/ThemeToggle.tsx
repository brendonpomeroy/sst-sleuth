import { useTheme } from "../lib/useTheme";

/** Day/night switch, styled as the design-system `toggle` pill. */
export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      title={theme === "dark" ? "Switch to daylight" : "Switch to detective night"}
      className="cursor-pointer rounded-full border border-line bg-surface-2 px-3 py-1.5 font-mono text-xs text-fg-dim transition hover:border-accent hover:text-fg"
    >
      {theme === "dark" ? "◐ night" : "☀ day"}
    </button>
  );
}
