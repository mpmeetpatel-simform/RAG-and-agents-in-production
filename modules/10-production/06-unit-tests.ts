// Unit tests
// Small, fast checks of single functions: cosine, chunking, parsing, metrics. No services needed.
import { spawnSync } from 'bun';
const proc = spawnSync(['bun', 'test', 'tests/unit'], { stdout: 'inherit', stderr: 'inherit', env: { ...process.env, NO_COLOR: '1' } });
console.log(proc.exitCode === 0 ? '\nAll unit tests pass. Run them yourself with: bun test tests/unit' : '\nSome tests fail: read the output above.');
process.exit(proc.exitCode ?? 1);
