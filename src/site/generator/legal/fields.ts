/** How the privacy page names each field of the form. The names are those of Appendix E.6. */
const HOW_ASKED: Record<string, string> = {
  name: 'your name',
  email: 'your email address',
  phone: 'your phone number',
  service: 'what you would like',
  date: 'the date you would like',
  time: 'the time you would like',
  party: 'how many people',
  message: 'your message',
};

export interface FormField {
  name: string;
  /** For a sentence: "your name". */
  asked: string;
}

/**
 * What the page's form really asks for, read from the page itself, in the order the form asks.
 * The hidden spam field is left out: no visitor ever types in it.
 */
export function formFieldsOf(body: string): FormField[] {
  const fields = new Map<string, string>();
  for (const match of body.matchAll(/<(?:input|select|textarea)\b([^>]*)>/g)) {
    const attrs = match[1]!;
    const name = /\sname="([^"]+)"/.exec(attrs)?.[1];
    if (!name || name === 'website' || /\stype="hidden"/.test(attrs) || fields.has(name)) continue;
    fields.set(name, HOW_ASKED[name] ?? name);
  }
  return [...fields].map(([name, asked]) => ({ name, asked }));
}
