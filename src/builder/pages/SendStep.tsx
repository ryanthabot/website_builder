import { useRef, useState } from 'preact/hooks';
import { ApiError, createDesign, saveDesign, submitDesign, uploadPhoto } from '../../shared/api';
import { PreviewFrame } from '../../shared/preview/PreviewFrame';
import { TurnstileError, turnstileToken } from '../../shared/turnstile';
import { sampleMarks } from '../../site/spec/samples';
import { SECTION_NAMES } from '../../site/contract/section';
import { DEVICE_WIDTHS, DeviceToggle } from '../controls/DeviceToggle';
import { THUMB_SIDE, targetSize } from '../photos/process';
import { addressOf, photo, photosIn } from '../photos/store';
import {
  type Refusal, agreed, config, contact, content, design, device, examples, industry, marketingOptIn, refuse, saved, saveFault, sent, starterId, step,
} from '../state';
import { PrivateLink, SavedPage } from './SavedPage';

export { FAULT_ALERT } from '../state';

/**
 * The review step (Task 3.6): the preview, what still shows the example wording, the contact details, the two boxes,
 * the way to save and the way to send. Everything the page sends goes through the plan's client (`shared/api.ts`), to
 * this site only. Saving sends the design and the wording once and gets back an id and a private token, then each
 * photo. Sending adds the contact details, the two answers and a bot token. A design is never sent without the tick
 * that says the terms were read, and never without a bot token: while no site key is configured, saving and sending
 * are both switched off and the page says so.
 */

/** Said while no bot-check key is configured (J.1: `POST /api/designs` and the send both carry a bot token). */
export const NO_BOT_CHECK = 'Sending is switched off on this site for now: its bot check is not set up. Nothing you type leaves this browser.';
/** Said while the box for the terms is not ticked. */
export const UNTICKED = 'Tick the box to say you have read the two pages. Then you can send.';
const NEED_DETAILS = 'Type your name and one email address we can write to, then send.';
const BOT_FAILED = 'We could not check that you are not a robot, so nothing was sent: please try again.';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What the page was doing when the server answered. */
export type Doing = 'save' | 'send' | 'photo';

/** A private link: the site's own address, then `/d/`, then the token (J.1). */
export const privateLink = (origin: string, token: string): string => `${origin}/d/${token}`;

/**
 * Whether the server no longer holds the design that was saved on it, because it answered 404 `not-found` to a design
 * this visit has a token for: the token is forgotten then, and nothing else changes. Every word the visitor typed stays
 * where it is, and the next press of the same button saves the design as a new one (`put`), behind the bot check. A
 * server that removes an unsent draft after some days (Task 4.2) meets a browser whose own copy was kept as long: this
 * is how the copy outlives the server's without losing anything (issue #226, rule 6). Answers whether it happened.
 */
export function forgetRemoved(error: unknown): boolean {
  if (!(error instanceof ApiError && error.code === 'not-found') || !saved.value) return false;
  saved.value = undefined;
  return true;
}

/** What is said about the lines that still show the example wording, as the plan gives it for twelve. */
export function sampleLine(count: number): string {
  return count === 1
    ? '1 line still shows our example wording. Keep it and we will go over it with you, or go back and change it.'
    : `${count} lines still show our example wording. Keep them and we will go over them with you, or go back and change them.`;
}

/**
 * One sentence, which a visitor understands, for a way the server answered other than a refusal of the design or of
 * the wording (J.1). The code decides the words: what a server wrote is never shown (J.3), and no token is in them.
 */
export function sentenceFor(error: unknown, doing: Doing): string {
  const lost = doing === 'send' ? 'nothing was sent, and nothing you typed is lost' : 'nothing was saved, and nothing you typed is lost';
  if (!(error instanceof ApiError)) return `We could not reach the server, so ${lost}: check your connection and try again.`;
  switch (error.code) {
    case 'too-many':
      // A photo refused with `Retry-After` (ApiError.retryAfter) is the day's budget of the photo store, spent over the
      // whole service (PR #218): there is room again tomorrow. Any other 429 is the limit of a minute.
      return error.status === 409
        ? 'That is the most photos one website can hold, so remove one to add another.'
        : error.retryAfter !== undefined && doing === 'photo'
          ? 'We can take no more photos today, so yours are still in this browser: please try again tomorrow.'
          : 'We received too many requests from this address in a minute, so please wait a minute and try again.';
    case 'too-large':
      return doing === 'photo'
        ? 'A photo is too large to send, so remove it and choose a smaller one.'
        : 'This design is too large to save, so remove a photo or shorten a list and try again.';
    case 'wrong-type':
      return 'One of your photos is in a format we cannot store, so remove it and add it again as a JPG, PNG or WebP.';
    case 'not-found':
      return 'This design is no longer on our server, so press the same button to save it again as a new one: nothing you typed is lost.';
    case 'bot':
      return 'We could not check that you are not a robot, so nothing was sent: please try again.';
    case 'cross-origin':
      return 'This request did not come from our own page, so nothing was saved: please open the page again and try again.';
    case 'invalid-json':
      return 'Something went wrong on our side and nothing was saved, but nothing you typed is lost: please try again.';
    case 'not-agreed':
      return 'Tick the box to say you have read the two pages before you send.';
    default:
      return `We could not ${doing === 'send' ? 'send' : 'save'} your design, but nothing you typed is lost: please try again.`;
  }
}

/** What a 400 that refuses the design or the wording holds (J.1), and nothing for any other answer: those have a sentence. */
export function refusalOf(error: unknown): Refusal | undefined {
  if (!(error instanceof ApiError) || error.status !== 400) return undefined;
  const extra = error.extra as { errors?: unknown; issues?: unknown };
  const errors = Array.isArray(extra.errors) ? (extra.errors as Refusal['errors']) : [];
  const issues = Array.isArray(extra.issues) ? (extra.issues as Refusal['issues']) : [];
  if (error.code === 'invalid-design') return errors.length || issues.length ? { errors, issues: [], doing: 'save' } : undefined;
  if (error.code === 'invalid-content') return errors.length || issues.length ? { errors: [], issues, doing: 'save' } : undefined;
  if (error.code === 'wording-incomplete') return errors.length || issues.length ? { errors: [], issues, doing: 'send' } : undefined;
  return undefined;
}

/**
 * The photos the server was given for the design on the server in this visit, by id, so that each is sent once. It
 * holds no token. It is emptied when a design is made anew.
 */
const given = new Set<string>();

/**
 * The styles of the review step. Tokens only, as everywhere: Task 3.8's pass gives the designer its real stylesheet.
 */
const SEND_CSS = `
.b-send{display:grid;gap:var(--space-gap);align-items:start}
.b-send-preview{order:-1}
.b-send-device{margin-block-end:.5rem}
.b-send-device fieldset{margin:0}
.b-device{margin:0;padding:0;border:0}
.b-device legend{padding:0;font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:var(--tracking-wide);text-transform:var(--eyebrow-transform);color:var(--muted)}
.b-device-options{display:flex;flex-wrap:wrap;gap:.2rem}
.b-device-option{display:inline-flex;align-items:center;gap:.4rem;min-height:var(--tap-min);padding-inline:.7rem;border-radius:var(--radius-pill);cursor:pointer;font-size:var(--text-sm);color:var(--ink)}
.b-device-option:has(input:checked){background:var(--tint)}
.b-device-option input{width:1.1rem;height:1.1rem;margin:0;accent-color:var(--action)}
.b-send-form{display:grid;gap:var(--space-gap)}
.b-send-samples{padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line);border-radius:var(--radius-md);background:var(--tint);color:var(--ink)}
.b-send-samples ul{display:grid;gap:.25rem;margin-block-start:.5rem;padding-inline-start:1.2rem;list-style:disc;font-size:var(--text-sm)}
.b-send-samples li{overflow-wrap:anywhere}
.b-send-actions{display:flex;flex-wrap:wrap;gap:var(--space-gap)}
.b-bot-check{display:grid;justify-items:start}
.b-send-notice{margin:0;padding:.75rem 1rem;border-inline-start:4px solid var(--action-text);background:var(--tint);color:var(--ink)}
.b-link{display:grid;gap:var(--space-gap);padding:var(--space-gap);border:var(--border-w) var(--border-style) var(--line);border-radius:var(--radius-md);background:var(--surface)}
.b-link-tools{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-gap)}
.b-link input{width:100%;font-size:var(--text-sm)}
.b-check{display:flex;align-items:center;gap:.6rem;min-height:var(--tap-min);font-size:var(--text-base);color:var(--ink);cursor:pointer}
.b-check input{flex:none;width:1.15rem;height:1.15rem;margin:0;accent-color:var(--action)}
.b-message{margin:0;font-size:var(--text-sm);color:var(--body)}
.b-field-note{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem;font-size:var(--text-xs);color:var(--muted)}
.b-saved{display:grid;gap:var(--space-gap);max-width:36rem;justify-items:start}
.b-saved h2{margin:0}
.b-step-nav{display:flex;flex-wrap:wrap;gap:var(--space-gap);margin-block-start:var(--space-gap)}
@media (min-width:64rem){.b-send{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}.b-send-preview{order:0;position:sticky;top:var(--space-gap)}.b-send-preview .b-frame{min-height:24rem;height:calc(100vh - 12rem)}}
`;

export function SendStep() {
  const key = config.value?.turnstileSiteKey ?? '';
  const words = content.value;
  const marks = examples.value ? sampleMarks(words, examples.value, design.value) : [];
  const mine = contact.value;
  const [busy, setBusy] = useState<'save' | 'send' | ''>('');
  const [notice, setNotice] = useState('');
  const [done, setDone] = useState('');
  const bot = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const working = busy !== '';

  if (sent.value) {
    return (
      <>
        <style>{SEND_CSS}</style>
        <SavedPage />
      </>
    );
  }

  /** What the server is asked to keep: the design and the wording as they are now. */
  const body = () => ({ design: design.value, content: content.value });

  /** Puts the design on the server: the first time as a new one, behind the bot check, and then as a change to the same one. Answers the token of its private link. */
  const put = async (): Promise<string> => {
    if (saved.value) {
      await saveDesign(saved.value.token, body());
      return saved.value.token;
    }
    // A new design on the server holds no photo yet.
    given.clear();
    const made = await createDesign({ ...body(), starterId: starterId.value ?? null, industry: industry.value ?? null, turnstileToken: await turnstileToken(bot.current!) });
    saved.value = made;
    return made.token;
  };

  /** Sends each photo the wording uses that the browser holds and the server was not given: the master copy, then the thumbnail. */
  const sendPhotos = async (token: string): Promise<void> => {
    for (const { photoId } of photosIn(words)) {
      const kept = photo(photoId);
      if (!kept || given.has(photoId)) continue;
      await uploadPhoto(token, photoId, 'master', kept.blob, kept.width, kept.height);
      const thumb = targetSize(kept.width, kept.height, THUMB_SIDE);
      await uploadPhoto(token, photoId, 'thumb', kept.thumb, thumb.width, thumb.height);
      given.add(photoId);
    }
  };

  /** Says what happened, in the page's own words: a refusal goes to each place it names, and anything else is one sentence. Nothing is sent again by itself. */
  const explain = (error: unknown, doing: Doing): void => {
    const refusal = refusalOf(error);
    if (refusal) {
      refuse(refusal);
      return;
    }
    // A design the server no longer holds: its token is forgotten, every word stays, and the next press saves a new one.
    if (forgetRemoved(error)) given.clear();
    setNotice(error instanceof TurnstileError ? BOT_FAILED : sentenceFor(error, doing));
  };

  const save = async (): Promise<void> => {
    if (lock.current) return;
    lock.current = true;
    saveFault.value = undefined;
    setNotice('');
    setDone('');
    setBusy('save');
    try {
      const token = await put();
      try {
        await sendPhotos(token);
      } catch (error) {
        explain(error, 'photo');
        return;
      }
      setDone('Saved.');
    } catch (error) {
      explain(error, 'save');
    } finally {
      lock.current = false;
      setBusy('');
    }
  };

  const send = async (): Promise<void> => {
    if (lock.current || !agreed.value || key === '') return;
    if (mine.name.trim() === '' || !EMAIL_RE.test(mine.email.trim())) {
      setNotice(NEED_DETAILS);
      return;
    }
    lock.current = true;
    saveFault.value = undefined;
    setNotice('');
    setDone('');
    setBusy('send');
    try {
      const token = await put();
      await sendPhotos(token);
      await submitDesign(token, {
        contact: { name: mine.name.trim(), email: mine.email.trim(), ...(mine.phone.trim() ? { phone: mine.phone.trim() } : {}), marketingOptIn: marketingOptIn.value },
        agreed: true,
        turnstileToken: await turnstileToken(bot.current!),
      });
      sent.value = true;
    } catch (error) {
      explain(error, 'send');
    } finally {
      lock.current = false;
      setBusy('');
    }
  };

  const write = (field: 'name' | 'email' | 'phone', value: string): void => {
    contact.value = { ...contact.value, [field]: value };
  };
  const sectionOf = (sectionId: string): string => {
    const type = design.value.sections.find((section) => section.id === sectionId)?.type;
    return type ? SECTION_NAMES[type] : 'Your business';
  };

  return (
    <>
      <style>{SEND_CSS}</style>
      <div class="b-send">
        <div class="b-send-preview">
          <div class="b-send-device">
            <DeviceToggle />
          </div>
          <PreviewFrame design={design.value} content={words} examples={examples.value} mode="view" width={DEVICE_WIDTHS[device.value]} photoUrl={addressOf} />
        </div>
        <div class="b-send-form">
          {marks.length > 0 ? (
            <div class="b-send-samples">
              <p>{sampleLine(marks.length)}</p>
              <ul>
                {marks.map((mark) => (
                  <li key={`${mark.sectionId}:${mark.path}`}>
                    {sectionOf(mark.sectionId)}: {mark.text}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div class="ui-field">
            <label for="b-send-name">Your name</label>
            <input id="b-send-name" type="text" autocomplete="name" value={mine.name} onInput={(event) => write('name', event.currentTarget.value)} />
          </div>
          <div class="ui-field">
            <label for="b-send-email">Your email</label>
            <input id="b-send-email" type="email" inputmode="email" autocomplete="email" value={mine.email} onInput={(event) => write('email', event.currentTarget.value)} />
          </div>
          <div class="ui-field">
            <label for="b-send-phone">Your phone (optional)</label>
            <input id="b-send-phone" type="tel" autocomplete="tel" value={mine.phone} onInput={(event) => write('phone', event.currentTarget.value)} />
          </div>
          {/* Not a `ui-field`: its rule for an input is for a field that is typed in, and would stretch a checkbox. */}
          <label class="b-check">
            <input type="checkbox" checked={marketingOptIn.value} onChange={(event) => (marketingOptIn.value = event.currentTarget.checked)} />
            You may email me news and offers
          </label>
          <label class="b-check">
            <input type="checkbox" checked={agreed.value} onChange={(event) => (agreed.value = event.currentTarget.checked)} />
            <span>
              I have read the{' '}
              <a href="/privacy/" target="_blank" rel="noopener noreferrer">
                Privacy policy
              </a>{' '}
              and the{' '}
              <a href="/terms/" target="_blank" rel="noopener noreferrer">
                Terms of use
              </a>
              .
            </span>
          </label>
          {/* Where Cloudflare's bot check draws itself while the page waits for its token. Empty the rest of the time. */}
          <div class="b-bot-check" ref={bot} />
          {key === '' ? <p class="b-message">{NO_BOT_CHECK}</p> : agreed.value ? null : <p class="b-message" id="b-send-why">{UNTICKED}</p>}
          <div class="b-send-actions">
            <button type="button" class="ui-btn ui-btn-secondary" disabled={working || key === ''} onClick={save}>
              {busy === 'save' ? 'Saving…' : 'Save and get a link'}
            </button>
            <button type="button" class="ui-btn ui-btn-primary" disabled={working || key === '' || !agreed.value} aria-describedby={key !== '' && !agreed.value ? 'b-send-why' : undefined} onClick={send}>
              {busy === 'send' ? 'Sending…' : 'Send my design'}
            </button>
          </div>
          {done ? (
            <p role="status">
              {done}
            </p>
          ) : null}
          {saved.value ? <PrivateLink /> : null}
          {notice ? (
            <p class="b-send-notice" role="alert">
              {notice}
            </p>
          ) : null}
          <nav class="b-step-nav" aria-label="Steps">
            <button type="button" class="ui-btn ui-btn-secondary" onClick={() => (step.value = 'wording')}>
              Back to the wording
            </button>
          </nav>
        </div>
      </div>
    </>
  );
}
