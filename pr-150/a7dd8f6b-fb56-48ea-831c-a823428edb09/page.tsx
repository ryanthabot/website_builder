// A one-off page for the screenshots of PR #150 (issue #148). It draws the shared parts the way a page of a client site
// stacks them (F.5): the stylesheet of the theme, then the colour set of the theme and the see-through steps on <html>,
// then the base and the shared parts. Under Sunlit.
//
//   ?state=after   (the default) the three files as this branch has them
//   ?state=before  the three files as main had them at a712525, taken out of git into ./before/ by make-before.mjs
//
// base.css differs between the two states in comments only, so it draws the same. What the pictures show is in
// parts.css (the dark band, the three borders, the text area and the hint) and in index.tsx (the name of a link).
// It is under artifacts/, which git ignores, and it changes no tracked file.
import { h, render } from 'preact';
import sunlit from '/src/site/themes/sunlit.ts';
import { alphaSteps } from '/src/site/tokens/roles.ts';
import { resolveColourSet } from '/src/site/tokens/presets/index.ts';
import type { LayoutMeta, RenderContext, SectionInstance } from '/src/site/contract/section.ts';

const params = new URLSearchParams(location.search);
const state: 'before' | 'after' = params.get('state') === 'before' ? 'before' : 'after';

// The colour set of the theme and the see-through steps, on <html>, as a page of a client site has them.
const set = (name: string, value: string): void => void document.documentElement.style.setProperty(name, value);
for (const [role, hex] of Object.entries(resolveColourSet({ preset: sunlit.colours.preset }, sunlit.base).roles)) set(`--${role}`, hex);
for (const [name, value] of Object.entries(alphaSteps())) set(name, value);

/** A stylesheet of the state, loaded before anything is drawn, as a page has it before its first paint. */
const sheet = (href: string): Promise<void> =>
  new Promise<void>((done) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    link.onload = () => done();
    link.onerror = () => done();
    document.head.append(link);
  });

// Where the base and the shared parts of each state are: the files of this branch, or the copies of a712525.
const HOME: Record<'before' | 'after', { base: string; parts: string }> = {
  after: { base: '/src/site/themes/styles/base.css', parts: '/src/site/parts/parts.css' },
  before: { base: './before/base.css', parts: './before/parts.css' },
};

const meta: LayoutMeta = { type: 'offers', layout: 1, name: 'Demo', description: 'Demo', band: 'dark', behaviours: [], slots: [], density: 'many' };
const ctx: RenderContext = { mode: 'preview', href: (target) => target, photoSrc: () => '', placeholderSrc: () => '' };
const dark: SectionInstance = { id: 'offers', type: 'offers', layout: 1 };
const page: SectionInstance = { id: 'about', type: 'about', layout: 1 };
// Three sections for the navigation. The label of the second is a zero-width space (U+200B), and of the third, spaces only.
const design: SectionInstance[] = [
  { id: 'offers', type: 'offers', layout: 1, navLabel: 'Our services' },
  { id: 'faq', type: 'faq', layout: 1, navLabel: '\u200B' },
  { id: 'contact', type: 'contact', layout: 1, navLabel: '   ' },
];

function Page({ parts }: { parts: Record<string, any> }) {
  const p = parts;
  return (
    <>
      <p class="demo-banner" data-state={state}>
        <strong>{state === 'before' ? 'Before' : 'After'}</strong>
        {state === 'before' ? ': main at a712525, the three files as PR #57 brought them.' : ': PR #150, the three files as plan.md gives them.'}
        {' '}Sunlit, teal and sun.
      </p>
      <main>
        <p.Section section={dark} meta={meta}>
          <div class="ui-container demo-stack">
            <p.SectionHeading
              id="offers"
              section={dark}
              ctx={ctx}
              eyebrow="The eyebrow of the section"
              heading="A section on the dark band"
              intro="The intro of the section, under its heading."
            />
            <p.Card>
              <div class="demo-stack">
                <p class="ui-eyebrow">The eyebrow in a card</p>
                <h3>A card on the dark band</h3>
                <p class="ui-intro">The intro in the card.</p>
                <p>
                  Plain text in the card, then a chip: <span class="ui-chip">a chip</span>
                </p>
                <p.Figure value="12" label="the label of a figure in the card" />
                <div class="demo-row">
                  <p.Button variant="primary">A primary button</p.Button>
                  <p.Button variant="secondary" href="#offers" class="demo-ring">
                    A secondary button, with the keyboard focus
                  </p.Button>
                  <p.Button variant="ghost" href="#offers">A ghost button</p.Button>
                </div>
              </div>
            </p.Card>
            <p class="demo-note">1. On the dark band: the eyebrow, the intro, and everything the card holds. The secondary button has the keyboard focus, so its ring is drawn on the card.</p>
          </div>
        </p.Section>

        <p.Section section={page} meta={{ ...meta, type: 'about', band: 'page' }}>
          <div class="ui-container demo-stack">
            <p.SectionHeading id="about" section={page} ctx={ctx} heading="A section on the page band" />
            <p.Card>
              <div class="demo-stack">
                <p>
                  A card with a chip, <span class="ui-chip">a chip</span>, and a field:
                </p>
                <p.Field id="email" label="Email" name="email" type="email" hint="The hint of a field" />
                <div class="ui-field ui-field-error">
                  <label for="phone">Phone, a field in error</label>
                  <input id="phone" name="phone" type="tel" aria-invalid="true" aria-describedby="phone-error" />
                  <p class="ui-field-message" id="phone-error">
                    The message of a field in error
                  </p>
                </div>
                <div class="ui-field">
                  <label for="message">Message, a text area</label>
                  <textarea id="message" name="message" placeholder="The hint of a text area"></textarea>
                </div>
              </div>
            </p.Card>
            <p.NavLinks design={design} ctx={ctx} class="demo-nav" />
            <p class="demo-note">2. On the page band: the edge of the card, of the chip and of the two fields, one in error; the fill of the text area; the colour of the two hints.</p>
            <p class="demo-note">3. The navigation: the label of the second link is a zero-width space, and of the third, spaces only. The dashed boxes are a guide around each link, and no part of the parts.</p>
          </div>
        </p.Section>
      </main>
    </>
  );
}

async function main(): Promise<void> {
  // The base and the shared parts of the state, then the guide, each loaded before anything is drawn.
  await Promise.all([sheet(HOME[state].base), sheet(HOME[state].parts), sheet('./demo.css')]);
  const parts: Record<string, any> = state === 'before' ? await import('./before/parts-before.tsx') : await import('/src/site/parts/index.tsx');
  render(<Page parts={parts} />, document.getElementById('app')!);
  // The keyboard focus on the secondary button in the card on the dark band, as a visitor with a keyboard puts it.
  document.querySelector<HTMLElement>('.demo-ring')?.focus();
  await document.fonts.ready;
  document.documentElement.dataset.ready = '1';
}

void main();
