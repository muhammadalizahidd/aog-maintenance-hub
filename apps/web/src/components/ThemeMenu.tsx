import { Check, Palette } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { THEMES, setTheme, useTheme, type ThemeId } from '../lib/theme.ts';

/** The colour switcher. `children` replaces the icon where there is room for a full row. */
export function ThemeMenu({ className, side = 'bottom', align = 'end', children }: { className: string; side?: 'top' | 'bottom'; align?: 'start' | 'end'; children?: React.ReactNode }) {
  const theme = useTheme();
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={className} aria-label="Theme" title="Theme">{children ?? <Palette size={18} strokeWidth={1.7} aria-hidden />}</DropdownMenu.Trigger>
      <DropdownMenu.Portal><DropdownMenu.Content side={side} align={align} sideOffset={6} className="fade-in z-50 w-60 rounded-[12px] border border-line bg-surface p-1.5 text-ink shadow-float outline-none">
        <DropdownMenu.RadioGroup value={theme} onValueChange={(id) => setTheme(id as ThemeId)}>{THEMES.map((t) => (
          <DropdownMenu.RadioItem key={t.id} value={t.id} onSelect={(e) => e.preventDefault() /* stays open, to compare */} className="flex h-11 cursor-pointer items-center gap-3 rounded-[7px] px-2.5 text-sm outline-none data-highlighted:bg-primary-tint phone:h-12">
            <span className="flex shrink-0 overflow-hidden rounded-full border border-control/60" aria-hidden>{t.swatch.map((c) => <span key={c} className="h-5 w-2.5" style={{ background: c }} />)}</span>
            <span className="flex-1">{t.label}</span><DropdownMenu.ItemIndicator><Check size={16} className="text-primary" aria-hidden /></DropdownMenu.ItemIndicator>
          </DropdownMenu.RadioItem>))}</DropdownMenu.RadioGroup>
      </DropdownMenu.Content></DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
