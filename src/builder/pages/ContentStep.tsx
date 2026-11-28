import { content, design, step } from '../state';
import { missingOf, progressLine } from './FormsStep';
import { FormsStep, patchContent } from './FormsStep';
import { useStepAction } from '../shell/ToolBar';
import { STEPS } from '../shell/steps';
import { sectionProgress } from '../content/SectionForm';

export { patchContent };

/**
 * The wording step: the forms of the business and of every section, drawn from the rules (B.2) without their photo
 * fields (those are the photos step), with the preview beside them. It says what is still needed. The way on is to the
 * photos step, from the bar. Every value is a value: a visitor's text is shown as text here and in the preview.
 *
 * It is mounted on its own, by any page that lets a design be changed: the builder and the review page. It draws the
 * main region (`landmark` left out where the page already has one), its toolbar row and its help line.
 */
export function ContentStep({ landmark = true }: { landmark?: boolean }) {
  useStepAction({ label: 'Next: your photos', run: () => (step.value = 'photos') });
  const missing = missingOf(sectionProgress(content.value, design.value, 'words'));
  return (
    <FormsStep
      part="words"
      help={STEPS[1]!.help}
      status={progressLine('wording', 'needs', missing, 'Your wording is complete.')}
      landmark={landmark}
    />
  );
}
