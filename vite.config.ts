import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';
import { homePlugin } from './scripts/home-plugin';

export default defineConfig({
  // `inspectorPort: 0` gives the Worker's inspector any free port. Four sweeps may start a dev server on one machine at
  // once. Each would else look for 9229 first, two find it free together, and one fails on `EADDRINUSE 127.0.0.1:9229`.
  // `homePlugin()` puts the owner's home page around the designer (Task 3.9). It reads what `npm run pages` wrote.
  plugins: [preact(), cloudflare({ inspectorPort: 0 }), homePlugin()],
});
