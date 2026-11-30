// The content format: what the client types. This file is public API.

export type FieldKind = 'fact' | 'marketing' | 'interface';

export type Price =
  | { kind: 'fixed'; amount: string }
  | { kind: 'range'; low: string; high: string }
  | { kind: 'from'; amount: string }
  | { kind: 'quote' };

export interface PhotoRef {
  photoId: string;
  /** Says what the photo shows, for people who cannot see it. */
  alt: string;
  /** The point that stays in frame, as percentages from the left and from the top. 50 and 50 when left out. */
  focus?: { x: number; y: number };
}

/**
 * A sample photograph of the library's sample set (issue #350), as the examples of a starting design name it in a
 * photo slot, wherever the content wants a photograph: `photo`, `logo`, `photos` and `team[].photo`. It stands in the
 * examples alone: when a visitor chooses the design, the builder gives it an id of its own and keeps it as a photo the
 * visitor added, so the wording of a design always holds a `PhotoRef`.
 */
export interface SampleRef {
  /** The photograph's name in the sample set: "<industry>-<n>", for example "home-services-1". */
  sample: string;
  /** Says what the photograph shows, for people who cannot see it. */
  alt: string;
  /** The point that stays in frame, as percentages from the left and from the top. 50 and 50 when left out. */
  focus?: { x: number; y: number };
}

export interface Button {
  label: string;
  /** A section ("#contact"), a phone number, an email address or a web address. */
  target: string;
}

export interface Figure {
  value: string;
  label: string;
}

export interface SiteContent {
  businessName: string;
  tagline?: string;
  logo?: PhotoRef;
  phone?: string;
  email?: string;
  address?: { line1: string; line2?: string; city: string; region?: string; postalCode?: string };
  areas?: string[];
  hours?: { days: string; time: string }[];
  social?: { label: string; url: string }[];
}

export interface HeaderContent {
  announcement?: string;
  button?: Button;
  showPhone?: boolean;
}

export interface HeroContent {
  eyebrow?: string;
  headline: string;
  subheadline?: string;
  primaryButton: Button;
  secondaryButton?: Button;
  photo?: PhotoRef;
  facts?: Figure[];
}

export interface TrustContent {
  heading?: string;
  figures?: Figure[];
  badges?: { icon: string; text: string }[];
  logos?: PhotoRef[];
}

export interface OfferItem {
  name: string;
  description?: string;
  price?: Price;
  photo?: PhotoRef;
  tags?: string[];
  group?: string;
  highlighted?: boolean;
}

export interface OffersContent {
  heading: string;
  intro?: string;
  items: OfferItem[];
  footnote?: string;
  cta?: Button;
}

export interface AboutContent {
  heading: string;
  paragraphs: string[];
  /**
   * When each moment of the story happened: one date for each paragraph, by its number, as the client typed it
   * (`src/site/spec/date.ts` says the forms a date takes). A place left out or blank means the paragraph has no date.
   */
  dates?: string[];
  /** The name the owner signs with (about-8). Left out or blank: the layout signs with the business name. */
  ownerName?: string;
  photo?: PhotoRef;
  pullQuote?: { text: string; attribution?: string };
  figures?: Figure[];
  values?: { title: string; text: string }[];
  team?: { name: string; role: string; photo?: PhotoRef; bio?: string }[];
  badges?: string[];
}

export interface ProcessContent {
  heading: string;
  intro?: string;
  /** A step. Its photo is drawn by a layout that draws one for each step (process-10); where there is none, that layout draws the icon. */
  steps: { title: string; text: string; icon?: string; photo?: PhotoRef }[];
  cta?: Button;
}

export interface FeaturesContent {
  heading: string;
  intro?: string;
  /** An item. Its group is the name of the group it stands in, for a layout that groups the items (features-6); left out or blank, the layout makes its own groups. */
  items: { icon: string; title: string; text?: string; group?: string }[];
  cta?: Button;
}

export interface GalleryContent {
  heading?: string;
  photos: PhotoRef[];
}

export interface PricingContent {
  heading: string;
  intro?: string;
  note?: string;
  plans: { name: string; price: Price; period?: string; text?: string; features: string[]; highlighted?: boolean; cta?: Button }[];
}

export interface ReviewsContent {
  heading?: string;
  source?: { platform: string; url?: string; rating?: string };
  reviews: { quote: string; name: string; context?: string; date?: string }[];
}

/** A place of a business with several: its name, its address and its hours, each as the client typed them. A name left out or blank is nothing there. */
export interface Place {
  name?: string;
  /** The whole address on one line, as it is written on an envelope. */
  address?: string;
  hours?: { days: string; time: string }[];
  directionsUrl?: string;
}

export interface LocationContent {
  heading?: string;
  showAddress?: boolean;
  showHours?: boolean;
  areas?: string[];
  note?: string;
  directionsUrl?: string;
  /** A photo of the place, for a layout that draws one (location-10). Left out: no photograph is drawn. */
  photo?: PhotoRef;
  /** Several places in one section (location-9). Left out or empty: the section draws the address and the hours of the site. */
  places?: Place[];
}

export interface FaqContent {
  heading: string;
  items: { question: string; answer: string }[];
}

export interface CtaContent {
  heading: string;
  text?: string;
  button: Button;
  secondaryButton?: Button;
  photo?: PhotoRef;
}

export interface ContactContent {
  heading: string;
  intro?: string;
  /** Which questions the form asks. The service list comes from the first offers section on the page. */
  fields: { phone?: boolean; service?: boolean; date?: boolean; time?: boolean; partySize?: boolean; message: boolean };
  steps?: { title: string; text: string }[];
  successText?: string;
  /** The photograph behind the form (contact-7). Left out or blank: the builder marks the slot and a download carries the grey placeholder. */
  photo?: PhotoRef;
}

export interface FooterContent {
  tagline?: string;
  /** Left empty for links built from the page. */
  links?: { label: string; target: string }[];
  copyrightName?: string;
  legalLinks?: { label: string; url: string }[];
  /** The photograph of the strip (footer-9). Left out or blank: the builder marks the slot and a download carries the grey placeholder. */
  photo?: PhotoRef;
}

export interface ContentShapes {
  header: HeaderContent;
  hero: HeroContent;
  trust: TrustContent;
  offers: OffersContent;
  about: AboutContent;
  process: ProcessContent;
  features: FeaturesContent;
  gallery: GalleryContent;
  pricing: PricingContent;
  reviews: ReviewsContent;
  location: LocationContent;
  faq: FaqContent;
  cta: CtaContent;
  contact: ContactContent;
  footer: FooterContent;
}

export type SectionContent = ContentShapes[keyof ContentShapes];
export type ContentOf<T extends keyof ContentShapes> = ContentShapes[T];

export interface Content {
  site: SiteContent;
  /** Keyed by section id. */
  sections: Record<string, SectionContent>;
}
