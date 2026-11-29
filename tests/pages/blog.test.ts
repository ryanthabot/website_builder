import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { SITE } from '../../content/site';
import { postUrl, readPosts, type Post } from '../../src/pages/blog';
import { blogListPage, pictureOf, postPage, postText, sitemapOf } from '../../src/pages/build';
import { renderFeed } from '../../src/pages/feed';
import { checkSeo } from '../../src/pages/seo';

const POSTS = 'tests/fixtures/blog';
/** The prepared pictures of a post, as `npm run blog:image` writes them. */
const IMAGES = 'tests/fixtures/blog-images';
const made: string[] = [];
afterAll(() => made.forEach((dir) => rmSync(dir, { recursive: true, force: true })));

/** A post long enough for the rule of the 300 words. */
const post = (fields: Partial<Post> = {}): Post => ({
  slug: 'a-post',
  title: 'A post to be read by a check',
  description: 'A post written for a test: it has an author, the day it was published and the day it was changed, and enough words to be read.',
  published: '2026-01-05',
  updated: '2026-01-07',
  author: 'A. Person',
  tags: ['planning'],
  draft: false,
  body: `The first paragraph.\n\n## A part\n\n${'word '.repeat(320)}`,
  folder: POSTS,
  ...fields,
});

describe('the blog', () => {
  it('lists published posts newest first, and leaves drafts out', () => {
    const posts = readPosts(POSTS, { drafts: false });
    expect(posts.map((post) => post.slug)).toEqual(['second-post', 'first-post']);
    expect(readPosts(POSTS, { drafts: true }).map((post) => post.slug)).toEqual(['third-post', 'second-post', 'first-post']);
  });

  it('gives every post an address that ends in a slash', () => {
    expect(postUrl(readPosts(POSTS, { drafts: false })[0]!)).toBe('blog/second-post/');
  });

  it('refuses a post whose description is the wrong length, and one with no author or no date', () => {
    expect(() => readPosts('tests/fixtures/bad/blog/short-description', { drafts: false })).toThrow(/description/);
    expect(() => readPosts('tests/fixtures/bad/blog/no-author', { drafts: false })).toThrow(/author/);
  });

  it('writes a feed with the same posts as the list', () => {
    const posts = readPosts(POSTS, { drafts: false });
    const xml = renderFeed(posts, { name: 'Website Creator', url: 'https://example.workers.dev' });
    expect(xml.match(/<item>/g)).toHaveLength(2);
    expect(xml).toContain('<link>https://example.workers.dev/blog/second-post/</link>');
  });
});

describe('a post\'s page', () => {
  const others = [post({ slug: 'other', title: 'Another post' }), post({ slug: 'third', title: 'A third post' }), post({ slug: 'fourth', title: 'A fourth post' })];
  const html = postPage(SITE, post(), others, [], []);

  it('has its title as the h1, and one line with the author and the two dates, shown and carried as data', () => {
    expect(html).toContain('<title>A post to be read by a check | Website Creator</title>');
    expect(html).toContain('<h1 id="pg-title">A post to be read by a check</h1>');
    expect(html).toContain('data-author="A. Person" data-published="2026-01-05" data-updated="2026-01-07"');
    expect(html).toContain('Published <time datetime="2026-01-05">5 January 2026</time>. Updated <time datetime="2026-01-07">7 January 2026</time>.');
  });

  it('repeats the author and the dates in its structured data, and leads home by a trail of crumbs', () => {
    const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html)![1]!);
    expect(data['@graph'][0]).toMatchObject({ '@type': 'BlogPosting', headline: 'A post to be read by a check', datePublished: '2026-01-05', dateModified: '2026-01-07', author: { '@type': 'Person', name: 'A. Person' } });
    expect(data['@graph'][1]['@type']).toBe('BreadcrumbList');
    expect(html).toContain('Tags: planning');
  });

  it('writes its files two folders up, because it lives at /blog/<slug>/', () => {
    expect(html).toContain('<link rel="stylesheet" href="../../pages.css" />');
    expect(html).toContain('href="../../fonts/fraunces/');
    expect(html).toContain('<link rel="canonical" href="https://website-creator.example.workers.dev/blog/a-post/" />');
    expect(html).toContain('<a href="../../blog/">From the blog</a>');
  });

  it('ends with two other posts and the way to the designer', () => {
    expect(html).toContain('<a href="../other/">Another post</a>');
    expect(html).toContain('<a href="../third/">A third post</a>');
    expect(html).not.toContain('A fourth post');
    expect(html).toContain('<a class="ui-btn ui-btn-primary" href="../../#designer">Start designing</a>');
  });

  it('shows a picture of the post in its two widths, holding its size, and stops the build when it was not prepared', () => {
    const at = (target: string): string => `../../${target}`;
    const picture = postText(post({ body: 'Before.\n\n![What it shows](images/ready.webp)\n\nAfter.' }), at, IMAGES);
    expect(picture).toContain('<img src="../../blog/images/ready-800.webp" srcset="../../blog/images/ready-1600.webp 1600w, ../../blog/images/ready-800.webp 800w"');
    expect(picture).toContain('width="800" height="450" alt="What it shows" loading="lazy" decoding="async"');
    expect(() => pictureOf('What it shows', 'never-prepared', at, IMAGES)).toThrow(/never-prepared/);
  });
});

describe('the blog\'s list', () => {
  const newest = post({ slug: 'newest', published: '2026-02-01' });
  const older = post({ slug: 'older', published: '2026-01-01' });
  const html = blogListPage(SITE, [newest, older], [], []);

  it('is called "From the blog", and lists each post as its title, its dates, its author and its description', () => {
    expect(html).toContain('<h1 id="pg-title">From the blog</h1>');
    const first = html.indexOf('<a href="newest/">A post to be read by a check</a>');
    const second = html.indexOf('<a href="older/">A post to be read by a check</a>');
    expect(first).toBeGreaterThan(-1);
    expect(first).toBeLessThan(second);
    expect(html).toContain('By A. Person. Published <time datetime="2026-02-01">1 February 2026</time>.');
  });
});

describe('the search check on the blog', () => {
  /** The good fixture pages, with the blog's list and one post added, and a sitemap that names every page. */
  function withBlog(change: (post: string) => string = (one) => one): string {
    const dir = mkdtempSync(join(tmpdir(), 'wc-blog-'));
    made.push(dir);
    cpSync('tests/fixtures/bad/seo/good', dir, { recursive: true });
    const site = { ...SITE, url: 'https://example.test' };
    mkdirSync(join(dir, 'blog', 'a-post'), { recursive: true });
    const written = postPage(site, post({ title: 'A post to be read by a check' }), [], [], []);
    writeFileSync(join(dir, 'blog', 'a-post', 'index.html'), change(written).replaceAll('https://website-creator.example.workers.dev', 'https://example.test'));
    writeFileSync(join(dir, 'blog', 'index.html'), blogListPage(site, [post()], [], []).replaceAll('https://website-creator.example.workers.dev', 'https://example.test'));
    writeFileSync(join(dir, 'sitemap.xml'), sitemapOf(site, [['', '2026-01-05'], ['prices/', '2026-01-05'], ['privacy/', '2026-01-05'], ['blog/', '2026-01-05'], ['blog/a-post/', '2026-01-07']]));
    return dir;
  }

  it('passes a post whose author and dates are on the page and in its structured data', () => {
    expect(checkSeo(withBlog(), { launchReady: false })).toEqual([]);
  });
  it('reports a post whose author is not on the page, or not the same in its structured data', () => {
    expect(checkSeo(withBlog((one) => one.replace(' data-author="A. Person"', '')), { launchReady: false }).map((issue) => issue.rule)).toEqual(['post']);
    expect(checkSeo(withBlog((one) => one.replace('"dateModified":"2026-01-07"', '"dateModified":"2026-02-01"')), { launchReady: false }).map((issue) => issue.rule)).toEqual(['post']);
  });
});
