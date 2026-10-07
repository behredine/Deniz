import { runMathTests, summariseMathTests } from './src/lib/__tests__/mathTex.test.ts'

const results = runMathTests()
const failed = results.filter((r) => r.failures.length > 0)
console.log(summariseMathTests(results))
process.exit(failed.length === 0 ? 0 : 1)