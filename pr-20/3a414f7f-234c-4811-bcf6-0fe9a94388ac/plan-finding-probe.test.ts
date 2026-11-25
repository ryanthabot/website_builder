// A throwaway probe for a finding about plan.md. It is not committed.
import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { SECTION_TYPES, type Design } from '../../src/site/spec/design';
import { validateContent } from '../../src/site/spec/validate';
import { buildFixtureContent } from '../../artifacts/probe-14/fixtures-b5';

it('writes what validateContent says about the wording the plan builds', () => {
  const design: Design = {
    v: 1,
    theme: 'sunlit',
    colours: { preset: 'teal-sun' },
    sections: SECTION_TYPES.map((type) => ({ id: type, type, layout: 1 })),
  };
  const out: string[] = [];
  for (const size of ['default', 'long', 'min', 'many'] as const) {
    const issues = validateContent(buildFixtureContent(design, size), design);
    out.push(`${size}: ${issues.length} issues`);
    for (const i of issues) out.push(`  ${i.code} ${i.sectionId}:${i.path}: ${i.message}`);
  }
  writeFileSync('artifacts/probe-14/fixtures-b5.txt', `${out.join('\n')}\n`);
});
