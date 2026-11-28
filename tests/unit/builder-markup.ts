/**
 * A small reader for the markup the builder's components render, so a test in Node can ask of it what a Playwright
 * spec asks of the page: which elements have a role, how each is named, and which control a label names.
 * It reads what preact-render-to-string writes: every attribute in double quotes, every special character of a text
 * or of a value as an entity.
 */

export interface Markup {
  name: string;
  attrs: Record<string, string>;
  children: Markup[];
  /** The text nodes, as they were written, entities and all. Empty for an element that holds none. */
  text: string;
}

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const TOKEN = /<!--[\s\S]*?-->|<\/([a-z0-9-]+)>|<([a-z0-9-]+)((?:\s+[^\s<>=]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;

/** A start tag's attributes: one with a value, or one written with no value. */
function attributes(source: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const match of source.matchAll(/\s+([^\s<>=/]+)(?:="([^"]*)")?/g)) attrs[match[1]!] = match[2] ?? '';
  return attrs;
}

/** The five entities preact-render-to-string writes, read back. */
export const decode = (value: string): string =>
  value.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&');

/** The markup of one root element. */
export function parse(html: string): Markup {
  const root: Markup = { name: '#root', attrs: {}, children: [], text: '' };
  const stack: Markup[] = [root];
  for (const match of html.matchAll(TOKEN)) {
    const top = stack.at(-1)!;
    const [, close, open, source, selfClosing, text] = match;
    if (close) {
      if (stack.length > 1) stack.pop();
    } else if (open) {
      const element: Markup = { name: open, attrs: attributes(source ?? ''), children: [], text: '' };
      top.children.push(element);
      if (!VOID.has(open) && !selfClosing) stack.push(element);
    } else if (text) {
      top.text += text;
    }
  }
  return root;
}

/** Every element in document order, the root left out, that passes `test`. */
export function all(node: Markup, test: (one: Markup) => boolean = () => true): Markup[] {
  const found: Markup[] = [];
  const walk = (at: Markup): void => {
    for (const child of at.children) {
      if (test(child)) found.push(child);
      walk(child);
    }
  };
  walk(node);
  return found;
}

/** The role a reader of the page is given: the one the element says, or the one its tag implies. */
export function roleOf(node: Markup): string | undefined {
  if (node.attrs.role) return node.attrs.role;
  if (node.name === 'button') return 'button';
  if (node.name === 'fieldset') return 'group';
  if (node.name === 'input') {
    const type = node.attrs.type ?? 'text';
    return type === 'radio' || type === 'checkbox' ? type : 'textbox';
  }
  if (node.name === 'select') return 'combobox';
  if (node.name === 'textarea') return 'textbox';
  return undefined;
}

/** The text of an element and of everything in it, with its entities read. */
export function text(node: Markup): string {
  return decode(node.text) + node.children.map((child) => (VOID.has(child.name) ? '' : text(child))).join('');
}

/**
 * What a reader of the page calls the element: its own label; the legend of a group; for a control, the text of the
 * `<label>` that points at it or holds it (so give the root for that); or else its text.
 */
export function named(node: Markup, root?: Markup): string {
  if (node.attrs['aria-label'] !== undefined) return node.attrs['aria-label'];
  if (node.name === 'fieldset') {
    const legend = all(node, (one) => one.name === 'legend')[0];
    return legend ? text(legend).trim() : '';
  }
  if (root && ['input', 'select', 'textarea'].includes(node.name)) {
    const labels = all(root, (one) => one.name === 'label' && (pointsAt(one, node) || holds(one, node)));
    if (labels.length > 0) return labels.map((one) => text(one)).join(' ').trim();
  }
  return text(node).trim();
}

/** Whether a `<label>` names a control: it points at it by `for`, or it holds it. A label and a control with no `for` and no `id` do not point at each other. */
const pointsAt = (label: Markup, control: Markup): boolean => label.attrs.for !== undefined && label.attrs.for === control.attrs.id;
const holds = (label: Markup, control: Markup): boolean => all(label, (child) => child === control).length > 0;

/** Every element with a role, as Playwright's `getByRole` finds them. An element that is hidden is left out. */
export function roles(root: Markup, role: string): Markup[] {
  return all(root, (one) => roleOf(one) === role && !('hidden' in one.attrs));
}

/**
 * The elements a label names, as Playwright's `getByLabel` finds them: any element with a label of its own (`aria-label`),
 * and a control by the text of the `<label>` that points at it or holds it. A text is looked for in whole when `exact`,
 * and as a part otherwise, without regard to case. So a name with "question" in it is found for "Question".
 */
export function labelled(root: Markup, label: string, exact = false): Markup[] {
  const labels = all(root, (one) => one.name === 'label');
  const wanted = label.trim().toLowerCase();
  const matches = (one: string): boolean => (exact ? one.trim().toLowerCase() === wanted : one.toLowerCase().includes(wanted));
  const control = (one: Markup): boolean => ['input', 'select', 'textarea'].includes(one.name);
  return all(root, (one) => !('hidden' in one.attrs) && (control(one) || one.attrs['aria-label'] !== undefined)).filter((one) => {
    if (one.attrs['aria-label'] !== undefined) return matches(one.attrs['aria-label']);
    return labels.filter((other) => pointsAt(other, one) || holds(other, one)).some((other) => matches(text(other)));
  });
}
