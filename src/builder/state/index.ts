import { signal } from '@preact/signals';
import type { Content } from '../../site/spec/content';
import type { Design, SectionInstance, SectionType } from '../../site/spec/design';
import type { Starter } from '../../site/starters/types';
import { blankDesign, ruleExamples } from '../blank';
import { addSection, applyStarter } from './actions';

/** The start page, then the three steps. The tests look the steps up by their headings: "Design", "Your wording", "Review and send". */
export type Step = 'start' | 'design' | 'wording' | 'review';
export type Device = 'desktop' | 'tablet' | 'phone';

// The state of the builder, one signal per thing the page shows.

export const design = signal<Design>(blankDesign());
export const content = signal<Content>({ site: { businessName: '' }, sections: {} });
/** The example wording the design started from, to mark a marketing line that still shows it. */
export const examples = signal<Content | undefined>(undefined);
export const starterId = signal<string | undefined>(undefined);
export const step = signal<Step>('start');
export const device = signal<Device>('desktop');
export const selectedSectionId = signal<string | undefined>(undefined);

/** What is kept of one visit, so the next one can bring it back (draft.ts). */
export interface Saved {
  step: Step;
  design: Design;
  content: Content;
  examples: Content | null;
  starterId: string | null;
  selectedSectionId: string | null;
  device: Device;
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
  };
}

/** Brings back what was kept. A visit that was kept on the start page goes on with the design. */
export function restore(saved: Saved): void {
  design.value = saved.design;
  content.value = saved.content;
  examples.value = saved.examples ?? undefined;
  starterId.value = saved.starterId ?? undefined;
  selectedSectionId.value = saved.selectedSectionId ?? undefined;
  device.value = saved.device;
  step.value = saved.step === 'start' ? 'design' : saved.step;
}

/** "Start from scratch": the blank design and the wording its rules give as examples. */
export function startBlank(): void {
  const blank = blankDesign();
  const wording = ruleExamples(blank);
  design.value = blank;
  content.value = wording;
  examples.value = wording;
  starterId.value = undefined;
  selectedSectionId.value = undefined;
  step.value = 'design';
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

/** Starts from a starting design: its design and its example wording. */
export function startFromStarter(starter: Starter): void {
  const applied = applyStarter(starter);
  design.value = applied.design;
  content.value = applied.content;
  examples.value = applied.examples;
  starterId.value = starter.id;
  selectedSectionId.value = undefined;
  step.value = 'design';
}
