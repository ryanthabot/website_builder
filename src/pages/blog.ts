import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { readFolder, need } from './read';

export interface Post {
  /** From the file name: "what-to-have-ready". */
  slug: string;
  title: string;
  description: string;
  /** "2026-11-12". */
  published: string;
  updated: string;
  author: string;
  tags: string[];
  draft: boolean;
  /** A picture under content/blog/images/, without a size in its name. */
  cover?: string;
  coverAlt?: string;
  /** The Markdown after the first lines. */
  body: string;
  /** The folder the posts were read from. */
  folder: string;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NAME = /^(\d{4}-\d{2}-\d{2})-([a-z0-9]+(?:-[a-z0-9]+)*)\.md$/;

/** Every published post in a folder, newest first. A draft is left out unless `drafts` is true. */
export function readPosts(folder: string, { drafts }: { drafts: boolean }): Post[] {
  const posts = readFolder(folder)
    .map((file) => {
      const match = NAME.exec(`${file.name}.md`);
      if (!match) throw new Error(`${file.name}.md is not named <year>-<month>-<day>-<slug>.md.`);
      const description = need(file, 'description');
      if (description.length < 70 || description.length > 160) throw new Error(`${file.name}.md: its description is ${description.length} characters. It is 70 to 160.`);
      const author = need(file, 'author');
      const published = need(file, 'published');
      if (!DAY.test(published)) throw new Error(`${file.name}.md: "published" must be a date, YYYY-MM-DD.`);
      return {
        slug: match[2]!,
        title: need(file, 'title'),
        description,
        published,
        updated: file.meta.updated ?? published,
        author,
        tags: (file.meta.tags ?? '').split(',').map((tag) => tag.trim()).filter(Boolean),
        draft: file.meta.draft === 'true',
        cover: file.meta.cover,
        coverAlt: file.meta.coverAlt,
        body: file.body,
        folder,
      } satisfies Post;
    })
    .filter((post) => drafts || !post.draft)
    .sort((a, b) => b.published.localeCompare(a.published));
  for (const post of posts) {
    if (post.cover && !existsSync(join(folder, 'images', post.cover))) throw new Error(`${post.slug}: there is no picture "${post.cover}" in images/.`);
  }
  return posts;
}

/** Where a post lives, relative to the home page. */
export const postUrl = (post: Post): string => `blog/${post.slug}/`;
