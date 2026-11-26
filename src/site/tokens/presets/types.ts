import type { Role } from '../roles';

export interface ColourPreset {
  id: string; // kebab-case, never renamed
  name: string;
  brand: string;
  highlight?: string;
  /** Hand-tuned roles, for when a worked-out one cannot pass. */
  roles?: Partial<Record<Role, string>>;
  /** The base the hand-tuned roles were written for. A preset that gives `roles` gives this too. */
  base?: 'light' | 'dark';
}
