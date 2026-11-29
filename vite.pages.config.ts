import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

// A server-side build of the pages. It is separate from the main build, which is the Worker and the designer.
// `ssr.noExternal` stands on its own, and not inside `build`: `build.ssr` is the entry (a string), and a second `ssr`
// in the same object would replace it (plan.md O.4, issue #231).
export default defineConfig({
  plugins: [preact()],
  ssr: { noExternal: ['preact', 'preact-render-to-string'] },
  build: { ssr: 'src/pages/build.ts', outDir: 'dist-pages', emptyOutDir: true, minify: false, target: 'node22' },
});
