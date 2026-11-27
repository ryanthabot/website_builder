/** One placeholder photo, as scripts/make-placeholders.mjs records it. */
export interface Placeholder {
  shape: string;
  width: number;
  height: number;
  /** The file's name under public/placeholders/. */
  file: string;
  /** The SHA-256 of the file's bytes, as lower-case hex. */
  sha256: string;
}

const sources = import.meta.glob('./placeholders.json', { eager: true, import: 'default' }) as Record<string, Placeholder[]>;

/** Every placeholder photo the library ships, by the file name it has under public/placeholders/. */
export const PLACEHOLDERS: readonly Placeholder[] = sources['./placeholders.json'] ?? [];

/** The name a placeholder takes in a client site: "placeholder-<shape>-<width>.webp" (G.1). */
export const placeholderName = (shapeId: string, width: number): string => `placeholder-${shapeId}-${width}.webp`;

/** The SHA-256 of bytes as lower-case hex, by WebCrypto's `digest`: in Node and in the owner's browser alike. */
async function sha256(bytes: Uint8Array): Promise<string> {
  // A copy of the bytes, which `digest` takes as a view over a plain buffer.
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes)));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** Whether bytes are byte for byte one of the grey placeholder photos. */
export async function isPlaceholder(bytes: Uint8Array): Promise<boolean> {
  const digest = await sha256(bytes);
  return PLACEHOLDERS.some((one) => one.sha256 === digest);
}
