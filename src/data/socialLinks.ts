/**
 * The footer's social links. Staff edit them in the admin; the site keeps a
 * cached copy (see fetchSocialLinks) and these built-in links are used only if
 * that copy can't be loaded.
 */
export type SocialPlatform =
  | 'facebook'
  | 'instagram'
  | 'tiktok'
  | 'x'
  | 'whatsapp'
  | 'linkedin'
  | 'youtube'
  | 'threads'
  | 'telegram';

export interface SocialLink {
  platform: SocialPlatform;
  label: string;
  url: string;
}

export const SOCIAL_PLATFORMS: SocialPlatform[] = [
  'facebook', 'instagram', 'tiktok', 'x', 'whatsapp', 'linkedin', 'youtube', 'threads', 'telegram',
];

export const DEFAULT_SOCIAL_LINKS: SocialLink[] = [
  { platform: 'facebook', label: 'Facebook', url: 'https://web.facebook.com/profile.php?id=61573028903471' },
  { platform: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/learning247live/' },
  { platform: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@learning247live?lang=en' },
  { platform: 'x', label: 'X', url: 'https://x.com/Learning247Live' },
  { platform: 'whatsapp', label: 'WhatsApp', url: 'https://whatsapp.com/channel/0029VbAuQCzGpLHXVDV17t3u' },
  { platform: 'linkedin', label: 'LinkedIn', url: 'https://www.linkedin.com/company/106357438/' },
];

/** The cache tag the backend clears after a change (see app/api/revalidate). */
export const SOCIAL_LINKS_TAG = 'social-links';

/** Keeps only well-formed https links for platforms the footer knows how to draw. */
export function normalizeSocialLinks(raw: unknown): SocialLink[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.filter(
    (l): l is SocialLink =>
      Boolean(l) &&
      typeof l === 'object' &&
      SOCIAL_PLATFORMS.includes((l as SocialLink).platform) &&
      typeof (l as SocialLink).label === 'string' &&
      typeof (l as SocialLink).url === 'string' &&
      /^https:\/\//i.test((l as SocialLink).url),
  );
}
