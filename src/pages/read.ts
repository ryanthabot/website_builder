import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export interface NavLink {
  label: string;
  /** Relative to the home page: "prices/". */
  target: string;
}

export interface MarkdownFile {
  /** The file name without ".md". It is the address: "prices" is at /prices/. */
  name: string;
  meta: Record<string, string>;
  /** The Markdown after the first lines. */
  body: string;
}

export function readMarkdownFile(path: string): MarkdownFile {
  const text = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
  const block = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  if (!block) throw new Error(`${path} does not start with its details, between two lines of three dashes.`);
  const meta: Record<string, string> = {};
  for (const line of block[1]!.split('\n')) {
    const colon = line.indexOf(':');
    if (colon < 1) throw new Error(`${path}: a details line has no colon: "${line}".`);
    meta[line.slice(0, colon)!.trim()] = line.slice(colon + 1)!.trim().replace(/^"(.*)"$/, '$1');
  }
  return { name: basename(path, '.md'), meta, body: text.slice(block[0].length).trim() };
}

/** Every Markdown file in a folder that does not start with an underscore, by file name. A folder that does not exist is empty. */
export function readFolder(folder: string): MarkdownFile[] {
  let names: string[];
  try {
    names = readdirSync(folder).filter((name) => name.endsWith('.md') && !name.startsWith('_')).sort();
  } catch {
    return [];
  }
  return names.map((name) => readMarkdownFile(join(folder, name)));
}

/** What `meta.name` holds. It stops the build when it is missing or empty. */
export function need(file: MarkdownFile, key: string): string {
  const value = file.meta[key];
  if (!value) throw new Error(`${file.name}.md has no "${key}".`);
  return value;
}
