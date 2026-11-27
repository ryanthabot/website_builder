// Runs tests/unit/parts-nav-links.test.tsx against another commit, without touching the tree:
//
//   node artifacts/navlinks-isblank/run.mjs <commit> <name>
//
// The commit is read with git archive into a folder under Temp/opencode, the test file of the worktree is copied in,
// and a directory junction named node_modules leads to the worktree's. The junction is removed after the run, and
// without recursion. The output is kept beside this script as <name>.txt.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, rmdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [rev, name = rev] = process.argv.slice(2);
if (!rev) throw new Error('Give a commit, and a name for its folder: node artifacts/navlinks-isblank/run.mjs <commit> <name>');

const here = fileURLToPath(new URL('.', import.meta.url));
const root = process.cwd();
const TEST = 'tests/unit/parts-nav-links.test.tsx';
const PART = 'src/site/parts/index.tsx';
const base = join(tmpdir(), 'opencode', 'navlinks-isblank', name);
const tree = join(base, 'tree');
mkdirSync(tree, { recursive: true });

// 1. The commit as a tree, with the test file of the worktree copied in.
execFileSync('git', ['archive', '--format=tar', '-o', join(base, 'tree.tar'), rev]);
execFileSync('tar', ['-xf', join(base, 'tree.tar'), '-C', tree]);
copyFileSync(join(root, TEST), join(tree, TEST));

// 2. What the commit's helper says, so that the run is read beside its code. git grep exits with 1 when no line matches.
const grep = () => {
  try {
    return execFileSync('git', ['grep', '-n', '-e', 'isBlank', '-e', 'trim()', rev, '--', PART], { encoding: 'utf8' });
  } catch {
    return `(no line of ${PART} names isBlank or trim())\n`;
  }
};
const helper = grep();
console.log(`git grep -n -e isBlank -e "trim()" ${rev} -- ${PART}\n${helper}`);

// 3. A directory junction named node_modules leads to the worktree's.
const junction = join(tree, 'node_modules');
symlinkSync(join(root, 'node_modules'), junction, 'junction');
const { bin } = JSON.parse(readFileSync(join(root, 'node_modules/vitest/package.json'), 'utf8'));
const vitest = join(root, 'node_modules/vitest', typeof bin === 'string' ? bin : bin.vitest);
let output = '';
try {
  output = execFileSync(process.execPath, [vitest, 'run', TEST, '--reporter=verbose'], { cwd: tree, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
} catch (error) {
  output = `${error.stdout ?? ''}${error.stderr ?? ''}\n(exit ${error.status})`;
}

// 4. The junction goes first, and only then the tree.
rmdirSync(junction);
if (existsSync(junction)) throw new Error(`The junction ${junction} is still there, so the tree is left in place: ${tree}.`);
rmSync(tree, { recursive: true, force: true });
writeFileSync(join(here, `${name}.txt`), `Commit ${rev} (${name}).\ngit grep -n -e isBlank -e "trim()" ${rev} -- ${PART}\n${helper}\n${output}`);
console.log(output);
