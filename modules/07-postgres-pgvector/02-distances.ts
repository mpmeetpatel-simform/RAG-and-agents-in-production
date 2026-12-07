// Three distance operators
// Run the same question with cosine (<=>), Euclidean (<->) and inner product (<#>). Same vectors, different math.
import { embedQuery } from '../../lib/ai.ts';
import { sql, toVector } from '../../lib/db.ts';

const question = process.argv.slice(2).join(' ') || 'Can I work from Spain for a month?';
const v = toVector(await embedQuery(question));
console.log(`“${question}”\n`);

const runs = {
  'cosine <=>': await sql`select c.id, c.heading, c.embedding <=> ${v}::vector as d from chunks c order by c.embedding <=> ${v}::vector limit 5`,
  'L2 <->': await sql`select c.id, c.heading, c.embedding <-> ${v}::vector as d from chunks c order by c.embedding <-> ${v}::vector limit 5`,
  'inner <#>': await sql`select c.id, c.heading, c.embedding <#> ${v}::vector as d from chunks c order by c.embedding <#> ${v}::vector limit 5`,
};
for (const [name, rows] of Object.entries(runs)) {
  console.log(name);
  for (const r of rows) console.log(`  ${r.d.toFixed(3).padStart(7)}  ${r.heading}`);
}
const [first, ...rest] = Object.values(runs).map(rows => rows.map((r: { id: number }) => r.id).join());
console.log(rest.every(r => r === first)
  ? '\nSame order every time: our vectors have length 1, so the three measures agree. Only the numbers differ.'
  : '\nThe order differs: these vectors are not all length 1. Cosine is the safe default.');
process.exit(0);
