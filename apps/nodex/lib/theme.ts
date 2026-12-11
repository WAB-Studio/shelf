// RC-98: the person's light, dark or the system's, kept on this device. No React here, so the root layout can read
// `themeScript` and the switch everything else.

export const THEMES = ["system", "light", "dark"] as const;

export type Theme = (typeof THEMES)[number];

const KEY = "nodex.theme";
const CHANGED = "nodex:theme";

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

// Fires on a choice here or in another tab. The class on <html> is the boot script's job (below).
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

// Runs in <head> before the first paint and stays: it puts `light` or `dark` on <html> from the choice, and again on a
// choice, a choice in another tab, or a change of the system's mode. A failing storage falls to the system's mode and a
// failing `matchMedia` to dark, the default of app/theme.css.
export const themeScript = `(function(){var k=${JSON.stringify(KEY)},m=null;try{m=matchMedia("(prefers-color-scheme: light)")}catch(e){}function a(){var v="system";try{v=localStorage.getItem(k)||"system"}catch(e){}var l=v==="light"||(v!=="dark"&&!!m&&m.matches);try{var c=document.documentElement.classList;c.toggle("light",l);c.toggle("dark",!l)}catch(e){}}a();try{if(m)m.addEventListener("change",a);addEventListener(${JSON.stringify(CHANGED)},a);addEventListener("storage",function(e){if(e.key===k)a()})}catch(e){}})();`;
