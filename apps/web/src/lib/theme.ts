import { useSyncExternalStore } from 'react';

/** Colours live in styles.css. `frame` matches --color-frame there, for the phone's own status bar. */
export const THEMES = [
  { id: 'green', label: 'Racing green', frame: '#10352a', swatch: ['#1b4d3b', '#dcc08a', '#f4f6f2'] },
  { id: 'navy', label: 'Navy and gold', frame: '#101c2c', swatch: ['#101c2c', '#d9b67f', '#f8f5ef'] },
  { id: 'navy-dark', label: 'Navy and gold, dark', frame: '#080e17', swatch: ['#0b131e', '#cda364', '#26364b'] },
] as const;
export type ThemeId = (typeof THEMES)[number]['id'];

const heard = new Set<() => void>(), root = document.documentElement;
const current = (): ThemeId => THEMES.find((t) => t.id === root.dataset.theme)?.id ?? 'green';
/** index.html applies the saved theme before the first paint. This changes it afterwards. */
export function setTheme(id: ThemeId) {
  root.dataset.theme = id;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES.find((t) => t.id === id)!.frame);
  try { localStorage.setItem('theme', id); } catch { /* private browsing: the choice lasts until the page closes */ }
  heard.forEach((f) => f());
}
export const useTheme = () => useSyncExternalStore((f) => { heard.add(f); return () => { heard.delete(f); }; }, current);
