// Probe for Task 1.3. Not committed.
// Lists what the four files export, then compiles a file that imports every name of the task's
// "Produces" line under the repository's own tsconfig.json. The same file with one name that does
// not exist must fail to compile.
// Usage: node exports.mjs <repository root> <folder for the output>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const [rootArg, outArg] = process.argv.slice(2);
const root = resolve(rootArg).replace(/\\/g, '/');
const out = resolve(outArg).replace(/\\/g, '/');
mkdirSync(out, { recursive: true });

const FILES = ['content', 'schema', 'validate', 'samples'];
const exportsOf = {};
for (const name of FILES) {
  const text = readFileSync(join(root, 'src/site/spec', `${name}.ts`), 'utf8');
  exportsOf[name] = [...text.matchAll(/^export (type|interface|const|function) (\w+)/gm)].map((m) => ({ kind: m[1], name: m[2] }));
}
const typesOf = (file) => exportsOf[file].filter((e) => e.kind === 'type' || e.kind === 'interface').map((e) => e.name);
const valuesOf = (file) => exportsOf[file].filter((e) => e.kind === 'const' || e.kind === 'function').map((e) => e.name);

// The task's "Produces" line, plan.md line 784: the content types of Appendix B, then the names it lists.
const PRODUCES = {
  content: ['FieldKind', 'Price', 'PhotoRef', 'Button', 'Figure', 'SiteContent', 'HeaderContent', 'HeroContent', 'TrustContent', 'OfferItem', 'OffersContent',
    'AboutContent', 'ProcessContent', 'FeaturesContent', 'GalleryContent', 'PricingContent', 'ReviewsContent', 'LocationContent', 'FaqContent', 'CtaContent',
    'ContactContent', 'FooterContent', 'ContentShapes', 'SectionContent', 'ContentOf', 'Content'],
  schema: ['FieldRule', 'SECTION_RULES', 'SITE_RULES'],
  validate: ['ContentIssue', 'validateContent', 'isBlocking'],
  samples: ['sampleMarks', 'SampleMark'],
};
const missing = Object.entries(PRODUCES).flatMap(([file, names]) => names.filter((n) => !exportsOf[file].some((e) => e.name === n)).map((n) => `${file}.ts: ${n}`));
const EXTRA = 'noSuchExport';

const source = (extra) => [
  `import type { ${typesOf('content').join(', ')} } from '${root}/src/site/spec/content';`,
  `import type { ${typesOf('schema').join(', ')} } from '${root}/src/site/spec/schema';`,
  `import { ${valuesOf('schema').join(', ')} } from '${root}/src/site/spec/schema';`,
  `import type { ${typesOf('validate').join(', ')} } from '${root}/src/site/spec/validate';`,
  `import { ${[...valuesOf('validate'), ...(extra ? [extra] : [])].join(', ')} } from '${root}/src/site/spec/validate';`,
  `import type { ${typesOf('samples').join(', ')} } from '${root}/src/site/spec/samples';`,
  `import { ${valuesOf('samples').join(', ')} } from '${root}/src/site/spec/samples';`,
  `import type { Design, SectionType } from '${root}/src/site/spec/design';`,
  '',
  '// Every name of the "Produces" line, used as the line describes it.',
  "type EveryShape = HeaderContent | HeroContent | TrustContent | OffersContent | AboutContent | ProcessContent | FeaturesContent | GalleryContent | PricingContent | ReviewsContent | LocationContent | FaqContent | CtaContent | ContactContent | FooterContent;",
  "const kind: FieldKind = 'marketing';",
  "const rule: FieldRule = { path: 'heading', kind: 'fact', type: 'text', label: 'Heading', hint: 'h', example: 'e', required: true, max: 70 };",
  'const sections: Record<SectionType, SectionRules> = SECTION_RULES;',
  'const siteRules: FieldRule[] = SITE_RULES;',
  "const issue: ContentIssue = { sectionId: 'site', path: 'phone', code: 'EXAMPLE_FACT', message: 'm' };",
  'const validate: (content: Content, design: Design) => ContentIssue[] = validateContent;',
  'const blocking: (issues: ContentIssue[]) => boolean = isBlocking;',
  'const marks: (content: Content, examples: Content, design: Design) => SampleMark[] = sampleMarks;',
  "const mark: SampleMark = { sectionId: 'offers', path: 'heading', text: 't' };",
  "const shapes: ContentShapes = { header: {}, hero: { headline: '', primaryButton: { label: '', target: '#c' } }, trust: {}, offers: { heading: '', items: [] }, about: { heading: '', paragraphs: [] }, process: { heading: '', steps: [] }, features: { heading: '', items: [] }, gallery: { photos: [] }, pricing: { heading: '', plans: [] }, reviews: { reviews: [] }, location: {}, faq: { heading: '', items: [] }, cta: { heading: '', button: { label: '', target: '#c' } }, contact: { heading: '', fields: { message: true } }, footer: {} };",
  "const of: ContentOf<'faq'> = shapes.faq;",
  'const section: SectionContent = of;',
  "const site: SiteContent = { businessName: 'n' };",
  "const price: Price = { kind: 'fixed', amount: '45' };",
  "const photo: PhotoRef = { photoId: 'p', alt: 'a' };",
  "const button: Button = { label: 'l', target: '#c' };",
  "const figure: Figure = { value: '1', label: 'l' };",
  'const list: ListRule = { min: 0, max: 1 };',
  "const code: IssueCode = 'REQUIRED';",
  'const fieldType: FieldType = rule.type;',
  "const item: OfferItem = { name: 'One' };",
  'const trust: TrustContent = shapes.trust;',
  'export const used: unknown[] = [kind, rule, sections, siteRules, issue, validate, blocking, marks, mark, shapes, of, section, site, price, photo, button, figure, list, code, fieldType, item, trust, expand, SITE_LISTS];',
  'export type { EveryShape };',
  '',
].join('\n');
const GOOD = 'uses-every-name.ts';
const BAD = 'missing-name.ts';
writeFileSync(join(out, GOOD), source(''), 'utf8');
writeFileSync(join(out, BAD), source(EXTRA), 'utf8');

const tsc = (file) => {
  const config = join(out, `tsconfig.${file}.json`);
  writeFileSync(config, `${JSON.stringify({ extends: `${root}/tsconfig.json`, include: [file] }, null, 2)}\n`, 'utf8');
  const result = spawnSync('npx.cmd', ['tsc', '--noEmit', '-p', config], { cwd: root, encoding: 'utf8', shell: true, env: { ...process.env, NO_COLOR: '1' } });
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}`.replace(/\u001b\[[0-9;]*m/g, '');
  writeFileSync(join(out, `${file}.log`), log, 'utf8');
  return { status: result.status, log: log.trim() };
};
const good = tsc(GOOD);
const bad = tsc(BAD);
const produced = Object.values(PRODUCES).flat().length;
const total = FILES.flatMap((f) => exportsOf[f]).length;
const badLines = bad.log.split('\n').filter(Boolean);
const md = [
  '# The exports of the four files',
  '',
  '| File | Exports |',
  '|---|---|',
  ...FILES.map((f) => `| \`${f}.ts\` | ${exportsOf[f].length}: ${exportsOf[f].map((e) => `\`${e.name}\``).join(', ')} |`),
  '',
  `${total} names are exported. The task's "Produces" line names ${produced} of them (${Object.entries(PRODUCES).map(([f, n]) => `${n.length} in ${f}.ts`).join(', ')}). ${missing.length === 0 ? 'All of them exist.' : `Missing: ${missing.join(', ')}.`} The other ${total - produced} are exported too, as the plan writes them.`,
  '',
  '| Check | Result |',
  '|---|---|',
  `| \`${GOOD}\`, which imports every exported name and uses each of the "Produces" line as the line describes it, under the repository's tsconfig.json | exit ${good.status}. ${good.status === 0 ? '0 errors.' : good.log} |`,
  `| \`${BAD}\`, the same file with \`${EXTRA}\` added to the import from validate.ts | exit ${bad.status}. ${badLines.length} error line${badLines.length === 1 ? '' : 's'}: ${badLines.map((l) => (l.match(/error (TS\d+)/) ?? ['no code'])[1]).join(', ')}. ${badLines[0] ?? ''} |`,
  '',
].join('\n');
writeFileSync(join(out, 'exports.md'), md, 'utf8');
console.log(md);
process.exit(good.status === 0 && bad.status !== 0 && missing.length === 0 ? 0 : 1);
