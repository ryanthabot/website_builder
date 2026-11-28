// The tab "Summary" of one design (Task 4.10): who the client is and how to reach them, whether they agreed to the
// terms and when, whether they asked for news and offers, what they wrote about their business, the design a line a
// section with the way to change it, the versions, and the two links Task 4.13 gives their action.
//
// Everything is drawn from what the server answered (J.2), as text. An address becomes a link to a mail or a phone
// program only when it is shaped like one; every other link stays in this tool.
import { exportUrl } from '../shared/api';
import { getLayout } from '../site/contract/catalog';
import { SECTION_NAMES } from '../site/contract/section';
import type { AdminDesign } from './api';
import { arrived, designPage } from './InboxTable';
import { VersionList } from './VersionList';

/** A text the client typed, or nothing. Anything else a field holds is not shown. */
const typed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
/** An email address as a mail program takes it, and nothing that could carry markup. */
const EMAIL = /^[^\s<>@"']+@[^\s<>@"']+\.[^\s<>@"']+$/;
/** A phone number as a phone takes it. */
const PHONE = /^\+?[0-9][0-9 ().-]{5,}$/;

/** The name a design goes by on its page: the business name, else the client's name. */
export function nameOf(state: AdminDesign): string {
  const contact = state.contact ?? {};
  return typed(contact.businessName) || typed(state.current.content.site.businessName) || typed(contact.name) || 'A design with no name yet';
}

export function SummaryPanel({ state, id, shown, toLookAt, onChoose, client, onDownloaded }: {
  state: AdminDesign;
  /** The design's id: the page of one design and the route that counts a download. */
  id: string;
  /** The version shown in the demo, whose design is listed. */
  shown: number;
  toLookAt: number;
  onChoose?(number: number): void;
  /** The client's name, when the design was sent. */
  client?: string;
  /** Called once a download is counted, so the page shows the new count. */
  onDownloaded?(): void;
}) {
  const contact = state.contact ?? {};
  const name = typed(contact.name);
  const email = typed(contact.email);
  const phone = typed(contact.phone);
  const about = typed(contact.about);
  const agreedAt = typed(contact.agreedAt);
  const sent = state.design.submittedAt !== null;
  // The server keeps an industry as its id ("food"): it is shown as a word, and never given a name the page does not know.
  const industry = state.design.industry ? state.design.industry.charAt(0).toUpperCase() + state.design.industry.slice(1) : '';
  const design = state.versions.find((one) => one.number === shown)?.design ?? state.current.design;
  return (
    <>
      <style>{SUMMARY_CSS}</style>
      <div class="a-summary">
        <section class="a-group" aria-labelledby="a-client-heading">
          <h3 id="a-client-heading">The client</h3>
          <dl class="a-facts">
            <dt>Name</dt>
            <dd>{name || 'Not given'}</dd>
            <dt>Email</dt>
            <dd>{email && EMAIL.test(email) ? <a class="a-out" href={`mailto:${email}`}>{email}</a> : email || 'Not given'}</dd>
            <dt>Phone</dt>
            <dd>{phone && PHONE.test(phone) ? <a class="a-out" href={`tel:${phone.replaceAll(/[ ().-]/g, '')}`}>{phone}</a> : phone || 'Not given'}</dd>
            <dt>Town</dt>
            <dd>{typed(contact.town) || 'Not given'}</dd>
            <dt>Industry</dt>
            <dd>{industry || 'Not given'}</dd>
            <dt>Agreed to the terms</dt>
            <dd>
              {agreedAt ? (
                <>
                  Yes, on <time datetime={agreedAt}>{arrived(agreedAt)}</time>.
                </>
              ) : sent ? (
                'Not on record.'
              ) : (
                'Not sent yet, so nobody has agreed to anything.'
              )}
            </dd>
            <dt>News and offers</dt>
            <dd>{contact.marketingOptIn === true ? 'Yes, they asked for them.' : 'No.'}</dd>
          </dl>
        </section>
        <section class="a-group" aria-labelledby="a-business-heading">
          <h3 id="a-business-heading">The business</h3>
          <dl class="a-facts">
            <dt>Business</dt>
            <dd>{typed(contact.businessName) || 'Not given'}</dd>
            <dt>Their words</dt>
            <dd class="a-about">{about || 'They wrote nothing about it.'}</dd>
          </dl>
        </section>
        <section class="a-group" aria-labelledby="a-design-heading">
          <h3 id="a-design-heading">The design</h3>
          <ol class="a-sections">
            {design.sections.map((section) => (
              <li class="a-section" key={section.id}>
                <span class="a-section-name">{SECTION_NAMES[section.type]}</span>
                <span class="a-section-layout">{getLayout(section.type, section.layout)?.meta.name ?? `Layout ${section.layout}`}</span>
                <a class="a-change" href={`${designPage(id)}/edit?section=${encodeURIComponent(section.id)}`}>
                  Change<span class="a-hidden">: the {SECTION_NAMES[section.type]} section</span>
                </a>
              </li>
            ))}
          </ol>
          <p class="a-hint">A change is saved as a new version, with a note to the client.</p>
        </section>
        <VersionList state={state} shown={shown} onChoose={onChoose} toLookAt={toLookAt} client={client} id={id} name={nameOf(state)} onDownloaded={onDownloaded} />
        <nav class="a-links" aria-label="Everything stored about this design">
          <a class="a-out" href={exportUrl(id)} download>
            Export everything stored
          </a>
          <a class="a-quiet" href={designPage(id)} aria-disabled="true" tabIndex={-1} title="Deleting a design is not built yet" onClick={(event) => event.preventDefault()}>
            Delete this design
          </a>
        </nav>
      </div>
    </>
  );
}

/** The styles of the summary. Tokens only, as everywhere. */
const SUMMARY_CSS = `
.a-summary{position:relative;display:grid;gap:var(--space-gap)}
.a-group{display:grid;gap:.45rem;margin:0;padding:0;border:0;min-inline-size:0}
.a-group h3{margin:0;font-family:var(--font-body);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
.a-facts{display:grid;grid-template-columns:minmax(0,1fr);gap:.2rem .9rem;margin:0}
.a-facts dt{color:var(--muted);font-size:var(--text-sm)}
.a-facts dd{color:var(--ink);overflow-wrap:anywhere}
.a-about{white-space:pre-wrap}
@media (min-width:30rem){.a-facts{grid-template-columns:minmax(6rem,auto) minmax(0,1fr)}.a-facts dt,.a-facts dd{padding-block:.15rem}}
.a-sections{margin:0;padding:0;list-style:none;border:var(--border-w) var(--border-style) var(--line);border-radius:8px;overflow:hidden}
.a-section{display:flex;align-items:center;gap:.5rem;min-height:var(--tap-min);padding:.25rem .5rem .25rem .85rem;border-block-end:var(--border-w) var(--border-style) var(--line);font-size:var(--text-sm)}
.a-section:last-child{border-block-end:0}
.a-section-name{font-weight:var(--weight-medium);color:var(--ink)}
.a-section-layout{margin-inline-start:auto;color:var(--muted);text-align:end}
.a-change{display:inline-flex;align-items:center;min-height:var(--tap-min);padding-inline:.5rem;color:var(--action-text);font-weight:var(--weight-medium);text-decoration:underline;text-underline-offset:.2em;white-space:nowrap}
.a-links{display:flex;flex-wrap:wrap;gap:.2rem 1.2rem;padding-block-start:.2rem}
.a-out,.a-quiet{display:inline-flex;align-items:center;min-height:var(--tap-min);color:var(--action-text);font-weight:var(--weight-medium);text-decoration:underline;text-underline-offset:.2em}
.a-quiet{color:var(--muted);text-decoration-color:var(--line-strong);text-decoration-style:dotted}
.a-quiet[aria-disabled="true"]{cursor:default}
.a-hint{margin:0;font-size:var(--text-sm);color:var(--muted)}
.a-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
`;
