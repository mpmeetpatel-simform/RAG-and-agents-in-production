// Generate the large dataset for phase 2 onward: about 2,000 extra Simform files (the old intranet archive).
// They are realistic noise: look-alike error codes, meeting notes and project pages that *mention*
// leave, expenses or laptops without giving the answers. Search has to find the real policy among them.
// Same seed = same files every time.  `node data/make-large.ts [count]`
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const OUT = join(import.meta.dirname, 'large', 'simform', 'archive'); // in the database: simform/archive/…
const total = Number(process.argv[2] ?? 2000);

// A tiny seeded random generator, so every student gets the same files.
let seed = 42;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)]!;
const some = <T,>(xs: readonly T[], n: number): T[] => [...xs].sort(() => rand() - 0.5).slice(0, n);

const CORE_CODES = new Set(['E-4471', 'E-4417', 'E-4741', 'E-1203', 'E-1230', 'E-2310', 'E-2301', 'E-3302', 'E-3320', 'E-5150', 'E-5105', 'E-6012', 'E-6021', 'E-7007', 'E-7070']);
const SYSTEMS = {
  SimformVPN: ['the VPN certificate is out of date', 'the VPN client cannot reach the gateway', 'the VPN session drops after a few minutes', 'the VPN profile is missing', 'split tunnelling is blocked'],
  PeopleHub: ['the leave request form will not submit', 'the payslip page is blank', 'the self-review form times out', 'the profile photo upload fails', 'the approval inbox is empty'],
  'Expense app': ['receipts fail to upload', 'the mileage calculator shows zero', 'the cost centre list is empty', 'the claim is stuck in “submitted”', 'currency conversion is missing'],
  Printer: ['the print queue is stalled', 'the badge release does not respond', 'scans are not emailed', 'the driver install fails', 'double-sided printing is greyed out'],
  'Wi-Fi': ['SimformGuest asks for a password', 'the laptop connects but has no internet', 'the certificate prompt keeps returning', 'the 5 GHz network is not visible', 'the captive portal does not load'],
  SSO: ['the MFA code is rejected', 'the login page loops', 'the session expires immediately', 'the push notification never arrives', 'the account is locked'],
  Laptop: ['the disk encryption prompt appears at every boot', 'the docking station is not detected', 'the battery report is empty', 'the update agent is stuck', 'the camera is disabled'],
  Mail: ['shared mailbox is not visible', 'large attachments bounce', 'the calendar does not sync', 'the out-of-office reply is not sent', 'the signature disappears'],
} as const;
const FIXES = [
  'Restart the app, then sign in again.', 'Open Self Service and run the matching repair task.', 'Clear the app cache from Settings › Advanced, then try again.',
  'Check that your password has not expired, then retry.', 'Install the latest update from Self Service and restart your laptop.',
  'Remove the profile, then add it again from Self Service.', 'Switch to the backup server in the app settings.', 'Ask the IT helpdesk to reset the device record.',
];
const TEAMS = ['support', 'finance', 'engineering', 'sales', 'marketing', 'people', 'legal', 'operations'];
const NAMES = ['Priya', 'Tom', 'Sara', 'Jonas', 'Mei', 'Omar', 'Lena', 'Diego', 'Ava', 'Ravi', 'Noor', 'Femke'];
// Mention HR topics, never the actual rules: the answer is only in the policies.
const MEETING_ITEMS = [
  'Reminder to submit expense claims before the end of the month.', 'We discussed who covers for {n} during parental leave.',
  '{n} asked how carry-over of holidays works; pointed to the handbook.', 'Office days for next quarter to be agreed in the next meeting.',
  'New laptops arrive next week; old ones go back to IT.', 'Travel to the Berlin offsite: book through the travel portal.',
  'Learning budget: {n} wants to attend a conference, will check the policy.', 'Sick leave cover rota updated for the holidays.',
  'Remote work from abroad came up again; HR will send a reminder of the rules.', 'Performance review season starts soon; self-reviews first.',
  'Parking spots are tight on Tuesdays; book ahead.', 'Bike lease sign-up questions go to HR.', 'Overtime this sprint needs approval first.',
  'Onboarding buddy for the new joiner: {n}.', 'The canteen will be closed on Friday for maintenance.', 'Pension questions: see the pension guide.',
  'Customer escalation volume is up 12% this month.', 'Q3 roadmap review moved to next week.', 'Hiring: two open roles, interviews next week.',
  'Release went out on Tuesday with no incidents.', 'Budget forecast to be updated by {n}.', 'Team offsite location still to be decided.',
];
const PROJECTS = ['Atlas', 'Beacon', 'Comet', 'Delta', 'Ember', 'Falcon', 'Granite', 'Harbor', 'Iris', 'Juniper', 'Kestrel', 'Lumen', 'Meridian', 'Nimbus', 'Orion'];
const PROJECT_SECTIONS: [string, string][] = [
  ['Goal', 'Ship the {p} milestone for {t} by the end of the quarter.'],
  ['Travel', 'Two trips to the customer site are planned. Book travel and claim costs as usual.'],
  ['People', '{n} leads the work; {n2} is out on leave in May, so {n} covers.'],
  ['Budget', 'The project has its own cost centre. Ask finance before large purchases.'],
  ['Equipment', 'Test laptops come from the IT pool and go back when the project ends.'],
  ['Risks', 'Holidays in August slow down reviews. Plan around them.'],
  ['Status', 'On track. Next check-in with the steering group in two weeks.'],
];
const NEWS = [
  'Welcome to our new colleagues in {t}.', 'Summer party: save the date. Details follow from the people team.', 'Reminder: lock your screen when you step away.',
  'The learning week is back in October, with talks from every team.', 'Bike to work month: join the challenge in PeopleHub.',
  'The new coffee machines are here.', 'Volunteering day: sign up with the people team.', 'Expense app update: a new design for receipts.',
  'Open enrolment for benefits closes at the end of the month.', 'Our {t} team won the customer service award.',
];
const fill = (s: string) => s.replace(/\{n2\}/g, pick(NAMES)).replace(/\{n\}/g, pick(NAMES)).replace(/\{t\}/g, pick(TEAMS)).replace(/\{p\}/g, pick(PROJECTS));
const html = (title: string, body: string) =>
  `<!doctype html><html><head><title>${title} · Simform Intranet</title></head><body><nav>Home | IT | HR | News</nav><main><h1>${title}</h1>${body}</main><footer>© 2026 Simform</footer></body></html>`;

const files: [string, string][] = [];
// 1. Help-desk articles: thousands of look-alike error codes. Search by meaning can't tell E-4471 from E-4417 or E-4174.
const codes = new Set<string>();
const kbCount = Math.round(total * 0.45);
// Many codes near the real ones (same digits, different order) make it extra hard.
for (const real of ['4471', '1203', '2310', '5150']) for (const p of new Set([...real].flatMap((_, i, a) => a.map((__, j) => { const b = [...a]; [b[i], b[j]] = [b[j]!, b[i]!]; return b.join(''); })))) codes.add(`E-${p}`);
while (codes.size < kbCount) codes.add(`E-${1000 + Math.floor(rand() * 9000)}`);
for (const code of [...codes].filter(c => !CORE_CODES.has(c)).slice(0, kbCount)) {
  const system = pick(Object.keys(SYSTEMS)) as keyof typeof SYSTEMS;
  const problem = pick(SYSTEMS[system]);
  const fixes = some(FIXES, 2);
  const title = `${code}: ${system}: ${problem[0]!.toUpperCase()}${problem.slice(1)}`;
  if (rand() < 0.5) files.push([`kb/${code.toLowerCase()}.md`, `# ${title}\n\n## What it means\n${system} shows ${code} when ${problem}.\n\n## How to fix it\nIf you see ${code}: ${fixes.join(' ')}\n\n## Still stuck?\nCall the IT helpdesk on extension 4444.\n`]);
  else files.push([`kb/${code.toLowerCase()}.html`, html(title, `<h2>What it means</h2><p>${system} shows ${code} when ${problem}.</p><h2>How to fix it</h2><p>If you see ${code}: ${fixes.join(' ')}</p><h2>Still stuck?</h2><p>Call the IT helpdesk on extension 4444.</p>`)]);
}
// 2. Team meeting notes: mention every HR topic, answer none of them.
const notes = Math.round(total * 0.3);
for (let i = 0; i < notes; i++) {
  const team = TEAMS[i % TEAMS.length]!;
  const date = new Date(Date.UTC(2023, 0, 2) + Math.floor(i / TEAMS.length) * 7 * 86400000).toISOString().slice(0, 10);
  files.push([`meeting-notes/${team}/${date}.txt`, `# ${team[0]!.toUpperCase() + team.slice(1)} team meeting, ${date}\n\n## Notes\n${some(MEETING_ITEMS, 4).map(fill).map(s => `- ${s}`).join('\n')}\n\n## Actions\n- ${pick(NAMES)} to follow up by Friday.\n`]);
}
// 3. Project pages.
const projects = Math.round(total * 0.15);
for (let i = 0; i < projects; i++) {
  const name = `${pick(PROJECTS)}-${100 + i}`;
  files.push([`projects/${name.toLowerCase()}.md`, `# Project ${name}\n\n${some(PROJECT_SECTIONS, 4).map(([h, t]) => `## ${h}\n${fill(t)}`).join('\n\n')}\n`]);
}
// 4. Newsletters.
const letters = total - files.length;
for (let i = 0; i < letters; i++) {
  const date = new Date(Date.UTC(2022, 0, 7) + i * 7 * 86400000).toISOString().slice(0, 10);
  files.push([`news/${date}.html`, html(`Simform weekly, ${date}`, some(NEWS, 4).map(fill).map(s => `<h2>${s.split(' ').slice(0, 4).join(' ')}</h2><p>${s}</p>`).join(''))]);
}

await rm(OUT, { recursive: true, force: true });
await Promise.all(files.map(async ([path, text]) => {
  await mkdir(dirname(join(OUT, path)), { recursive: true });
  await writeFile(join(OUT, path), text);
}));
const count = (dir: string) => files.filter(([p]) => p.startsWith(dir)).length;
console.log(`Wrote ${files.length} files to data/large/simform/archive: ${count('kb/')} help-desk articles, ${count('meeting-notes/')} meeting notes, ${count('projects/')} project pages, ${count('news/')} newsletters.`);
