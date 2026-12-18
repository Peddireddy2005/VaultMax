import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { STORAGE_KEYS } from "../lib/config.js";
import { safeStorage } from "../lib/api.js";

const ThemeContext = createContext(null);

const readPref = () => {
  const v = safeStorage.get(STORAGE_KEYS.THEME);
  return v === "light" || v === "dark" ? v : "system";
};

export function ThemeProvider({ children }) {
  const [pref, setPref] = useState(readPref);
  const [systemDark, setSystemDark] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches
  );

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e) => setSystemDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolved = pref === "system" ? (systemDark ? "dark" : "light") : pref;

  useEffect(() => {
    if (pref === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = pref;
  }, [pref]);

  const setTheme = useCallback((next) => {
    setPref(next);
    if (next === "system") safeStorage.remove(STORAGE_KEYS.THEME);
    else safeStorage.set(STORAGE_KEYS.THEME, next);
  }, []);

  const toggle = useCallback(() => setTheme(resolved === "dark" ? "light" : "dark"), [resolved, setTheme]);

  const value = useMemo(() => ({ pref, resolved, setTheme, toggle }), [pref, resolved, setTheme, toggle]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
