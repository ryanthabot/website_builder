// The probe of issue #325: does the end-to-end run's marker reach the Worker, beside a `.dev.vars` that holds a key?
//
// Run from the root of the tree:  node artifacts/probe-325/probe.mjs
//
// What it does, in order:
// 1. Refuses to run if a `.dev.vars` is already in the tree (a developer's file is never touched).
// 2. Writes `.dev.vars` from the committed example, with a MADE-UP key in place of the empty one.
// 3. Starts the dev server exactly as the `webServer` of playwright.config.ts starts it: the same command (drawn from
//    the same port), `shell: true`, and the environment `{ ...process.env, ...webServer.env }` with the marker
//    `E2E_RUN=1` in it (node_modules/playwright/lib/runner/index.js, WebServerPlugin._startProcess).
// 4. Creates a design and sends it through the real routes, as tests/e2e/api/designs.spec.ts does.
// 5. Prints what the server logged, stops the server, and deletes the `.dev.vars` it wrote.
//
// Nothing can be sent: the key is made up, and the sending service refuses it (401) whenever it is asked.

import { randomBytes } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { portOf } from '../../playwright.config.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = fileURLToPath(new URL('./probe.log', import.meta.url));
const EXAMPLE = join(ROOT, '.dev.vars.example');
const LOCAL = join(ROOT, '.dev.vars');
/** The marker of the end-to-end run, as the ruling of issue #325 names it. */
const MARKER = 'E2E_RUN';
/** Made up for this probe: no one's key. The sending service answers 401 to it, and nothing is sent. */
const MADE_UP_KEY = `re_${'probe325'.padEnd(32, '0')}`;
const DUMMY = 'XXXX.DUMMY.TOKEN.XXXX';

const lines = [];
const say = (text = '') => {
  lines.push(text);
  console.log(text);
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// ---------- 1 and 2: the local settings, from the example ----------

if (existsSync(LOCAL)) {
  console.error('A .dev.vars is already in this tree. The probe never touches one, so it stops here.');
  process.exit(2);
}
const example = readFileSync(EXAMPLE, 'utf8');
if (!/^RESEND_API_KEY=$/m.test(example)) {
  console.error('The committed example does not hold an empty RESEND_API_KEY, so the probe cannot write its made-up key into it.');
  process.exit(2);
}
writeFileSync(LOCAL, example.replace(/^RESEND_API_KEY=$/m, `RESEND_API_KEY=${MADE_UP_KEY}`));

// ---------- The body of a design, as the end-to-end tests build it (through Vite, as tests/helpers/vite.ts does) ----------

const library = await createServer({
  root: ROOT,
  configFile: false,
  logLevel: 'error',
  cacheDir: mkdtempSync(join(tmpdir(), 'probe-325-library-')),
  optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, ws: false },
  appType: 'custom',
});
const { seed } = await library.ssrLoadModule('/tests/fixtures/seed.ts');
await library.close();
const { design, content } = seed('default');

// ---------- 3: the server, as Playwright starts it ----------

const port = portOf(fileURLToPath(new URL('../../', import.meta.url)));
const command = `npm run dev -- --port ${port} --strictPort`;
const base = `http://localhost:${port}`;
const log = [];
const note = (stream, text) => {
  for (const line of text.split(/\r?\n/)) if (line.trim()) log.push(`[${stream}] ${line}`);
};

say('PROBE-325');
say(`1. .dev.vars: written from the committed example, with a made-up key (${MADE_UP_KEY}).`);
say(`2. The command, that of the webServer: ${command}`);
say(`3. The environment: process.env, then the webServer's env: BLOG_DRAFTS=1 and ${MARKER}=1. In this process: ${MARKER}=${process.env[MARKER] ?? 'not set'}, RESEND_API_KEY=${process.env.RESEND_API_KEY ? 'set' : 'not set'}.`);

const server = spawn(command, { cwd: ROOT, shell: true, windowsHide: true, env: { ...process.env, BLOG_DRAFTS: '1', [MARKER]: '1' }, stdio: ['ignore', 'pipe', 'pipe'] });
server.stdout.on('data', (data) => note('stdout', String(data)));
server.stderr.on('data', (data) => note('stderr', String(data)));
let exited;
server.on('exit', (code, signal) => {
  exited = `exit ${code ?? ''} ${signal ?? ''}`.trim();
});

const stop = () => {
  if (exited) return;
  if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else {
    try {
      process.kill(-server.pid, 'SIGKILL');
    } catch {
      server.kill('SIGKILL');
    }
  }
};

let statuses = {};
try {
  // Playwright waits for the port; this waits for the Worker to answer, which is stricter.
  let up = false;
  for (const until = Date.now() + 180_000; Date.now() < until; await sleep(500)) {
    try {
      const res = await fetch(`${base}/api/config`, { signal: AbortSignal.timeout(2_000) });
      if (res.ok) {
        up = true;
        break;
      }
    } catch {
      // Not up yet.
    }
  }
  say(`4. The server answers /api/config on the port the config draws (${port}): ${up}`);
  if (!up) throw new Error('The dev server did not come up.');

  // ---------- 4: a design created and sent through the real routes ----------
  const key = () => ({ 'x-test-rate-key': randomBytes(8).toString('hex') });
  const json = (method, path, body) => fetch(`${base}${path}`, { method, headers: { 'content-type': 'application/json', ...key() }, body: JSON.stringify(body) });
  const created = await json('POST', '/api/designs', { design, content, starterId: null, industry: 'food', turnstileToken: DUMMY });
  statuses.created = created.status;
  const { token } = await created.json();
  const sent = await json('POST', `/api/designs/${token}/submit`, { contact: { name: 'Jo Smith', email: 'jo@example.com', businessName: 'Northside Café', town: 'Northside' }, agreed: true, turnstileToken: DUMMY });
  statuses.sent = sent.status;
  statuses.answer = await sent.text();
  say(`5. POST /api/designs answered ${statuses.created}; POST /api/designs/<token>/submit answered ${statuses.sent} ${statuses.answer.replace(/[A-Za-z0-9_-]{40,}/g, '<token>')}`);
  // The sends are asked for after the answer is made (ctx.waitUntil). Give them time to be asked and answered.
  await sleep(8_000);
} finally {
  stop();
  await sleep(1_500);
  rmSync(LOCAL, { force: true });
  say(`6. The server is stopped (${exited ?? 'still running: stop it by hand'}). The .dev.vars the probe wrote is deleted: ${!existsSync(LOCAL)}.`);
}

// ---------- 5: what the server logged ----------

const answered = log.filter((line) => /the sending service answered/.test(line));
const markers = log.filter((line) => /PROBE-325 sendMail|end-to-end run/.test(line));
say('');
say(`The sending service was asked ${answered.length} time(s): lines of the log that say it answered:`);
for (const line of answered) say(`    ${line}`);
say(`Lines of the log from the mailer (${markers.length}):`);
for (const line of markers) say(`    ${line}`);
say('');
say('The whole log of the dev server:');
for (const line of log) say(`    ${line}`);
mkdirSync(fileURLToPath(new URL('.', import.meta.url)), { recursive: true });
writeFileSync(OUT, `${lines.join('\n')}\n`);
console.log(`\nWritten to ${OUT.replace(ROOT, '')}`);
