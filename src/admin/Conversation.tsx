// The conversation of one design (Task 4.10): the thread, where a note for the team only is marked so, and the two
// boxes that stand under the tabs of the page: one to write to the client, one for the team alone.
//
// Everything shown is a value of Preact, so whatever a client or the owner typed is text and never markup. The page
// hands the design's id to this file, which never names the token of the private link. Whether the client may see a
// message is said with it, in the body (`visibility`, J.2): a note that reached the client by mistake cannot be
// taken back. What a message may hold, and what is said when it is refused, are the review page's own (Task 3.7).
import { useState } from 'preact/hooks';
import type { TargetedEvent } from 'preact';
import { type AdminDesign, type AdminMessage, postAdminMessage } from './api';
import { arrived } from './InboxTable';
import { signInAgain } from './pages/DashboardPage';
import { BADGE_CSS } from './StatusBadge';
import { MESSAGE_MAX, aboutOf, postable, sendFailure } from '../review/Thread';

export type Visibility = 'client' | 'internal';

/** Sends one message through the plan's client and gives it back as the thread lists it. */
export async function sendMessage(id: string, body: string, visibility: Visibility, version: number): Promise<AdminMessage> {
  const answer = await postAdminMessage(id, { body, visibility });
  return { id: answer.id, authorRole: 'admin', visibility, sectionId: null, versionNumber: version, body, createdAt: answer.createdAt };
}

/** The thread: every message, oldest first, each with who wrote it, when, the section it points at, and whether the team alone may read it. */
export function Thread({ state, client }: { state: AdminDesign; client: string }) {
  // Oldest first, whatever order the server listed them in.
  const messages = [...state.messages].sort((one, other) => one.createdAt.localeCompare(other.createdAt));
  return (
    <>
      <style>{`${BADGE_CSS}${THREAD_CSS}`}</style>
      <section class="a-thread" aria-label="Conversation">
        {messages.length === 0 ? <p class="a-lede">No message yet. Write the first one below.</p> : null}
        {messages.length > 0 ? (
          <ol class="a-messages">
            {messages.map((message) => {
              const about = aboutOf(message, state);
              return (
                <li class="a-message" key={message.id} data-author={message.authorRole} data-visibility={message.visibility}>
                  <p class="a-message-who">
                    <strong>{message.authorRole === 'admin' ? 'You' : client || 'The client'}</strong>
                    <time datetime={message.createdAt}>{arrived(message.createdAt)}</time>
                    {message.visibility === 'internal' ? (
                      <span class="a-badge" data-value="team">
                        <span class="a-badge-dot" aria-hidden="true" />
                        Team only
                      </span>
                    ) : null}
                  </p>
                  {about ? <p class="a-message-about">{about}</p> : null}
                  <p class="a-message-body">{message.body}</p>
                </li>
              );
            })}
          </ol>
        ) : null}
      </section>
    </>
  );
}

function Box({ label, id, button, quiet, value, onInput, onSend, busy, notice }: {
  label: string;
  id: string;
  /** The words of the button, which stay the same while the message is on its way. */
  button: string;
  /** A button with an edge and no fill, for the box that is not the first thing to reach for. */
  quiet?: boolean;
  value: string;
  onInput(value: string): void;
  onSend(): void;
  busy: boolean;
  notice: string;
}) {
  return (
    <form
      class="a-box"
      onSubmit={(event: TargetedEvent<HTMLFormElement>) => {
        event.preventDefault();
        onSend();
      }}
    >
      <div class="ui-field">
        <label for={id}>{label}</label>
        {/* One line tall, and it grows with what is typed where the browser can (field-sizing). */}
        <textarea id={id} rows={1} maxlength={MESSAGE_MAX + 80} value={value} onInput={(event) => onInput((event.currentTarget as HTMLTextAreaElement).value)} />
      </div>
      <button type="submit" class={`ui-btn ${quiet ? 'ui-btn-secondary' : 'ui-btn-primary'}`} disabled={busy}>
        {button}
      </button>
      {notice ? (
        <p class="a-notice" role="alert">
          {notice}
        </p>
      ) : null}
    </form>
  );
}

/**
 * The two boxes. A message is checked as the review page checks it before it leaves (`postable`), and what is left
 * in a box stays there when the server refuses it. The page sends it (`send`) and is told nothing of any token.
 */
export function Composer({ send }: { send(body: string, visibility: Visibility): Promise<void> }) {
  const [toClient, setToClient] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<Visibility | ''>('');
  const [notice, setNotice] = useState<{ for: Visibility; said: string } | undefined>(undefined);

  const post = async (which: Visibility, draft: string, clear: () => void): Promise<void> => {
    const check = postable(draft);
    if (!check.ok) {
      setNotice({ for: which, said: check.sentence });
      return;
    }
    setBusy(which);
    setNotice(undefined);
    try {
      await send(check.body, which);
      clear();
    } catch (error) {
      if (!signInAgain(error)) setNotice({ for: which, said: sendFailure(error) });
    } finally {
      setBusy('');
    }
  };

  return (
    <>
      <style>{COMPOSER_CSS}</style>
      <div class="a-compose" aria-label="Write">
        <Box
          label="Write to the client"
          id="a-write"
          button="Send"
          value={toClient}
          onInput={setToClient}
          onSend={() => void post('client', toClient, () => setToClient(''))}
          busy={busy !== ''}
          notice={notice?.for === 'client' ? notice.said : ''}
        />
        <Box
          label="Note for the team only"
          id="a-note"
          button="Add note"
          quiet
          value={note}
          onInput={setNote}
          onSend={() => void post('internal', note, () => setNote(''))}
          busy={busy !== ''}
          notice={notice?.for === 'internal' ? notice.said : ''}
        />
      </div>
    </>
  );
}

/** The styles of the thread. Tokens only, as everywhere. */
const THREAD_CSS = `
.a-thread{display:grid;gap:.6rem}
.a-messages{display:grid;gap:.6rem;margin:0;padding:0;list-style:none}
.a-message{display:grid;gap:.2rem;padding:.7rem .85rem;border-radius:8px;background:var(--tint)}
.a-message[data-author="client"]{background:var(--surface);border:var(--border-w) var(--border-style) var(--line)}
.a-message-who{margin:0;display:flex;flex-wrap:wrap;align-items:center;gap:.3rem .6rem;font-size:var(--text-xs);color:var(--muted)}
.a-message-who strong{color:var(--ink);font-weight:var(--weight-medium)}
.a-message-about{margin:0;font-size:var(--text-xs);font-weight:var(--weight-medium);color:var(--ink)}
.a-message-body{margin:0;color:var(--ink);white-space:pre-wrap;overflow-wrap:anywhere}
`;

/** The styles of the two boxes: a box is its field and its button on one line. */
const COMPOSER_CSS = `
.a-compose{display:grid;gap:.6rem;padding-block-start:.6rem;border-block-start:var(--border-w) var(--border-style) var(--line)}
.a-box{display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:.6rem;align-items:end}
.a-box .ui-field{grid-column:1;grid-row:1}
.a-box .ui-btn{grid-column:2;grid-row:1}
.a-box .a-notice{grid-column:1 / -1;grid-row:2}
.a-box textarea{resize:vertical;min-height:var(--tap-min);max-height:9rem;padding-block:.4rem;field-sizing:content}
@media (max-width:30rem){
.a-box{grid-template-columns:minmax(0,1fr);row-gap:.5rem}
.a-box .ui-btn{grid-column:1;grid-row:2;justify-self:end}
.a-box .a-notice{grid-row:3}
}
.a-notice{margin:0;padding:.6rem .8rem;border-inline-start:4px solid var(--error);background:var(--tint);color:var(--ink);font-size:var(--text-sm)}
`;
