// The guard of the repository: only approved accounts may write here (issue #335). Run by .github/workflows/guard.yml.
// Usage: node gh-guard.mjs          in a run of Actions: reads the event from the file GITHUB_EVENT_PATH, and does what the
//                                   decision says through the API of GitHub, with the token GITHUB_TOKEN
//        node gh-guard.mjs decide   the event's JSON on the standard input: prints what the guard would do, and touches no
//                                   network (tests/unit/gh-guard.test.ts)
//
// The decision uses the AUTHOR alone: the login of the sender, and of the comment's or review's user, against the approved list.
// Nothing of a title, a body or the text of a comment is read to decide, and nothing in it is opened, run or followed. A text
// is written to the log after "REMOVED: " and nowhere else, because the guard removes in seconds and the log is the one place
// where the text survives. Every line has that prefix, so that no line of a text can be read as a command of the workflow.
//
// A pull request is read on the event pull_request_target, and never on pull_request: that event gives the run the token the
// workflow declares, for a pull request from a fork as for any other, and it takes the workflow file from the base branch. It is
// right for this script because nothing here runs a pull request's code.
//
// The approved accounts are the repository's Actions variable APPROVED_LOGINS: logins separated by commas, without case. When
// it is not set or holds nothing, the list is the one account FALLBACK holds, the owner's. A second account is added to the
// variable by the owner (Settings, Secrets and variables, Actions, Variables).
//
// When the API refuses (a thread already locked, a comment already gone, a token that may not write), one line says so and the
// guard goes on: the job succeeds, and nothing is asked twice. The one exception is a close that the API will not take with its
// reason (422): it is asked once more without the reason, so that the thread is closed whatever the API makes of "not planned".
import { readFileSync } from 'node:fs';

/** The accounts approved while the variable APPROVED_LOGINS is not set: the owner's. */
const FALLBACK = ['ryanthabot'];
/**
 * The reason of the lock of a thread. The API's closest to "only approved accounts may write here": on a locked thread only a
 * collaborator may comment, every approved account has write access, and so each keeps writing. The API has no field for a note
 * on a lock; the line LOCKED says this in the log of each run.
 */
const LOCK_REASON = 'off-topic';
/** The version of the API the guard calls. */
const API_VERSION = '2022-11-28';
/** The most of a text that is kept in the log, in characters. */
const MAX_TEXT = 100_000;
/** How long one call may take, in milliseconds. */
const CALL_MS = 15_000;
/** What a login may be written with, as GitHub writes one. Anything else is not put in a line on a thread. */
const LOGIN = /^[A-Za-z0-9-]+(\[bot\])?$/;
/** The comment events: what the event calls what was written, and what the guard calls it. */
const WRITTEN = {
  issue_comment: { key: 'comment', about: 'comment', removed: 'delete-issue-comment' },
  pull_request_review_comment: { key: 'comment', about: 'review comment', removed: 'delete-review-comment' },
  pull_request_review: { key: 'review', about: 'review', removed: 'delete-review' },
};

const USAGE = "Usage: node gh-guard.mjs (in a run of Actions), or node gh-guard.mjs decide (the event's JSON on the standard input)\n";

/** The approved logins, from the variable: without case or the space around them, and the fallback when nothing is left. */
const approvedFrom = (variable) => {
  const list = String(variable ?? '')
    .split(',')
    .map((one) => one.trim().toLowerCase())
    .filter((one) => one !== '');
  return list.length > 0 ? list : FALLBACK;
};

/** The login of a user of the event, or null when the event has none. */
const loginOf = (user) => (user !== null && typeof user === 'object' && typeof user.login === 'string' ? user.login : null);
/** A text of the event, or an empty string where there is none. */
const textOf = (value) => (typeof value === 'string' ? value : '');

/**
 * What the guard does with an event, from the author alone. `event` may be anything: a payload that is not the shape of its
 * event decides nothing, and an account that cannot be read is not approved.
 */
function decide(name, event, approved) {
  const is = (login) => login !== null && approved.includes(login.toLowerCase());
  const data = event !== null && typeof event === 'object' ? event : {};
  const sender = loginOf(data.sender);
  const action = textOf(data.action);
  const nothing = (author) => ({ event: name ?? null, thread: null, author, approved: false, actions: [] });

  // A thread opened or reopened: an issue, or the conversation of a pull request. A pull request is read on pull_request_target,
  // whose payload has the shape of pull_request; the pull_request event itself decides nothing.
  if (name === 'issues' || name === 'pull_request_target') {
    const thread = data[name === 'issues' ? 'issue' : 'pull_request'];
    if (thread === null || typeof thread !== 'object' || (action !== 'opened' && action !== 'reopened')) return nothing(sender);
    const author = loginOf(thread.user);
    const answer = { event: name, thread: { kind: name === 'issues' ? 'issue' : 'pull request', number: thread.number ?? null }, author };
    return is(sender) && is(author)
      ? { ...answer, approved: true, actions: [{ do: 'lock' }] }
      : { ...answer, approved: false, actions: [{ do: 'note', about: 'thread' }, { do: 'close' }, { do: 'lock' }] };
  }

  // A comment on the conversation of an issue or of a pull request, a comment on a line of a pull request, or a review.
  const written = Object.hasOwn(WRITTEN, name ?? '') ? WRITTEN[name] : undefined;
  if (written === undefined || (action !== 'created' && action !== 'submitted')) return nothing(sender);
  const what = data[written.key];
  const thread = data.issue ?? data.pull_request;
  if (what === null || typeof what !== 'object' || thread === null || typeof thread !== 'object') return nothing(sender);
  const author = loginOf(what.user);
  const kind = name === 'issue_comment' && data.issue !== null && typeof data.issue === 'object' && data.issue.pull_request ? 'pull request' : name === 'issue_comment' ? 'issue' : 'pull request';
  const answer = { event: name, thread: { kind, number: thread.number ?? null }, author };
  return is(sender) && is(author)
    ? { ...answer, approved: true, actions: [], kept: { what: written.about, id: what.id ?? null } }
    : { ...answer, approved: false, actions: [{ do: written.removed, id: what.id ?? null }, { do: 'note', about: written.about }] };
}

// ---------- the run ----------

/** The log of the run: one line on the standard output. */
const say = (line) => console.log(line);

/** Whether a character is written to the log: not a control character. The tab and the ends of a line are kept. */
const written = (one) => {
  const code = one.codePointAt(0);
  return code === 9 || code === 10 || (code !== undefined && code >= 32 && code !== 127);
};

/** A text for the log: without its carriage returns and without a control character, and no longer than MAX_TEXT. */
function forLog(text) {
  const clean = [...textOf(text).replaceAll('\r', '')].filter(written).join('');
  return clean.length > MAX_TEXT ? `${clean.slice(0, MAX_TEXT)} [cut at ${MAX_TEXT} characters]` : clean;
}

/** The text of what is removed, kept in the log line by line, each line after "REMOVED: ". */
function evidence(head, text) {
  say(`REMOVED: ${head}`);
  for (const line of forLog(text).split('\n')) say(`REMOVED: ${line}`);
}

/**
 * One call to the API of GitHub. What it answered: `ok` when the API took it, and the status and the message when it did not.
 * A call that does not reach the API answers 0. Nothing is asked twice here.
 */
async function call(method, path, body) {
  try {
    const response = await fetch(`${process.env.GITHUB_API_URL ?? 'https://api.github.com'}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': API_VERSION,
        'User-Agent': 'gh-guard',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(CALL_MS),
    });
    const answered = await response.json().catch(() => ({}));
    return { ok: response.ok, status: response.status, message: typeof answered.message === 'string' ? answered.message : '' };
  } catch (error) {
    return { ok: false, status: 0, message: error instanceof Error ? error.message : String(error) };
  }
}

/** What one call came to in the log: what was done, or one line that says the API refused. */
const report = (result, method, path, done) => say(result.ok ? done : `NOT DONE: ${method} ${path} answered ${result.status}: ${result.message}`);

/** Does what the decision says, and keeps in the log what was removed. */
async function guard(name, event) {
  const answer = decide(name, event, approvedFrom(process.env.APPROVED_LOGINS));
  const data = event;
  const where = answer.thread === null ? 'no thread' : `${answer.thread.kind} #${answer.thread.number}`;
  const by = answer.author ?? 'no login';
  say(`GUARD: event ${name} (${textOf(data.action) || 'no action'}) on ${where} by ${by}: ${answer.approved ? 'approved' : 'not approved'}.`);
  if (answer.actions.length === 0) {
    if (answer.kept !== undefined) say(`KEPT: ${answer.kept.what} ${answer.kept.id} by ${by}: approved.`);
    return;
  }
  const repository = process.env.GITHUB_REPOSITORY;
  const thread = `/repos/${repository}/issues/${answer.thread.number}`;
  const link = process.env.GITHUB_SERVER_URL && process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${repository}/actions/runs/${process.env.GITHUB_RUN_ID}` : '';
  const rule = `Only approved accounts may write in this repository.${link ? ` Run: ${link}` : ''}`;
  const who = answer.author !== null && LOGIN.test(answer.author) ? `\`${answer.author}\`` : 'an account';
  const written = Object.hasOwn(WRITTEN, name) ? WRITTEN[name] : undefined;

  // The evidence is written before the first call, so that the text is kept even when the API refuses.
  if (!answer.approved && (name === 'issues' || name === 'pull_request_target')) {
    const opened = data[name === 'issues' ? 'issue' : 'pull_request'];
    evidence(
      `${where} (id ${opened.id ?? 'none'}) by ${by} at ${textOf(opened.created_at) || 'no time'}: closed as not planned and locked (event ${name} ${textOf(data.action)})`,
      `title: ${textOf(opened.title)}\n${textOf(opened.body)}`,
    );
  }
  if (!answer.approved && written !== undefined) {
    const what = data[written.key];
    evidence(
      `${written.about} ${what.id ?? 'none'} on ${where} by ${by} at ${textOf(what.created_at) || textOf(what.submitted_at) || 'no time'} (event ${name})`,
      textOf(what.body),
    );
  }

  let removed = false;
  for (const action of answer.actions) {
    if (action.do === 'lock') {
      const result = await call('PUT', `${thread}/lock`, { lock_reason: LOCK_REASON });
      report(result, 'PUT', `${thread}/lock`, `LOCKED: ${where}, with the reason "${LOCK_REASON}": the API's closest to "only approved accounts may write here". A collaborator can still comment.`);
    } else if (action.do === 'close') {
      let result = await call('PATCH', thread, { state: 'closed', state_reason: 'not planned' });
      if (!result.ok && result.status === 422) {
        say(`NOT DONE: PATCH ${thread} answered 422: ${result.message}. Asked once more without the reason.`);
        result = await call('PATCH', thread, { state: 'closed' });
      }
      report(result, 'PATCH', thread, `CLOSED: ${where} as not planned.`);
    } else if (action.do === 'note') {
      const text =
        action.about === 'thread'
          ? `This thread was opened by ${who}, which is not an approved account, so it is closed as not planned and locked. ${rule}`
          : `A ${action.about} by ${who} ${removed ? 'was removed' : 'could not be removed, because the API refused it'}. ${rule}`;
      const result = await call('POST', `${thread}/comments`, { body: text });
      report(result, 'POST', `${thread}/comments`, `NOTED: one line on ${where}.`);
    } else {
      const path =
        action.do === 'delete-issue-comment' ? `/repos/${repository}/issues/comments/${action.id}`
        : action.do === 'delete-review-comment' ? `/repos/${repository}/pulls/comments/${action.id}`
        : `/repos/${repository}/pulls/${answer.thread.number}/reviews/${action.id}`;
      const result = await call('DELETE', path);
      report(result, 'DELETE', path, `DELETED: ${action.do === 'delete-review' ? 'review' : action.do === 'delete-review-comment' ? 'review comment' : 'comment'} ${action.id} on ${where}.`);
      // A comment that is already gone (404) is removed, as far as the thread is concerned.
      removed = result.ok || result.status === 404;
    }
  }
}

// ---------- the command line ----------

const [command, ...rest] = process.argv.slice(2);

if (command === 'decide' && rest.length === 0) {
  const chunks = [];
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) chunks.push(chunk);
  try {
    console.log(JSON.stringify(decide(process.env.GITHUB_EVENT_NAME, JSON.parse(chunks.join('')), approvedFrom(process.env.APPROVED_LOGINS))));
  } catch (error) {
    console.error(`The guard stops: the event's JSON on the standard input cannot be read: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
} else if (command === undefined) {
  // The settings GitHub gives a run. One that is missing means the workflow is broken, so the job fails and says which.
  const missing = ['GITHUB_EVENT_NAME', 'GITHUB_EVENT_PATH', 'GITHUB_TOKEN', 'GITHUB_REPOSITORY'].filter((one) => !process.env[one]);
  if (missing.length > 0) {
    console.error(`The guard stops: ${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} not set.`);
    process.exitCode = 1;
  } else {
    try {
      await guard(process.env.GITHUB_EVENT_NAME, JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')));
    } catch (error) {
      console.error(`The guard stops: the file of the event (GITHUB_EVENT_PATH) cannot be read: ${error instanceof Error ? error.message : String(error)}`);
      process.exitCode = 1;
    }
  }
} else {
  console.error(USAGE);
  process.exitCode = 2;
}
