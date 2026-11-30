// The download (Task 4.11): the zip of a client's site, built in the owner's browser, because the server gets ten
// milliseconds a request.
//
// `buildDownload` does what the plan lists, in order: the masters of the photos the wording uses are cut to the shapes and
// widths of Appendix E.1 and written as WebP (`renditions.ts`); the picture of a link preview is drawn (`og.ts`); the
// generator writes the files of the project; and the zip holds them under one folder, `<slug>-site/` (`shared/zip.ts`).
//
// Three rules are kept here, each with a test in tests/unit/renditions.test.ts:
// - Nothing of a photo's or of a client's text reaches a path. The folder is a slug made of the business name's letters,
//   digits and hyphens; a photo is cut only under an id the server listed for the design, of the server's own shape; any
//   other id the wording holds gets the placeholder; and the zip refuses a path that could leave its folder.
// - The owner's answer to "Statistics" is one strict shape (letters, digits, `-`, `_` and `.`, at most 64) before it is
//   written into any file, and the generator writes it as text.
// - The site's address is not known at a download, so none is invented: the generator marks it as not set.
//
// The requests a download makes are `api.ts`'s: nothing here asks another host for anything.
import { photosIn } from '../../builder/photos/store';
import { PHOTO_SHAPES, type PhotoShape } from '../../site/contract/section';
import type { Content } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import { generateProject, type GenerateInput, type HandoffData, type PhotoRendition } from '../../site/generator/project';
import { sampleSet, samplesIn } from '../../site/starters/samples';
import { resolveColourSet } from '../../site/tokens/presets';
import { CONSENT_TOOLS } from '../../site/consent/tools';
import { getTheme } from '../../site/themes';
import { FOLDER, UnsafePath, zipFolder } from '../../shared/zip';
import { readAsset, type AdminDesign } from '../api';
import type { DesignVersion } from '../../shared/api';
import { crop, type Focus } from './renditions';
import { ogImage } from './og';

/** A master of a photo, as the page fetched it from the builder's own server. */
export interface MasterPhoto {
  id: string;
  data: Uint8Array;
}

/** A statistics tool the owner chose, with the Site ID the service gave. */
export interface ToolChoice {
  id: string;
  account: string;
}

/** What `buildDownload` is given. `domain` is left empty: the address of the site is not known at a download. */
export interface DownloadInput {
  design: Design;
  content: Content;
  /** The wording the rules give as examples: a marketing line that still shows it is marked as drafted. */
  examples?: Content;
  photos: MasterPhoto[];
  slug: string;
  domain: string;
  timeZone?: string;
  handoff: HandoffData;
  tools?: ToolChoice[];
}

/**
 * What a browser does for the download. A test in Node gives stand-ins for the two that need a canvas, and reads the
 * files from the disk.
 */
export interface Place {
  cut(bytes: Uint8Array, shape: PhotoShape, focus: Focus | undefined, width: number): Promise<Uint8Array>;
  picture(businessName: string, tagline: string, roles: Record<string, string>): Promise<Uint8Array>;
  read(path: string): Promise<Uint8Array>;
}

/** The browser's own: the canvas, and the builder's own server. */
const browser: Place = { cut: crop, picture: ogImage, read: readAsset };

/** What is thrown when a download cannot be built as it was asked. The page puts it into its own words by `code`. */
export class DownloadRefused extends UnsafePath {
  constructor(
    public readonly code: 'slug' | 'site-id' | 'unknown-tool' | 'path',
    message: string,
  ) {
    super(message);
    this.name = 'DownloadRefused';
  }
}

/** An id of a photo as the server holds it: the shape the server writes into a key and a path. */
export const PHOTO_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The one shape a Site ID may have: letters, digits, a hyphen, an underscore or a dot, at most 64 of them, and nothing
 * else. The dot is for Plausible, whose ID is the site's domain (the review of PR #252). The generator writes the ID as
 * escaped text in an attribute of its own, so a dot adds nothing to escape. An id of a photo (`PHOTO_ID`) keeps the
 * server's own shape, which has no dot: it is written into a key and a path.
 */
export const SITE_ID = /^[A-Za-z0-9_.-]{1,64}$/;
/** Said to the owner, of a Site ID of another shape. What they typed is never repeated. */
export const SITE_ID_RULE = 'Use letters, digits, a hyphen, an underscore or a dot, and at most 64 characters.';

/** Why a Site ID cannot be written into a site, or nothing when it can. */
export function siteIdProblem(value: unknown): string {
  return typeof value === 'string' && SITE_ID.test(value) ? '' : `That is not a Site ID we can write into a website. ${SITE_ID_RULE}`;
}

/** The tools of a download: none by default. A tool that is not on the list, or a Site ID of another shape, stops the build. */
export function toolsOf(tools: ToolChoice[] | undefined): ToolChoice[] {
  return (tools ?? []).map((tool) => {
    if (typeof tool?.id !== 'string' || !Object.hasOwn(CONSENT_TOOLS, tool.id)) throw new DownloadRefused('unknown-tool', 'A statistics tool was chosen that is not on the list.');
    const problem = siteIdProblem(tool.account);
    if (problem) throw new DownloadRefused('site-id', problem);
    return { id: tool.id, account: tool.account as string };
  });
}

/** The slug of a download, from the business name: lower-case letters, digits and hyphens, at most 63. A word of the tool when the name holds none of those. */
export function slugOf(name: string): string {
  const slug = name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 63)
    .replace(/-+$/g, '');
  return FOLDER.test(slug) ? slug : 'website';
}

const day = (date: Date): string => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** The name of the file the owner is given: `<slug>-website-<date>.zip`, the date on the owner's own calendar. */
export function downloadFileName(slug: string, date: Date): string {
  if (!FOLDER.test(slug)) throw new DownloadRefused('slug', `"${slug}" is not a name the folder of a site can have.`);
  return `${slug}-website-${day(date)}.zip`;
}

/** The ids of the masters a version needs: the ones the server holds for the design, that this version's wording names. */
export function neededMasters(state: AdminDesign, content: Content): string[] {
  const used = new Set(photosIn(content).map((ref) => ref.photoId));
  return [...new Set(state.photos.filter((row) => row.kind === 'master' && PHOTO_ID.test(row.id) && used.has(row.id)).map((row) => row.id))];
}

const typed = (value: unknown): string | undefined => (typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined);

/**
 * What the guide for the agent is given (G.5): the version, when the client approved it, how to reach them, and the
 * conversation as the client sees it. A note of the team is the panel's alone, and whatever else the server holds about
 * the contact stays there.
 */
export function handoffOf(state: AdminDesign, version: DesignVersion, libraryVersion: string): HandoffData {
  const contact = state.contact ?? {};
  return {
    libraryVersion,
    createdAt: version.createdAt,
    version: version.number,
    approvedAt: state.design.approvedVersion === version.number ? state.design.approvedAt : null,
    contact: {
      name: typed(contact.name) ?? '',
      email: typed(contact.email) ?? '',
      ...(typed(contact.phone) ? { phone: typed(contact.phone) } : {}),
      ...(typed(contact.businessName) ? { businessName: typed(contact.businessName) } : {}),
      ...(typed(contact.town) ? { town: typed(contact.town) } : {}),
      ...(typed(contact.about) ? { about: typed(contact.about) } : {}),
    },
    conversation: state.messages.filter((message) => message.visibility === 'client').map((message) => ({ author: message.authorRole, body: message.body, createdAt: message.createdAt })),
  };
}

/**
 * Builds the zip of a site: one folder, `<slug>-site/`, with the files of the project (G.1).
 *
 * The masters are cut only where the design uses them. The project is written once with every cut claimed and empty:
 * the page asks for the shapes and widths it needs, and the files of that first writing name them. Then each of those is
 * cut, the picture is drawn, and the project is written again with the real bytes.
 */
export async function buildDownload(input: DownloadInput, place: Place = browser): Promise<Uint8Array> {
  const { design, content, examples, photos, slug, domain, timeZone, handoff } = input;
  const tools = toolsOf(input.tools);
  if (!FOLDER.test(slug)) throw new DownloadRefused('slug', `"${slug}" is not a name the folder of a site can have.`);
  const theme = getTheme(design.theme);
  if (!theme) throw new Error(`"${design.theme}" is not a theme of this library.`);

  // Only a photo the server listed, of the server's own shape, that the wording names, is cut. Where the visitor dragged it is read once.
  const named = photosIn(content);
  const used = new Set(named.map((ref) => ref.photoId));
  const focus = new Map<string, Focus | undefined>();
  for (const ref of named) if (!focus.has(ref.photoId)) focus.set(ref.photoId, ref.focus);
  const masters = new Map<string, Uint8Array>();
  for (const photo of photos) if (PHOTO_ID.test(photo.id) && used.has(photo.id) && !masters.has(photo.id)) masters.set(photo.id, photo.data);

  // A photograph of the library's sample set (issue #350) is sent and kept as any other, under an id of the visitor's own,
  // so its bytes tell it here. It is a photograph of the design: HANDOFF.md names it, under one line, and the check does not.
  const ofTheSet = await samplesIn(photos.filter((photo) => masters.has(photo.id)));
  const alts = new Map((await sampleSet()).map((one) => [one.name, one.alt] as const));
  const samples = Object.entries(ofTheSet).map(([photoId, name]) => ({ photoId, name, alt: alts.get(name) ?? '' }));

  const given: Omit<GenerateInput, 'renditions' | 'ogImage'> = { design, content, examples, slug, domain, timeZone, handoff, tools, samples, assets: { read: place.read } };
  const claimed: PhotoRendition[] = [...masters.keys()].flatMap((photoId) =>
    Object.values(PHOTO_SHAPES).flatMap((shape) => shape.srcset.map((width) => ({ photoId, shapeId: shape.id, width, data: new Uint8Array(0) }))),
  );
  const written = new Set((await generateProject({ ...given, renditions: claimed })).map((file) => file.path));
  const renditions: PhotoRendition[] = [];
  // One after another: each cut gives the page back its time between them.
  for (const one of claimed) {
    if (!written.has(`public/images/${one.photoId}-${one.shapeId}-${one.width}.webp`)) continue;
    renditions.push({ ...one, data: await place.cut(masters.get(one.photoId)!, PHOTO_SHAPES[one.shapeId]!, focus.get(one.photoId), one.width) });
  }
  const { roles } = resolveColourSet(design.colours, theme.base);
  const site = content.site;
  const picture = await place.picture(site.businessName, typed(site.tagline) ?? '', roles);
  const files = await generateProject({ ...given, renditions, ogImage: picture });
  return zipFolder(files, `${slug}-site`);
}
