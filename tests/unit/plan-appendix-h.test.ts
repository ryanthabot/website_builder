import { describe, expect, it } from 'vitest';
import { block, blocks, codeOf, edited, inBlock, inPart, readPlan, section, table, testsOf, type Block, type Edit, type Part, type Plan } from './plan-read';

/**
 * Issues #72, #83 and #105. Appendix H of plan.md says what the form endpoint of a client site does. The endpoint is
 * not in the repository yet (Task 1.11 makes it), so what the plan says is checked where it is written. Each finding
 * of an issue is one reading of the plan, and each reading is shown to fail on the plan as its issue found it: the
 * lines the issue named are put back into a scratch copy, and the reading must report them.
 *
 * Issue #105 is the other way round. The plan said five of the changes from the kit and none of its Worker tests read
 * them, so the reference did four of them not at all. Each reading of it holds three things: what the plan says, and
 * what its own Worker test reads.
 *
 * What the plan's own tests do when they are run is in plan-appendix-h-worker.test.ts.
 */

const PLAN = readPlan();

// What the plan gives, by heading.

type Pieces = {
  h: Part;
  /** The changes from the kit, and the table of answers, both of Appendix H. */
  changes: string[][];
  answers: string[][];
  workerTest: Block;
  projectTest: Block;
  behaviours: Block;
  /** The form markup of E.6, and the form script of F.2. */
  form: Block;
  formJs: Block;
  f4: Part;
  g2: Part;
  g6: Part;
  siteConfig: Block;
  g4: Part;
  headers: Block;
  k1: Part;
  task112: Part;
  /** Task 4.1, and the test file it gives for the builder's own server. */
  task41: Part;
  serverTest: Block;
};

function pieces(plan: Plan): Pieces {
  const h = section(plan, /^## Appendix H: /);
  return {
    h,
    changes: table(h, /^\| # \| Change \| Why \|/),
    answers: table(h, /^\| Request \| Answer \|/),
    workerTest: block(plan, /^### Task 1\.11: /, /^`tests\/generated\/worker\.test\.ts`:/),
    projectTest: block(plan, /^### Task 1\.11: /, /^`tests\/generated\/project\.test\.ts`:/),
    behaviours: block(plan, /^### Task 1\.10: /, /^`tests\/sweep\/behaviours\.spec\.ts`:/),
    form: blocks(section(plan, /^### E\.6 /)).find((one) => one.lang === 'html')!,
    formJs: block(plan, /^### F\.2 /, /^`form\.js`:/),
    f4: section(plan, /^### F\.4 /),
    g2: section(plan, /^### G\.2 /),
    g6: section(plan, /^### G\.6 /),
    siteConfig: block(plan, /^### G\.3 /, /`src\/site\/generator\/config\/site\.config\.js\.template`/),
    headers: block(plan, /^### G\.4 /, /`src\/site\/generator\/worker\/_headers`/),
    g4: section(plan, /^### G\.4 /),
    k1: section(plan, /^### K\.1 /),
    task112: section(plan, /^### Task 1\.12: /),
    task41: section(plan, /^### Task 4\.1: /),
    serverTest: block(plan, /^### Task 4\.1: /, /Step 1: Write the failing test/),
  };
}

/** The names of the headers a rule of `_headers` sets, in order. */
function headersOf(headers: Block, rule: string): string[] {
  const at = headers.body.indexOf(rule);
  if (at === -1) throw new Error(`The _headers of the plan has no rule ${rule}.`);
  const names: string[] = [];
  for (const line of headers.body.slice(at + 1)) {
    if (!/^\s+\S/.test(line)) break;
    names.push(line.split(':')[0]!.trim());
  }
  return names;
}

/** A test of a test file the plan gives, by a pattern read against its first line, or undefined. */
const testNamed = (file: Block, name: RegExp): { name: string; lines: string[] } | undefined => testsOf(file).find((one) => name.test(one.name));

// The readings. Each returns what is wrong, as a report says it. Nothing wrong gives an empty list.

/** Findings 1 and 2: the order of the checks, the cap, and what a missing setting answers. */
function theOrderOfChecks(plan: Plan): string[] {
  const { h, answers } = pieces(plan);
  const wrong: string[] = [];
  const steps: [string, RegExp[]][] = [
    ['the method', [/\b405\b/, /`method`/]],
    ['the sending key and the limiter binding', [/sending key/, /INQUIRY_LIMITER/, /`not-configured`/]],
    ['the size of the body', [/512 KB/, /\b413\b/, /`too-large`/, /Content-Length/]],
    ['the site the request comes from', [/\b403\b/, /`cross-origin`/]],
    ['the rate limit', [/\b429\b/, /`too-many`/]],
  ];
  const list = h.lines.filter((line) => /^\d+\. /.test(line));
  steps.forEach(([name, needs], at) => {
    const step = list[at];
    if (!step) wrong.push(`Step ${at + 1} of the checks in Appendix H, ${name}, is not there.`);
    else needs.filter((need) => !need.test(step)).forEach((need) => wrong.push(`Step ${at + 1} of the checks in Appendix H (${name}) does not say ${need}: ${step.trim()}`));
  });
  if (!h.lines.some((line) => /body is read only after all/i.test(line))) wrong.push('Appendix H does not say the body is read only after every check.');
  const codes = answers.map((row) => codeOf(row[1]));
  const place = codes.indexOf('too-large');
  if (place === -1) wrong.push(`Appendix H's table of answers has no 413 too-large. Its codes, in order: ${codes.join(', ')}.`);
  else if ([codes.indexOf('cross-origin'), codes.indexOf('too-many'), codes.indexOf('bad-request')].some((after) => place > after)) {
    wrong.push(`too-large comes after a check it must come before: ${codes.join(', ')}.`);
  }
  const notConfigured = answers.find((row) => codeOf(row[1]) === 'not-configured')?.[0] ?? '';
  if (!/INQUIRY_LIMITER/.test(notConfigured)) wrong.push(`Appendix H's table of answers does not give not-configured for a missing INQUIRY_LIMITER binding: ${notConfigured}`);
  h.lines.forEach((line, at) => {
    if (/goes ahead|is the body readable/i.test(line)) wrong.push(inPart(h, at, line));
  });
  return wrong;
}

/** Finding 3: no bot check in a client site, and the tests that hold it there. */
function theBotCheck(plan: Plan): string[] {
  const { h, changes, answers, siteConfig, headers, g4, k1, workerTest, projectTest } = pieces(plan);
  const left: string[] = [];
  changes.forEach((row) => {
    if (/turnstile/i.test(row[1] ?? '')) left.push(`Appendix H, row ${row[0]}: ${row[1]}`);
  });
  answers.forEach((row) => {
    if (codeOf(row[1]) === 'bot') left.push(`Appendix H's table of answers: ${row.join(' | ')}`);
  });
  siteConfig.body.forEach((line, at) => {
    if (/turnstile/i.test(line)) left.push(`site.config.js, ${inBlock(siteConfig, at)}`);
  });
  headers.body.forEach((line, at) => {
    if (/challenges\.cloudflare\.com/i.test(line)) left.push(`_headers, ${inBlock(headers, at)}`);
  });
  g4.lines.forEach((line, at) => {
    if (/bot check/i.test(line)) left.push(inPart(g4, at, line));
  });
  k1.lines.forEach((line, at) => {
    if (/^\| `TOOL_NOT_HELD`/.test(line) && /bot check/i.test(line)) left.push(inPart(k1, at, line));
  });
  workerTest.body.forEach((line, at) => {
    if (/challenges\.cloudflare\.com/.test(line)) left.push(`tests/generated/worker.test.ts, ${inBlock(workerTest, at)}`);
  });
  if (!h.lines.some((line) => /reads no `TURNSTILE_SECRET_KEY` and no token/.test(line))) {
    left.push('Appendix H does not say the Worker reads no secret and no token.');
  }
  const leftAlone = testNamed(workerTest, /secret left on the Worker/);
  if (!leftAlone) left.push('tests/generated/worker.test.ts has no test of a bot-check secret left on the Worker.');
  else if (!leftAlone.lines.some((line) => /\.toBe\(200\)/.test(line))) left.push('The test of a bot-check secret left on the Worker does not expect a good submission to be answered 200.');
  const reads = testNamed(projectTest, /no bot check/);
  if (!reads) left.push('tests/generated/project.test.ts has no test that reads every text file of a download for a bot check.');
  else if (!reads.lines.some((line) => /turnstile|challenges\\.cloudflare\\.com/i.test(line))) {
    left.push('The test of the files of a download does not look for Turnstile or challenges.cloudflare.com.');
  }
  return left;
}

/** Finding 4: the home page has no settings block, and the fault for BAD_JSON goes for the structured data. */
function theSettingsBlock(plan: Plan): string[] {
  const { f4, g2, k1, task112, siteConfig } = pieces(plan);
  const wrong: string[] = [];  [f4, g2].forEach((part) => {
    part.lines.forEach((line, at) => {
      // The generator's own import of the `site.config.js` template is not the block: that is the file of G.3.
      if (/site-config|siteConfig/.test(line) && !/site\.config\.js/.test(line)) wrong.push(inPart(part, at, line));
    });
  });
  const plant = task112.lines.find((line) => /code: 'BAD_JSON'/.test(line));
  if (!plant) wrong.push('Task 1.12 plants no fault for BAD_JSON.');
  else {
    if (!/ld\\\+json/.test(plant)) wrong.push(`The fault for BAD_JSON is not planted in the structured data: ${plant.trim()}`);
    if (!/kit: true/.test(plant)) wrong.push(`The fault for BAD_JSON is not one the kit's own check is asked about: ${plant.trim()}`);
  }
  const row = k1.lines.find((line) => /^\| `BAD_JSON`/.test(line)) ?? '';
  if (!/\|\s*yes\s*\|$/.test(row)) wrong.push(`The row of K.1 for BAD_JSON does not say the kit's check sees it: ${row.trim()}`);
  // The header of site.config.js says what reads the file. The page is a static file, and its script reads only the form.
  const header = siteConfig.body.filter((line) => line.startsWith('//')).join(' ');
  if (/page's script/.test(header)) wrong.push(`The header of site.config.js says the page's script reads the file, which it cannot: ${header}`);
  return wrong;
}

/** Finding 5: every answer the Worker builds carries the headers of `_headers`, which is written once. */
function theHeadersOnAnswers(plan: Plan): string[] {
  const { h, g2, headers, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const line = h.lines.find((one) => /Every answer the Worker builds carries/.test(one));
  if (!line) wrong.push('Appendix H does not say that every answer the Worker builds carries the headers of _headers.');
  else [/no-store/, /same text/, /Content-Security-Policy|five headers/].filter((need) => !need.test(line)).forEach((need) => wrong.push(`Appendix H's line on the headers of the answers does not say ${need}.`));
  const code = blocks(g2).find((one) => one.lang === 'ts' && one.body.some((text) => text.includes('function headersForTheWorker(')));
  if (!code) wrong.push('G.2 has no headersForTheWorker.');
  else {
    const text = code.body.join('\n');
    if (!/const policy = replaceAll\(headers, \{/.test(text)) wrong.push('G.2 does not keep the filled policy in one place.');
    if (!/path: 'public\/_headers', data: policy \}/.test(text)) wrong.push('G.2 does not write that same text to _headers.');
    // The Worker's security headers come from that one text. The same line may fill other blanks of the Worker: the name of its 404 page (#70).
    if (!/path: 'src\/index\.js', data: replaceAll\(workerIndex, \{ securityHeaders: headersForTheWorker\(policy\)[^}]*\}\)/.test(text)) {
      wrong.push("G.2 does not fill the Worker's securityHeaders from the same text as _headers.");
    }
  }
  const test = testNamed(workerTest, /carries the headers of _headers/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of the headers on the answers the Worker builds.');
  else {
    const body = test.lines.join('\n');
    const needs: [string, RegExp][] = [
      ['each header of the rule for every path', /headersOfEveryPath\(\)/],
      ['the 404 page', /the 404 page/],
      ['the page for a form post', /form post/],
      ['no-store on a page', /no-store/],
    ];
    needs.filter(([, need]) => !need.test(body)).forEach(([what]) => wrong.push(`The test of the headers does not read ${what}.`));
  }
  if (headersOf(headers, '/*').length !== 5) wrong.push(`The rule for every path of _headers no longer sets five headers: ${headersOf(headers, '/*').join(', ')}`);
  return wrong;
}

/** Finding 6: the page for a form post shows what the client typed as text. */
function typedTextOnThePage(plan: Plan): string[] {
  const { h, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const line = h.lines.find((one) => /^A form post answers with a page/.test(one));
  if (!line) wrong.push('Appendix H does not say what a form post answers with.');
  else [/as text/, /never as markup/, /a link may hold/].filter((need) => !need.test(line)).forEach((need) => wrong.push(`Appendix H's sentence on the page for a form post does not say ${need}.`));
  const test = testNamed(workerTest, /typed markup as text on the page for a form post/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of typed markup on the page for a form post.');
  else {
    const body = test.lines.join('\n');
    const needs: [string, RegExp][] = [
      ['markup typed in the business name', /businessName: '[^']*<b>/],
      ['markup typed in the phone number', /phone: '[^']*<b>/],
      ['the markup read back as text', /readAloud\(page\)/],
      ['that no tag was made of it', /not\.toContain\('<b>'\)/],
      ['that a link is made only from what a link may hold', /tel:/],
    ];
    needs.filter(([, need]) => !need.test(body)).forEach(([what]) => wrong.push(`The test of typed markup on the page does not show ${what}.`));
  }
  return wrong;
}

/** Finding 7: the note of the form offers a call only when the business gave a phone number. */
function theFormNote(plan: Plan): string[] {
  const { formJs, form, behaviours } = pieces(plan);
  const wrong: string[] = [];
  formJs.body.forEach((line, at) => {
    if (/call us/.test(line) && !/phone \?/.test(line)) wrong.push(`form.js, ${inBlock(formJs, at)}`);
  });
  if (!formJs.body.some((line) => /form\.dataset\.phone/.test(line))) wrong.push("form.js does not read the phone number the form carries.");
  if (!/<form\b[^>]*data-phone="/s.test(form.body.join('\n'))) wrong.push('The form of E.6 carries no data-phone attribute.');
  if (!testNamed(behaviours, /offers no call when the business gave no phone number/)) {
    wrong.push('behaviours.spec.ts has no test that the note offers no call when the business gave no phone number.');
  }
  return wrong;
}

/** Issue #83, 1: every answer to a form post is the page, with the status of the answer, before its body is read as after it. */
function thePageOnEveryRefusal(plan: Plan): string[] {
  const { h, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const line = h.lines.find((one) => /^A form post answers with a page/.test(one));
  if (!line) wrong.push('Appendix H does not say what a form post answers with.');
  else {
    const needs: [string, RegExp][] = [
      ['that the page keeps the status of the answer', /keeps the status/],
      ['that it holds before the body is read', /before the body is read/],
      ['that a form post is known by its Content-Type header', /known by its `Content-Type` header, `application\/x-www-form-urlencoded`/],
      ['the words of the page for a refusal', /Your request was not sent/],
    ];
    needs.filter(([, need]) => !need.test(line)).forEach(([what]) => wrong.push(`Appendix H's sentence on the page for a form post does not say ${what}.`));
  }
  const test = testNamed(workerTest, /form post with the page on every refusal/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of the page on every refusal of a form post.');
  else {
    const body = test.lines.join('\n');
    const needs: [string, RegExp[]][] = [
      ['the check of the method', [/method: 'PUT'/]],
      ['the check of the sending key', [/RESEND_API_KEY: undefined/]],
      ['the check of the limiter binding', [/INQUIRY_LIMITER: undefined/]],
      ['the check of the size by the header', [/content-length/]],
      ['the check of the site the request comes from', [/evil\.test/]],
      ['the check of the limit', [/limited = true/]],
      ['a body counted over the cap', [/streamedText\(/]],
      ['the status of each refusal', [/\.toBe\(status\)/]],
      ['the page for a refusal', [/text\/html/, /Your request was not sent/, /mailto:/]],
      ['no-store on the page', [/no-store/]],
      ['the headers of _headers', [/headersOfEveryPath\(\)/]],
    ];
    needs.filter(([, need]) => need.some((one) => !one.test(body))).forEach(([what]) => wrong.push(`The test of the page on every refusal of a form post does not read ${what}.`));
  }
  return wrong;
}

/** Issue #83, 2: an `Origin` header that is not a web address, such as `null`, is from another site, here and on the builder's own server. */
function anOriginThatIsNotAnAddress(plan: Plan): string[] {
  const { h, workerTest, task41, serverTest } = pieces(plan);
  const wrong: string[] = [];
  const step = h.lines.filter((line) => /^\d+\. /.test(line))[3];
  if (!step) wrong.push('Step 4 of the checks in Appendix H, the site the request comes from, is not there.');
  else {
    const needs: [string, RegExp][] = [
      ['that an Origin which is not a web address is from another site', /not a web address/],
      ['`null`, which a browser sends for a page with no origin of its own', /`null`/],
      ['that a request with no Origin header is allowed', /no `Origin` header is allowed/],
    ];
    needs.filter(([, need]) => !need.test(step)).forEach(([what]) => wrong.push(`Step 4 of the checks in Appendix H (the site the request comes from) does not say ${what}: ${step.trim()}`));
  }
  const test = testNamed(workerTest, /Origin header is not a web address/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of an Origin header that is not a web address.');
  else {
    const body = test.lines.join('\n');
    const needs: [string, RegExp[]][] = [
      ['`null` as the Origin', [/origin: 'null'/]],
      ['403 cross-origin for it', [/\.toBe\(403\)/, /cross-origin/]],
      ['that a request with no Origin header is still answered', [/none\.status\)\.toBe\(200\)/]],
    ];
    needs.filter(([, need]) => need.some((one) => !one.test(body))).forEach(([what]) => wrong.push(`The test of an Origin header that is not a web address does not read ${what}.`));
  }
  const sentence = task41.lines.find((one) => one.includes('`sameOrigin` refuses a request'));
  if (!sentence) wrong.push('Task 4.1 does not say what `sameOrigin` refuses.');
  else if (!/another host, or to something that is not a web address, such as `null`/.test(sentence)) {
    wrong.push(`The sentence of Task 4.1 on \`sameOrigin\` does not say that an Origin which is not a web address is refused: ${sentence.trim()}`);
  }
  const server = testsOf(serverTest).find((one) => /a state-changing request from another site is refused/.test(one.name));
  if (!server) wrong.push("Task 4.1's test has no test that a state-changing request from another site is refused.");
  else {
    const body = server.lines.join('\n');
    const needs: [string, RegExp[]][] = [
      ['`null` as the Origin', [/'null'/]],
      ['403 for it', [/toBe\(403\)/]],
    ];
    needs.filter(([, need]) => need.some((one) => !one.test(body))).forEach(([what]) => wrong.push(`The test of Task 4.1 on a request from another site does not read ${what}.`));
  }
  return wrong;
}

/** Issue #83, 3: a request with no body is a body that cannot be read. */
function aRequestWithNoBody(plan: Plan): string[] {
  const { answers, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const row = answers.find((one) => codeOf(one[1]) === 'bad-request')?.[0] ?? '';
  if (!/no body/.test(row)) wrong.push(`Appendix H's table of answers does not say that a request with no body cannot be read: ${row}`);
  const test = testNamed(workerTest, /POST with no body/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of a POST with no body.');
  else {
    const body = test.lines.join('\n');
    const needs: [string, RegExp[]][] = [
      ['a POST with no body and no Content-Length', [/method: 'POST', headers: ORIGIN \}\)/]],
      ['400 bad-request', [/\.toBe\(400\)/, /bad-request/]],
    ];
    needs.filter(([, need]) => need.some((one) => !one.test(body))).forEach(([what]) => wrong.push(`The test of a POST with no body does not read ${what}.`));
  }
  return wrong;
}

/** Issue #83, 5: the cap counts bytes, so its test sends a body with more bytes than characters. */
function theCapCountsBytes(plan: Plan): string[] {
  const { workerTest } = pieces(plan);
  const wrong: string[] = [];
  const test = testNamed(workerTest, /refuses a body over the cap by its Content-Length header/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of the cap.');
  else {
    const body = test.lines.join('\n');
    const needs: [string, RegExp[]][] = [
      ['a streamed body of 300,000 é, which are 600,000 bytes', [/streamedText\('é'\.repeat\(300_000\)\)/]],
      ['413 for it', [/multibyte\.status\)\.toBe\(413\)/]],
    ];
    needs.filter(([, need]) => need.some((one) => !one.test(body))).forEach(([what]) => wrong.push(`The test of the cap does not read ${what}.`));
  }
  return wrong;
}

// Issue #105. The changes from the kit that Appendix H lists, each with what its own Worker test reads.

/** The row of the changes from the kit whose number is `number`, or the empty string. */
const change = (changes: string[][], number: string): string => changes.find((one) => one[0] === number)?.[1] ?? '';

/** The pattern the plan's Worker test holds `from` to: the name in double quotes, and none of the four inside it, then the address in angle brackets. */
const FROM = String.raw`/^"[^"\\\r\n<]*" <[^<>\s]+>$/`;
/** The four characters the plan's Worker test looks for in the name of the special wording. */
const FOUR = String.raw`['"', '\\', '\n', '<']`;

/** What a test of the plan does not read, each as "what is missing": a pattern is read against its lines, and a text must be in them somewhere. */
function unread(body: string, needs: [string, (RegExp | string)[]][]): string[] {
  return needs
    .filter(([, need]) => need.some((one) => !(typeof one === 'string' ? body.includes(one) : one.test(body))))
    .map(([what]) => what);
}

/** Issue #105, row 2 and G.6: both emails show the four choices, the plan says which values are known, and its Worker test reads both. */
function theFourChoices(plan: Plan): string[] {
  const { changes, g6, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const row = change(changes, '2');
  const known: [string, RegExp][] = [
    ['that a service is a name of at most 60 characters', /at most 60 characters/],
    ['that a date is YYYY-MM-DD', /YYYY-MM-DD/],
    ['that a time is HH:MM', /HH:MM/],
    ['that the number of people is a whole number from 1 to 99', /whole number from 1 to 99/],
    ['that any other value becomes empty', /becomes empty/],
  ];
  known.filter(([, need]) => !need.test(row)).forEach(([what]) => wrong.push(`Appendix H, row 2, does not say ${what}: ${row}`));
  const shown = g6.lines.find((one) => /the service, the date, the time and the number of people/.test(one)) ?? '';
  const said: [string, RegExp][] = [
    ['that each of the two emails shows them', /each of the two emails shows/],
    ['that each is on a line of its own', /line of its own/],
    ['that each is shown only when given', /only when given/],
  ];
  said.filter(([, need]) => !need.test(shown)).forEach(([what]) => wrong.push(`G.6 does not say ${what}: ${shown}`));
  const test = testNamed(workerTest, /four choices/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of the four choices.');
  else {
    const needs: [string, (RegExp | string)[]][] = [
      ['a value of the shape its field gives, for each of the four', [/service: '/, /date: '2026-12-01'/, /time: '10:30'/, /party: '17'/]],
      ['the text of each email', [/body\.text/]],
      ['the HTML of each email, escaped', [/body\.html/, /&lt;/]],
      ['that a choice not given has no line', [/lines\.length - /]],
      ['one bad value of each', [/repeat\(61\)/, /date: 'tomorrow'/, /time: '10'/, /party: '1\.5'/]],
    ];
    unread(test.lines.join('\n'), needs).forEach((what) => wrong.push(`The test of the four choices does not read ${what}.`));
  }
  return wrong;
}

/** Issue #105, row 4: the sender's name is quoted, four characters are out of it, and the Worker test holds `from` to that. */
function theSenderName(plan: Plan): string[] {
  const { changes, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const row = change(changes, '4');
  const said: [string, RegExp][] = [
    ['that the name is in double quotes', /double quotes/],
    ['that a double quote is taken out of it', /`"`/],
    ['that a backslash is taken out of it', /`\\`/],
    ['that a line break in it becomes a space', /line break in it becomes a space/],
    ['that `<` is taken out of it', /`<`/],
  ];
  said.filter(([, need]) => !need.test(row)).forEach(([what]) => wrong.push(`Appendix H, row 4, does not say ${what}: ${row}`));
  const test = testNamed(workerTest, /sender’s name/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of the sender’s name.');
  else {
    const body = test.lines.join('\n');
    const needs: [string, (RegExp | string)[]][] = [
      ['the special wording, and that its name holds each of the four', [/projectInput\('special'\)/, FOUR]],
      ['`from`, as the name in double quotes, none of the four inside it, and then the address in angle brackets', [FROM]],
    ];
    unread(body, needs).forEach((what) => wrong.push(`The test of the sender’s name does not read ${what}.`));
  }
  return wrong;
}

/** Issue #105, rows 5 and 8: one line on the console per request, and a refused send with its status and error code, and the tests that read them. */
function theLogLines(plan: Plan): string[] {
  const { changes, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const perRequest = change(changes, '8');
  if (!/one line per request.*the method, the path and the status, as `POST \/api\/inquiry 200`/.test(perRequest)) {
    wrong.push(`Appendix H, row 8, does not say the line as "POST /api/inquiry 200": ${perRequest}`);
  }
  const refusal = change(changes, '5');
  [/logged with its status and error code/, /never the visitor's text/, /validation_error/].filter((need) => !need.test(refusal)).forEach((need) => wrong.push(`Appendix H, row 5, does not say ${need}: ${refusal}`));
  // The console is read through `console.log`, by the file's own helper or in the test itself.
  if (!workerTest.body.some((one) => /vi\.spyOn\(console, 'log'\)/.test(one))) wrong.push('tests/generated/worker.test.ts never replaces console.log, so no test of it can read the console.');
  const line = testNamed(workerTest, /one line per request/);
  if (!line) wrong.push('tests/generated/worker.test.ts has no test of one line per request.');
  else {
    const needs: [string, (RegExp | string)[]][] = [
      ['the console', [/spyLog\(\)|console/]],
      ['a 200, a 403 and a 405', ["'POST /api/inquiry 200'", "'POST /api/inquiry 403'", "'GET /api/inquiry 405'"]],
      ['that a request has one line and no more', [/toEqual\(\['POST/]],
    ];
    unread(line.lines.join('\n'), needs).forEach((what) => wrong.push(`The test of the line per request does not read ${what}.`));
  }
  const log = testNamed(workerTest, /send the service refuses/);
  if (!log) wrong.push('tests/generated/worker.test.ts has no test of what is logged when the sending service refuses a send.');
  else {
    const needs: [string, (RegExp | string)[]][] = [
      ['the console', [/spyLog\(\)|console/]],
      ['a send that the service refuses', [/failFirst = true/]],
      ['the status of its answer and its error code', [/422/, /validation_error/]],
      ['that no line holds what the visitor typed', [/not\.toContain\(text\)/]],
    ];
    unread(log.lines.join('\n'), needs).forEach((what) => wrong.push(`The test of a refused send does not read ${what}.`));
  }
  return wrong;
}

/** Issue #105, row 6: which role each colour of the kit's page becomes, how the generator gives them to the Worker, and the test that reads them. */
function theColours(plan: Plan): string[] {
  const { changes, h, g2, workerTest } = pieces(plan);
  const wrong: string[] = [];
  const row = change(changes, '6');
  [/404 page/, /emails/, /colour set/].filter((need) => !need.test(row)).forEach((need) => wrong.push(`Appendix H, row 6, does not say ${need}: ${row}`));
  // The kit's page (starter/src/index.js, lines 34 and 38): the background and the text of the body, the text of a
  // paragraph, and the background and the text of the link. A table that is not there gives no blank, and is reported below.
  const blanks = ((): string[] => {
    try {
      return table(h, /^\| The kit’s colour \| Where the kit’s page uses it \| The role \| The blank \|/).map((one) => (one[3] ?? '').replaceAll('`', ''));
    } catch {
      return [];
    }
  })();
  const wanted = ['{{bg}}', '{{ink}}', '{{body}}', '{{action}}', '{{onAction}}'];
  if (blanks.join(' ') !== wanted.join(' ')) wrong.push(`Appendix H does not give each colour of the kit's page its blank. Its blanks: ${blanks.join(' ') || 'none'}`);
  const code = blocks(g2).find((one) => one.lang === 'ts' && one.body.some((text) => text.includes('function headersForTheWorker(')));
  if (!code) wrong.push('G.2 has no headersForTheWorker.');
  else {
    const text = code.body.join('\n');
    const given = ['bg: roles.bg', 'ink: roles.ink', 'body: roles.body', 'action: roles.action', "onAction: roles['on-action']"];
    if (!text.includes('function notFoundColours(roles: Record<string, string>): Record<string, string> {') || given.some((one) => !text.includes(one))) {
      wrong.push("G.2 does not give src/index.js the five colours of its 404 page, one for each role the kit's page uses.");
    }
    if (!/path: 'src\/index\.js', data: replaceAll\(workerIndex, \{[^}]*\.\.\.notFoundColours\(roles\)[^}]*\}\)/.test(text)) {
      wrong.push('G.2 does not fill the blanks of the 404 page of src/index.js from the colour set, in the line that fills its name.');
    }
  }
  const test = testNamed(workerTest, /from the colour set/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of the colours of the page for an address that is not there.');
  else {
    const needs: [string, (RegExp | string)[]][] = [
      ['the page background and the text colour of the set, as the page puts them on <html>', [/public\/index\.html/, /--bg:/, /--ink:/]],
      ['the kit’s own set, and one unlike it', ["'teal-sun'", "'plum'"]],
      ['the page for an address that is not there', [/site\.test\/nope/]],
      ['that the kit’s colours are not kept', [/#fbfaf7/]],
      ['src/emails.js', [/src\/emails\.js/]],
    ];
    unread(test.lines.join('\n'), needs).forEach((what) => wrong.push(`The test of the colours does not read ${what}.`));
  }
  return wrong;
}

/** Issue #105, check 4: an empty `Origin` header is not a web address, so it is from another site, here and on the builder's own server. */
function anEmptyOrigin(plan: Plan): string[] {
  const { h, workerTest, task41, serverTest } = pieces(plan);
  const wrong: string[] = [];
  const step = h.lines.filter((line) => /^\d+\. /.test(line))[3];
  if (!step) wrong.push('Step 4 of the checks in Appendix H, the site the request comes from, is not there.');
  else if (!/not a web address, such as `null`, or that is empty/.test(step)) {
    wrong.push(`Step 4 of the checks in Appendix H (the site the request comes from) does not say that an empty Origin header is from another site: ${step.trim()}`);
  }
  const test = testNamed(workerTest, /Origin header is empty/);
  if (!test) wrong.push('tests/generated/worker.test.ts has no test of an empty Origin header.');
  else {
    const needs: [string, (RegExp | string)[]][] = [
      ['an empty Origin header', [/origin: ''/]],
      ['403 cross-origin for it', [/\.toBe\(403\)/, /cross-origin/]],
    ];
    unread(test.lines.join('\n'), needs).forEach((what) => wrong.push(`The test of an empty Origin header does not read ${what}.`));
  }
  const sentence = task41.lines.find((one) => one.includes('`sameOrigin` refuses a request'));
  if (!sentence) wrong.push('Task 4.1 does not say what `sameOrigin` refuses.');
  else if (!/not a web address, such as `null`, or that is empty\./.test(sentence)) {
    wrong.push(`The sentence of Task 4.1 on \`sameOrigin\` does not say that an empty Origin is refused: ${sentence.trim()}`);
  }
  const server = testsOf(serverTest).find((one) => /a state-changing request from another site is refused/.test(one.name));
  if (!server) wrong.push("Task 4.1's test has no test that a state-changing request from another site is refused.");
  else {
    const needs: [string, (RegExp | string)[]][] = [
      ['`null` as the Origin', ["'null'"]],
      ['an empty Origin', ["'null', ''"]],
      ['403 for each', [/toBe\(403\)/]],
    ];
    unread(server.lines.join('\n'), needs).forEach((what) => wrong.push(`The test of Task 4.1 on a request from another site does not read ${what}.`));
  }
  return wrong;
}

const CHECKS: [string, (plan: Plan) => string[]][] = [
  ['the order of the checks, the cap and a missing setting', theOrderOfChecks],
  ['the bot check', theBotCheck],
  ['the settings block of the home page', theSettingsBlock],
  ['the headers on what the Worker builds', theHeadersOnAnswers],
  ['what the client typed, on the page for a form post', typedTextOnThePage],
  ['the note of the form when sending fails', theFormNote],
  ['the page for a form post on every refusal', thePageOnEveryRefusal],
  ['an Origin that is not a web address', anOriginThatIsNotAnAddress],
  ['a request with no body', aRequestWithNoBody],
  ['the cap counting bytes', theCapCountsBytes],
  ['the four choices in both emails, and which values are known', theFourChoices],
  ['the sender’s name', theSenderName],
  ['the line per request and a refused send, on the console', theLogLines],
  ['the colours of the page for an address that is not there, and of the emails', theColours],
  ['an Origin header that is empty', anEmptyOrigin],
];

describe('Appendix H of the plan, as issues #72, #83 and #105 asked for it', () => {
  for (const [name, check] of CHECKS) {
    it(`is right about ${name}`, () => {
      expect(check(PLAN)).toEqual([]);
    });
  }
});

// What follows proves that each reading can fail. Each fault is the plan as its issue found it, put back into a
// scratch copy one finding at a time, and the reading that owns it must report it.

/** What the plan said at 5dca7d9. */
const OLD = {
  afterTheBody: '3. After "is the key set" and "is the body readable", the request comes from the site\'s own pages (403), and it is under the rate limit (429).',
  goesAhead: 'When the binding `INQUIRY_LIMITER` is absent, which happens only outside Cloudflare, the request goes ahead. The kit\'s form had no limit.',
  notConfigured: '| No sending key on the Worker | 500, `{ ok: false, error: "not-configured" }`, and the page says so |',
  row3: '| 3 | When `TURNSTILE_SECRET_KEY` is set on the Worker, the token in the body\'s `turnstileToken` is verified (403 when it fails). When no secret is set, this step is skipped | The bot check is off until the owner switches it on |',
  botAnswer: '| Bot check on, and the token missing or refused | 403, `{ ok: false, error: "bot" }` |',
  siteConfigHeader: "// Generated by Website Creator. The page's script and the Worker both read this file.",
  siteConfigForm: '  form: {\n    // The public key of a Cloudflare Turnstile widget, or "" to keep the bot check off.\n    // To switch it on, put a key here and add TURNSTILE_SECRET_KEY to the Worker in the Cloudflare dashboard.\n    turnstileSiteKey: "",\n  },',
  policy: "  Content-Security-Policy: default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'sha256-{{inlineScriptHash}}' https://challenges.cloudflare.com{{toolScriptOrigins}}; font-src 'self'; connect-src 'self' https://challenges.cloudflare.com{{toolConnectOrigins}}; frame-src https://challenges.cloudflare.com; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
  policySentence: "The policy allows exactly one inline script: the line that adds the class `js`, by its hash. It allows Cloudflare's bot check only so that the owner can switch it on without touching the file. It allows the servers of the statistics tools the owner chose, and no others (Task 1.16). Both tokens are empty when no tool is on.",
  toolNotHeld: '| `TOOL_NOT_HELD` | error | (Task 1.16) A script from another server that the browser would run. The bot check is the one exception | no |',
  botTest: "  it('checks the bot token when a Turnstile secret is set', async () => {\n    const res = await post(good(), {}, { ...env(), TURNSTILE_SECRET_KEY: 'turn-secret' });\n    expect(res.status).toBe(403);\n    expect(sends.some((s) => s.url.includes('challenges.cloudflare.com'))).toBe(true);\n  });",
  pageField: '  siteConfig?: object;',
  pageBlock: '  <script type="application/json" id="site-config">{…}</script>          (the home page of a download only)',
  generator: "    siteConfig: { phone: site.phone ?? '', email: site.email ?? '', inquiryPath: '/api/inquiry', turnstileSiteKey: '' },",
  plant: "{ name: 'a broken settings block', code: 'BAD_JSON', plant: (f) => edit(f, 'public/index.html', /(<script type=\"application\\/json\" id=\"site-config\">)[^<]*/, '$1{ not json') },",
  badJson: '| `BAD_JSON` | error | A JSON block in the page that does not parse | no |',
  row8: '| 8 | The 404 page and the emails take their colours from the colour set | They follow the theme |',
  /** What 5dca7d9 had: the kit's file pushed as it was, with no security headers and with the two blanks of its 404 page. Kept as the record of what the issue found. */
  workerAsItWas: "  files.push({ path: 'src/index.js', data: workerIndex });",
  /** The plan's line with the fault of this finding and nothing of another: no security headers, the name of the 404 page kept (#70), and its colours kept (issue #105). */
  workerWithNoHeaders: "  files.push({ path: 'src/index.js', data: replaceAll(workerIndex, { ...notFoundColours(roles), businessName: JSON.stringify(escapeXml(site.businessName)) }) });",
  formPost: "A form post answers with a page: `Request received` on success, and otherwise a short page with a `mailto:` link and the business's phone number.",
  note: "        say('Sending failed just now, so we opened your email program with the message filled in. You can also call us.');",
};

/** What the plan said before issue #83, at 6418959. */
const BEFORE_83 = {
  check4: '4. The site the request comes from. Another site answers 403 `cross-origin`.',
  cannotBeRead: '| A body that cannot be read | 400, `{ ok: false, error: "bad-request" }` |',
  /** The words the sentence on `sameOrigin` gains. The rest of its line is not changed. */
  sameOriginClause: ', or to something that is not a web address, such as `null`',
  serverTest:
    "test('a state-changing request from another site is refused', async ({ request }) => {\n  const res = await request.post('/api/designs', { data: {}, headers: { origin: 'http://evil.test' } });\n  expect(res.status()).toBe(403);\n  expect(await res.json()).toEqual({ ok: false, error: 'cross-origin' });\n});",
};

/** What the plan said before issue #105, at fff4fc0. */
const BEFORE_105 = {
  row2: '| 2 | Fields: `name`, `email` and `message` as in the kit. `phone` up to 30. `service`, `date`, `time` and `party` are optional and unknown values become empty | The form can ask for more than a message |',
  shown: '- There is no estimated price. Where the kit showed the price panel, the email shows what the visitor chose: the service, the date, the time and the number of people, each only when given.',
  row4: "| 4 | The sender's name is quoted, with `\"` and `\\` removed | The kit's unquoted name can make the sending service refuse a business name with a comma |",
  row5: "| 5 | The sending key goes in the `Authorization` header, as the kit does. A refusal is logged with its status and error code, never the visitor's text | The kit swallowed the reason |",
  row6: '| 6 | The 404 page and the emails take their colours from the colour set | They follow the theme |',
  row8: '| 8 | `console.log` one line per request: the method, the path and the status | The owner can see that the form is being used |',
  check4: '4. The site the request comes from. Another site answers 403 `cross-origin`. An `Origin` header that is not a web address, such as `null`, is from another site too. A request with no `Origin` header is allowed.',
  /** The words the sentence on `sameOrigin` gains for the empty header. The rest of its line is not changed. */
  emptyClause: ', or that is empty',
  indexLine: "  files.push({ path: 'src/index.js', data: replaceAll(workerIndex, { securityHeaders: headersForTheWorker(policy), businessName: JSON.stringify(escapeXml(site.businessName)) }) });",
  /** What the only reading of `from` in the Worker test was: the end of the address. */
  fromAtItsEnd: "    expect(send.body.from).toMatch(/@northside\\.example>$/);",
};

/** A fault put back into the plan: what is changed, and what the reading must then say. */
type Fault = { name: string; check: (plan: Plan) => string[]; edits: Edit[]; reports: RegExp[] };

const FAULTS: Fault[] = [
  {
    name: 'the checks of another site and of the limit after the body is read',
    check: theOrderOfChecks,
    edits: [{ from: '3. The size of the body.', to: OLD.afterTheBody }],
    reports: [/is the body readable/, /does not say \/512 KB/, /does not say \/`too-large`/],
  },
  {
    name: 'a table of answers with no 413',
    check: theOrderOfChecks,
    edits: [{ from: '| A body over 512 KB |', to: '' }],
    reports: [/has no 413 too-large/],
  },
  {
    name: 'a missing limiter binding that lets the request through',
    check: theOrderOfChecks,
    edits: [
      { from: '| No sending key on the Worker, or no `INQUIRY_LIMITER` binding |', to: OLD.notConfigured },
      { from: 'A form post answers with a page', to: (line) => `${line}\n\n${OLD.goesAhead}` },
    ],
    reports: [/does not give not-configured for a missing INQUIRY_LIMITER/, /the request goes ahead/],
  },
  {
    name: 'the bot check, in every place the plan had it',
    check: theBotCheck,
    edits: [
      { from: '| 2 | Fields:', to: (line) => `${OLD.row3}\n${line}` },
      { from: '| The spam field filled |', to: (line) => `${OLD.botAnswer}\n${line}` },
      { from: '    currency: "$",', to: (line) => `${line}\n  },\n${OLD.siteConfigForm}` },
      { from: "script-src 'self' 'sha256-{{inlineScriptHash}}'{{toolScriptOrigins}};", to: OLD.policy },
      { from: /^The policy allows exactly one inline script: the line that adds the class `js`, by its hash\. It allows the servers/, to: OLD.policySentence },
      { from: /^\| `TOOL_NOT_HELD` \| error \| \(Task 1\.16\) A script from another server that the browser would run \| no \|$/, to: OLD.toolNotHeld },
      { from: "it('is not changed by a bot-check secret left on the Worker'", until: '});', to: OLD.botTest },
      { from: "it('names no bot check in any file", until: '});', to: '' },
    ],
    reports: [
      /Appendix H, row 3/,
      /table of answers: Bot check/,
      /site\.config\.js, plan\.md line \d+: \/\/ The public key of a Cloudflare Turnstile/,
      /_headers, plan\.md line \d+: Content-Security-Policy/,
      /It allows Cloudflare's bot check only so that/,
      /TOOL_NOT_HELD/,
      /worker\.test\.ts, plan\.md line \d+: .*challenges\.cloudflare\.com/,
      /no test that reads every text file of a download/,
    ],
  },
  {
    name: 'a settings block in the home page that nothing reads',
    check: theSettingsBlock,
    edits: [
      { from: '// Generated by Website Creator. Only the Worker', to: OLD.siteConfigHeader },
      { from: '  inlineScript: string;', to: (line) => `${line}\n${OLD.pageField}` },
      { from: /^ {2}…bodyStart…/, to: (line) => `${OLD.pageBlock}\n${line}` },
      { from: /^ {4}inlineScript: INLINE_CLASS_SCRIPT,$/, to: (line) => `${line}\n${OLD.generator}` },
      { from: "{ name: 'broken structured data', code: 'BAD_JSON'", to: OLD.plant },
      { from: /^\| `BAD_JSON` \| error \| Structured data in the page/, to: OLD.badJson },
    ],
    reports: [/says the page's script reads the file/, /siteConfig\?: object;/, /id="site-config"/, /siteConfig: \{ phone:/, /not planted in the structured data/, /does not say the kit's check sees it/],
  },
  {
    name: 'answers from the Worker with no security header',
    check: theHeadersOnAnswers,
    edits: [
      { from: '| 7 | Every answer the Worker builds carries', to: OLD.row8 },
      { from: "files.push({ path: 'src/index.js', data: replaceAll(workerIndex, { securityHeaders: headersForTheWorker(policy), ...notFoundColours(roles), businessName: JSON.stringify(escapeXml(site.businessName)) }) });", to: OLD.workerWithNoHeaders },
      { from: "it('carries the headers of _headers on every answer it builds", until: '});', to: '' },
    ],
    reports: [/does not say that every answer the Worker builds carries/, /does not fill the Worker's securityHeaders/, /no test of the headers on the answers/],
  },
  {
    name: 'a page for a form post with no rule for typed text',
    check: typedTextOnThePage,
    edits: [
      { from: 'A form post answers with a page', to: OLD.formPost },
      { from: "it('shows typed markup as text on the page for a form post", until: '});', to: '' },
    ],
    reports: [/does not say \/as text\//, /no test of typed markup on the page/],
  },
  {
    name: 'a note that offers a call where there is no phone number',
    check: theFormNote,
    edits: [
      { from: "say('Sending failed just now, so we opened your email program with the message filled in.' + (phone ?", to: OLD.note },
      { from: 'const phone = form.dataset.phone;', to: '' },
      { from: ' data-phone="416 555 0134"', to: (line) => line.replace(' data-phone="416 555 0134"', '') },
      { from: "test('the note offers no call when the business gave no phone number'", until: '});', to: '' },
    ],
    reports: [/form\.js, plan\.md line \d+: say\(/, /does not read the phone number/, /carries no data-phone/, /has no test that the note offers no call/],
  },
  {
    name: 'a form post answered with JSON before its body is read',
    check: thePageOnEveryRefusal,
    edits: [
      { from: 'A form post answers with a page', to: OLD.formPost },
      { from: "it('answers a form post with the page on every refusal", until: '});', to: '' },
    ],
    reports: [
      /does not say that the page keeps the status/,
      /does not say that it holds before the body is read/,
      /does not say that a form post is known by its Content-Type header/,
      /does not say the words of the page for a refusal/,
      /no test of the page on every refusal/,
    ],
  },
  {
    name: 'an Origin that is not a web address, which throws',
    check: anOriginThatIsNotAnAddress,
    edits: [
      { from: '4. The site the request comes from.', to: BEFORE_83.check4 },
      { from: "it('refuses a request whose Origin header is not a web address", until: '});', to: '' },
      { from: 'or whose `Origin` is set to another host, or to something', to: (line) => line.replace(BEFORE_83.sameOriginClause, '') },
      { from: "test('a state-changing request from another site is refused'", until: '});', to: BEFORE_83.serverTest },
    ],
    reports: [
      /Step 4 of the checks in Appendix H \(the site the request comes from\) does not say that an Origin which is not a web address/,
      /does not say `null`/,
      /does not say that a request with no Origin header is allowed/,
      /no test of an Origin header that is not a web address/,
      /does not say that an Origin which is not a web address is refused/,
      /Task 4\.1 on a request from another site does not read `null` as the Origin/,
    ],
  },
  {
    name: 'a POST with no body, which throws',
    check: aRequestWithNoBody,
    edits: [
      { from: '| A body that cannot be read, or no body at all |', to: BEFORE_83.cannotBeRead },
      { from: "it('answers a POST with no body as a body that cannot be read'", until: '});', to: '' },
    ],
    reports: [/does not say that a request with no body cannot be read/, /no test of a POST with no body/],
  },
  {
    name: 'a cap that a count of characters would satisfy',
    check: theCapCountsBytes,
    edits: [
      {
        from: '// The cap counts bytes, not characters',
        until: "expect(await multibyte.json()).toMatchObject({ ok: false, error: 'too-large' });",
        to: '',
      },
    ],
    reports: [/does not read a streamed body of 300,000 é/, /does not read 413 for it/],
  },

  // Issue #105: the plan as it stood, with a row that says too little and no Worker test that reads it.
  {
    name: 'four choices of which the plan says not what is known, and which no Worker test reads',
    check: theFourChoices,
    edits: [
      { from: '| 2 | Fields:', to: BEFORE_105.row2 },
      { from: '- There is no estimated price.', to: BEFORE_105.shown },
      { from: "it('shows the four choices in both emails", until: '});', to: '' },
    ],
    reports: [
      /Appendix H, row 2, does not say that a service is a name of at most 60 characters/,
      /Appendix H, row 2, does not say that any other value becomes empty/,
      /G\.6 does not say that each of the two emails shows them/,
      /G\.6 does not say that each is on a line of its own/,
      /has no test of the four choices/,
    ],
  },
  {
    name: 'a sender’s name of which the plan names two characters, and which no Worker test reads',
    check: theSenderName,
    edits: [
      { from: '| 4 | The sender', to: BEFORE_105.row4 },
      { from: "it('quotes the sender’s name", until: '});', to: '' },
    ],
    reports: [/row 4, does not say that the name is in double quotes/, /does not say that a line break in it becomes a space/, /does not say that `<` is taken out of it/, /has no test of the sender’s name/],
  },
  {
    // The reading the plan had: the end of the address, which a port passes that flattens the line break and does neither of the other two.
    name: 'a sender’s name that the Worker test reads only at the end of the address',
    check: theSenderName,
    edits: [{ from: String.raw`expect(send.body.from).toMatch(/^"[^"\\\r\n<]*" <[^<>\s]+>$/);`, to: BEFORE_105.fromAtItsEnd }],
    reports: [/does not read `from`, as the name in double quotes/],
  },
  {
    name: 'two lines for the console of which the plan says too little, and which no Worker test reads',
    check: theLogLines,
    edits: [
      { from: '| 8 | `console.log`', to: BEFORE_105.row8 },
      { from: '| 5 | The sending key', to: BEFORE_105.row5 },
      { from: "it('logs one line per request", until: '});', to: '' },
      { from: "it('logs a send the service refuses", until: '});', to: '' },
    ],
    reports: [/row 8, does not say the line as "POST \/api\/inquiry 200"/, /row 5, does not say \/validation_error\//, /has no test of one line per request/, /has no test of what is logged when the sending service refuses a send/],
  },
  {
    name: 'a 404 page of which the plan names no role for a colour, and gives the Worker none',
    check: theColours,
    edits: [
      { from: '| 6 | The 404 page', to: BEFORE_105.row6 },
      { from: /^\| The kit’s colour \| Where the kit’s page uses it \| The role \| The blank \|$/, until: '| `#0A3A3E` | the text of `a` | `--on-action` | `{{onAction}}` |', to: '' },
      { from: /^function notFoundColours\(/, until: '}', to: '' },
      { from: "files.push({ path: 'src/index.js', data: replaceAll(workerIndex, { securityHeaders: headersForTheWorker(policy), ...notFoundColours(roles),", to: BEFORE_105.indexLine },
      { from: "it('takes the colours of the page for an address that is not there", until: '});', to: '' },
    ],
    reports: [/Appendix H does not give each colour of the kit's page its blank/, /G\.2 does not give src\/index\.js the five colours of its 404 page/, /G\.2 does not fill the blanks of the 404 page of src\/index\.js/, /has no test of the colours of the page for an address that is not there/],
  },
  {
    name: 'an empty Origin header, which nothing in the plan refuses',
    check: anEmptyOrigin,
    edits: [
      { from: '4. The site the request comes from.', to: BEFORE_105.check4 },
      { from: "it('refuses a request whose Origin header is empty", until: '});', to: '' },
      { from: 'or whose `Origin` is set to another host, or to something', to: (line) => line.replace(BEFORE_105.emptyClause, '') },
      { from: '  // An empty Origin is not a web address either.', to: '' },
      { from: "for (const origin of ['http://evil.test', 'null', '']) {", to: "  for (const origin of ['http://evil.test', 'null']) {" },
    ],
    reports: [
      /Step 4 of the checks in Appendix H \(the site the request comes from\) does not say that an empty Origin header is from another site/,
      /has no test of an empty Origin header/,
      /The sentence of Task 4\.1 on `sameOrigin` does not say that an empty Origin is refused/,
      /The test of Task 4\.1 on a request from another site does not read an empty Origin/,
    ],
  },
];

describe('the same readings, on the plan as each issue found it', () => {
  for (const fault of FAULTS) {
    it(`report ${fault.name}`, () => {
      // `edited` throws when a line to change is not there, so a fault is never passed over as planted.
      const found = fault.check(edited(PLAN, fault.edits));
      expect(found.length, 'nothing was reported').toBeGreaterThan(0);
      fault.reports.forEach((report) => {
        expect(found.some((one) => report.test(one)), `nothing reported matches ${report}`).toBe(true);
      });
    });
  }
});
