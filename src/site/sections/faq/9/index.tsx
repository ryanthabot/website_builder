import { Container, Icon, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many questions rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Faq9({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-9-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        {/* With no question there is no list on the page: an empty list with the role of one fails the audit (issue #356). */}
        {faq.items.length > 0 ? (
          <ol class="s-faq-9-list" role="list">
            {faq.items.map((item, index) => (
              <li key={index}>
                <details class="s-faq-9-item" data-reveal={index < REVEALED ? '' : undefined}>
                  <summary class="s-faq-9-question">
                    {/* The number of the question. It is drawn, and says nothing: the list gives the order. */}
                    <span class="s-faq-9-number" aria-hidden="true">{index + 1}</span>
                    <span>{item.question}</span>
                    <Icon name="plus" class="s-faq-9-icon" />
                  </summary>
                  <div class="s-faq-9-answer">
                    <p>{item.answer}</p>
                  </div>
                </details>
              </li>
            ))}
          </ol>
        ) : null}
      </Container>
    </Section>
  );
}

export { meta };
