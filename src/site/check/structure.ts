import { createHash } from 'node:crypto';
import type { ProjectFile } from '../generator/project';

/**
 * The structure check of a generated project (Appendix K.1). It reads the files from memory, changes nothing, and
 * returns two lists: `errors`, which mean the generator wrote something wrong, and `mustFix`, which are what the
 * owner still has to do.
 *
 * Every rule the kit's own check sees is ported from its script (`Website Redesign Kit/scripts/check_site.py`), so
 * that the two agree on each fault K.1 marks "yes". The kit reads the home page alone. This reads every page, and a
 * rule that reads a page resolves its addresses from the page's own folder. A page is `public/index.html` or
 * `public/<name>/index.html`.
 *
 * Two rows of K.1 came with Task 1.15, which makes the generator fetch the hero's photo first and gives every page a
 * title and a description:
 *
 * - `description`: no line of 70 to 160 characters was found for a page's description. It is something the owner must
 *   still fix, never an error: the client writes one, or the owner shortens one.
 * - `HERO_IMAGE_LAZY`: the first image of the first hero is loaded late, has no `fetchpriority="high"`, or the head
 *   holds no preload for it.
 *
 * With the same task a blank in a legal page is reported as code `legal`, kind `legal`, and a missing description as
 * code `description`, kind `description`. `CheckIssue.kind` names six kinds, as the Produces line of Task 1.12 does.
 */

export interface CheckIssue {
  code: string;
  kind: 'error' | 'sample' | 'placeholder' | 'config' | 'legal' | 'description';
  path: string;
  detail: string;
}

export interface CheckResult {
  errors: CheckIssue[];
  mustFix: CheckIssue[];
}

// ---------- The files, read as the kit's script reads a folder ----------

type Data = string | Uint8Array;

const asText = (data: Data): string => (typeof data === 'string' ? data : new TextDecoder().decode(data));
const bytesOf = (data: Data): Uint8Array => (typeof data === 'string' ? new TextEncoder().encode(data) : data);
/** A path with "/" between its folders, on every system. */
const slashed = (path: string): string => path.split('\\').join('/');
const folderOf = (path: string): string => path.slice(0, path.lastIndexOf('/') + 1);
/** The folder the site's files are in. Every page's own folder is inside it. */
const SITE = 'public';
const HOME = `${SITE}/index.html`;
const unique = (values: string[]): string[] => [...new Set(values)].sort();

/** The files of a project in memory, as the kit's script reads a folder from disk. */
class Files {
  private readonly map = new Map<string, Data>();
  private readonly sorted: string[];

  constructor(project: ProjectFile[]) {
    for (const file of project) this.map.set(slashed(file.path), file.data);
    this.sorted = [...this.map.keys()].sort();
  }

  /** Whether a file of that name is in the project. */
  isFile(path: string): boolean {
    return this.map.has(path);
  }

  /** Whether a folder of that name is in the project: at least one file stands under it. */
  isFolder(path: string): boolean {
    const prefix = `${path}/`;
    return this.sorted.some((one) => one.startsWith(prefix));
  }

  /** The text of a file, or an empty string when there is none. */
  read(path: string): string {
    const data = this.map.get(path);
    return data === undefined ? '' : asText(data);
  }

  /** The bytes of a file, or undefined when there is none. */
  bytes(path: string): Uint8Array | undefined {
    const data = this.map.get(path);
    return data === undefined ? undefined : bytesOf(data);
  }

  /** Every path of the project, in order. */
  paths(): string[] {
    return this.sorted;
  }

  /** Every path under a folder, in order. */
  under(folder: string): string[] {
    const prefix = `${folder}/`;
    return this.sorted.filter((one) => one.startsWith(prefix));
  }
}

/**
 * Where `address` lands from the folder `from`, as a path from the root of the project. An address that starts with
 * "/" starts from the root of the site, which is the `public/` folder.
 */
function resolve(from: string, address: string): string {
  const out = address.startsWith('/') ? [SITE] : from.split('/').filter(Boolean);
  for (const part of address.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return out.join('/');
}

// ---------- Reading a page ----------

/** An attribute and its value. A value that is not there, as `alt` in `<img alt>`, is null. */
type Attributes = Map<string, string | null>;

/** One element of a page. */
interface Element {
  tag: string;
  attrs: Attributes;
  /** What stands between its tags when it is closed properly, or an empty string. */
  inner: string;
  /** Where that begins: after the start tag. */
  bodyFrom: number;
}

/** A page, read once for every rule that reads it. */
interface Page {
  path: string;
  folder: string;
  elements: Element[];
  /** Each tag that opens and never closes, and each that closes without opening, as the kit's parser reports it. */
  notClosed: string[];
  /** What a reader sees: the characters outside tags and comments. A script and a stylesheet are not text. */
  text: string;
  /** The scripts written in the page itself. The policy of the site allows one. */
  inlineScripts: string[];
  /** Each block of structured data, as it is written. */
  structuredData: string[];
}

/** The elements that never close, as the kit's script lists them. */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
/** The elements whose body is read as text and never as tags. The kit's parser reads `script` and `style` so. */
const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);
const isSpace = (char: string): boolean => /\s/.test(char);

/** The entities the generator writes, and the numeric ones, as a browser reads them. */
function unescape(text: string): string {
  const named: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&apos;': "'" };
  return text.replace(/&(?:amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (entity) => {
    if (named[entity] !== undefined) return named[entity]!;
    const hex = /^&#x/i.test(entity);
    const code = parseInt(entity.slice(hex ? 3 : 2, -1), hex ? 16 : 10);
    return Number.isNaN(code) ? entity : String.fromCodePoint(code);
  });
}

/** The attributes of a tag, from after its name to its ">". A quote inside a value does not end the tag. */
function readAttributes(html: string, from: number): { attrs: Attributes; end: number; selfClosing: boolean } {
  const attrs: Attributes = new Map();
  let at = from;
  for (;;) {
    while (at < html.length && isSpace(html.charAt(at))) at += 1;
    if (at >= html.length) return { attrs, end: at, selfClosing: false };
    if (html.charAt(at) === '>') return { attrs, end: at + 1, selfClosing: false };
    // A slash right before the ">" closes the tag. Another slash is nothing, as a browser reads it.
    if (html.charAt(at) === '/') {
      at += 1;
      if (html.charAt(at) === '>') return { attrs, end: at + 1, selfClosing: true };
      continue;
    }
    let name = at;
    while (name < html.length && !/[\s/>=]/.test(html.charAt(name))) name += 1;
    const key = html.slice(at, name).toLowerCase();
    at = name;
    while (at < html.length && isSpace(html.charAt(at))) at += 1;
    let value: string | null = null;
    if (html.charAt(at) === '=') {
      at += 1;
      while (at < html.length && isSpace(html.charAt(at))) at += 1;
      const quote = html.charAt(at);
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, at + 1);
        value = unescape(html.slice(at + 1, close === -1 ? html.length : close));
        at = close === -1 ? html.length : close + 1;
      } else {
        let end = at;
        while (end < html.length && !/[\s>]/.test(html.charAt(end))) end += 1;
        value = unescape(html.slice(at, end));
        at = end;
      }
    }
    // Of two attributes of one name, the first is the one a browser reads.
    if (key && !attrs.has(key)) attrs.set(key, value);
  }
}

/** Reads a page as the kit's parser does: no tag inside a comment or a raw-text element, and every name in lower case. */
function readPage(path: string, html: string): Page {
  const elements: Element[] = [];
  const stack: Element[] = [];
  const notClosed: string[] = [];
  const text: string[] = [];
  const inlineScripts: string[] = [];
  const structuredData: string[] = [];
  let at = 0;
  // Where the text being read began.
  let textFrom = 0;
  const read = (to: number): void => {
    if (to > textFrom) text.push(html.slice(textFrom, to));
  };
  while (at < html.length) {
    const lt = html.indexOf('<', at);
    if (lt === -1) {
      read(html.length);
      break;
    }
    read(lt);
    const next = html.charAt(lt + 1);
    if (html.startsWith('<!--', lt)) {
      const close = html.indexOf('-->', lt + 4);
      at = close === -1 ? html.length : close + 3;
    } else if (next === '!' || next === '?') {
      const close = html.indexOf('>', lt + 1);
      at = close === -1 ? html.length : close + 1;
    } else if (next === '/' && /[a-z]/i.test(html.charAt(lt + 2))) {
      // An end tag. A void element has none to close. A tag that is open closes what was opened after it, and each of
      // those is reported. A tag that is not open is reported.
      let name = lt + 2;
      while (name < html.length && !/[\s/>]/.test(html.charAt(name))) name += 1;
      const tag = html.slice(lt + 2, name).toLowerCase();
      const close = html.indexOf('>', name);
      at = close === -1 ? html.length : close + 1;
      if (!VOID.has(tag)) {
        const open = stack.findLastIndex((one) => one.tag === tag);
        if (open === -1) notClosed.push(`</${tag}> with no opening tag`);
        else {
          for (const element of stack.splice(open + 1)) notClosed.push(`<${element.tag}> before </${tag}>`);
          const own = stack.pop()!;
          own.inner = html.slice(own.bodyFrom, lt);
        }
      }
    } else if (/[a-z]/i.test(next)) {
      let name = lt + 1;
      while (name < html.length && !/[\s/>=]/.test(html.charAt(name))) name += 1;
      const tag = html.slice(lt + 1, name).toLowerCase();
      const { attrs, end, selfClosing } = readAttributes(html, name);
      const element: Element = { tag, attrs, inner: '', bodyFrom: end };
      elements.push(element);
      at = end;
      if (RAW_TEXT.has(tag) && !selfClosing) {
        // The body is read up to the end tag, and as no tag.
        const found = new RegExp(`</${tag}(?=[\\s/>])`, 'gi');
        found.lastIndex = end;
        const endTag = found.exec(html);
        const close = endTag ? html.indexOf('>', endTag.index) : -1;
        at = close === -1 ? html.length : close + 1;
        element.inner = html.slice(end, endTag ? endTag.index : html.length);
        if (tag === 'script') {
          if (attrs.get('type') === 'application/ld+json') structuredData.push(element.inner);
          else if (!attrs.has('src')) inlineScripts.push(element.inner);
        } else if (tag !== 'style') text.push(element.inner);
      } else if (!VOID.has(tag) && !selfClosing) stack.push(element);
    } else {
      // A "<" that opens no tag is text.
      text.push('<');
      at = lt + 1;
    }
    textFrom = at;
  }
  for (const element of stack) notClosed.push(`<${element.tag}>`);
  return { path, folder: folderOf(path), elements, notClosed, text: text.join(' '), inlineScripts, structuredData };
}

/** The value of a `<meta>` of a page: the one whose `name` or whose `property` is `key`. */
const meta = (page: Page, by: 'name' | 'property', key: string): string | undefined =>
  page.elements.find((element) => element.tag === 'meta' && element.attrs.get(by) === key)?.attrs.get('content') ?? undefined;

/** The words of a piece of markup, as `check-site.mjs` reads them. */
const wordsOf = (markup: string): string => markup.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

/** The value of a `rel` attribute, word by word. */
const relOf = (element: Element): string[] => (element.attrs.get('rel') ?? '').split(/\s+/).filter(Boolean);

// ---------- The patterns, the kit's own ----------

/** Comments, taken out so that a file named only in a comment is not mistaken for a reference. */
const stripComments = (text: string): string =>
  text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

/** Every relative file a page, a stylesheet or a script names. The end stops "script.js" from matching inside "res.json()". */
const FILE_NAME = /(?<![\w:/.-])(?:\.\.\/|\.\/)?(?:[\w-]+\/)*[\w.-]+\.(?:css|js|webp|jpe?g|png|svg|woff2|txt|xml)(?![\w-])/g;
const GOOGLE_FONTS = /fonts\.googleapis\.com|fonts\.gstatic\.com/;
/** A note meant for the client, in the visible text. */
const NOTE = /lorem ipsum|\bTODO\b|\bFIXME\b|placeholder|replace th\w+|coming soon/gi;
/** A blank of a template, as the generator's `replaceAll` reads one. */
const BLANK = /\{\{([a-z0-9_]+)\}\}/g;
/** The text files a blank can be left in. The download ships `check-site.mjs`, so `.mjs` is the kit's list and one more. */
const TEXT_FILE = /\.(?:html|css|js|mjs|txt|xml|jsonc|md|webmanifest)$/;
/** The folders whose files are not read as text. */
const SKIP_FOLDERS = new Set(['images', 'fonts', '.git', '.wrangler', 'node_modules']);

/** The starter's grey placeholder photos, by the SHA-1 of their bytes. A file that is still one of these is not a photo. */
const KIT_PLACEHOLDERS: Record<string, string> = {
  'hero-640.webp': 'cf912ffe1159d430e47253411fdbd762f2f1ba77',
  'hero-960.webp': '58e30f071ecac67801dab0bd1db67b898b33a893',
  'hero-1280.webp': '7a4b0b589ff14429ee3069e8c60a2f2a45069f78',
  'hero-m-640.webp': 'b02d55cc518038d5139ef2bc29cf0cf660c7f28e',
  'hero-m-750.webp': 'e3fd717871bbd11be0aed3378f7f40e91c99a8bb',
  'hero-m-960.webp': 'cce58d5a817983897f18e0f1dba6aadb50163e4e',
  'service-1-480.webp': 'dbfca06f07c5206e233ceb9f42769b6c50fac09c',
  'service-1-720.webp': '55e4d24c008f7777dac640461958e04e9747dd3a',
  'service-2-480.webp': 'b5c60b746b7ab8a36bbb394fb04d503eacae38f8',
  'service-2-720.webp': '9ae10fe9bd2ecdb0d6fed29068a138c0ffe3ccea',
  'service-3-480.webp': '59823868a886e78f7720804582aab21877749927',
  'service-3-720.webp': 'eb35e019b3140be999218f09451d296447027c95',
  'owner-480.webp': 'ca4ae1c368c3572b25fc82be7aebd6f29c2ac45c',
  'owner-800.webp': '9ed7b01bc9903c0e34a59cccc765224ea32d18eb',
  'owner-avatar.webp': 'fe4239f1d351653cda6a0ba7a77172bd95c9f1d8',
  'og.jpg': '02a57ced2e798e77f8a7c347a011b19002eb6329',
};

// ---------- The patterns, the project's own ----------

/** The files of G.1 that have one name. A font and its licence are read from the folder they are in. */
const REQUIRED_FILES = ['.gitignore', 'HANDOFF.md', 'README.md', 'SETUP-GUIDE.md', 'check-site.mjs', 'site.config.js', 'wrangler.jsonc', 'public/_headers', 'public/favicon.svg', 'public/index.html', 'public/robots.txt', 'public/script.js', 'public/styles.css', 'public/sitemap.xml', 'src/emails.js', 'src/index.js', 'src/inquiry.js'];
/** The four legal pages of a client site (G.1, N.1). */
const LEGAL_PAGES = ['privacy', 'terms', 'cookies', 'accessibility'];
const FONT_FILE = /\.(?:woff2|woff|ttf|otf)$/i;
/** An address that names another server: a scheme, or "//". */
const FROM_ANOTHER_HOST = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;
/** A script type a browser runs. A script with any other type, such as `text/plain`, is held and does not run. */
const RUNS = /^(?:module|text\/javascript|application\/javascript|text\/ecmascript|application\/ecmascript)$/i;
/** The attributes that name a file of the site, by element. */
const REFERENCE: Record<string, string> = { a: 'href', area: 'href', link: 'href', script: 'src', img: 'src', source: 'src', iframe: 'src', embed: 'src', audio: 'src', video: 'src', track: 'src', use: 'href' };
/** The tags K.1 and the kit hold a label to. A hidden one, as the form's trap for bots, is left out. */
const FIELD = new Set(['input', 'select', 'textarea']);

/**
 * The address enquiries are sent to: the rule `validateContent` holds `site.email` to (B.3), written once more here
 * as `check-site.mjs` writes it (K.2), because each must change with the others.
 */
const ADDRESS = /^(?!.*[:\p{Cc}\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}\u034F\u115F\u1160\u3164\uFFA0\u2800])[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)*@[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)+$/u;

/** The text of a line's `//` comment, outside any quotes. As `check-site.mjs` (K.2) reads it. */
function commentOf(line: string): string {
  let quote = '';
  for (let at = 0; at < line.length; at += 1) {
    const char = line.charAt(at);
    if (quote) {
      if (char === '\\') at += 1;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '/' && line.charAt(at + 1) === '/') return line.slice(at + 2);
  }
  return '';
}

/** A marker: a `//` comment that holds the word SAMPLE, as the generator writes it (G.3). */
const isMarker = (line: string): boolean => /SAMPLE/.test(commentOf(line));

/** A file is read by its lines whether a line ends in LF or in CR LF, as a checkout by Git for Windows writes it. */
const linesOf = (text: string): string[] => text.split(/\r?\n/);

/** The `wrangler.jsonc` of the site as settings, read as the kit reads it: comments and trailing commas taken out. Null when it is not JSON then. */
function wranglerConfig(text: string): Record<string, unknown> | null {
  const json = text.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ').replace(/,\s*([}\]])/g, '$1');
  try {
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** The page an address of the sitemap names: its path, ending in "/". */
function pageOf(address: string): string {
  let path = address;
  try {
    path = new URL(address).pathname;
  } catch {
    // A path of the site alone, such as "/privacy/", is no whole address, and is read as it is.
  }
  path = path.split(/[?#]/)[0] ?? '';
  return path.endsWith('/') ? path : `${path}/`;
}

/** The file a page refers to by an address, or undefined when the address refers to no file of the site. */
function referredFile(disk: Files, page: Page, address: string): string | undefined {
  if (FROM_ANOTHER_HOST.test(address) || address.startsWith('#')) return undefined;
  const path = address.split(/[?#]/)[0] ?? '';
  if (!path) return undefined;
  const target = resolve(page.folder, path);
  // A folder link, such as "privacy/", is a reference to its index.html (K.1).
  return path.endsWith('/') || disk.isFolder(target) ? `${target}/index.html` : target;
}

/** Whether a text names a file of the site: the file's path from `public/` stands in it as a whole name. */
function namesFile(text: string, name: string): boolean {
  return new RegExp(`(?<![\\w.-])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(text);
}

// ---------- The check ----------

export function checkStructure(files: ProjectFile[]): CheckResult {
  const disk = new Files(files);
  const errors: CheckIssue[] = [];
  const mustFix: CheckIssue[] = [];
  const error = (code: string, path: string, detail: string): void => {
    errors.push({ code, kind: 'error', path, detail });
  };
  const fix = (code: 'sample' | 'placeholder' | 'config' | 'legal', kind: 'sample' | 'placeholder' | 'config', path: string, detail: string): void => {
    mustFix.push({ code, kind, path, detail });
  };

  // ---- The files of G.1 ----
  for (const path of REQUIRED_FILES) if (!disk.isFile(path)) error('REQUIRED_FILE', path, 'A file of G.1 is missing.');
  for (const folder of unique(disk.under(`${SITE}/fonts`).map((path) => path.split('/')[2] ?? ''))) {
    const licence = `${SITE}/fonts/${folder}/LICENSE`;
    if (disk.under(`${SITE}/fonts/${folder}`).some((path) => FONT_FILE.test(path)) && !disk.isFile(licence)) error('REQUIRED_FILE', licence, 'The licence of a font is missing.');
  }

  // ---- Every page ----
  const pages = disk.paths().filter((path) => path === HOME || /^public\/.+\/index\.html$/.test(path)).map((path) => readPage(path, disk.read(path)));
  const shipsPicture = disk.isFile(`${SITE}/og.jpg`);
  const titles = new Map<string, string>();
  const descriptions = new Map<string, string>();
  const homeLinks = new Set<string>();
  const inline = new Map<string, string[]>();

  for (const page of pages) {
    const { path } = page;
    const missing = new Set<string>();
    const fonts = new Set<string>();

    for (const problem of page.notClosed) error('HTML_TAG_NOT_CLOSED', path, problem);
    const ids = page.elements.map((element) => element.attrs.get('id')).filter((id): id is string => Boolean(id));
    const duplicates = unique(ids.filter((id, at) => ids.indexOf(id) !== at));
    if (duplicates.length > 0) error('DUPLICATE_ID', path, `Two elements have the same id: ${duplicates.join(', ')}`);
    const h1 = page.elements.filter((element) => element.tag === 'h1').length;
    if (h1 !== 1) error('MORE_THAN_ONE_H1', path, `${h1} h1 elements; want exactly 1`);
    // A heading more than one level below the one before it. The first is read as coming after an h1 (O.7).
    const skipped: string[] = [];
    let level = 1;
    for (const element of page.elements) {
      if (!/^h[1-6]$/.test(element.tag)) continue;
      const next = Number(element.tag.charAt(1));
      if (next > level + 1) skipped.push(`an h${next} follows an h${level}`);
      level = next;
    }
    if (skipped.length > 0) error('HEADING_SKIPPED', path, `A heading level is skipped: ${skipped.join('; ')}`);
    const dangling = unique(
      page.elements.flatMap((element) => {
        const href = element.tag === 'a' ? element.attrs.get('href') ?? '' : '';
        const anchor = href.startsWith('#') ? href.slice(1) : '';
        return anchor && !ids.includes(anchor) ? [`#${anchor}`] : [];
      }),
    );
    if (dangling.length > 0) error('DANGLING_LINK', path, `In-page links with no target: ${dangling.join(', ')}`);
    const withoutAlt = page.elements.filter((element) => element.tag === 'img' && !element.attrs.has('alt')).length;
    if (withoutAlt > 0) error('IMG_WITHOUT_ALT', path, `${withoutAlt} images without an alt attribute`);
    const labelled = new Set(page.elements.flatMap((element) => (element.tag === 'label' ? element.attrs.get('for') ?? [] : [])));
    const unlabelled = unique(
      page.elements.flatMap((element) => {
        if (!FIELD.has(element.tag) || element.attrs.get('type') === 'hidden' || element.attrs.get('aria-hidden') === 'true') return [];
        return labelled.has(element.attrs.get('id') || '?') ? [] : [element.attrs.get('id') || '?'];
      }),
    );
    if (unlabelled.length > 0) error('FIELD_WITHOUT_LABEL', path, `Form controls without a label: ${unlabelled.join(', ')}`);

    for (const element of page.elements) {
      // A script that uses import or export only runs if the page loads it as a module (the kit).
      if (element.tag === 'script' && element.attrs.has('src')) {
        const src = element.attrs.get('src') ?? '';
        if (FROM_ANOTHER_HOST.test(src)) {
          // A script from another server that the browser would run (K.1, Task 1.16).
          const type = element.attrs.get('type') ?? '';
          if (type === '' || RUNS.test(type)) error('TOOL_NOT_HELD', path, `${src} is a script from another server, and the page would run it`);
        } else if (!(element.attrs.get('type') ?? '').includes('module')) {
          const script = referredFile(disk, page, src);
          if (script && disk.isFile(script) && /^\s*(import|export)\s/m.test(disk.read(script))) error('SCRIPT_MODULE_NOT_MODULE', path, `${src} uses import or export, and the page does not load it with type="module"`);
        }
      }
      // Every file a page refers to must exist. A folder link is its index.html (K.1).
      const reference = REFERENCE[element.tag];
      const address = reference === undefined ? undefined : element.attrs.get(reference);
      const file = address ? referredFile(disk, page, address) : undefined;
      if (address && file && !disk.isFile(file)) missing.add(file);
      // A font or a stylesheet loaded from another host (the kit: from Google).
      if (element.tag === 'link' && address && FROM_ANOTHER_HOST.test(address) && (relOf(element).includes('stylesheet') || (relOf(element).includes('preload') && element.attrs.get('as') === 'font'))) {
        fonts.add(address);
      }
      if (path === HOME && element.tag === 'a' && address && file) homeLinks.add(file);
    }

    // Every file the page names must exist (the kit).
    const scan = stripComments(disk.read(path));
    if (GOOGLE_FONTS.test(scan)) fonts.add('fonts.googleapis.com or fonts.gstatic.com');
    for (const found of scan.matchAll(FILE_NAME)) {
      const target = resolve(page.folder, found[0]);
      if (!disk.isFile(target)) missing.add(target);
    }
    if (fonts.size > 0) error('FONT_NOT_HOSTED', path, `Loaded from another host, and a font and a stylesheet are hosted on the site: ${unique([...fonts]).join(', ')}`);
    for (const block of page.structuredData) {
      try {
        JSON.parse(block);
      } catch (problem) {
        error('BAD_JSON', path, `Structured data is not valid JSON: ${String(problem)}`);
      }
    }
    const notes = unique(page.text.match(NOTE) ?? []);
    if (notes.length > 0) error('LEFTOVER_NOTE', path, `Notes left in visible text: ${notes.join(', ')}`);

    // ---- The head (K.1) ----
    // A title is measured as a visitor reads it. The text of <title> is read raw, and there a quote is "&quot;": one
    // character to a reader and six on the page. The description needs no such reading: it is the value of an
    // attribute, which the reader of a page already unescapes.
    const title = unescape(page.elements.find((element) => element.tag === 'title')?.inner ?? '');
    if (!title.trim()) error('TITLE_MISSING', path, 'A page with no title');
    if (title.length > 60) error('TITLE_TOO_LONG', path, `${title.length} characters, over 60: ${title}`);
    const description = meta(page, 'name', 'description') ?? '';
    if (description.length > 160) error('DESCRIPTION_TOO_LONG', path, `${description.length} characters, over 160`);
    // No line of the right length was found for the description (K.1, Task 1.15). The client writes one.
    if (!description) mustFix.push({ code: 'description', kind: 'description', path, detail: 'No line of 70 to 160 characters was found for the description of this page. The client writes one, or the owner shortens one.' });
    if (!page.elements.some((element) => element.tag === 'link' && relOf(element).includes('canonical') && Boolean(element.attrs.get('href')))) error('CANONICAL_MISSING', path, 'A page with no canonical address');
    // The tags for link previews (K.1, Task 1.15).
    const share = ['og:title', 'og:url'].filter((tag) => meta(page, 'property', tag) === undefined);
    if (description && meta(page, 'property', 'og:description') === undefined) share.push('og:description');
    if (shipsPicture) {
      for (const [by, tag] of [['property', 'og:image'], ['property', 'og:image:width'], ['property', 'og:image:height'], ['property', 'og:image:alt'], ['name', 'twitter:card']] as const) {
        if (meta(page, by, tag) === undefined) share.push(tag);
      }
    }
    if (share.length > 0) error('SHARE_TAGS', path, `A page with no ${share.join(', ')}`);

    // ---- The hero's photo is fetched first (K.1, Task 1.15). The root of the first hero is written class="s-hero-1 ui-band-page", so the class is read by its own edges. ----
    const heroAt = page.elements.findIndex((element) => element.tag === 'section' && /\bs-hero-\d+\b/.test(element.attrs.get('class') ?? ''));
    const heroImage = heroAt === -1 ? undefined : page.elements.slice(heroAt + 1).find((element) => element.tag === 'img');
    const preloaded = page.elements.some((element) => element.tag === 'link' && relOf(element).includes('preload') && element.attrs.get('as') === 'image');
    if (heroImage && (heroImage.attrs.get('loading') === 'lazy' || heroImage.attrs.get('fetchpriority') !== 'high' || !preloaded)) {
      error('HERO_IMAGE_LAZY', path, 'The first image of the first hero is not fetched first: it is loaded late, it has no fetchpriority="high", or the head holds no preload for it');
    }
    if (title) {
      if (titles.has(title)) error('TITLE_USED', path, `The title of ${titles.get(title)} is used again: ${title}`);
      titles.set(title, path);
    }
    if (description) {
      if (descriptions.has(description)) error('DESCRIPTION_USED', path, `The description of ${descriptions.get(description)} is used again`);
      descriptions.set(description, path);
    }

    // ---- What the owner must still fix ----
    for (const element of page.elements) {
      if (element.attrs.has('data-blank')) {
        // A detail only the client can supply, in a legal page: code `legal`, kind `legal`, and the blank's name as the
        // detail (K.1, Task 1.15).
        if (path !== HOME) mustFix.push({ code: 'legal', kind: 'legal', path, detail: element.attrs.get('data-blank') ?? '' });
      } else if (element.attrs.has('data-sample')) fix('sample', 'sample', path, `Still example wording: ${wordsOf(element.inner).slice(0, 70)}`);
    }

    for (const file of unique([...missing])) error('MISSING_FILE', path, `${file} is referred to, and the file is not there`);
    inline.set(path, page.inlineScripts);
  }

  // ---- The stylesheets and the page's scripts: the files they name, and the fonts they load (the kit) ----
  for (const path of disk.under(SITE).filter((one) => /\.(?:css|js|mjs)$/.test(one))) {
    const scan = stripComments(disk.read(path));
    const missing = new Set<string>();
    for (const found of scan.matchAll(FILE_NAME)) {
      const target = resolve(folderOf(path), found[0]);
      if (!disk.isFile(target)) missing.add(target);
    }
    for (const file of unique([...missing])) error('MISSING_FILE', path, `${file} is named, and the file is not there`);
    const fonts = new Set<string>();
    if (GOOGLE_FONTS.test(scan)) fonts.add('fonts.googleapis.com or fonts.gstatic.com');
    for (const found of scan.matchAll(/@import\s+(?:url\(\s*)?["']?([^"'\s);]+)|url\(\s*["']?([^"'\s)]+)/g)) {
      const address = found[1] ?? found[2] ?? '';
      if (FROM_ANOTHER_HOST.test(address) && /\.(?:css|woff2?|ttf|otf)(?:[?#].*)?$/i.test(address)) fonts.add(address);
    }
    if (fonts.size > 0) error('FONT_NOT_HOSTED', path, `Loaded from another host, and a font and a stylesheet are hosted on the site: ${unique([...fonts]).join(', ')}`);
  }

  // ---- The legal pages (K.1). One is expected when one is there, or the home page links to one. ----
  if (LEGAL_PAGES.some((slug) => disk.isFile(`${SITE}/${slug}/index.html`) || homeLinks.has(`${SITE}/${slug}/index.html`))) {
    for (const slug of LEGAL_PAGES) {
      const page = `${SITE}/${slug}/index.html`;
      if (!disk.isFile(page)) error('LEGAL_PAGE_MISSING', page, 'A legal page is expected, and it is missing');
      if (!homeLinks.has(page)) error('LEGAL_PAGE_MISSING', HOME, `The home page does not link to ${slug}/`);
    }
  }

  // ---- The sitemap (K.1): every page is listed once, and every address has a page. ----
  const listed = new Set((disk.read(`${SITE}/sitemap.xml`).match(/<loc>([^<]*)<\/loc>/g) ?? []).map((loc) => pageOf(loc.slice(5, -6))));
  for (const page of pages) {
    const address = page.path === HOME ? '/' : `/${page.path.slice(SITE.length + 1, -'index.html'.length)}`;
    if (!listed.has(address)) error('PAGE_NOT_LISTED', page.path, `The sitemap leaves out ${address}`);
  }
  for (const address of listed) {
    if (!disk.isFile(address === '/' ? HOME : `${SITE}${address}index.html`)) error('PAGE_NOT_LISTED', `${SITE}/sitemap.xml`, `${address} has no page`);
  }

  // ---- A file under public/ that nothing refers to (#160's row of K.1). ----
  // Referred to is: a page, a stylesheet or a script of the download names the file. Left out are `_headers`,
  // `robots.txt`, `sitemap.xml`, `favicon.svg`, the pages, and the licence beside a font, which G.1 ships and no
  // page names.
  const namedBy = disk.paths().filter((one) => /\.(?:html|css|js|mjs)$/.test(one)).map((one) => stripComments(disk.read(one)));
  // A path from the root of the project, for each name from `public/`.
  const unused = disk
    .under(SITE)
    .map((one) => one.slice(SITE.length + 1))
    .filter((name) => !/^_headers$|^robots\.txt$|^sitemap\.xml$|^favicon\.svg$/.test(name) && !/(?:^|\/)index\.html$/.test(name))
    .filter((name) => !(/^fonts\/[^/]+\/LICENSE$/.test(name) && disk.under(`${SITE}/${name.slice(0, name.lastIndexOf('/'))}`).some((one) => FONT_FILE.test(one))))
    .filter((name) => !namedBy.some((text) => namesFile(text, name)));
  if (unused.length > 0) error('UNUSED_FILE', SITE, `Files under public/ that no page, stylesheet or script of the download names: ${unused.join(', ')}`);

  // ---- A blank left in a text file (the kit) ----
  for (const path of disk.paths()) {
    if (!TEXT_FILE.test(path) || path.split('/').some((part) => SKIP_FOLDERS.has(part))) continue;
    const blanks = unique((disk.read(path).match(BLANK) ?? []).map((blank) => blank.slice(2, -2)));
    if (blanks.length > 0) error('LEFTOVER_BLANK', path, `Blanks still to fill in: ${blanks.join(', ')}`);
  }

  // ---- Placeholder photos (K.1): by name, and the kit's own by their bytes (the kit) ----
  for (const path of disk.under(`${SITE}/images`)) {
    const name = path.slice(`${SITE}/images/`.length);
    const data = disk.bytes(path);
    const greys = KIT_PLACEHOLDERS[name];
    if (name.startsWith('placeholder-')) fix('placeholder', 'placeholder', path, 'Replace it with a real photo of the same size, keeping the file name');
    if (greys && data && createHash('sha1').update(data).digest('hex') === greys) fix('placeholder', 'placeholder', path, "It is still the kit's grey placeholder photo");
  }

  // ---- The hash in _headers is the hash of each page's one inline script (K.1) ----
  const allowed = new Set((disk.read(`${SITE}/_headers`).match(/'sha256-([A-Za-z0-9+/=]+)'/g) ?? []).map((hash) => hash.slice(8, -1)));
  for (const [path, scripts] of inline) {
    const hashes = new Set(scripts.map((script) => createHash('sha256').update(script).digest('base64')));
    if (scripts.length !== 1 || hashes.size !== allowed.size || ![...hashes].every((hash) => allowed.has(hash))) error('CSP_HASH', `${SITE}/_headers`, `The hash in _headers is not the hash of the one inline script of ${path}`);
  }

  // ---- The Worker's settings (the kit) and its name (K.1) ----
  const config = wranglerConfig(disk.read('wrangler.jsonc'));
  if (config === null) error('BAD_JSON', 'wrangler.jsonc', 'wrangler.jsonc is not valid JSON once its comments are removed');
  else {
    const worker = typeof config['name'] === 'string' ? config['name'] : '';
    if (!worker || worker.length > 63 || !/^[a-zA-Z0-9-]+$/.test(worker)) error('BAD_WORKER_NAME', 'wrangler.jsonc', `"name": "${worker}" is empty, over 63 characters, or not letters, digits and dashes`);
    const main = typeof config['main'] === 'string' ? config['main'] : '';
    const mainFile = main ? resolve('', main) : 'src/index.js';
    if (!main || !disk.isFile(mainFile)) error('REQUIRED_FILE', mainFile, `"main" in wrangler.jsonc names no file that is there: ${main || '(not set)'}`);
    const assets = typeof config['assets'] === 'object' && config['assets'] !== null ? (config['assets'] as Record<string, unknown>)['directory'] : undefined;
    const directory = typeof assets === 'string' ? assets : '';
    if (!directory || !disk.isFile(`${resolve('', directory)}/index.html`)) error('REQUIRED_FILE', directory ? `${resolve('', directory)}/index.html` : `${SITE}/index.html`, `"assets.directory" in wrangler.jsonc names no folder that holds index.html: ${directory || '(not set)'}`);
  }
  if (disk.isFile('functions') || disk.isFolder('functions')) error('FUNCTIONS_FOLDER', 'functions', "An old Pages 'functions' folder is still there");

  // ---- Every file the Worker's code imports is there (the kit) ----
  for (const path of disk.under('src').filter((one) => one.endsWith('.js'))) {
    const gone = unique((disk.read(path).match(/\bfrom\s+["'](\.[^"']+)["']/g) ?? []).map((found) => /["'](\.[^"']+)["']/.exec(found)![1]!).filter((specifier) => !disk.isFile(resolve(folderOf(path), specifier))));
    if (gone.length > 0) error('MISSING_IMPORT', path, `Files imported that are not there: ${gone.join(', ')}`);
  }

  // ---- What the owner must still fix in the settings (K.1, read as check-site.mjs reads them: K.2) ----
  const configLines = linesOf(disk.read('site.config.js'));
  configLines.forEach((line, index) => {
    if (isMarker(line)) fix('config', 'config', `site.config.js:${index + 1}`, `A business detail that is not set: ${line.trim()}`);
  });
  let addressFound = false;
  configLines.forEach((line, index) => {
    if (!/^\s*email:\s*/.test(line)) return;
    addressFound = true;
    // The value stands between two quotes of a kind. After it come a comma or not, and a // comment or not.
    const value = /^\s*email:\s*(["'])(.*?)\1\s*,?\s*(?:\/\/.*)?$/.exec(line);
    if (value !== null && value[2] === '') {
      // Not set. Its SAMPLE marker is on the line above it when it is there: then the marker lists it, and not this.
      if (index === 0 || !isMarker(configLines[index - 1] ?? '')) fix('config', 'config', `site.config.js:${index + 1}`, `A business detail that is not set: ${line.trim()}`);
    } else if (value === null || !ADDRESS.test(value[2] ?? '')) {
      fix('config', 'config', `site.config.js:${index + 1}`, `An email address that is not an address: ${line.trim()}`);
    }
  });
  if (!addressFound) fix('config', 'config', 'site.config.js', 'A business detail that is not set: email: no line for the address enquiries are sent to');
  linesOf(disk.read('src/emails.js')).forEach((line, index) => {
    if (isMarker(line)) fix('sample', 'sample', `src/emails.js:${index + 1}`, `Email wording that is still an example: ${line.trim()}`);
  });

  return { errors, mustFix };
}
