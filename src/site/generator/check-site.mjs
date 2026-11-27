#!/usr/bin/env node
// Lists everything that must be fixed before this website goes live.
// Run it from the project folder:  node check-site.mjs
// It reads the files and changes nothing.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return '';
  }
};
const filesUnder = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)]));
  } catch {
    return [];
  }
};
const asText = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

const rows = [];
// Every page: the home page, then each page in its own folder.
const pages = ['public/index.html', ...filesUnder('public').filter((file) => /[\\/]index\.html$/.test(file) && join('public', 'index.html') !== file)];
for (const page of pages) {
  for (const match of read(page).matchAll(/<([a-z0-9]+)([^>]*\sdata-sample(?:=""|="[^"]*")?)([^>]*)>([\s\S]*?)<\/\1>/g)) {
    // Whether the mark is a blank is read from the whole opening tag: group 2 ends at "data-sample" and what follows,
    // such as data-blank="email", is in group 3. Read from group 2 alone, every blank is listed as example wording.
    const blank = /\sdata-blank=/.test(match[2] + match[3]);
    rows.push([blank ? 'a detail in a legal page that is not set' : 'still example wording', page, asText(match[4]).slice(0, 70)]);
  }
}
// A marker is a line comment that holds the word SAMPLE, as the generator writes it: "// SAMPLE: not set." and what
// to type. A visitor may type the word as well, in a name, a tagline or the closing line of an email. A typed value is
// written as a string of JavaScript, so the word inside it stands inside quotes and never in a comment: it is no marker.
const commentOf = (line) => {
  let quote = '';
  for (let at = 0; at < line.length; at += 1) {
    const char = line[at];
    if (quote) {
      if (char === '\\') at += 1;
      else if (char === quote) quote = '';
    } else if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '/' && line[at + 1] === '/') return line.slice(at + 2);
  }
  return '';
};
const isMarker = (line) => /SAMPLE/.test(commentOf(line));
// A file is read by its lines whether a line ends in LF or in CR LF, as a checkout by Git for Windows writes it. So a
// file with CR LF is read as one with LF.
const linesOf = (text) => text.split(/\r?\n/);
for (const [path, what] of [['site.config.js', 'a business detail that is not set'], ['src/emails.js', 'email wording that is still an example']]) {
  linesOf(read(path)).forEach((line, index) => {
    if (isMarker(line)) rows.push([what, `${path}:${index + 1}`, line.trim()]);
  });
}
// The address enquiries are sent to. It is read as text and never run. It must be one email address: the builder
// accepts one address only, so an address that is not one was typed by hand, and a typo here fails every enquiry.
// The line is read whatever quote the value is in, with a comma or not, and with a // comment after the value or not.
// A line whose value is not one string is listed as an address that is not an address: the file is never run.
// An address that is empty is listed as not set when the line above it is no SAMPLE marker. With the marker there,
// the marker lists it, once. A file with no line for the address at all is listed as not set the same way.
const ADDRESS = /^(?!.*[:\p{Cc}\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}\u034F\u115F\u1160\u3164\uFFA0\u2800])[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)*@[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)+$/u;
const configLines = linesOf(read('site.config.js'));
let addressFound = false;
configLines.forEach((line, index) => {
  if (!/^\s*email:\s*/.test(line)) return;
  addressFound = true;
  // The value stands between two quotes of a kind. After it come a comma or not, and a // comment or not.
  const value = /^\s*email:\s*(["'])(.*?)\1\s*,?\s*(?:\/\/.*)?$/.exec(line);
  if (value !== null && value[2] === '') {
    // Not set. Its SAMPLE marker is on the line above it when it is there: then the marker lists it, and not this.
    if (index === 0 || !isMarker(configLines[index - 1])) {
      rows.push(['a business detail that is not set', `site.config.js:${index + 1}`, line.trim()]);
    }
  } else if (value === null || !ADDRESS.test(value[2])) {
    rows.push(['an email address that is not an address', `site.config.js:${index + 1}`, line.trim()]);
  }
});
if (!addressFound) {
  rows.push(['a business detail that is not set', 'site.config.js', 'email: no line for the address enquiries are sent to']);
}
for (const file of filesUnder('public/images')) {
  if (file.includes('placeholder-')) rows.push(['a placeholder photo', file, 'Replace it with a real photo of the same size, keeping the file name']);
}

if (rows.length === 0) {
  console.log('OK. Nothing is left to fix before launch.');
} else {
  console.log(`Fix these ${rows.length} things before this website goes live:\n`);
  for (const [what, where, detail] of rows) console.log(`- ${what}\n    ${where}\n    ${detail}`);
}
process.exit(rows.length === 0 ? 0 : 1);
