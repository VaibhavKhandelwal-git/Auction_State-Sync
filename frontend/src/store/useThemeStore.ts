import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";

const STORAGE_KEY = "grabit-theme";

const getSystemTheme = (): "light" | "dark" =>
  window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

const resolveTheme = (mode: ThemeMode): "light" | "dark" =>
  mode === "system" ? getSystemTheme() : mode;

const applyTheme = (resolved: "light" | "dark") => {
  if (resolved === "dark") {
    document.documentElement.classList.add("dark");
  } else {
    document.documentElement.classList.remove("dark");
  }
};

const savedMode = (localStorage.getItem(STORAGE_KEY) as ThemeMode) || "dark";
applyTheme(resolveTheme(savedMode));

interface ThemeStore {
  mode: ThemeMode;
  resolved: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
}

export const useThemeStore = create<ThemeStore>((set) => ({
  mode: savedMode,
  resolved: resolveTheme(savedMode),

  setMode: (mode) => {
    const resolved = resolveTheme(mode);
    localStorage.setItem(STORAGE_KEY, mode);
    applyTheme(resolved);
    set({ mode, resolved });
  },
}));

// keep system mode live when OS preference changes
window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  const { mode, setMode } = useThemeStore.getState();
  if (mode === "system") setMode("system");
});
