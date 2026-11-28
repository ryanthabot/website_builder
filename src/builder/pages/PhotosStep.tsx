import { validateContent } from '../../site/spec/validate';
import { sectionProgress } from '../content/SectionForm';
import { content, design, step } from '../state';
import { useStepAction } from '../shell/ToolBar';
import { STEPS } from '../shell/steps';
import { FormsStep, missingOf, progressLine } from './FormsStep';

/**
 * Whether nothing is missing from the wording or from the photos, so the way on to the review step is open.
 */
export const readyToReview = (words: typeof content.value = content.value, page: typeof design.value = design.value): boolean => validateContent(words, page).length === 0;

/**
 * The photos step (issue #234): every photo field of the business and of the sections, drawn from the same rules as the
 * wording, with the preview beside them. It says what photos still need a description, and the way on is closed until
 * nothing is missing, from the wording or from the photos.
 *
 * It is mounted on its own, by any page that lets a design be changed: the builder and the review page.
 */
export function PhotosStep({ landmark = true }: { landmark?: boolean }) {
  const words = content.value;
  const page = design.value;
  const missing = missingOf(sectionProgress(words, page, 'photos'));
  const wordsLeft = missingOf(sectionProgress(words, page, 'words'));
  useStepAction({ label: 'Next: review and send', disabled: !readyToReview(words, page), run: () => (step.value = 'review') });
  return (
    <FormsStep
      part="photos"
      help={STEPS[2]!.help}
      status={progressLine('photos', 'need', missing, 'Your photos are ready.')}
      note={wordsLeft > 0 ? <p class="b-message">Your wording still needs {wordsLeft} more {wordsLeft === 1 ? 'answer' : 'answers'}, and the way on stays closed until they are given.</p> : undefined}
      landmark={landmark}
    />
  );
}
