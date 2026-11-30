import type { Content, PhotoRef, SampleRef } from '../spec/content';
import type { Design } from '../spec/design';

/**
 * The examples of a starting design: the content format, in which every slot that wants a photograph may hold a
 * sample photograph of the library's sample set (`SampleRef`, issue #350) in place of a photo of the visitor.
 * `applyStarter` gives each one an id of its own, so the wording the builder holds is a `Content`.
 */
export type Examples = WithSamples<Content>;
type WithSamples<T> = T extends PhotoRef ? PhotoRef | SampleRef : T extends object ? { [K in keyof T]: WithSamples<T[K]> } : T;

export interface Starter {
  id: string;             // "<industry>/<n>", for example "food/1"
  industry: string;
  name: string;           // shown to the visitor, for example "Café with a menu"
  design: Design;
  /** Marketing lines and interface text only. Every fact is empty. A photo slot may hold a sample photograph of the set; one left empty stays empty. */
  examples: Examples;
}
