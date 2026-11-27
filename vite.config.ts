import { cloudflare } from '@cloudflare/vite-plugin';
import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  // `inspectorPort: 0` gives the Worker's inspector any free port. Four sweeps may start a dev server on one machine at
  // once. Each would else look for 9229 first, two find it free together, and one fails on `EADDRINUSE 127.0.0.1:9229`.
  plugins: [preact(), cloudflare({ inspectorPort: 0 })],
});
