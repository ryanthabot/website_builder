import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { WORDS, builderMarks } from '../../src/builder/marks';
import { photosIn, dropPhoto, draftPhotos, keepSamples, photo, photoUrl } from '../../src/builder/photos/store';
import { type Encoder, photoOf } from '../../src/builder/photos/process';
import { cardDocument } from '../../src/builder/starters/card';
import { applyStarter, withoutPhotos, type SampleUse } from '../../src/builder/state/actions';
import { content, design, industry, startFromStarter, starterId, step } from '../../src/builder/state';
import { previewDocument } from '../../src/shared/preview/context';
import { PHOTO_SHAPES } from '../../src/site/contract/section';
import type { Content } from '../../src/site/spec/content';
import { generateProject, type ProjectFile } from '../../src/site/generator/project';
import { STARTERS, type Starter } from '../../src/site/starters';
import { sampleSet } from '../../src/site/starters/samples';
import { SECTION_RULES, SITE_RULES, type FieldRule } from '../../src/site/spec/schema';
import { validateContent } from '../../src/site/spec/validate';
import { TEST_WEBP, projectInput } from '../fixtures/input';
import { testStarter } from '../fixtures/starter';
import { textOf, writeProject } from '../helpers/project';

/**
 * Issue #350. A starting design carries sample photographs: in its examples a photo slot may hold a `SampleRef`, which
 * names a photograph of the library's sample set. `applyStarter` makes each a photo of the wording under an id of its
 * own; the builder keeps the file in its photo store when the design is chosen, by the path of a draft's photographs;
 * the preview shows it, a slot left empty keeps its mark, a download carries it and `HANDOFF.md` names it; and nothing
 * of the set is on the first screen (the last is read in a browser, tests/e2e/sample-photos.spec.ts).
 *
 * Each reading is given a known-bad: a copy of a design with the fault put in memory, which it must report.
 *
 * Which designs are still without their photographs is named here, so that whoever redesigns them knows whose turn
 * it is. On this branch three carry none and seven show none in their hero (issue #352 took the Plumber, `home-services/1`,
 * off both lists: it names five photographs of plumbing). The lists are held to the designs and the designs to the lists: a
 * redesign that gives a design its photographs takes it off the list it was on.
 */

/**
 * The designs that carry no photograph at all, each left to whoever redesigns it. Their layouts draw none, but for
 * the avatar of `food/1`, whose empty slot is left to its designer.
 */
const CARRYING_NONE = ['food/1', 'pets/1', 'retail/1'];
/**
 * The designs that show no photograph in their hero: those three, and four whose hero is hero-3 or hero-10, which
 * draw no photograph at all. The event planner's (`creative-events/2`) stand lower, in its steps.
 */
const NONE_IN_THE_HERO = ['beauty/2', 'creative-events/2', 'food/1', 'health/2', 'pets/1', 'retail/1', 'teaching/1'];
/** The layouts of a hero that draw no photograph. */
const HEROES_WITHOUT_A_PHOTO = [3, 10];
/** The designs whose empty slots are left to their designers, who give them their photographs from this set: the reading that every slot is filled leaves them out. */
const LEFT_TO_THEIR_DESIGNERS = ['food/1'];
const GIVEN = STARTERS.filter((starter) => !LEFT_TO_THEIR_DESIGNERS.includes(starter.id));
const ROOT = process.cwd();
const one = (id: string): Starter => STARTERS.find((starter) => starter.id === id)!;
/** The twenty, with `changed` in the place of the design of its id. */
const insteadOf = (changed: Starter, starters: Starter[] = STARTERS): Starter[] => starters.map((starter) => (starter.id === changed.id ? changed : starter));

/** A copy of a starting design whose sections are changed by `change`. Nothing on disk is touched. */
const withExamples = (starter: Starter, change: (sections: Record<string, Record<string, unknown>>) => void): Starter => {
  const sections = structuredClone(starter.examples.sections) as unknown as Record<string, Record<string, unknown>>;
  change(sections);
  return { ...starter, examples: { ...starter.examples, sections } as unknown as Starter['examples'] };
};

// ---------- where the examples hold a sample, and where a layout draws a photograph ----------

/** Every sample of the examples, with where it stands: "site" or the id of its section, and the path inside it as a form knows it ("steps.0.photo"). */
function samplesIn(examples: unknown): { sectionId: string; path: string; sample: Record<string, unknown> }[] {
  const out: { sectionId: string; path: string; sample: Record<string, unknown> }[] = [];
  const walk = (value: unknown, sectionId: string, path: string): void => {
    if (Array.isArray(value)) return value.forEach((item, at) => walk(item, sectionId, `${path}.${at}`));
    if (typeof value !== 'object' || value === null) return;
    const object = value as Record<string, unknown>;
    if (typeof object.sample === 'string') {
      out.push({ sectionId, path, sample: object });
      return;
    }
    for (const [key, inner] of Object.entries(object)) walk(inner, sectionId, path === '' ? key : `${path}.${key}`);
  };
  const root = examples as { site?: unknown; sections?: Record<string, unknown> };
  walk(root.site, 'site', '');
  for (const [sectionId, section] of Object.entries(root.sections ?? {})) walk(section, sectionId, '');
  return out;
}

/**
 * The rule a path of the wording answers to, as the validation reaches it: "steps.0.photo" is the rule "steps.*.photo". An item of a
 * list ends the path too ("photos.0" is "photos.*", issue #352: the gallery of the Plumber): read by no rule before, a sample or a gap
 * there was neither held to its rule nor reported.
 */
function ruleOf(starter: Starter, sectionId: string, path: string): FieldRule | undefined {
  const rules = sectionId === 'site' ? SITE_RULES : SECTION_RULES[starter.design.sections.find((section) => section.id === sectionId)!.type].fields;
  return rules.find((rule) => rule.path === path.replace(/\.\d+(?=\.|$)/g, '.*'));
}

/** What a layout's `Photo` part is given, as the path of its section's wording that it reads. */
const READS: Record<string, string> = {
  'hero.photo': 'photo', 'about.photo': 'photo', 'step.photo': 'steps.*.photo', 'item.photo': 'items.*.photo', 'featured.photo': 'items.*.photo', 'person.photo': 'team.*.photo',
  'cta.photo': 'photo', 'contact.photo': 'photo', 'footer.photo': 'photo',
};

/**
 * The photo slots a layout draws, as the paths of its section's wording. Read from the layout's own source: every
 * photograph it draws comes through its `Photo` part. A logo is a brand's mark and not a photograph, so the logo of
 * the site and the logos of a trust section are not slots a sample fills.
 */
function slotsOf(type: string, layout: number): string[] {
  const source = readFileSync(join(ROOT, 'src', 'site', 'sections', type, String(layout), 'index.tsx'), 'utf8');
  const read = [...source.matchAll(/<Photo\s[^>]*?\bphoto=\{([^}]+)\}/g)].map((found) => found[1]!.trim());
  return [...new Set(read.flatMap((expression) => {
    if (expression === 'site.logo' || expression === 'logo') return [];
    if (['photo', 'before', 'after'].includes(expression)) return [type === 'gallery' ? 'photos.*' : 'photo'];
    const path = READS[expression];
    return path ? [path] : [];
  }))];
}

/** The photo slots of a design: every one its layouts draw, with the section it is in. */
const slotsOfDesign = (starter: Starter): { sectionId: string; path: string }[] =>
  starter.design.sections.flatMap((section) => slotsOf(section.type, section.layout).map((path) => ({ sectionId: section.id, path })));

/** Whether the wording at a path holds something: "steps.*.photo" holds when any step does. */
function filled(wording: unknown, path: string): boolean {
  let at: unknown[] = [wording];
  for (const key of path.split('.')) {
    at = at.flatMap((value) => (key === '*' ? (Array.isArray(value) ? value : []) : [typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined]));
  }
  return at.some((value) => typeof value === 'object' && value !== null);
}

/** What is wrong with the samples of designs: one that does not stand in a photo slot, that names no photograph of the set or one of another industry, whose description is not the set's, or a photo slot of a design that holds none. Nothing wrong gives an empty list. */
async function sampleFaults(starters: Starter[]): Promise<string[]> {
  const set = new Map((await sampleSet()).map((photo) => [photo.name, photo] as const));
  const out: string[] = [];
  for (const starter of starters) {
    for (const { sectionId, path, sample } of samplesIn(starter.examples)) {
      const rule = ruleOf(starter, sectionId, path);
      const name = String(sample.sample);
      if (!rule || rule.type !== 'photo') out.push(`${starter.id} ${sectionId}:${path}: a sample stands where the rules want no photograph`);
      const photo = set.get(name);
      if (!photo) out.push(`${starter.id} ${sectionId}:${path}: there is no photograph "${name}" in the sample set`);
      else {
        if (!name.startsWith(`${starter.industry}-`)) out.push(`${starter.id} ${sectionId}:${path}: "${name}" is a photograph of another industry`);
        if (sample.alt !== photo.alt) out.push(`${starter.id} ${sectionId}:${path}: its description is not the set's`);
      }
      const focus = sample.focus as { x: number; y: number } | undefined;
      if (focus && ![focus.x, focus.y].every((n) => Number.isFinite(n) && n >= 0 && n <= 100)) out.push(`${starter.id} ${sectionId}:${path}: its focus is not a point in the frame`);
    }
    const sections = (starter.examples as unknown as { sections: Record<string, Record<string, unknown>> }).sections;
    for (const { sectionId, path } of slotsOfDesign(starter)) {
      if (!filled(sections[sectionId] ?? {}, path)) out.push(`${starter.id} ${sectionId}:${path}: the layout draws a photograph and the design gives none`);
    }
  }
  return out;
}

/** Whether a design carries a photograph, and whether its hero shows one: read from its examples. */
const carries = (starter: Starter): boolean => samplesIn(starter.examples).length > 0;
const heroOf = (starter: Starter) => starter.design.sections.find((section) => section.type === 'hero')!;
const heroShows = (starter: Starter): boolean => samplesIn({ sections: { hero: starter.examples.sections[heroOf(starter).id] } }).length > 0;

/**
 * Where the designs and the lists above disagree. A design that carries no photograph and is not named among those
 * that carry none, or one that is named and carries one; a design whose hero shows no photograph and is not named
 * among those, or one that is named, carries photographs and has a hero that draws one (so its slot is simply
 * empty), or one that is named whose hero shows a photograph now. Nothing wrong gives an empty list.
 */
function listFaults(starters: Starter[]): string[] {
  const out: string[] = [];
  for (const starter of starters) {
    const carried = carries(starter);
    if (!carried && !CARRYING_NONE.includes(starter.id)) out.push(`${starter.id} carries no photograph and is not named among those that carry none`);
    if (carried && CARRYING_NONE.includes(starter.id)) out.push(`${starter.id} carries a photograph now: take it off CARRYING_NONE`);
    const shown = heroShows(starter);
    const named = NONE_IN_THE_HERO.includes(starter.id);
    if (!shown && !named) out.push(`${starter.id} shows no photograph in its hero and is not named among those that show none`);
    if (!shown && named && carried && !HEROES_WITHOUT_A_PHOTO.includes(heroOf(starter).layout)) out.push(`${starter.id} is named as showing none in its hero, but its hero draws one and the design carries photographs: its slot is empty`);
    if (shown && named) out.push(`${starter.id} shows a photograph in its hero now: take it off NONE_IN_THE_HERO`);
  }
  return out;
}

// ---------- the browser's work with a photograph, doubled ----------

/** The browser's work with a photograph, written down: one size, a thumbnail written at each quality until it fits, and a photograph it may not be able to read. */
function doubleBrowser(given: { width: number; height: number; unreadable?: boolean }): { encoder: Encoder; writes: { width: number; height: number }[] } {
  const writes: { width: number; height: number }[] = [];
  const encoder: Encoder = {
    async decode() {
      if (given.unreadable) throw new Error('The source image could not be decoded.');
      return { width: given.width, height: given.height, close: () => undefined } as ImageBitmap;
    },
    format: async () => 'image/webp',
    async encode(_source, width, height, type) {
      writes.push({ width, height });
      return new Blob([new Uint8Array(1000)], { type });
    },
  };
  return { encoder, writes };
}

/** A photograph of the set as the page gets it from the server. */
const fromDisk = async (name: string): Promise<Blob> => new Blob([new Uint8Array(readFileSync(join(ROOT, 'src', 'site', 'starters', 'samples', `${name}.webp`)))], { type: 'image/webp' });

const kept: string[] = [];
afterEach(() => {
  for (const id of kept.splice(0)) dropPhoto(id);
});
/** Forgets every photograph of the store when the test ends. */
const remember = (ids: readonly string[]): void => {
  kept.push(...ids);
};

describe('the format: a starting design may carry sample photographs (issue #350)', () => {
  it('names a sample only where the rules want a photograph, each of its own industry and with the set\'s description, and gives one to every photo slot its layouts draw', async () => {
    expect(await sampleFaults(GIVEN)).toEqual([]);
    // The one left to its designer carries none on this branch: its empty slot is its designer's to fill from this set.
    for (const starter of STARTERS.filter((design) => LEFT_TO_THEIR_DESIGNERS.includes(design.id))) expect(samplesIn(starter.examples), starter.id).toEqual([]);

    // Known-bad: a sample put on a headline.
    const onAHeadline = withExamples(one('home-services/2'), (sections) => void (sections.hero!.headline = { sample: 'home-services-1', alt: 'A garden' }));
    expect(await sampleFaults([onAHeadline])).toEqual(['home-services/2 hero:headline: a sample stands where the rules want no photograph', "home-services/2 hero:headline: its description is not the set's"]);
    // Known-bad: a photograph that is not in the set, and one of another industry.
    expect(await sampleFaults([withExamples(one('home-services/2'), (sections) => void (sections.hero!.photo = { sample: 'home-services-99', alt: 'A gardener in green overalls wheeling a barrow across a lawn' }))])).toEqual(['home-services/2 hero:photo: there is no photograph "home-services-99" in the sample set']);
    expect(await sampleFaults([withExamples(one('home-services/2'), (sections) => void (sections.hero!.photo = { sample: 'food-1', alt: 'A gardener in green overalls wheeling a barrow across a lawn' }))])).toEqual([
      'home-services/2 hero:photo: "food-1" is a photograph of another industry',
      "home-services/2 hero:photo: its description is not the set's",
    ]);
    // Known-bad: a slot the layout draws, left empty.
    expect(await sampleFaults([withExamples(one('home-services/2'), (sections) => void delete sections.hero!.photo)])).toEqual(['home-services/2 hero:photo: the layout draws a photograph and the design gives none']);
    // Known-bad for the rule of an item of a list (issue #352): a sample on the name of an offer of the Plumber stands at "items.0.name", and is read by the rule of the list.
    const onAName = withExamples(one('home-services/1'), (sections) => void (sections.offers!.items = [{ name: { sample: 'home-services-9', alt: "A person's hands tightening the waste pipe under a white basin by hand" } }]));
    expect(await sampleFaults([onAName])).toEqual(['home-services/1 offers:items.0.name: a sample stands where the rules want no photograph']);
  });

  it('names the designs still without their photographs, so that whoever redesigns them knows whose turn it is: three carry none, and seven show none in their hero', () => {
    expect(listFaults(STARTERS)).toEqual([]);
    // Seventeen carry photographs; the list is spelled out, so a design that loses them or gains them is seen here too.
    expect(STARTERS.filter(carries).map((starter) => starter.id).sort()).toEqual(['auto/1', 'auto/2', 'beauty/1', 'beauty/2', 'creative-events/1', 'creative-events/2', 'food/2', 'health/1', 'health/2', 'home-services/1', 'home-services/2', 'pets/2', 'professional/1', 'professional/2', 'retail/2', 'teaching/1', 'teaching/2']);
    expect(STARTERS.filter((starter) => !carries(starter)).map((starter) => starter.id).sort()).toEqual(CARRYING_NONE);
    expect(STARTERS.filter((starter) => !heroShows(starter)).map((starter) => starter.id).sort()).toEqual(NONE_IN_THE_HERO);
    // Known-bad: a design that has its photograph loses it.
    const lost = withExamples(one('home-services/2'), (sections) => void delete sections.hero!.photo);
    expect(listFaults(insteadOf(lost))).toEqual(['home-services/2 carries no photograph and is not named among those that carry none', 'home-services/2 shows no photograph in its hero and is not named among those that show none']);
    // Known-bad: a design named as carrying none is given one. It must come off both lists, and the reading says so. (Until issue #352 this was the Plumber,
    // `home-services/1`, which now carries its photographs; the restaurant, still left to its designer, stands in its place.)
    const given = withExamples(one('food/1'), (sections) => void (sections.hero!.photo = { sample: 'food-1', alt: 'Wine glasses, cutlery and menus on a restaurant table in warm evening light' }));
    expect(listFaults(insteadOf(given))).toEqual(['food/1 carries a photograph now: take it off CARRYING_NONE', 'food/1 shows a photograph in its hero now: take it off NONE_IN_THE_HERO']);
  });

  it('changes nothing for a wording that carries no sample: the rules read a photograph by its id as before, and read no sample in a client\'s wording', () => {
    const { design: page, content: wording } = projectInput();
    expect(JSON.stringify(wording)).not.toContain('"sample"');
    const hero = page.sections.find((section) => section.type === 'hero')!;
    const before = validateContent(wording, page);
    expect(before.some((issue) => issue.sectionId === hero.id && issue.path === 'photo')).toBe(false);
    // The format reading accepts a sample in the examples of a starting design alone: in a client's wording the slot reads as empty, as it did before the name existed.
    const withASample = structuredClone(wording) as unknown as { sections: Record<string, Record<string, unknown>> };
    withASample.sections[hero.id]!.photo = { sample: 'home-services-1', alt: 'A garden' };
    expect(validateContent(withASample as unknown as typeof wording, page)).toEqual(expect.arrayContaining([expect.objectContaining({ sectionId: hero.id, path: 'photo', code: 'REQUIRED' })]));
  });
});

describe('applyStarter', () => {
  /**
   * The uses of the samples of a wording, slot by slot: the n-th slot that names a photograph is the n-th use that names it, for
   * `withSamples` walks the examples as `samplesIn` does. One photograph may stand in two slots of a design (the Plumber names
   * `home-services-11` in its hero and in its note, issue #352), and the two are two photos with an id each: matched by name and
   * description alone, both slots found the first use and read as sharing its id.
   */
  const usesInOrder = (applied: ReturnType<typeof applyStarter>, starter: Starter): SampleUse[] => {
    const taken = new Map<string, number>();
    return samplesIn(starter.examples).map(({ sample }) => {
      const key = `${String(sample.sample)}\u0000${String(sample.alt)}`;
      const nth = taken.get(key) ?? 0;
      taken.set(key, nth + 1);
      return applied.samples.filter((use) => use.sample === sample.sample && use.alt === sample.alt)[nth]!;
    });
  };

  /** Where two slots of a wording share the id of a photograph: each slot after the first that holds an id already read. Nothing wrong gives an empty list. */
  const sharedIds = (applied: ReturnType<typeof applyStarter>, starter: Starter): string[] => {
    const first = new Map<string, string>();
    const out: string[] = [];
    for (const [at, { sectionId, path }] of samplesIn(starter.examples).entries()) {
      const id = usesInOrder(applied, starter)[at]!.photoId;
      if (first.has(id)) out.push(`${starter.id} ${sectionId}:${path} shares the id of ${first.get(id)}`);
      else first.set(id, `${sectionId}:${path}`);
    }
    return out;
  };

  it('gives every sample an id of its own, writes it down for the builder, and makes the wording hold it as any photograph', () => {
    for (const starter of GIVEN) {
      const before = JSON.stringify(starter.examples);
      const applied = applyStarter(starter);
      // The starter itself is never changed.
      expect(JSON.stringify(starter.examples), starter.id).toBe(before);
      const named = samplesIn(starter.examples);
      expect(applied.samples, starter.id).toHaveLength(named.length);
      expect(sharedIds(applied, starter), starter.id).toEqual([]);
      for (const [at, { sample }] of named.entries()) {
        const use = usesInOrder(applied, starter)[at]!;
        // The wording and the examples hold the photograph under that id, with its description; its point in frame is kept.
        expect(JSON.stringify(applied.content).includes(`"photoId":"${use.photoId}","alt":"${use.alt}"`), `${starter.id} ${use.sample}`).toBe(true);
        expect(JSON.stringify(applied.examples).includes(`"photoId":"${use.photoId}"`), `${starter.id} ${use.sample}`).toBe(true);
        if (sample.focus) expect(use.focus, `${starter.id} ${use.sample}`).toEqual(sample.focus);
      }
      // No sample is left in the wording, and where the rules want a photograph the wording is complete.
      expect(JSON.stringify(applied.content), starter.id).not.toContain('"sample"');
      expect(validateContent(applied.content, applied.design).filter((issue) => ruleOf(starter, issue.sectionId, issue.path)?.type === 'photo'), starter.id).toEqual([]);
    }
    // Known-bad: a wording from which a photograph is taken no longer holds it, and the design's own still does.
    const applied = applyStarter(one('home-services/2'));
    const { photoId } = applied.samples[0]!;
    expect(JSON.stringify(withoutPhotos(applied.content, [photoId])).includes(`"photoId":"${photoId}"`)).toBe(false);
    expect(JSON.stringify(applied.content).includes(`"photoId":"${photoId}"`)).toBe(true);
    // Known-bad, for one photograph in two slots: the Plumber's use for its note given the id of the use for its hero. The two slots then share one id, and the reading says so.
    const plumber = one('home-services/1');
    const whole = applyStarter(plumber);
    const [hero, note] = usesInOrder(whole, plumber);
    expect([hero!.sample, note!.sample]).toEqual(['home-services-11', 'home-services-11']);
    expect(hero!.photoId).not.toBe(note!.photoId);
    const shared = { ...whole, samples: whole.samples.map((use) => (use.photoId === note!.photoId ? { ...use, photoId: hero!.photoId } : use)) };
    expect(sharedIds(shared, plumber)).toEqual(['home-services/1 about:photo shares the id of hero:photo']);
    // Known-bad, for the rule of an item that ends a path: a photograph of the Plumber's gallery missing from its wording is a gap of a photo slot, read by the rule of the list ("photos.*"). By no rule before, the wording read as complete.
    const gallery = whole.content.sections.gallery as unknown as { photos: unknown[] };
    const gap = { ...whole.content, sections: { ...whole.content.sections, gallery: { ...gallery, photos: [undefined, ...gallery.photos.slice(1)] } } } as unknown as Content;
    expect(validateContent(gap, whole.design).filter((issue) => ruleOf(plumber, issue.sectionId, issue.path)?.type === 'photo').map((issue) => `${issue.sectionId}:${issue.path}`)).toEqual(['gallery:photos.0']);
  });

  it('changes nothing for a design that carries no sample', () => {
    const applied = applyStarter(testStarter);
    expect(applied.samples).toEqual([]);
    expect(applied.content.sections['faq']).toEqual(applied.examples.sections['faq']);
    expect(applied.content.site).toEqual({ businessName: '' });
    expect(JSON.stringify(applied.content)).not.toContain('photoId');
  });
});

describe('the preview', () => {
  it('shows each sample photograph of a design in its slot, with its description, and no quiet slot where a photograph stands', () => {
    for (const starter of GIVEN) {
      const applied = applyStarter(starter);
      const page = previewDocument({ design: applied.design, content: applied.content, examples: applied.examples, marks: builderMarks(applied.design), photoUrl: (id) => `blob:${id}` });
      for (const use of applied.samples) {
        expect(page, `${starter.id} ${use.sample}`).toContain(`src="blob:${use.photoId}"`);
        expect(page, `${starter.id} ${use.sample}`).toContain(`alt="${use.alt}"`);
      }
      // No slot of the design is left a quiet slot: the class of the quiet slot is written on an element alone, never followed by a quote in the page's styles.
      expect(page.includes('ui-photo-placeholder"'), `${starter.id}: every slot has its photograph`).toBe(false);
    }
  });

  it('keeps the mark of a slot a design leaves empty: the quiet slot with the words of the builder, and the grey placeholder without them', () => {
    const bare = withExamples(one('home-services/2'), (sections) => void delete sections.hero!.photo);
    const applied = applyStarter(bare);
    expect(applied.samples).toEqual([]);
    const inTheBuilder = previewDocument({ design: applied.design, content: applied.content, examples: applied.examples, marks: builderMarks(applied.design), photoUrl: () => 'blob:none' });
    expect(inTheBuilder).toContain(`data-ph-word="${WORDS.photo}"`);
    expect(inTheBuilder).toContain('ui-photo-placeholder"');
    // As a visitor of the finished site sees it: the grey placeholder of a download, and no words.
    const asAVisitor = previewDocument({ design: applied.design, content: applied.content });
    expect(asAVisitor).not.toContain('data-ph-word');
    expect(asAVisitor).toContain('placeholder-');
    // Known-bad for the reading of the design as it is: the same page with its photograph has no quiet slot.
    const whole = applyStarter(one('home-services/2'));
    expect(previewDocument({ design: whole.design, content: whole.content, examples: whole.examples, marks: builderMarks(whole.design), photoUrl: (id) => `blob:${id}` }).includes('ui-photo-placeholder"')).toBe(false);
  });
});

describe('the photo store', () => {
  it('keeps each sample under the id its wording knows it by, as a draft\'s master is kept: the file as it is, with a thumbnail, and an address of the browser', async () => {
    const applied = applyStarter(one('food/2'));
    const ids = applied.samples.map((use) => use.photoId);
    remember(ids);
    const asked: string[] = [];
    const browser = doubleBrowser({ width: 1200, height: 800 });
    expect(await keepSamples(applied.samples, async (name) => (asked.push(name), fromDisk(name)), browser.encoder)).toEqual([]);
    expect(asked).toEqual(applied.samples.map((use) => use.sample));
    for (const use of applied.samples) {
      const held = photo(use.photoId)!;
      expect(held, use.sample).toBeDefined();
      expect(new Uint8Array(await held.blob.arrayBuffer())).toEqual(new Uint8Array(await (await fromDisk(use.sample)).arrayBuffer()));
      expect([held.width, held.height, use.sample]).toEqual([1200, 800, use.sample]);
      expect(held.bytes).toBe(held.blob.size);
      expect(held.thumb.type).toBe('image/webp');
      expect(photoUrl(use.photoId)).toMatch(/^blob:/);
    }
    // The thumbnail is 320 on its longest side, written once: the file is small enough at the first quality.
    expect(browser.writes).toEqual(applied.samples.map(() => ({ width: 320, height: 213 })));
    // What the local draft keeps holds the file, with its description and its point in frame.
    const drafted = draftPhotos(applied.content);
    for (const use of applied.samples) expect(drafted[use.photoId]).toEqual({ file: photo(use.photoId)!.blob, alt: use.alt, ...(use.focus ? { focus: use.focus } : {}) });
    // Keeping them again asks for nothing twice.
    asked.length = 0;
    expect(await keepSamples(applied.samples, async (name) => (asked.push(name), fromDisk(name)), browser.encoder)).toEqual([]);
    expect(asked).toEqual([]);
    // Known-bad: an id the store was never given.
    expect(photo('never-kept')).toBeUndefined();
  });

  it('answers the samples that could not be loaded, and keeps the others', async () => {
    const uses: SampleUse[] = [
      { photoId: 'sample-a', sample: 'health-1', alt: 'A' },
      { photoId: 'sample-b', sample: 'health-2', alt: 'B' },
    ];
    remember(uses.map((use) => use.photoId));
    const noSecond = async (name: string): Promise<Blob> => (name === 'health-2' ? Promise.reject(new Error('404')) : fromDisk(name));
    // A browser that cannot read the first, and a second file that is not there: neither is kept, and both are answered.
    expect(await keepSamples(uses, noSecond, doubleBrowser({ width: 1200, height: 800, unreadable: true }).encoder)).toEqual(['sample-a', 'sample-b']);
    expect(photo('sample-a')).toBeUndefined();
    // With a browser that reads: the first is kept, and the second answered.
    expect(await keepSamples(uses, noSecond, doubleBrowser({ width: 1200, height: 800 }).encoder)).toEqual(['sample-b']);
    expect(photo('sample-a')).toBeDefined();
    expect(photo('sample-b')).toBeUndefined();
  });

  it('reads a master of the set as any master: `photoOf` keeps the file and writes a thumbnail of 320', async () => {
    const browser = doubleBrowser({ width: 1200, height: 800 });
    const made = await photoOf(await fromDisk('retail-1'), browser.encoder);
    expect(made.blob.type).toBe('image/webp');
    expect([made.width, made.height, made.bytes]).toEqual([1200, 800, made.blob.size]);
    expect(browser.writes).toEqual([{ width: 320, height: 213 }]);
  });
});

describe('choosing a starting design', () => {
  afterEach(() => {
    starterId.value = undefined;
    industry.value = undefined;
  });

  it('keeps the sample photographs first, then starts the design with them in its wording', async () => {
    const gardener = one('home-services/2');
    const order: string[] = [];
    const before = { step: step.value, content: content.value };
    let given: readonly SampleUse[] = [];
    await startFromStarter(gardener, async (uses) => {
      given = uses;
      order.push('kept');
      // Nothing of the visit has changed while the photographs are kept.
      expect({ step: step.value, content: content.value }).toEqual(before);
      return [];
    });
    order.push('started');
    expect(order).toEqual(['kept', 'started']);
    remember(given.map((use) => use.photoId));
    expect(given.map((use) => use.sample)).toEqual(['home-services-1']);
    expect(starterId.value).toBe('home-services/2');
    expect(industry.value).toBe('home-services');
    expect(step.value).toBe('design');
    expect(design.value.starter).toBe('home-services/2');
    // The wording names the photograph under the id the keep was given, in the slot the design gives it.
    expect(photosIn(content.value).map((ref) => ref.photoId)).toEqual([given[0]!.photoId]);
    const hero = content.value.sections['hero'] as unknown as Record<string, unknown>;
    expect(Object.keys(hero)).toEqual(Object.keys(applyStarter(gardener).content.sections['hero'] as object));
    expect(hero.photo).toEqual(given[0]!.photoId === undefined ? undefined : { photoId: given[0]!.photoId, alt: given[0]!.alt, focus: { x: 45, y: 50 } });
  });

  it('leaves out of the wording a sample that could not be kept, so its slot is empty with its mark', async () => {
    const gardener = one('home-services/2');
    // Every photograph is answered as not kept.
    await startFromStarter(gardener, async (uses) => uses.map((use) => use.photoId));
    expect(photosIn(content.value)).toEqual([]);
    expect(content.value.sections['hero']).toEqual({ ...applyStarter(gardener).content.sections['hero'], photo: undefined });
  });

  it('leaves out a photograph of a gallery that could not be kept too: its place stays in the list, empty, as the photo picker leaves one it empties (issue #352)', async () => {
    // The Plumber's third photograph is the first of its gallery: an item of a list, not a field of a section. The ids are the ones `startFromStarter` gives, which it hands to the keep.
    const plumber = one('home-services/1');
    let uses: readonly SampleUse[] = [];
    await startFromStarter(plumber, async (given) => {
      uses = given;
      return [given[2]!.photoId];
    });
    const lost = uses[2]!;
    const others = uses.filter((use) => use.photoId !== lost.photoId);
    expect(lost.sample).toBe('home-services-9');
    const photos = (content.value.sections['gallery'] as unknown as { photos: unknown[] }).photos;
    expect(photos).toHaveLength(3);
    expect(photos[0]).toBeUndefined();
    // The wording names the four others and not the lost one (its sections stand in the order of the design, so the ids are compared as a set).
    expect(photosIn(content.value).map((ref) => ref.photoId).sort()).toEqual(others.map((use) => use.photoId).sort());
    // The other slots of the design, the hero's photograph and the one its note names, are as they were.
    expect((content.value.sections['hero'] as unknown as { photo: { photoId: string } }).photo.photoId).toBe(uses[0]!.photoId);
    expect((content.value.sections['about'] as unknown as { photo: { photoId: string } }).photo.photoId).toBe(uses[1]!.photoId);
    // Known-bad: the same wording with the photograph nobody kept put back in its place in the gallery. The reading, which asks whether the wording names it, says it does.
    const putBack = { ...content.value, sections: { ...content.value.sections, gallery: { ...content.value.sections['gallery'], photos: [{ photoId: lost.photoId, alt: lost.alt }, ...photos.slice(1)] } } } as unknown as Content;
    expect(photosIn(putBack).map((ref) => ref.photoId)).toContain(lost.photoId);
    expect(photosIn(content.value).map((ref) => ref.photoId)).not.toContain(lost.photoId);
  });

  it('starts a design without samples as it did before', async () => {
    await startFromStarter(testStarter, async () => []);
    expect(starterId.value).toBe('test/1');
    expect(step.value).toBe('design');
    expect(JSON.stringify(content.value)).not.toContain('photoId');
  });
});

describe('the card', () => {
  it('is drawn as a visitor of the finished site sees the design: its photographs, no underlined example, no words in a slot, and the card\'s name for the business', () => {
    for (const starter of STARTERS) {
      const applied = applyStarter(starter);
      const page = cardDocument(applied, starter.name, (id) => `blob:${id}`);
      // A mark is read on an element (`data-sample=""`), never in the page's styles, which name it.
      expect(page, starter.id).not.toContain('data-sample=""');
      expect(page, starter.id).not.toContain(`data-ph-word="${WORDS.photo}"`);
      expect(page, starter.id).not.toContain(WORDS.businessName);
      expect(page, starter.id).toContain(starter.name);
      for (const use of applied.samples) expect(page, `${starter.id} ${use.sample}`).toContain(`src="blob:${use.photoId}"`);
      // A design that has a photograph for every slot shows no quiet slot.
      if (!LEFT_TO_THEIR_DESIGNERS.includes(starter.id)) expect(page.includes('ui-photo-placeholder"'), `${starter.id}: every slot has its photograph`).toBe(false);
      // Known-bad: the builder's own document of the same design, with its marks, is not clean.
      const inTheBuilder = previewDocument({ design: applied.design, content: applied.content, examples: applied.examples, marks: builderMarks(applied.design) });
      expect(inTheBuilder.includes('data-sample=""') || inTheBuilder.includes(`data-ph-word="${WORDS.photo}"`), starter.id).toBe(true);
    }
  });
});

describe('a download', () => {
  /**
   * The project of a design as the admin writes it: a rendition of every photograph at every shape, and the samples
   * named as the admin names them, by their bytes. `nothingElseToFix` is a download with nothing else for the check to
   * list, built as tests/generated/checks.test.ts builds one that passes: no example marked, no legal page, and the
   * email address typed. With `renditionsGiven` false no photograph is cut, so every slot gets the grey placeholder.
   */
  async function downloadOf(starter: Starter, nothingElseToFix = false, renditionsGiven = true): Promise<{ files: ProjectFile[]; samples: { photoId: string; name: string; alt: string }[] }> {
    const applied = applyStarter(starter);
    const base = projectInput();
    const set = await sampleSet();
    const samples = applied.samples.map((use) => ({ photoId: use.photoId, name: use.sample, alt: set.find((photo) => photo.name === use.sample)!.alt }));
    const renditions = renditionsGiven ? samples.flatMap((one) => Object.values(PHOTO_SHAPES).flatMap((shape) => shape.srcset.map((width) => ({ photoId: one.photoId, shapeId: shape.id, width, data: TEST_WEBP })))) : [];
    const site = { ...applied.content.site, businessName: base.content.site.businessName, ...(nothingElseToFix ? { email: base.content.site.email } : {}) };
    const files = await generateProject({ ...base, design: applied.design, content: { ...applied.content, site }, examples: nothingElseToFix ? undefined : applied.examples, legal: nothingElseToFix ? false : undefined, renditions, samples: renditionsGiven ? samples : [] });
    return { files, samples };
  }
  const pathsOf = (files: ProjectFile[]): string[] => files.map((file) => file.path).sort();
  const textIn = (files: ProjectFile[], path: string): string => textOf(files.find((file) => file.path === path)!.data);

  /** What `check-site.mjs` says of a download written to a folder of its own: how it ended, and what it printed. */
  function checked(files: ProjectFile[]): { status: number | null; printed: string } {
    const dir = writeProject(mkdtempSync(join(tmpdir(), 'wc-350-')), files);
    try {
      const run = spawnSync(process.execPath, ['check-site.mjs'], { cwd: dir, encoding: 'utf8' });
      return { status: run.status, printed: `${run.stdout}${run.stderr}` };
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it('carries each sample photograph like any other, and HANDOFF.md names them under one line of their own', async () => {
    const { files, samples } = await downloadOf(one('food/2'));
    const home = textIn(files, 'public/index.html');
    const handoff = textIn(files, 'HANDOFF.md');
    expect(samples).toHaveLength(3);
    // The line plan.md G.5 quotes, on a line of its own, with the client's confirmation on the next line.
    expect(handoff).toContain('\nPhotographs from the sample set (Unsplash licence): keep, or replace with the client\'s own.\nThe client confirms that they may be used, as for every photograph.\n\n');
    for (const one of samples) {
      expect(pathsOf(files).some((path) => path.startsWith(`public/images/${one.photoId}-`)), one.name).toBe(true);
      expect(home, one.name).toContain(`images/${one.photoId}-`);
      expect(handoff, one.name).toContain(`- ${one.name}, "${one.alt}": public/images/${one.photoId}-`);
    }
    // A sample photograph is a licensed photograph, not a placeholder: no grey file is written, and nothing of it is to fix.
    expect(pathsOf(files).filter((path) => path.includes('placeholder-'))).toEqual([]);
    expect(handoff).not.toContain('grey placeholder photo');
  });

  it('and check-site.mjs exits 0 on a download that carries sample photographs and nothing else to fix: it passes over them', async () => {
    // Every design that carries a sample photograph, one download each; and there are some, so the reading reads something.
    const carrying = STARTERS.filter(carries);
    expect(carrying.length).toBeGreaterThan(0);
    for (const starter of carrying) {
      const { files, samples } = await downloadOf(starter, true);
      expect(samples.length, starter.id).toBeGreaterThan(0);
      expect(pathsOf(files).filter((path) => path.includes('placeholder-')), starter.id).toEqual([]);
      const { status, printed } = checked(files);
      expect(status, `${starter.id}\n${printed}`).toBe(0);
      expect(printed.trim(), starter.id).toBe('OK. Nothing is left to fix before launch.');
    }
  });

  it('says that there are none when a download carries none, and a slot left empty is as it was: the grey placeholder, named in HANDOFF.md and by the check', async () => {
    expect(textIn((await downloadOf(testStarter)).files, 'HANDOFF.md')).toContain('Photographs from the sample set: none.');
    // Known-bad: a download whose wording names a photograph nobody gave writes the grey placeholder there, as before.
    const base = projectInput();
    const applied = applyStarter(one('home-services/2'));
    const without = await generateProject({ ...base, design: applied.design, content: applied.content, examples: applied.examples, renditions: [] });
    expect(pathsOf(without).some((path) => path.includes('placeholder-'))).toBe(true);
    expect(textIn(without, 'HANDOFF.md')).toContain('grey placeholder photo');
    // Known-bad for the reading above: the same download with nothing else to fix, but its photograph not cut. The
    // placeholder alone makes the check exit 1, and nothing else is listed.
    const uncropped = await downloadOf(one('home-services/2'), true, false);
    expect(textIn(uncropped.files, 'HANDOFF.md')).toContain('grey placeholder photo');
    const { status, printed } = checked(uncropped.files);
    expect(status).toBe(1);
    expect(printed).toContain('a placeholder photo');
    expect(printed).not.toContain('still example wording');
    expect(printed).not.toContain('not set');
  });
});
