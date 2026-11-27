// Issue #68. What each size of Appendix B.5 fills, measured on the plan's own code.
//
// The plan's Appendix A, B.1 to B.5 and the repository's vitest.config.ts are copied into a scratch folder under
// artifacts/ (which git ignores), with a probe test. For each of the five sizes, on a site with one section of each of
// the 15 types, the probe reads every value B.5 builds next to its rule, and counts what is at a limit, under it and
// over it. `fixtures.ts` is not on main (Task 1.8 makes it), so it is read from the plan.
//
// Usage: node artifacts/issue-68/b5-sizes.mjs [path of plan.md]
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const PLAN_FILE = process.argv[2] ?? join(ROOT, 'plan.md');
const PLAN = readFileSync(PLAN_FILE, 'utf8').split(/\r?\n/);
const VITEST = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');

const levelOf = (line) => line.match(/^(#+) /)?.[1]?.length ?? 0;
function section(heading) {
  const at = PLAN.findIndex((line) => heading.test(line));
  if (at === -1) throw new Error(`plan.md has no heading that matches ${heading}.`);
  const end = PLAN.findIndex((line, i) => i > at && levelOf(line) >= levelOf(PLAN[at]));
  return PLAN.slice(at, end === -1 ? undefined : end);
}
/** The first TypeScript block under a heading, as the tests of the plan find a file it gives in full. */
function fileOf(heading) {
  const lines = section(heading);
  const open = lines.findIndex((line) => /^```ts\s*$/.test(line));
  if (open === -1) throw new Error(`plan.md gives no TypeScript block under ${heading}.`);
  const close = lines.findIndex((line, i) => i > open && line.startsWith('```'));
  return lines.slice(open + 1, close);
}

const FILES = [
  ['src/site/spec/design.ts', /^## Appendix A: /],
  ['src/site/spec/content.ts', /^### B\.1 /],
  ['src/site/spec/schema.ts', /^### B\.2 /],
  ['src/site/spec/validate.ts', /^### B\.3 /],
  ['src/site/spec/samples.ts', /^### B\.4 /],
  ['src/site/spec/fixtures.ts', /^### B\.5 /],
];

const PROBE = `
import { it } from 'vitest';
import { SECTION_TYPES } from '../../src/site/spec/design';
import { SITE_LISTS, SITE_RULES, SECTION_RULES } from '../../src/site/spec/schema';
import type { FieldRule, ListRule } from '../../src/site/spec/schema';
import type { Design, SectionType } from '../../src/site/spec/design';
import { buildFixtureContent } from '../../src/site/spec/fixtures';
import type { FixtureSize } from '../../src/site/spec/fixtures';
import { validateContent } from '../../src/site/spec/validate';

/** Every value a rule builds, where its path lands in what B.5 built. "*" walks a list. A field left out is undefined. */
function valuesOf(root: unknown, path: string): unknown[] {
  const segs = path.split('.');
  const out: unknown[] = [];
  const walk = (node: unknown, at: number): void => {
    if (at === segs.length) {
      out.push(node);
      return;
    }
    const seg = segs[at];
    if (seg === '*') {
      for (const item of (node as unknown[] | undefined) ?? []) walk(item, at + 1);
      return;
    }
    const record = node as Record<string, unknown> | undefined;
    if (record === undefined || record === null) return;
    if (at === segs.length - 1 && record[seg] === undefined) out.push(undefined);
    else walk(record[seg], at + 1);
  };
  walk(root, 0);
  return out;
}

const BUTTON_MAX = 24;

it('measures what each size fills', () => {
  const design: Design = {
    v: 1, theme: 'sunlit', colours: { preset: 'teal-sun' }, sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })),
  };
  const counted = (rules: FieldRule[], lists: Record<string, ListRule>, built: Record<string, unknown>, into: Record<string, number[]>): void => {
    for (const rule of rules) {
      const values = valuesOf(built, rule.path).filter((v) => v !== undefined);
      let max = rule.max;
      if (rule.type === 'button') max = BUTTON_MAX;
      const lengthOf = (v: unknown): number => (typeof v === 'string' ? v.length : rule.type === 'button' ? (v as { label: string }).label.length : -1);
      const group = rule.type === 'text' || rule.type === 'long' ? 'text' : rule.type === 'button' ? 'button' : rule.type === 'url' || rule.type === 'target' || rule.type === 'email' ? 'address' : 'other';
      const cells = into[group]!;
      if (group === 'other') {
        cells[3] += values.length;
        continue;
      }
      for (const v of values) {
        const n = lengthOf(v);
        if (max === undefined) cells[4] += 1;
        else if (n === max) cells[0] += 1;
        else if (n < max) { cells[1] += 1; (into.detail ??= []).push(rule.path + ' len=' + n + ' max=' + max); }
        else cells[2] += 1;
      }
    }
    for (const [key, rule] of Object.entries(lists)) {
      const [outer, inner] = key.split('.*.');
      // A list on a section is counted once. A list inside the items of another list is counted once per outer item:
      // what is measured is how many it has, against its own limits.
      const listsOfIt = inner === undefined ? [((built[outer] as unknown[] | undefined) ?? []).length] : (((built[outer] as Record<string, unknown>[] | undefined) ?? []).map((item) => ((item[inner] as unknown[] | undefined) ?? []).length));
      for (const length of listsOfIt) {
        const cells = into.list!;
        if (rule.max === rule.min) cells[4] += 1;
        else if (length === rule.max) cells[0] += 1;
        else if (length === rule.min) cells[1] += 1;
        else cells[3] += 1;
        if (length > rule.max || length < rule.min) cells[2] += 1;
      }
    }
  };

  for (const size of ['default', 'long', 'min', 'many', 'special'] as FixtureSize[]) {
    const content = buildFixtureContent(design, size);
    const into: Record<string, number[]> = { text: [0, 0, 0, 0, 0], button: [0, 0, 0, 0, 0], address: [0, 0, 0, 0, 0], other: [0, 0, 0, 0, 0], list: [0, 0, 0, 0, 0], detail: [] };
    counted(SITE_RULES, SITE_LISTS, content.site as unknown as Record<string, unknown>, into);
    for (const section of design.sections) {
      const { fields, lists } = SECTION_RULES[section.type as SectionType];
      counted(fields, lists, content.sections[section.id] as unknown as Record<string, unknown>, into);
    }
    const issues = validateContent(content, design);
    const histogram = {};
    for (const one of into.detail) { const [path, len, max] = one.split(' '); const m = /max=(\\d+)/.exec(max)[1]; const l = /len=(\\d+)/.exec(len)[1]; (histogram[m] ??= {})[l] = ((histogram[m] ??= {})[l] ?? 0) + 1; const paths = (histogram[m].paths ??= new Set()); if (!path.includes('*')) paths.add(path); }
    for (const m of Object.keys(histogram)) histogram[m].paths = [...histogram[m].paths];
    console.log('UNDER ' + size + ' ' + JSON.stringify(histogram));
    // [0] at the limit, [1] under it, [2] over it, [3] other, [4] no limit given (for texts) or a fixed length (for lists)
    const said = Object.fromEntries(Object.entries(into).map(([k, v]) => [k, { atLimit: v[0], under: v[1], over: v[2], other: v[3], noLimitOrFixed: v[4] }]));
    console.log('SIZE ' + size + ' ' + JSON.stringify({ ...said, issues: issues.length, site: content.site }));
    const samples = { businessName: content.site.businessName, tagline: content.site.tagline, email: content.site.email, phone: content.site.phone, areas: content.site.areas, hours: content.site.hours };
    console.log('SITE ' + size + ' ' + JSON.stringify(samples));
    const hero = content.sections['hero'] as Record<string, unknown>;
    console.log('HERO ' + size + ' ' + JSON.stringify({ heading: hero?.heading, intro: hero?.intro }));
  }
});
`;

const folder = mkdtempSync(join(ROOT, 'artifacts', 'issue-68', 'b5-'));
for (const [file, heading] of FILES) {
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), `${fileOf(heading).join('\n')}\n`);
}
mkdirSync(dirname(join(folder, 'tests/unit/probe.test.ts')), { recursive: true });
writeFileSync(join(folder, 'tests/unit/probe.test.ts'), PROBE);
writeFileSync(join(folder, 'vitest.config.ts'), readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8'));
writeFileSync(join(folder, 'package.json'), '{ "name": "scratch", "private": true, "type": "module" }\n');

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^VITE(ST)?_|^FORCE_COLOR$/.test(name)));
env.NO_COLOR = '1';
const ran = spawnSync(process.execPath, [VITEST, 'run', 'tests/unit/probe.test.ts', '--reporter=verbose'], { cwd: folder, env, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const lf = (text) => (text ?? '').replaceAll('\r\n', '\n');
console.log(`plan.md: ${PLAN_FILE}`);
console.log(lf(ran.stdout).split('\n').filter((line) => /^(SIZE|UNDER) /.test(line)).map((line) => line.replace(/"site":\{.*\}\}$/, '}')).join('\n'));
if (ran.status !== 0) console.log(lf(ran.stdout) + '\n' + lf(ran.stderr));
console.log(`exit ${ran.status}`);
rmSync(folder, { recursive: true, force: true });
