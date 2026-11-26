import type { Role } from '../roles';

export interface ColourPreset {
  id: string; // kebab-case, never renamed
  name: string;
  brand: string;
  highlight?: string;
  /** Hand-tuned roles, for when a worked-out one cannot pass. */
  roles?: Partial<Record<Role, string>>;
}
