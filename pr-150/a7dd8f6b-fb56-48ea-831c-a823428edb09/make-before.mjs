// A one-off tool for the screenshots of PR #150 (issue #148). It takes the three files as `main` had them before the
// pull request, at a712525, out of git and puts them beside the page that draws them. Nothing tracked changes:
// `artifacts/` is ignored by git.
//
// The copy of the old `src/site/parts/index.tsx` lives in another folder, so its three relative imports are written as
// addresses from the root of the project. That is the only edit, and it changes no line of the code itself.
//
// Run from the worktree root: node artifacts/issue-148/preview/make-before.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const AT = 'a712525'; // `main` before this pull request: the commit the issue names
const OUT = 'artifacts/issue-148/preview/before';

const at = (path) => execFileSync('git', ['show', `${AT}:${path}`], { encoding: 'utf8' });
mkdirSync(OUT, { recursive: true });

for (const [from, to] of [
  ['src/site/parts/parts.css', 'parts.css'],
  ['src/site/themes/styles/base.css', 'base.css'],
]) {
  writeFileSync(`${OUT}/${to}`, at(from));
  console.log(`${OUT}/${to}: ${at(from).split('\n').length - 1} lines, as ${AT} has ${from}.`);
}

const parts = at('src/site/parts/index.tsx');
const moved = parts.replaceAll("from '../", "from '/src/site/");
if (moved === parts || moved.includes("from '../")) throw new Error('The old index.tsx does not import the way this tool expects.');
writeFileSync(`${OUT}/parts-before.tsx`, moved);
console.log(`${OUT}/parts-before.tsx: ${moved.split('\n').length - 1} lines, as ${AT} has src/site/parts/index.tsx, with its relative imports written from the root.`);
