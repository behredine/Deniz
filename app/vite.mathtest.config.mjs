import { defineConfig } from 'vite'

// Bundles the math regression suite (TSX + CSS imports) into one Node script.
export default defineConfig({
  build: {
    ssr: 'run-math-tests.mjs',
    outDir: '_mathtestout',
    emptyOutDir: true,
    minify: false,
    target: 'node20',
    rollupOptions: { output: { entryFileNames: 'mathtest.mjs' } },
  },
  ssr: { noExternal: true, target: 'node' },
  logLevel: 'error',
})