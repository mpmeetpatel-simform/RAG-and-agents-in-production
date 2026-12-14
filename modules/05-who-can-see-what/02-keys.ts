// ② Keys and lists
// Every person has keys; every file has a list of who may open it. One shared value opens the file. This prints who sees what.
// Reads data/access/people.csv and data/access/files.csv. Needs nothing running.
import { allowedFor, chapterFiles, opens, people, rules } from '../../lib/access.ts';

console.log('People and their keys (in production: from the login, never from what they type):\n');
for (const p of people()) console.log(`  ${p.name.padEnd(12)} ${p.team.padEnd(12)} ${p.keys.join('  ')}`);

console.log('\nFiles and who may open them (data/access/files.csv, the first matching line wins):\n');
for (const r of rules()) console.log(`  ${r.path.padEnd(40)} ${r.allowed.join('  ')}`);

const all = chapterFiles();
const special = all.filter(p => !allowedFor(p).includes('role:employee'));
const everyone = all.length - special.length;
const cols = people();
console.log(`\nWho sees what. ✓ shows the key that opens the file; · means hidden.\n`);
console.log(`  ${'file'.padEnd(40)}${cols.map(p => p.name.split(' ')[0]!.padEnd(17)).join('')}`);
for (const path of special) console.log(`  ${path.padEnd(40)}${cols.map(p => { const k = opens(p.keys, allowedFor(path)); return (k ? `✓ ${k}` : '·').padEnd(17); }).join('')}`);
console.log(`  ${`the other ${everyone} files`.padEnd(40)}${cols.map(() => '✓ role:employee'.padEnd(17)).join('')}`);
console.log('\nTomás runs IT, and the servers, but his keys still don\'t open a payslip. Lena (Finance) sees the bands, not Leo\'s pay.');

const unlisted = all.filter(p => !allowedFor(p).length);
console.log(unlisted.length ? `\n⚠ No line matches ${unlisted.join(', ')}: hidden from everyone until someone adds one.` : '\nEvery file matches a line. A file that matched none would be hidden from everyone: missing means no, never yes.');
