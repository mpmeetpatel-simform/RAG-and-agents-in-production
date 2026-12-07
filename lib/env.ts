// Load .env from the repo folder into process.env, once. Variables already set in the shell win.
// Every lib/ file that reads process.env imports this first, so `node some-step.ts` needs no flags.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const file = join(import.meta.dirname, '..', '.env');
if (existsSync(file)) process.loadEnvFile(file);
