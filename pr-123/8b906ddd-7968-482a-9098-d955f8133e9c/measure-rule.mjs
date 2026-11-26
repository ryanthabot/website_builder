// A measure for issue #117: over every code point there is, where the new rule and the old one differ.
import { readFileSync } from 'node:fs';
const source = readFileSync('src/site/spec/validate.ts', 'utf8');
const NEW = (0, eval)(source.split(/\r?\n/).find((line) => line.startsWith('const EMAIL_RE = ')).replace('const EMAIL_RE = ', '').replace(/;$/, ''));
const OLD = /^(?!.*[:\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}])[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)*@[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)+$/u;
const shown = (c) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0');
let asked = 0, newlyRefused = 0, newlyAccepted = 0, both = 0, neither = 0;
const newlyRefusedAt = new Map();
for (let point = 0; point <= 0x10ffff; point += 1) {
  if (point >= 0xd800 && point <= 0xdfff) continue;
  const char = String.fromCodePoint(point);
  for (const [place, address] of [['before', `${char}hello@northside.example`], ['inside', `hello@northside${char}.example`], ['after', `hello@northside.example${char}`]]) {
    asked += 1;
    const a = NEW.test(address), b = OLD.test(address);
    if (!a && b) { newlyRefused += 1; (newlyRefusedAt.get(char) ?? newlyRefusedAt.set(char, []).get(char)).push(place); }
    else if (a && !b) newlyAccepted += 1;
    else if (!a && !b) both += 1;
    else neither += 1;
  }
}
console.log(JSON.stringify({ asked, newlyRefused, newlyAccepted, refusedByBoth: both, acceptedByBoth: neither }));
const points = [...newlyRefusedAt.keys()];
console.log('code points newly refused: ' + points.length + ': ' + points.map(shown).join(' '));
console.log('each in the three places: ' + [...newlyRefusedAt.values()].every((places) => places.length === 3));
const isCc = (c) => /\p{Cc}/u.test(c);
console.log('of them, C0 or C1 controls: ' + points.filter(isCc).length + '; not whitespace: ' + points.filter((c) => isCc(c) && !/\s/u.test(c)).length + '; the others: ' + points.filter((c) => !isCc(c)).map(shown).join(' '));
console.log('C0 or C1 controls the old rule already refused by \\s: ' + [...Array.from({ length: 0x20 }, (_, p) => String.fromCodePoint(p)), ...Array.from({ length: 0x21 }, (_, p) => String.fromCodePoint(0x7f + p))].filter((c) => !newlyRefusedAt.has(c)).map(shown).join(' '));
