import type { Post } from './blog';
import type { Site } from '../../content/site';

const esc = (text: string): string => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The feed, in RSS 2.0: the same posts as the list, in the same order. */
export function renderFeed(posts: Post[], site: Pick<Site, 'name' | 'url'>): string {
  const items = posts.map((post) =>
    [
      '    <item>',
      `      <title>${esc(post.title)}</title>`,
      `      <link>${site.url}/blog/${post.slug}/</link>`,
      `      <guid>${site.url}/blog/${post.slug}/</guid>`,
      `      <pubDate>${new Date(`${post.published}T12:00:00Z`).toUTCString()}</pubDate>`,
      `      <description>${esc(post.description)}</description>`,
      '    </item>',
    ].join('\n'),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${esc(site.name)}</title>`,
    `    <link>${site.url}/</link>`,
    `    <description>News and guides from ${esc(site.name)}.</description>`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
}
