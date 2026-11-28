import { useState } from 'preact/hooks';
import { saved, sent, step, contact } from '../state';

/**
 * The private link (Task 3.6): the address of the page that opens the visitor's design on this site, in a text box
 * with a way to copy it. The token is shown to the visitor here, as the plan says, and nowhere else in the page: not
 * in a log, not in a message, and not in the page's own address.
 */
export function PrivateLink() {
  const [copied, setCopied] = useState('');
  const token = saved.value?.token;
  const link = token ? privateLink(origin(), token) : '';
  const copy = (): void => {
    // On a page that is not secure, or where the browser refuses, the visitor can still select the link and copy it.
    navigator.clipboard?.writeText(link).then(() => setCopied('Copied.'), () => setCopied('Select the link and copy it.'));
  };
  return (
    <div class="b-link">
      <div class="ui-field">
        <label for="b-private-link">Your private link</label>
        <input id="b-private-link" readonly value={link} onFocus={(event) => event.currentTarget.select()} />
        <span class="b-field-note">Keep this link. Whoever holds it can open and change this design, and nobody can find the design without it.</span>
      </div>
      <div class="b-link-tools">
        <button type="button" class="ui-btn ui-btn-secondary" onClick={copy}>
          Copy link
        </button>
        <span role="status">{copied}</span>
      </div>
    </div>
  );
}

/** The site's own address, without a slash at the end, as `location.origin` gives it. Nothing where there is none, as in a test. */
export function origin(): string {
  return globalThis.location?.origin ?? '';
}

export function privateLink(origin_: string, token: string): string {
  return `${origin_}/d/${token}`;
}

/**
 * What the review step shows once the design is sent (Task 3.6): that it was sent, the link that opens it again,
 * and the way back to the design. The plan names this file and says no more of it.
 */
export function SavedPage() {
  const mine = contact.value;
  return (
    <div class="b-saved">
      <h2>Design sent</h2>
      <p>{mine.email.trim() ? `We have your design and will answer at ${mine.email.trim()}.` : 'We have your design.'}</p>
      <PrivateLink />
      <nav class="b-step-nav" aria-label="Steps">
        <button type="button" class="ui-btn ui-btn-secondary" onClick={goBack}>
          Back to my design
        </button>
      </nav>
    </div>
  );
}

/** The design can still be changed through the builder. The next save is a new version on the server, and it can be sent again. */
function goBack(): void {
  sent.value = false;
  step.value = 'design';
}
