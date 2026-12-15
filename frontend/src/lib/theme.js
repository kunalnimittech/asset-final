import { useSyncExternalStore } from "react";



const KEY = "theme";

const read = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");

const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};


const BAR = { light: "#ffffff", dark: "#0b0c0f" };

export function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", BAR[theme]));
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    void theme;
  }
  listeners.forEach((fn) => fn());
}


export function useTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => "light");
  return [theme, () => setTheme(theme === "dark" ? "light" : "dark")];
}
