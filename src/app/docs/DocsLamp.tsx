export function DocsLamp({
  size = 22,
  className,
}: {
  size?: number
  className?: string
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="currentColor"
      aria-hidden
    >
      <path d="M12 27H36L44 44H4Z" />
      <rect x="21" y="25" width="6" height="13" />
      <rect x="12" y="36" width="24" height="6.5" rx="3.25" />
      <g transform="rotate(-12 24 27)">
        <path d="M18.5 7H29.5Q32 7 32.9 9.4L38.6 23.2Q40 27 36 27H12Q8 27 9.4 23.2L15.1 9.4Q16 7 18.5 7Z" />
        <ellipse cx="21.6" cy="18.5" rx="2.2" ry="2.9" fill="var(--docs-lamp-eye)" />
        <ellipse cx="29.2" cy="18.5" rx="2.2" ry="2.9" fill="var(--docs-lamp-eye)" />
      </g>
    </svg>
  )
}
