import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const ROOT = process.cwd();

// Checks hash files and compare them byte for byte, so a working tree must hold the bytes that are
// committed. Git turns LF into CRLF where core.autocrlf is true (the default on Windows), unless
// .gitattributes at the root says otherwise.

function git(cwd: string, args: string[], env: NodeJS.ProcessEnv = process.env): Buffer {
  const run = spawnSync('git', args, { cwd, env, maxBuffer: 256 * 1024 * 1024 });
  if (run.error) throw run.error;
  if (run.status !== 0) throw new Error(`git ${args.join(' ')} failed in ${cwd}:\n${run.stderr}`);
  return run.stdout;
}

// What git ls-files --eol says about every tracked file: "i/lf    w/crlf  attr/   <tab>path".
function lineEndings(): { path: string; committed: string; onDisk: string }[] {
  return git(ROOT, ['ls-files', '--eol', '-z'])
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((record) => {
      const fields = /^i\/(\S*)\s+w\/(\S*)\s+attr\/[^\t]*\t([\s\S]+)$/.exec(record);
      if (!fields) throw new Error(`git ls-files --eol printed a record this test cannot read: ${record}`);
      return { committed: fields[1] ?? '', onDisk: fields[2] ?? '', path: fields[3] ?? '' };
    });
}

// The rest runs in small scratch repositories in the temp folder. Each is used the way a machine is
// used whose git turns LF into CRLF (core.autocrlf=true, the default on Windows), whoever runs the
// test. A scratch repository reads no git setting of this machine or of its user, and no git attributes
// file of the machine's or of the user's.
const LAB = { root: '', env: {} as NodeJS.ProcessEnv };
const IDENTITY = ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false'];
const CRLF_MACHINE = ['-c', 'core.autocrlf=true', ...IDENTITY];
// The commits that make a scratch repository hold the bytes written below, with no conversion.
const AS_WRITTEN = ['-c', 'core.autocrlf=false', ...IDENTITY];

// A path given to git in a setting. There a backslash is the start of an escape, so the path has forward
// slashes, which Windows takes too.
function asGitPath(path: string): string {
  return path.replaceAll('\\', '/');
}

beforeAll(() => {
  LAB.root = mkdtempSync(join(tmpdir(), 'website-creator-checkout-'));
  // Git reads a global attributes file besides its config files, so an empty config still leaves the user's
  // attributes file to be read. The lab's config names an empty one in its place. GIT_CONFIG_NOSYSTEM skips
  // the machine's config file, not its attributes file, so GIT_ATTR_NOSYSTEM is set too.
  const noSettings = join(LAB.root, 'no-settings.gitconfig');
  const noAttributes = join(LAB.root, 'no-attributes');
  writeFileSync(noAttributes, '');
  writeFileSync(noSettings, `[core]\n\tattributesFile = "${asGitPath(noAttributes)}"\n`);
  LAB.env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: noSettings,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_ATTR_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
  };
});

afterAll(() => {
  if (LAB.root) rmSync(LAB.root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

function labGit(dir: string, args: string[], settings: string[] = CRLF_MACHINE): string {
  return git(dir, [...settings, ...args], LAB.env).toString('utf8').trimEnd();
}

// A small repository with the shapes this one has: text files, one of them in the kit and one with no
// line ending at all, a picture and a font. The picture and the font hold a CR, a LF and a zero byte,
// so that any change to them shows.
const TEXT_FILES: Record<string, Buffer> = {
  'index.html': Buffer.from('<!doctype html>\n<title>Café Söl</title>\n'),
  'no-newline.txt': Buffer.from('no line ending at all'),
  'Website Redesign Kit/01-design-system.md': Buffer.from('# Design system\n\nA rule.\n'),
};
const FILES: Record<string, Buffer> = {
  ...TEXT_FILES,
  'public/images/hero.webp': Buffer.from([0x52, 0x49, 0x46, 0x46, 0x0d, 0x0a, 0x00, 0x41]),
  'public/fonts/inter.woff2': Buffer.from([0x77, 0x4f, 0x46, 0x32, 0x0d, 0x0a, 0x00, 0x41]),
};
// A checkout that turns LF into CRLF changes these files, and no others.
const WITH_LINE_ENDINGS = Object.entries(TEXT_FILES)
  .filter(([, bytes]) => bytes.includes(0x0a))
  .map(([path]) => path)
  .sort();

// The first commit of a scratch repository: the files, and no .gitattributes yet.
function firstCommit(dir: string): void {
  mkdirSync(dir, { recursive: true });
  labGit(dir, ['init', '-q', '-b', 'main'], AS_WRITTEN);
  for (const [path, bytes] of Object.entries(FILES)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), bytes);
  }
  labGit(dir, ['add', '-A'], AS_WRITTEN);
  labGit(dir, ['commit', '-q', '-m', 'the files'], AS_WRITTEN);
}

// A second commit that adds this repository's .gitattributes.
function addAttributes(dir: string): void {
  const attributes = join(ROOT, '.gitattributes');
  if (!existsSync(attributes)) throw new Error('There is no .gitattributes at the root of the repository.');
  writeFileSync(join(dir, '.gitattributes'), readFileSync(attributes));
  labGit(dir, ['add', '.gitattributes'], AS_WRITTEN);
  labGit(dir, ['commit', '-q', '-m', 'add .gitattributes'], AS_WRITTEN);
}

// The paths whose bytes on disk are not the bytes committed for them.
function differentFromCommitted(dir: string): string[] {
  return Object.keys(FILES).filter((path) => {
    const committed = git(dir, ['cat-file', 'blob', `HEAD:${path}`], LAB.env);
    return !readFileSync(join(dir, path)).equals(committed);
  });
}

// What the next commit would change, compared with the commit that is checked out.
function staged(dir: string): string[] {
  return labGit(dir, ['diff', '--cached', '--name-only', '-z']).split('\0').filter(Boolean);
}

// An editor saves a file without changing it: the same bytes, a new time.
function savedAgain(path: string): void {
  writeFileSync(path, readFileSync(path));
  const later = new Date(Date.now() + 60_000);
  utimesSync(path, later, later);
}

describe('a checkout', () => {
  it('keeps every tracked text file in LF, and every picture and font as committed', () => {
    const wrong = lineEndings()
      .filter((file) => file.committed !== file.onDisk)
      .map((file) => `${file.path}: committed ${file.committed}, on disk ${file.onDisk}`);
    expect(
      wrong,
      'These files are not on disk as they are committed. Git writes CRLF on a machine whose core.autocrlf is true, '
        + 'unless .gitattributes says otherwise. A working tree that was checked out before .gitattributes pinned LF '
        + 'keeps its CRLF files until they are written again: with nothing uncommitted, run "git rm --cached -r -q ." '
        + 'and then "git reset --hard".',
    ).toEqual([]);
  });

  it('gives a fresh checkout the committed bytes where git would otherwise write CRLF', () => {
    const origin = join(LAB.root, 'origin-fresh');
    firstCommit(origin);

    // Git reads attributes files of the machine's and of the user's besides its own, and a user's can hold
    // any rule. With "* -text" there, the same checkout keeps the committed bytes, and the check below would
    // fail without saying why. So the lab's settings keep both out. Here the rule is given through the lab's
    // own settings; no file of the machine's or of the user's is touched.
    const rule = join(LAB.root, 'no-text-attributes');
    writeFileSync(rule, '* -text\n');
    const withRule = join(LAB.root, 'fresh-with-rule');
    labGit(
      LAB.root,
      ['clone', '-q', origin, withRule],
      ['-c', `core.attributesFile=${asGitPath(rule)}`, ...CRLF_MACHINE],
    );
    expect(differentFromCommitted(withRule)).toEqual([]);

    const without = join(LAB.root, 'fresh-without');
    labGit(LAB.root, ['clone', '-q', origin, without]);
    // With the lab's own setting and no .gitattributes, the checkout does change bytes, so this check can fail.
    expect(differentFromCommitted(without).sort()).toEqual(WITH_LINE_ENDINGS);

    addAttributes(origin);
    const pinned = join(LAB.root, 'fresh-with');
    labGit(LAB.root, ['clone', '-q', origin, pinned]);
    expect(
      differentFromCommitted(pinned),
      'After a fresh checkout with this .gitattributes, these files are not the bytes committed for them',
    ).toEqual([]);
  });

  it('never puts the CRLF bytes of an older working tree into a commit', () => {
    const origin = join(LAB.root, 'origin-older');
    firstCommit(origin);
    const older = join(LAB.root, 'older');
    labGit(LAB.root, ['clone', '-q', origin, older]);
    addAttributes(origin);
    labGit(older, ['pull', '--ff-only']);

    // The older working tree keeps its CRLF files until they are written again. They must never reach
    // a commit: not by "git add -A", not after an editor saves them, not by "git add --renormalize".
    const next = 'was used on an older working tree. The next commit would change';
    expect(differentFromCommitted(older).sort()).toEqual(WITH_LINE_ENDINGS);
    labGit(older, ['add', '-A']);
    expect(staged(older), `"git add -A" ${next}`).toEqual([]);

    for (const path of WITH_LINE_ENDINGS) savedAgain(join(older, path));
    labGit(older, ['add', '-A']);
    expect(staged(older), `An editor saved the files, then "git add -A" ${next}`).toEqual([]);

    labGit(older, ['add', '--renormalize', '.']);
    expect(staged(older), `"git add --renormalize ." ${next}`).toEqual([]);

    // staged() has to be able to name a file, or the three empty lists above show nothing. So, after them and
    // last, a real change: one line more in index.html.
    const page = join(older, 'index.html');
    writeFileSync(page, `${readFileSync(page, 'utf8')}<!-- one more line -->\n`);
    labGit(older, ['add', '-A']);
    expect(staged(older), 'A line was added to index.html, then "git add -A" was run: staged() names no file').toEqual([
      'index.html',
    ]);
  });
});
