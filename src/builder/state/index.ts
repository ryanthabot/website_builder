import { signal } from '@preact/signals';
import type { Content } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import type { Starter } from '../../site/starters/types';
import { blankDesign, ruleExamples } from '../blank';
import { applyStarter } from './actions';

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
