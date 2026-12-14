// A stand-in embedding model for the chapter 3 (basic RAG) visuals, small enough to read. The real one (Qwen3-Embedding-4B)
// learned meaning from billions of sentences and gives 2,560 numbers. This one has fixed rules:
//  - 20 "meaning" numbers: each counts words about one idea (vacation, leave and holiday all count for "time off").
//  - 12 "exact word" numbers: each word also adds a little to one slot picked by its spelling.
// Then the vector is scaled to length 1, like the real model's. Same rules for chunks and questions.
export const MEANINGS: [string, string[]][] = [
  ['time off', ['leave', 'vacation', 'holiday', 'days off', 'day off', 'off', 'annual', 'absence', 'carry', 'unused', 'pto']],
  ['how much', ['days', 'weeks', 'up to', 'number', 'per year', 'a year', 'amount']],
  ['sick', ['sick', 'ill', 'doctor', 'self-certif', 'sickness', 'health']],
  ['parents', ['parent', 'caregiver', 'birth', 'adoption', 'surrogacy', 'baby', 'child']],
  ['pay', ['pay', 'paid', 'salar', 'payslip', 'payroll', 'wage', 'rate', 'money']],
  ['costs', ['€', 'budget', 'allowance', 'cost', 'expense', 'claim', 'capped', 'receipt', 'price']],
  ['hours', ['hour', 'core', 'overtime', 'week', 'weekend', 'shift', 'time']],
  ['remote', ['home', 'remote', 'abroad', 'country', 'internet']],
  ['computers', ['laptop', 'password', 'vpn', 'error', 'ticket', 'helpdesk', 'printer', 'install', 'login', 'screen', 'usb', 'account', 'app']],
  ['travel', ['travel', 'trip', 'hotel', 'flight', 'fly', 'train', 'mileage']],
  ['parking', ['park', 'car', 'bike', 'charger', 'spot', 'electric']],
  ['food', ['canteen', 'lunch', 'soup', 'menu', 'meal', 'vegan', 'wrap']],
  ['career', ['review', 'rating', 'probation', 'notice', 'contract', 'promotion', 'learning', 'course', 'training']],
  ['rules', ['conduct', 'gift', 'respect', 'conflict', 'whistleblow', 'policy', 'must', 'never']],
  ['data', ['data', 'retention', 'delete', 'storage', 'records', 'privacy']],
  ['benefits', ['insurance', 'pension', 'gym', 'dental', 'benefit', 'lease']],
  ['people', ['manager', 'team', 'hr', 'colleague', 'employee', 'staff']],
  ['company', ['simform', 'founded', 'history', 'office', 'amsterdam', 'berlin', 'lisbon']],
  ['meetings', ['meeting', 'monday', 'tuesday', 'friday', 'thursday', 'weekly', 'agenda', 'notes']],
  ['animals', ['dog', 'cat', 'pet', 'animal']],
];
export const SLOTS = 12;
export const DIMS = MEANINGS.length + SLOTS;
export const STOP = new Set('a an the of to in on for and or is are be you your i do get can my me it at by with as from this that we our if not no'.split(' '));
const hash = (w: string) => { let h = 7; for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % SLOTS; };

/** Text in, 32 raw counts out: a longer text gets bigger numbers (a longer arrow), same direction. */
export function toyCounts(text: string): number[] {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9€ -]/g, ' ')} `;
  const v = new Array(DIMS).fill(0) as number[];
  MEANINGS.forEach(([, words], i) => { for (const w of words) v[i]! += t.split(` ${w}`).length - 1; }); // matches at the start of a word: “holidays” counts for holiday, not for days
  for (const w of t.split(/\s+/).filter(w => w.length > 2 && !STOP.has(w))) v[MEANINGS.length + hash(w)]! += 0.35;
  return v;
}

/** Text in, 32 numbers out (length 1). */
export function toyEmbed(text: string): number[] {
  const v = toyCounts(text), len = Math.hypot(...v) || 1;
  return v.map(x => x / len);
}
export const dimName = (i: number) => (i < MEANINGS.length ? MEANINGS[i]![0] : `word slot ${i - MEANINGS.length + 1}`);
export const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i]!, 0); // both have length 1
