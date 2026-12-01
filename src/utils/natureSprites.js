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
    id: 'sakuraFairy', // Hồng phấn thanh thoát
    upperInner: '#FFF6FA',
    upperMid: '#FFC4DC',
    upperOuter: '#F48EB4',
    lowerInner: '#FFEBF3',
    lowerOuter: '#EC7EA8',
    edgeStroke: '#CC5884',
    veinColor: '#FFFFFF',
    veinAccent: '#DE6E99',
    bodyColor: '#6B4250',
  },
  {
    id: 'peachSwallowtail', // Hồng đào trong suốt
    upperInner: '#FFF8F4',
    upperMid: '#FFD2C6',
    upperOuter: '#FA96A8',
    lowerInner: '#FFEDE6',
    lowerOuter: '#F2849A',
    edgeStroke: '#D5627E',
    veinColor: '#FFFDFB',
    veinAccent: '#E3778E',
    bodyColor: '#694440',
  },
  {
    id: 'orchidFairy', // Hồng tím tiên
    upperInner: '#FEF6FF',
    upperMid: '#F2C2F0',
    upperOuter: '#D689E2',
    lowerInner: '#F9E2FC',
    lowerOuter: '#C676D4',
    edgeStroke: '#9E50B5',
    veinColor: '#FFFFFF',
    veinAccent: '#BB66CC',
    bodyColor: '#5B3F61',
  },
];

/**
 * Graceful pointed Swallowtail / Fairy butterfly right-wing pair (NO circular/oval wings!)
 * Body axis sits at x=10, y=82 inside a 140x168 viewBox.
 */
function buildButterflyRightWingSvg(v) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="140" height="168" viewBox="0 0 140 168">
  <defs>
    <linearGradient id="uf_${v.id}" x1="5%" y1="58%" x2="96%" y2="8%">
      <stop offset="0%" stop-color="${v.upperInner}" stop-opacity="0.82"/>
      <stop offset="48%" stop-color="${v.upperMid}" stop-opacity="0.68"/>
      <stop offset="88%" stop-color="${v.upperOuter}" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="${v.edgeStroke}" stop-opacity="0.88"/>
    </linearGradient>
    <linearGradient id="lh_${v.id}" x1="12%" y1="10%" x2="72%" y2="95%">
      <stop offset="0%" stop-color="${v.lowerInner}" stop-opacity="0.78"/>
      <stop offset="65%" stop-color="${v.lowerOuter}" stop-opacity="0.7"/>
      <stop offset="100%" stop-color="${v.edgeStroke}" stop-opacity="0.84"/>
    </linearGradient>
  </defs>
  <!-- Sweeping Pointed Forewing (Swallowtail / Fairy silhouette) -->
  <path d="M 10 74
           C 22 48, 56 18, 128 8
           C 134 11, 130 24, 121 38
           C 112 52, 108 62, 101 70
           C 88 83, 52 84, 10 81 Z"
        fill="url(#uf_${v.id})" stroke="${v.edgeStroke}" stroke-width="1.8" stroke-linejoin="round" stroke-opacity="0.76"/>
  <!-- Slender Elongated Hindwing with Delicate Curved Swallowtail Tail -->
  <path d="M 10 80
           C 38 78, 86 83, 88 100
           C 90 112, 78 122, 65 126
           C 62 136, 61 149, 53 160
           C 48 164, 44 159, 46 149
           C 48 139, 46 130, 38 126
           C 25 120, 14 104, 10 89 Z"
        fill="url(#lh_${v.id})" stroke="${v.edgeStroke}" stroke-width="1.65" stroke-linejoin="round" stroke-opacity="0.74"/>
  <!-- Delicate Gossamer Forewing & Hindwing Veins -->
  <g fill="none" stroke="${v.veinAccent}" stroke-width="1.05" stroke-linecap="round" opacity="0.56">
    <path d="M 11 75 C 44 52, 82 28, 127 11"/>
    <path d="M 11 76 C 48 58, 86 42, 120 35"/>
    <path d="M 11 78 C 46 69, 80 62, 108 58"/>
    <path d="M 52 46 C 68 31, 86 18, 106 11"/>
    <path d="M 58 61 C 76 54, 93 49, 112 47"/>
    <!-- Hindwing veins sweeping into tail -->
    <path d="M 11 82 C 38 89, 64 95, 85 102"/>
    <path d="M 11 84 C 34 100, 50 118, 54 154"/>
    <path d="M 11 86 C 24 102, 34 114, 42 126"/>
  </g>
  <!-- Luminous Translucent White Inner Highlights (slender pointed strokes, no ovals) -->
  <g fill="none" stroke="${v.veinColor}" stroke-width="1.15" stroke-linecap="round" opacity="0.62">
    <path d="M 16 73 C 46 53, 80 34, 114 18"/>
    <path d="M 22 76 C 52 65, 80 56, 102 52"/>
    <path d="M 18 85 C 36 98, 48 112, 52 134"/>
  </g>
  <!-- Delicate Pointed Iridescent Wing Accent Streaks -->
  <path d="M 96 24 L 116 15 L 106 29 Z" fill="${v.veinColor}" opacity="0.52"/>
  <path d="M 88 38 L 106 32 L 96 44 Z" fill="${v.veinColor}" opacity="0.44"/>
  <path d="M 62 104 L 76 105 L 66 114 Z" fill="${v.veinColor}" opacity="0.42"/>
</svg>`;
}

function buildButterflyBodySvg(v) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="168" viewBox="0 0 64 168">
  <!-- Slender Curved Antennae -->
  <g fill="none" stroke="${v.bodyColor}" stroke-width="1.45" stroke-linecap="round">
    <path d="M 30.5 55 C 26 35, 17 20, 10 15"/>
    <path d="M 33.5 55 C 38 35, 47 20, 54 15"/>
  </g>
  <path d="M 9 15 L 12 13 L 11 17 Z" fill="${v.edgeStroke}"/>
  <path d="M 55 15 L 52 13 L 53 17 Z" fill="${v.edgeStroke}"/>
  <!-- Slender Tapered Fairy Butterfly Body (Path, not bulky ovals) -->
  <path d="M 32 52
           C 35 53, 36 58, 35.5 68
           C 35 78, 34.5 92, 33.8 112
           C 33.2 122, 32.6 128, 32 130
           C 31.4 128, 30.8 122, 30.2 112
           C 29.5 92, 29 78, 28.5 68
           C 28 58, 29 53, 32 52 Z"
        fill="${v.bodyColor}"/>
  <path d="M 31.2 58 L 31.2 84" stroke="#FFF4F8" stroke-width="0.9" stroke-linecap="round" opacity="0.38"/>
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
