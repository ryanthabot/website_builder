import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { lintLayoutCss, lintSheetCss, NAMED_COLOURS } from '../../src/site/contract/lint';
import { THEMES } from '../../src/site/themes';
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

/**
 * A fault that a run found the check passing before this task closed it. `refused` holds its known-bad lines, each
 * with a message of its own rule, and `accepted` the lines beside them that must still pass. A comment on issue #63
 * names the first two and issue #69 the rest. The second way into the check, `lintSheetCss`, is held to the same lines
 * but those of a fault marked `notOfASheet`, which belong to a layout alone.
 */
type Fault = { name: string; refused: [string, RegExp][]; accepted: string[]; notOfASheet?: true };
const CLOSED: Fault[] = [
  {
    name: 'a backslash in a property name and in what follows the name of an at-rule',
    refused: [
      ['.s-faq-1 { \\66 ont: Arial; }', /The property "\\66 ont" is written with a backslash/],
      ['@media (min-width: \\360 0px) { .s-faq-1 { color: var(--ink); } }', /The at-rule @media is written with a backslash/],
      ['@supports (display: \\67 rid) { .s-faq-1 { display: grid; } }', /The at-rule @supports is written with a backslash/],
      ['@container (min-width: \\340 0px) { .s-faq-1 { gap: var(--space-gap); } }', /The at-rule @container is written with a backslash/],
      ['@keyframes s-faq-1-\\73 pin { to { rotate: 90deg; } }', /The at-rule @keyframes is written with a backslash/],
      // The name of an at-rule is read by postcss, which reads no at-rule whose name holds a backslash. So no word of the stylesheet is read.
      ['@\\69 mport url(./x.css);', /The stylesheet cannot be read/],
    ],
    accepted: [
      '@media (min-width: 600px) { .s-faq-1-title { font: var(--weight-display) var(--text-2xl)/var(--leading-tight) var(--font-display); } }',
    ],
  },
  {
    name: 'what env() falls back to, as it reads what var() falls back to',
    refused: [
      ['.s-faq-1 { color: env(x, red); }', /A raw colour \("red"\) is not allowed in "color"/],
      ['.s-faq-1 { color: env(safe, #fff); }', /A raw colour \("#fff"\) is not allowed in "color"/],
      ['.s-faq-1 { font-family: env(face, Arial); }', /A hard-coded font \("arial"\) is not allowed in "font-family"/],
      ['.s-faq-1 { mask-image: env(x, url(./a.svg)); }', /url\(\) is not allowed in "mask-image"/],
      ['.s-faq-1 { color: env(x, var(--nope)); }', /An unknown token \(--nope\) in "color"/],
      ['.s-faq-1 { color: env(x, var(--ink, red)); }', /A raw colour \("red"\) is not allowed in "color"/],
    ],
    accepted: [
      '.s-faq-1 { padding-top: env(safe-area-inset-top, 0px); }',
      '.s-faq-1 { color: env(x, var(--ink)); }',
      '.s-faq-1 { scroll-margin-top: env(safe-area-inset-top); }',
      '.s-faq-1 { font-family: env(face, var(--font-body)); }',
    ],
  },
  {
    name: 'the colours a browser names with a word, wherever they are written',
    refused: [
      ['.s-faq-1 { color: LinkText; }', /A raw colour \("linktext"\)/],
      ['.s-faq-1 { color: CanvasText; }', /A raw colour \("canvastext"\)/],
      ['.s-faq-1 { color: GrayText; }', /A raw colour \("graytext"\)/],
      ['.s-faq-1 { color: AccentColor; }', /A raw colour \("accentcolor"\)/],
      ['.s-faq-1 { background: Mark; }', /A raw colour \("mark"\)/],
      ['.s-faq-1 { background: Field; }', /A raw colour \("field"\)/],
      ['.s-faq-1 { border-color: ButtonBorder; }', /A raw colour \("buttonborder"\)/],
      ['.s-faq-1 { accent-color: Highlight; }', /A raw colour \("highlight"\)/],
      ['.s-faq-1 { color: WindowText; }', /A raw colour \("windowtext"\)/],
      ['.s-faq-1 { background: InfoBackground; }', /A raw colour \("infobackground"\)/],
      ['.s-faq-1 { --s-faq-1-c: Mark; color: var(--s-faq-1-c); }', /A raw colour \("mark"\) is not allowed in "--s-faq-1-c"/],
      ['.s-faq-1 { background: linear-gradient(var(--bg), Canvas); }', /A raw colour \("canvas"\)/],
      // Refused before for the unknown token alone: with that token set, the colour was not named.
      ['.s-faq-1 { color: var(--s-faq-1-x, GrayText); }', /A raw colour \("graytext"\)/],
    ],
    accepted: ['.s-faq-1 .ui-field { background: var(--field); border-color: var(--highlight); }'],
  },
  {
    name: 'a word that starts with a hyphen, where it names a colour or a font of the system',
    refused: [
      ['.s-faq-1 { color: -webkit-link; }', /A raw colour \("-webkit-link"\)/],
      ['.s-faq-1 { color: -webkit-activelink; }', /A raw colour \("-webkit-activelink"\)/],
      ['.s-faq-1 { outline-color: -webkit-focus-ring-color; }', /A raw colour \("-webkit-focus-ring-color"\)/],
      ['.s-faq-1 { font: -webkit-control; }', /A font of the system \(-webkit-control\)/],
    ],
    accepted: [
      '.s-faq-1 { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }',
      '.s-faq-1 { transition: -webkit-transform 0.3s var(--ease-out); }',
      '.s-faq-1 { background: -webkit-linear-gradient(var(--bg), var(--surface)); }',
      '.s-faq-1 { -webkit-text-fill-color: transparent; }',
      // The hyphen of a subtraction is not a word.
      '.s-faq-1 { padding-block: calc(var(--pad-item) - 0.25rem); }',
      '.s-faq-1 { margin-top: -0.5rem; }',
    ],
  },
  {
    name: 'a font in the first of two values of a variable of the layout',
    refused: [
      [
        '.s-faq-1 { --s-faq-1-f: Arial; font-family: var(--s-faq-1-f); }\n.s-faq-1 .title { --s-faq-1-f: var(--font-body); font-family: var(--s-faq-1-f); }',
        /A hard-coded font \("arial"\) is not allowed in "font-family"/,
      ],
    ],
    accepted: [
      '.s-faq-1 { --s-faq-1-face: var(--font-body); }\n.s-faq-1 .title { --s-faq-1-face: var(--font-display); font-family: var(--s-faq-1-face); }',
      '.s-faq-1 { --s-faq-1-gap: 4px; }\n.s-faq-1-inner { --s-faq-1-gap: 8px; gap: var(--s-faq-1-gap); }',
    ],
  },
  {
    name: 'an animation that is not named after the layout',
    // A stylesheet that is no layout's has no prefix of its own, so its animations are not held for their names.
    notOfASheet: true,
    refused: [['.s-faq-1 { animation: fade 1s var(--ease-out); }\n@keyframes fade { to { rotate: 90deg; } }', /The animation "fade" is not named after the layout/]],
    accepted: ['@keyframes s-faq-1-fade { to { rotate: 90deg; } }', '@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }'],
  },
  {
    name: 'accepts in font a size worked out by calc(), min(), max() or clamp(), and still refuses a family named there',
    refused: [
      ['.s-faq-1 { font: clamp(1rem, 2vw, 1.5rem)/1.3 Arial; }', /A hard-coded font \("arial"\)/],
      ['.s-faq-1 { font-family: clamp(1rem, 2vw, 1.5rem); }', /A hard-coded font \("clamp"\)/],
    ],
    accepted: [
      '.s-faq-1 { font: clamp(1rem, 2vw, 1.5rem)/1.3 var(--font-display); }',
      '.s-faq-1 { font: calc(var(--text-base) * 1.1)/1.4 var(--font-body); }',
      '.s-faq-1 { font: var(--weight-display) min(1rem, 2vw) var(--font-display); }',
      '.s-faq-1 { font: max(1rem, 2vw) var(--font-body); }',
    ],
  },
];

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
      // Of the four, only @keyframes passes with a prefix: @-webkit-keyframes is below, and this is refused.
      ['@-webkit-media (min-width: 600px) { .s-faq-1 { color: var(--ink) } }', /does not write @-webkit-media/],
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
    // Each line expects the message of its own rule, and not the one of the quoted string, which names the property too.
    eachRefused([
      ['.s-faq-1 { --font-body: Arial; font-family: var(--font-body); }', /A layout does not set --font-body/],
      ['.s-faq-1 { --font-display: "Comic Sans MS"; }', /A layout does not set --font-display/],
      ['.s-faq-1-inner { --font-display: "Comic Sans MS"; }', /A layout does not set --font-display/],
      ['.s-faq-1 { --s-faq-1-f: Arial; --font-body: var(--s-faq-1-f); }', /A layout does not set --font-body/],
      ['.s-faq-1 { --ink: var(--action); }', /A layout does not set --ink/],
      ['.s-faq-1 { --text-body: 8px; }', /A layout does not set --text-body/],
      ['.s-faq-1 { --tap-min: 20px; }', /A layout does not set --tap-min/],
    ]);
    expect(lint('.s-faq-1 { --s-faq-1-gap: 4px }')).toEqual([]);
  });

  it('reads what attr() falls back to, as it reads what var() falls back to', () => {
    eachRefused([['.s-faq-1 { color: attr(data-tone type(<color>), red); }', /raw colour/]]);
    expect(lint('.s-faq-1 { color: attr(data-tone type(<color>), var(--ink)); }')).toEqual([]);
  });

  // What a run found the check passing after the corrections above (issue #63, and issue #69). Each fault is one test,
  // and it holds every known-bad line of that fault beside the lines that must still pass.

  for (const { name, refused: lines, accepted } of CLOSED) {
    it(name, () => {
      eachRefused(lines);
      for (const css of accepted) expect(lint(css), css).toEqual([]);
    });
  }

  it('still passes what passed before the rules above, and no line of them refuses it wrongly', () => {
    for (const css of [
      '.s-faq-1-title { font-size: clamp(1rem, 2vw, 1.5rem); }',
      '.s-faq-1 { font-family: inherit; }',
      '.s-faq-1 { -webkit-text-fill-color: transparent; }',
      '@-webkit-keyframes s-faq-1-spin { to { rotate: 90deg; } }',
      '.s-faq-1 { color: var(--ink-05); }',
      '.s-faq-1:hover { color: color-mix(in srgb, var(--ink) 80%, var(--bg)); }',
      '.s-faq-1 { --s-faq-1-ease: cubic-bezier(0.22, 1, 0.36, 1); transition: rotate 0.3s var(--s-faq-1-ease); }',
      '.s-faq-1 { --s-faq-1-face: var(--font-body); font-family: var(--s-faq-1-face); }',
    ]) {
      expect(lint(css), css).toEqual([]);
    }
    // In `font` a word is a font and not also a colour, although "menu" names a system colour in any other property.
    expect(lint('.s-faq-1 { font: 1rem menu; }')).toEqual(['A font of the system (menu) is not allowed in "font". Use var(--font-display) or var(--font-body).']);
  });

  it('refuses a border that names the style of its line twice, and accepts one that takes it from --border-style', () => {
    // --border-style holds "solid" in every theme. A line-style word written beside it made "1px solid solid", which no
    // browser draws, and every other word of the value was a token, so the check saw nothing wrong (issue #71).
    eachRefused([
      ['.s-faq-1-list { border-top: var(--border-w) var(--border-style) solid var(--line); }', /style of the line twice/],
      ['.s-faq-1 { border: var(--border-w) var(--border-style) dashed var(--line-strong); }', /style of the line twice/],
      ['@media (min-width: 600px) { .s-faq-1 { border-block-end: var(--border-w) var(--border-style) none var(--line); } }', /style of the line twice/],
    ]);
    // What Appendix D.3, E.4 and M write: the token is the style of the line, and nothing beside it names one.
    expect(lint('.s-faq-1-list { border-top: var(--border-w) var(--border-style) var(--line); }')).toEqual([]);
    expect(lint('.s-faq-1 { border: var(--btn-border-w) solid transparent; }')).toEqual([]);
    expect(lint('.s-faq-1-question { border-top: none; }')).toEqual([]);
  });
});

/** The second way into the check, as the first is written above: what it says to one stylesheet. */
const sheet = (css: string, theme = false): string[] => lintSheetCss(css, theme).map((e) => e.message);

/** A stylesheet no layout writes, as it is on the disk: where it is, its text, and whether it is a theme's. */
type OnDisk = { file: string; css: string; theme: boolean };

/**
 * Every `.css` under the three folders that hold what no layout writes, read from the disk. A stylesheet is a theme's
 * when a theme has its name: `sunlit.css` is Sunlit's, and `base.css` is no theme's. The owner's own pages are the third
 * folder (Task 3.9): their stylesheet uses the tokens and nothing else, as a layout's does.
 */
function onDisk(): OnDisk[] {
  const themes = new Set(THEMES.map((theme) => theme.id));
  const found = (folder: string): string[] =>
    readdirSync(folder, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? found(join(folder, entry.name)) : [join(folder, entry.name)]));
  return ['src/site/themes/styles', 'src/site/parts', 'src/pages']
    .flatMap(found)
    .filter((path) => path.endsWith('.css'))
    .sort()
    .map((path) => ({ file: path.split(sep).join('/'), css: readFileSync(path, 'utf8'), theme: themes.has(basename(path, '.css')) }));
}

/** Where the known-bad copies are written: a new folder under artifacts/, which git ignores. It is removed after the tests. */
const ROOT = process.cwd();
let COPIES = '';

/** A known-bad copy of a stylesheet: its text and the line that breaks a rule, written under artifacts/ and read back. */
function knownBadCopy(file: string, css: string, line: string): string {
  const copy = join(COPIES, `${file.replaceAll('/', '__')}.css`);
  writeFileSync(copy, `${css.trimEnd()}\n${line}\n`);
  return readFileSync(copy, 'utf8');
}

/** A rule of the second way, and the line that breaks it in any stylesheet. `says` is what one of its errors must say. */
type Rule = { what: string; line: string; says: RegExp };
const SHEET_RULES: Rule[] = [
  { what: 'a raw colour', line: '.ui-x { color: #c0ffee; }', says: /A raw colour \("#c0ffee"\)/ },
  { what: 'a colour a browser names with a word', line: '.ui-x { background: Mark; }', says: /A raw colour \("mark"\)/ },
  { what: 'a colour made by a function', line: '.ui-x { background: rgb(1 2 3); }', says: /A raw colour \("rgb\(\)"\)/ },
  { what: 'a word with a prefix that names a colour', line: '.ui-x { outline-color: -webkit-focus-ring-color; }', says: /A raw colour \("-webkit-focus-ring-color"\)/ },
  { what: 'a url()', line: '.ui-x { mask-image: url(./arrow.svg); }', says: /url\(\) is not allowed/ },
  { what: 'a backslash in a value', line: '.ui-x { color: r\\65 d; }', says: /A backslash is not allowed/ },
  { what: 'a backslash in a selector', line: '.ui-x .it\\65 m { margin: 0; }', says: /selector "[^"]*" is written with a backslash/ },
  { what: 'a backslash in a property name', line: '.ui-x { \\66 ont: Arial; }', says: /The property "\\66 ont" is written with a backslash/ },
  {
    what: 'a backslash in what follows the name of an at-rule',
    line: '@media (min-width: \\360 0px) { .ui-x { color: var(--ink); } }',
    says: /The at-rule @media is written with a backslash/,
  },
  { what: 'an unknown token', line: '.ui-x { color: var(--nope); }', says: /An unknown token \(--nope\)/ },
  { what: 'an at-rule outside the allow-list', line: '@import url(./x.css);', says: /This stylesheet does not write @import/ },
  {
    what: 'an at-rule outside the allow-list that carries a prefix',
    line: '@-webkit-media (min-width: 600px) { .ui-x { color: var(--ink); } }',
    says: /This stylesheet does not write @-webkit-media/,
  },
  {
    what: 'a quoted string where CSS reads it as a file',
    line: '.ui-x { background-image: image-set("./arrow.svg" 2x); }',
    says: /A quoted string \("\.\/arrow\.svg"\)/,
  },
  { what: 'a family named in font-family', line: '.ui-x { font-family: Georgia, serif; }', says: /A hard-coded font \("georgia"\)/ },
  { what: 'a family named under a property written in capitals', line: '.ui-x { FONT-FAMILY: Georgia; }', says: /A hard-coded font \("georgia"\) is not allowed in "FONT-FAMILY"/ },
  { what: 'a font of the system', line: '.ui-x { font: caption; }', says: /A font of the system \(caption\)/ },
  { what: 'what env() falls back to', line: '.ui-x { color: env(x, red); }', says: /A raw colour \("red"\)/ },
  {
    what: 'a variable set to a family in one rule and to a token in another',
    line: '.ui-x { --ui-face: Arial; font-family: var(--ui-face); }\n.ui-x .title { --ui-face: var(--font-body); font-family: var(--ui-face); }',
    says: /A hard-coded font \("arial"\)/,
  },
];

describe('lintSheetCss', () => {
  beforeAll(() => {
    mkdirSync(join(ROOT, 'artifacts'), { recursive: true });
    COPIES = mkdtempSync(join(ROOT, 'artifacts', 'lint-sheet-'));
  });

  afterAll(() => {
    rmSync(COPIES, { recursive: true, force: true });
  });

  it('reads every stylesheet under the themes, the parts and the owner\'s pages from the disk, and reports nothing', () => {
    const found = onDisk();
    // The premise: the four the tasks name were read, so the check cannot pass on an empty folder. Sunlit's is a theme's.
    expect(found.map((one) => one.file)).toEqual(
      expect.arrayContaining(['src/site/themes/styles/base.css', 'src/site/themes/styles/sunlit.css', 'src/site/parts/parts.css', 'src/pages/styles.css']),
    );
    expect(found.find((one) => one.file === 'src/site/themes/styles/sunlit.css')?.theme).toBe(true);
    for (const { file, css, theme } of found) expect(lintSheetCss(css, theme), file).toEqual([]);
  });

  // Each rule of the second way is one test. It breaks the rule in a copy of every stylesheet on the disk, theme or not.
  for (const { what, line, says } of SHEET_RULES) {
    it(`refuses, in a known-bad copy of every stylesheet on the disk, ${what}`, () => {
      for (const { file, css, theme } of onDisk()) {
        const messages = sheet(knownBadCopy(file, css, line), theme);
        expect(messages.some((m) => says.test(m)), `${file} with "${line}" got ${JSON.stringify(messages)}`).toBe(true);
      }
    });
  }

  it('refuses a font set outside a theme, in a known-bad copy of every stylesheet that is no theme’s', () => {
    for (const { file, css } of onDisk().filter((one) => !one.theme)) {
      for (const line of ['--font-display: "Comic Sans MS", serif;', '.ui-x { --font-body: Arial; }']) {
        const messages = sheet(knownBadCopy(file, css, line));
        expect(messages.some((m) => /This stylesheet does not set --font-(?:display|body)/.test(m)), `${file} with "${line}" got ${JSON.stringify(messages)}`).toBe(true);
      }
    }
  });

  it('names a font family only in the two definitions of a theme’s stylesheet, and nowhere else', () => {
    const definitions = '[data-theme="sunlit"] { --font-display: "Fraunces", Georgia, serif; --font-body: "Inter", system-ui, sans-serif; }';
    // In a theme's stylesheet the two definitions may name a family, quoted or not.
    expect(sheet(definitions, true)).toEqual([]);
    // In any other stylesheet the same lines set a font, and are refused whatever their value.
    const refused = sheet(definitions);
    expect(refused.filter((m) => /This stylesheet does not set --font-(?:display|body)/.test(m))).toHaveLength(2);
    expect(refused.filter((m) => /A quoted string/.test(m))).toHaveLength(2);
    // Nowhere else in a theme's stylesheet: not in a rule, not through another variable, and not for a file or a colour.
    for (const [css, message] of [
      ['.ui-x { font-family: Georgia, serif; }', /A hard-coded font \("georgia"\)/],
      ['.ui-x { font-family: "Georgia"; }', /A hard-coded font \("Georgia"\)/],
      ['.ui-x { --ui-face: Arial; font-family: var(--ui-face); }', /A hard-coded font \("arial"\)/],
      ['--ui-face: "Georgia";\n.ui-x { font-family: var(--ui-face); }', /A quoted string \("Georgia"\) is not allowed in "--ui-face"/],
      ['--font-display: url(./fraunces.woff2);', /url\(\) is not allowed/],
      ['--font-display: #fff, serif;', /A raw colour \("#fff"\)/],
      ['--font-display: var(--nope), serif;', /An unknown token \(--nope\)/],
    ] as [string, RegExp][]) {
      expect(sheet(css, true).some((m) => message.test(m)), css).toBe(true);
    }
  });

  it('refuses, in a stylesheet that is no layout’s, every line a layout’s is refused for', () => {
    for (const { notOfASheet, refused, accepted } of CLOSED) {
      // The name of an animation is a layout's alone: a stylesheet that is no layout's has no prefix of its own.
      if (notOfASheet) continue;
      for (const [css, message] of refused) expect(sheet(css).some((m) => message.test(m)), css).toBe(true);
      for (const css of accepted) expect(sheet(css), css).toEqual([]);
    }
  });
});
