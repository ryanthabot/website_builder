import { Container, Section, SectionHeading } from '../../../parts';
import type { LayoutProps } from '../../../contract/section';
import type { ContentOf } from '../../../spec/content';
import { meta } from './meta';

/** How many answers rise into place as the page reaches them. The rest are simply there. */
const REVEALED = 6;

/** The most characters an address on the page may have after its "#", as a link to a place on the page is kept (B.3). */
const PLACE = 24;

/**
 * The id of an answer on the page, and so the place its link goes to. The id of the section comes first, so that two
 * sections of the kind on one page keep different places; and when the two together would be too long for a link to be
 * kept, the end of the section's id gives way to the number.
 */
const idOf = (sectionId: string, index: number): string => {
  const number = `-q${index}`;
  return `${sectionId.slice(0, PLACE - number.length)}${number}`;
};

export default function Faq5({ section, content, ctx }: LayoutProps) {
  const faq = content as ContentOf<'faq'>;
  return (
    <Section section={section} meta={meta}>
      <Container class="s-faq-5-inner">
        <SectionHeading id={section.id} section={section} ctx={ctx} heading={faq.heading} />
        {/* Every question as a link to its answer. A link to a place on the page goes through the context, as every link does. */}
        <nav class="s-faq-5-index" aria-label="On this page">
          <ul class="s-faq-5-toc">
            {faq.items.map((item, index) => (
              <li key={index}>
                <a class="s-faq-5-link" href={ctx.href('#' + idOf(section.id, index))}>
                  {item.question}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div class="s-faq-5-answers">
          {faq.items.map((item, index) => (
            <article class="s-faq-5-item" id={idOf(section.id, index)} key={index} data-reveal={index < REVEALED ? '' : undefined}>
              <h3 class="s-faq-5-question">{item.question}</h3>
              <p class="s-faq-5-answer">{item.answer}</p>
            </article>
          ))}
        </div>
      </Container>
    </Section>
  );
}

export { meta };
