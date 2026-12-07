// Unit tests
// Small, fast checks of single functions: cosine, chunking, parsing, metrics. No services needed.
import { runTests } from '../../lib/run.ts';
const proc = runTests(['tests/unit']);
console.log(proc.status === 0 ? '\nAll unit tests pass. Run them yourself with: pnpm test tests/unit' : '\nSome tests fail: read the output above.');
process.exit(proc.status ?? 1);
