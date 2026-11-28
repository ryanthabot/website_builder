// A status as a badge (Task 4.9): its word first, and a colour that only repeats the word, so a reader who cannot
// tell the colours apart loses nothing. A value the page does not know is shown as the server sent it, as text.

/** What each status of a design is called on a page (Appendix I). `draft` is a design that was never sent. */
export const STATUS: Record<string, string> = { draft: 'Draft', new: 'New', in_review: 'In review', changes_requested: 'Changes requested', approved: 'Approved' };
/** What each paid status is called on a page: unpaid, a deposit paid, paid in full. A human sets it by hand. */
export const PAID: Record<string, string> = { unpaid: 'Unpaid', deposit: 'Deposit paid', paid: 'Paid' };

/** `status` is the state of a design; `paid` is the status a human sets by hand. */
export function StatusBadge({ value, kind = 'status' }: { value: string; kind?: 'status' | 'paid' }) {
  const names = kind === 'paid' ? PAID : STATUS;
  const known = Object.hasOwn(names, value);
  return (
    <span class="a-badge" data-kind={kind} data-value={known ? value : 'other'}>
      <span class="a-badge-dot" aria-hidden="true" />
      {known ? names[value] : value}
    </span>
  );
}

/** The styles of a badge. Tokens only, as everywhere: each colour a role already holds on the band it is drawn on. */
export const BADGE_CSS = `
.a-badge{display:inline-flex;align-items:center;gap:.4rem;min-height:1.6rem;padding:.15rem .6rem;border:var(--border-w) var(--border-style) transparent;border-radius:var(--radius-pill,999px);background:var(--tint);color:var(--ink);font-family:var(--font-body);font-size:var(--text-xs);font-weight:var(--weight-bold);letter-spacing:.02em;line-height:var(--leading-snug);white-space:nowrap}
.a-badge-dot{flex:none;width:.45rem;height:.45rem;border-radius:50%;background:currentColor}
.a-badge[data-value="new"]{background:var(--highlight);color:var(--on-highlight)}
.a-badge[data-value="in_review"]{background:var(--tint);color:var(--ink);border-color:var(--line-strong)}
.a-badge[data-value="changes_requested"]{background:var(--surface);color:var(--ink);border-color:var(--error)}
.a-badge[data-value="changes_requested"] .a-badge-dot{background:var(--error)}
.a-badge[data-value="approved"],.a-badge[data-value="paid"]{background:var(--dark);color:var(--on-dark)}
.a-badge[data-value="deposit"]{background:var(--tint);color:var(--ink);border-color:var(--line-strong)}
.a-badge[data-value="unpaid"],.a-badge[data-value="draft"],.a-badge[data-value="other"]{background:var(--surface);color:var(--ink);border-color:var(--line-strong)}
.a-badge[data-value="draft"] .a-badge-dot,.a-badge[data-value="unpaid"] .a-badge-dot,.a-badge[data-value="other"] .a-badge-dot{background:var(--line-strong)}
.a-badge[data-value="team"]{background:var(--surface);color:var(--ink);border-color:var(--ink)}
`;
