export function AlphaxMark({ size = 22 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="24" height="24" rx="5" className="fill-foreground" />
      <path
        d="M6 8h3.5l2.5 4 2.5-4H18M6 16h3.5l2.5-4 2.5 4H18"
        className="stroke-background"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.6" className="fill-muted-foreground" />
    </svg>
  );
}
