import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent, type FixtureSize } from '../../src/site/spec/fixtures';

/** A design made only of the layouts that exist, in the order header, hero, middle, contact, footer. */
export function seed(
  size: FixtureSize = 'default',
  sections: SectionType[] = ['header', 'hero', 'faq', 'contact', 'footer'],
) {
  const design: Design = {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    sections: sections.map((type) => ({ id: type, type, layout: 1 })),
  };
  return { design, content: buildFixtureContent(design, size), examples: buildFixtureContent(design, 'default') };
}
