/** Emblème : hexagone doré, gemme à facettes au centre, éclat qui tourne autour. */
export function Logo({ size = 44 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="logo-glow" role="img" aria-label="LoL Skin Manager">
      <defs>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff3cf" />
          <stop offset="0.5" stopColor="#c8aa6e" />
          <stop offset="1" stopColor="#7a622c" />
        </linearGradient>
        <linearGradient id="lg-gem" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7df3e8" />
          <stop offset="0.55" stopColor="#0ac8b9" />
          <stop offset="1" stopColor="#0a5f9c" />
        </linearGradient>
        <radialGradient id="lg-bg" cx="0.5" cy="0.4" r="0.7">
          <stop offset="0" stopColor="#16305c" />
          <stop offset="1" stopColor="#06101f" />
        </radialGradient>
      </defs>
      <polygon points="32,3 57,17.5 57,46.5 32,61 7,46.5 7,17.5" fill="url(#lg-bg)" stroke="url(#lg-gold)" strokeWidth="3" strokeLinejoin="round" />
      <polygon points="32,10 51,21 51,43 32,54 13,43 13,21" fill="none" stroke="rgba(200,170,110,0.35)" strokeWidth="1" />
      {/* gemme */}
      <polygon points="32,17 44,28 32,48 20,28" fill="url(#lg-gem)" />
      <polygon points="32,17 44,28 32,28" fill="rgba(255,255,255,0.35)" />
      <polygon points="32,17 20,28 32,28" fill="rgba(255,255,255,0.15)" />
      <polygon points="20,28 44,28 32,48" fill="rgba(0,0,0,0.18)" />
      <polyline points="20,28 32,17 44,28 32,48 20,28" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="1" strokeLinejoin="round" />
      {/* éclat qui tourne */}
      <g>
        <circle r="2.2" fill="#fff" opacity="0.95">
          <animateMotion dur="6s" repeatCount="indefinite" path="M32,3 L57,17.5 L57,46.5 L32,61 L7,46.5 L7,17.5 Z" />
        </circle>
      </g>
    </svg>
  );
}
