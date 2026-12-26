/** The mark: two wheels and a strut, standing on a signed line. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M7 4h18M16 4v14.5M9.5 4 16 10.5 22.5 4" /><circle cx="9.5" cy="22" r="5" /><circle cx="22.5" cy="22" r="5" /><path d="M14.5 22h3" />
  </svg>
);
export const Logo = ({ className = '' }: { className?: string }) => <span className={`flex items-center gap-2.5 text-[17px] whitespace-nowrap leading-5 font-medium tracking-[-0.02em] ${className}`}><span className="text-gold"><Mark /></span>Maintenance planning</span>;
