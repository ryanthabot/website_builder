import { createContext, h, type ComponentChildren, type HTMLAttributes } from 'preact';
import { useContext } from 'preact/hooks';
import { DEFAULT_NAV_LABELS, PHOTO_SHAPES, type LayoutMeta, type PhotoShape, type RenderContext, type SlotSpec } from '../contract/section';
import { ICON_NAMES } from '../icons';
import type { Content, PhotoRef } from '../spec/content';
import { isBlank, type SectionInstance } from '../spec/design';

/** The band a section ended up with, after the rhythm rule. */
export const BandContext = createContext<string | undefined>(undefined);

function lookup(source: unknown, path: string): unknown {
  let value: unknown = source;
  for (const key of path.split('.')) {
    if (typeof value !== 'object' || value === null) return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}

/** The example for a field: the starter's wording at the same place. */
function exampleAt(examples: Content, sectionId: string, path: string): unknown {
  const root = sectionId === 'site' ? examples.site : examples.sections[sectionId];
  return lookup(root, path);
}

/** Marks a marketing line that still shows its example. Facts and interface text never match. */
export function isSample(ctx: RenderContext, sectionId: string, path: string, value: unknown): Record<string, string> {
  const example = ctx.examples ? exampleAt(ctx.examples, sectionId, path) : undefined;
  return typeof value === 'string' && value !== '' && value === example ? { 'data-sample': '' } : {};
}

/**
 * Whether an optional text is drawn: `undefined` when `isBlank` says the text is blank, and the text as it was typed
 * otherwise. A blank text is empty, only spaces, or made only of characters a reader cannot see. `isBlank` is the one
 * rule the validators hold a text to (B.3): an optional text that is blank passes them, and counts as missing. So a
 * part that asked only whether the text was there drew a paragraph with no words a reader can see, with the margins
 * of its class (issue #67). Nothing here trims a text: one with words is drawn as it was typed.
 */
export function shown(text: string | undefined): string | undefined {
  return text !== undefined && !isBlank(text) ? text : undefined;
}

/** What a layout may give `Section` for the root: any attribute but the ones `Section` sets itself. */
type RootAttributes = Omit<HTMLAttributes<HTMLElement>, 'id' | 'class' | 'children'>;

/**
 * The root of a layout. When an interaction looks for a mark on the root, such as the `data-nav` of a header,
 * the layout gives it here and `Section` puts it on the root. The layout never writes the root tag itself.
 */
export function Section({ section, meta, children, ...root }: {
  section: SectionInstance;
  meta: LayoutMeta;
  children?: ComponentChildren;
} & RootAttributes) {
  const band = useContext(BandContext) ?? meta.band;
  const tag = section.type === 'header' ? 'header' : section.type === 'footer' ? 'footer' : 'section';
  const labelled = tag === 'section' ? { 'aria-labelledby': `${section.id}-heading` } : {};
  // What `Section` sets comes first: the contract test of Task 1.9 reads the root from its start. What the layout
  // gives comes after it. The type above leaves a layout no way to give an id or a class, so the root keeps its own.
  const props = {
    id: section.id,
    class: `s-${section.type}-${section.layout} ui-band-${band}`,
    'data-band': band,
    'data-section': section.type,
    ...labelled,
    ...root,
  };
  return h(tag as 'section', props, children);
}

export function Container({ children, class: extra }: { children?: ComponentChildren; class?: string }) {
  return <div class={extra ? `ui-container ${extra}` : 'ui-container'}>{children}</div>;
}

export function SectionHeading({ id, section, ctx, eyebrow, heading, intro }: {
  id: string;
  section: SectionInstance;
  ctx: RenderContext;
  eyebrow?: string;
  heading: string;
  intro?: string;
}) {
  const eyebrowShown = shown(eyebrow);
  const introShown = shown(intro);
  return (
    <div class="ui-section-heading">
      {eyebrowShown ? <p class="ui-eyebrow" {...isSample(ctx, section.id, 'eyebrow', eyebrowShown)}>{eyebrowShown}</p> : null}
      <h2 id={`${id}-heading`} class="ui-heading" {...isSample(ctx, section.id, 'heading', heading)}>{heading}</h2>
      {introShown ? <p class="ui-intro" {...isSample(ctx, section.id, 'intro', introShown)}>{introShown}</p> : null}
    </div>
  );
}

export function Button({ variant = 'primary', href, type = 'button', class: extra, children }: {
  variant?: 'primary' | 'secondary' | 'ghost';
  href?: string;
  type?: 'button' | 'submit';
  class?: string;
  children?: ComponentChildren;
}) {
  const class_ = `ui-btn ui-btn-${variant}${extra ? ` ${extra}` : ''}`;
  return href ? (
    <a class={class_} href={href}>{children}</a>
  ) : (
    <button class={class_} type={type}>{children}</button>
  );
}

export function Card({ children, class: extra, hover = false }: { children?: ComponentChildren; class?: string; hover?: boolean }) {
  return <div class={`ui-card${hover ? ' ui-card-hover' : ''}${extra ? ` ${extra}` : ''}`}>{children}</div>;
}

/**
 * What the three parts take beside their text: the mark that `isSample` gives a marketing line (E.4), and anything
 * else an element takes. It goes on the element that holds the text. A class is added to the part's own. No ref is
 * taken: it is typed for one kind of element, and the part decides the element.
 */
type MarkedProps = { class?: string } & Omit<HTMLAttributes<HTMLElement>, 'class' | 'children' | 'ref'>;

export function Eyebrow({ children, class: extra, ...attributes }: { children?: ComponentChildren } & MarkedProps) {
  return <p class={extra ? `ui-eyebrow ${extra}` : 'ui-eyebrow'} {...attributes}>{children}</p>;
}

export function Chip({ children, class: extra, ...attributes }: { children?: ComponentChildren } & MarkedProps) {
  return <span class={extra ? `ui-chip ${extra}` : 'ui-chip'} {...attributes}>{children}</span>;
}

/**
 * A figure with its label. The label is a marketing line (B.2) and the figure is a fact, so what the layout gives
 * beside the two goes on the element that holds the label and nowhere else: facts are never marked.
 */
export function Figure({ value, label, class: extra, ...attributes }: { value: string; label: string } & MarkedProps) {
  return (
    <div class="ui-figure">
      <span class="ui-figure-value">{value}</span>
      <span class={extra ? `ui-figure-label ${extra}` : 'ui-figure-label'} {...attributes}>{label}</span>
    </div>
  );
}

/**
 * An icon of the library, pointing at the symbol the page holds for it. The set a page carries is read from what is drawn
 * here, so the part names none but an icon the library holds: a name it does not hold would point at no symbol, and the card
 * that draws it would stand with nothing where the icon is (issue #299). Where the client chose the icon, a name the library
 * does not hold stands as the tick, as each such layout does where the client chose none. A name with spaces around it is the
 * icon it names. tests/unit/icon-symbol-on-its-page.test.ts reads it in Chromium.
 */
export function Icon({ name, class: extra }: { name: string; class?: string }) {
  const wanted = name.trim();
  const held = ICON_NAMES.includes(wanted) ? wanted : 'check';
  return (
    <svg class={`ui-icon${extra ? ` ${extra}` : ''}`} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={`#i-${held}`} />
    </svg>
  );
}

/** The address of a file of a photo, or of the placeholder for its shape. */
function fileOf(ctx: RenderContext, photo: PhotoRef | undefined, shapeId: string): (width: number) => string {
  return (width) => (photo ? ctx.photoSrc(photo.photoId, shapeId, width) : ctx.placeholderSrc(shapeId, width));
}

/** The files of a shape as `srcset` candidates, smallest first: "…-480.webp 480w, …-720.webp 720w". */
function candidates(file: (width: number) => string, shape: PhotoShape): string {
  return shape.srcset.map((w) => `${file(w)} ${w}w`).join(', ');
}

function imageProps(ctx: RenderContext, photo: PhotoRef | undefined, shapeId: string, sizes: string | undefined) {
  const shape = PHOTO_SHAPES[shapeId]!;
  const file = fileOf(ctx, photo, shapeId);
  return {
    src: file(shape.srcset.at(-1)!),
    // A placeholder needs no candidates on an <img> on its own: one file is enough.
    srcset: photo ? candidates(file, shape) : undefined,
    sizes,
    width: shape.width,
    height: shape.height,
    alt: photo ? photo.alt : '',
    loading: 'lazy' as const,
    decoding: 'async' as const,
    style: photo?.focus ? { objectPosition: `${photo.focus.x}% ${photo.focus.y}%` } : undefined,
  };
}

/**
 * What the `<source>` of a photo at two shapes says: the files, and when, and nothing else. A `<source>` inside a
 * `<picture>` takes no `src`: the HTML standard forbids it there. It must name its files in `srcset`, because a
 * browser skips a `<source>` that names none. `style` does nothing on it, and neither do the description and how the
 * image loads: those belong to the `<img>` alone, and an `<img>` without `alt` breaks the kit's baseline of a
 * description on every image.
 *
 * Without a photo the placeholder of the narrow shape is named the same way, at every width the shape has. So a
 * phone draws the placeholder of the phone shape, and not the one of the wide shape that the `<img>` names.
 */
function sourceProps(ctx: RenderContext, photo: PhotoRef | undefined, shapeId: string, sizes: string) {
  const shape = PHOTO_SHAPES[shapeId]!;
  return { srcset: candidates(fileOf(ctx, photo, shapeId), shape), sizes, width: shape.width, height: shape.height };
}

/** A photo at one shape, or at two shapes when `slot` gives a phone shape and a wider one. */
export function Photo({ ctx, photo, shape, slot, sizes, class: extra }: {
  ctx: RenderContext;
  photo?: PhotoRef;
  shape?: string;
  slot?: SlotSpec;
  sizes?: string;
  class?: string;
}) {
  const class_ = `ui-photo${extra ? ` ${extra}` : ''}`;
  if (slot && slot.shapes.length > 1) {
    const [narrow, wide] = slot.shapes as [{ shape: string; media?: string; sizes: string }, { shape: string; sizes: string }];
    return (
      <picture class={class_}>
        <source media={narrow.media} {...sourceProps(ctx, photo, narrow.shape, narrow.sizes)} />
        <img {...imageProps(ctx, photo, wide.shape, wide.sizes)} />
      </picture>
    );
  }
  return <img class={class_} {...imageProps(ctx, photo, shape ?? slot?.shapes[0]!.shape ?? 'card', sizes ?? slot?.shapes[0]?.sizes)} />;
}

export function Field({ id, label, type = 'text', name, hint, required, error, maxlength, value }: {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'date' | 'time' | 'number';
  name: string;
  hint?: string;
  required?: boolean;
  error?: string;
  maxlength?: number;
  value?: string;
}) {
  return (
    <div class={`ui-field${error ? ' ui-field-error' : ''}`}>
      <label for={id}>{label}</label>
      {/* Preact's types describe an input one type at a time. The other attributes are the same for all six, so "text" stands for them. */}
      <input id={id} name={name} type={type as 'text'} placeholder={hint} required={required} maxLength={maxlength} value={value}
        aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-error` : undefined} />
      {error ? <p class="ui-field-message" id={`${id}-error`}>{error}</p> : null}
    </div>
  );
}

/**
 * What a section is called in the navigation: its own label, or the default name of its type when the label is blank:
 * empty, only spaces, or made only of characters a reader cannot see. `isBlank` decides, the same rule that
 * `validateDesign` holds a label to. Both lines of `NavLinks` ask this one question, so a section is listed exactly
 * when it has a name.
 */
function navLabelOf(section: SectionInstance): string | undefined {
  const own = section.navLabel;
  return own !== undefined && !isBlank(own) ? own : DEFAULT_NAV_LABELS[section.type];
}

/**
 * Links for every section that has a name in the navigation. Each address comes from the context, because the same
 * part is written for the home page of a download and for a legal page, where the link is "../#section".
 */
export function NavLinks({ design, ctx, class: extra }: { design: SectionInstance[]; ctx: RenderContext; class?: string }) {
  const links = design.filter((section) => navLabelOf(section));
  return (
    <ul class={`ui-nav${extra ? ` ${extra}` : ''}`}>
      {links.map((section) => (
        <li key={section.id}>
          <a href={ctx.href('#' + section.id)}>{navLabelOf(section)}</a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The legal links of a footer (Task 1.15): what the client typed, then the four legal pages of the site, which
 * `appendLegalLinks` appends to the footer's content, each page at the address `ctx.href` gives, so from a legal page
 * it is "../privacy/". A list of its own, beside the footer's own links or its sections. Only a footer uses it: a
 * header's menu lists the sections and nothing else.
 */
export function LegalLinks({ links, class: extra }: { links: { label: string; url: string }[]; class?: string }) {
  return (
    <ul class={`ui-nav${extra ? ` ${extra}` : ''}`}>
      {links.map((link, index) => (
        <li key={index}>
          <a href={link.url}>{link.label}</a>
        </li>
      ))}
    </ul>
  );
}
