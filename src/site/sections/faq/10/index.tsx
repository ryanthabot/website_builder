import { Container, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many answers rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

export default function Faq10({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-10-grid">
        <div class="s-faq-10-side">
          <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
          {/*
            * The short list: the questions alone, to scan. It says the same as the headings beside it, so it is kept from
            * assistive technology, and it stands only where there is room for two columns. Each number is written with two
            * digits, as the groups of faq-4 are: a text of one character is one an audit cannot read over a texture.
            */}
          <ul class="s-faq-10-short" aria-hidden="true">
            {faq.items.map((item, index) => (
              <li key={index}>
                <span class="s-faq-10-number">{String(index + 1).padStart(2, '0')}</span>
                <span>{item.question}</span>
              </li>
            ))}
          </ul>
        </div>
        <div class="s-faq-10-full">
          {faq.items.map((item, index) => (
            <article class="s-faq-10-item" key={index} data-reveal={index < REVEALED ? '' : undefined}>
              <h3 class="s-faq-10-question">{item.question}</h3>
              <p class="s-faq-10-answer">{item.answer}</p>
            </article>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
