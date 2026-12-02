import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY = "alphax-theme";
const listeners = new Set<() => void>();

const readTheme = (): Theme =>
  document.documentElement.classList.contains("dark") ? "dark" : "light";

const persistTheme = (theme: Theme): boolean => {
  try {
    localStorage.setItem(STORAGE_KEY, theme);

    return true;
  } catch {
    return false;
  }
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
};

export const setTheme = (theme: Theme) => {
  document.documentElement.classList.toggle("dark", theme === "dark");
  persistTheme(theme);

  for (const listener of listeners) {
    listener();
  }
};

export const useTheme = () => {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "dark" as const);

  return {
    theme,
    toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
  };
};
