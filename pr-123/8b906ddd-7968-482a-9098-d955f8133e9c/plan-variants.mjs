// Variants of the fixed plan for the probe: the tests of Task 1.12 as fixed, and the script of K.2 with one fault of #117 put back.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const fixed = readFileSync('plan.md', 'utf8').split(/\r?\n/);
const old = execFileSync('git', ['show', 'd405b62:plan.md'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }).split(/\r?\n/);
const blockOf = (plan) => {
  const at = plan.findIndex((line) => /^### K\.2 /.test(line));
  const open = plan.findIndex((line, i) => i > at && /^```js\s*$/.test(line));
  const close = plan.findIndex((line, i) => i > open && line.startsWith('```'));
  return { open, close };
};
const once = (lines, from, to) => {
  const found = lines.flatMap((line, at) => (line.includes(from) ? [at] : []));
  if (found.length !== 1) throw new Error(`"${from}" is on ${found.length} lines.`);
  const out = [...lines];
  out[found[0]] = out[found[0]].replace(from, to);
  return out;
};
const variant = (name, script) => {
  const { open, close } = blockOf(fixed);
  const out = [...fixed.slice(0, open + 1), ...script, ...fixed.slice(close)];
  const path = `artifacts/plan-${name}.md`;
  writeFileSync(path, out.join('\n'));
  console.log(path);
};
const fixedBlock = (() => { const { open, close } = blockOf(fixed); return fixed.slice(open + 1, close); })();
const oldBlock = (() => { const { open, close } = blockOf(old); return old.slice(open + 1, close); })();
variant('k2-as-before-117', oldBlock);
variant('k2-the-word-rule', once(once(fixedBlock, 'const isMarker = (line) => /SAMPLE/.test(commentOf(line));', 'const isMarker = (line) => /SAMPLE/.test(line);'), '!isMarker(configLines[index - 1])', '!/SAMPLE/.test(configLines[index - 1])'));
variant('k2-split-on-lf', once(fixedBlock, 'text.split(/\\r?\\n/)', "text.split('\\n')"));
