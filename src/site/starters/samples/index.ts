/**
 * The sample set of photographs (issue #350): for each industry, photographs free of rights (Unsplash, whose licence
 * lets them be used freely), kept in the repository as WebP at most 1200 pixels wide and 120 KB each, named
 * "<industry>-<n>" and described in `manifest.json` beside them, each with an `alt` that says what it shows.
 *
 * A starting design names one in its examples (`SampleRef`). Nothing of the set is on the first screen: the manifest
 * and the files are each loaded here, by `import.meta.glob`, when something asks for them, and a file is asked for
 * from the server only when a design that uses it is chosen.
 */

/** One photograph of the set, as `manifest.json` records it. */
export interface SamplePhoto {
  /** "<industry>-<n>", which is the name of its file too. */
  name: string;
  /** Says what the photograph shows, for people who cannot see it. */
  alt: string;
  width: number;
  height: number;
  bytes: number;
  /** The SHA-256 of the file's bytes, as lower-case hex. */
  sha256: string;
  /** The page of the photograph on Unsplash. */
  source: string;
}

const manifests = import.meta.glob<SamplePhoto[]>('./manifest.json', { import: 'default' });

/** Every photograph of the set, in the order of the manifest. The manifest is loaded when this is first asked, and never on the first screen. */
export async function sampleSet(): Promise<readonly SamplePhoto[]> {
  const load = manifests['./manifest.json'];
  return load ? await load() : [];
}

/** The files of the set, by name. Each is loaded into the page as its address alone; the file itself is asked for only by `sampleBlob`. */
const files = import.meta.glob<string>('./*.webp', { query: '?url', import: 'default' });

/** The bytes of a photograph of the set. Asked for when a design that uses it is chosen, and never before. */
export async function sampleBlob(name: string): Promise<Blob> {
  const load = files[`./${name}.webp`];
  if (!load) throw new Error(`There is no photograph "${name}" in the sample set.`);
  const answer = await fetch(await load());
  if (!answer.ok) throw new Error(`The photograph "${name}" of the sample set could not be loaded (${answer.status}).`);
  return answer.blob();
}

/** The SHA-256 of bytes as lower-case hex, by WebCrypto's `digest`: in Node and in the owner's browser alike. */
async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Which of the photographs given are of the sample set, by their bytes: the name in the set for each id whose bytes
 * are byte for byte a photograph of it, and nothing for the others. A sample photograph is kept and sent as any
 * other, under an id of the visitor's own, so its bytes are what tells it at a download.
 */
export async function samplesIn(photos: readonly { id: string; data: Uint8Array }[]): Promise<Record<string, string>> {
  const byHash = new Map((await sampleSet()).map((one) => [one.sha256, one.name] as const));
  const found: Record<string, string> = {};
  for (const { id, data } of photos) {
    const name = byHash.get(await sha256(data));
    if (name) found[id] = name;
  }
  return found;
}
