/** True when the app runs inside the phone on /mobile. Only this site may frame itself: see X-Frame-Options in netlify.toml and app.ts. */
export const framed = window.self !== window.top;

const KEY = 'mobile-at';
/** The screen the phone on /mobile opens at, kept for this browser tab. */
export const phonePlace = {
  get: () => { try { return safe(sessionStorage.getItem(KEY)); } catch { return '/'; } },
  set: (at: string) => { try { sessionStorage.setItem(KEY, safe(at)); } catch { /* storage is off: the phone starts at the front page */ } },
};
/** A screen of this site, never another address. */
export const safe = (at: string | null) => (at && /^\/(?![/\\])/.test(at) ? at : '/');

/** A mouse cannot swipe, so inside the phone it drags rows that scroll sideways. Touch already works. */
function dragSideways() {
  let row: HTMLElement | null = null, x = 0, from = 0, moved = false;
  const end = () => { if (row) row.style.scrollSnapType = ''; row = null; };
  addEventListener('pointerdown', (e) => {
    moved = false;
    if (e.pointerType !== 'mouse' || e.button || !(e.target instanceof Element) || e.target.closest('input, select, textarea')) return;
    for (let el: Element | null = e.target; el && el !== document.body; el = el.parentElement) if (el instanceof HTMLElement && el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) { row = el; x = e.clientX; from = el.scrollLeft; return; }
  });
  addEventListener('pointermove', (e) => {
    if (!row) return;
    if (!e.buttons) return end();
    if (!moved && Math.abs(e.clientX - x) < 6) return;
    moved = true; row.style.scrollSnapType = 'none'; row.scrollLeft = from - (e.clientX - x); getSelection()?.removeAllRanges();
  });
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  // Letting go after a drag is not a press on whatever is underneath.
  addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } moved = false; }, true);
  addEventListener('dragstart', (e) => { if (row) e.preventDefault(); });
}
if (framed) { document.documentElement.dataset.framed = ''; dragSideways(); }
