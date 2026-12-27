import { defineConfig } from 'vite';
import { csp } from './scripts/csp.mjs';

// Relative base so the build works on GitHub Pages under /<repo>/.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,          // three.js alone is ~670 kB (169 kB gzipped)
    rollupOptions: {
      // The game, the shop's terms (step 16d), and the owner's upload page
      // (step 17b; not linked from the game).
      input: {
        main: new URL('./index.html', import.meta.url).pathname,
        terms: new URL('./terms.html', import.meta.url).pathname,
        upload: new URL('./upload.html', import.meta.url).pathname,
      },
      output: {
        // three.js in a file of its own: it changes far less often than the
        // game, so a returning phone keeps it cached across updates.
        manualChunks: (id) => (id.includes('node_modules/three/') ? 'three' : undefined),
      },
    },
  },
  // What each page may load and run (the built pages only).
  plugins: [csp()],
  // The upload page's encoder runs in a module worker and loads its own
  // WebAssembly; the dev server must serve it as it is.
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@jsquash/webp'] },
});
