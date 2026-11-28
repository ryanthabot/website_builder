import { Card, Container, Icon, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many questions rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Faq8({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-8-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        <Card class="s-faq-8-card">
          <div class="s-faq-8-list">
            {faq.items.map((item, index) => (
              <details class="s-faq-8-item" key={index} data-reveal={index < REVEALED ? '' : undefined}>
                <summary class="s-faq-8-question">
                  <span>{item.question}</span>
                  <Icon name="plus" class="s-faq-8-icon" />
                </summary>
                <div class="s-faq-8-answer">
                  <p>{item.answer}</p>
                </div>
              </details>
            ))}
          </div>
        </Card>
      </Container>
    </Section>
  );
}

export { meta };
