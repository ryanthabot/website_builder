import type { Content } from '../spec/content';
import type { SampleMark } from '../spec/samples';
import template from './emails.js.template?raw';

type Input = { roles: Record<string, string>; content: Content; samples: SampleMark[] };

/** The closing line of the visitor's email: the `successText` of the one contact section, and the section it is in. */
function successTextOf(content: Content): { sectionId: string; text: string } {
  for (const [sectionId, section] of Object.entries(content.sections)) {
    const text = (section as { successText?: string }).successText;
    if (typeof text === 'string') return { sectionId, text };
  }
  return { sectionId: '', text: '' };
}

/**
 * Writes `src/emails.js` of a client site (G.6): the two emails with the colour set and the email wording inside.
 * A colour is worked out and never typed, so it goes in as it is. The closing line is typed by a visitor, so it goes in
 * as a string of JavaScript, in place of the template's own quotes: `replaceAll` is not used on it (G.2). A line that
 * still shows its example is flagged with a `SAMPLE` comment, which `check-site.mjs` lists.
 */
export function emails({ roles, content, samples }: Input): string {
  const closing = successTextOf(content);
  const stillExample = samples.some((sample) => sample.sectionId === closing.sectionId && sample.path === 'successText');
  const marker = stillExample ? '// SAMPLE: still the example wording. Have the client confirm or replace the closing line.\n' : '';
  const values: Record<string, string> = {
    dark: roles['dark'] ?? '',
    onDark: roles['on-dark'] ?? '',
    onDarkSoft: roles['on-dark-soft'] ?? '',
    bg: roles.bg ?? '',
    ink: roles.ink ?? '',
    tint: roles.tint ?? '',
    successText: JSON.stringify(closing.text),
  };
  const SUCCESS_TEXT = 'const SUCCESS_TEXT = ';
  if (!template.includes(SUCCESS_TEXT)) throw new Error('The template of the emails no longer holds "const SUCCESS_TEXT = ".');
  return template
    .replace(SUCCESS_TEXT, `${marker}${SUCCESS_TEXT}`)
    .replace(/\{\{([a-zA-Z]+)\}\}/g, (whole, key: string) => (key in values ? values[key]! : whole));
}
