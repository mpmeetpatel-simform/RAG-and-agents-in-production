// The leak test
// Ask probing questions as every company and role. Fail if any result belongs to someone who shouldn't see it.
import { runTests } from '../../lib/run.ts';
const proc = runTests(['tests/integration/tenants.test.ts']);
console.log(proc.status === 0 ? '\nNo leaks. This test now runs with `pnpm test`, so a leak can never ship unnoticed.' : '\nA leak! Read the failures above.');
process.exit(proc.status ?? 1);
