export const siteConfig = {
  name: process.env.SITE_NAME?.trim() || 'Ardy Nugroho Blog',
  description:
    process.env.SITE_DESCRIPTION?.trim() ||
    'Practical notes, troubleshooting guides, and hands-on insights on IT Support, networking, systems administration, and endpoint security.',
  author: process.env.AUTHOR_NAME?.trim() || 'Ardy Nugroho',
  authorRole: 'IT Informatics',
  locale: 'en-US',
  language: 'en',
  postsPerPage: 6,
  latestPostsCount: 5,
} as const;

export function getSiteUrl(fallbackOrigin?: string): string {
  const configured = process.env.SITE_URL?.trim();
  const base = configured || fallbackOrigin || 'http://localhost:4321';
  return base.replace(/\/+$/, '');
}

export function formatDate(date: Date | null | undefined): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat(siteConfig.locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatShortDate(date: Date | null | undefined): string {
  if (!date) return '—';
  return new Intl.DateTimeFormat(siteConfig.locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
