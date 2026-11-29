import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import postcss from 'postcss';
import worker from '../../src/server/index';
import { WORDS } from '../../src/builder/marks';
import { LAYOUTS, layoutCss } from '../../src/site/contract/catalog';
import type { Marks, RenderContext } from '../../src/site/contract/section';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { renderSection } from '../../src/site/generator/render';
import type { Content, ContentOf, PhotoRef } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, SITE_RULES } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';
import { projectInput, TEST_WEBP } from '../fixtures/input';
import { textOf, writeProject } from '../helpers/project';
import { api, closeTheNetwork, localEnv, mutated } from './server-local';
import { blocks, edited, prose, readPlan, section, type Plan } from './plan-read';

/**
 * Issue #303. Two layouts waited for a photo the content format could not carry: contact-7 ("Photo backdrop") and
 * footer-9 ("Photo strip"). The format now holds `photo` on a contact section and on a footer section, an optional
 * name for each, as the six of issue #217 are for theirs.
 *
 * Read here, each with a fault it must report:
 *
 * - **The plan and the code change together.** The blocks of Appendix B that give the format and its rules are the
 *   files, line for line.
 * - **The rules.** Each section has one photo rule that asks for nothing, and it names the one layout that draws it.
 * - **The validation.** A blank is nothing; a value of the wrong kind is reported where it stands; the fixture fills
 *   the name at every size but the smallest.
 * - **The layouts.** Each draws the photo where the field is there; where it is not, the plan's grey placeholder
 *   stands in the slot, marked in the builder as "Photo: add yours", as hero-1, about-1 and cta-4 do. The other nine
 *   layouts of each section draw no image, with the field there or not.
 * - **A download.** With no photo it carries the grey files, names them in HANDOFF.md, and check-site.mjs lists them.
 * - **The server.** A wording that holds the two names is stored as it was sent; any other name, beside them or inside
 *   a photo, and a photo where no rule holds one, is refused and nothing is stored.
 */

const NETWORK = closeTheNetwork();
afterEach(() => expect(NETWORK.attempts).toEqual([]));
afterAll(() => vi.unstubAllGlobals());

const ctx: RenderContext = {
  mode: 'export',
  href: (target) => target,
  photoSrc: (id, shape, width) => `${id}-${shape}-${width}.webp`,
  placeholderSrc: (shape, width) => `placeholder-${shape}-${width}.webp`,
};
/** What the builder gives the renderer for what is empty (issue #235): the words of a photo slot, and no marked wording. */
const MARKS: Marks = { photo: WORDS.photo, wording: { site: { businessName: '' }, sections: {} } };

const SIZES = ['default', 'long', 'min', 'many', 'special'] as const;
type Size = (typeof SIZES)[number];
const designOf = (...sections: [SectionType, number][]): Design => ({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: sections.map(([type, layout]) => ({ id: type, type, layout })) });
const wording = <T extends SectionType>(content: Content, type: T): ContentOf<T> => content.sections[type] as ContentOf<T>;
/** A photo the client chose, as the form writes one, with the point that stays in frame. */
const PHOTO: PhotoRef = { photoId: 'a-chosen-photo', alt: 'The workshop', focus: { x: 30, y: 40 } };
/** The two layouts, and the one rule each waited for. */
const LAYOUTS_OF: [SectionType, number][] = [['contact', 7], ['footer', 9]];

/** A page of one layout with the wording of a size, as a download writes it, or as the builder shows what is empty. */
const pageOf = (type: SectionType, layout: number, size: Size = 'default', look: 'download' | 'builder' = 'download', set: (content: Content) => void = () => undefined): string => {
  const design = designOf([type, layout]);
  const content = buildFixtureContent(design, size);
  set(content);
  return renderSection({ design, content, mode: look === 'builder' ? 'preview' : 'export', ctx: look === 'builder' ? { ...ctx, marks: MARKS } : ctx }, design.sections[0]!);
};
/** The tag of the image of a layout's photo slot on a page, or nothing where it draws none. */
const imageOf = (html: string, key: string): string | undefined => new RegExp(`<img\\b[^>]*class="ui-photo s-${key}-photo"[^>]*>`).exec(html)?.[0];
/** The value of an attribute of a tag: "" for one a renderer writes bare, as the empty `alt` of a placeholder, and nothing where the attribute is not there. */
const attribute = (tag: string, name: string): string | undefined => {
  const found = new RegExp(`\\s${name}(?![\\w-])(?:="([^"]*)")?(?=[\\s/>]|$)`).exec(tag);
  return found ? (found[1] ?? '') : undefined;
};
/** Whether the builder has wrapped a layout's slot in its quiet slot, with the words of a photo left empty. */
const quiet = (html: string, key: string): boolean =>
  html.includes(`<span class="ui-photo s-${key}-photo ui-photo-placeholder" data-ph-word="${WORDS.photo}" role="img" aria-label="${WORDS.photo}"><img class="ui-photo s-${key}-photo"`);
/** How many times a page opens a tag. */
const opened = (html: string, tag: string): number => (html.match(new RegExp(`<${tag}[ >]`, 'g')) ?? []).length;

// ---------- The plan and the code ----------

const ROOT = process.cwd();
const PLAN = readPlan();
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;

/** The blocks of Appendix B that are files of the format, each under its heading, with the one line of it a known-bad copy changes. */
const BLOCKS: { heading: RegExp; path: string; line: string }[] = [
  { heading: /^### B\.1 /, path: 'src/site/spec/content.ts', line: '  /** The photograph behind the form (contact-7). Left out or blank: the builder marks the slot and a download carries the grey placeholder. */' },
  { heading: /^### B\.2 /, path: 'src/site/spec/schema.ts', line: "      f('photo', 'fact', 'photo', 'Photo', { layouts: [7] })," },
];

/** The first block of TypeScript under a heading of the plan: each of these sections opens with the file it gives. */
function asThePlanGives(plan: Plan, heading: RegExp, path: string): string {
  const found = blocks(section(plan, heading)).filter((one) => one.lang === 'ts').slice(0, 1);
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} such blocks under ${heading} for ${path}, and this reads one.`);
  return text(found[0]!.body);
}

/** What is wrong with the blocks of the format in a plan: each block that is not its file, and why. Nothing wrong gives an empty list. */
function wrongBlocks(plan: Plan): string[] {
  return BLOCKS.flatMap(({ heading, path }) => {
    let given: string;
    try {
      given = asThePlanGives(plan, heading, path);
    } catch (error) {
      return [`${path}: ${(error as Error).message}`];
    }
    return given === file(path) ? [] : [`${path} is not the block of the plan that gives it, line for line.`];
  });
}

describe('the plan and the code change together', () => {
  it('the blocks of Appendix B that give the format and its rules are the files', () => {
    expect(wrongBlocks(PLAN)).toEqual([]);
    // So that this does not pass by reading nothing: two blocks, of the two headings of the format.
    expect(BLOCKS.map((one) => String(one.heading))).toEqual([String(/^### B\.1 /), String(/^### B\.2 /)]);
  });

  it('report a block that differs from its file, and only that one', () => {
    for (const { path, line } of BLOCKS) {
      // The line is on one line of the plan only, or the fault could land somewhere else.
      expect(PLAN.filter((one) => one.includes(line)), path).toHaveLength(1);
      // One character at the end of the line: a change no reading but this one can see.
      const copy = edited(PLAN, [{ from: line, to: (found) => `${found} ` }]);
      expect(copy, path).not.toEqual(PLAN);
      expect(wrongBlocks(copy), path).toEqual([`${path} is not the block of the plan that gives it, line for line.`]);
    }
  });

  it('B.1 and B.2 say what the name is, which layout draws it, and what a blank means', () => {
    const said = [...prose(section(PLAN, /^### B\.1 /)), ...prose(section(PLAN, /^### B\.2 /))].map(({ text: line }) => line).join('\n');
    for (const word of ['issue #303', '`photo`', 'contact-7', 'footer-9', '`layouts`', 'placeholder']) expect(said, word).toContain(word);
  });
});

// ---------- The rules ----------

const ruleOf = (type: SectionType, path: string) => SECTION_RULES[type].fields.find((one) => one.path === path);

describe('the rules of the two names', () => {
  it('each section has one photo rule: a fact that asks for nothing, and the one layout that draws it', () => {
    for (const [type, layout] of LAYOUTS_OF) {
      const photos = SECTION_RULES[type].fields.filter((one) => one.type === 'photo');
      expect(photos.map((one) => one.path), type).toEqual(['photo']);
      expect(ruleOf(type, 'photo'), type).toMatchObject({ kind: 'fact', type: 'photo', label: 'Photo', layouts: [layout] });
      expect(ruleOf(type, 'photo')?.required, type).not.toBe(true);
      expect('example' in ruleOf(type, 'photo')!, type).toBe(false);
    }
    // No other rule names layouts, and no other section gained or lost a photo rule: the photo rules of the thirteen others.
    const every = Object.entries(SECTION_RULES).flatMap(([type, one]) => one.fields.filter((rule) => rule.type === 'photo').map((rule) => `${type}:${rule.path}`));
    expect(every).toEqual([
      'hero:photo', 'trust:logos.*', 'offers:items.*.photo', 'about:photo', 'about:team.*.photo', 'process:steps.*.photo', 'gallery:photos.*', 'location:photo', 'cta:photo', 'contact:photo', 'footer:photo',
    ]);
    expect(Object.values(SECTION_RULES).flatMap((one) => one.fields).filter((rule) => rule.layouts !== undefined).map((rule) => rule.layouts)).toEqual([[7], [9]]);
    expect(Object.values(SECTION_RULES).flatMap((one) => one.fields).filter((rule) => rule.layouts !== undefined).every((rule) => rule.type === 'photo')).toBe(true);
    // The business holds none of it.
    expect(SITE_RULES.some((rule) => rule.layouts !== undefined || rule.path === 'photo')).toBe(false);
  });

  it('the reading reports a rule that asks for a value, one that gives an example, and one that names no layout', () => {
    const isTheRule = (rule: { kind: string; type: string; required?: boolean; example?: string; layouts?: number[] } | undefined): boolean =>
      Boolean(rule) && rule!.kind === 'fact' && rule!.type === 'photo' && rule!.required !== true && rule!.example === undefined && Array.isArray(rule!.layouts) && rule!.layouts.length === 1;
    const rule = ruleOf('contact', 'photo');
    expect(isTheRule(rule)).toBe(true);
    expect(isTheRule({ ...rule!, required: true })).toBe(false);
    expect(isTheRule({ ...rule!, example: 'A photo' })).toBe(false);
    expect(isTheRule({ ...rule!, layouts: undefined })).toBe(false);
    expect(isTheRule(undefined)).toBe(false);
  });
});

// ---------- The validation ----------

/** The design of every reading below: the header, a section whose rules hold no photo, the two layouts, and the footer last. */
const design = (): Design => designOf(['header', 1], ['faq', 1], ['contact', 7], ['footer', 9]);
/** The paths of what the wording's own check reports. */
const reported = (content: Content, page: Design = design()): string[] => validateContent(content, page).map((issue) => `${issue.sectionId}:${issue.path} ${issue.code}`);

describe('the validation of the two names', () => {
  it('fills the fixture at every size but the smallest, and nothing it builds is wrong', () => {
    for (const size of SIZES) {
      const content = buildFixtureContent(design(), size);
      expect(reported(content), size).toEqual([]);
      for (const [type] of LAYOUTS_OF) expect(wording(content, type).photo, `${type} at ${size}`).toEqual(size === 'min' ? undefined : { photoId: 'p-photo-0', alt: 'A test photo for photo' });
    }
    const ofEveryType = designOf(...(['header', 'hero', 'trust', 'offers', 'about', 'process', 'features', 'gallery', 'pricing', 'reviews', 'location', 'faq', 'cta', 'contact', 'footer'] as SectionType[]).map((type) => [type, 1] as [SectionType, number]));
    for (const size of SIZES) expect(validateContent(buildFixtureContent(ofEveryType, size), ofEveryType), size).toEqual([]);
  });

  it('reports nothing where each is blank, on the smallest wording and on the wording that holds both', () => {
    expect(reported(buildFixtureContent(design(), 'min'))).toEqual([]);
    const content = buildFixtureContent(design(), 'min');
    for (const [type] of LAYOUTS_OF) wording(content, type).photo = PHOTO;
    expect(reported(content)).toEqual([]);
  });

  it('asks for the description of a photo that has none, and refuses a value that is not a photo, where it stands', () => {
    const content = buildFixtureContent(design(), 'min');
    wording(content, 'contact').photo = { photoId: 'a-chosen-photo', alt: '' };
    wording(content, 'footer').photo = { photoId: '  ', alt: 'The strip' };
    expect(reported(content)).toEqual(['contact:photo REQUIRED', 'footer:photo REQUIRED']);
    expect(validateContent(content, design()).map((one) => one.message)).toEqual(['Photo needs a description for people who cannot see it.', 'Photo is needed.']);
    const wrong = JSON.parse(JSON.stringify(content)) as Content;
    for (const [type, value] of [['contact', 'shop.jpg'], ['footer', ['a-strip.jpg']]] as const) (wording(wrong, type) as unknown as Record<string, unknown>).photo = value;
    expect(reported(wrong)).toEqual(['contact:photo BAD_FORMAT', 'footer:photo BAD_FORMAT']);
    expect(validateContent(wrong, design()).map((one) => one.message)).toEqual(['Photo is a photo.', 'Photo is a photo.']);
  });
});

// ---------- The layouts ----------

/** The declarations of the rule of a stylesheet whose selector is `selector` exactly. */
function ruleOf_(css: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  postcss.parse(css).walkRules((rule) => {
    if (rule.selectors.includes(selector)) for (const node of rule.nodes) if (node.type === 'decl') out[node.prop] = node.value.trim();
  });
  return out;
}
const cssOf = (key: string): string => layoutCss(LAYOUTS.get(key)!.meta.type, LAYOUTS.get(key)!.meta.layout);

describe('contact-7 and footer-9 take the field where it is there, and the grey placeholder where it is not', () => {
  it('contact-7 draws the photo from edge to edge, under its veil and before the card', () => {
    for (const size of ['default', 'min'] as const) {
      const page = pageOf('contact', 7, size, 'download', (content) => void (wording(content, 'contact').photo = PHOTO));
      const image = imageOf(page, 'contact-7')!;
      expect(image, size).toBeDefined();
      expect(attribute(image, 'src'), size).toBe('a-chosen-photo-wide-1920.webp');
      expect(attribute(image, 'srcset'), size).toBe('a-chosen-photo-wide-960.webp 960w, a-chosen-photo-wide-1440.webp 1440w, a-chosen-photo-wide-1920.webp 1920w');
      expect(attribute(image, 'alt'), size).toBe(PHOTO.alt);
      // As a browser writes a style: each declaration ends in a semicolon.
      expect(attribute(image, 'style'), size).toBe('object-position:30% 40%;');
      expect(opened(page, 'img'), size).toBe(1);
      expect(page.indexOf('s-contact-7-photo'), size).toBeLessThan(page.indexOf('class="s-contact-7-veil"'));
      expect(page.indexOf('class="s-contact-7-veil"'), size).toBeLessThan(page.indexOf('ui-card s-contact-7-card'));
    }
  });

  it('footer-9 draws the photo as a strip from edge to edge, before everything the footer holds', () => {
    for (const size of ['default', 'min'] as const) {
      const page = pageOf('footer', 9, size, 'download', (content) => void (wording(content, 'footer').photo = PHOTO));
      const image = imageOf(page, 'footer-9')!;
      expect(image, size).toBeDefined();
      expect(attribute(image, 'src'), size).toBe('a-chosen-photo-wide-1920.webp');
      expect(attribute(image, 'alt'), size).toBe(PHOTO.alt);
      expect(attribute(image, 'style'), size).toBe('object-position:30% 40%;');
      expect(page, size).toMatch(/^<footer[^>]*><img class="ui-photo s-footer-9-photo"/);
      expect(opened(page, 'img'), size).toBe(1);
    }
  });

  it('with no photo, each stands the plan’s grey placeholder in the same place, with no description and no point in frame', () => {
    for (const size of SIZES) {
      const backdrop = pageOf('contact', 7, size, 'download', (content) => {
        delete (wording(content, 'contact') as unknown as Record<string, unknown>).photo;
      });
      const image = imageOf(backdrop, 'contact-7')!;
      expect(image, `contact-7 at ${size}`).toBeDefined();
      expect(attribute(image, 'src'), `contact-7 at ${size}`).toBe('placeholder-wide-1920.webp');
      expect(attribute(image, 'srcset'), `contact-7 at ${size}`).toBeUndefined();
      expect(attribute(image, 'alt'), `contact-7 at ${size}`).toBe('');
      expect(attribute(image, 'style'), `contact-7 at ${size}`).toBeUndefined();
      expect(backdrop.indexOf('s-contact-7-photo'), `contact-7 at ${size}`).toBeLessThan(backdrop.indexOf('class="s-contact-7-veil"'));
      expect(backdrop.indexOf('class="s-contact-7-veil"'), `contact-7 at ${size}`).toBeLessThan(backdrop.indexOf('ui-card s-contact-7-card'));
      expect(opened(backdrop, 'img'), `contact-7 at ${size}`).toBe(1);
      // So that this does not pass by reading a wording that never held a photo: the fixture's does, at every size but the least.
      if (size !== 'min') expect(wording(buildFixtureContent(designOf(['contact', 7]), size), 'contact').photo, size).toBeDefined();
      const strip = pageOf('footer', 9, size, 'download', (content) => {
        delete (wording(content, 'footer') as unknown as Record<string, unknown>).photo;
      });
      expect(strip, `footer-9 at ${size}`).toMatch(/^<footer[^>]*><img class="ui-photo s-footer-9-photo" src="placeholder-wide-1920\.webp"/);
      expect(attribute(imageOf(strip, 'footer-9')!, 'alt'), `footer-9 at ${size}`).toBe('');
      expect(opened(strip, 'img'), `footer-9 at ${size}`).toBe(1);
    }
  });

  it('in the builder an empty slot is the quiet slot, marked "Photo: add yours"; a photo of the client is drawn as it is', () => {
    for (const [type, layout] of LAYOUTS_OF) {
      const key = `${type}-${layout}`;
      const empty = pageOf(type, layout, 'min', 'builder');
      expect(quiet(empty, key), key).toBe(true);
      expect(empty, key).toContain(`aria-label="${WORDS.photo}"><img class="ui-photo s-${key}-photo" src="placeholder-wide-1920.webp"`);
      expect(opened(empty, 'img'), key).toBe(1);
      const filled = pageOf(type, layout, 'min', 'builder', (content) => void (wording(content, type).photo = PHOTO));
      expect(filled.includes('ui-photo-placeholder'), key).toBe(false);
      expect(filled.includes(WORDS.photo), key).toBe(false);
      expect(attribute(imageOf(filled, key)!, 'src'), key).toBe('a-chosen-photo-wide-1920.webp');
    }
    // A download is never written with the quiet slot or with its words.
    for (const [type, layout] of LAYOUTS_OF) {
      const page = pageOf(type, layout, 'min');
      expect(page.includes('ui-photo-placeholder'), `${type}-${layout}`).toBe(false);
      expect(page.includes(WORDS.photo), `${type}-${layout}`).toBe(false);
      expect(page.includes('role="img"'), `${type}-${layout}`).toBe(false);
    }
  });

  it('the stylesheet of contact-7 keeps its quiet slot behind the card, stands its line at the top, and takes the veil away from an empty slot', () => {
    const css = cssOf('contact-7');
    // The builder's rule for the quiet slot stands after this stylesheet and places it in the flow: this one outranks it.
    expect(ruleOf_(css, '.s-contact-7 .s-contact-7-photo.ui-photo-placeholder')).toEqual({ position: 'absolute' });
    // The card would cover the line in the middle of the slot.
    expect(ruleOf_(css, '.s-contact-7-photo.ui-photo-placeholder::after')).toEqual({ 'place-items': 'start center', 'padding-block': 'var(--space-gap)' });
    // No veil over an empty slot, so its line and its words read. The veil is the next element after the photo.
    expect(ruleOf_(css, '.s-contact-7-photo.ui-photo-placeholder + .s-contact-7-veil')).toEqual({ display: 'none' });
    expect(ruleOf_(css, '.s-contact-7-veil')).toMatchObject({ position: 'absolute', 'background': 'var(--scrim-50)' });
    // The reading says a stylesheet that lacks each rule.
    for (const selector of ['.s-contact-7 .s-contact-7-photo.ui-photo-placeholder', '.s-contact-7-photo.ui-photo-placeholder::after', '.s-contact-7-photo.ui-photo-placeholder + .s-contact-7-veil']) {
      const without = css.split('\n').filter((line) => !line.startsWith(`${selector} `)).join('\n');
      expect(without, selector).not.toBe(css);
      expect(ruleOf_(without, selector), selector).toEqual({});
    }
    // The strip of footer-9 is a block in the flow: the quiet slot fits it as it fits any other, so its stylesheet names it nowhere.
    expect(cssOf('footer-9').includes('ui-photo-placeholder')).toBe(false);
  });

  it('the other nine layouts of the contact and the other nine of the footer draw no photo slot and no placeholder, and draw the same page with a photo in the wording as without', () => {
    for (const [type, layout] of LAYOUTS_OF) {
      for (const other of Array.from({ length: 10 }, (_, at) => at + 1).filter((at) => at !== layout)) {
        const key = `${type}-${other}`;
        for (const size of SIZES) {
          const page = pageOf(type, other, size);
          expect(imageOf(page, key), `${key} at ${size}`).toBeUndefined();
          expect(page.includes('placeholder-'), `${key} at ${size}`).toBe(false);
          // A logo is an image too (footer-2): what is held to is the slot of the layout, and the grey photo.
          expect(page.includes('s-' + key + '-photo'), `${key} at ${size}`).toBe(false);
        }
        // A photo the wording holds for a layout that draws none changes nothing on the page.
        const kept = pageOf(type, other, 'min', 'download', (content) => void (wording(content, type).photo = PHOTO));
        expect(kept, key).toBe(pageOf(type, other, 'min'));
      }
    }
  });
});

// ---------- A download ----------

/** A download of the example page with contact-7 and footer-9, with a photo in each slot or with none. */
async function downloadOf(withPhoto: boolean): Promise<ProjectFile[]> {
  const page: Design = { v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: (['header', 'hero', 'faq', 'contact', 'footer'] as SectionType[]).map((type) => ({ id: type, type, layout: type === 'contact' ? 7 : type === 'footer' ? 9 : 1 })) };
  const content = buildFixtureContent(page, 'default');
  if (!withPhoto) for (const type of ['contact', 'footer'] as const) delete (wording(content, type) as unknown as Record<string, unknown>).photo;
  const base = projectInput();
  // The fixture names the hero's photo in both slots (B.5): a rendition of it at the wide shape, as a download of a finished design holds.
  const renditions = withPhoto ? [...base.renditions, ...[960, 1440, 1920].map((width) => ({ photoId: 'p-photo-0', shapeId: 'wide', width, data: TEST_WEBP }))] : base.renditions;
  return generateProject({ ...base, design: page, content, examples: buildFixtureContent(page, 'default'), renditions });
}
const pathsOf = (files: ProjectFile[]): string[] => files.map((one) => one.path).sort();
const textIn = (files: ProjectFile[], path: string): string => textOf(files.find((one) => one.path === path)!.data);
/** The grey photo a download names for the wide shape: a placeholder names one file, the widest, and needs no candidates. */
const WIDE = ['public/images/placeholder-wide-1920.webp'];
/** What check-site.mjs prints on a download written to a folder of its own, and how it ends. */
function checked(files: ProjectFile[]): { printed: string; status: number | null } {
  const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-303-')), files);
  try {
    const run = spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
    return { printed: `${run.stdout}${run.stderr}`, status: run.status };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('a download of a design with contact-7 and footer-9', () => {
  it('with no photo carries the plan’s grey placeholder in each slot, names it in HANDOFF.md, and check-site.mjs does not pass', async () => {
    const files = await downloadOf(false);
    for (const path of WIDE) expect(pathsOf(files), path).toContain(path);
    const home = textIn(files, 'public/index.html');
    for (const key of ['contact-7', 'footer-9']) expect(home, key).toContain(`<img class="ui-photo s-${key}-photo" src="images/placeholder-wide-1920.webp"`);
    expect(home.split('images/placeholder-wide-1920.webp')).toHaveLength(3);
    const handoff = textIn(files, 'HANDOFF.md');
    expect(handoff).toContain('A grey placeholder photo: public/images/placeholder-wide-1920.webp');
    // Named once: the slot of the contact and the slot of the footer share the one file.
    expect(handoff.split('A grey placeholder photo: public/images/placeholder-wide-').length - 1).toBe(WIDE.length);
    // The quiet slot of the builder is nowhere in it.
    expect(home.includes('ui-photo-placeholder')).toBe(false);
    expect(home.includes(WORDS.photo)).toBe(false);
    const check = checked(files);
    expect(check.status).not.toBe(0);
    expect(check.printed).toMatch(/a placeholder photo/);
    expect(check.printed).toMatch(/a placeholder photo\n\s+\S*placeholder-wide-1920\.webp/);
    expect(check.printed).not.toContain('OK. Nothing is left to fix before launch.');
  });

  it('with a photo in each slot writes the client’s photo there, and no placeholder for either', async () => {
    const files = await downloadOf(true);
    for (const width of [960, 1440, 1920]) expect(pathsOf(files), String(width)).toContain(`public/images/p-photo-0-wide-${width}.webp`);
    expect(pathsOf(files).filter((path) => path.includes('placeholder-'))).toEqual([]);
    const home = textIn(files, 'public/index.html');
    for (const key of ['contact-7', 'footer-9']) expect(home, key).toContain(`<img class="ui-photo s-${key}-photo" src="images/p-photo-0-wide-1920.webp"`);
    expect(textIn(files, 'HANDOFF.md')).not.toContain('grey placeholder photo');
    const check = checked(files);
    expect(check.printed).not.toContain('a placeholder photo');
  });
});

// ---------- The server ----------

type Sent = { turnstileToken?: string; design: unknown; content: unknown; [name: string]: unknown };
/** A key of its own for a request, so that no test is refused by the minute of another. */
const key = (): Record<string, string> => ({ 'x-test-rate-key': randomBytes(8).toString('hex') });
const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
/** The design of the server readings: the header, the two layouts and a section whose rules hold no photo. */
const page = (): Design => design();
/** The smallest wording, with a photo on both sections. */
const withBoth = (): Content => {
  const content = buildFixtureContent(page(), 'min');
  for (const [type] of LAYOUTS_OF) wording(content, type).photo = { ...PHOTO, photoId: `p-${type}-photo` };
  return content;
};
const body = (content: Content): Sent => ({ turnstileToken: DUMMY, design: page(), content: JSON.parse(JSON.stringify(content)) });
type Sections = Record<string, Record<string, unknown>>;
/** A copy of the wording that holds both photos, as the server reads it. */
const copyOf = (): { site: Record<string, unknown>; sections: Sections } => JSON.parse(JSON.stringify(withBoth())) as { site: Record<string, unknown>; sections: Sections };

describe('the server stores a photo on both sections, and refuses every other name', () => {
  it('stores a wording that holds both on POST, and gives it back as it was sent', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const sent = withBoth();
    const res = await request.post('/api/designs', { data: body(sent), headers: key() });
    expect(res.status(), await res.text()).toBe(201);
    const { token } = (await res.json()) as { token: string };
    const state = (await (await request.get(`/api/designs/${token}`)).json()) as { current: { content: unknown } };
    expect(state.current.content).toEqual(JSON.parse(JSON.stringify(sent)));
  });

  it('stores a wording that holds both on PUT, as the wording of the design', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: body(buildFixtureContent(page(), 'min')), headers: key() })).json()) as { token: string };
    const sent = withBoth();
    const saved = await request.put(`/api/designs/${token}`, { data: body(sent), headers: key() });
    expect(saved.status(), await saved.text()).toBe(200);
    const stored = (store.sqlite.prepare('SELECT content_json FROM versions').get() as { content_json: string }).content_json;
    expect(JSON.parse(stored)).toEqual(JSON.parse(JSON.stringify(sent)));
  });

  it("refuses a name the format does not hold, beside the photo and inside it, and a photo where no rule holds one, and stores nothing", async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: body(withBoth()), headers: key() })).json()) as { token: string };
    const before = (store.sqlite.prepare('SELECT content_json FROM versions').get() as { content_json: string }).content_json;
    type Plant = (sections: Sections) => void;
    const padding = 'x'.repeat(200_000);
    /** The photo of a section, as an object a name can be put into. */
    const photoOf = (section: Record<string, unknown>): Record<string, unknown> => section.photo as Record<string, unknown>;
    const cases: [string, Plant][] = [
      ['contact:photograph', (sections) => void (sections.contact!.photograph = padding)],
      ['contact:photo.url', (sections) => void (photoOf(sections.contact!).url = 'https://evil.example/a.jpg')],
      ['contact:photoId', (sections) => void (sections.contact!.photoId = 'a-chosen-photo')],
      ['footer:strip', (sections) => void (sections.footer!.strip = { photoId: 'a-chosen-photo', alt: 'The shop' })],
      ['footer:photo.src', (sections) => void (photoOf(sections.footer!).src = padding)],
      ['footer:photo.crop', (sections) => void (photoOf(sections.footer!).crop = 'wide')],
      ['faq:photo', (sections) => void (sections.faq!.photo = { photoId: 'a-chosen-photo', alt: 'The shop' })],
    ];
    for (const [place, plant] of cases) {
      const sent = copyOf();
      plant(sent.sections);
      const res = await request.put(`/api/designs/${token}`, { data: { design: page(), content: sent }, headers: key() });
      expect(res.status(), place).toBe(400);
      const answer = (await res.json()) as { error: string; issues: { sectionId: string; path: string; code: string; message: string }[] };
      expect(answer.error, place).toBe('invalid-content');
      expect(answer.issues.map((one) => `${one.sectionId}:${one.path} ${one.code}`), place).toEqual([`${place} BAD_FORMAT`]);
      // The padding is named, never repeated back.
      expect(JSON.stringify(answer), place).not.toContain('xxxxx');
    }
    expect((store.sqlite.prepare('SELECT content_json FROM versions').get() as { content_json: string }).content_json).toBe(before);
    expect((store.sqlite.prepare('SELECT COUNT(*) AS n FROM versions').get() as { n: number }).n).toBe(1);
  });

  it('the two names pass the shape reading by their two rules alone: with the rules that name a layout taken out, each is refused', async () => {
    const { shapeIssues } = await import('../../src/server/routes/designs');
    const read = (module: Record<string, unknown>): string[] => (module.shapeIssues as (content: unknown, design: Design) => { path: string }[])(copyOf(), page()).map((one) => one.path);
    expect(read({ shapeIssues })).toEqual([]);
    // The reading with the two rules taken from the table the route reads: the names are unknown again, as before issue #303.
    const line = '    const rules = SECTION_RULES[section.type];';
    expect(file('src/server/routes/designs.ts').split(line).length - 1).toBe(1);
    const without = await mutated('src/server/routes/designs.ts', (source) => source.replace(line, "    const rules = { ...SECTION_RULES[section.type], fields: SECTION_RULES[section.type].fields.filter((one) => one.layouts === undefined) };"));
    expect(read(without)).toEqual(['photo', 'photo']);
    expect((without.shapeIssues as (content: unknown, design: Design) => { sectionId: string }[])(copyOf(), page()).map((one) => one.sectionId)).toEqual(['contact', 'footer']);
  });
});
