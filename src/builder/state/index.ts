import { computed, signal } from '@preact/signals';
import { catalog } from '../../site/contract/catalog';
import type { Content } from '../../site/spec/content';
import { validateDesign, type Design, type DesignError, type SectionInstance, type SectionType } from '../../site/spec/design';
import { validateContent, type ContentIssue } from '../../site/spec/validate';
import type { Starter } from '../../site/starters/types';
import type { ApiConfig } from '../../shared/api';
import { blankDesign, ruleExamples } from '../blank';
import { builderMarks } from '../marks';
import { rulesOf, stepOfIssue } from '../content/rules';
import { keepSamples } from '../photos/store';
import { addSection, applyStarter, withoutPhotos, type SampleUse } from './actions';

/** The start page, then the four steps: the design, the wording, the photos (issue #234), and the review. The tests look the steps up by their headings: "Design", "Your wording", "Your photos", "Review and send". */
export type Step = 'start' | 'design' | 'wording' | 'photos' | 'review';
export type Device = 'desktop' | 'tablet' | 'phone';

// The state of the builder, one signal per thing the page shows.

export const design = signal<Design>(blankDesign());
export const content = signal<Content>({ site: { businessName: '' }, sections: {} });
/** The example wording the design started from, to mark a marketing line that still shows it. */
export const examples = signal<Content | undefined>(undefined);
/** The outline of a design: its sections by id and type, and nothing else about them. */
const outline = computed(() => design.value.sections.map((section) => `${section.id}:${section.type}`).join(' '));
/**
 * The marks of what the design leaves empty, which the preview shows in the empty slots (issue #235). They are worked
 * out from the outline alone, and stay the same object while the outline does: a change of layout or of wording keeps
 * them, so the preview draws again the one section that changed and no other (a new object is a change every section
 * is drawn again for). What the marks say of a section needs nothing of it but its id and its type.
 */
export const emptyMarks = computed(() => {
  const sections = outline.value.split(' ').filter(Boolean).map((one) => {
    const [id, type] = one.split(':') as [string, SectionType];
    return { id, type, layout: 1 };
  });
  return builderMarks({ ...blankDesign(), sections });
});
export const starterId = signal<string | undefined>(undefined);
/** The industry group of the starting design, which the server keeps with the design (J.1). */
export const industry = signal<string | undefined>(undefined);
export const step = signal<Step>('start');
export const device = signal<Device>('desktop');
export const selectedSectionId = signal<string | undefined>(undefined);

// What the review step keeps (Task 3.6).

/** A design on the server: its id, and the token of its private link. */
export interface SavedDesign {
  id: string;
  token: string;
}

/** The design once it is saved on the server. `undefined` until the first save answers. */
export const saved = signal<SavedDesign | undefined>(undefined);
/** Whether the design was sent. */
export const sent = signal(false);

export interface Contact {
  name: string;
  email: string;
  phone: string;
}

/**
 * What the visitor typed on the review step, and the two boxes. Kept for this visit only: never written to the
 * browser's storage, and nothing is ticked in advance on the next visit.
 */
export const contact = signal<Contact>({ name: '', email: '', phone: '' });
export const agreed = signal(false);
export const marketingOptIn = signal(false);

/** What `GET /api/config` answered. `undefined` until it has, and still then when it could not: sending stays off. */
export const config = signal<ApiConfig | undefined>(undefined);

/** What is kept of a visit, so the next one can bring it back (draft.ts). */
export interface Saved {
  step: Step;
  design: Design;
  content: Content;
  examples: Content | null;
  starterId: string | null;
  selectedSectionId: string | null;
  device: Device;
  /** The design on the server, once it is saved: its token is kept with the draft, and nowhere else. */
  saved: SavedDesign | null;
  sent: boolean;
}

export function snapshot(): Saved {
  return {
    step: step.value,
    design: design.value,
    content: content.value,
    examples: examples.value ?? null,
    starterId: starterId.value ?? null,
    selectedSectionId: selectedSectionId.value ?? null,
    device: device.value,
    saved: saved.value ?? null,
    sent: sent.value,
  };
}

/** Brings back what was kept. A visit that was kept on the start page goes on with the design. A draft from before Task 3.6 was saved on no server. */
export function restore(visit: Saved): void {
  design.value = visit.design;
  content.value = visit.content;
  examples.value = visit.examples ?? undefined;
  starterId.value = visit.starterId ?? undefined;
  selectedSectionId.value = visit.selectedSectionId ?? undefined;
  device.value = visit.device;
  saved.value = visit.saved ?? undefined;
  sent.value = visit.sent === true;
  step.value = visit.step === 'start' ? 'design' : visit.step;
}

/** A design begun again: nothing of it is on the server, and nothing of the one before is carried over. */
function nothingSent(): void {
  saved.value = undefined;
  sent.value = false;
  saveFault.value = undefined;
  contact.value = { name: '', email: '', phone: '' };
  agreed.value = false;
  marketingOptIn.value = false;
}

/** "Start from scratch": the blank design and the wording its rules give as examples. */
export function startBlank(): void {
  const blank = blankDesign();
  const wording = ruleExamples(blank);
  design.value = blank;
  content.value = wording;
  examples.value = wording;
  starterId.value = undefined;
  industry.value = undefined;
  selectedSectionId.value = undefined;
  step.value = 'design';
  nothingSent();
}

/**
 * Adds a section of a type to the page, where `addSection` places it (Task 3.3), and gives it its wording: what
 * `ruleExamples` makes for it, as "Start from scratch" does. So a layout can read every list of the section, every
 * marketing line and interface field holds the field's own example, and every fact is empty. That wording is the
 * section's examples too, so a line that still shows it is marked as an example. A layout is always given the wording
 * of its section: a section added with none stopped the preview on the library's own `cta-1` (issue #212).
 * A type that cannot be added throws `InvalidDesign`, and nothing changes.
 */
export function addSectionWithWording(type: SectionType): SectionInstance {
  const next = addSection(design.value, type);
  const added = next.sections.find((section) => !design.value.sections.some((one) => one.id === section.id))!;
  const wording = structuredClone(ruleExamples(next).sections[added.id]!);
  // The wording is in place before the design holds the section, so nothing that draws the new design lacks it.
  content.value = { ...content.value, sections: { ...content.value.sections, [added.id]: wording } };
  const marks = examples.value ?? { site: { businessName: '' }, sections: {} };
  examples.value = { ...marks, sections: { ...marks.sections, [added.id]: structuredClone(wording) } };
  design.value = next;
  return added;
}

/**
 * Starts from a starting design: its design and its example wording. Its sample photographs are kept in the photo
 * store first (issue #350), as a draft's are before a visit is brought back, so that the preview never names a photo
 * the browser does not hold and the draft that is kept at once holds their files. A sample that could not be loaded
 * is left out of the wording: its slot is empty, with its mark, as a slot the visitor never filled.
 */
export async function startFromStarter(starter: Starter, keep: (uses: readonly SampleUse[]) => Promise<readonly string[]> = keepSamples): Promise<void> {
  const applied = applyStarter(starter);
  const lost = await keep(applied.samples);
  design.value = applied.design;
  content.value = lost.length === 0 ? applied.content : withoutPhotos(applied.content, lost);
  examples.value = applied.examples;
  starterId.value = starter.id;
  industry.value = starter.industry;
  selectedSectionId.value = undefined;
  step.value = 'design';
  nothingSent();
}

// A save the server refused (Task 3.6).

/** What is said at a place of which the page's own check says nothing. */
export const FAULT_MESSAGE = 'Change this and try again.';
/** The one line at the top of the step, when a save or a send was refused for the design or for the wording. */
export const FAULT_ALERT = {
  save: 'We could not save your design. Nothing you typed is lost.',
  send: 'We could not send your design. Nothing you typed is lost.',
} as const;

export type FaultPlace =
  | { readonly kind: 'design'; readonly path: string }
  | { readonly kind: 'content'; readonly sectionId: string; readonly path: string };

/** What a server refused of a save or of a send (J.1): its errors and its issues, and what each place held at the time. */
export interface SaveFault {
  errors: DesignError[];
  issues: ContentIssue[];
  doing: 'save' | 'send';
  /** The first error or issue, which the page brings into view. */
  first: FaultPlace;
  /** What each place held when the server refused it, as JSON, to know when the visitor has changed it. */
  seen: Record<string, string>;
}

export const saveFault = signal<SaveFault | undefined>(undefined);

/** The control an error's `path` names: `theme`, `colours`, or `sections.<n>` with whatever follows it. */
export const placeOf = (path: string): string => {
  if (path.startsWith('sections.')) return path.split('.').slice(0, 2).join('.');
  return path.startsWith('colours.') ? 'colours' : path;
};

/** What the page's own check says of a place of the design, `validateDesign`. A design on the page is always valid by that check, so this is usually nothing. */
export function designMessage(path: string): string {
  const result = validateDesign(design.value, catalog);
  return result.ok ? FAULT_MESSAGE : (result.errors.find((error) => error.path === path)?.message ?? FAULT_MESSAGE);
}

/** What the page's own check says of a place of the wording, `validateContent`: never what a server wrote. */
export function contentMessage(sectionId: string, path: string): string {
  return validateContent(content.value, design.value).find((issue) => issue.sectionId === sectionId && issue.path === path)?.message ?? FAULT_MESSAGE;
}

export interface Refusal {
  errors: DesignError[];
  issues: ContentIssue[];
  doing: 'save' | 'send';
}

function valueAt(root: unknown, path: string): unknown {
  let value = root;
  for (const key of path.split('.')) value = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[key] : undefined;
  return value;
}
const held = (place: FaultPlace): string => {
  const value = place.kind === 'design'
    ? valueAt(design.value, place.path)
    : valueAt(place.sectionId === 'site' ? content.value.site : content.value.sections[place.sectionId], place.path);
  return JSON.stringify(value) ?? 'undefined';
};
const keyOf = (place: FaultPlace): string => (place.kind === 'design' ? `design:${place.path}` : `content:${place.sectionId}:${place.path}`);
const placesOf = (errors: DesignError[], issues: ContentIssue[]): FaultPlace[] => [
  ...errors.map((error): FaultPlace => ({ kind: 'design', path: error.path })),
  ...issues.map((issue): FaultPlace => ({ kind: 'content', sectionId: issue.sectionId, path: issue.path })),
];

/** Shows a refusal on the step of its first error or issue: the design step, or the wording step or the photos step for an issue, by the rule at its place. Everything typed stays where it is. */
export function refuse(refusal: Refusal): void {
  const [first] = placesOf(refusal.errors, refusal.issues);
  if (!first) return;
  const seen: Record<string, string> = {};
  for (const place of placesOf(refusal.errors, refusal.issues)) seen[keyOf(place)] = held(place);
  saveFault.value = { ...refusal, first, seen };
  const rules = first.kind === 'content' ? rulesOf(first.sectionId, design.value) : undefined;
  step.value = first.kind === 'design' ? 'design' : rules && stepOfIssue({ path: first.path }, rules) === 'photos' ? 'photos' : 'wording';
}

/** Forgets a message at a place the visitor has changed since the refusal, and the whole refusal when nothing is left. */
export function forgetChangedFaults(): void {
  const fault = saveFault.value;
  if (!fault) return;
  const unchanged = (place: FaultPlace): boolean => held(place) === fault.seen[keyOf(place)];
  const errors = fault.errors.filter((error) => unchanged({ kind: 'design', path: error.path }));
  const issues = fault.issues.filter((issue) => unchanged({ kind: 'content', sectionId: issue.sectionId, path: issue.path }));
  if (errors.length === fault.errors.length && issues.length === fault.issues.length) return;
  const [first] = placesOf(errors, issues);
  saveFault.value = first ? { errors, issues, doing: fault.doing, first, seen: fault.seen } : undefined;
}
