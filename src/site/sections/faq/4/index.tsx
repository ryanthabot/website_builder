import { Container, Icon, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/**
 * How many questions stand in a group. An FAQ carries no group of its own in the content, so the layout makes its
 * groups from the order of the list and marks each with its number alone: it writes no wording of a business.
 */
const GROUP = 3;

/** How many groups rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Faq4({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  const groups = Array.from({ length: Math.ceil(faq.items.length / GROUP) }, (_, at) => faq.items.slice(at * GROUP, (at + 1) * GROUP));
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-4-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        <div class="s-faq-4-groups">
          {groups.map((group, at) => (
            <div class="s-faq-4-group" key={at} data-reveal={at < REVEALED ? '' : undefined}>
              <p class="s-faq-4-label" aria-hidden="true">
                {String(at + 1).padStart(2, '0')}
              </p>
              <div class="s-faq-4-list">
                {group.map((item, index) => (
                  <details class="s-faq-4-item" key={index}>
                    <summary class="s-faq-4-question">
                      <Icon name="chevron-right" class="s-faq-4-icon" />
                      <span>{item.question}</span>
                    </summary>
                    <div class="s-faq-4-answer">
                      <p>{item.answer}</p>
                    </div>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
