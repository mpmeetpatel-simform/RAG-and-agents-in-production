// Integration and regression tests
// The real thing against real Postgres and the real embedder: ingest, search, and the answer key must not get worse.
// @manual Takes a few minutes: ingests and searches for real.
import { runTests } from '../../lib/run.ts';
const proc = runTests(['tests/integration', '--testTimeout', '120000']);
console.log(proc.status === 0 ? '\nAll integration tests pass. Run them yourself with: pnpm test tests/integration' : '\nSome tests fail: read the output above.');
process.exit(proc.status ?? 1);
