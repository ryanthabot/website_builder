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

/** "Your wording" is "the wording" when a sentence goes back to it: "Back to the wording". */
export const backName = (name: string): string => name.replace(/^Your /, '').toLowerCase();

export const STEPS: readonly StepDef[] = [
  { id: 'design', name: 'Design', help: 'Choose the look of your site: a theme, its colours, and a layout for each section.' },
  {
    id: 'wording',
    name: 'Your wording',
    help: 'Type your own wording. A line marked Example is ours to start from: change it, or keep it and we will go over it with you.',
  },
  {
    id: 'photos',
    name: 'Your photos',
    help: 'Add your photos, then drag each one to choose what stays in frame. A slot left empty stays a placeholder for us to fill.',
  },
  { id: 'review', name: 'Review and send', help: 'Look through your site, leave your details, and send your design to us.' },
];
