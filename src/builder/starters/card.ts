import type { Marks } from '../../site/contract/section';
import { previewDocument } from '../../shared/preview/context';
import type { AppliedStarter } from '../state/actions';

/**
 * The marks of the builder with no words in them. Given to the frame, they draw a slot a design leaves empty as the
 * builder's quiet slot, a tint with a thin line, and never as the grey photo of a download, which says PLACEHOLDER on it.
 * With nothing in its wording they mark no text: no example is underlined and no empty field says anything.
 */
const QUIET: Marks = { photo: '', wording: { site: { businessName: '' }, sections: {} }, empty: {} };

/**
 * What the picture of a card shows (issue #350): the top of a starting design as a visitor of the finished site sees
 * it, drawn by the builder's own frame without a mark of the builder. No example is underlined and no slot says
 * anything; its sample photographs are read from `photoUrl`. The business's name is a fact a starting design never
 * holds, and a header with no name reads as a draft, so the card's own name stands in it, for the picture alone.
 * `scripts/make-starter-pictures.mjs` takes the picture from this document, and `StarterPicker` shows it.
 */
export function cardDocument(applied: AppliedStarter, name: string, photoUrl: (photoId: string) => string): string {
  return previewDocument({
    design: applied.design,
    content: { ...applied.content, site: { ...applied.content.site, businessName: name } },
    marks: QUIET,
    photoUrl,
  });
}
