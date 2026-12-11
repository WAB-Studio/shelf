// RT-39: the person's light, dark or the system's, kept on this device. No React here, so the root layout can read
// `themeScript` and the switch everything else.

export const THEMES = ["system", "light", "dark"] as const;

export type Theme = (typeof THEMES)[number];

const KEY = "timelog.theme";
const CHANGED = "timelog:theme";

export function isTheme(value: string | null): value is Theme {
  return (THEMES as readonly string[]).includes(value ?? "");
}

// The stored choice, or "system" when nothing is stored or storage throws.
export function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(KEY);
    return isTheme(stored) ? stored : "system";
  } catch {
    return "system";
  }
}

export function chooseTheme(theme: Theme): void {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Storage refused: the choice holds for this visit only.
  }
  window.dispatchEvent(new Event(CHANGED));
}

// Fires on a choice here or in another tab. The attribute on <html> is the boot script's job (below).
export function subscribeTheme(onChange: () => void): () => void {
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key === KEY) onChange();
  };
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", fromOtherTab);
  };
}

// Runs in <head> before the first paint and stays: it puts `data-theme="light"|"dark"` on <html> for a forced choice
// and removes it for "system", again on a choice or a choice in another tab. Without the attribute app/theme.css's
// `light-dark()` follows the system's mode by itself.
export const themeScript = `(function(){var k=${JSON.stringify(KEY)};function a(){var v=null;try{v=localStorage.getItem(k)}catch(e){}var d=document.documentElement.dataset;if(v==="light"||v==="dark")d.theme=v;else delete d.theme}a();try{addEventListener(${JSON.stringify(CHANGED)},a);addEventListener("storage",function(e){if(e.key===k)a()})}catch(e){}})();`;
