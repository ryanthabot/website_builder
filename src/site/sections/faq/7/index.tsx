import { Container, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many questions rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Faq7({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-7-inner">
        <div class="s-faq-7-side">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        </div>
        <div class="s-faq-7-list">
          {faq.items.map((item, index) => (
            <details class="s-faq-7-item" key={index} data-reveal={index < REVEALED ? '' : undefined}>
              <summary class="s-faq-7-question">
                <span>{item.question}</span>
              </summary>
              <div class="s-faq-7-answer">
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
