// The tab "Photos" of one design (Task 4.10): every photo the client added, with its description, and the way to
// look at one at a readable size. The owner looks at each one before a download, so the page counts the ones not
// opened yet: for the visit to the page, since no route of J.2 stores it (plan.md, Task 4.10).
//
// A photo is read from the public route of J.1, by an id nobody can guess. A description is whatever the client
// typed, drawn as text.
import { useEffect, useRef, useState } from 'preact/hooks';
import { photoUrl } from '../shared/api';
import { photosIn } from '../builder/photos/store';
import type { AdminDesign } from './api';

/** One photo of the design: both the sizes the server holds, and the description the current version gives it. */
export interface Photo {
  id: string;
  master: string;
  /** The address of the thumbnail, or null when the server holds only the master. */
  thumb: string | null;
  width: number;
  height: number;
  alt: string;
}

/**
 * Every photo, one for each id: the server lists a master and a thumb as two rows (J.2). The description is the one
 * the wording of the version that is current gives the photo.
 */
export function photosOf(state: AdminDesign): Photo[] {
  const described = new Map<string, string>();
  for (const ref of photosIn(state.current.content)) if (!described.has(ref.photoId)) described.set(ref.photoId, ref.alt);
  const out = new Map<string, Photo>();
  for (const row of state.photos) {
    const one: Photo = out.get(row.id) ?? { id: row.id, master: photoUrl(row.id, 'master'), thumb: null, width: 0, height: 0, alt: described.get(row.id) ?? '' };
    if (row.kind === 'thumb') one.thumb = photoUrl(row.id, 'thumb');
    else {
      one.width = row.width;
      one.height = row.height;
    }
    out.set(row.id, one);
  }
  return [...out.values()];
}

/** "1 photo not opened yet", "0 photos not opened yet". */
export const notOpenedLine = (count: number): string => `${count} ${count === 1 ? 'photo' : 'photos'} not opened yet`;

export function PhotosPanel({ photos, opened, onOpen }: {
  photos: Photo[];
  /** The ids opened on this visit. */
  opened: string[];
  onOpen(id: string): void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shown, setShown] = useState<Photo | undefined>(undefined);
  // The dialog opens once the photo is in it: a dialog is shown after it is drawn, never while it is drawn.
  useEffect(() => {
    if (shown) dialog.current?.showModal();
  }, [shown]);
  const left = photos.filter((one) => !opened.includes(one.id)).length;
  return (
    <>
      <style>{PHOTOS_CSS}</style>
      <div class="a-photos-panel">
        {photos.length === 0 ? <p class="a-lede">The client added no photo.</p> : null}
        {photos.length > 0 ? (
          <ul class="a-photos">
            {photos.map((photo) => (
              <li class="a-photo" key={photo.id} data-opened={opened.includes(photo.id) ? 'true' : undefined}>
                <img src={photo.thumb ?? photo.master} alt="" loading="lazy" />
                <p class="a-photo-alt">{photo.alt || 'No description yet.'}</p>
                <button
                  type="button"
                  class="ui-btn ui-btn-secondary"
                  onClick={() => {
                    onOpen(photo.id);
                    setShown(photo);
                  }}
                >
                  Open photo
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        <p class="a-photos-count" role="status">
          {notOpenedLine(left)}
        </p>
        <dialog class="a-lightbox" ref={dialog} aria-label="A photo of this design" onClose={() => setShown(undefined)}>
          {shown ? (
            <>
              <img src={shown.master} alt={shown.alt} />
              <div class="a-lightbox-bar">
                <p>{shown.alt || 'No description yet.'}</p>
                <form method="dialog">
                  <button type="button" class="ui-btn ui-btn-secondary">
                    Close
                  </button>
                </form>
              </div>
            </>
          ) : null}
        </dialog>
      </div>
    </>
  );
}

/** The styles of the photos. Tokens only, as everywhere. */
const PHOTOS_CSS = `
.a-photos-panel{display:grid;gap:.6rem}
.a-photos{display:grid;grid-template-columns:repeat(auto-fill,minmax(8.5rem,1fr));gap:.6rem;margin:0;padding:0;list-style:none}
.a-photo{display:grid;align-content:start;gap:.35rem;padding:.5rem;border:var(--border-w) var(--border-style) var(--line);border-radius:8px;background:var(--surface)}
.a-photo[data-opened="true"]{border-color:var(--line-strong)}
.a-photo img{width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:4px;background:var(--tint)}
.a-photo-alt{margin:0;font-size:var(--text-sm);color:var(--ink);overflow-wrap:anywhere;min-height:2.6em}
.a-photos-count{margin:0;font-size:var(--text-sm);font-weight:var(--weight-medium);color:var(--ink)}
.a-lightbox{width:min(48rem,calc(100vw - 2rem));max-height:calc(100dvh - 2rem);margin:auto;padding:0;border:0;border-radius:8px;background:var(--surface);color:var(--ink);box-shadow:var(--shadow-md)}
.a-lightbox::backdrop{background:var(--scrim)}
.a-lightbox img{display:block;width:100%;height:auto;max-height:calc(100dvh - 9rem);margin-inline:auto;min-height:6rem;object-fit:contain;background:var(--tint)}
.a-lightbox-bar{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .8rem;padding:.5rem .85rem}
.a-lightbox-bar p{margin:0;margin-inline-end:auto;overflow-wrap:anywhere}
`;
