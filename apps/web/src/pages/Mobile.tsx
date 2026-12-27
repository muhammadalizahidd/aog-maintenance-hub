import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Navigate } from 'react-router';
import { phonePlace, safe } from '../lib/framed.ts';
import { THEMES, setTheme } from '../lib/theme.ts';

/** A real phone, where the site already looks like this. Narrower than `usePhone`, so a small desktop window still shows the phone. */
const real = matchMedia('(max-width: 479px), (max-width: 767px) and (pointer: coarse), (max-height: 500px) and (pointer: coarse)');
const useReal = () => useSyncExternalStore((f) => { real.addEventListener('change', f); return () => real.removeEventListener('change', f); }, () => real.matches);

const fmtTime = () => new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** The whole phone, in its own pixels. It keeps this shape on every screen and is drawn larger or smaller to fit. */
const W = 406, H = 836;
/** Below this width the link sits above the phone, not beside it. */
const NARROW = 720;
const fit = () => Math.round(Math.max(0.4, Math.min(1.3, (innerHeight - 24 - (innerWidth < NARROW ? 48 : 0)) / H, (innerWidth - 24) / W)) * 1000) / 1000;
const useFit = () => useSyncExternalStore((f) => { addEventListener('resize', f); return () => removeEventListener('resize', f); }, fit);

/** The whole site running in a phone. It is the real app in a phone-sized window, so there is no second copy to look after. */
export function MobilePage() {
  const phone = useReal(), scale = useFit(), screen = useRef<HTMLIFrameElement>(null), [start] = useState(phonePlace.get);
  const here = () => { const l = screen.current?.contentWindow?.location; return safe(l ? l.pathname + l.search : null); };
  useEffect(() => {
    // The theme is chosen inside the phone. The page around it follows.
    const theme = (e: StorageEvent) => { const t = e.key === 'theme' && THEMES.find((x) => x.id === e.newValue); if (t) setTheme(t.id); };
    const keep = () => { if (screen.current) phonePlace.set(here()); };
    addEventListener('storage', theme); addEventListener('pagehide', keep);
    return () => { removeEventListener('storage', theme); removeEventListener('pagehide', keep); };
  }, []);
  if (phone) return <Navigate to="/" replace />;
  return (
    <main className="on-dark lacquer relative grid min-h-dvh place-items-center overflow-hidden p-3 max-[719px]:pt-15">
      <h1 className="sr-only">Mobile view</h1>
      <a href="/" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); location.assign(here()); }} className="absolute top-2 left-2 flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-white hover:bg-white/10 min-[720px]:top-4 min-[720px]:left-4"><ArrowLeft size={16} aria-hidden />Full site</a>
      <div style={{ width: W * scale, height: H * scale }}><div data-phone className="relative origin-top-left" style={{ width: W, height: H, transform: `scale(${scale})` }}>
        {/* Silent switch and volume on the left, power on the right. */}
        {['left-0 top-[118px] h-7', 'left-0 top-[172px] h-14', 'left-0 top-[240px] h-14', 'right-0 top-[196px] h-22'].map((b) => <span key={b} aria-hidden className={`absolute w-2 rounded-[3px] bg-[#7d828b] ${b}`} />)}
        <div className="absolute inset-y-0 inset-x-[3.5px] rounded-[62px] bg-[linear-gradient(115deg,#d5d8dd,#747982_22%,#a9adb5_48%,#5b6068_74%,#c2c6cc)] p-[3px] shadow-[0_40px_80px_rgb(0_0_0/0.5)]">
          <div className="size-full rounded-[59px] bg-[#04070b] p-[9px]">
            <div className="relative isolate size-full overflow-hidden rounded-[50px] bg-frame">
              <iframe ref={screen} src={start} title="Maintenance planning on a phone" className="size-full border-0" />
              <StatusBar />
              <span aria-hidden className="pointer-events-none absolute bottom-2 left-1/2 h-[5px] w-[134px] -translate-x-1/2 rounded-full bg-[#d8d8d8] mix-blend-difference" />
            </div>
          </div>
        </div>
      </div></div>
    </main>
  );
}
/** Time, signal and battery. Difference blending keeps them readable over light and dark screens. The app leaves this space free: --safe-top in styles.css. */
function StatusBar() {
  const [now, setNow] = useState(fmtTime);
  useEffect(() => { const t = setInterval(() => setNow(fmtTime()), 5_000); return () => clearInterval(t); }, []);
  return (
    <div aria-hidden data-status className="pointer-events-none absolute inset-0">
      <div className="absolute inset-x-0 top-0 flex h-[50px] items-center justify-between pr-7 pl-9 text-[15px] font-semibold text-white tabular-nums mix-blend-difference"><span>{now}</span>
        <svg width="70" height="13" viewBox="0 0 70 13" fill="currentColor"><rect y="8" width="3" height="4.5" rx="1" /><rect x="4.7" y="5.8" width="3" height="6.7" rx="1" /><rect x="9.4" y="3.2" width="3" height="9.3" rx="1" /><rect x="14.1" y=".5" width="3" height="12" rx="1" />
          <g fill="none" stroke="currentColor" strokeWidth="1.9"><path d="M22.6 4.6a9.6 9.6 0 0 1 13 0M25 7.4a6 6 0 0 1 8.2 0" /></g><circle cx="29.1" cy="10.9" r="1.6" />
          <rect x="41.5" y=".9" width="23" height="11.2" rx="3.4" fill="none" stroke="currentColor" strokeOpacity=".5" /><rect x="43.2" y="2.6" width="19.6" height="7.8" rx="2" /><path d="M66 4.6v3.8c.9-.3 1.5-1 1.5-1.9s-.6-1.6-1.5-1.9Z" opacity=".5" /></svg></div>
      <span className="absolute top-[11px] left-1/2 h-[31px] w-[108px] -translate-x-1/2 rounded-full bg-[#04070b]"><span className="absolute top-[10px] right-[11px] size-[11px] rounded-full bg-[#141d33] ring-1 ring-white/5" /></span>
    </div>
  );
}
