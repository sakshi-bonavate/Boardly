import { useLayoutEffect, useState } from "react";

// Light/dark theme for the board page. Sets data-theme on <html>; Toolbar.css reads it.
// Returns [theme, setTheme] where setTheme takes "light" or "dark".
export default function useTheme() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("boardly-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch { /* storage unavailable */ }
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("boardly-theme", theme); } catch { /* ignore */ }
  }, [theme]);
  useLayoutEffect(() => () => { delete document.documentElement.dataset.theme; }, []);
  return [theme, setTheme];
}
