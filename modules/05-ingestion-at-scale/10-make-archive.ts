// Generate the archive
// Create Legal's 2,000-file intranet archive in data/large/: look-alike error codes, meeting notes, project pages, newsletters.
// @manual Writes 2,000 files to data/large/.
import { spawnSync } from 'bun';
const proc = spawnSync(['bun', 'data/make-large.ts', ...process.argv.slice(2)], { stdout: 'inherit', stderr: 'inherit' });
console.log('\nThey mention leave, expenses and laptops, but never give the answers: realistic noise that search has to see past.');
console.log('Look at a few: data/large/acme/archive/kb/e-4174.md, data/large/acme/archive/meeting-notes/support/2023-01-02.txt');
process.exit(proc.exitCode ?? 0);
