import { h, type ComponentChildren } from 'preact';

/**
 * What stands around every step: its heading, by the name the tests look for ("Design", "Your wording", "Review and send").
 * The level depends on the route (Task 3.9): `h2` on the home page, which has an `h1` of its own, and `h1` on every other route.
 */
export function StepShell({ title, children }: { title: string; children?: ComponentChildren }) {
  const level = document.documentElement.dataset.route === 'home' ? 'h2' : 'h1';
  return (
    <div class="b-step">
      {h(level, { id: 'step-heading', class: 'b-step-title' }, title)}
      {children}
    </div>
  );
}
