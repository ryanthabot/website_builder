import { useEffect } from 'preact/hooks';
import { FONTS } from '../../site/fonts';
import { THEMES, fontFaces } from '../../site/themes';
import type { Theme } from '../../site/themes/types';
import { DEVICE_WIDTHS } from '../controls/DeviceToggle';
import { addressOf } from '../photos/store';
import { SectionControls } from '../preview/SectionControls';
import { Toolbar } from '../preview/Toolbar';
import { content, design, device, examples, emptyMarks, placeOf, saveFault, selectedSectionId, step } from '../state';
import { useStepAction } from '../shell/ToolBar';
import { STEPS } from '../shell/steps';
import { Main } from '../shell/StepView';

/** The fonts of every theme, so "Aa" in the list of themes is drawn in each theme's own heading font. Each font once. */
const FONT_FACES = [...new Set(THEMES.flatMap((theme) => [theme.fonts.display, theme.fonts.body]))]
  .filter((id) => FONTS[id] !== undefined)
  // `fontFaces` reads the two fonts of what it is given, and nothing else of a theme.
  .map((id) => fontFaces({ fonts: { display: id, body: id } } as Theme, '/fonts'))
  .join('\n');

/**
 * The design step: the toolbar row, a line of help, and the preview in its canvas with a bar over each of its sections.
 * The way to the next step is the bar's action. The preview is drawn as wide as the device says, and every change
 * reaches it at once. When a save the server refused named a control of this step, the first of them is brought into
 * view and given the focus (Task 3.6).
 *
 * It is mounted on its own, by any page that lets a design be changed: the builder, the review page and, later, the
 * admin panel. It draws the main region, the toolbar row and the help line; the bar above it is the page's.
 */
export function DesignStep({ landmark = true }: { landmark?: boolean }) {
  useStepAction({ label: 'Next: your wording', run: () => (step.value = 'wording') });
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
      <Main landmark={landmark}>
        <style>{FONT_FACES}</style>
        <Toolbar />
        <p class="b-help">{STEPS[0]!.help}</p>
        {/* A photo the visitor added and has not saved is still in the browser: the frame reads it from there (Task 3.5). */}
        <SectionControls design={design.value} content={content.value} examples={examples.value} marks={emptyMarks.value} mode="edit" width={DEVICE_WIDTHS[device.value]} photoUrl={addressOf} />
      </Main>
    </>
  );
}

