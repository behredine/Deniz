import { runNoteTests, summariseNoteTests } from './src/lib/__tests__/noteGen.test.ts'

const results = runNoteTests()
const failed = results.filter((r) => r.failures.length > 0)
console.log(summariseNoteTests(results))
process.exit(failed.length === 0 ? 0 : 1)