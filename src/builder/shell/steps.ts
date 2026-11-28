/**
 * The steps of the builder, in order, as the bar shows them (issue #234): the name of each, which is the plan's own and
 * the one the tests look the step up by, and one sentence of help for the step, in body size, under the toolbar.
 * The review page names its last step its own way (EditPage).
 */
export interface StepDef {
  id: string;
  name: string;
  help: string;
}

/** What a way back is called: "Back to design", "Back to your wording". It holds the name the step shows (WCAG 2.5.3). */
export const backLabel = (name: string): string => `Back to ${name[0]!.toLowerCase()}${name.slice(1)}`;

export const STEPS: readonly StepDef[] = [
  { id: 'design', name: 'Design', help: 'Choose the look of your site: a theme, its colours, and a layout for each section.' },
  {
    id: 'wording',
    name: 'Your wording',
    help: 'Type your own wording: a line marked Example is ours, so change it or keep it and we will go over it with you.',
  },
  {
    id: 'photos',
    name: 'Your photos',
    help: 'Add your photos, then drag each one to choose what stays in frame: a slot left empty stays a placeholder for us to fill.',
  },
  { id: 'review', name: 'Review and send', help: 'Look through your site, leave your details, and send your design to us.' },
];
