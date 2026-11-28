// Email, a courtesy and never the record (Task 4.2). The stored design is the record.
//
// The key is read from the Worker's settings and goes only into the header of one request. It is never logged, and
// neither is an address. Until the owner has a verified domain, Resend only delivers to the owner's own address, so a
// send to a client that fails is logged and nothing more.

const RESEND = 'https://api.resend.com/emails';

/** One email. `to` is one address: Resend is sent a list. */
export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** What an email builder gives. The route that sends it says who it goes to. */
export type Draft = Omit<Mail, 'to'>;

export type MailEnv = Pick<Env, 'RESEND_API_KEY' | 'MAIL_FROM'>;

/**
 * Sends one email through Resend. It answers `true` when the service took it, and `false` for any other reason: no
 * key, no sender, a service that refuses or cannot be reached. It never throws, and nothing it writes in the log
 * holds the key or an address.
 */
export async function sendMail(env: MailEnv, mail: Mail): Promise<boolean> {
  const key = env.RESEND_API_KEY;
  const from = env.MAIL_FROM;
  // Fail closed: with no key or no sender, nothing is sent.
  if (!key || !from) return false;
  try {
    const res = await fetch(RESEND, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return true;
    console.error(`An email could not be sent: the sending service answered ${res.status}.`);
    return false;
  } catch {
    console.error('An email could not be sent: the sending service could not be reached.');
    return false;
  }
}

/** Typed text as text. What a visitor or a client typed is never markup, on the page or in an email. */
const escapeHtml = (text: string): string =>
  text.replace(/[&<>"']/g, (one) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[one]!);

/** The text a value carries, or an empty string: anything that is not text is left out. */
const typed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * A link that may be written into an email: only a web address, written as text inside the attribute. Anything
 * else, such as a script address, gives null and no link is made.
 */
function linkOf(address: string): string | null {
  try {
    const url = new URL(address);
    return url.protocol === 'http:' || url.protocol === 'https:' ? escapeHtml(url.href) : null;
  } catch {
    return null;
  }
}

/** The pages of the builder, without the slash it may end with. */
const siteOf = (origin: string): string => origin.replace(/\/+$/, '');

/** One line of a table of details: a label and what was typed, or nothing when nothing was typed. */
function lineOf(label: string, value: unknown): string {
  const text = typed(value);
  return text ? `<tr><th scope="row" align="left" style="padding: 4px 12px 4px 0; text-align: left">${escapeHtml(label)}</th><td style="padding: 4px 0">${escapeHtml(text)}</td></tr>\n` : '';
}

const textLineOf = (label: string, value: unknown): string => (typed(value) ? `${label}: ${typed(value)}\n` : '');

/** What the lead says, as `submit` stores it (J.1). */
export interface Lead {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  businessName?: unknown;
  town?: unknown;
  about?: unknown;
}

/** The design a lead sent, in the few words the owner needs to open it. */
export interface LeadDesign {
  id: string;
  theme: string;
  sections: number;
}

/** To the owner: someone sent a design. `origin` is the builder's own address, and the link opens the design in the panel. */
export function leadEmail(lead: Lead, design: LeadDesign, origin: string): Draft {
  const link = `${siteOf(origin)}/admin/designs/${encodeURIComponent(design.id)}`;
  const details: [string, unknown][] = [['Name', lead.name], ['Business', lead.businessName], ['Email', lead.email], ['Phone', lead.phone], ['Town', lead.town], ['About the business', lead.about]];
  const rows = details.map(([label, value]) => lineOf(label, value)).join('');
  const text = [
    'Someone sent a design through Website Creator.',
    '',
    textLineOf('Name', lead.name),
    textLineOf('Business', lead.businessName),
    textLineOf('Email', lead.email),
    textLineOf('Phone', lead.phone),
    textLineOf('Town', lead.town),
    textLineOf('About the business', lead.about),
    `Theme: ${escapeHtml(design.theme)}\nSections: ${Number(design.sections)}\n`,
    '',
    `Open it in the panel:\n${link}`,
  ]
    .filter((one, at, all) => !(one === '' && all[at - 1] === ''))
    .join('\n');
  const business = typed(lead.businessName) || 'a business';
  return {
    subject: `New design from ${business}`,
    html: `<h1 style="font-size: 20px; margin: 0 0 12px">A new design was sent</h1>\n<p style="margin: 0 0 12px">Theme ${escapeHtml(design.theme)}, ${Number(design.sections)} sections.</p>\n<table style="border-collapse: collapse">${rows}</table>\n<p style="margin: 16px 0 0"><a href="${escapeHtml(link)}">Open it in the panel</a></p>\n<p style="color: #555; font-size: 13px">The stored design is the record. This email is only to say that it arrived.</p>\n`,
    text,
  };
}

/** To the client: their design arrived. `link` is their private link, which is the key to their design. */
export function clientReceiptEmail(link: string, name: unknown): Draft {
  const who = typed(name);
  const hello = who ? `Hi ${who},` : 'Hello,';
  const href = linkOf(link);
  return {
    subject: 'We received your design',
    html: `<p style="margin: 0 0 12px">${escapeHtml(hello)}</p>\n<p style="margin: 0 0 12px">Thank you. Your design arrived, and we will look at it and answer you.</p>\n${href ? `<p style="margin: 0 0 12px">Your private link, to see your design and read our answer:<br><a href="${href}">${href}</a></p>\n` : ''}<p style="color: #555; font-size: 13px">Keep the link to yourself: whoever holds it can see the design and change it.</p>\n`,
    text: `${hello}\n\nThank you. Your design arrived, and we will look at it and answer you.\n${href ? `Your private link, to see your design and read our answer:\n${link}\n\n` : ''}Keep the link to yourself: whoever holds it can see the design and change it.\n`,
  };
}

/** To an administrator: a one-time link. The link is in the body of the mail, and never in its subject. */
export function linkEmail(link: string, kind: 'invite' | 'reset'): Draft {
  const invite = kind === 'invite';
  const href = linkOf(link);
  return {
    subject: invite ? 'Your invitation to the Website Creator panel' : 'Reset your Website Creator password',
    html: `<p style="margin: 0 0 12px">${invite ? 'You were invited to the Website Creator panel. The link below sets your password and signs you in.' : 'A sign-in link to the Website Creator panel was made for you. The link below sets a new password.'}</p>\n${href ? `<p style="margin: 0 0 12px"><a href="${href}">${invite ? 'Set my password' : 'Set a new password'}</a></p>\n` : ''}<p style="color: #555; font-size: 13px">The link works once and ${invite ? 'lasts 24 hours' : 'lasts 15 minutes'}. A reset never depends on this email: an administrator can read the link in the panel.</p>\n`,
    text: `${invite ? 'You were invited to the Website Creator panel. The link below sets your password and signs you in.' : 'A sign-in link to the Website Creator panel was made for you. The link below sets a new password.'}\n${href ? `Here is the link:\n${link}\n\n` : ''}The link works once and ${invite ? 'lasts 24 hours' : 'lasts 15 minutes'}. A reset never depends on this email: an administrator can read the link in the panel.\n`,
  };
}
