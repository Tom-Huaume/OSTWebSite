/** Vidéo intégrable reconnue à partir d'un lien collé par l'administrateur. */
export interface VideoEmbed {
  readonly provider: 'youtube' | 'vimeo';
  readonly id: string;
  /** Adresse du lecteur (YouTube sans cookie tant qu'on ne lance pas la vidéo). */
  readonly embedUrl: string;
}

const YOUTUBE_ID = /^[\w-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

/**
 * Liens acceptés : youtube.com/watch?v=…, youtu.be/…, youtube.com/shorts/…,
 * youtube.com/embed/…, vimeo.com/123456789, player.vimeo.com/video/123456789.
 */
export function parseVideoUrl(raw: string): VideoEmbed | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const host = url.hostname.replace(/^(www\.|m\.)/, '');
  const parts = url.pathname.split('/').filter(Boolean);

  let youtube: string | null = null;
  if (host === 'youtu.be') youtube = parts[0] ?? null;
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    youtube =
      url.searchParams.get('v') ??
      (['shorts', 'embed', 'live'].includes(parts[0]) ? parts[1] : null);
  }
  if (youtube && YOUTUBE_ID.test(youtube)) {
    return {
      provider: 'youtube',
      id: youtube,
      embedUrl: `https://www.youtube-nocookie.com/embed/${youtube}?rel=0`,
    };
  }

  let vimeo: string | null = null;
  if (host === 'vimeo.com') vimeo = parts.find((p) => VIMEO_ID.test(p)) ?? null;
  if (host === 'player.vimeo.com' && parts[0] === 'video') vimeo = parts[1];
  if (vimeo && VIMEO_ID.test(vimeo)) {
    return {
      provider: 'vimeo',
      id: vimeo,
      embedUrl: `https://player.vimeo.com/video/${vimeo}?dnt=1`,
    };
  }
  return null;
}
