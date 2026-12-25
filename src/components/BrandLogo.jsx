/* ═══════════════════════════════════════════════════════════
   BrandLogo.jsx — the Tictify logo, with a seasonal Christmas cap
   Renders /logo.png exactly as before. From 1 December to 6 January
   (Lagos time) a Santa cap sits on the ticket icon; outside that
   window it is the plain logo, so nothing needs undoing in January.
   The cap is an inline SVG sized in % of the logo, so it fits every
   size the logo is shown at.
═══════════════════════════════════════════════════════════ */

function isChristmasSeason(date = new Date()) {
  const [month, day] = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", month: "numeric", day: "numeric" })
    .formatToParts(date)
    .filter((p) => p.type === "month" || p.type === "day")
    .map((p) => Number(p.value));
  return month === 12 || (month === 1 && day <= 6);
}

export default function BrandLogo({ src = "/logo.png", alt = "Tictify", ...imgProps }) {
  const img = <img src={src} alt={alt} {...imgProps} />;
  if (!isChristmasSeason()) return img;
  return (
    <span className="brand-logo is-xmas">
      {img}
      <svg className="brand-logo-cap" viewBox="0 0 120 96" aria-hidden="true" focusable="false">
        {/* cap body, flopping over to the right */}
        <path d="M16 74 C 26 40, 54 10, 88 14 C 103 16, 111 31, 106 48 C 100 38, 92 34, 84 38 C 93 51, 99 62, 104 74 Z" fill="#D7263D" />
        {/* shading on the fold */}
        <path d="M84 38 C 93 51, 99 62, 104 74 L 90 74 C 88 60, 86 48, 84 38 Z" fill="#A9182B" />
        {/* pompom */}
        <circle cx="106" cy="50" r="11" fill="#FFFFFF" stroke="#E4DCEC" strokeWidth="2" />
        {/* fur brim */}
        <rect x="6" y="66" width="106" height="22" rx="11" fill="#FFFFFF" stroke="#E4DCEC" strokeWidth="2" />
      </svg>
    </span>
  );
}
