// The zip of a download (Task 4.11). It is written in the owner's browser, with `fflate`, as one folder.
//
// Every entry is `<folder>/<path>`. The folder is a slug (letters, digits and hyphens, as a Worker's name is: G.2), and a
// path comes from the generated project alone. A path that could leave the folder is refused before anything is
// written: one that is absolute, holds a backslash or a NUL, or a segment that is empty, `.` or `..`. So nothing of a
// photo's or of a client's text reaches a name in the zip, whatever the wording holds.
import { zipSync } from 'fflate';

/** A file of the project, as the generator gives it. */
export interface ZipEntry {
  path: string;
  data: string | Uint8Array;
}

/** The name of a folder of a download: the slug of the site. The same shape as the name of a Worker in G.2. */
export const FOLDER = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Whether a path stays inside the folder it is written under. */
export function safePath(path: string): boolean {
  if (path === '' || path.length > 500) return false;
  if (path.startsWith('/') || path.includes('\\') || path.includes('\0')) return false;
  // A drive of Windows, as `C:`.
  if (/^[A-Za-z]:/.test(path)) return false;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

/**
 * What is thrown when a file cannot go where it was asked to. The page puts it into its own words.
 */
export class UnsafePath extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UnsafePath';
  }
}

/** Every file under one folder, as the bytes of a zip. */
export function zipFolder(files: readonly ZipEntry[], folder: string): Uint8Array {
  if (!FOLDER.test(folder)) throw new UnsafePath(`"${folder}" is not a name the folder of a download can have.`);
  const entries: Record<string, Uint8Array> = {};
  for (const file of files) {
    if (!safePath(file.path)) throw new UnsafePath(`A file of the project cannot go where it was asked: "${file.path}".`);
    const name = `${folder}/${file.path}`;
    if (name in entries) throw new UnsafePath(`Two files of the project have the same path: "${file.path}".`);
    entries[name] = typeof file.data === 'string' ? new TextEncoder().encode(file.data) : file.data;
  }
  return zipSync(entries, { level: 6 });
}
