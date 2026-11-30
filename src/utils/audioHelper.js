export const ACCEPTED_AUDIO_EXTENSIONS = '.mp3,.m4a,.wav,.ogg,.aac,audio/*';

export function isSupportedAudioFile(file) {
  if (!file) return false;
  const type = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();
  return (
    type.startsWith('audio/') ||
    /\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i.test(name)
  );
}

export function extractGoogleDriveFileId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url || !/drive\.google\.com|docs\.google\.com/i.test(url)) return null;

  // Match /file/d/<ID>/...
  const dMatch = /\/file\/d\/([a-zA-Z0-9_-]{15,})/i.exec(url);
  if (dMatch) return dMatch[1];

  // Match ?id=<ID> or &id=<ID>
  const idMatch = /[?&]id=([a-zA-Z0-9_-]{15,})/i.exec(url);
  if (idMatch) return idMatch[1];

  // Match /d/<ID>/
  const genericD = /\/d\/([a-zA-Z0-9_-]{15,})/i.exec(url);
  if (genericD) return genericD[1];

  return null;
}

export function extractYouTubeVideoId(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return null;

  const patterns = [
    /(?:youtube\.com\/watch\?(?:.*&)?v=)([a-zA-Z0-9_-]{11})/i,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/i,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/i,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/i,
  ];
  for (const re of patterns) {
    const m = re.exec(url);
    if (m) return m[1];
  }
  return null;
}

/**
 * Parses and converts an audio URL:
 * - Google Drive share links -> https://drive.google.com/uc?export=download&id=<FILE_ID>
 * - YouTube links -> compact embed player metadata
 * - Direct audio URLs (MP3/M4A/WAV) -> direct HTML5 <audio> playback
 */
export function parseAudioLink(rawUrl) {
  const cleaned = String(rawUrl || '').trim();
  if (!cleaned) return null;

  const driveId = extractGoogleDriveFileId(cleaned);
  if (driveId) {
    return {
      kind: 'url',
      sourceType: 'gdrive',
      fileId: driveId,
      originalUrl: cleaned,
      url: `https://drive.google.com/uc?export=download&id=${driveId}`,
      fallbackEmbedUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      fileName: 'Audio từ Google Drive',
    };
  }

  const ytId = extractYouTubeVideoId(cleaned);
  if (ytId) {
    return {
      kind: 'url',
      sourceType: 'youtube',
      videoId: ytId,
      originalUrl: cleaned,
      url: `https://www.youtube.com/embed/${ytId}?enablejsapi=1&rel=0`,
      fileName: 'Audio từ YouTube',
    };
  }

  if (/^https?:\/\//i.test(cleaned)) {
    let guessedName = 'Audio trực tuyến';
    try {
      const u = new URL(cleaned);
      const lastPart = u.pathname.split('/').filter(Boolean).pop();
      if (lastPart) guessedName = decodeURIComponent(lastPart);
    } catch {
      // ignore
    }
    return {
      kind: 'url',
      sourceType: 'direct',
      originalUrl: cleaned,
      url: cleaned,
      fileName: guessedName,
    };
  }

  return null;
}

export function detectListeningWorksheet(worksheet) {
  if (!worksheet) return false;
  const haystacks = [
    worksheet.title || '',
    worksheet.subject || '',
    ...(worksheet.sections || []).map((s) => s.instruction || ''),
  ].join(' ');
  return /\b(listening|bài\s*nghe|nghe\s*hiểu|luyện\s*nghe|audio|track\s*\d+|recording|tapescript|transcript)\b/i.test(
    haystacks
  );
}

export function formatAudioTime(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
