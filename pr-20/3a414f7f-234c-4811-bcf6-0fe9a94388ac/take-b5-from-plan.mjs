// Takes the fixture builder of plan.md (Appendix B.5) straight from the plan's text, so that no one copies it by
// hand, and writes it where a throwaway test can import it. Run from the root of the repository.
import { readFileSync, writeFileSync } from 'node:fs';

const lines = readFileSync('plan.md', 'utf8').split(/\r?\n/);
const start = lines.findIndex((line) => line.startsWith('### B.5 '));
if (start === -1) throw new Error('plan.md has no section B.5.');
const open = lines.findIndex((line, at) => at > start && /^```ts\s*$/.test(line));
const close = lines.findIndex((line, at) => at > open && /^```\s*$/.test(line));
if (open === -1 || close === -1) throw new Error('plan.md B.5 has no TypeScript block.');
const body = lines.slice(open + 1, close);
// In the plan the builder sits in src/site/spec/. From artifacts/probe-14/ the same files are reached another way.
const moved = body.map((line) => line.replaceAll("from './", "from '../../src/site/spec/"));
const imports = moved.filter((line) => line.startsWith('import '));
if (imports.length !== 3 || imports.some((line) => !line.includes("from '../../src/site/spec/"))) {
  throw new Error(`B.5 does not import the three files expected:\n${imports.join('\n')}`);
}
writeFileSync('artifacts/probe-14/fixtures-b5.ts', `${moved.join('\n')}\n`);
console.log(`Wrote ${body.length} lines of plan.md (lines ${open + 2} to ${close}) to artifacts/probe-14/fixtures-b5.ts.`);
