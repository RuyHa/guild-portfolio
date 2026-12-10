import { useEffect, useState } from "react";
import { applyTheme, readTheme, themeKey, type ThemePreference } from "./theme";

// Keep the listener alive when the settings page is not mounted.
export function useThemePreference() {
  const [theme, setTheme] = useState(readTheme);
  useEffect(() => {
    applyTheme(theme);
    const media = matchMedia("(prefers-color-scheme: dark)");
    const update = () => applyTheme(theme);
    const sync = (event: StorageEvent) => {
      if (event.key === themeKey || event.key === null) setTheme(readTheme());
    };
    media.addEventListener("change", update);
    window.addEventListener("storage", sync);
    return () => {
      media.removeEventListener("change", update);
      window.removeEventListener("storage", sync);
    };
  }, [theme]);
  function changeTheme(next: ThemePreference) {
    setTheme(next);
    try {
      localStorage.setItem(themeKey, next);
    } catch {
      /* Keep this visit's choice. */
    }
  }
  return { theme, onChange: changeTheme };
}
