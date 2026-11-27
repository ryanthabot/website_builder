import { Container, Icon, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

export default function Faq2({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-2-grid">
        <div class="s-faq-2-side">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        </div>
        <div class="s-faq-2-list">
          {faq.items.map((item, index) => (
            <details class="s-faq-2-item" key={index} data-reveal={index < 6 ? '' : undefined}>
              <summary class="s-faq-2-question">
                <span>{item.question}</span>
                <Icon name="plus" class="s-faq-2-icon" />
              </summary>
              <div class="s-faq-2-answer">
                <p>{item.answer}</p>
              </div>
            </details>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
