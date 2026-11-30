import { signal } from '@preact/signals';
import { photoUrl as storedPhoto } from '../../shared/api';
import type { PhotoRef } from '../../site/spec/content';
import { sampleBlob } from '../../site/starters/samples';
import type { SampleUse } from '../state/actions';
import type { DraftPhoto } from '../state/draft';
import { photoOf, type Encoder, type PreparedPhoto } from './process';

/**
 * The photos of one visit (Task 3.5). A photo the visitor adds stays in the browser until they save or send the
 * design: it is kept here, in memory, under an id nobody can guess, which is the id the wording knows it by and the
 * id it is sent under. The page reads each one from an address the browser makes for it (`photoUrl`), and the local
 * draft keeps the files (draft.ts), so they come back on the next visit.
 */

/** The most photos one design may hold, as J.1 does: the server's own number is set from its config. */
export const MAX_PHOTOS = 30;

/** Every photo of the visit, by id. */
const kept = signal<Record<string, PreparedPhoto>>({});
/** The address each photo is read from. Made once, and revoked with the photo. */
const addresses = new Map<string, string>();
let most = MAX_PHOTOS;

/** The most photos one design may hold, as the server says. A number that is none settles on 30. */
export function setMaxPhotos(count: number): void {
  most = Number.isInteger(count) && count > 0 ? Math.min(count, MAX_PHOTOS) : MAX_PHOTOS;
}

/** Every photo a wording names, wherever it stands: the logo, a hero's photo, the photos of a gallery, an item's. */
export function photosIn(root: unknown): PhotoRef[] {
  const found: PhotoRef[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(walk);
      return;
    }
    if (typeof value !== 'object' || value === null) return;
    const one = value as Record<string, unknown>;
    if (typeof one.photoId === 'string' && one.photoId !== '') found.push(one as unknown as PhotoRef);
    for (const inner of Object.values(one)) walk(inner);
  };
  walk(root);
  return found;
}

/** How many photos a wording holds. One photo named twice is one photo. */
export function photoCount(content: unknown): number {
  return new Set(photosIn(content).map((photo) => photo.photoId)).size;
}

/** Whether one more photo may be added to this wording. */
export function roomFor(content: unknown): boolean {
  return photoCount(content) < most;
}

/** Keeps a prepared photo under a new id that nobody can guess, and answers that id. */
export function keepPhoto(photo: PreparedPhoto): string {
  const id = crypto.randomUUID();
  kept.value = { ...kept.value, [id]: photo };
  return id;
}

/** Forgets a photo, and the address it was read from. */
export function dropPhoto(id: string): void {
  const url = addresses.get(id);
  if (url) URL.revokeObjectURL(url);
  addresses.delete(id);
  const { [id]: _gone, ...rest } = kept.value;
  kept.value = rest;
}

/** A photo the browser keeps, or nothing when it keeps none of that id. */
export function photo(id: string): PreparedPhoto | undefined {
  return kept.value[id];
}

/**
 * The address a photo of the visit is read from in this page, or nothing when the browser does not keep it. The
 * same address each time, so that a preview is not told a photo changed when it did not.
 */
export function photoUrl(id: string): string | undefined {
  const found = kept.value[id];
  if (!found) return undefined;
  let url = addresses.get(id);
  if (!url) {
    url = URL.createObjectURL(found.blob);
    addresses.set(id, url);
  }
  return url;
}

/**
 * The address a preview reads a photo from: the browser's own while it keeps the photo (one the visitor added and has
 * not saved), and the server's afterwards, where the builder saved it.
 */
export function addressOf(id: string): string {
  return photoUrl(id) ?? storedPhoto(id, 'master');
}

/** What the local draft keeps of the photos a wording uses: the file, with its description and its point in frame. A photo the wording no longer uses is not kept. */
export function draftPhotos(content: unknown): Record<string, DraftPhoto> {
  const out: Record<string, DraftPhoto> = {};
  for (const ref of photosIn(content)) {
    const found = kept.value[ref.photoId];
    if (found) out[ref.photoId] = { file: found.blob, alt: ref.alt, ...(ref.focus ? { focus: ref.focus } : {}) };
  }
  return out;
}

/**
 * Brings back the photos a draft kept, under the same ids: each master is read for its size and given a thumbnail,
 * and is not written again. One the browser can no longer read is left out: its place in the preview shows the
 * placeholder, as a slot with no photo does.
 */
export async function restorePhotos(saved: Record<string, DraftPhoto>, encoder?: Encoder): Promise<void> {
  const back: Record<string, PreparedPhoto> = {};
  for (const [id, { file }] of Object.entries(saved)) {
    if (kept.value[id]) continue;
    try {
      back[id] = await photoOf(file, encoder);
    } catch {
      // Not brought back, and nothing else changes.
    }
  }
  if (Object.keys(back).length > 0) kept.value = { ...kept.value, ...back };
}

/**
 * Keeps the sample photographs of a starting design (issue #350), each under the id its wording knows it by, by the
 * path of a draft's photographs: the file is loaded now, when the design is chosen, and read as a draft reads a
 * master it already wrote (`photoOf`): kept as it is, with a thumbnail. From here the preview, a save, a send, the
 * private link, the review page, the admin and the download treat each like any other photograph.
 *
 * Answers the ids that could not be kept, so that the wording stops naming them and their slots show the placeholder,
 * as a slot with no photo does. Nothing else changes.
 */
export async function keepSamples(uses: readonly SampleUse[], load: (name: string) => Promise<Blob> = sampleBlob, encoder?: Encoder): Promise<string[]> {
  const back: Record<string, PreparedPhoto> = {};
  const lost: string[] = [];
  for (const use of uses) {
    if (kept.value[use.photoId]) continue;
    try {
      back[use.photoId] = await photoOf(await load(use.sample), encoder);
    } catch {
      lost.push(use.photoId);
    }
  }
  if (Object.keys(back).length > 0) kept.value = { ...kept.value, ...back };
  return lost;
}
