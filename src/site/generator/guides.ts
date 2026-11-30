import type { GenerateInput } from './project';
import { isBlank } from '../spec/design';
import type { SampleMark } from '../spec/samples';
import type { LayoutModule } from '../contract/section';
import type { Theme } from '../themes/types';

/** A blank of a guide, `{{name}}`, filled from `values`. A blank nothing fills stays, and the test of Task 1.11 reports it. */
const fill = (guide: string, values: Record<string, string>): string =>
  guide.replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key: string) => (key in values ? values[key]! : whole));

/** A line of a Markdown table. A bar in a cell would end the cell early, and a line break would end the row. */
const cell = (text: string): string => text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** A list item of a Markdown document, or nothing when there is no list. */
const list = (items: string[]): string => (items.length > 0 ? items.map((item) => `- ${item}`).join('\n') : '- Nothing.');

/**
 * The design as a table: the section, the name of its layout and what the layout does, then the theme and its colour set (G.5).
 * The names are the library's own and nothing a visitor typed.
 */
function designOf(modules: LayoutModule[], input: GenerateInput, theme: Theme): string {
  const rows = modules.map((mod) => `| ${cell(mod.meta.type)} | ${cell(mod.meta.name)} | ${cell(mod.meta.description)} |`);
  const choice = input.design.colours;
  const colours = 'preset' in choice ? `the colour set "${choice.preset}"` : `the business's own colour, worked out from ${choice.brand}`;
  return [['| Section | Layout | Description |', '|---|---|---|', ...rows].join('\n'), '', `Theme: ${theme.name}. Colour set: ${colours}.`].join('\n');
}

/** The contact block from the handover, each line only when it was given (G.5). */
function contactOf(input: GenerateInput): string {
  const { contact } = input.handoff;
  return list([
    contact.name ? `Name: ${contact.name}` : '',
    contact.email ? `Email: ${contact.email}` : '',
    contact.phone ? `Phone: ${contact.phone}` : '',
    contact.businessName ? `Business: ${contact.businessName}` : '',
    contact.town ? `Town: ${contact.town}` : '',
    contact.about ? `About: ${contact.about}` : '',
  ].filter((line) => line !== ''));
}

/** Every message between client and owner, oldest first, with who wrote it (G.5). */
function conversationOf(input: GenerateInput): string {
  const messages = [...input.handoff.conversation]
    .sort((one, other) => one.createdAt.localeCompare(other.createdAt))
    .map((message) => `${message.createdAt}, ${message.author === 'client' ? 'the client' : 'an admin'}: ${message.body}`);
  return list(messages);
}

/**
 * What is still to fix before the website goes live (G.5): every line that is still example wording, with where it is;
 * every placeholder photo, with its file name; and every business detail that is not set. It is read as the guide's
 * own words, the same three that `check-site.mjs` lists.
 */
function toFixOf(input: GenerateInput, samples: SampleMark[], placeholders: string[]): string {
  const { site } = input.content;
  const example = samples.map((sample) =>
    sample.sectionId === 'site'
      ? `Still example wording, in the business's details of the home page: "${sample.text}" (at ${sample.path}). Have the client confirm it or replace it.`
      : `Still example wording, in the section "${sample.sectionId}" of the home page: "${sample.text}" (at ${sample.path}). Have the client confirm it or replace it.`,
  );
  const photos = placeholders.map((path) => `A grey placeholder photo: public/${path}. Replace it with a real photo of the same size, keeping the file name.`);
  // Not set is what B.3 counts as nothing: missing, empty, or only characters a reader cannot see.
  const given = (value: string | undefined): boolean => value !== undefined && !isBlank(value);
  const unset = [
    given(site.email) ? '' : 'site.config.js: the email address enquiries go to is not set.',
    given(input.domain) ? '' : 'site.config.js: the site’s final address is not set.',
    given(input.timeZone) ? '' : 'site.config.js: the business’s time zone is not set.',
  ].filter((line) => line !== '');
  return list([...example, ...photos, ...unset]);
}

/**
 * The photographs of the sample set a download carries (issue #350): a licensed photograph is a photograph of the
 * design, not a placeholder, so it is not among the things to fix. They are named under one line of their own (G.5),
 * for the agent to keep each or replace it with the client's own; the client's confirmation stands on the next line.
 * `files` are the image files of the download, as the generator named them, to say where each photograph is.
 */
function samplePhotosOf(samples: GenerateInput['samples'], files: readonly string[]): string {
  const carried = samples ?? [];
  if (carried.length === 0) return 'Photographs from the sample set: none.';
  const lines = carried.map((one) => `- ${one.name}, "${one.alt}": ${files.filter((path) => path.startsWith(`images/${one.photoId}-`)).map((path) => `public/${path}`).join(', ')}`);
  return ['Photographs from the sample set (Unsplash licence): keep, or replace with the client\'s own.', 'The client confirms that they may be used, as for every photograph.', '', ...lines].join('\n');
}

/**
 * Fills the template of `HANDOFF.md` (G.5): the brief for the agent.
 * `images` are the image files of the download, as the generator named them under `images/`: a placeholder among them
 * is a thing to fix, and a photograph of the sample set is named under one line.
 * A value a visitor typed goes into a document, which is no script: this is what `replaceAll` is for (G.2).
 */
export function fillHandoff(guide: string, input: GenerateInput, samples: SampleMark[], images: string[], modules: LayoutModule[], theme: Theme): string {
  const { handoff } = input;
  const values: Record<string, string> = {
    businessName: input.content.site.businessName,
    version: String(handoff.version),
    approval: handoff.approvedAt ? `The client approved it on ${handoff.approvedAt}.` : 'The client has not approved it yet.',
    design: designOf(modules, input, theme),
    photographs: samplePhotosOf(input.samples, images),
    contact: contactOf(input),
    conversation: conversationOf(input),
    toFix: toFixOf(input, samples, images.filter((path) => path.includes('placeholder-'))),
  };
  return fill(guide, values);
}
