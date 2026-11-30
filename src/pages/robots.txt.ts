import type { APIRoute } from 'astro';
import { getSiteUrl } from '../config/site';

export const GET: APIRoute = async ({ url }) => {
  const siteUrl = getSiteUrl(url.origin);
  const body = [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    `Sitemap: ${siteUrl}/sitemap.xml`,
    '',
  ].join('\n');

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
