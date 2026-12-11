// Tools, called by hand
// The two tools the agent gets, called directly: what the LLM reads when it uses them.
import { agentTools } from '../../lib/agent.ts';
import type { Hit } from '../../lib/search.ts';

const sources: Hit[] = [];
const tools = await agentTools({ tenant: 'simform' }, sources);
const call = (t: { execute?: unknown }, input: { query: string }) => (t.execute as (i: { query: string }, o: object) => Promise<string>)(input, { toolCallId: 'by-hand', messages: [] });

console.log(`run_sql's description (the LLM sees this):\n${tools.run_sql.description}\n`);
console.log('run_sql: select department, total from sick_days_2026_q1 order by total desc limit 3');
console.log(await call(tools.run_sql, { query: 'select department, total from sick_days_2026_q1 order by total desc limit 3' }));
console.log('\nrun_sql with a mistake (the agent reads the error and can fix its query):');
console.log(await call(tools.run_sql, { query: 'select dept from sick_days_2026_q1' }));
console.log('\nsearch_documents: “Support team weekly meeting”');
console.log((await call(tools.search_documents, { query: 'Support team weekly meeting' })).split('\n\n').slice(0, 2).join('\n\n'));
process.exit(0);
