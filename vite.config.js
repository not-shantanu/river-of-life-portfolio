import { defineConfig } from 'vite';

export default defineConfig({
  // Relative paths, so the build runs from a domain root, a sub-folder or GitHub Pages alike.
  base: './',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rolldownOptions: { output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] } } },
  },
});
