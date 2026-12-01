/**
 * Pre-rendered High-DPI SVG Sprite Cache for MavisStudy Nature & Click Effects (60fps)
 *
 * Includes:
 * 1. Three graceful Swallowtail / Fairy Butterfly variants (Sakura Blush, Translucent Peach, Orchid Pink)
 *    with pointed sweeping forewings, slender swallowtail hindwings (ZERO circles/ovals for wings!),
 *    fine gossamer wing veins, delicate outer rims, slender tapered body, and curled antennae.
 * 2. Large 5-petal peach / sakura blossoms (2 pastel pink variants) with notched petals & white/ruby stamens.
 * 3. Delicate thin single sakura petals (2 shades) for airy daytime click bursts.
 * 4. Slender 4-point sparkling star sprite for nighttime stardust click bursts & shooting stars.
 * 5. Soft luminous silver-gold moon sprite.
 */

function svgToImage(svgMarkup) {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  const img = new Image();
  img.decoding = 'async';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
  return img;
}

const BUTTERFLY_VARIANTS = [
  {
    id: 'ghibliSakuraPink', // Hồng phấn Ghibli đúng dáng bướm bên trái nền thảo nguyên
    upperInner: '#FFF4F8',
    upperMid: '#FFB5CF',
    upperOuter: '#EC7DA4',
    lowerInner: '#FFE9F2',
    lowerOuter: '#E5749C',
    edgeStroke: '#9A4465',
    veinColor: '#FFF9FB',
    veinAccent: '#B8557A',
    spotColor: '#FFF7FA',
    bodyColor: '#5C3844',
  },
  {
    id: 'ghibliSkyBlue', // Xanh dương pastel Ghibli đúng dáng bướm bên phải nền thảo nguyên
    upperInner: '#F4F8FF',
    upperMid: '#B9D2FF',
    upperOuter: '#84A8EB',
    lowerInner: '#EBF2FF',
    lowerOuter: '#799EE2',
    edgeStroke: '#4D6CA8',
    veinColor: '#FFFFFF',
    veinAccent: '#5E7EC0',
    spotColor: '#F5F9FF',
    bodyColor: '#424D68',
  },
  {
    id: 'ghibliButterYellow', // Vàng kem pastel Ghibli đúng dáng bướm vàng bên phải
    upperInner: '#FFFDF0',
    upperMid: '#FFF0AC',
    upperOuter: '#F2CE6E',
    lowerInner: '#FFF9D8',
    lowerOuter: '#E9C25B',
    edgeStroke: '#9E7C2E',
    veinColor: '#FFFFF7',
    veinAccent: '#BA943C',
    spotColor: '#FFFDF2',
    bodyColor: '#5B492D',
  },
];

/**
 * Lush, painterly Studio Ghibli butterfly right-wing pair matching the exact butterflies
 * painted in the Thamie meadow artwork: generously arched softly-rounded forewing,
 * full scalloped hindwing, fine botanical veins, and delicate creamy margin accents.
 */
function buildButterflyRightWingSvg(v) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="168" viewBox="0 0 160 168">
  <defs>
    <radialGradient id="uf_${v.id}" cx="16%" cy="56%" r="86%">
      <stop offset="0%" stop-color="${v.upperInner}" stop-opacity="0.96"/>
      <stop offset="48%" stop-color="${v.upperMid}" stop-opacity="0.92"/>
      <stop offset="86%" stop-color="${v.upperOuter}" stop-opacity="0.94"/>
      <stop offset="100%" stop-color="${v.edgeStroke}" stop-opacity="0.92"/>
    </radialGradient>
    <radialGradient id="lh_${v.id}" cx="18%" cy="22%" r="82%">
      <stop offset="0%" stop-color="${v.lowerInner}" stop-opacity="0.95"/>
      <stop offset="56%" stop-color="${v.upperMid}" stop-opacity="0.9"/>
      <stop offset="92%" stop-color="${v.lowerOuter}" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="${v.edgeStroke}" stop-opacity="0.88"/>
    </radialGradient>
  </defs>
  <!-- Lush Arched Ghibli Forewing (full, soft apex, painterly curves) -->
  <path d="M 10 72
           C 22 38, 66 8, 122 10
           C 144 11, 152 28, 146 49
           C 141 68, 126 83, 102 88
           C 74 94, 38 90, 10 82 Z"
        fill="url(#uf_${v.id})" stroke="${v.edgeStroke}" stroke-width="2.1" stroke-linejoin="round" stroke-opacity="0.72"/>
  <!-- Full Gently Scalloped Ghibli Hindwing -->
  <path d="M 10 81
           C 42 79, 92 84, 106 100
           C 116 112, 112 132, 96 144
           C 81 155, 58 156, 42 146
           C 24 134, 13 112, 10 91 Z"
        fill="url(#lh_${v.id})" stroke="${v.edgeStroke}" stroke-width="1.95" stroke-linejoin="round" stroke-opacity="0.7"/>
  <!-- Soft Botanical Painterly Veins -->
  <g fill="none" stroke="${v.veinAccent}" stroke-width="1.25" stroke-linecap="round" opacity="0.52">
    <path d="M 12 74 C 48 48, 88 26, 134 18"/>
    <path d="M 12 75 C 54 56, 98 42, 142 36"/>
    <path d="M 12 77 C 56 68, 96 61, 134 58"/>
    <path d="M 12 79 C 52 79, 86 79, 114 77"/>
    <path d="M 60 44 C 78 29, 98 18, 118 12"/>
    <path d="M 12 83 C 46 92, 82 101, 105 112"/>
    <path d="M 12 85 C 44 103, 74 120, 92 138"/>
    <path d="M 12 87 C 34 108, 52 128, 66 149"/>
    <path d="M 12 89 C 24 110, 34 126, 43 142"/>
  </g>
  <!-- Luminous Sunlit Inner Wing Sheen -->
  <g fill="none" stroke="${v.veinColor}" stroke-width="1.4" stroke-linecap="round" opacity="0.58">
    <path d="M 22 68 C 52 46, 86 30, 118 22"/>
    <path d="M 26 75 C 58 63, 92 54, 120 49"/>
    <path d="M 24 91 C 48 104, 70 116, 84 129"/>
  </g>
  <!-- Delicate Creamy Border Accents (like real Ghibli painted butterflies) -->
  <g fill="${v.spotColor}" opacity="0.75">
    <ellipse cx="136" cy="24" rx="4.2" ry="2.2" transform="rotate(-24 136 24)"/>
    <ellipse cx="138" cy="40" rx="3.8" ry="2.0" transform="rotate(-10 138 40)"/>
    <ellipse cx="130" cy="56" rx="3.4" ry="1.8" transform="rotate(8 130 56)"/>
    <ellipse cx="96" cy="133" rx="3.2" ry="1.8" transform="rotate(36 96 133)"/>
    <ellipse cx="76" cy="145" rx="3.0" ry="1.7" transform="rotate(14 76 145)"/>
  </g>
</svg>`;
}

function buildButterflyBodySvg(v) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="168" viewBox="0 0 64 168">
  <!-- Gracefully Curved Antennae with Delicate Bulb Tips -->
  <g fill="none" stroke="${v.bodyColor}" stroke-width="1.5" stroke-linecap="round">
    <path d="M 30 56 C 25 36, 16 21, 9 15"/>
    <path d="M 34 56 C 39 36, 48 21, 55 15"/>
  </g>
  <circle cx="9" cy="15" r="2.0" fill="${v.bodyColor}"/>
  <circle cx="55" cy="15" r="2.0" fill="${v.bodyColor}"/>
  <!-- Soft Head, Thorax & Slender Tapered Abdomen -->
  <circle cx="32" cy="55" r="4.1" fill="${v.bodyColor}"/>
  <path d="M 32 56
           C 36.2 58, 37.2 66, 36.2 78
           C 35.4 92, 34.6 108, 33.8 122
           C 33.2 130, 32.6 135, 32 137
           C 31.4 135, 30.8 130, 30.2 122
           C 29.4 108, 28.6 92, 27.8 78
           C 26.8 66, 27.8 58, 32 56 Z"
        fill="${v.bodyColor}"/>
  <path d="M 30.8 62 L 30.8 92" stroke="#FFF6FA" stroke-width="1.0" stroke-linecap="round" opacity="0.34"/>
</svg>`;
}

function buildSakuraBlossomSvg(variant = 0) {
  const outer = variant === 0 ? '#FFA2BC' : '#FFB2C6';
  const mid = variant === 0 ? '#FFD4E2' : '#FFDEE7';
  const inner = variant === 0 ? '#FFF6F9' : '#FFF8FB';
  const stroke = variant === 0 ? '#E47698' : '#E884A0';
  const stamenTip = variant === 0 ? '#D93B5E' : '#E84A6A';

  const petalPath =
    'M 60 56 C 46 46, 38 28, 46 14 C 50 7, 56 8, 58.6 15 L 60 20 L 61.4 15 C 64 8, 70 7, 74 14 C 82 28, 74 46, 60 56 Z';

  const angles = [0, 72, 144, 216, 288];
  const petalsMarkup = angles
    .map(
      (deg) => `
    <g transform="rotate(${deg} 60 60)">
      <path d="${petalPath}" fill="url(#pg_${variant})" stroke="${stroke}" stroke-width="1.25" stroke-opacity="0.58"/>
      <path d="M 60 51 L 60 26" stroke="#FFFFFF" stroke-width="0.95" stroke-linecap="round" opacity="0.5"/>
    </g>`
    )
    .join('');

  const stamenAngles = [18, 54, 90, 126, 162, 198, 234, 270, 306, 342];
  const stamensMarkup = stamenAngles
    .map((deg, i) => {
      const len = i % 2 === 0 ? 13.2 : 10.2;
      const rad = ((deg - 90) * Math.PI) / 180;
      const tx = (60 + Math.cos(rad) * len).toFixed(1);
      const ty = (60 + Math.sin(rad) * len).toFixed(1);
      const tipColor = i % 2 === 0 ? stamenTip : '#FFF9EC';
      return `<line x1="60" y1="60" x2="${tx}" y2="${ty}" stroke="#FFF6FA" stroke-width="1.2" stroke-linecap="round" opacity="0.9"/>
      <circle cx="${tx}" cy="${ty}" r="${i % 2 === 0 ? 2 : 1.6}" fill="${tipColor}"/>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120">
  <defs>
    <radialGradient id="pg_${variant}" cx="50%" cy="76%" r="72%">
      <stop offset="0%" stop-color="${inner}" stop-opacity="0.94"/>
      <stop offset="52%" stop-color="${mid}" stop-opacity="0.88"/>
      <stop offset="100%" stop-color="${outer}" stop-opacity="0.86"/>
    </radialGradient>
  </defs>
  ${petalsMarkup}
  <circle cx="60" cy="60" r="8" fill="#F685A5" opacity="0.42"/>
  ${stamensMarkup}
  <circle cx="60" cy="60" r="3.4" fill="#C93256"/>
  <circle cx="59" cy="59" r="1.3" fill="#FFFFFF" opacity="0.85"/>
</svg>`;
}

/**
 * Delicate thin single sakura petal for airy daytime click bursts.
 */
function buildThinSakuraPetalSvg(variant = 0) {
  const c1 = variant === 0 ? '#FFF4F8' : '#FFF7FA';
  const c2 = variant === 0 ? '#FFC8DB' : '#FFD4DF';
  const c3 = variant === 0 ? '#F798B8' : '#FAA6BC';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
  <defs>
    <linearGradient id="tp_${variant}" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="${c3}" stop-opacity="0.86"/>
      <stop offset="55%" stop-color="${c2}" stop-opacity="0.82"/>
      <stop offset="100%" stop-color="${c1}" stop-opacity="0.9"/>
    </linearGradient>
  </defs>
  <path d="M 32 54 C 19 42, 16 24, 24 12 C 27 8, 30 9, 31.2 14 L 32 17.5 L 32.8 14 C 34 9, 37 8, 40 12 C 48 24, 45 42, 32 54 Z"
        fill="url(#tp_${variant})" stroke="#E57A9E" stroke-width="1" stroke-opacity="0.5"/>
  <path d="M 32 48 L 32 23" stroke="#FFFFFF" stroke-width="0.9" stroke-linecap="round" opacity="0.55"/>
</svg>`;
}

/**
 * Slender crisp sparkling 4-point star for nighttime stardust bursts & shooting star tips.
 */
function buildGoldStarSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="72" height="72" viewBox="0 0 72 72">
  <defs>
    <radialGradient id="sg" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="1"/>
      <stop offset="32%" stop-color="#FFF4B5" stop-opacity="0.94"/>
      <stop offset="68%" stop-color="#FFD460" stop-opacity="0.5"/>
      <stop offset="100%" stop-color="#FFBC3E" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <circle cx="36" cy="36" r="30" fill="url(#sg)"/>
  <path d="M 36 3 Q 36 33.5, 69 36 Q 36 38.5, 36 69 Q 36 38.5, 3 36 Q 36 33.5, 36 3 Z" fill="#FFFCE6"/>
  <path d="M 36 14 Q 36 34, 58 36 Q 36 38, 36 58 Q 36 38, 14 36 Q 36 34, 36 14 Z" fill="#FFFFFF"/>
</svg>`;
}

function buildLuminousMoonSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <defs>
    <radialGradient id="moonDisc" cx="38%" cy="35%" r="65%">
      <stop offset="0%" stop-color="#FFFFF7"/>
      <stop offset="58%" stop-color="#FFF6D6"/>
      <stop offset="88%" stop-color="#F6E2A8"/>
      <stop offset="100%" stop-color="#E7CA82"/>
    </radialGradient>
  </defs>
  <circle cx="80" cy="80" r="38" fill="url(#moonDisc)"/>
  <ellipse cx="68" cy="68" rx="10" ry="7.5" transform="rotate(-18 68 68)" fill="#E6CF96" opacity="0.24"/>
  <ellipse cx="91" cy="88" rx="12" ry="8.5" transform="rotate(14 91 88)" fill="#DFC588" opacity="0.22"/>
  <circle cx="88" cy="64" r="6" fill="#E6CF96" opacity="0.2"/>
  <circle cx="80" cy="80" r="37.5" fill="none" stroke="#FFFDF2" stroke-width="1.2" opacity="0.58"/>
</svg>`;
}

let cachedSprites = null;

/**
 * Lazily builds & caches all SVG-backed Image sprites once per browser session.
 */
export function getNatureSprites() {
  if (cachedSprites) return cachedSprites;

  const butterflies = BUTTERFLY_VARIANTS.map((v) => ({
    id: v.id,
    wingRight: svgToImage(buildButterflyRightWingSvg(v)),
    body: svgToImage(buildButterflyBodySvg(v)),
  }));

  const blossoms = [
    svgToImage(buildSakuraBlossomSvg(0)),
    svgToImage(buildSakuraBlossomSvg(1)),
  ];

  const thinPetals = [
    svgToImage(buildThinSakuraPetalSvg(0)),
    svgToImage(buildThinSakuraPetalSvg(1)),
  ];

  const goldStar = svgToImage(buildGoldStarSvg());
  const moon = svgToImage(buildLuminousMoonSvg());

  cachedSprites = { butterflies, blossoms, thinPetals, goldStar, moon };
  return cachedSprites;
}

export function isSpriteReady(img) {
  return Boolean(img && img.complete && img.naturalWidth > 0);
}
