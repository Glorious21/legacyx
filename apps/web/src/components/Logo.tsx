/** "Legacy" and an X made of two crossed cards, gold laid over silver. */
export function Logo() {
  return (
    <>
      <span aria-hidden="true">Legacy</span>
      <svg viewBox="10 8 80 84" aria-hidden="true">
        <defs>
          <linearGradient id="logo-gold" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#f3e3c6" /><stop offset=".55" stopColor="#c9a56b" /><stop offset="1" stopColor="#e6cd9f" />
          </linearGradient>
          <mask id="logo-gap">
            <rect x="-60" y="-60" width="120" height="120" fill="#fff" />
            <rect x="-16.5" y="-70" width="33" height="140" transform="rotate(38)" fill="#000" />
          </mask>
        </defs>
        <g transform="translate(50 50)">
          <g mask="url(#logo-gap)">
            <rect className="logo-under" x="-11.5" y="-50" width="23" height="100" rx="5.5" transform="rotate(-38)" fill="#eceef1" />
          </g>
          <g transform="rotate(38)">
            <rect className="logo-over" x="-11.5" y="-50" width="23" height="100" rx="5.5" fill="url(#logo-gold)" />
          </g>
        </g>
      </svg>
    </>
  );
}
