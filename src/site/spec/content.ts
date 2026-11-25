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
  steps: { title: string; text: string; icon?: string }[];
  cta?: Button;
}

export interface FeaturesContent {
  heading: string;
  intro?: string;
  items: { icon: string; title: string; text?: string }[];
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

export interface LocationContent {
  heading?: string;
  showAddress?: boolean;
  showHours?: boolean;
  areas?: string[];
  note?: string;
  directionsUrl?: string;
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
}

export interface FooterContent {
  tagline?: string;
  /** Left empty for links built from the page. */
  links?: { label: string; target: string }[];
  copyrightName?: string;
  legalLinks?: { label: string; url: string }[];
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
