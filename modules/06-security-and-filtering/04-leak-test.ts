// The leak test
// Ask probing questions as every company and role. Fail if any result belongs to someone who shouldn't see it.
import { spawnSync } from 'bun';
const proc = spawnSync(['bun', 'test', 'tests/integration/tenants.test.ts'], { stdout: 'inherit', stderr: 'inherit', env: { ...process.env, NO_COLOR: '1' } });
console.log(proc.exitCode === 0 ? '\nNo leaks. This test now runs with `bun test`, so a leak can never ship unnoticed.' : '\nA leak! Read the failures above.');
process.exit(proc.exitCode ?? 1);
