import { useState } from 'preact/hooks';
import { ApiError, postMessage, type DesignMessage, type DesignState } from '../shared/api';
import { SECTION_NAMES } from '../site/contract/section';
import { dayMonth } from './ReviewPage';

/** The most characters one message may hold, as J.1 does. */
export const MESSAGE_MAX = 4_000;

export type Posted = (body: string, sectionId: string | undefined) => Promise<void>;

/**
 * The conversation between the client and the owner (Task 3.7): every message, oldest first, each with who wrote it,
 * when, and the section it points at; and the way to write one. A message is 1 to 4,000 characters (J.1). Its body is
 * a value of Preact, so whatever was typed is text and never markup.
 *
 * The page owns the token of the private link and sends the message (`onSend`): this file never names the token.
 */

/** What a reader of the page is told a message could not be sent for: a sentence of the page's own. */
export type Postable = { ok: true; body: string } | { ok: false; sentence: string };

/** Whether the text of the box can be sent, as the text the server is given or the sentence that says why not. */
export function postable(draft: string): Postable {
  const body = draft.trim();
  if (body === '') return { ok: false, sentence: 'Write a message first, then send it.' };
  if (body.length > MESSAGE_MAX) return { ok: false, sentence: `That message is longer than ${MESSAGE_MAX.toLocaleString('en-GB')} characters, so shorten it a little.` };
  return { ok: true, body };
}

/**
 * The text of the box with the name of a section added at its start: "About the Hero section: ". The name added
 * before (`before`, which starts the text) is replaced, so a message points at one section, as J.1 holds one.
 */
export function withMention(draft: string, name: string, before?: string): string {
  const body = before && draft.startsWith(before) ? draft.slice(before.length) : draft;
  return `About the ${name} section: ${body}`;
}

/** Sends a message through the plan's client, by `client`, and gives it back as the conversation lists it. */
export async function sendMessage(token: string, body: string, sectionId?: string): Promise<DesignMessage> {
  const answer = await postMessage(token, { body, ...(sectionId ? { sectionId } : {}) });
  return { id: answer.id, authorRole: 'client', sectionId: sectionId ?? null, versionNumber: null, body, createdAt: answer.createdAt };
}

/**
 * One sentence, which a client understands, for a way the server answered other than well (J.3). The code decides
 * the words: what a server wrote is never shown, and no token is in them.
 */
export function sendFailure(error: unknown): string {
  if (!(error instanceof ApiError)) return 'We could not reach the server, so your message was not sent: check your connection and try again.';
  switch (error.code) {
    case 'too-many':
      return 'We received too many requests from this address in a minute, so please wait a minute and send it again.';
    case 'not-found':
      return 'This design is no longer on our server, so the message could not be sent.';
    case 'cross-origin':
      return 'This request did not come from our own page, so the message was not sent: open the page again and try again.';
    case 'invalid-json':
      return 'We could not send your message, but it is still in the box: shorten it if it is long, then try again.';
    default:
      return 'We could not send your message, but it is still in the box: please try again.';
  }
}

/** What the section a message points at is called: its type's name, as the design it was written on held it. */
export function aboutOf(message: DesignMessage, state: DesignState): string {
  if (message.sectionId === null) return '';
  const version = message.versionNumber === null ? undefined : state.versions.find((one) => one.number === message.versionNumber);
  const design = version?.design ?? state.current.design;
  const type = design.sections.find((section) => section.id === message.sectionId)?.type;
  return type ? `About the ${SECTION_NAMES[type]} section` : 'About a section that is no longer on the page';
}

export function Thread({ state, onSend }: { state: DesignState; onSend: Posted }) {
  const [draft, setDraft] = useState('');
  /** The section chosen from the menu, and the name it added to the text. */
  const [mention, setMention] = useState<{ id: string; added: string } | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const sections = state.current.design.sections.map((section) => ({ id: section.id, name: SECTION_NAMES[section.type] }));
  // Oldest first, whatever order the server listed them in.
  const messages = [...state.messages].sort((one, other) => one.createdAt.localeCompare(other.createdAt));

  const choose = (id: string): void => {
    const section = sections.find((one) => one.id === id);
    if (!section) {
      // "Choose a section" again: the name that was added is taken out, and the message points at no section.
      if (mention) setDraft(draft.startsWith(mention.added) ? draft.slice(mention.added.length) : draft);
      setMention(undefined);
      return;
    }
    const added = `About the ${section.name} section: `;
    setDraft(withMention(draft, section.name, mention?.added));
    setMention({ id, added });
  };

  const send = async (): Promise<void> => {
    const post = postable(draft);
    if (!post.ok) {
      setNotice(post.sentence);
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      await onSend(post.body, mention?.id);
      setDraft('');
      setMention(undefined);
    } catch (error) {
      setNotice(sendFailure(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section class="r-thread" aria-labelledby="r-thread-heading">
      <h2 id="r-thread-heading">Conversation</h2>
      {messages.length === 0 ? <p class="r-status">There are no messages yet. Write the first one below.</p> : null}
      {messages.length > 0 ? (
        <ol class="r-messages">
          {messages.map((message) => {
            const about = aboutOf(message, state);
            return (
              <li class="r-message" key={message.id} data-author={message.authorRole}>
                <p class="r-message-who">
                  <strong>{message.authorRole === 'client' ? 'You' : 'Website Creator'}</strong> <time datetime={message.createdAt}>{dayMonth(message.createdAt)}</time>
                </p>
                {about ? <p class="r-message-about">{about}</p> : null}
                <p class="r-message-body">{message.body}</p>
              </li>
            );
          })}
        </ol>
      ) : null}
      <form class="r-write" onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <div class="ui-field">
          <label for="r-message">Write a message</label>
          <textarea id="r-message" rows={4} maxlength={MESSAGE_MAX + 80} value={draft} onInput={(event) => setDraft(event.currentTarget.value)} />
        </div>
        <div class="ui-field">
          <label for="r-mention">Mention a section</label>
          <select id="r-mention" value={mention?.id ?? ''} onChange={(event) => choose(event.currentTarget.value)}>
            <option value="">Choose a section</option>
            {sections.map((section) => (
              <option key={section.id} value={section.id}>{section.name}</option>
            ))}
          </select>
        </div>
        <div class="b-send-actions">
          <button type="submit" class="ui-btn ui-btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Send'}</button>
        </div>
        {notice ? (
          <p class="r-notice" role="alert">{notice}</p>
        ) : null}
      </form>
    </section>
  );
}
