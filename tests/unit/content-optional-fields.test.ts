import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import worker from '../../src/server/index';
import { LAYOUTS } from '../../src/site/contract/catalog';
import type { RenderContext } from '../../src/site/contract/section';
import { renderSection } from '../../src/site/generator/render';
import type { Content } from '../../src/site/spec/content';
import type { Design, SectionType } from '../../src/site/spec/design';
import { formatDate, isoDate, parseDate } from '../../src/site/spec/date';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';
import { api, closeTheNetwork, localEnv, mutated } from './server-local';
import { blocks, edited, prose, readPlan, section, type Plan } from './plan-read';

/**
 * Issue #217. Six optional names the content format did not hold, each for a layout whose row of Appendix L asks for
 * it: a date on a moment of the story (`about.dates`, about-5), the owner's name (`about.ownerName`, about-8), a photo
 * on a step (`process.steps.*.photo`, process-10), a group on a feature item (`features.items.*.group`, features-6), a
 * photo on a location (`location.photo`, location-10) and several places in one location section (`location.places`,
 * location-9).
 *
 * Read here, each with a fault it must report:
 *
 * - **The plan and the code change together.** The blocks of Appendix B that give the format, its rules, its
 *   validation, the date and the wording for a test are the files, line for line.
 * - **The rules.** Each name has a rule that asks for nothing: a fact, with a hint and no example, never needed.
 * - **The validation.** A blank value of each is nothing; a date that is no date, a wrong kind and a text past its
 *   limit are reported where they stand.
 * - **The layouts.** Each draws its row's content where the field is there, and what it drew before where it is not.
 * - **The server.** A wording that holds the six names is stored as it was sent; a name the format does not hold,
 *   beside them or inside a place's hours, is refused and nothing is stored.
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

const designOf = (...sections: [SectionType, number][]): Design => ({ v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: sections.map(([type, layout]) => ({ id: type, type, layout })) });
type Size = 'default' | 'min';
/** A page of one layout, with the wording of a size changed as `set` says. */
const pageOf = (type: SectionType, layout: number, size: Size, set: (content: Content) => void = () => undefined): string => {
  const design = designOf([type, layout]);
  const content = buildFixtureContent(design, size);
  set(content);
  return renderSection({ design, content, mode: 'export', ctx }, design.sections[0]!);
};
const wording = <T extends SectionType>(content: Content, type: T): ContentOf<T> => content.sections[type] as ContentOf<T>;
const escaped = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]!);
/** A text as the renderer writes it in the words of a page. */
const asText = (value: string): string => value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
/** A photo the client chose, as the form writes one. */
const PHOTO = { photoId: 'a-chosen-photo', alt: 'The workshop' };

// ---------- The plan and the code ----------

const ROOT = process.cwd();
const PLAN = readPlan();
const file = (path: string): string => readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n');
const text = (body: string[]): string => `${body.join('\n')}\n`;

/** The blocks of Appendix B that are files of the format, each under its heading, with the one line of it a known-bad copy changes. */
const BLOCKS: { heading: RegExp; path: string; line: string; byName?: boolean }[] = [
  { heading: /^### B\.1 /, path: 'src/site/spec/content.ts', line: '  ownerName?: string;' },
  { heading: /^### B\.2 /, path: 'src/site/spec/schema.ts', line: "      f('ownerName', 'fact', 'text', \"Owner's name\", { hint: 'Your name, as the owner signs it', max: 60 })," },
  { heading: /^### B\.3 /, path: 'src/site/spec/validate.ts', line: "import { parseDate } from './date';" },
  // The block of the date is the one whose line above names the file, as it is not the first of its section.
  { heading: /^### B\.3 /, path: 'src/site/spec/date.ts', line: 'export function parseDate(text: string): DateParts | undefined {', byName: true },
  { heading: /^### B\.5 /, path: 'src/site/spec/fixtures.ts', line: "const DATE_FIXTURES = ['2012', '2015-03', '2018-06-14'];" },
];

/**
 * A block of a section of the plan as the text of a file: the first block of TypeScript under the heading (each of
 * these sections opens with the file it gives), or the block whose line above names the file.
 */
function asThePlanGives(plan: Plan, heading: RegExp, path: string, byName = false): string {
  const found = byName ? blocks(section(plan, heading)).filter((one) => one.before.includes(`\`${path}\``)) : blocks(section(plan, heading)).filter((one) => one.lang === 'ts').slice(0, 1);
  if (found.length !== 1) throw new Error(`plan.md gives ${found.length} such blocks under ${heading} for ${path}, and this reads one.`);
  return text(found[0]!.body);
}

/** What is wrong with the blocks of the format in a plan: each block that is not its file, and why. Nothing wrong gives an empty list. */
function wrongBlocks(plan: Plan): string[] {
  return BLOCKS.flatMap(({ heading, path, byName }) => {
    let given: string;
    try {
      given = asThePlanGives(plan, heading, path, byName);
    } catch (error) {
      return [`${path}: ${(error as Error).message}`];
    }
    return given === file(path) ? [] : [`${path} is not the block of the plan that gives it, line for line.`];
  });
}

/** The six names, as the rules write their paths, with the type each must be. The last two are the parts of a row of a place's hours: needed once a row is there, as the hours of the site are (B.2), and the row itself is never asked for. */
const NAMES: [SectionType | 'site', string, FieldRule['type'], boolean][] = [
  ['about', 'dates.*', 'date', false],
  ['about', 'ownerName', 'text', false],
  ['process', 'steps.*.photo', 'photo', false],
  ['features', 'items.*.group', 'text', false],
  ['location', 'photo', 'photo', false],
  ['location', 'places.*.name', 'text', false],
  ['location', 'places.*.address', 'text', false],
  ['location', 'places.*.hours.*.days', 'text', true],
  ['location', 'places.*.hours.*.time', 'text', true],
  ['location', 'places.*.directionsUrl', 'url', false],
];
const ruleOf = (type: SectionType | 'site', path: string): FieldRule | undefined => (type === 'site' ? SITE_RULES : SECTION_RULES[type].fields).find((one) => one.path === path);

/** The design of every reading below: the header and the footer, and the four sections that wait for a field. */
const design = (): Design => designOf(['header', 1], ['about', 5], ['process', 10], ['features', 6], ['location', 9], ['footer', 1]);
/** The wording that holds all six names, on the smallest wording of the fixture. */
const withAll = (): Content => {
  const content = buildFixtureContent(design(), 'min');
  const about = wording(content, 'about');
  about.paragraphs = ['We started with one van.', 'We moved to a workshop.'];
  about.dates = ['2012', 'March 2014'];
  about.ownerName = 'Ada Lovelace';
  wording(content, 'process').steps[0]!.photo = PHOTO;
  const items = wording(content, 'features').items;
  items[0]!.group = 'At your home';
  items[1]!.group = 'In the workshop';
  wording(content, 'location').photo = PHOTO;
  wording(content, 'location').places = [
    { name: 'Northside', address: '12 High Street, Northside', hours: [{ days: 'Monday to Friday', time: '9 to 5' }], directionsUrl: 'https://example.com/northside' },
    { name: 'The studio', address: '4 Mill Lane, Bakertown' },
  ];
  return content;
};
/** The paths of what the wording's own check reports. */
const reported = (content: Content): string[] => validateContent(content, design()).map((issue) => `${issue.sectionId}:${issue.path} ${issue.code}`);

describe('the plan and the code change together', () => {
  it('the blocks of Appendix B that give the format, its rules, its validation, the date and the test wording are the files', () => {
    expect(wrongBlocks(PLAN)).toEqual([]);
    // So that this does not pass by reading nothing: five blocks, of four files' headings.
    expect(BLOCKS.map((one) => String(one.heading))).toEqual([String(/^### B\.1 /), String(/^### B\.2 /), String(/^### B\.3 /), String(/^### B\.3 /), String(/^### B\.5 /)]);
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
    // A plan that gives no block for the date says so, and of the date alone.
    const none = edited(PLAN, [{ from: /^`src\/site\/spec\/date\.ts`\. The forms a date may take/, to: '' }]);
    expect(none).not.toEqual(PLAN);
    expect(wrongBlocks(none)).toEqual([expect.stringContaining('src/site/spec/date.ts')]);
  });

  it("B.1 and B.2 say what each name is and that a blank means the layout draws what it drew before", () => {
    const said = [...prose(section(PLAN, /^### B\.1 /)), ...prose(section(PLAN, /^### B\.2 /))].map(({ text: line }) => line).join('\n');
    for (const word of ['`dates`', '`ownerName`', '`photo`', '`group`', '`places`', 'blank', 'issue #217']) expect(said, word).toContain(word);
  });
});

describe('the rules of the six names', () => {
  it('each is a fact that asks for nothing: a hint where a text is typed, no example, and never needed', () => {
    for (const [type, path, typeOf, neededInItsRow] of NAMES) {
      const rule = ruleOf(type, path);
      expect(rule, `${type}:${path}`).toBeDefined();
      expect([rule?.kind, rule?.type], `${type}:${path}`).toEqual(['fact', typeOf]);
      // Never an example, and never needed, but the two parts of a row of hours the visitor added: a fact is exported
      // only when the client typed it.
      expect(rule?.required === true, `${type}:${path}`).toBe(neededInItsRow);
      expect('example' in (rule ?? {}), `${type}:${path}`).toBe(false);
      if (typeOf === 'text') expect(rule!.hint, `${type}:${path}`).toBeTruthy();
      if (rule!.max !== undefined) expect(rule!.max, `${type}:${path}`).toBeLessThanOrEqual(300);
    }
    // The lists the names need: one date for each paragraph, and places with their rows of hours, none of them asked for.
    expect(SECTION_RULES.about.lists.dates).toMatchObject({ min: 0, max: SECTION_RULES.about.lists.paragraphs!.max });
    expect(SECTION_RULES.location.lists.places).toMatchObject({ min: 0, max: 6, itemLabel: 'Place' });
    expect(SECTION_RULES.location.lists['places.*.hours']).toMatchObject({ min: 0, max: 7 });
    // A hint is a value a visitor may type by mistake, so it fits the field: the check that says so can be reached.
    for (const [, path, , neededInItsRow] of NAMES.filter(([type]) => type !== 'site')) {
      const rule = ruleOf('about', path) ?? ruleOf('process', path) ?? ruleOf('features', path) ?? ruleOf('location', path);
      if (rule?.hint && rule.max !== undefined && !neededInItsRow) expect(rule.hint.length, path).toBeLessThanOrEqual(rule.max);
    }
  });

  it('the reading reports a rule that asks for a value, and one that is no fact', () => {
    const isOptionalFact = (rule: FieldRule | undefined): boolean => Boolean(rule) && rule!.kind === 'fact' && rule!.required !== true && rule!.example === undefined;
    expect(isOptionalFact(ruleOf('about', 'ownerName'))).toBe(true);
    expect(isOptionalFact({ ...ruleOf('about', 'ownerName')!, required: true })).toBe(false);
    expect(isOptionalFact({ ...ruleOf('about', 'ownerName')!, kind: 'marketing' })).toBe(false);
    expect(isOptionalFact(undefined)).toBe(false);
  });
});

describe('the validation of the six names', () => {
  it('reports nothing where each is blank, on the smallest wording and on the wording that holds them all', () => {
    expect(reported(buildFixtureContent(design(), 'min'))).toEqual([]);
    expect(reported(withAll())).toEqual([]);
    // The fixture fills each name at every size but the smallest, and nothing it builds is wrong.
    for (const size of ['default', 'long', 'many', 'special'] as const) expect(reported(buildFixtureContent(design(), size)), size).toEqual([]);
  });

  it('a blank date, a blank owner, a blank group and a place with nothing in it are nothing', () => {
    const content = withAll();
    wording(content, 'about').dates = ['', '  '];
    wording(content, 'about').ownerName = '';
    for (const item of wording(content, 'features').items) item.group = '';
    wording(content, 'location').places = [{}, { name: '' }];
    expect(reported(content)).toEqual([]);
  });

  it('reports a date that is no date, where it stands, and never a date that is left out', () => {
    const content = withAll();
    // A slash between the day and the month is refused on purpose: no reader has to choose which is which.
    wording(content, 'about').dates = ['soon', '2012-02-30', '12/03/2012'];
    expect(reported(content)).toEqual(['about:dates.0 BAD_FORMAT', 'about:dates.1 BAD_FORMAT', 'about:dates.2 BAD_FORMAT']);
    // A list of dates with no paragraph at its number is read, and no place is invented for the rest.
    wording(content, 'about').dates = ['2012'];
    expect(reported(content)).toEqual([]);
    expect(validateContent(withAll(), design()).map((one) => one.message)).toEqual([]);
    const message = (date: string): string | undefined => {
      const wording_ = withAll();
      wording(wording_, 'about').dates = [date];
      return validateContent(wording_, design()).find((one) => one.path === 'dates.0')?.message;
    };
    expect(message('soon')).toBe('Date is a year (2012), a year and a month (2012-03) or a full date (2012-03-14).');
    // The hint of a fact is never a value: a date that still shows it is said so.
    expect(message(ruleOf('about', 'dates.*')!.hint!)).toBe('Date still shows the hint. Type the real one, or leave it empty.');
  });

  it('reports a value of the wrong kind, a text past its limit, and a row of hours that is missing a part', () => {
    const content = withAll();
    const about = wording(content, 'about') as unknown as Record<string, unknown>;
    about.dates = [2012];
    about.ownerName = 'x'.repeat(61);
    (wording(content, 'features').items[0] as unknown as Record<string, unknown>).group = { name: 'At your home' };
    const place = wording(content, 'location').places![0]!;
    place.name = 'x'.repeat(61);
    place.address = 'x'.repeat(161);
    place.directionsUrl = 'javascript:alert(1)';
    place.hours = [{ days: 'Monday', time: '' }];
    expect(reported(content)).toEqual([
      'about:dates.0 BAD_FORMAT',
      'about:ownerName TOO_LONG',
      'features:items.0.group BAD_FORMAT',
      'location:places.0.name TOO_LONG',
      'location:places.0.address TOO_LONG',
      'location:places.0.hours.0.time REQUIRED',
      'location:places.0.directionsUrl BAD_FORMAT',
    ]);
  });

  it('holds every wording the fixture builds, for every section type and every size', () => {
    const ofEveryType = designOf(...(['header', 'hero', 'trust', 'offers', 'about', 'process', 'features', 'gallery', 'pricing', 'reviews', 'location', 'faq', 'cta', 'contact', 'footer'] as SectionType[]).map((type) => [type, 1] as [SectionType, number]));
    for (const size of ['default', 'long', 'min', 'many', 'special'] as const) expect(validateContent(buildFixtureContent(ofEveryType, size), ofEveryType), size).toEqual([]);
  });
});

describe('a date as the client types it', () => {
  it('is read from the forms that name the year first or the month by its name, and from no other', () => {
    const read = (text: string): string | undefined => {
      const date = parseDate(text);
      return date && isoDate(date);
    };
    expect([read('2012'), read('2012-03'), read('2012-03-14'), read(' March 2012 '), read('14 March 2012'), read('14 mar 2012'), read('FEB 2012'), read('2012-02-29')]).toEqual([
      '2012', '2012-03', '2012-03-14', '2012-03', '2012-03-14', '2012-03-14', '2012-02', '2012-02-29',
    ]);
    // No day of the calendar: 30 February, 29 February of a common year, a thirteenth month, the 31st of April.
    for (const text of ['2012-02-30', '2011-02-29', '2012-13', '31 April 2012', '0 March 2012', '12/03/2012', '03/14/2012', '99', '0100', 'March', '2012-3', '2012-03-14 extra']) {
      expect(read(text), text).toBeUndefined();
    }
  });

  it('is shown as the site shows dates: the month by its name, and the day where there is one', () => {
    const shown = (text: string): string => formatDate(parseDate(text)!);
    expect([shown('2012'), shown('2012-03'), shown('2012-03-14'), shown('14 Mar 2012')]).toEqual(['2012', 'March 2012', 'March 14, 2012', 'March 14, 2012']);
  });
});

// ---------- The layouts ----------

/** The dates on the moments of about-5, in the order of the paragraphs: the machine's form and the words on the page. */
const datesOf = (html: string): (string | undefined)[] =>
  html.split('class="s-about-5-moment"').slice(1).map((moment) => {
    const found = /<p class="s-about-5-date"><time datetime="([^"]*)">([^<]*)<\/time><\/p>/.exec(moment);
    return found ? `${found[1]}|${found[2]}` : undefined;
  });
/** The frames of process-10: the photo each holds, or the icon, or nothing. */
const framesOf = (html: string): string[] =>
  html.split('class="s-process-10-frame"').slice(1).map((frame) => {
    const inside = frame.slice(0, frame.indexOf('</div>'));
    const photo = /<img class="ui-photo s-process-10-photo"/.test(inside);
    const icon = /<use href="#i-([a-z0-9-]+)"/.exec(inside)?.[1];
    return photo ? 'photo' : icon ? `icon:${icon}` : 'nothing';
  });
/** The groups of features-6: the heading of each (null for one marked by its number), and the titles under it. */
const groupsOf = (html: string): { heading: string | null; titles: string[] }[] =>
  html.split('class="s-features-6-group"').slice(1).map((group) => ({
    heading: /<h3 class="s-features-6-heading">([^<]*)<\/h3>/.exec(group)?.[1] ?? null,
    titles: [...group.matchAll(/<h([34]) class="s-features-6-title">([^<]*)<\/h[34]>/g)].map((found) => `h${found[1]}:${found[2]}`),
  }));
/** The rows of location-9: the name, the lines of the address, the rows of hours and where the way there goes. */
const rowsOf = (html: string): { name: string; lines: string[]; hours: [string, string][]; way: string | null }[] =>
  html.split('<div class="s-location-9-row">').slice(1).map((row) => ({
    name: /<p class="s-location-9-name">([^<]*)<\/p>/.exec(row)?.[1] ?? '',
    lines: [...row.matchAll(/<span class="s-location-9-line">([^<]*)<\/span>/g)].map((found) => found[1]!),
    hours: [...row.matchAll(/<span class="s-location-9-days">([^<]*)<\/span><span class="s-location-9-time">([^<]*)<\/span>/g)].map((found): [string, string] => [found[1]!, found[2]!]),
    way: /<a class="ui-btn[^"]*" href="([^"]*)"/.exec(row)?.[1]?.replaceAll('&amp;', '&') ?? null,
  }));

describe('the layouts take the field where it is there, and draw what they drew before where it is not', () => {
  it('about-5 shows the date of each dated moment and no date on the others; with no dates, the moments are as before', () => {
    const dated = pageOf('about', 5, 'min', (content) => {
      wording(content, 'about').paragraphs = ['One van.', 'A workshop.', 'A second van.', 'No date for this one.'];
      // A date that is no date is never drawn: a draft may hold one, a page shows none.
      wording(content, 'about').dates = ['2012', 'March 2014', 'soon'];
    });
    expect(datesOf(dated)).toEqual(['2012|2012', '2014-03|March 2014', undefined, undefined]);
    expect(dated.split('class="s-about-5-moment"')).toHaveLength(5);
    expect(dated).toContain(`${escaped('No date for this one.')}</p>`);
    for (const size of ['default', 'min'] as const) {
      const plain = pageOf('about', 5, size, (content) => {
        wording(content, 'about').paragraphs = ['One van.', 'A workshop.'];
        wording(content, 'about').dates = [];
      });
      expect(datesOf(plain), size).toEqual([undefined, undefined]);
      expect(plain.includes('<time'), size).toBe(false);
      expect(plain.includes('s-about-5-date'), size).toBe(false);
      // The story is still told: one moment for each paragraph.
      expect(plain.split('class="s-about-5-moment"'), size).toHaveLength(3);
    }
  });

  it('the reading of about-5 reports a date that is drawn without its machine form, or outside the element of its own', () => {
    const dated = pageOf('about', 5, 'min', (content) => {
      wording(content, 'about').dates = ['2012'];
    });
    expect(datesOf(dated)).toEqual(['2012|2012']);
    expect(datesOf(dated.replace(' datetime="2012"', ''))).toEqual([undefined]);
    expect(datesOf(dated.replace('<p class="s-about-5-date"><time datetime="2012">2012</time></p>', ''))).toEqual([undefined]);
    expect(datesOf(dated.replace('<p class="s-about-5-date">', '<p>'))).toEqual([undefined]);
    expect(dated.replace(' datetime="2012"', '')).not.toBe(dated);
  });

  it("about-8 signs with the owner's name where there is one, and with the business name where there is none", () => {
    const sign = (html: string): string | undefined => /<p class="s-about-8-name">([^<]*)<\/p>/.exec(html)?.[1];
    expect(sign(pageOf('about', 8, 'min', (content) => {
      wording(content, 'about').ownerName = 'Ada Lovelace';
      content.site.businessName = 'Analytical Engines';
    }))).toBe('Ada Lovelace');
    expect(sign(pageOf('about', 8, 'min', (content) => {
      content.site.businessName = 'Analytical Engines';
      wording(content, 'about').ownerName = '  ';
    }))).toBe('Analytical Engines');
    expect(sign(pageOf('about', 8, 'min', (content) => {
      wording(content, 'about').ownerName = '<b>Ada</b> & "co"';
    }))).toBe(asText('<b>Ada</b> & "co"'));
    expect(pageOf('about', 8, 'min', (content) => {
      wording(content, 'about').ownerName = '<b>Ada</b>';
    })).not.toContain('<p class="s-about-8-name"><b>');
  });

  it("process-10 holds a step's photo in its frame, and the icon of a step that has none", () => {
    const frames = pageOf('process', 10, 'default', (content) => {
      const steps = wording(content, 'process').steps;
      steps[0]!.photo = PHOTO;
      steps[1]!.photo = { ...PHOTO, photoId: 'another-photo', alt: 'The van' };
      steps[2]!.photo = undefined;
      steps[2]!.icon = 'truck';
    });
    expect(framesOf(frames)).toEqual(['photo', 'photo', 'icon:truck']);
    expect(frames).toContain('src="a-chosen-photo-card-720.webp"');
    expect(frames).toContain('alt="The workshop"');
    for (const size of ['default', 'min'] as const) {
      const none = pageOf('process', 10, size, (content) => {
        for (const step of wording(content, 'process').steps) step.photo = undefined;
      });
      expect(none.includes('<img'), size).toBe(false);
      expect(framesOf(none), size).toEqual(wording(buildFixtureContent(designOf(['process', 10]), size), 'process').steps.map((step) => `icon:${step.icon && step.icon.trim() !== '' ? step.icon : 'check'}`));
    }
    // The frame is sized once, for the icon and for the photo alike.
    expect(LAYOUTS.get('process-10')!.meta.slots).toEqual([{ name: 'photo', shapes: [{ shape: 'card', sizes: '(min-width: 1024px) 30vw, (min-width: 560px) 45vw, 90vw' }] }]);
    expect(LAYOUTS.get('process-10')!.css).toMatch(/\.s-process-10-photo \{[^}]*width: 100%; height: 100%; object-fit: cover;/);
  });

  it('the reading of process-10 reports a frame that holds neither a photo nor an icon, and one that holds both', () => {
    expect(framesOf('<div class="s-process-10-frame"><span></span></div>')).toEqual(['nothing']);
    expect(framesOf('<div class="s-process-10-frame"><img class="ui-photo s-process-10-photo" /><svg><use href="#i-check" /></svg></div>')).toEqual(['photo']);
  });

  it('features-6 stands each item under the group it names, in the order the groups are first named, and the items that name none come first', () => {
    /** A page whose items are named and grouped as `groups` says: an empty string is an item that names no group. */
    const namedPage = (groups: string[]): string =>
      pageOf('features', 6, 'min', (content) => {
        wording(content, 'features').items = groups.map((group, at) => ({ icon: 'check', title: `Thing ${at}`, group: group || undefined }));
      });
    const named = namedPage(['At your home', 'In the workshop', 'At your home', '', 'On the phone']);
    expect(named.split('class="s-features-6-group"')).toHaveLength(5);
    expect(groupsOf(named)).toEqual([
      { heading: null, titles: ['h3:Thing 3'] },
      { heading: 'At your home', titles: ['h4:Thing 0', 'h4:Thing 2'] },
      { heading: 'In the workshop', titles: ['h4:Thing 1'] },
      { heading: 'On the phone', titles: ['h4:Thing 4'] },
    ]);
    expect(named).toContain('<p class="s-features-6-label" aria-hidden="true">01</p>');
    // A group's name is the client's text, as text.
    expect(groupsOf(namedPage(['<b>Home</b> & "away"']))[0]!.heading).toBe(asText('<b>Home</b> & "away"'));
    expect(namedPage(['<b>Home</b> & "away"'])).toContain(`<h3 class="s-features-6-heading">${asText('<b>Home</b> & "away"')}</h3>`);
    // A name of only spaces is no name.
    expect(groupsOf(namedPage(['  ', '', '']))).toEqual([{ heading: null, titles: ['h3:Thing 0', 'h3:Thing 1'] }, { heading: null, titles: ['h3:Thing 2'] }]);
  });

  it('features-6 with no named group stands its items in two groups, the first half and the rest, each marked by its number alone', () => {
    const plain = pageOf('features', 6, 'min', (content) => {
      for (const item of wording(content, 'features').items) item.group = undefined;
    });
    expect(groupsOf(plain)).toEqual([
      { heading: null, titles: ['h3:Test title 0', 'h3:Test title 1'] },
      { heading: null, titles: ['h3:Test title 2'] },
    ]);
    expect(plain.match(/s-features-6-label" aria-hidden="true">[^<]+/g)).toEqual(['s-features-6-label" aria-hidden="true">01', 's-features-6-label" aria-hidden="true">02']);
    expect(plain.includes('s-features-6-heading')).toBe(false);
    expect(plain.includes('<h4')).toBe(false);
  });

  it('the reading of features-6 reports a group drawn without its heading, and an item under the wrong group', () => {
    const named = pageOf('features', 6, 'min', (content) => {
      wording(content, 'features').items[0]!.group = 'At your home';
    });
    expect(groupsOf(named)).toEqual([{ heading: null, titles: ['h3:Test title 1', 'h3:Test title 2'] }, { heading: 'At your home', titles: ['h4:Test title 0'] }]);
    expect(groupsOf(named.replace('<h3 class="s-features-6-heading">At your home</h3>', ''))).toEqual([{ heading: null, titles: ['h3:Test title 1', 'h3:Test title 2'] }, { heading: null, titles: ['h4:Test title 0'] }]);
    expect(groupsOf(named.replace('h4 class="s-features-6-title">Test title 0', 'h4 class="s-features-6-title">Test title 2'))[1]!.titles).toEqual(['h4:Test title 2']);
  });

  it('location-9 draws a row for each place that has an address or hours, and the one place of the site where there is none', () => {
    const places = pageOf('location', 9, 'min', (content) => {
      content.site.businessName = 'Northside Home Services';
      wording(content, 'location').places = [
        { name: 'Northside', address: '12 High Street, Northside', hours: [{ days: 'Monday to Friday', time: '9 to 5' }], directionsUrl: 'https://example.com/northside' },
        { name: 'The studio', address: '4 Mill Lane, Bakertown' },
        // A place with no address and no hours is drawn for nobody.
        { name: 'Nowhere' },
      ];
    });
    expect(rowsOf(places)).toEqual([
      { name: 'Northside', lines: ['12 High Street, Northside'], hours: [['Monday to Friday', '9 to 5']], way: 'https://example.com/northside' },
      // With no link of its own, the way there is a search for the address, as it is for the site's own address.
      { name: 'The studio', lines: ['4 Mill Lane, Bakertown'], hours: [], way: 'https://www.google.com/maps/search/?api=1&query=4%20Mill%20Lane%2C%20Bakertown' },
    ]);
    // With no place, the row of the site's own address and hours, named with the business name, as before.
    const one = pageOf('location', 9, 'min', (content) => {
      content.site.businessName = 'Northside Home Services';
      content.site.address = { line1: '1 High Street', city: 'Northside' };
      wording(content, 'location').places = [];
    });
    expect(rowsOf(one)).toEqual([{ name: 'Northside Home Services', lines: ['1 High Street', 'Northside'], hours: [], way: 'https://www.google.com/maps/search/?api=1&query=1%20High%20Street%2C%20Northside' }]);
    // The switches of the section hold for the places too.
    const hidden = pageOf('location', 9, 'min', (content) => {
      wording(content, 'location').showAddress = false;
      wording(content, 'location').showHours = false;
      wording(content, 'location').places = [{ name: 'Northside', address: '12 High Street, Northside', hours: [{ days: 'Monday', time: '9 to 5' }] }];
    });
    expect(rowsOf(hidden)).toEqual([]);
    // A place with no name is named with the business name, and its text is text.
    const unnamed = pageOf('location', 9, 'min', (content) => {
      content.site.businessName = 'Northside Home Services';
      wording(content, 'location').places = [{ address: '<b>1</b> High Street' }];
    });
    expect(rowsOf(unnamed)).toEqual([{ name: 'Northside Home Services', lines: [asText('<b>1</b> High Street')], hours: [], way: expect.stringContaining('https://www.google.com/maps/search/?api=1&query=') }]);
  });

  it('the reading of location-9 reports a row with no address, and a name that is not the place\'s', () => {
    const places = pageOf('location', 9, 'min', (content) => {
      wording(content, 'location').places = [{ name: 'Northside', address: '12 High Street' }];
    });
    expect(rowsOf(places.replace('<span class="s-location-9-line">12 High Street</span>', ''))).toEqual([{ name: 'Northside', lines: [], hours: [], way: 'https://www.google.com/maps/search/?api=1&query=12%20High%20Street' }]);
    expect(rowsOf(places.replace('<p class="s-location-9-name">Northside</p>', '<p class="s-location-9-name">Bakertown</p>'))[0]!.name).toBe('Bakertown');
  });

  it('location-10 draws the photograph of the place where the section holds one, and none where it holds none', () => {
    const withPhoto = pageOf('location', 10, 'min', (content) => {
      wording(content, 'location').photo = PHOTO;
    });
    expect(withPhoto).toContain('<img class="ui-photo s-location-10-photo"');
    expect(withPhoto).toContain('src="a-chosen-photo-wide-1920.webp"');
    expect(withPhoto.indexOf('s-location-10-photo')).toBeLessThan(withPhoto.indexOf('ui-card s-location-10-card'));
    for (const size of ['default', 'min'] as const) {
      expect(pageOf('location', 10, size, (content) => {
        wording(content, 'location').photo = undefined;
      }).includes('<img'), size).toBe(false);
    }
  });
});

// ---------- The server ----------

type Sent = { turnstileToken?: string; design: Record<string, unknown>; content: unknown; [name: string]: unknown };
/** A key of its own for a request, so that no test is refused by the minute of another. */
const key = (): Record<string, string> => ({ 'x-test-rate-key': randomBytes(8).toString('hex') });
const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';
/** The body of a new design: the design above and its wording. */
const body = (content: Content): Sent => ({ turnstileToken: DUMMY, design: design(), content: JSON.parse(JSON.stringify(content)) });
const ROUTES_FILE = 'src/server/routes/designs.ts';

describe('the server stores the six names, and refuses a name the format does not hold', () => {
  it('stores a wording that holds all six on POST, and gives it back as it was sent', async () => {
    const { env } = localEnv();
    const request = api(worker.fetch!, env);
    const sent = withAll();
    const res = await request.post('/api/designs', { data: body(sent), headers: key() });
    expect(res.status(), await res.text()).toBe(201);
    const { token } = (await res.json()) as { token: string };
    const state = (await (await request.get(`/api/designs/${token}`)).json()) as { current: { content: unknown } };
    expect(state.current.content).toEqual(JSON.parse(JSON.stringify(sent)));
  });

  it('stores a wording that holds all six on PUT, as the wording of the design', async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: body(buildFixtureContent(design(), 'min')), headers: key() })).json()) as { token: string };
    const sent = withAll();
    const saved = await request.put(`/api/designs/${token}`, { data: body(sent), headers: key() });
    expect(saved.status(), await saved.text()).toBe(200);
    const stored = (store.sqlite.prepare('SELECT content_json FROM versions').get() as { content_json: string }).content_json;
    expect(JSON.parse(stored)).toEqual(JSON.parse(JSON.stringify(sent)));
  });

  it("refuses a name the format does not hold, beside the six and inside a place's hours, and stores nothing", async () => {
    const { env, store } = localEnv();
    const request = api(worker.fetch!, env);
    const { token } = (await (await request.post('/api/designs', { data: body(withAll()), headers: key() })).json()) as { token: string };
    const before = (store.sqlite.prepare('SELECT content_json FROM versions').get() as { content_json: string }).content_json;
    type Where = (about: Record<string, unknown>, features: Record<string, unknown>, process: Record<string, unknown>, location: Record<string, unknown>) => void;
    const padding = 'x'.repeat(200_000);
    const cases: [string, number, Where][] = [
      ['about:ownerRole', 1, (about) => void (about.ownerRole = 'Boss')],
      ['about:paragraphDates', 1, (about) => void (about.paragraphDates = ['2012'])],
      ['process:steps.0.thumbnail', 1, (_about, _features, process) => void ((process.steps as Record<string, unknown>[])[0]!.thumbnail = padding)],
      ['features:items.0.category', 1, (_about, features) => void ((features.items as Record<string, unknown>[])[0]!.category = 'Home')],
      ['location:snapshot', 1, (_about, _features, _process, location) => void (location.snapshot = padding)],
      ['location:places.0.phone', 1, (_about, _features, _process, location) => void ((location.places as Record<string, unknown>[])[0]!.phone = '01234')],
      // A name two levels inside an item of a list: the row of a place's hours.
      ['location:places.0.hours.0.opens', 1, (_about, _features, _process, location) => void (((location.places as Record<string, unknown>[])[0]!.hours as Record<string, unknown>[])[0]!.opens = true)],
      ['about:dates.0', 1, (about) => void (about.dates = [{ date: '2012' }, 'March 2014'])],
      ['location:places.1.hours', 1, (_about, _features, _process, location) => void ((location.places as Record<string, unknown>[])[1]!.hours = ['Monday to Friday, 9 to 5'])],
    ];
    for (const [place, howMany, plant] of cases) {
      const sent = JSON.parse(JSON.stringify(withAll())) as { site: Record<string, unknown>; sections: Record<string, Record<string, unknown>> };
      plant(sent.sections.about!, sent.sections.features!, sent.sections.process!, sent.sections.location!);
      const res = await request.put(`/api/designs/${token}`, { data: { design: design(), content: sent }, headers: key() });
      expect(res.status(), place).toBe(400);
      const answer = (await res.json()) as { error: string; issues: { sectionId: string; path: string; code: string; message: string }[] };
      expect(answer.error, place).toBe('invalid-content');
      expect(answer.issues.map((one) => `${one.sectionId}:${one.path} ${one.code}`), place).toEqual([...Array(howMany)].map(() => `${place} BAD_FORMAT`));
      // The padding is named, never repeated back.
      expect(JSON.stringify(answer), place).not.toContain('xxxxx');
    }
    expect((store.sqlite.prepare('SELECT content_json FROM versions').get() as { content_json: string }).content_json).toBe(before);
    expect((store.sqlite.prepare('SELECT COUNT(*) AS n FROM versions').get() as { n: number }).n).toBe(1);
  });

  it("the refusal of a name inside a place's hours is made by the reading that walks every name of a rule's path", async () => {
    const { shapeIssues } = await import('../../src/server/routes/designs');
    const sent = JSON.parse(JSON.stringify(withAll())) as { site: Record<string, unknown>; sections: Record<string, Record<string, unknown>> };
    (sent.sections.location!.places as Record<string, unknown>[])[0]!.hours = [{ days: 'Monday', time: '9 to 5', opens: true }];
    const places = (module: Record<string, unknown>): string[] => (module.shapeIssues as (content: unknown, design: Design) => { path: string }[])(sent, design()).map((one) => one.path);
    expect(places({ shapeIssues })).toEqual(['places.0.hours.0.opens']);
    // The reading as it was before issue #217: one name deep, so a name inside the hours of a place was never seen.
    const before = await mutated(ROUTES_FILE, (source) => source.replace("    const place = parts.slice(0, at).join('.').replace(/\\.\\*$/, '');", '    const place = parts[0]!;'));
    expect(places(before)).toEqual([]);
  });
});

// ---------- What the six names leave alone ----------

describe('the rules of the business are unchanged', () => {
  it('holds none of the six names, and its three lists are the ones it had', () => {
    expect(SITE_RULES.filter((rule) => rule.path === 'ownerName')).toEqual([]);
    expect(Object.keys(SITE_LISTS)).toEqual(['areas', 'hours', 'social']);
    // "Owner's name" is a rule of the story alone, and of no other section.
    expect(Object.entries(SECTION_RULES).filter(([, one]) => one.fields.some((rule) => rule.label === "Owner's name")).map(([type]) => type)).toEqual(['about']);
  });
});
