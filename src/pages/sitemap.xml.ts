import type { APIRoute } from 'astro';
import { getSiteUrl } from '../config/site';
import { escapeXml } from '../lib/http';
import { getAllPublishedPostsForFeed, getAllPublishedTags } from '../lib/posts';

export const GET: APIRoute = async ({ url }) => {
  const siteUrl = getSiteUrl(url.origin);
  const [posts, tags] = await Promise.all([
    getAllPublishedPostsForFeed(),
    getAllPublishedTags(),
  ]);

  const latestUpdate = posts[0]?.updatedAt ?? new Date();

  const staticEntries = [
    { loc: `${siteUrl}/`, lastmod: latestUpdate.toISOString(), priority: '1.0' },
    { loc: `${siteUrl}/blog`, lastmod: latestUpdate.toISOString(), priority: '0.9' },
    { loc: `${siteUrl}/tags`, lastmod: latestUpdate.toISOString(), priority: '0.7' },
    { loc: `${siteUrl}/about`, lastmod: latestUpdate.toISOString(), priority: '0.7' },
  ];

  const postEntries = posts.map((post) => ({
    loc: `${siteUrl}/blog/${encodeURIComponent(post.slug)}`,
    lastmod: post.updatedAt.toISOString(),
    priority: '0.8',
  }));

  const tagEntries = tags.map((item) => ({
    loc: `${siteUrl}/tags/${encodeURIComponent(item.tag)}`,
    lastmod: latestUpdate.toISOString(),
    priority: '0.6',
  }));

  const allEntries = [...staticEntries, ...postEntries, ...tagEntries];

  const urlsXml = allEntries
    .map(
      (entry) => `  <url>
    <loc>${escapeXml(entry.loc)}</loc>
    <lastmod>${escapeXml(entry.lastmod)}</lastmod>
    <priority>${entry.priority}</priority>
  </url>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urlsXml}
</urlset>
`;

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
