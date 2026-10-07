import { defineConfig } from 'vite'

// Bundles the /note regression suite into one Node script.
export default defineConfig({
  build: {
    ssr: 'run-note-tests.mjs',
    outDir: '_notetestout',
    emptyOutDir: true,
    minify: false,
    target: 'node20',
    rollupOptions: { output: { entryFileNames: 'notetest.mjs' } },
  },
  ssr: { noExternal: true, target: 'node' },
  logLevel: 'error',
})