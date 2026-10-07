import { build } from 'vite'
import { writeFileSync, readFileSync } from 'node:fs'

// The selection suite needs a real DOM (Range/Selection), so it runs inside
// headless Chrome rather than Node. Bundle it, write an HTML harness that
// loads the bundle, and let Chrome execute and print the verdict.
const outDir = '_selectiontestout'

await build({
  configFile: false,
  logLevel: 'error',
  build: {
    ssr: false,
    lib: { entry: 'src/lib/__tests__/selection.browser.ts', formats: ['es'], fileName: 'seltest' },
    outDir,
    emptyOutDir: true,
    minify: false,
    target: 'es2020',
  },
})

const bundle = readFileSync(`${outDir}/seltest.js`, 'utf8')
const html = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<script type="module">
${bundle}
</script>
</body></html>`
writeFileSync(`${outDir}/index.html`, html)
console.log('harness written')