/** Mozambique and South Africa flags, drawn in the page so they need no request. */

export function MozambiqueFlag({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 28 28" width="28" height="28" aria-hidden>
      <clipPath id="paga-flag-mz">
        <circle cx="14" cy="14" r="14" />
      </clipPath>
      <g clipPath="url(#paga-flag-mz)">
        <rect width="28" height="28" fill="#007168" />
        <rect y="9.4" width="28" height="9.2" fill="#000000" />
        <rect y="8.2" width="28" height="1.4" fill="#ffffff" />
        <rect y="18.4" width="28" height="1.4" fill="#ffffff" />
        <rect y="19.8" width="28" height="8.2" fill="#fce100" />
        <polygon points="0,0 13.2,14 0,28" fill="#d21034" />
        <polygon
          points="5.1,10.6 6.1,13.5 9.2,13.5 6.7,15.3 7.6,18.2 5.1,16.4 2.6,18.2 3.5,15.3 1.0,13.5 4.1,13.5"
          fill="#fce100"
        />
      </g>
    </svg>
  )
}

export function SouthAfricaFlag({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 28 28" width="28" height="28" aria-hidden>
      <clipPath id="paga-flag-za">
        <circle cx="14" cy="14" r="14" />
      </clipPath>
      <g clipPath="url(#paga-flag-za)">
        <rect width="28" height="14" fill="#e03c31" />
        <rect y="14" width="28" height="14" fill="#001489" />
        <polygon points="0,0 12.5,14 0,28" fill="#000000" />
        <polygon points="0,3.2 9.4,14 0,24.8" fill="#ffb81c" />
        <polygon points="0,6.2 6.4,14 0,21.8" fill="#007749" />
        <polygon points="0,9.2 28,9.2 28,12.2 8.6,12.2 6.4,14 8.6,15.8 28,15.8 28,18.8 0,18.8 3.4,14" fill="#ffffff" />
        <polygon points="1.6,10.6 28,10.6 28,17.4 1.6,17.4 4.8,14" fill="#007749" />
      </g>
    </svg>
  )
}
