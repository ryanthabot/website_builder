import { useEffect } from 'preact/hooks';
import { iconSymbols, ICON_NAMES } from '../../site/icons';
import { SECTION_NAMES } from '../../site/contract/section';
import type { Content, SiteContent } from '../../site/spec/content';
import type { SectionType } from '../../site/spec/design';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from '../../site/spec/schema';
import { PreviewFrame } from '../../shared/preview/PreviewFrame';
import { DEVICE_WIDTHS } from '../controls/DeviceToggle';
import { fieldId, writeAt, type FieldFault } from '../content/FieldEditor';
import { SectionForm, sectionProgress } from '../content/SectionForm';
import { addressOf } from '../photos/store';
import { FAULT_ALERT, content, contentMessage, design, device, examples, saveFault, step } from '../state';

const rules = (type: SectionType) => SECTION_RULES[type];

/** The wording with one field written, at `path` as it stands in the whole wording: "site.businessName", "hero.headline", "faq.items.0.question". Nothing of `current` is changed in place. */
export function patchContent(current: Content, path: string, value: unknown): Content {
  if (path.startsWith('site.')) return { ...current, site: writeAt(current.site, path.slice(5), value) as SiteContent };
  return { ...current, sections: writeAt(current.sections, path, value) as Content['sections'] };
}

/**
 * The styles of the wording step. Tokens only, as everywhere: Task 3.8's pass gives the designer its real stylesheet.
 */
const WORDING_CSS = `
.b-wording{display:grid;gap:var(--space-gap);align-items:start}
.b-wording-preview{order:-1}
.b-wording-preview .b-frame{min-height:16rem;height:38vh}
.b-sprite{position:absolute;width:0;height:0;overflow:hidden}
.b-progress{margin:0 0 .5rem;font-weight:var(--weight-medium);color:var(--ink)}
.b-progress-list{display:grid;gap:.25rem;margin:0 0 var(--space-gap);padding-inline-start:1.2rem;list-style:disc}
.b-progress-list a{color:var(--action-text);text-decoration:underline;text-underline-offset:.2em}
.b-section-form{margin:0;padding:var(--space-gap) 0 0;border:0;border-block-start:var(--border-w) var(--border-style) var(--line)}
.b-section-form legend{padding:0;margin-block-end:var(--space-gap);font-family:var(--font-display);font-size:var(--text-xl);font-weight:var(--weight-display);color:var(--ink)}
.b-field{position:relative;margin-block-end:var(--space-gap)}
.b-field-note{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem;font-size:var(--text-xs);color:var(--muted)}
.b-tag{padding:.15rem .6rem;border:var(--border-w) var(--border-style) var(--line-strong);border-radius:var(--radius-pill);color:var(--body)}
.b-count{font-variant-numeric:tabular-nums}
.b-clear{min-height:var(--tap-min);padding-inline:.5rem;font-size:var(--text-sm)}
.b-label{font-size:var(--text-sm);font-weight:var(--weight-medium);color:var(--ink)}
.b-check{display:flex;align-items:center;gap:.6rem;min-height:var(--tap-min);font-size:var(--text-base);color:var(--ink);cursor:pointer}
.b-check input{flex:none;width:1.15rem;height:1.15rem;margin:0;accent-color:var(--action)}
.b-button select{width:100%}
.b-price{margin:0;padding:0;border:0}
.b-price legend{padding:0;font-size:var(--text-sm);font-weight:var(--weight-medium);color:var(--ink)}
.b-price-choice{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem;margin-block-end:.4rem}
.b-price-choice .ui-field{flex:0 1 7rem}
.b-list{margin-block:var(--space-gap)}
.b-list-items{display:grid;gap:var(--space-gap);margin-block-end:var(--space-gap)}
.b-item{padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line);border-radius:var(--radius-md);background:var(--surface)}
.b-item-tools{display:flex;flex-wrap:wrap;gap:.4rem;margin-block-start:.5rem}
.b-item-tools .ui-btn,.b-add{min-height:var(--tap-min);padding-inline:.7rem;font-size:var(--text-sm)}
.b-icon-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(5.5rem,1fr));gap:.4rem}
.b-icon-option{position:relative;display:grid;justify-items:center;gap:.25rem;min-height:var(--tap-min);padding:.5rem .25rem;border:var(--border-w) var(--border-style) var(--line);border-radius:var(--radius-sm);font-size:var(--text-xs);color:var(--body);cursor:pointer;text-align:center;overflow-wrap:anywhere}
.b-icon-option .ui-icon{width:1.5rem;height:1.5rem;color:var(--action-text)}
.b-icon-option input{position:absolute;top:0;left:0;width:1px;height:1px;opacity:0}
.b-icon-option:has(input:checked){border-color:var(--action-text);background:var(--tint)}
.b-icon-option:has(input:focus-visible){outline:3px solid var(--ink);outline-offset:3px}
.b-step-nav{display:flex;flex-wrap:wrap;gap:var(--space-gap);margin-block-start:var(--space-gap)}
.b-photo{display:grid;gap:.5rem;justify-items:start}
.b-photo-frame{position:relative;width:100%;max-width:24rem;aspect-ratio:4/3;overflow:hidden;border-radius:var(--radius-md);background:var(--field);touch-action:none;user-select:none;cursor:grab}
.b-photo-frame.is-dragging{cursor:grabbing}
.b-photo-frame img{display:block;width:100%;height:100%;object-fit:cover;pointer-events:none}
.b-photo-position{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:.25rem .8rem;width:100%;max-width:24rem;font-size:var(--text-sm);color:var(--ink)}
.b-photo-position input{width:100%;min-height:var(--tap-min);margin:0;accent-color:var(--action)}
.b-photo-tools{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-gap)}
.b-photo-add{position:relative}
.b-photo-add:has(input:focus-visible){outline:3px solid var(--ink);outline-offset:3px}
.b-photo-file{position:absolute;top:0;left:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.b-alert{margin:0 0 var(--space-gap);padding:.75rem 1rem;border-inline-start:4px solid var(--action-text);background:var(--tint);color:var(--ink);font-weight:var(--weight-medium)}
.b-fault{font-size:var(--text-sm);color:var(--ink)}
.b-wording [aria-invalid="true"]{border-color:var(--action-text);box-shadow:inset 0 0 0 1px var(--action-text)}
.b-wording .b-check:has([aria-invalid="true"]),.b-wording [role="radiogroup"][aria-invalid="true"]{outline:2px solid var(--action-text);outline-offset:2px}
@media (min-width:64rem){.b-wording{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.b-wording-preview{order:0;position:sticky;top:var(--space-gap)}.b-wording-preview .b-frame{min-height:24rem;height:calc(100vh - 12rem)}}
`;

/**
 * The wording step: the form of the business and of every section, drawn from the rules (B.2), with the preview beside
 * it. It says what is still needed, and the way on is closed until nothing is. Every value is a value: a visitor's text
 * is shown as text here and in the preview.
 */
export function ContentStep() {
  const page = design.value;
  const current = content.value;
  const progress = sectionProgress(current, page);
  const missing = progress.reduce((count, row) => count + row.needed.length, 0);
  const width = DEVICE_WIDTHS[device.value];
  const fault = saveFault.value;

  // After the step is drawn: the first issue of a refusal is brought into view, and the control of its field is given the focus (Task 3.6).
  useEffect(() => {
    const refused = saveFault.value;
    if (!refused || refused.first.kind !== 'content') return;
    const { sectionId, path } = refused.first;
    const field = document.querySelector<HTMLElement>(`#form-${sectionId} [data-field="${path}"]`);
    if (!field) return;
    const control = field.matches('input, select, textarea, button') ? field : field.querySelector<HTMLElement>('input, select, textarea, button, [tabindex]');
    field.scrollIntoView({ block: 'center' });
    (control ?? field).focus({ preventScroll: true });
  }, [saveFault.value]);

  /** Writes one field, where it stands in the whole wording. */
  const patch = (path: string, value: unknown): void => {
    content.value = patchContent(content.value, path, value);
  };
  /** The message at each field of one form, from a save or a send the server refused (Task 3.6): what the page's own check says of that place, and never a server's words. */
  const faultsOf = (id: string): Record<string, FieldFault> => {
    const faults: Record<string, FieldFault> = {};
    for (const issue of fault?.issues ?? []) {
      if (issue.sectionId === id && !faults[issue.path]) faults[issue.path] = { id: `b-fault-${fieldId(id, issue.path)}`, text: contentMessage(id, issue.path) };
    }
    return faults;
  };
  const form = (id: string, name: string, fields: FieldRule[], lists: Record<string, ListRule>, value: unknown, example: unknown) => (
    <SectionForm id={id} name={name} fields={fields} lists={lists} value={value} examples={example} design={page} site={current.site} faults={faultsOf(id)} onPatch={patch} />
  );

  return (
    <>
      <style>{WORDING_CSS}</style>
      <svg class="b-sprite" aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: iconSymbols(ICON_NAMES) }} />
      <div class="b-wording">
        <div class="b-wording-form">
          {fault?.issues.length ? (
            <p class="b-alert" role="alert">
              {FAULT_ALERT[fault.doing]}
            </p>
          ) : null}
          <p class="b-progress" role="status">
            {missing === 0 ? 'Your wording is complete.' : `Your wording needs ${missing} more ${missing === 1 ? 'answer' : 'answers'}.`}
          </p>
          {missing === 0 ? null : (
            <ul class="b-progress-list">
              {progress
                .filter((row) => !row.finished)
                .map((row) => (
                  <li key={row.id}>
                    <a href={`#form-${row.id}`}>{row.name}</a>: {row.needed.join(' ')}
                  </li>
                ))}
            </ul>
          )}
          {form('site', 'Your business', SITE_RULES, SITE_LISTS, current.site, examples.value?.site)}
          {page.sections.map((section) =>
            form(section.id, SECTION_NAMES[section.type], rules(section.type).fields, rules(section.type).lists, current.sections[section.id], examples.value?.sections[section.id]),
          )}
          <nav class="b-step-nav" aria-label="Steps">
            <button type="button" class="ui-btn ui-btn-secondary" onClick={() => (step.value = 'design')}>
              Back to the design
            </button>
            <button type="button" class="ui-btn ui-btn-primary" disabled={missing > 0} onClick={() => (step.value = 'review')}>
              Next: review and send
            </button>
          </nav>
        </div>
        <div class="b-wording-preview">
          {/* A photo the visitor added and has not saved is still in the browser: the frame reads it from there (Task 3.5). */}
          <PreviewFrame design={page} content={current} examples={examples.value} mode="view" width={width} photoUrl={addressOf} />
        </div>
      </div>
    </>
  );
}
