/** Wordmark: two radar arcs and a ping. The ping is the only decorative use of the signal colour. */
export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={`flex items-center gap-1.5 text-base font-semibold tracking-tight ${className ?? ""}`}
    >
      <svg viewBox="0 0 28 24" className="h-6 w-7" aria-hidden>
        <path
          d="M6 19.5a11 11 0 0 1 0-15"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M10.8 15.8a5.6 5.6 0 0 1 0-7.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="18.5" cy="12" r="4" fill="var(--signal)" />
      </svg>
      magangradar
    </span>
  );
}
