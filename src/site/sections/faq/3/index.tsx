import { Container, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many cards rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Faq3({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-3-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        <ul class="s-faq-3-grid">
          {faq.items.map((item, index) => (
            <li class="ui-card s-faq-3-card" key={index} data-reveal={index < REVEALED ? '' : undefined}>
              <h3 class="s-faq-3-question">{item.question}</h3>
              <p class="s-faq-3-answer">{item.answer}</p>
            </li>
          ))}
        </ul>
      </Container>
    </Section>
  );
}

export { meta };
