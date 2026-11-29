import type { Content, Price } from './content';
import { isBlank, type Design } from './design';
import { parseDate } from './date';
import { SECTION_RULES, SITE_LISTS, SITE_RULES, type FieldRule, type ListRule } from './schema';

export type IssueCode = 'REQUIRED' | 'TOO_LONG' | 'TOO_MANY' | 'TOO_FEW' | 'BAD_FORMAT' | 'EXAMPLE_FACT';

export interface ContentIssue {
  /** The section's id, or "site". */
  sectionId: string;
  /** Where the problem is, as the form knows it: "items.0.question". */
  path: string;
  code: IssueCode;
  message: string;
}

const empty = (value: unknown): boolean => value === undefined || value === null || value === '';
const issue = (sectionId: string, path: string, code: IssueCode, message: string): ContentIssue => ({ sectionId, path, code, message });

/** Every place a rule reaches inside a value: one for a plain field, one per item for "items.*.name". */
export function expand(root: unknown, path: string, where = ''): { where: string; value: unknown }[] {
  if (path === '') return [{ where, value: root }];
  const [head, ...rest] = path.split('.');
  const restPath = rest.join('.');
  if (head === '*') return Array.isArray(root) ? root.flatMap((item, i) => expand(item, restPath, `${where}.${i}`)) : [];
  if (typeof root !== 'object' || root === null) return [];
  return expand((root as Record<string, unknown>)[head!], restPath, where ? `${where}.${head}` : head);
}

/**
 * Where a link may go: a section of the page, a phone number, an email address or a web address.
 * A link is written with its target as it is, so only these may pass. A browser drops tabs and line breaks before it
 * reads a scheme, so each one must *start* with what it is: "#", "tel:", "mailto:", "http://" or "https://".
 * An email address and a web address hold no whitespace, and none of the characters no link may hold.
 */
const TARGET_RE = /^(#[a-z0-9-]{1,24}|tel:\+?[0-9 ().-]{5,25}|mailto:[^\s@"<>`\\]+@[^\s@"<>`\\]+\.[^\s@"<>`\\]+|https?:\/\/[^\s"<>`\\]{4,})$/;
const MONEY_RE = /^\d{1,6}(\.\d{2})?$/;

/**
 * Characters no link can hold: a double quote, an angle bracket, a backtick and a backslash. A link is written with
 * its target as it is, and these would end an attribute, open a tag or start an escape where it is written. No target
 * a business needs holds one of them.
 */
const NOT_IN_A_LINK_RE = /["<>`\\]/;

/**
 * An email address: one address, and no more. A local part, one `@`, and a domain of at least two parts.
 * A part holds no whitespace, no dot, and none of the characters no link can hold, nor a comma or a semicolon, which
 * separate the addresses in a list. So there is one `@` and a dot after it, no part is empty ("northside..com" is no
 * address), and no second address hides in the field.
 * `site.email` is the address every enquiry of a client site is sent to, so a typo there fails every enquiry. It is
 * held to more than the `mailto:` target of a button, which only has to be safe to write into a link.
 * An address also holds no colon, so `mailto:` in front of one is not taken for one, and no character a reader cannot
 * see, before it, inside it or after it. `\s` is not enough for that: it names five C0 controls and no C1 control. So
 * the rule refuses, wherever one stands: the set `INVISIBLE_RE` of design.ts names (a zero-width space, a soft hyphen, a
 * variation selector and the others); every C0 or C1 control (U+0000 to U+001F, U+007F to U+009F); and U+034F, the
 * Hangul fillers U+115F, U+1160, U+3164 and U+FFA0 and the blank Braille pattern U+2800. `isBlank` counts the
 * characters of `INVISIBLE_RE` as nothing, and none of the others, before the rule is asked. The pattern is written
 * once more in `check-site.mjs` of the plan (K.2), and a test reads both and holds them equal.
 */
const EMAIL_RE = /^(?!.*[:\p{Cc}\p{Cf}\u{FE00}-\u{FE0F}\u{E0100}-\u{E01EF}\u034F\u115F\u1160\u3164\uFFA0\u2800])[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)*@[^\s@"<>`\\,;.]+(?:\.[^\s@"<>`\\,;.]+)+$/u;

/**
 * A web address: it starts with http:// or https://, names a host, and has no spaces in it and none of the characters
 * no link can hold.
 * A link is written with the address as it is, so only this may pass. A browser drops tabs and line breaks before it
 * reads a scheme, so `java\tscript:` is script: that is why the address must *start* with a scheme that is safe.
 */
function isWebAddress(text: string): boolean {
  if (NOT_IN_A_LINK_RE.test(text)) return false;
  if (!/^https?:\/\/\S+$/i.test(text)) return false;
  try {
    return new URL(text).host !== '';
  } catch {
    return false;
  }
}

function checkField(sectionId: string, root: unknown, rule: FieldRule, out: ContentIssue[]): void {
  const label = rule.label;
  // A required switch that is not set is reported where it belongs, also when the object that should hold it is not
  // there at all: then the rule reaches no place. A switch inside the items of a list is never reported for a list
  // that has no items; the list has its own rule.
  if (rule.type === 'boolean' && rule.required && !rule.path.includes('*') && expand(root, rule.path).length === 0) {
    out.push(issue(sectionId, rule.path, 'REQUIRED', `${label} is needed.`));
    return;
  }
  for (const { where, value } of expand(root, rule.path)) {
    switch (rule.type) {
      case 'boolean':
        // A switch is set only when it is true or false. Anything else that is there is a value of the wrong kind,
        // which the server refuses: the form only makes true or false.
        if (value === undefined || value === null) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
        } else if (typeof value !== 'boolean') {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is yes or no.`));
        }
        break;

      case 'photo': {
        if (empty(value)) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        // The form only makes an object. Anything else is not a missing photo, which a draft may keep, but a value
        // of the wrong kind, which the server refuses.
        if (typeof value !== 'object' || Array.isArray(value)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is a photo.`));
          break;
        }
        const photo = value as Record<string, unknown>;
        // The id is checked as every text is: isBlank decides that an id of only spaces, or of only characters a
        // reader cannot see, counts as nothing.
        if (typeof photo.photoId !== 'string' || isBlank(photo.photoId)) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
        else if (typeof photo.alt !== 'string' || isBlank(photo.alt)) {
          out.push(issue(sectionId, where, 'REQUIRED', `${label} needs a description for people who cannot see it.`));
        }
        break;
      }

      case 'button': {
        if (empty(value)) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        const button = value as Record<string, unknown>;
        // The words on the button are trimmed first, as every text is, and isBlank decides that a label of only
        // characters a reader cannot see has no words on it.
        const text = typeof button.label === 'string' ? button.label.trim() : '';
        if (!text || isBlank(text)) out.push(issue(sectionId, where, 'REQUIRED', `${label} needs words on it.`));
        else if (text.length > 24) out.push(issue(sectionId, where, 'TOO_LONG', `${label} is at most 24 characters.`));
        if (typeof button.target !== 'string' || !TARGET_RE.test(button.target)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} can point to a section, a phone number, an email address or a web address.`));
        }
        break;
      }

      case 'price': {
        if (empty(value)) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        const price = value as Price;
        const money = (n: unknown): n is string => typeof n === 'string' && MONEY_RE.test(n);
        const good =
          (price.kind === 'fixed' && money(price.amount)) ||
          (price.kind === 'from' && money(price.amount)) ||
          (price.kind === 'range' && money(price.low) && money(price.high)) ||
          price.kind === 'quote';
        if (!good) out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is a number, or "priced on request".`));
        break;
      }

      case 'icon':
        if (!empty(value) && typeof value !== 'string') out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is an icon.`));
        break;

      default: {
        // text, long, url, target, email and date. Trimmed first, so that a value of only spaces counts as nothing. A value
        // of only characters a reader cannot see counts as nothing too: isBlank decides. From here on the text is as it
        // was typed, with the spaces around it gone.
        const text = typeof value === 'string' ? value.trim() : value;
        if (empty(text) || (typeof text === 'string' && isBlank(text))) {
          if (rule.required) out.push(issue(sectionId, where, 'REQUIRED', `${label} is needed.`));
          break;
        }
        if (typeof text !== 'string') {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is text.`));
          break;
        }
        if (rule.max && text.length > rule.max) out.push(issue(sectionId, where, 'TOO_LONG', `${label} is at most ${rule.max} characters.`));
        if (rule.kind === 'fact' && rule.hint && text === rule.hint) {
          out.push(issue(sectionId, where, 'EXAMPLE_FACT', `${label} still shows the hint. Type the real one, or leave it empty.`));
        } else if (rule.type === 'url' && !isWebAddress(text)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is a full web address, starting with http:// or https://.`));
        } else if (rule.type === 'target' && !TARGET_RE.test(text)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} can point to a section, a phone number, an email address or a web address.`));
        } else if (rule.type === 'email' && !EMAIL_RE.test(text)) {
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is one email address.`));
        } else if (rule.type === 'date' && !parseDate(text)) {
          // A date is read as it was typed (date.ts): the wording step shows it as it is until it is a date, and it is
          // never corrected here. A page draws none until it is one.
          out.push(issue(sectionId, where, 'BAD_FORMAT', `${label} is a year (2012), a year and a month (2012-03) or a full date (2012-03-14).`));
        }
      }
    }
  }
}

function checkLists(sectionId: string, root: unknown, lists: Record<string, ListRule>, out: ContentIssue[]): void {
  for (const [key, rule] of Object.entries(lists)) {
    for (const { where, value } of expand(root, key)) {
      const count = Array.isArray(value) ? value.length : 0;
      const name = rule.itemLabel ?? 'Item';
      if (count < rule.min) {
        // How many are still needed, and the word for that number: "2 more questions", "1 more question", "3 questions".
        const missing = rule.min - count;
        const item = name.toLowerCase();
        out.push(issue(sectionId, where, 'TOO_FEW', `Add at least ${missing} ${count === 0 ? '' : 'more '}${missing === 1 ? item : `${item}s`}.`));
      }
      if (count > rule.max) out.push(issue(sectionId, where, 'TOO_MANY', `${name}s are at most ${rule.max}.`));
    }
  }
}

/** Everything that stops a design from being sent. An empty list means the wording is complete. */
export function validateContent(content: Content, design: Design): ContentIssue[] {
  const out: ContentIssue[] = [];
  for (const field of SITE_RULES) checkField('site', content.site, field, out);
  checkLists('site', content.site, SITE_LISTS, out);
  for (const section of design.sections) {
    const rules = SECTION_RULES[section.type];
    const value = content.sections[section.id] ?? {};
    for (const field of rules.fields) checkField(section.id, value, field, out);
    checkLists(section.id, value, rules.lists, out);
  }
  return out;
}

/** A design can be sent only when nothing is wrong with its wording. */
export const isBlocking = (issues: ContentIssue[]): boolean => issues.length > 0;
