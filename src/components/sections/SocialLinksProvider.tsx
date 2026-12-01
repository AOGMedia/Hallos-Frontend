'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { DEFAULT_SOCIAL_LINKS, type SocialLink } from '@/data/socialLinks';

/**
 * The footer's social links, loaded once on the server in the root layout
 * (from the site's cache) and handed down here, so every footer, wherever it's
 * rendered, shows the same links without fetching anything itself.
 */
const SocialLinksContext = createContext<SocialLink[]>(DEFAULT_SOCIAL_LINKS);

export function SocialLinksProvider({ links, children }: { links: SocialLink[]; children: ReactNode }) {
  return <SocialLinksContext.Provider value={links}>{children}</SocialLinksContext.Provider>;
}

export const useSocialLinks = () => useContext(SocialLinksContext);
