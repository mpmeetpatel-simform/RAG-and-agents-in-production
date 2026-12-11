// How computers answered questions before LLMs (chapter 1): keyword search and a scripted chatbot.
// Pure TypeScript over Simform's own texts (data/corpus.ts), so the step and the visual show the same, computed results.
import { SIMFORM } from '../data/corpus.ts';

export type Section = { doc: string; heading: string; text: string };

/** Every "## heading" section of Simform's text documents. */
export const SECTIONS: Section[] = SIMFORM.filter(d => d.md).flatMap(d =>
  d.md!.split(/\n(?=## )/).slice(1).map(s => {
    const [heading = '', ...rest] = s.trim().split('\n');
    return { doc: d.title, heading: heading.replace(/^## /, ''), text: rest.join(' ').trim() };
  }));

const STOP = new Set('a an and are can do does for from get how i in is it many me much my of on or the to we what when where which who will with you your'.split(' '));
export const keywords = (q: string) => [...new Set(q.toLowerCase().replace(/'\w+/g, '').match(/[a-z0-9-]+/g) ?? [])].filter(w => !STOP.has(w));

/** Keyword search: a section scores one point for each word of the question it contains, letter for letter. */
export function keywordSearch(question: string, top = 3) {
  const words = keywords(question);
  return SECTIONS.map(s => {
    const text = `${s.heading} ${s.text}`.toLowerCase();
    const found = words.filter(w => new RegExp(`\\b${w}\\b`).test(text));
    return { ...s, found, score: found.length };
  }).filter(s => s.score > 0).sort((a, b) => b.score - a.score).slice(0, top);
}

/** A scripted chatbot, like the FAQ bots of the 2010s: someone wrote a pattern and a fixed reply for each topic. */
export const RULES: { pattern: RegExp; says: string; reply: string }[] = [
  { pattern: /\bvacation\b|\bannual leave\b/i, says: '“vacation” or “annual leave”', reply: 'Full-time staff get 25 days of annual leave a year, plus public holidays.' },
  { pattern: /\bsick\b|\bill\b/i, says: '“sick” or “ill”', reply: 'Tell your manager before 10:00 on the first day. You can self-certify for up to 3 days.' },
  { pattern: /\bsalary\b|\bpaid\b|\bpayday\b/i, says: '“salary”, “paid” or “payday”', reply: 'Salaries are paid on the 25th of each month.' },
];
export const FALLBACK = "Sorry, I didn't understand. Try asking about: vacation, sick leave or salary.";
export function scriptedBot(question: string) {
  const rule = RULES.find(r => r.pattern.test(question));
  return { rule: rule ?? null, reply: rule?.reply ?? FALLBACK };
}

/** Leo's questions: the way people really ask. */
export const LEO = ['How many days off do I get?', 'How many vacation days do I get?', "We're having a baby in May. How long can I take off?", 'Can I take time off in August?'];
