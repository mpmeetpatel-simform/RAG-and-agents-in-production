// Integration and regression tests
// The real thing against real Postgres and the real embedder: ingest, search, and the answer key must not get worse.
// @manual Takes a few minutes: ingests and searches for real.
import { spawnSync } from 'bun';
const proc = spawnSync(['bun', 'test', 'tests/integration', '--timeout', '120000'], { stdout: 'inherit', stderr: 'inherit', env: { ...process.env, NO_COLOR: '1' } });
console.log(proc.exitCode === 0 ? '\nAll integration tests pass. Run them yourself with: bun test tests/integration' : '\nSome tests fail: read the output above.');
process.exit(proc.exitCode ?? 1);
