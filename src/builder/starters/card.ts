import type { AppliedStarter } from '../state/actions';
import { previewDocument } from '../../shared/preview/context';

/**
 * What the picture of a card shows (issue #350): the top of a starting design as a visitor of the finished site sees
 * it, drawn by the builder's own frame without a mark of the builder. No example is underlined and no empty slot says
 * anything, because neither the examples nor the marks are given; its sample photographs are read from `photoUrl`. The
 * business's name is a fact a starting design never holds, and a header with no name reads as a draft, so the card's
 * own name stands in it, for the picture alone. `scripts/make-starter-pictures.mjs` takes the picture from this
 * document, and `StarterPicker` shows it.
 */
export function cardDocument(applied: AppliedStarter, name: string, photoUrl: (photoId: string) => string): string {
  return previewDocument({
    design: applied.design,
    content: { ...applied.content, site: { ...applied.content.site, businessName: name } },
    photoUrl,
  });
}
