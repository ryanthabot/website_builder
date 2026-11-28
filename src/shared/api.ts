import type { Content } from '../site/spec/content';
import type { Design } from '../site/spec/design';

/** What `GET /api/config` answers (J.1). */
export interface ApiConfig {
  libraryVersion: string;
  turnstileSiteKey: string;
  maxPhotos: number;
}

/** The body of `POST /api/designs` (J.1). `starterId` and `industry` are a text, or left out, or null. */
export interface NewDesign {
  design: Design;
  content: Content;
  starterId?: string | null;
  industry?: string | null;
  turnstileToken: string;
}

/** A design as `GET /api/designs/:token` names it (J.1), and as the admin's list does (J.2). */
export interface DesignSummary {
  id: string;
  status: string;
  currentVersion: number;
  approvedVersion: number | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
  submittedAt: string | null;
  industry: string | null;
}

/** One version of a design, as the `versions` table of Appendix I holds it. */
export interface DesignVersion {
  number: number;
  design: Design;
  content: Content;
  authorRole: 'client' | 'admin';
  note: string | null;
  createdAt: string;
}

/** One message of a design's conversation (Appendix I). */
export interface DesignMessage {
  id: string;
  authorRole: 'client' | 'admin';
  sectionId: string | null;
  versionNumber: number | null;
  body: string;
  createdAt: string;
}

/** A photo the builder keeps for a design (J.1). */
export interface DesignPhoto {
  id: string;
  kind: 'master' | 'thumb';
  width: number;
  height: number;
  bytes: number;
  createdAt: string;
}

/** What `GET /api/designs/:token` answers (J.1). `current` is the version that is current. */
export interface DesignState {
  ok: true;
  design: DesignSummary;
  versions: DesignVersion[];
  current: DesignVersion;
  messages: DesignMessage[];
  photos: DesignPhoto[];
}

/** The body of `PUT /api/designs/:token` (J.1). */
export interface SavedDesign {
  design: Design;
  content: Content;
  note?: string | null;
}

/** The body of `POST /api/designs/:token/submit` (J.1). */
export interface Submission {
  contact: { name: string; email: string; phone?: string; businessName?: string; town?: string; about?: string; marketingOptIn?: boolean };
  agreed: true;
  turnstileToken: string;
}

/** The body of `POST /api/designs/:token/messages` (J.1): 1 to 4,000 characters. */
export interface NewMessage {
  body: string;
  sectionId?: string;
}

/** The body of `POST /api/designs/:token/approve` (J.1). */
export interface Approval {
  version: number;
  confirmFacts: boolean;
  confirmPhotos: boolean;
}

export class ApiError extends Error {
  /**
   * The seconds `Retry-After` names, when the server sends it with its answer. It is sent with one refusal alone, the
   * 429 of a photo when the photo store has spent what it takes in a day (PR #218): the seconds to the next day in UTC.
   * So it is how the page tells that day's budget from the limit of a minute (Task 3.8).
   */
  retryAfter?: number;
  constructor(public status: number, public code: string, public extra: Record<string, unknown> = {}) {
    super(code);
  }
}

/** The seconds `Retry-After` names, when the answer carries the header and it is a number of seconds. */
function secondsToWait(response: Response): number | undefined {
  const seconds = Number(response.headers.get('retry-after'));
  return response.headers.has('retry-after') && Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined;
}

/** What is thrown for an answer that is not the one asked for: the status, the code, what else the body holds, and `Retry-After` when there is one. */
function refused(response: Response, data: { error?: string }): ApiError {
  return Object.assign(new ApiError(response.status, data.error ?? 'unknown', data), { retryAfter: secondsToWait(response) });
}

/** One call to the server. The admin's calls are written on it too (J.3, `src/admin/api.ts`). */
export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? {} : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!response.ok || data.ok === false) throw refused(response, data);
  return data;
}

/**
 * One call to the server for a file, answered as the bytes of its body (Task 4.11): a master of a photo (J.1), or a
 * file of the builder, as a font or a placeholder. It is thrown as `call` throws, so nothing under `src/admin` asks for
 * anything of its own.
 */
export async function callFile(path: string): Promise<Uint8Array> {
  const response = await fetch(path);
  if (!response.ok) throw refused(response, (await response.json().catch(() => ({}))) as { error?: string });
  return new Uint8Array(await response.arrayBuffer());
}

export const getConfig = () => call<ApiConfig>('GET', '/api/config');
export const createDesign = (body: NewDesign) => call<{ id: string; token: string }>('POST', '/api/designs', body);
export const getDesign = (token: string) => call<DesignState>('GET', `/api/designs/${token}`);
export const saveDesign = (token: string, body: SavedDesign) => call<{ version: number }>('PUT', `/api/designs/${token}`, body);
export const submitDesign = (token: string, body: Submission) => call<{ ok: true }>('POST', `/api/designs/${token}/submit`, body);
export const postMessage = (token: string, body: NewMessage) => call<{ id: string; createdAt: string }>('POST', `/api/designs/${token}/messages`, body);
export const approveDesign = (token: string, body: Approval) => call<{ version: number }>('POST', `/api/designs/${token}/approve`, body);
export const photoUrl = (photoId: string, kind: 'master' | 'thumb') => `/api/photos/${photoId}/${kind}`;

export async function uploadPhoto(token: string, photoId: string, kind: 'master' | 'thumb', blob: Blob, width: number, height: number) {
  const query = new URLSearchParams({ kind, width: String(width), height: String(height) });
  const response = await fetch(`/api/designs/${token}/photos/${photoId}?${query}`, { method: 'PUT', body: blob, headers: { 'content-type': blob.type } });
  const data = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!response.ok || data.ok === false) throw refused(response, data);
}

export const deletePhoto = (token: string, photoId: string) => call<{ ok: true }>('DELETE', `/api/designs/${token}/photos/${photoId}`);
export const deleteDesign = (token: string) => call<{ ok: true }>('DELETE', `/api/designs/${token}`);
/** The address of the export. The page opens it as a link with `download`, so the file is saved, not shown. (Task 4.13) */
export const exportUrl = (id: string) => `/api/admin/designs/${id}/export`;
