import { defineConfig } from 'vite';

// Relative base so the build works on GitHub Pages under /<repo>/.
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 700,          // three.js alone is ~670 kB (169 kB gzipped)
    rollupOptions: {
      output: {
        // three.js in a file of its own: it changes far less often than the
        // game, so a returning phone keeps it cached across updates.
        manualChunks: (id) => (id.includes('node_modules/three/') ? 'three' : undefined),
      },
    },
  },
});
