// A date the client types, and how a page shows it (issue #217).

/** A date as its parts: the year always, the month from 1 to 12, the day from 1 to the end of its month. */
export interface DateParts {
  year: number;
  month?: number;
  day?: number;
}

/** The months by their English names, as the site's one language writes them: the full name and the short one. */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const YEAR = '[1-9]\\d{3}';

/**
 * The forms a date may take. Each one is read the same way everywhere, so no reader has to choose between the day
 * and the month: the year comes first, or the month is named. A year of four digits, never less: JavaScript's Date
 * reads a year of two digits as one of the 1900s.
 */
const FORMS: { pattern: RegExp; parts: (found: RegExpExecArray) => DateParts }[] = [
  { pattern: new RegExp(`^(${YEAR})-(\\d{2})-(\\d{2})$`), parts: (found) => ({ year: +found[1]!, month: +found[2]!, day: +found[3]! }) },
  { pattern: new RegExp(`^(${YEAR})-(\\d{2})$`), parts: (found) => ({ year: +found[1]!, month: +found[2]! }) },
  { pattern: new RegExp(`^(${YEAR})$`), parts: (found) => ({ year: +found[1]! }) },
  { pattern: new RegExp(`^(\\d{1,2})\\s+(${MONTH})\\s+(${YEAR})$`, 'i'), parts: (found) => ({ year: +found[3]!, month: monthOf(found[2]!), day: +found[1]! }) },
  { pattern: new RegExp(`^(${MONTH})\\s+(${YEAR})$`, 'i'), parts: (found) => ({ year: +found[2]!, month: monthOf(found[1]!) }) },
];

/** The month a name names, from 1 to 12: "march" and "mar" are the same month, as "sept" and "sep" are September. */
function monthOf(name: string): number {
  const found = name.toLowerCase();
  return MONTHS.findIndex((month) => month.startsWith(found) || found.startsWith(month)) + 1;
}

/** Whether a year is a leap year, as the calendar counts them. */
const leap = (year: number): boolean => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
/** The days of a month: 28 in February of a common year, 29 in a leap year. */
const daysIn = (year: number, month: number): number => [31, leap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;

/**
 * The date a text names, or `undefined` when it names none: a year ("2012"), a year and a month ("2012-03",
 * "March 2012"), or a full date ("2012-03-14", "14 March 2012", "14 Mar 2012"), each a day of the calendar. The text
 * is read as it was typed, around its spaces trimmed, and never corrected: what it does not say is not there.
 */
export function parseDate(text: string): DateParts | undefined {
  const found = text.trim();
  for (const { pattern, parts } of FORMS) {
    const match = pattern.exec(found);
    if (!match) continue;
    const date = parts(match);
    if (date.month !== undefined && (date.month < 1 || date.month > 12)) return undefined;
    if (date.day !== undefined && (date.month === undefined || date.day < 1 || date.day > daysIn(date.year, date.month))) return undefined;
    return date;
  }
  return undefined;
}

/** The date as a machine reads it, in the one form HTML's `datetime` takes: "2012", "2012-03" or "2012-03-14". */
export const isoDate = (date: DateParts): string => [date.year, date.month, date.day].filter((part) => part !== undefined).map((part) => String(part).padStart(part === date.year ? 4 : 2, '0')).join('-');

/**
 * The date as the site's locale shows it, the one language the page is written in (`lang="en"`, Appendix F.4): the
 * month by its name, the year, and the day where there is one. A date is read at UTC, so no time zone moves it to
 * another day.
 */
export function formatDate(date: DateParts): string {
  const options: Intl.DateTimeFormatOptions = { timeZone: 'UTC', year: 'numeric', month: date.month === undefined ? undefined : 'long', day: date.day === undefined ? undefined : 'numeric' };
  return new Intl.DateTimeFormat('en', options).format(Date.UTC(date.year, (date.month ?? 1) - 1, date.day ?? 1));
}
