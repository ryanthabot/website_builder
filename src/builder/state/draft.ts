import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Content } from '../../site/spec/content';
import type { Design } from '../../site/spec/design';
import type { Device, SavedDesign, Step } from './index';

/** A photo the visitor added and has not saved or sent yet. It stays in the browser until then. */
export interface DraftPhoto {
  file: Blob;
  alt: string;
  focus?: { x: number; y: number };
}

/** A design as it is kept in the visitor's browser between two visits. */
export interface LocalDraft {
  /** The key of the draft: made when it is first saved. */
  id: string;
  createdAt: number;
  updatedAt: number;
  step: Step;
  design: Design;
  content: Content;
  /** The example wording the design started from, to mark a marketing line that still shows it. */
  examples: Content | null;
  starterId: string | null;
  selectedSectionId: string | null;
  device: Device;
  photos: Record<string, DraftPhoto>;
  /** The design on the server once it is saved (Task 3.6). The token of its private link is kept here, and nowhere else in the browser. A draft from before has none. */
  saved: SavedDesign | null;
  /** Whether the design was sent. */
  sent: boolean;
}

/** What is kept of a visit. The id, and the times, are the draft's: given an id, that draft is written again. */
export type DraftInput = Omit<LocalDraft, 'id' | 'createdAt' | 'updatedAt'> & { id?: string };

interface DraftsDB extends DBSchema {
  drafts: { key: string; value: LocalDraft; indexes: { 'by-updated': number } };
}

const NAME = 'website-creator';
/**
 * How many days a draft nobody opened is kept, before it is deleted here: the same number of days the server keeps a
 * draft that was never sent (Task 4.2's `runCleanup`, and vision.md), so the browser's copy does not outlive the
 * server's, nor go before it. A design the server removed answers 404 to the next save, and the page then starts a
 * fresh one with every word still in place (Task 3.6). Held to the plan and the vision by tests/unit/phone-pass.test.tsx.
 */
export const DRAFT_DAYS = 30;
const MONTH = DRAFT_DAYS * 24 * 60 * 60 * 1000;

let opening: Promise<IDBPDatabase<DraftsDB>> | undefined;
/** The draft this visit writes to. */
let currentId: string | undefined;

function db(): Promise<IDBPDatabase<DraftsDB>> {
  return (opening ??= openDB<DraftsDB>(NAME, 1, {
    upgrade(database) {
      database.createObjectStore('drafts', { keyPath: 'id' }).createIndex('by-updated', 'updatedAt');
    },
  }));
}

/** Keeps a draft under one key: the key it was given, the key of this visit, or a new one. */
export async function saveLocalDraft(input: DraftInput): Promise<LocalDraft> {
  const database = await db();
  const asked = input.id ?? currentId;
  const before = asked === undefined ? undefined : await database.get('drafts', asked);
  const at = Date.now();
  const { id: given, ...rest } = input;
  const draft: LocalDraft = { ...rest, id: before?.id ?? given ?? crypto.randomUUID(), createdAt: before?.createdAt ?? at, updatedAt: at };
  currentId = draft.id;
  await database.put('drafts', draft);
  return draft;
}

/** The newest draft, or nothing when the browser holds none that is still within its 30 days. */
export async function loadLatestDraft(): Promise<LocalDraft | undefined> {
  const database = await db();
  const all = await database.getAll('drafts');
  const at = Date.now();
  const live = all.filter((draft) => at - draft.updatedAt < MONTH);
  await Promise.all(all.filter((draft) => !live.includes(draft)).map((draft) => database.delete('drafts', draft.id)));
  return live.sort((one, other) => other.updatedAt - one.updatedAt)[0];
}

/** Removes one draft, or every draft when none is named. */
export async function clearLocalDraft(id?: string): Promise<void> {
  const database = await db();
  if (id === undefined) await database.clear('drafts');
  else await database.delete('drafts', id);
  if (id === undefined || id === currentId) currentId = undefined;
}
