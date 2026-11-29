import type { VNode } from 'preact';
import type { Content, ContentOf, SiteContent } from '../spec/content';
import type { Design, SectionInstance, SectionType } from '../spec/design';

export const BANDS = ['page', 'surface', 'tint', 'dark'] as const;
export type Band = (typeof BANDS)[number];

export const BEHAVIOURS = ['nav', 'reveal', 'carousel', 'form', 'action-bar', 'consent'] as const;
export type Behaviour = (typeof BEHAVIOURS)[number];

export interface PhotoShape {
  id: string;
  width: number;
  height: number;
  /** The widths a download writes for this shape, smallest first. */
  srcset: number[];
}

/** Every photo shape a layout may use. A layout names a shape and never a size of its own. */
export const PHOTO_SHAPES: Record<string, PhotoShape> = {
  'hero-tall': { id: 'hero-tall', width: 1280, height: 1600, srcset: [640, 960, 1280] },
  'hero-phone': { id: 'hero-phone', width: 960, height: 720, srcset: [640, 750, 960] },
  card: { id: 'card', width: 720, height: 540, srcset: [480, 720] },
  portrait: { id: 'portrait', width: 800, height: 1000, srcset: [480, 800] },
  avatar: { id: 'avatar', width: 160, height: 160, srcset: [160] },
  square: { id: 'square', width: 720, height: 720, srcset: [480, 720] },
  wide: { id: 'wide', width: 1920, height: 823, srcset: [960, 1440, 1920] },
};

export interface SlotShape {
  shape: string;
  /** When this shape applies, as a media query. Left out for the wide shape. */
  media?: string;
  /** The `sizes` value for this shape. */
  sizes: string;
}

export interface SlotSpec {
  /** What the layout calls the slot, for example "photo". */
  name: string;
  /** One shape, or a phone shape and a wide one. */
  shapes: SlotShape[];
}

export interface LayoutMeta {
  type: SectionType;
  layout: number;
  /** At most 40 characters, shown in the builder: "Text beside a photo". */
  name: string;
  /** One sentence, at most 90 characters. */
  description: string;
  band: Band;
  behaviours: Behaviour[];
  slots: SlotSpec[];
  /** A "few" layout shows at most 6 items and puts the rest behind "Show more". A "many" layout shows every item. */
  density: 'few' | 'many';
}

export interface RenderContext {
  mode: 'export' | 'preview';
  /**
   * The address of a link, the kit's way: relative, so the site works at a domain root and in a sub-folder.
   * A link to a section starts with "#". From the home page of a download it stays "#offers". From a legal page it becomes "../#contact".
   * In the preview every link is an in-page one that goes nowhere, because there is nowhere to go. (Task 1.15)
   */
  href: (target: string) => string;
  /** The file for a photo at a width. In a download: images/<id>-<shape>-<width>.webp. In the preview: the master copy. */
  photoSrc: (photoId: string, shapeId: string, width: number) => string;
  /** The grey placeholder for a shape. */
  placeholderSrc: (shapeId: string, width: number) => string;
  /** The starter's example wording, to mark marketing lines that still show it. */
  examples?: Content;
  /**
   * The marks of what is empty, which the builder alone gives (issue #235): the wording shown for a slot a visitor
   * left empty, each text marked, and the words of a photo slot left empty. A download is written with none, so what
   * is empty is left out of it.
   */
  marks?: Marks;
  /**
   * What a section with no wording says, by its type (issue #328), as the marks give it for the builder. A preview
   * that gives no marks, as a draft's private link, gives it here, so its quiet block says the same. A download gives none.
   */
  empty?: Marks['empty'];
}

/** What the builder gives the renderer for what is empty (issue #235). */
export interface Marks {
  /** What a photo slot left empty says, as "Photo: add yours". */
  photo: string;
  /** The wording of what is empty, by section id as the wording of a page is. */
  wording: Content;
  /**
   * What a section with no wording says, by its type (issue #328). A context that gives none draws the quiet block
   * with no words.
   */
  empty?: Readonly<Partial<Record<SectionType, string>>>;
}

export interface LayoutProps {
  /** The whole design. A layout that needs the other sections, such as a header that lists them, reads it here. */
  design: Design;
  section: SectionInstance;
  content: ContentOf<SectionType>;
  site: SiteContent;
  ctx: RenderContext;
}

export type LayoutComponent = (props: LayoutProps) => VNode | null;

export interface LayoutModule {
  default: LayoutComponent;
  meta: LayoutMeta;
  css: string;
}

export const SECTION_NAMES: Record<SectionType, string> = {
  header: 'Header',
  hero: 'Hero',
  trust: 'Trust',
  offers: 'Offers',
  about: 'About',
  process: 'How it works',
  features: 'Features',
  gallery: 'Gallery',
  pricing: 'Pricing',
  reviews: 'Reviews',
  location: 'Location',
  faq: 'FAQ',
  cta: 'Call to action',
  contact: 'Contact and booking',
  footer: 'Footer',
};

/** What a section is called in the navigation. A type left out has no link. */
export const DEFAULT_NAV_LABELS: Partial<Record<SectionType, string>> = {
  offers: 'Services',
  about: 'About',
  process: 'How it works',
  features: 'Why us',
  gallery: 'Gallery',
  pricing: 'Pricing',
  reviews: 'Reviews',
  location: 'Find us',
  faq: 'FAQ',
  contact: 'Contact',
};
