import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { ICON_NAMES } from '../../site/icons';
import { SECTION_NAMES } from '../../site/contract/section';
import type { Content, SiteContent } from '../../site/spec/content';
import { PreviewFrame } from '../../shared/preview/PreviewFrame';
import { DEVICE_WIDTHS, DeviceToggle } from '../controls/DeviceToggle';
import { fieldId, pickerLoaded, writeAt, type FieldFault } from '../content/FieldEditor';
import { formRules, issuesOfPart, SectionForm, sectionProgress } from '../content/SectionForm';
import { hasPart, rulesOf, stepOfIssue, type Part } from '../content/rules';
import { addressOf } from '../photos/store';
import { FAULT_ALERT, content, contentMessage, design, device, examples, emptyMarks, saveFault, type SaveFault } from '../state';
import { Canvas } from '../shell/Canvas';
import { Sprite } from '../shell/Icon';
import { Main, onHomePage, StepView } from '../shell/StepView';

/**
 * A step that holds forms drawn from the rules (B.2), with the preview beside it: the wording step and the photos step
 * (issue #234). No form is written by hand: each is the part of one form's rules that the step is responsible for
 * (`Part`). A short list of anchors at the top jumps to each form. It says what is still needed. Every value is a
 * value: a visitor's text is shown as text here and in the preview.
 */

/** The wording with one field written, at `path` as it stands in the whole wording: "site.businessName", "hero.headline", "faq.items.0.question". Nothing of `current` is changed in place. */
export function patchContent(current: Content, path: string, value: unknown): Content {
  if (path.startsWith('site.')) return { ...current, site: writeAt(current.site, path.slice(5), value) as SiteContent };
  return { ...current, sections: writeAt(current.sections, path, value) as Content['sections'] };
}

/** How many answers a step still needs, over its forms. */
export const missingOf = (rows: { needed: string[] }[]): number => rows.reduce((count, row) => count + row.needed.length, 0);

/** What a step says of what it still needs: "Your wording needs 2 more answers.", or that it is complete. */
export function progressLine(what: string, verb: 'needs' | 'need', missing: number, done: string): string {
  return missing === 0 ? done : `Your ${what} ${verb} ${missing} more ${missing === 1 ? 'answer' : 'answers'}.`;
}

/** The controls of a field: what can be given the focus. */
const CONTROL = 'input, select, textarea, button, [tabindex]';

/**
 * The control of a field that is given the focus after a refusal (Task 3.6): the one the message is at, which is
 * marked as not valid (`faultProps`, FieldEditor.tsx), and otherwise the first control of the field. A photo's is its
 * description, and not one of the two sliders that stand before it (issue #315). Nothing while the field holds no
 * control: a photo field is a stand-in until its picker is loaded.
 */
export function landingControl(field: HTMLElement): HTMLElement | undefined {
  const controls = [...(field.matches(CONTROL) ? [field] : []), ...field.querySelectorAll<HTMLElement>(CONTROL)];
  return controls.find((one) => one.getAttribute('aria-invalid') === 'true') ?? controls[0];
}

export function FormsStep({ part, help, status, note, landmark }: {
  part: Part;
  help: string;
  /** The line that says what the step still needs. */
  status: string;
  /** One more line under it, when there is something else to say. */
  note?: ComponentChildren;
  landmark?: boolean;
}) {
  const page = design.value;
  const current = content.value;
  const fault = saveFault.value;
  const width = DEVICE_WIDTHS[device.value];
  const progress = sectionProgress(current, page, part);
  const missing = missingOf(progress);
  // The issues of a refusal this step is responsible for: one line at the top, and a message at each of their fields.
  const mine = (fault?.issues ?? []).filter((issue) => stepOfIssue(issue, formRules(issue.sectionId, page, issue.sectionId === 'site' ? current.site : current.sections[issue.sectionId])) === part);

  // After the step is drawn: the first issue of a refusal is brought into view, and the control of its field is given
  // the focus (Task 3.6): the one the message is at (`landingControl` below). A photo field is a stand-in without a
  // control until its picker is loaded (PhotoField, FieldEditor.tsx), so a refusal that lands here before that finds
  // nothing, and the landing is made when the picker is there. It is made once: the effect runs again when
  // `pickerLoaded` changes, and that changes once (issue #315).
  // That second landing takes the focus from nobody. A visitor may have gone on between the two, with the keyboard or
  // the pointer: who holds a control then is left there, and the page is not scrolled under them. The first landing,
  // on the step's first draw, is made as it always was: the control that had the focus went with the step left behind.
  // And a refusal is landed on once: the run the picker brings is the second for the same refusal, never a third.
  const last = useRef<{ refused: SaveFault | undefined; landed: boolean }>({ refused: undefined, landed: false });
  useEffect(() => {
    const refused = saveFault.value;
    // The same refusal as the run before: the picker is what brought the effect here.
    const again = last.current.refused === refused && last.current.refused !== undefined;
    const landedBefore = last.current.landed;
    last.current = { refused, landed: false };
    if (!refused || refused.first.kind !== 'content') return;
    const { sectionId, path } = refused.first;
    const field = document.querySelector<HTMLElement>(`#form-${sectionId} [data-field="${path}"]`);
    if (!field) return;
    const control = landingControl(field);
    if (!control) return;
    const held = document.activeElement;
    if (again && landedBefore) return;
    if (again && held && held !== document.body && !field.contains(held)) return;
    field.scrollIntoView({ block: 'center' });
    control.focus({ preventScroll: true });
    last.current.landed = true;
  }, [saveFault.value, pickerLoaded.value]);

  // On the home page, where the tool's bar sticks at the top of the window, a text area that receives the focus is
  // brought under the bar (issue #258, item 1). The browser brings a text area to the line of its caret, a box inside
  // the control, and the room a control keeps above itself (scroll-margin, tool.css) does not reach that scroll. An
  // area is brought whole, once, when it receives the focus, if it fits under the bar; a taller one is left where the
  // caret was put.
  useEffect(() => {
    if (!onHomePage()) return;
    const bring = (event: FocusEvent): void => {
      const area = event.target;
      if (!(area instanceof HTMLTextAreaElement)) return;
      const bar = document.querySelector('.b-bar')?.getBoundingClientRect().height ?? 0;
      if (area.getBoundingClientRect().height + bar + 8 > window.innerHeight) return;
      area.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    };
    document.addEventListener('focusin', bring);
    return () => document.removeEventListener('focusin', bring);
  }, []);

  /** Writes one field, where it stands in the whole wording. */
  const patch = (path: string, value: unknown): void => {
    content.value = patchContent(content.value, path, value);
  };
  /** The message at each field of one form, from a save or a send the server refused (Task 3.6): what the page's own check says of that place, and never a server's words. */
  const faultsOf = (id: string): Record<string, FieldFault> => {
    const faults: Record<string, FieldFault> = {};
    for (const issue of issuesOfPart(fault?.issues ?? [], id, page, part, id === 'site' ? current.site : current.sections[id])) {
      if (!faults[issue.path]) faults[issue.path] = { id: `b-fault-${fieldId(id, issue.path)}`, text: contentMessage(id, issue.path) };
    }
    return faults;
  };
  // The forms this step draws: the business, then every section of the page that has a field for it, in the order of the
  // page. A field that only some layouts draw is asked for where the section is on one of them (issue #303).
  const forms = [
    { id: 'site', name: 'Your business', rules: rulesOf('site', page, current.site)!, value: current.site, example: examples.value?.site },
    ...page.sections.map((section) => ({
      id: section.id,
      name: SECTION_NAMES[section.type],
      rules: rulesOf(section.id, page, current.sections[section.id])!,
      value: current.sections[section.id],
      example: examples.value?.sections[section.id],
    })),
  ].filter((form) => hasPart(form.rules, part));

  return (
    <Main landmark={landmark}>
      <StepView help={help} toolbar={<DeviceToggle />} toolbarEnd />
      <div class="b-split">
        <div class="b-split-form">
          <Sprite names={ICON_NAMES} />
          {mine.length ? (
            <p class="b-alert" role="alert">
              {FAULT_ALERT[fault!.doing]}
            </p>
          ) : null}
          <p class="b-progress" role="status">
            {status}
          </p>
          {note}
          {missing > 0 ? (
            <ul class="b-progress-list">
              {progress
                .filter((row) => !row.finished)
                .map((row) => (
                  <li key={row.id}>
                    <a href={`#form-${row.id}`}>{row.name}</a>: {row.needed.join(' ')}
                  </li>
                ))}
            </ul>
          ) : null}
          <nav class="b-anchors" aria-label="Forms">
            {forms.map((form) => (
              <a key={form.id} href={`#form-${form.id}`}>
                {form.name}
              </a>
            ))}
          </nav>
          {forms.map((form) => (
            <SectionForm
              key={form.id}
              id={form.id}
              name={form.name}
              fields={form.rules.fields}
              lists={form.rules.lists}
              only={part}
              value={form.value}
              examples={form.example}
              design={page}
              site={current.site}
              faults={faultsOf(form.id)}
              onPatch={patch}
            />
          ))}
        </div>
        <div class="b-split-preview">
          {/* A photo the visitor added and has not saved is still in the browser: the frame reads it from there (Task 3.5). */}
          <Canvas width={width}>
            <PreviewFrame design={page} content={current} examples={examples.value} marks={emptyMarks.value} mode="view" width={width} photoUrl={addressOf} />
          </Canvas>
        </div>
      </div>
    </Main>
  );
}
