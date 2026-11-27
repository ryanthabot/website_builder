// A one-off probe for issue #148. It reads plan.md, never changing it, and holds every file the plan gives in a fenced
// block (the line above the block names the path in backticks) up to that block, line for line. It prints the files
// that exist and differ, the files that exist and are the same, and the files the plan gives that are not on disk yet.
// Run from the worktree root: node artifacts/issue-148/stale-copies.mjs
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = process.cwd();
const PLAN = readFileSync(join(ROOT, 'plan.md'), 'utf8').split(/\r?\n/);
const FENCE = /^(`{3,}|~{3,})(\S*)\s*$/;

const linesOf = (text) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  while (lines.length && lines.at(-1) === '') lines.pop();
  return lines;
};

const pathNamed = (line) => /`((?:src|tests|scripts|public)\/[^`\s]+)`/.exec(line)?.[1];

const same = [];
const differ = [];
const missing = [];
for (let at = 0; at < PLAN.length; at++) {
  const open = FENCE.exec(PLAN[at]);
  if (!open) continue;
  let close = at + 1;
  for (; close < PLAN.length && !PLAN[close].startsWith(open[1]); close++);
  let above = at - 1;
  while (above >= 0 && PLAN[above].trim() === '') above--;
  const named = above === -1 ? undefined : pathNamed(PLAN[above]);
  if (named) {
    const body = PLAN.slice(at + 1, close);
    const file = join(ROOT, named);
    if (!existsSync(file)) missing.push(`${named} (plan.md ${at + 2})`);
    else {
      const disk = linesOf(readFileSync(file, 'utf8'));
      const text = disk.join('\n');
      const want = linesOf(body.join('\n')).join('\n');
      if (text === want) same.push(`${named} (plan.md ${at + 2}, ${disk.length} lines)`);
      else differ.push(`${named} (plan.md ${at + 2}: plan ${linesOf(body.join('\n')).length} lines, disk ${disk.length} lines)`);
    }
  }
  at = close;
}

console.log(`Blocks of plan.md that name a file: ${same.length + differ.length + missing.length}`);
console.log(`\nThe same as the plan (${same.length}):`);
for (const one of same) console.log(`  ${one}`);
console.log(`\nDifferent from the plan (${differ.length}):`);
for (const one of differ) console.log(`  ${one}`);
console.log(`\nNot on disk yet (${missing.length}):`);
for (const one of missing) console.log(`  ${one}`);
