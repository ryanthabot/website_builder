import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { ruleExamples } from '../../src/builder/blank';
import { addSectionWithWording, content, design, examples, startBlank } from '../../src/builder/state';
import type { RenderContext } from '../../src/site/contract/section';
import { SECTION_RULES } from '../../src/site/spec/schema';
import { renderBody } from '../../src/site/generator/render';
import { edited, readPlan, section } from './plan-read';

/**
 * A section the visitor adds on the design step (Task 3.3), as the page holds it after the add. The browser spec of the
 * step adds a Call to action and reads the preview (tests/e2e/design.spec.ts). That passed while the catalog was lent a
 * layout that read no wording. With the library's own `cta-1`, which reads its section's wording as every layout does,
 * the section was added to the design with no wording at all, and the renderer stopped on it (CI on pull request #215).
 * A layout is always given the wording of its section, so the control gives the section its wording when it adds it.
 */

const ctx: RenderContext = { mode: 'preview', href: (target) => target, photoSrc: (photoId) => `/api/photos/${photoId}/master`, placeholderSrc: (shapeId, width) => `/placeholders/placeholder-${shapeId}-${width}.webp` };

/** The page as the preview draws it after a change: the whole body, by the renderer a download uses. */
const drawn = (): string => renderBody({ design: design.value, content: content.value, examples: examples.value, mode: 'preview', ctx });

/** The opening tag of a section's root, where the renderer writes its id. */
const rootOf = (html: string, id: string): string => html.match(new RegExp(`<[a-z0-9]+[^>]*\\bid="${id}"[^>]*>`))![0]!;

describe('a section added on the design step', () => {
  beforeEach(startBlank);

  it('is drawn by the library’s own layout, before the contact section, as the browser spec reads it', () => {
    addSectionWithWording('cta');
    const html = drawn();
    expect(rootOf(html, 'cta')).toContain('s-cta-1');
    expect(html.indexOf('id="cta"')).toBeLessThan(html.indexOf('id="contact"'));
    expect(rootOf(html, 'faq')).toContain('s-faq-1');
  });

  it('is given the wording the rules give a blank design: every marketing line and interface field its example, every fact empty', () => {
    const before = content.value;
    addSectionWithWording('cta');
    expect(content.value.sections['cta']).toEqual(ruleExamples(design.value).sections['cta']);
    // Nothing of the page that was there is changed.
    expect(content.value.sections['faq']).toBe(before.sections['faq']);
    expect(content.value.site).toBe(before.site);
  });

  it('has that wording as its examples too, so a line that still shows it is marked as an example', () => {
    addSectionWithWording('cta');
    expect(examples.value?.sections['cta']).toEqual(content.value.sections['cta']);
    expect(examples.value?.sections['cta']).not.toBe(content.value.sections['cta']);
    const heading = SECTION_RULES.cta.fields.find((rule) => rule.path === 'heading')?.example;
    expect(heading).toBeTruthy();
    expect(drawn()).toMatch(new RegExp(`<h2[^>]*data-sample[^>]*>[^<]*${heading}`));
  });

  it('numbers a second one of a repeatable type, and each keeps its own wording', () => {
    addSectionWithWording('cta');
    addSectionWithWording('cta');
    expect(design.value.sections.map((section) => section.id)).toEqual(['header', 'hero', 'faq', 'cta', 'cta-2', 'contact', 'footer']);
    expect(content.value.sections['cta-2']).toEqual(ruleExamples(design.value).sections['cta-2']);
    expect(content.value.sections['cta-2']).not.toBe(content.value.sections['cta']);
    expect(rootOf(drawn(), 'cta-2')).toContain('s-cta-1');
  });

  it('changes nothing when the type cannot be added', () => {
    addSectionWithWording('cta');
    const page = design.value;
    const wording = content.value;
    const marks = examples.value;
    expect(() => addSectionWithWording('faq')).toThrow();
    expect(design.value).toBe(page);
    expect(content.value).toBe(wording);
    expect(examples.value).toBe(marks);
  });
});

// ---- The plan and the control say the same ----

const PLAN = readPlan();
/** The control that adds a section, as the repository holds it. */
const CONTROL = readFileSync(join(process.cwd(), 'src/builder/controls/AddSection.tsx'), 'utf8').split(/\r?\n/);
const TASK = /^### Task 3\.3: The design step$/;

const SAID = 'Task 3.3: the bullet on `AddSection` does not say that the section added is given its wording, from `ruleExamples`.';
const MADE = 'src/builder/controls/AddSection.tsx does not add a section through addSectionWithWording, which gives it its wording.';

/** What is wrong with the bullet of Task 3.3 on `AddSection` and with the control. Nothing wrong gives an empty list. */
function faults(plan: string[], control: string[]): string[] {
  const bullet = section(plan, TASK).lines.find((line) => line.startsWith('- `AddSection`')) ?? '';
  const out: string[] = [];
  if (!/with its wording: what `ruleExamples` makes for that section/.test(bullet)) out.push(SAID);
  if (!control.some((line) => line.includes('selectedSectionId.value = addSectionWithWording(type as SectionType).id;'))) out.push(MADE);
  return out;
}

describe('the plan and the control that adds a section', () => {
  it('Task 3.3 says a section added is given its wording, and the control adds it that way', () => {
    expect(faults(PLAN, CONTROL)).toEqual([]);
  });

  it('reports the plan as it was, where the section was added to the design alone', () => {
    // The bullet as it was at 7c8486b, the reviewed head of pull request #208.
    const asItWas = edited(PLAN, [{ from: /^- `AddSection` lists the section types not on the page/, to: '- `AddSection` lists the section types not on the page, or the repeatable ones, and adds one before the footer.' }]);
    expect(faults(asItWas, CONTROL)).toEqual([SAID]);
  });

  it('reports the control as it was, which set the design and gave no wording', () => {
    const asItWas = edited(CONTROL, [{
      from: 'selectedSectionId.value = addSectionWithWording(type as SectionType).id;',
      to: [
        '      const next = addSection(design.value, type as SectionType);',
        '      const added = next.sections.find((section) => !design.value.sections.some((one) => one.id === section.id));',
        '      design.value = next;',
        '      selectedSectionId.value = added?.id;',
      ].join('\n'),
    }]);
    expect(faults(PLAN, asItWas)).toEqual([MADE]);
  });
});
