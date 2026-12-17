/* ==========================================================================
   LAGIN-DATUAK ETA SVG IRUDI ORDEZKOAK (EUSKARA BATUA)
   ========================================================================== */

window.FLASH_FAMA_MOCK = {
  acts: {
    1: {
      banner:
        "<strong>I. ekitaldia: Aurreko gelak (6 min)</strong> — Banakako prestaketa-gelak, ongietorri-bideoa, rol-txostenak eta ekipamendua doitzea.",
      clockLabel: "I. EKITALDIA",
      clockValue: "06:00",
    },
    2: {
      banner:
        "<strong>II. ekitaldia: VIP festa (20 min)</strong> — 4 puntutara zuzeneko lasterketa (4 misio osatuta vs. 4 argazki balioztatuta). Eskuzko balioztapena.",
      clockLabel: "II. EKITALDIA",
      clockValue: "20:00",
    },
    3: {
      banner:
        "<strong>III. ekitaldia: Amaiera (4 min)</strong> — Aretoko pantaila erraldoian amaiera sentsoriala eta famari eta pribatutasunari buruzko azken hausnarketa.",
      clockLabel: "III. EKITALDIA",
      clockValue: "04:00",
    },
  },
};

/* Gaueko klubeko irudi ordezkoen SVG laguntzailea (txaleko islatzailearen distirarekin edo gabe) */
window.renderMockClubPhotoSvg = function renderMockClubPhotoSvg(type) {
  if (type === "blurry-extra") {
    return `
      <svg viewBox="0 0 320 200" class="mock-photo-svg" role="img" aria-label="Txalekoaren distirarik gabeko gaueko irudia">
        <defs>
          <radialGradient id="bg-blur" cx="50%" cy="45%" r="60%">
            <stop offset="0%" stop-color="#1e1b2e" />
            <stop offset="100%" stop-color="#07070c" />
          </radialGradient>
        </defs>
        <rect width="320" height="200" fill="url(#bg-blur)" />
        <circle cx="80" cy="40" r="55" fill="#7c3aed" opacity="0.14" />
        <circle cx="250" cy="150" r="65" fill="#e11d48" opacity="0.10" />
        <ellipse cx="162" cy="76" rx="22" ry="26" fill="#27273a" />
        <path d="M112 185 C115 126, 208 126, 212 185 Z" fill="#1b1b29" />
        <text x="16" y="24" fill="#9ca3af" font-size="10" font-family="monospace">GAUEKO SEINALEA · ZAIN</text>
        <line x1="20" y1="180" x2="300" y2="180" stroke="#ef4444" stroke-width="1" stroke-dasharray="4 4" opacity="0.5" />
      </svg>
    `;
  }

  const isRosalia = type === "rosalia-flash";
  const accent = isRosalia ? "#fb7185" : "#fbbf24";
  const glow = isRosalia ? "#e11d48" : "#f59e0b";

  return `
    <svg viewBox="0 0 320 200" class="mock-photo-svg" role="img" aria-label="Txaleko islatzailea argituta duen gaueko irudia">
      <defs>
        <radialGradient id="flash-${type}" cx="50%" cy="55%" r="55%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.34" />
          <stop offset="45%" stop-color="${glow}" stop-opacity="0.16" />
          <stop offset="100%" stop-color="#050509" stop-opacity="1" />
        </radialGradient>
        <linearGradient id="vest-${type}" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#e5e7eb" />
          <stop offset="50%" stop-color="#ffffff" />
          <stop offset="100%" stop-color="#fef08a" />
        </linearGradient>
      </defs>
      <rect width="320" height="200" fill="#06060b" />
      <rect width="320" height="200" fill="url(#flash-${type})" />
      <polygon points="0,0 130,0 70,200 0,200" fill="${glow}" opacity="0.08" />
      <polygon points="210,0 320,0 320,200 250,200" fill="#38bdf8" opacity="0.08" />
      <circle cx="68" cy="96" r="14" fill="#181824" />
      <path d="M40 196 C42 140, 94 140, 96 196 Z" fill="#13131d" />
      <circle cx="256" cy="100" r="13" fill="#181824" />
      <path d="M230 196 C232 144, 280 144, 282 196 Z" fill="#13131d" />
      <circle cx="160" cy="64" r="20" fill="#2a2a3d" stroke="${accent}" stroke-width="1.5" />
      <path d="M114 195 C118 112, 202 112, 206 195 Z" fill="#1f2030" />
      <path d="M132 116 L188 116 L194 182 L126 182 Z" fill="#2d3348" stroke="${accent}" stroke-width="1.5" />
      <rect x="129" y="138" width="62" height="9" rx="2" fill="url(#vest-${type})" />
      <rect x="127" y="158" width="66" height="9" rx="2" fill="url(#vest-${type})" />
      <circle cx="160" cy="143" r="24" fill="#ffffff" opacity="0.16" />
      <line x1="136" y1="143" x2="184" y2="143" stroke="#ffffff" stroke-width="1.5" opacity="0.7" />
      <line x1="160" y1="119" x2="160" y2="167" stroke="#ffffff" stroke-width="1.5" opacity="0.7" />
      <text x="14" y="22" fill="#f9fafb" font-size="10" font-family="monospace">LED FLASH ON · DISTIRA AKTIBO</text>
    </svg>
  `;
};
