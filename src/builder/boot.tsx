// The designer's code is large. On the home page it loads after the page has loaded:
// when the browser is idle, or at once if the visitor asks for it.
const load = () => void import('./main');

const whenIdle: (run: () => void) => number = window.requestIdleCallback
  ? (run) => window.requestIdleCallback(run, { timeout: 2000 })
  : (run) => window.setTimeout(run, 300);

if (location.pathname === '/') {
  const ask = () => void load();
  if (document.readyState === 'complete') whenIdle(ask);
  else window.addEventListener('load', () => whenIdle(ask), { once: true });
  for (const link of document.querySelectorAll('a[href="#designer"]')) link.addEventListener('click', ask, { once: true });
} else {
  load();
}
