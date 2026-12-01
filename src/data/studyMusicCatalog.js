// Study Music Catalog (3 Categories) & YouTube URL Parser for Self-Study Mode

export const MUSIC_CATEGORIES = [
  { id: 'motivation', icon: '🔥', badgeTone: 'bg-[#FFF0F1] text-[#B93440] border-[#FFD4D8]' },
  { id: 'instrumental', icon: '🎹', badgeTone: 'bg-[#F3EEFF] text-[#5E3A8C] border-[#D9C7FA]' },
  { id: 'whitenoise', icon: '🌧️', badgeTone: 'bg-[#EEFAF5] text-[#265C46] border-[#A8E6CF]' },
];

export const DEFAULT_MUSIC_PLAYLISTS = {
  motivation: [
    {
      id: 'mot_1',
      videoId: '3iFjjsEgLkA',
      startSeconds: 2486,
      title: 'Epic Study Motivation Mix #1 (41:26)',
      artist: 'Mavis Focus Selection',
      category: 'motivation',
    },
    {
      id: 'mot_2',
      videoId: 'EaJV2irv7MU',
      startSeconds: 0,
      title: 'Deep Focus & Drive #2',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_3',
      videoId: 'CXkjMNHOBQI',
      startSeconds: 0,
      title: 'Unstoppable Energy #3',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_4',
      videoId: 'M8UAde1y2KY',
      startSeconds: 0,
      title: 'Study Momentum Boost #4',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_5',
      videoId: '8xg3vE8Ie_E',
      startSeconds: 0,
      title: 'Rise & Focus Anthem #5',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_6',
      videoId: 'igIfiqqVHtA',
      startSeconds: 0,
      title: 'Courage to Keep Going #6',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_7',
      videoId: 'qdzSuaZXRx0',
      startSeconds: 0,
      title: 'High-Energy Study Beat #7',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_8',
      videoId: 'q9JDeJEhnm8',
      startSeconds: 0,
      title: 'Breakthrough Session #8',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_9',
      videoId: 'n2edoTF6ZTQ',
      startSeconds: 0,
      title: 'Limitless Mindset #9',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_10',
      videoId: 'nZg7N6EXKME',
      startSeconds: 0,
      title: 'Victory Sprint Mix #10',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_11',
      videoId: 'GJVcOOkEyzI',
      startSeconds: 0,
      title: 'Late-Night Hustle Energy #11',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
    {
      id: 'mot_12',
      videoId: 'N1E0PVkLGZw',
      startSeconds: 0,
      title: 'Final Push Motivation #12',
      artist: 'Motivation Soundtrack',
      category: 'motivation',
    },
  ],

  instrumental: [
    {
      id: 'ins_1',
      videoId: 'ihZYtrWTbkY',
      startSeconds: 0,
      title: 'Gentle Instrumental Study',
      artist: 'Mavis Favorite',
      category: 'instrumental',
    },
    {
      id: 'ins_2',
      videoId: 'jfKfPfyJRdk',
      startSeconds: 0,
      title: 'Lofi Girl — Beats to Relax/Study to',
      artist: 'Lofi Girl',
      category: 'instrumental',
    },
    {
      id: 'ins_3',
      videoId: 'lTRiuFIWV54',
      startSeconds: 0,
      title: '1 A.M Study Session',
      artist: 'Lofi Girl',
      category: 'instrumental',
    },
    {
      id: 'ins_4',
      videoId: '4oStw0r33so',
      startSeconds: 0,
      title: 'Peaceful Piano Study',
      artist: 'Calm Piano',
      category: 'instrumental',
    },
    {
      id: 'ins_5',
      videoId: '5qap5aO4i9A',
      startSeconds: 0,
      title: 'Chillhop Study Beats',
      artist: 'Chillhop Music',
      category: 'instrumental',
    },
  ],

  whitenoise: [
    {
      id: 'wn_1',
      videoId: 'E69OzjqVWQc',
      startSeconds: 0,
      title: 'Ambient Focus White Noise',
      artist: 'Mavis Favorite',
      category: 'whitenoise',
    },
    {
      id: 'wn_2',
      videoId: 'mPZkdNFkNps',
      startSeconds: 0,
      title: 'Rain & Gentle Thunder',
      artist: 'Nature Sounds',
      category: 'whitenoise',
    },
    {
      id: 'wn_3',
      videoId: 'L_LUpnjgPso',
      startSeconds: 0,
      title: 'Warm Crackling Fireplace',
      artist: 'Cozy Ambience',
      category: 'whitenoise',
    },
    {
      id: 'wn_4',
      videoId: 'Nep1qytq9JM',
      startSeconds: 0,
      title: 'Calming Ocean Waves',
      artist: 'Nature Sounds',
      category: 'whitenoise',
    },
    {
      id: 'wn_5',
      videoId: 'h2zkV-l_TbY',
      startSeconds: 0,
      title: 'Cozy Coffee Shop & Rain',
      artist: 'Cafe Ambience',
      category: 'whitenoise',
    },
  ],
};

export function getYoutubeThumbnail(videoId) {
  return `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`;
}

/**
 * Parses seconds from YouTube `t` / `start` query params (e.g., "2486", "2486s", "41m26s", "1h2m3s").
 */
export function parseYoutubeTimestamp(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 0;
  if (/^\d+s?$/.test(s)) {
    return Math.max(0, parseInt(s, 10) || 0);
  }
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(s);
  if (!match) return 0;
  const hrs = parseInt(match[1] || '0', 10);
  const mins = parseInt(match[2] || '0', 10);
  const secs = parseInt(match[3] || '0', 10);
  return Math.max(0, hrs * 3600 + mins * 60 + secs);
}

/**
 * Extracts `{ videoId, startSeconds }` from any standard YouTube link or bare 11-character ID.
 */
export function parseYoutubeUrl(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  // Bare 11-char video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    return { videoId: raw, startSeconds: 0 };
  }

  try {
    const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, '').toLowerCase();
    let videoId = '';

    if (host === 'youtu.be') {
      videoId = url.pathname.replace(/^\//, '').split('/')[0] || '';
    } else if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      if (url.pathname === '/watch') {
        videoId = url.searchParams.get('v') || '';
      } else {
        const parts = url.pathname.split('/').filter(Boolean);
        if (['embed', 'shorts', 'live', 'v'].includes(parts[0]) && parts[1]) {
          videoId = parts[1];
        }
      }
    }

    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
    const startParam = url.searchParams.get('t') || url.searchParams.get('start') || '';
    return {
      videoId,
      startSeconds: parseYoutubeTimestamp(startParam),
    };
  } catch {
    return null;
  }
}

/**
 * Fetches real title & channel name via YouTube's public oEmbed endpoint (CORS-friendly).
 */
export async function fetchYoutubeOembedMeta(videoId) {
  if (!videoId) return null;
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`
    );
    if (!res.ok) return null;
    const data = await res.json();
    return {
      title: String(data?.title || '').trim(),
      artist: String(data?.author_name || '').trim(),
    };
  } catch {
    return null;
  }
}

/**
 * Computes next or previous `{ category, index }` given the 3 repeat modes:
 * - 'repeat_one'      : repeats same track on natural end; manual Next/Prev steps inside category
 * - 'repeat_category' : loops all tracks inside current category
 * - 'sequential_all'  : plays sequentially across current category and auto-advances to next category
 */
export function resolveNextTrackPointer({
  playlists,
  currentCategory,
  currentIndex,
  repeatMode = 'sequential_all',
  direction = 1, // 1 for next, -1 for prev
  isAutoAdvance = false,
}) {
  const catOrder = MUSIC_CATEGORIES.map((c) => c.id);
  const currentList = playlists?.[currentCategory] || [];
  if (currentList.length === 0) return null;

  if (isAutoAdvance && repeatMode === 'repeat_one') {
    return { category: currentCategory, index: currentIndex, replaySame: true };
  }

  const nextIdx = currentIndex + direction;
  if (nextIdx >= 0 && nextIdx < currentList.length) {
    return { category: currentCategory, index: nextIdx, replaySame: false };
  }

  if (repeatMode === 'repeat_category' || repeatMode === 'repeat_one') {
    const wrapped = (nextIdx + currentList.length) % currentList.length;
    return { category: currentCategory, index: wrapped, replaySame: false };
  }

  // 'sequential_all': seamlessly step into the next/previous non-empty category
  const catPos = catOrder.indexOf(currentCategory);
  for (let offset = 1; offset <= catOrder.length; offset++) {
    const targetCat = catOrder[(catPos + direction * offset + catOrder.length) % catOrder.length];
    const targetList = playlists?.[targetCat] || [];
    if (targetList.length > 0) {
      return {
        category: targetCat,
        index: direction > 0 ? 0 : targetList.length - 1,
        replaySame: false,
      };
    }
  }

  return { category: currentCategory, index: 0, replaySame: false };
}
