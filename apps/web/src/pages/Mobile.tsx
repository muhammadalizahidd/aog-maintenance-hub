import { ArrowLeft } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router';
import { usePhone } from '../components/mobile.tsx';
import { phonePlace, safe } from '../lib/framed.ts';
import { THEMES, setTheme } from '../lib/theme.ts';

/** The whole site running in a phone. It is the real app in a phone-sized window, so there is no second copy to look after. */
export function MobilePage() {
  const phone = usePhone(), screen = useRef<HTMLIFrameElement>(null), [start] = useState(phonePlace.get);
  const here = () => { const l = screen.current?.contentWindow?.location; return safe(l ? l.pathname + l.search : null); };
  useEffect(() => {
    // The theme is chosen inside the phone. The page around it follows.
    const theme = (e: StorageEvent) => { const t = e.key === 'theme' && THEMES.find((x) => x.id === e.newValue); if (t) setTheme(t.id); };
    const keep = () => { if (screen.current) phonePlace.set(here()); };
    addEventListener('storage', theme); addEventListener('pagehide', keep);
    return () => { removeEventListener('storage', theme); removeEventListener('pagehide', keep); };
  }, []);
  // On a real phone the site already looks like this.
  if (phone) return <Navigate to="/" replace />;
  return (
    <main className="on-dark lacquer relative grid min-h-dvh place-items-center p-4">
      <h1 className="sr-only">Mobile view</h1>
      <a href="/" onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); location.assign(here()); }} className="absolute top-4 left-4 flex h-11 items-center gap-2 rounded-md px-3 text-sm font-medium text-white hover:bg-white/10"><ArrowLeft size={16} aria-hidden />Full site</a>
      <div className="flex h-[min(900px,calc(100dvh-32px))] min-h-[480px] w-[410px] flex-col overflow-hidden rounded-[52px] border-10 border-[#04070b] bg-frame shadow-float ring-1 ring-white/25">
        <div className="grid h-9 shrink-0 place-items-center" aria-hidden><span className="h-5 w-24 rounded-full bg-[#04070b]" /></div>
        <iframe ref={screen} src={start} title="Maintenance planning on a phone" className="min-h-0 w-full flex-1 border-0" />
      </div>
    </main>
  );
}
