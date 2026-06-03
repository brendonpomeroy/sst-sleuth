/**
 * Theme state for the Sleuth design system.
 *
 * UI/client state (not IPC), so it lives in a small hook rather than a
 * repository: it reflects the active `[data-theme]` on <html> and persists the
 * choice to localStorage. Dark ("detective night") is the default.
 */

import { useCallback, useEffect, useState } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "sleuth.theme";

function readInitial(): Theme {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // ignore unavailable storage
  }
  const attr = globalThis.document?.documentElement.getAttribute("data-theme");
  return attr === "light" ? "light" : "dark";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readInitial);

  useEffect(() => {
    globalThis.document?.documentElement.setAttribute("data-theme", theme);
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, theme);
    } catch {
      // persistence is best-effort
    }
  }, [theme]);

  const toggle = useCallback(() => {
    setTheme((t) => (t === "dark" ? "light" : "dark"));
  }, []);

  return { theme, toggle };
}
