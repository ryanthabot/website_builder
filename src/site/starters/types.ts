import type { Content } from '../spec/content';
import type { Design } from '../spec/design';

export interface Starter {
  id: string;             // "<industry>/<n>", for example "food/1"
  industry: string;
  name: string;           // shown to the visitor, for example "Café with a menu"
  design: Design;
  examples: Content;      // marketing lines and interface text only. Every fact is empty
}
