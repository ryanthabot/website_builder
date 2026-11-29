import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { homePlugin } from './scripts/home-plugin';

export default defineConfig({
  // `inspectorPort: 0` gives the Worker's inspector any free port. Four sweeps may start a dev server on one machine at
  // once. Each would else look for 9229 first, two find it free together, and one fails on `EADDRINUSE 127.0.0.1:9229`.
  // `homePlugin()` serves each HTML entry as the page `npm run pages` wrote for it (Task 3.9, issue #298): index.html is
  // the owner's home page around the designer, and app.html the shell of the private links and of the admin pages.
  plugins: [preact(), cloudflare({ inspectorPort: 0 }), homePlugin()],
  // Both entries are built, into dist/client. The inputs are the client's alone: given at the top level they would be
  // the Worker's too, and a Worker cannot bundle an HTML page.
  environments: { client: { build: { rollupOptions: { input: { index: 'index.html', app: 'app.html' } } } } },
});
