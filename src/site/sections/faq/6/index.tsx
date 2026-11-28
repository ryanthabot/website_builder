import { Container, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many questions rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Faq6({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-6-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        {/* A definition list: each question with the answer to it, all open. */}
        <dl class="s-faq-6-list">
          {faq.items.map((item, index) => (
            <div class="s-faq-6-item" key={index} data-reveal={index < REVEALED ? '' : undefined}>
              <dt class="s-faq-6-question">{item.question}</dt>
              <dd class="s-faq-6-answer">
                <p>{item.answer}</p>
              </dd>
            </div>
          ))}
        </dl>
      </Container>
    </Section>
  );
}

export { meta };
