import { describe, expect, it } from 'vitest';
import { lintLayoutCss, NAMED_COLOURS } from '../../src/site/contract/lint';
import { ALPHA_STEPS, alphaSteps } from '../../src/site/tokens/roles';

const lint = (css: string) => lintLayoutCss(css, 'faq', 1).map((e) => e.message);
const refused: [string, RegExp][] = [
  ['.s-faq-1 { color: #fff; }', /raw colour/],
  ['.s-faq-1 { background: rgba(0, 0, 0, 0.5); }', /raw colour/],
  ['.s-faq-1 { border-color: white; }', /raw colour/],
  ['.s-faq-1 { color: var(--nope); }', /unknown token/],
  ['.s-faq-2 { color: var(--ink); }', /outside its own root class/],
  ['h2 { margin: 0; }', /outside its own root class/],
  ['@font-face { font-family: X; }', /@font-face/],
];
/** Every stylesheet must be refused, and one of its errors must say what the regular expression looks for. */
const eachRefused = (stylesheets: [string, RegExp][]): void => {
  for (const [css, message] of stylesheets) {
    const messages = lint(css);
    expect(messages.some((m) => message.test(m)), `${css} got ${JSON.stringify(messages)}`).toBe(true);
  }
};

describe('lintLayoutCss', () => {
  it('accepts tokens under the layout’s own root class', () => {
    expect(lint('.s-faq-1 { color: var(--ink); background: var(--bg); }')).toEqual([]);
    expect(lint('@media (min-width: 640px) { .s-faq-1 .item { gap: var(--space-gap); } }')).toEqual([]);
    expect(lint('.s-faq-1:hover { color: color-mix(in srgb, var(--ink) 80%, var(--bg)); }')).toEqual([]);
    expect(lint('.s-faq-1 { --s-faq-1-gap: 4px; gap: var(--s-faq-1-gap); border: 1px solid var(--line-strong); }')).toEqual([]);
    expect(lint('@keyframes s-faq-1-spin { to { rotate: 90deg; } }')).toEqual([]);
    expect(lint('')).toEqual([]);
    // The class names every layout uses, the smallest touch target, and a font that is a token.
    expect(lint('.s-faq-1-inner { display: grid; gap: var(--space-content); }')).toEqual([]);
    expect(lint('.js .s-faq-1-item[open] .s-faq-1-icon { min-height: var(--tap-min); rotate: 45deg; }')).toEqual([]);
    expect(lint('.s-faq-1-title { font-family: var(--font-display); font-weight: var(--weight-display); }')).toEqual([]);
    expect(lint('.s-faq-1 .ui-btn { background: transparent; color: currentColor; }')).toEqual([]);
    // A font written with tokens, the short way, and a see-through step of a colour role.
    expect(lint('.s-faq-1-title { font: var(--weight-display) var(--text-2xl)/var(--leading-tight) var(--font-display); }')).toEqual([]);
    expect(lint('.s-faq-1 { color: var(--ink-15); background: var(--on-dark-30); }')).toEqual([]);
  });

  it('accepts a see-through step of every colour role, and only the steps that alphaSteps() makes', () => {
    // The steps there are, each written with two digits, as alphaSteps() names it. A step with one digit names nothing.
    expect(ALPHA_STEPS).toEqual([5, 8, 15, 18, 24, 28, 30, 50, 70, 85, 90]);
    for (const name of Object.keys(alphaSteps())) expect(lint(`.s-faq-1 { color: var(${name}); }`), name).toEqual([]);
  });

  for (const [css, message] of refused) {
    it(`refuses ${css}`, () => {
      expect(lint(css).some((m) => message.test(m))).toBe(true);
    });
  }

  // Each kind of fault is one test, and it holds every known-bad example of that kind. Each one must be refused alone.
  it('refuses the class of another layout number, and of another layout inside a rule of its own', () => {
    eachRefused([
      ['.s-faq-10-x { color: var(--ink); }', /outside its own root class/],
      ['.s-faq-1 .s-faq-2-x { color: var(--ink); }', /another layout/],
      ['.s-faq-1-2col { color: var(--ink); }', /outside its own root class/],
      ['.ui-card { margin: 0; }', /outside its own root class/],
      ['@media (min-width: 640px) { .item { gap: 4px; } }', /outside its own root class/],
    ]);
  });

  it('refuses a hard-coded font, wherever in the rule it is written', () => {
    eachRefused([
      ['.s-faq-1 { font-family: Georgia, serif; }', /hard-coded font/],
      ['.s-faq-1 { font: bold 1rem Arial; }', /hard-coded font/],
      ['.s-faq-1 { font-family: system-ui, sans-serif; }', /hard-coded font/],
      ['.s-faq-1 { font-family: var(--font-body), sans-serif; }', /hard-coded font/],
      ['.s-faq-1 { font-family: "Georgia"; }', /hard-coded font/],
      ['.s-faq-1 { --s-faq-1-face: Georgia; font-family: var(--s-faq-1-face); }', /hard-coded font/],
    ]);
  });

  it('refuses a system font, which sets the family to one of the system’s own', () => {
    eachRefused([
      ['.s-faq-1 { font: caption; }', /font of the system/],
      ['.s-faq-1 { font: 1rem icon; }', /font of the system/],
      ['.s-faq-1 { font: 1rem menu; }', /font of the system/],
      ['.s-faq-1 { font: bold 1rem message-box; }', /font of the system/],
      ['.s-faq-1 { font: small-caption; }', /font of the system/],
      ['.s-faq-1 { font: var(--text-lg) status-bar; }', /font of the system/],
    ]);
  });

  it('refuses a see-through step that nothing makes, as an unknown token', () => {
    eachRefused([
      ['.s-faq-1 { color: var(--ink-5); }', /unknown token/],
      ['.s-faq-1 { color: var(--ink-07); }', /unknown token/],
      ['.s-faq-1 { color: var(--ink, var(--ink-99)); }', /unknown token/],
      ['.s-faq-1 { color: var(--action-hover-x); }', /unknown token/],
    ]);
  });

  it('refuses every url(), whatever is inside it', () => {
    eachRefused([
      ['.s-faq-1 { mask-image: url("data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'><path fill=\'%23c0ffee\'/></svg>"); }', /url\(\) is not allowed/],
      ['.s-faq-1 { mask-image: url(./arrow.svg); }', /url\(\) is not allowed/],
      ['.s-faq-1 { --s-faq-1-mask: url(./arrow.svg); mask-image: var(--s-faq-1-mask); }', /url\(\) is not allowed/],
    ]);
  });

  it('refuses a backslash in a value and in a selector', () => {
    eachRefused([
      ['.s-faq-1 { color: \\72 ed; }', /backslash/],
      ['.s-faq-1 { color: r\\65 d; }', /backslash/],
      ['.s-faq-1 .it\\65 m { margin: 0; }', /backslash/],
      ['.s-faq-1 .s-faq-\\32 -x { color: var(--ink); }', /backslash/],
    ]);
  });

  it('refuses every colour CSS can name with a word', () => {
    for (const keyword of NAMED_COLOURS) eachRefused([[`.s-faq-1 { color: ${keyword}; }`, /raw colour/]]);
  });

  it('refuses every function that makes a colour', () => {
    eachRefused([
      ['.s-faq-1 { background: rgb(1 2 3); }', /raw colour/],
      ['.s-faq-1 { background: hsl(120 100% 50%); }', /raw colour/],
      ['.s-faq-1 { background: hwb(90 10% 10%); }', /raw colour/],
      ['.s-faq-1 { background: lab(50% 40 59.5); }', /raw colour/],
      ['.s-faq-1 { background: lch(50% 70 40); }', /raw colour/],
      ['.s-faq-1 { background: oklab(0.5 0.1 0.1); }', /raw colour/],
      ['.s-faq-1 { background: oklch(0.5 0.1 120); }', /raw colour/],
      ['.s-faq-1 { background: color(display-p3 1 0 0); }', /raw colour/],
      ['.s-faq-1 { background: light-dark(var(--ink), var(--body)); }', /raw colour/],
    ]);
  });

  it('refuses a raw colour hidden in a variable of the layout or in a fallback', () => {
    eachRefused([
      ['.s-faq-1 { --s-faq-1-ink: #fff; color: var(--s-faq-1-ink); }', /raw colour/],
      ['.s-faq-1 { color: var(--ink, #000); }', /raw colour/],
      ['.s-faq-1 { color: color-mix(in srgb, var(--ink) 80%, red); }', /raw colour/],
    ]);
  });

  // What follows is what a property written in another case, an at-rule, a quoted string, a variable that is not the
  // layout's own and the fallback of attr() let through. Beside every known-bad line is a known-good one, which must
  // still pass.

  it('reads a property without its case, so under FONT it refuses what it refuses under font, and still accepts a font written with tokens', () => {
    eachRefused([
      ['.s-faq-1 { FONT: 1rem Arial; }', /hard-coded font/],
      ['.s-faq-1 { FONT-FAMILY: Georgia; }', /hard-coded font/],
      ['.s-faq-1 { FONT-FAMILY: system-ui; }', /hard-coded font/],
      ['.s-faq-1 { Font: caption; }', /font of the system/],
      ['.s-faq-1 { FONT: small-caption; }', /font of the system/],
      ['.s-faq-1 { font-Family: "Comic Sans MS"; }', /hard-coded font/],
    ]);
    expect(lint('.s-faq-1 { FONT: var(--text-2xl)/1.2 var(--font-body); }')).toEqual([]);
    expect(lint('.s-faq-1-title { Font-Family: var(--font-display); }')).toEqual([]);
  });

  it('refuses every at-rule but @media, @supports, @container and @keyframes, whatever their case, and reads what the four hold', () => {
    eachRefused([
      ['@import url(./x.css);', /@import/],
      ['@import "https://x.test/a.css";', /@import/],
      ['@media (min-width: 600px) { @import url(./x.css); }', /@import/],
      ['@IMPORT url(./x.css);', /@import/],
      ['@Font-Face { src: local(Arial); }', /@font-face/],
      ['@namespace url(http://www.w3.org/1999/xhtml);', /@namespace/],
      ['@charset "utf-8";', /@charset/],
      ['@layer s-faq-1 { .s-faq-1 { color: var(--ink); } }', /@layer/],
      // What an allowed one holds is read like the rest.
      ['@media (min-width: 600px) { .s-faq-1 { color: red; } }', /raw colour/],
      ['@supports (display: grid) { .s-faq-1-title { font-family: Georgia; } }', /hard-coded font/],
      ['@container (min-width: 400px) { .s-faq-1 { mask-image: url(./arrow.svg); } }', /url\(\) is not allowed/],
      ['@keyframes s-faq-1-spin { from { color: #fff; } }', /raw colour/],
    ]);
    expect(lint('@MEDIA (min-width: 600px) { .s-faq-1 { color: var(--ink) } }')).toEqual([]);
    expect(lint('@supports (display: grid) { .s-faq-1 { display: grid; } }')).toEqual([]);
    expect(lint('@container (min-width: 400px) { .s-faq-1 { gap: var(--space-gap); } }')).toEqual([]);
    expect(lint('@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }')).toEqual([]);
  });

  it('refuses a quoted string where CSS reads it as a file, and accepts it where CSS reads it as text', () => {
    eachRefused([
      ['.s-faq-1 { background-image: image-set("./arrow.svg" 2x); }', /quoted string/],
      ['.s-faq-1 { background-image: -webkit-image-set("a.png" 1x, "b.png" 2x); }', /quoted string/],
      ['.s-faq-1 { background-image: image("./a.svg"); }', /quoted string/],
      ['.s-faq-1 { background-image: cross-fade("a.png", "b.png", 50%); }', /quoted string/],
    ]);
    // CSS reads a quoted string as text here, and so does the check: nothing inside it is read.
    expect(lint('.s-faq-1-item::before { content: "→" }')).toEqual([]);
    expect(lint('.s-faq-1-item::after { content: "var(x, red)"; }')).toEqual([]);
    expect(lint('.s-faq-1 { display: grid; grid-template-areas: "a b" "a c"; }')).toEqual([]);
    expect(lint('.s-faq-1 { grid: "a" 1fr "b" 2fr / 1fr; }')).toEqual([]);
    expect(lint('.s-faq-1-item { grid-area: "a"; }')).toEqual([]);
    expect(lint('.s-faq-1 { grid-template: "a" 1fr / 1fr; }')).toEqual([]);
  });

  it('refuses a variable that is not the layout’s own, and accepts the layout’s own', () => {
    eachRefused([
      ['.s-faq-1 { --font-body: Arial; font-family: var(--font-body); }', /--font-body/],
      ['.s-faq-1 { --font-display: "Comic Sans MS"; }', /--font-display/],
      ['.s-faq-1-inner { --font-display: "Comic Sans MS"; }', /--font-display/],
      ['.s-faq-1 { --s-faq-1-f: Arial; --font-body: var(--s-faq-1-f); }', /--font-body/],
      ['.s-faq-1 { --ink: var(--action); }', /--ink/],
      ['.s-faq-1 { --text-body: 8px; }', /--text-body/],
      ['.s-faq-1 { --tap-min: 20px; }', /--tap-min/],
    ]);
    expect(lint('.s-faq-1 { --s-faq-1-gap: 4px }')).toEqual([]);
  });

  it('reads what attr() falls back to, as it reads what var() falls back to', () => {
    eachRefused([['.s-faq-1 { color: attr(data-tone type(<color>), red); }', /raw colour/]]);
    expect(lint('.s-faq-1 { color: attr(data-tone type(<color>), var(--ink)); }')).toEqual([]);
  });
});
