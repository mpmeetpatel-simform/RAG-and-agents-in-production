// Recall@5, by hand
// For three made-up searches: was the right chunk among the 5 the LLM reads? Count, then divide.

// For each question: where did the chunk with the right sentence end up? (1 = first, null = not in the results)
const searches = [
  { question: 'How many vacation days do I get?', foundAt: 1 },
  { question: 'When is salary paid?', foundAt: 3 },
  { question: 'How is overtime paid?', foundAt: null },
];

// recall@5 = questions whose right chunk is at position 1–5, divided by all questions.
const inTop5 = searches.filter(s => s.foundAt !== null && s.foundAt <= 5);
const recall5 = inTop5.length / searches.length;

for (const s of searches) {
  const verdict = s.foundAt !== null && s.foundAt <= 5 ? 'counts: the LLM reads it' : 'misses: the LLM never sees the answer';
  console.log(`${s.question.padEnd(36)} position ${String(s.foundAt ?? '–').padEnd(3)} ${verdict}`);
}
console.log(`\nrecall@5 = ${inTop5.length} / ${searches.length} = ${recall5.toFixed(2)}`);
console.log('Position 1 or 3 counts the same: the model reads all 5. Whether it is first matters later (chapter 9).');
