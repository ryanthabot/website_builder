import { useEffect } from 'preact/hooks';
import { FONTS } from '../../site/fonts';
import { THEMES, fontFaces } from '../../site/themes';
import type { Theme } from '../../site/themes/types';
import { DEVICE_WIDTHS } from '../controls/DeviceToggle';
import { addressOf } from '../photos/store';
import { SectionControls } from '../preview/SectionControls';
import { Toolbar } from '../preview/Toolbar';
import { content, design, device, examples, placeOf, saveFault, selectedSectionId, step } from '../state';

/**
 * The styles of the design step. Tokens only, as everywhere: Task 3.8's pass gives the designer its real stylesheet,
 * and these are what the step needs to be usable on a phone and on a desk from its first day.
 */
const DESIGN_CSS = `
.b-toolbar{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-gap);margin-block-end:var(--space-gap)}
.b-menu{position:relative}
.b-listbox{position:absolute;z-index:5;top:calc(100% + .3rem);left:0;min-width:16rem;max-width:min(36rem,calc(100vw - 2 * var(--gutter)));max-height:min(60vh,30rem);overflow:auto;padding:.35rem;background:var(--surface);border:var(--border-w) var(--border-style) var(--line-strong);border-radius:var(--radius-md);box-shadow:var(--shadow-md);color:var(--ink)}
.b-option{display:flex;align-items:center;gap:.9rem;min-height:var(--tap-min);padding:.4rem .8rem;border-radius:var(--radius-sm);cursor:pointer;color:var(--ink)}
.b-option:hover,.b-option:focus-visible{background:var(--tint)}
.b-option[aria-selected="true"]{background:var(--tint);font-weight:var(--weight-bold)}
.b-theme-option{display:flex;align-items:center;gap:.9rem;flex:1 1 auto;min-width:0}
.b-theme-name{flex:1 1 auto}
.b-theme-aa{font-size:var(--text-xl);line-height:1}
.b-dots{display:inline-flex;gap:.3rem}
.b-dot{width:.9rem;height:.9rem;border-radius:50%;box-shadow:inset 0 0 0 1px var(--line-strong)}
.b-panel{display:grid;gap:var(--space-gap);padding:var(--space-gap);width:min(34rem,calc(100vw - 2 * var(--gutter)))}
.b-presets{display:flex;flex-wrap:wrap;gap:.4rem}
.b-preset{min-height:var(--tap-min);font-size:var(--text-sm)}
.b-preset[aria-pressed="true"]{border-color:var(--action-text);box-shadow:inset 0 0 0 1px var(--action-text)}
.b-swatch{width:1.1rem;height:1.1rem;border-radius:50%;box-shadow:inset 0 0 0 1px var(--line-strong)}
.b-colour-inputs{display:flex;flex-wrap:wrap;align-items:end;gap:var(--space-gap)}
.b-colour-inputs input[type="color"]{width:3.5rem;height:var(--tap-min);padding:.25rem;cursor:pointer}
.b-contrast{margin:0;font-size:var(--text-sm);color:var(--body)}
.b-device{margin:0;padding:0;border:0}
.b-device legend{padding:0;font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
.b-device-options{display:flex;flex-wrap:wrap;gap:.2rem}
.b-device-option{display:inline-flex;align-items:center;gap:.4rem;min-height:var(--tap-min);padding-inline:.7rem;border-radius:var(--radius-pill);cursor:pointer;font-size:var(--text-sm);color:var(--ink)}
.b-device-option:has(input:checked){background:var(--tint)}
.b-device-option input{width:1.1rem;height:1.1rem;margin:0;accent-color:var(--action)}
.b-message{margin:0;font-size:var(--text-sm);color:var(--body)}
.b-preview{position:relative;display:flex;justify-content:center;overflow:hidden;margin-block-start:var(--space-gap);border-radius:var(--radius-md);background:var(--surface)}
.b-sprite{position:absolute;width:0;height:0;overflow:hidden}
.b-sec{position:absolute;z-index:2;display:flex;align-items:center;gap:.1rem;height:var(--tap-min);margin-inline:.35rem;padding-inline:.1rem 0;border-radius:var(--radius-md);background:var(--surface);border:var(--border-w) var(--border-style) var(--line-strong);box-shadow:var(--shadow-md);opacity:0;transition:opacity var(--reveal-time) var(--ease-out)}
.b-preview-narrow .b-sec,.b-sec.is-hover,.b-sec:focus-within{opacity:1}
.b-sec-status{flex:1 1 auto;min-width:0;margin:0;padding-inline:.5rem;font-size:var(--text-sm);font-weight:var(--weight-medium);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.b-sec.has-fault{border-color:var(--action-text);box-shadow:inset 0 0 0 1px var(--action-text),var(--shadow-md)}
.b-sec.b-sec-edge{z-index:1}
.b-sec-fault{flex:0 1 auto;min-width:0;padding-inline:.25rem;font-size:var(--text-xs);color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.b-sec-fault:not(:last-child){border-inline-end:var(--border-w) var(--border-style) var(--line)}
.b-alert{margin:0 0 var(--space-gap);padding:.75rem 1rem;border-inline-start:4px solid var(--action-text);background:var(--tint);color:var(--ink);font-weight:var(--weight-medium)}
.b-fault{margin:0;font-size:var(--text-sm);color:var(--ink)}
.b-preview-narrow .b-sec-name{display:none}
.b-sec-btn{display:inline-flex;align-items:center;justify-content:center;flex:none;width:var(--tap-min);height:var(--tap-min);border-radius:var(--radius-sm);color:var(--action-text)}
.b-sec-btn:hover:not(:disabled){background:var(--tint)}
.b-sec-btn:disabled{color:var(--line-strong);cursor:default}
.b-turn-up{transform:rotate(90deg)}
.b-turn-down{transform:rotate(-90deg)}
.b-step-nav{display:flex;flex-wrap:wrap;gap:var(--space-gap);margin-block-start:var(--space-gap)}
`;

/** The fonts of every theme, so "Aa" in the list of themes is drawn in each theme's own heading font. Each font once. */
const FONT_FACES = [...new Set(THEMES.flatMap((theme) => [theme.fonts.display, theme.fonts.body]))]
  .filter((id) => FONTS[id] !== undefined)
  // `fontFaces` reads the two fonts of what it is given, and nothing else of a theme.
  .map((id) => fontFaces({ fonts: { display: id, body: id } } as Theme, '/fonts'))
  .join('\n');

/**
 * The design step: the toolbar, the preview with a bar over each of its sections, and the way to the next step.
 * The preview is drawn as wide as the device says, and every change reaches it at once.
 * When a save the server refused named a control of this step, the first of them is brought into view and given the
 * focus (Task 3.6).
 */
export function DesignStep() {
  // After the step is drawn: the first place of the refusal is brought into view and given the focus. A section is
  // brought to the top of the preview first, as a link to it would, and its bar follows it there.
  useEffect(() => {
    const fault = saveFault.value;
    if (!fault || fault.first.kind !== 'design') return;
    const place = placeOf(fault.first.path);
    const at = place.startsWith('sections.') ? Number(place.split('.')[1]) : Number.NaN;
    const target = (): HTMLElement | null => document.querySelector<HTMLElement>(`[data-fault="${place}"]`);
    if (!Number.isInteger(at)) {
      target()?.scrollIntoView({ block: 'center' });
      target()?.focus({ preventScroll: true });
      return;
    }
    const section = design.value.sections[at];
    if (!section) return;
    selectedSectionId.value = section.id;
    const later = window.setTimeout(() => {
      target()?.scrollIntoView({ block: 'center' });
      target()?.focus({ preventScroll: true });
    }, 400);
    return () => window.clearTimeout(later);
  }, [saveFault.value]);
  return (
    <>
      <style>{DESIGN_CSS}</style>
      <style>{FONT_FACES}</style>
      <Toolbar />
      {/* A photo the visitor added and has not saved is still in the browser: the frame reads it from there (Task 3.5). */}
      <SectionControls design={design.value} content={content.value} examples={examples.value} mode="edit" width={DEVICE_WIDTHS[device.value]} photoUrl={addressOf} />
      <nav class="b-step-nav" aria-label="Steps">
        <button type="button" class="ui-btn ui-btn-primary" onClick={() => (step.value = 'wording')}>
          Next: your wording
        </button>
      </nav>
    </>
  );
}
