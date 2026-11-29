// Writes docs/sign-off/library.md, the sign-off sheet of the library (Task 2.5 of plan.md; issue #265): one line per
// layout with the file of its sheet, the part "Left for the owner", and the table of the sheets. It is run after
// `npm run sheets`, and names the commit of main the sheets were drawn from, given on the command line.
//
//   node scripts/sign-off.mjs <the commit of main> <the day, as 29 November 2026>
//
// Every path it writes is checked to exist under artifacts/sheets/. The same file goes into the owner's folder as
// sign-off.md.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [commit = '', day = ''] = process.argv.slice(2);
if (!/^[0-9a-f]{7,40}$/.test(commit) || day === '') {
  console.error('Give the commit of main the sheets were drawn from, and the day. Usage: node scripts/sign-off.mjs <commit> <day>');
  process.exit(2);
}

const SHEETS = 'artifacts/sheets';
/** The section types in the order of the design format. */
const TYPES = [
  ['header', 'Header'], ['hero', 'Hero'], ['trust', 'Trust'], ['offers', 'Offers'], ['about', 'About'], ['process', 'Process'],
  ['features', 'Features'], ['gallery', 'Gallery'], ['pricing', 'Pricing'], ['reviews', 'Reviews'], ['location', 'Location'],
  ['faq', 'FAQ'], ['cta', 'Call to action'], ['contact', 'Contact and booking'], ['footer', 'Footer'],
];
/** The themes in the order the vision lists them. */
const THEMES = [
  ['sunlit', 'Sunlit'], ['clean-modern', 'Clean & Modern'], ['warm', 'Warm & Inviting'], ['luxury', 'Luxury & Elegant'],
  ['bold', 'Bold & Edgy'], ['playful', 'Playful & Fun'], ['nature', 'Nature & Organic'], ['retro', 'Retro & Nostalgic'],
  ['corporate', 'Corporate & Professional'], ['creative', 'Creative & Artistic'],
];
/**
 * What is left for the owner to look at, as the project manager listed it from the screening of the sheets: look-alike
 * pairs, and things a brief of Appendix L keeps. Each names the layout and what to look at. The pair of footer-7 and
 * footer-9 was on the list: on these sheets footer-9 has its photo strip and the two no longer look alike, by a look at
 * the sheets under Sunlit, Bold & Edgy and Luxury & Elegant (review of the pull request of issue #265).
 */
const LEFT = [
  ['trust-1 and trust-5', 'they look alike.'],
  ['offers-1 and offers-10', 'they look alike.'],
  ['faq-1 and faq-8', 'they look alike.'],
  ['cta-4 and cta-5', 'they look alike.'],
  ['hero-9', 'the right half of the page is empty.'],
  ['hero-10', 'at 390px, the width of a phone.'],
  ['hero-4', 'under Bold & Edgy and under Creative & Artistic.'],
  ['about-7', 'with six or more people.'],
  ['The last row of a grid', 'a row that cannot be filled: 5 or 7 items in rows of four, and the 8 logo squares.'],
  ['features-6', 'the empty cell beside its third group.'],
  ['location-2', 'the empty space at 1280px.'],
  ['contact-7', "its sheet shows a photograph in its slot, although the content format cannot carry one for a client's site today: a client's site draws the placeholder there until the format can."],
  ['footer-5 and footer-6', "footer-5's column of links from 880px, and footer-6's four columns. The plan's brief in Appendix L keeps them."],
  ['pricing-10', 'its list, with an empty cell.'],
];

/** The name of a layout, from its meta file: "name: 'Text beside a photo'". */
const nameOf = (type, layout) => {
  const meta = readFileSync(join('src', 'site', 'sections', type, String(layout), 'meta.ts'), 'utf8');
  return /name: '([^']+)'/.exec(meta)?.[1] ?? '';
};

let layouts = 0;
const lines = [];
for (const [type, name] of TYPES) {
  const built = readdirSync(join('src', 'site', 'sections', type), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d+$/.test(entry.name))
    .map((entry) => Number(entry.name))
    .sort((one, other) => one - other);
  for (const layout of built) {
    const paths = [1280, 390].map((width) => `sheets/<theme>/${type}-${width}.png`);
    for (const [theme] of THEMES) {
      for (const width of [1280, 390]) {
        if (!existsSync(join(SHEETS, theme, `${type}-${width}.png`))) throw new Error(`sheets/${theme}/${type}-${width}.png was not written.`);
      }
    }
    lines.push(`- \`${type}-${layout}\` ${nameOf(type, layout)}: ${name}. \`${paths[0]}\` and \`${paths[1]}\`.`);
    layouts += 1;
  }
}
if (layouts !== 150) throw new Error(`${layouts} layouts under src/site/sections, and the library holds 150.`);

const head = ['Section type', ...THEMES.map(([id, name]) => `${name}<br>\`${id}\``)];
const table = ['| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|'];
for (const [type, name] of TYPES) {
  const row = [`${name}<br>\`${type}\``];
  for (const [theme] of THEMES) row.push([1280, 390].map((width) => `\`sheets/${theme}/${type}-${width}.png\``).join('<br>'));
  table.push('| ' + row.join(' | ') + ' |');
}

const doc = `# Library sign-off: every layout under every theme

**The sheets were made on ${day}, and they show \`main\` at commit \`${commit}\`, drawn by the tool of issue #265.**

No layout ships until a person has looked at it under all ten themes. This sheet is for that look. An agent made the sheets and screened them first. An agent never approves: the owner does.

## What signing means

Signing means that you have looked at every one of the 150 layouts under each of the ten themes, and that each one is right as it is. It also means that every change you asked for has been made and looked at again. Nothing is announced before this sheet is signed.

## How to look

The sheets are pictures, so they are not in the repository. They were copied for you into \`C:\\Users\\ourde\\AppData\\Local\\Temp\\opencode\\library-sign-off\\\`. Keep a copy of that folder somewhere of your own: a temp folder can be emptied.

- \`sheets\\<theme>\\<section type>-1280.png\` is one sheet: the ten layouts of one section type under one theme, one under another, each with its name above it, at a computer's width. The same sheet at a phone's width ends in \`-390.png\`.
- Each layout is shown whole, as a visitor sees it on the builder: its frame is as tall as the layout, a photograph stands in every photo slot, a header's menu has its links, and a button is a button. The photographs are example photographs of the tool, not the business's own: they are houses, work in a home and people, for the example business of the wording. The phone number on a sheet is one reserved for fiction, so that the links that need a number are there.
- A downloaded site is another matter: a photo slot a visitor leaves empty carries the plan's own grey placeholder there, by design, until the owner fills it.
- \`gallery\\index.html\` lists every layout under every theme as a page of its own, with four wordings (default, long, minimum, many), and every sheet as a page. The pages of a layout are the pages the sweep measures, and each gives the layout one section on its own, with a flat square in a photo slot: open a sheet to see a layout as it stands on a page. Opened straight from the folder, a page draws with the computer's own fonts in place of the theme's fonts. The sheets show the theme's fonts.
- \`old-2026-11-28\\\` holds what was left in this folder from 28 November 2026 and is not current: the long contact pictures of the earlier sheets, which were cut at 1,400px, and the report, the template and the tools of that day. Nothing was deleted.

To make the sheets and the gallery again, be at commit \`${commit}\` with the tool of issue #265, run \`node scripts/sheets-photos.mjs\` once for the photographs, then \`npm run sheets\`, then \`npm run gallery\`.

## Left for the owner

Things the screening saw that a person must decide on. One line each: the layout, and what to look at.

footer-7 and footer-9 looked alike on the earlier sheets, where footer-9 had no photograph to draw. On these sheets footer-9 has a band of photograph above its footer and no button, and footer-7 has its call button at the right and no band, as a look at the sheets under Sunlit, Bold & Edgy and Luxury & Elegant shows: the pair is off this list.

${LEFT.map(([layout, what]) => `- \`${layout}\`: ${what}`).join('\n')}

## How to ask for a change

One line for each change: the layout's name, the theme, and what is wrong. Write \`all themes\` when the same thing shows under every theme. For example:

- \`hero-9, all themes: the right half of the page is empty at 1280px.\`
- \`contact-1, Sunlit: the labels sit inside the fields.\`

Put the lines in the pull request that adds this sheet, or in the table under "Changes you ask for" below. What the agents saw when they screened these sheets is in that pull request, under "Seen in the sheets". It is a list of things to look at, not a verdict.

## Each change is made and looked at again, and the sheet is signed again

Each change you ask for is made, checked by \`npm run check\`, and drawn on a new sheet for you to look at. After the last change, this sheet is signed again: a signature holds for the sheets it names, made from the commit it names.

## Changes you ask for

| # | The layout, the theme, and what is wrong | Done and looked at again on (day) |
|---|---|---|
| 1 | | |
| 2 | | |
| 3 | | |
| 4 | | |
| 5 | | |

## The layouts

One line per layout: its name, its section type, and the file of its sheet under each theme folder.

${lines.join('\n')}

## The sheets

One row per section type, one column per theme. Each cell names the sheet of that section type under that theme, at the computer's width and at the phone's width.

${table.join('\n')}

Name: ______________________________

Day: ______________________________
`;

writeFileSync('docs/sign-off/library.md', doc);
console.log(`docs/sign-off/library.md: ${layouts} layouts, ${THEMES.length} theme columns, ${lines.length + THEMES.length * TYPES.length * 2} paths, all found under ${SHEETS}.`);
