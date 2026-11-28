// The calls of the admin panel (J.3), each on the `call` the builder's own calls use (`shared/api.ts`): one place
// speaks to the server, every function throws an `ApiError` with the status and the code, and nothing a server wrote
// is ever shown to a person.
//
// What goes through them: a key a browser derived, never a password; the token of a one-time link, in a body and never
// in an address, for the two calls that redeem one. An id is encoded before it is put in a path.
import { ApiError, call, callFile, getConfig, photoUrl, type DesignMessage, type DesignPhoto, type DesignSummary, type DesignVersion } from '../shared/api';
import type { Content } from '../site/spec/content';
import type { Design } from '../site/spec/design';

export interface Admin {
  id: string;
  email: string;
}

/** The three names that carry a new password (J.2): a salt drawn by chance in the browser, the count of iterations, and the key derived with the address. Never the password. */
export interface NewPassword {
  salt: string;
  iterations: number;
  authKey: string;
}

export interface TeamAdmin {
  id: string;
  email: string;
  createdAt: string;
  disabledAt: string | null;
}

/** The counts of the overview (J.2). */
export interface OverviewCounts {
  new: number;
  inReview: number;
  changesRequested: number;
  approved: number;
  notDownloaded: number;
}

/** A row of the inbox and of the overview's newest (J.2). */
export interface InboxRow {
  id: string;
  businessName: string;
  contactName: string;
  email: string;
  town: string;
  industry: string | null;
  theme: string;
  status: string;
  paidStatus: string;
  currentVersion: number;
  approvedVersion: number | null;
  createdAt: string;
  submittedAt: string;
  downloadCount: number;
  sectionCount: number;
}

/** One message as the panel reads it: with who may see it (the team's notes are the panel's alone). */
export interface AdminMessage extends DesignMessage {
  visibility: 'client' | 'internal';
}

/** What `GET /api/admin/designs/:id` answers (J.2). */
export interface AdminDesign {
  ok: true;
  design: DesignSummary & { paidStatus: string; downloadCount: number; downloadedVersion: number | null; downloadedAt: string | null };
  contact: Record<string, unknown> | null;
  versions: DesignVersion[];
  current: DesignVersion;
  messages: AdminMessage[];
  photos: DesignPhoto[];
  /** The client's link, or null when the server cannot read it back. */
  token: string | null;
}

export const needsSetup = () => call<{ ok: true; setup: boolean }>('GET', '/api/admin/needs-setup');
export const loginParams = (email: string) => call<{ ok: true; salt: string; iterations: number }>('GET', `/api/admin/login-params?email=${encodeURIComponent(email)}`);
export const login = (body: { email: string; authKey: string; turnstileToken: string }) => call<{ ok: true; admin: Admin }>('POST', '/api/admin/login', body);
export const logout = () => call<{ ok: true }>('POST', '/api/admin/logout');
export const session = () => call<{ ok: true; authenticated: true; admin: Admin }>('GET', '/api/admin/session');
export const setup = (body: NewPassword & { setupKey: string; email: string }) => call<{ ok: true; admin: Admin }>('POST', '/api/admin/setup', body);
/** What a one-time link is for: the address a key is derived with (J.2). The token is in the body, never in an address. */
export const link = (token: string) => call<{ ok: true; kind: 'invite' | 'reset'; email: string; expiresAt: string }>('POST', '/api/admin/team/link', { token });
export const acceptInvite = (body: NewPassword & { token: string; email: string }) => call<{ ok: true; admin: Admin }>('POST', '/api/admin/team/accept', body);
export const resetPassword = (body: NewPassword & { token: string }) => call<{ ok: true; email: string }>('POST', '/api/admin/team/reset', body);
export const team = () => call<{ ok: true; admins: TeamAdmin[] }>('GET', '/api/admin/team');
/** An invitation (J.2). With `send`, the server emails the link to the invited address when it has a key for the sending service (issue #253), and `sent` in the answer says whether it went. */
export const invite = (email: string, send = false) => call<{ ok: true; url: string; expiresAt: string; sent: boolean }>('POST', '/api/admin/team/invites', { email, send });
export const resetLink = (adminId: string) => call<{ ok: true; url: string; expiresAt: string }>('POST', `/api/admin/team/${encodeURIComponent(adminId)}/reset-links`);
export const setDisabled = (adminId: string, disabled: boolean) => call<{ ok: true }>('PATCH', `/api/admin/team/${encodeURIComponent(adminId)}`, { disabled });
export const overview = () => call<{ ok: true; counts: OverviewCounts; recent: InboxRow[] }>('GET', '/api/admin/overview');

/** The inbox (J.2): a status, a search term and a page, each left out when not asked for. */
export function listDesigns(query: { status?: string; q?: string; page?: number } = {}): Promise<{ ok: true; designs: InboxRow[]; page: number; pages: number }> {
  const asked = new URLSearchParams();
  if (query.status !== undefined && query.status !== '') asked.set('status', query.status);
  if (query.q !== undefined && query.q.trim() !== '') asked.set('q', query.q.trim());
  if (query.page !== undefined && query.page > 1) asked.set('page', String(query.page));
  const search = asked.toString();
  return call('GET', `/api/admin/designs${search ? `?${search}` : ''}`);
}

/** One design, with the version that is current or the one asked for (J.2). */
export const getAdminDesign = (id: string, version?: number) => call<AdminDesign>('GET', `/api/admin/designs/${encodeURIComponent(id)}${version === undefined ? '' : `?version=${version}`}`);
export const patchDesign = (id: string, body: { status?: string; paidStatus?: string }) => call<{ ok: true }>('PATCH', `/api/admin/designs/${encodeURIComponent(id)}`, body);
export const saveAdminContent = (id: string, body: { design: Design; content: Content; note: string }) => call<{ ok: true; version: number }>('PUT', `/api/admin/designs/${encodeURIComponent(id)}/content`, body);
export const postAdminMessage = (id: string, body: { body: string; sectionId?: string | null; visibility: 'client' | 'internal' }) => call<{ ok: true; id: string; createdAt: string }>('POST', `/api/admin/designs/${encodeURIComponent(id)}/messages`, body);
export const recordDownload = (id: string, version: number) => call<{ ok: true }>('POST', `/api/admin/designs/${encodeURIComponent(id)}/downloads`, { version });
export const deleteDesign = (id: string) => call<{ ok: true }>('DELETE', `/api/admin/designs/${encodeURIComponent(id)}`);
/** The version of the library, as the server names it (J.1): it goes into the brief for the agent (G.5). */
export const libraryVersion = async (): Promise<string> => {
  const answer = await getConfig();
  return typeof answer.libraryVersion === 'string' ? answer.libraryVersion : '';
};

/** An id of a photo as the server holds it (J.1): letters, digits, a dash or an underscore, at most 64 of them. */
const PHOTO_ID = /^[A-Za-z0-9_-]{1,64}$/;

/**
 * The master of one of a design's photos (J.1), from the builder's own server, by an id nobody can guess. The download
 * (Task 4.11) asks for it under an id the server listed for the design, and for no other.
 */
export async function masterPhoto(photoId: string): Promise<Uint8Array> {
  if (!PHOTO_ID.test(photoId)) throw new ApiError(400, 'bad-request');
  return callFile(photoUrl(photoId, 'master'));
}

/**
 * A file of the builder, by its path from the repository root (`public/fonts/...`, `public/placeholders/...`): the
 * generator asks for a font with its licence and for a placeholder. The builder serves the folder `public/` at its root,
 * so the address is the path without that folder. Nothing outside the builder is asked.
 */
export async function readAsset(path: string): Promise<Uint8Array> {
  if (!/^public\/[A-Za-z0-9_./-]+$/.test(path) || path.includes('..')) throw new ApiError(400, 'bad-request');
  return callFile(`/${path.replace(/^public\//, '')}`);
}
