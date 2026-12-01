/**
 * Continuous 24-Hour Crystal-Clear Anime/Ghibli Sky & Landscape Atmosphere Engine
 *
 * Aesthetic Palette (NO muddy grays or browns!):
 * - Daytime (05:30 - 14:59, Manual Day = 10:00):
 *     Crystal clear sky blue at top -> soft pale aqua-turquoise at horizon,
 *     creamy bright white cumulus clouds, fresh soft emerald meadows.
 * - Golden Pink Sunset (15:00 - 17:59):
 *     Smooth soft light sky-blue -> blush sakura pink -> warm amber-orange horizon,
 *     rosy-gold sunlit clouds (ZERO muddy gray/brown!).
 * - Deep Midnight Blue Night (18:00 - 05:29, Manual Night = 22:00):
 *     Deep midnight blue sky with razor-sharp twinkling stars & silvery moonlight.
 *
 * Unobstructed Celestial Margin Positioning:
 * - Auto mode: Sun/Moon stays strictly within the open upper-left (x: 5%..16%)
 *   or upper-right (x: 84%..95%) sky margins, y: 10%..24%, NEVER hidden behind
 *   center titles, search bars, or exercise cards!
 * - Manual Day / Night: Fixed squarely at upper-right open corner (x: 88%, y: 16%).
 */

function hexToRgb(hex) {
  const clean = String(hex || '#000000').replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerpRgb(c1, c2, t) {
  const r = Math.round(lerp(c1[0], c2[0], t));
  const g = Math.round(lerp(c1[1], c2[1], t));
  const b = Math.round(lerp(c1[2], c2[2], t));
  return [r, g, b];
}

export function rgbToCss(rgb, alpha = 1) {
  if (alpha >= 0.999) return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}

// 24-hour crystal-clear Anime/Ghibli keyframes (ZERO muddy gray/brown)
const RAW_KEYFRAMES = [
  {
    hour: 0.0, // Deep Midnight Blue Zenith
    skyTop: '#040A1E',
    skyMid: '#0B1A3E',
    skyHorizon: '#162D5E',
    horizonGlow: '#7AA6F0',
    horizonGlowAlpha: 0.14,
    farMountain: '#142952',
    midMountain: '#102347',
    treeline: '#0B1C38',
    hillBack: '#122E44',
    hillFront: '#163A4E',
    meadowHighlight: '#24546B',
    streamDeep: '#0D2142',
    streamMid: '#204A80',
    streamShimmer: '#E2F0FF',
    cloudTop: '#2B4478',
    cloudShadow: '#182B54',
    cloudAlpha: 0.18,
    starOpacity: 1.0,
    fireflyOpacity: 1.0,
    sunWarmth: 0.0,
    flowerTint: 0.32,
    ripplePrimary: '#98D0FF',
    rippleHighlight: '#FFF4C2',
  },
  {
    hour: 4.5, // Pre-dawn clear deep sapphire-violet
    skyTop: '#091538',
    skyMid: '#192E63',
    skyHorizon: '#3B4E8A',
    horizonGlow: '#E6A8C8',
    horizonGlowAlpha: 0.22,
    farMountain: '#243A6E',
    midMountain: '#1D335E',
    treeline: '#142A48',
    hillBack: '#1C3E52',
    hillFront: '#224A5C',
    meadowHighlight: '#366978',
    streamDeep: '#16325C',
    streamMid: '#315D94',
    streamShimmer: '#F2E8FF',
    cloudTop: '#5E72AA',
    cloudShadow: '#334678',
    cloudAlpha: 0.3,
    starOpacity: 0.7,
    fireflyOpacity: 0.6,
    sunWarmth: 0.14,
    flowerTint: 0.45,
    ripplePrimary: '#B8CAFF',
    rippleHighlight: '#FFF0D8',
  },
  {
    hour: 5.5, // 05:30 Pastel Sunrise — clear light blue -> blush pink -> warm peach-aqua
    skyTop: '#64B2F2',
    skyMid: '#F5C4D8',
    skyHorizon: '#FFE3B3',
    horizonGlow: '#FFBC78',
    horizonGlowAlpha: 0.52,
    farMountain: '#7EAED4',
    midMountain: '#639BBF',
    treeline: '#458F7B',
    hillBack: '#69BF7C',
    hillFront: '#86D682',
    meadowHighlight: '#DCF69E',
    streamDeep: '#4598C7',
    streamMid: '#86D8E8',
    streamShimmer: '#FFF6D6',
    cloudTop: '#FFF9F2',
    cloudShadow: '#FAD0DA',
    cloudAlpha: 0.82,
    starOpacity: 0.06,
    fireflyOpacity: 0.0,
    sunWarmth: 0.55,
    flowerTint: 0.88,
    ripplePrimary: '#FFD2BA',
    rippleHighlight: '#FFFFFF',
  },
  {
    hour: 7.5, // Crisp Fresh Morning — clear azure to pale turquoise
    skyTop: '#45AEF5',
    skyMid: '#8ADBF9',
    skyHorizon: '#D4FAF4',
    horizonGlow: '#FFF4C8',
    horizonGlowAlpha: 0.32,
    farMountain: '#70B2DC',
    midMountain: '#53A0C2',
    treeline: '#3AA078',
    hillBack: '#60CB7B',
    hillFront: '#82DF7D',
    meadowHighlight: '#D4F798',
    streamDeep: '#2B9FD6',
    streamMid: '#72DDF2',
    streamShimmer: '#FFFFFF',
    cloudTop: '#FFFDF8',
    cloudShadow: '#DDF2FA',
    cloudAlpha: 0.9,
    starOpacity: 0.0,
    fireflyOpacity: 0.0,
    sunWarmth: 0.2,
    flowerTint: 0.98,
    ripplePrimary: '#98E8F5',
    rippleHighlight: '#FFFFFF',
  },
  {
    hour: 10.0, // Fixed Manual Day Reference — Pure Crystal Sky Blue -> Pale Turquoise Horizon!
    skyTop: '#2E9CF2',
    skyMid: '#76D0FA',
    skyHorizon: '#C9F7F2',
    horizonGlow: '#FFFBE0',
    horizonGlowAlpha: 0.3,
    farMountain: '#68B0DC',
    midMountain: '#4E9EC2',
    treeline: '#349F75',
    hillBack: '#5ACD78',
    hillFront: '#7CE27B',
    meadowHighlight: '#D0F896',
    streamDeep: '#229CD6',
    streamMid: '#68DCF5',
    streamShimmer: '#FFFFFF',
    cloudTop: '#FFFDF9',
    cloudShadow: '#DCF0FA',
    cloudAlpha: 0.94,
    starOpacity: 0.0,
    fireflyOpacity: 0.0,
    sunWarmth: 0.1,
    flowerTint: 1.0,
    ripplePrimary: '#8EE4F7',
    rippleHighlight: '#FFFFFF',
  },
  {
    hour: 12.0, // High Noon — Radiant Anime Sky Blue to Mint-Turquoise Mist
    skyTop: '#2694EE',
    skyMid: '#6ECAF9',
    skyHorizon: '#CEF8F3',
    horizonGlow: '#FFFCE6',
    horizonGlowAlpha: 0.28,
    farMountain: '#6BB3DF',
    midMountain: '#51A2C7',
    treeline: '#32A376',
    hillBack: '#58D077',
    hillFront: '#7BE57A',
    meadowHighlight: '#D4FA9A',
    streamDeep: '#1F9FDA',
    streamMid: '#6CE0F8',
    streamShimmer: '#FFFFFF',
    cloudTop: '#FFFDF9',
    cloudShadow: '#DEF2FB',
    cloudAlpha: 0.95,
    starOpacity: 0.0,
    fireflyOpacity: 0.0,
    sunWarmth: 0.06,
    flowerTint: 1.0,
    ripplePrimary: '#94E8FA',
    rippleHighlight: '#FFFFFF',
  },
  {
    hour: 14.5, // Bright Afternoon — Clean Azure softening gently toward pastel rose
    skyTop: '#3C9FEE',
    skyMid: '#85D2F8',
    skyHorizon: '#DCF8EE',
    horizonGlow: '#FFF0C2',
    horizonGlowAlpha: 0.34,
    farMountain: '#70B0D8',
    midMountain: '#579EC0',
    treeline: '#3B9B73',
    hillBack: '#62C876',
    hillFront: '#84DC7A',
    meadowHighlight: '#DCF696',
    streamDeep: '#2B9AD0',
    streamMid: '#72D8EE',
    streamShimmer: '#FFFDF5',
    cloudTop: '#FFFDF7',
    cloudShadow: '#E2F0FA',
    cloudAlpha: 0.92,
    starOpacity: 0.0,
    fireflyOpacity: 0.0,
    sunWarmth: 0.22,
    flowerTint: 0.98,
    ripplePrimary: '#A0E5F0',
    rippleHighlight: '#FFFFFF',
  },
  {
    hour: 16.25, // Early Sunset — Soft Sky Blue -> Sakura Blush Pink -> Warm Apricot Gold!
    skyTop: '#6CA8E8',
    skyMid: '#F6B8D2',
    skyHorizon: '#FFD68A',
    horizonGlow: '#FFB95C',
    horizonGlowAlpha: 0.56,
    farMountain: '#8E9ED4',
    midMountain: '#7892C4',
    treeline: '#4B8E72',
    hillBack: '#72BD70',
    hillFront: '#94D072',
    meadowHighlight: '#F5E48E',
    streamDeep: '#4B8CC2',
    streamMid: '#F2B8C8',
    streamShimmer: '#FFF2BD',
    cloudTop: '#FFF6E8',
    cloudShadow: '#F9BAC8',
    cloudAlpha: 0.88,
    starOpacity: 0.02,
    fireflyOpacity: 0.0,
    sunWarmth: 0.78,
    flowerTint: 0.92,
    ripplePrimary: '#FFC2AE',
    rippleHighlight: '#FFF6D4',
  },
  {
    hour: 17.55, // Peak Crystal Pastel Sunset — Light Periwinkle Blue -> Rose Pink -> Warm Orange-Gold!
    skyTop: '#5A85D6',
    skyMid: '#F5A2C4',
    skyHorizon: '#FFB866',
    horizonGlow: '#FFA24A',
    horizonGlowAlpha: 0.66,
    farMountain: '#7A82C4',
    midMountain: '#6774B2',
    treeline: '#3E7A6A',
    hillBack: '#66A86C',
    hillFront: '#84BE6E',
    meadowHighlight: '#FAD27E',
    streamDeep: '#3E6EA8',
    streamMid: '#EE9FB8',
    streamShimmer: '#FFE6A0',
    cloudTop: '#FFF0DC',
    cloudShadow: '#F49EB8',
    cloudAlpha: 0.84,
    starOpacity: 0.18,
    fireflyOpacity: 0.1,
    sunWarmth: 0.96,
    flowerTint: 0.82,
    ripplePrimary: '#FFB0A4',
    rippleHighlight: '#FFECBA',
  },
  {
    hour: 18.25, // Clean Sapphire Twilight — Moon rising, deep blue sky, stars emerging
    skyTop: '#112252',
    skyMid: '#263C7A',
    skyHorizon: '#635C9C',
    horizonGlow: '#D994B8',
    horizonGlowAlpha: 0.28,
    farMountain: '#25396E',
    midMountain: '#1C305E',
    treeline: '#142D46',
    hillBack: '#1D4250',
    hillFront: '#24525E',
    meadowHighlight: '#467884',
    streamDeep: '#16315E',
    streamMid: '#3B629E',
    streamShimmer: '#F2E8D8',
    cloudTop: '#6476B0',
    cloudShadow: '#304378',
    cloudAlpha: 0.36,
    starOpacity: 0.76,
    fireflyOpacity: 0.78,
    sunWarmth: 0.14,
    flowerTint: 0.48,
    ripplePrimary: '#AEC4F5',
    rippleHighlight: '#FFF2CC',
  },
  {
    hour: 22.0, // Fixed Manual Night Reference — Crisp Deep Midnight Blue!
    skyTop: '#050C24',
    skyMid: '#0D1E47',
    skyHorizon: '#1A346B',
    horizonGlow: '#7CA8F5',
    horizonGlowAlpha: 0.16,
    farMountain: '#162D5A',
    midMountain: '#11254D',
    treeline: '#0C1F3C',
    hillBack: '#133248',
    hillFront: '#183F54',
    meadowHighlight: '#285B73',
    streamDeep: '#0E2448',
    streamMid: '#224F88',
    streamShimmer: '#E6F3FF',
    cloudTop: '#304B84',
    cloudShadow: '#1A2F5C',
    cloudAlpha: 0.2,
    starOpacity: 1.0,
    fireflyOpacity: 1.0,
    sunWarmth: 0.0,
    flowerTint: 0.34,
    ripplePrimary: '#98D0FF',
    rippleHighlight: '#FFF4C2',
  },
];

const COLOR_KEYS = [
  'skyTop',
  'skyMid',
  'skyHorizon',
  'horizonGlow',
  'farMountain',
  'midMountain',
  'treeline',
  'hillBack',
  'hillFront',
  'meadowHighlight',
  'streamDeep',
  'streamMid',
  'streamShimmer',
  'cloudTop',
  'cloudShadow',
  'ripplePrimary',
  'rippleHighlight',
];

const NUM_KEYS = [
  'horizonGlowAlpha',
  'cloudAlpha',
  'starOpacity',
  'fireflyOpacity',
  'sunWarmth',
  'flowerTint',
];

const KEYFRAMES = RAW_KEYFRAMES.map((kf) => {
  const parsed = { hour: kf.hour };
  for (const k of COLOR_KEYS) parsed[k] = hexToRgb(kf[k]);
  for (const k of NUM_KEYS) parsed[k] = kf[k];
  return parsed;
});
KEYFRAMES.push({ ...KEYFRAMES[0], hour: 24.0 });

/**
 * Computes piecewise solar & lunar arc progress in [0, 1] from decimalHour (0..24):
 * - Day   (05:30..18:00): sunProgress 0 at 05:30, exact 0.5 at 12:00, 1.0 at 18:00
 * - Night (18:00..05:30): moonProgress 0 at 18:00, exact 0.5 at 00:00, 1.0 at 05:30
 */
export function computeCelestialArcs(decimalHour) {
  const h = ((Number(decimalHour) || 0) % 24 + 24) % 24;
  const isDay = h >= 5.5 && h < 18.0;

  let sunProgress = 0;
  if (isDay) {
    if (h <= 12.0) {
      sunProgress = 0.5 * clamp01((h - 5.5) / 6.5);
    } else {
      sunProgress = 0.5 + 0.5 * clamp01((h - 12.0) / 6.0);
    }
  }

  let moonProgress = 0;
  if (!isDay) {
    if (h >= 18.0) {
      moonProgress = 0.5 * clamp01((h - 18.0) / 6.0);
    } else {
      moonProgress = 0.5 + 0.5 * clamp01(h / 5.5);
    }
  }

  return { isDay, sunProgress, moonProgress };
}

/**
 * Computes unobstructed screen coordinates (x, y) for the Sun or Moon so they
 * NEVER hide behind central page titles, search bars, or exercise panels:
 * - Manual 'day' or 'night': fixed at upper-right open corner (x: 88%, y: 16%).
 * - Auto mode:
 *     - First half (progress 0..0.5): open upper-left sky margin (x: 6%..15%, y: 23%..11%)
 *     - Second half (progress 0.5..1): open upper-right sky margin (x: 85%..94%, y: 11%..23%)
 */
export function computeCelestialScreenPos(width, height, { themeMode = 'auto', isDay = true, sunProgress = 0.5, moonProgress = 0.5 } = {}) {
  // Fixed time presets: always keep Sun/Moon cleanly visible in unobstructed upper-right margin
  if (themeMode && themeMode !== 'auto') {
    const presetYMap = {
      dawn: 0.21,   // Newly risen warm sunrise sun
      noon: 0.14,   // Bright high midday sun
      day: 0.16,
      sunset: 0.22, // Low golden sunset sun
      dusk: 0.21,   // Newly risen twilight moon
      night: 0.15,  // High luminous midnight moon
    };
    const yRatio = presetYMap[themeMode] ?? 0.16;
    const xRatio = 0.88;
    return {
      x: width * xRatio,
      y: height * yRatio,
      xRatio,
      yRatio,
    };
  }

  const progress = clamp01(isDay ? sunProgress : moonProgress);
  let xRatio;
  let yRatio;

  if (progress < 0.5) {
    // Rising smoothly within left open margin: x 0.06 -> 0.15, y 0.23 -> 0.11
    const u = progress / 0.5;
    xRatio = lerp(0.06, 0.15, u);
    yRatio = lerp(0.23, 0.11, smoothstep(u));
  } else {
    // Descending smoothly within right open margin: x 0.85 -> 0.94, y 0.11 -> 0.23
    const u = (progress - 0.5) / 0.5;
    xRatio = lerp(0.85, 0.94, u);
    yRatio = lerp(0.11, 0.23, smoothstep(u));
  }

  return {
    x: width * xRatio,
    y: height * yRatio,
    xRatio,
    yRatio,
  };
}

/**
 * Returns smoothly interpolated crystal-clear atmosphere snapshot for any decimalHour in [0, 24).
 */
export function getAtmosphereAtHour(decimalHour) {
  const h = ((Number(decimalHour) || 0) % 24 + 24) % 24;

  let prev = KEYFRAMES[0];
  let next = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) {
      prev = KEYFRAMES[i];
      next = KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.hour - prev.hour);
  const t = smoothstep((h - prev.hour) / span);

  const out = { decimalHour: h, ...computeCelestialArcs(h) };
  for (const k of COLOR_KEYS) {
    out[k] = lerpRgb(prev[k], next[k], t);
  }
  for (const k of NUM_KEYS) {
    out[k] = lerp(prev[k], next[k], t);
  }

  return out;
}
