/** Two blades that snip around their pivot. Decoration only. */
export function Scissors({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 40" aria-hidden fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <g className="blade-down">
        <circle cx="11" cy="31" r="6" />
        <path d="M16 28 32 20 61 12" />
      </g>
      <g className="blade-up">
        <circle cx="11" cy="9" r="6" />
        <path d="M16 12 32 20 61 28" />
      </g>
      <circle cx="32" cy="20" r="1.5" />
    </svg>
  );
}
