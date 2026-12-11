// The systems drawn by ArchDiagram, one per chapter from 4 on. Each grows out of the one before.
// Coordinates are box centres in a 980-wide drawing. Numbers in the notes are this repo's real measurements
// (SCOREBOARD.md, BENCHMARKS.md, the step outputs).

export type ArchNode = {
  id: string; x: number; y: number; w?: number; label: string; sub?: string;
  kind?: 'store' | 'person' | 'alt';
  what: string; why: string; tradeoff?: string; built?: string;
};
export type Arch = {
  caption: string;
  groups?: { label: string; x: number; y: number; w: number; h: number }[];
  nodes: ArchNode[];
  edges: [string, string, string?, ('dashed' | 'both')?][];
  scenarios: { name: string; intro: string; steps: Step[] }[];
};

/** What the rows look like at one step: a file's row and its pieces (text + vector), per system. */
export type RowState = 'live' | 'adding' | 'removing' | 'old' | 'gone';
export type RowItem = { label: string; state: RowState; pieces?: number; piecesState?: RowState; note?: string };
export type Rows = { store: string; items: RowItem[] }[];
export type Step = [string, string, Rows?];

// Row snapshots, reused by the update and delete scenarios below.
const pg = (...items: RowItem[]): Rows => [{ store: 'Postgres', items }];
const SAL = 'salary-bands-2026.xlsx';
const salary = (state: RowState): RowItem => ({ label: SAL, state, pieces: 4 });
const leave = (v: number, state: RowState, pieces = 3): RowItem => ({ label: `parental-leave.docx · v${v}`, state, pieces });
// Version 1 during the update: it becomes superseded at commit, and answers every search until then.
const leaving = { ...leave(1, 'live'), note: 'becomes superseded at commit; searchable until then' };


const basic: Arch = {
  caption: 'Top row: once per file. The rest: every question.',
  groups: [
    { label: 'Once per file, before anyone asks', x: 8, y: 18, w: 964, h: 100 },
    { label: 'For every question', x: 8, y: 150, w: 964, h: 242 },
  ],
  nodes: [
    { id: 'files', x: 85, y: 70, label: 'Files', sub: 'PDF, Word, web, Excel', what: 'Simform\'s 60 policy files on the shared drive.', why: 'The knowledge the LLM never saw. Everything starts here.', built: '04-basic-rag/02–05' },
    { id: 'parse', x: 285, y: 70, label: 'Read', sub: 'text + heading', what: 'One reader per file type. All return text with its heading and page.', why: 'Search only finds what the reader gives it. Junk in, junk out.', tradeoff: 'Reading scanned PDFs works, but takes seconds per page.', built: '04-basic-rag/02–05, lib/parse.ts' },
    { id: 'chunk', x: 485, y: 70, label: 'Cut', sub: 'one piece per heading', what: 'Cut each file into pieces, one topic each.', why: 'One vector for a whole handbook averages everything; the leave part drowns.', tradeoff: 'Small pieces are easy to find but say little. Big ones say more but blur.', built: '04-basic-rag/06–07, lib/chunk.ts' },
    { id: 'embedD', x: 685, y: 70, label: 'Embed', sub: 'text → 2,560 numbers', what: 'The model turns each piece into numbers.', why: 'Numbers let us compare meaning: “vacation days” lands near “annual leave”.', built: 'chapter 3, lib/ai.ts' },
    { id: 'db', x: 885, y: 70, kind: 'store', label: 'Database', sub: 'Postgres + pgvector', what: 'One row per file, one row per piece (text + numbers).', why: 'Turn into numbers once, search many times.', built: '04-basic-rag/08–10' },
    { id: 'question', x: 85, y: 205, kind: 'person', label: 'Question', sub: '“How many vacation days?”', what: 'What an employee types.', why: 'People use their own words, not the policy\'s.' },
    { id: 'embedQ', x: 685, y: 205, label: 'Embed', sub: 'same model', what: 'The question becomes numbers, with the same model.', why: 'Different models make different maps; they can\'t be compared.' },
    { id: 'search', x: 885, y: 205, label: 'Search', sub: '5 closest pieces', what: 'Compare the question with every piece, keep the 5 closest.', why: 'Find the right page among thousands.', tradeoff: 'Reading every row is exact, but slow at millions (chapter 8).', built: '04-basic-rag/10' },
    { id: 'context', x: 885, y: 350, label: 'Build the prompt', sub: 'sources + rules', what: 'The 5 pieces, numbered [1]–[5], plus rules: use only these, cite [n], else say “I don\'t know”.', why: 'The model only knows what\'s in the prompt.', built: '04-basic-rag/11, lib/answer.ts' },
    { id: 'llm', x: 685, y: 350, label: 'LLM', sub: 'ChatGPT', what: 'Reads the prompt, writes the answer.', why: 'It reads and summarises very well.' },
    { id: 'answer', x: 485, y: 350, label: 'Answer + citations', sub: '“25 days a year [1]”', what: 'Each [n] links to the file, heading and page.', why: 'People can check it.', built: '04-basic-rag/12–13' },
    { id: 'key', x: 85, y: 350, kind: 'store', label: 'Answer key', sub: '61 questions', what: 'Real questions, each with the sentence that answers it.', why: 'Turns “is it good?” into a number.', built: '04-basic-rag/14–15, data/questions.jsonl' },
  ],
  edges: [
    ['files', 'parse'], ['parse', 'chunk', 'text'], ['chunk', 'embedD', 'pieces'], ['embedD', 'db', 'save'],
    ['question', 'embedQ'], ['embedD', 'embedQ', 'same model', 'dashed'], ['embedQ', 'search', 'numbers'], ['db', 'search', undefined, 'both'],
    ['search', 'context', 'top 5'], ['context', 'llm', 'prompt'], ['llm', 'answer'], ['answer', 'key', 'checked', 'dashed'], ['key', 'question', 'tests', 'dashed'],
  ],
  scenarios: [
    { name: 'Add a file', intro: 'Follow the leave policy from a Word file to rows in Postgres.', steps: [
      ['files', 'leave-policy.docx lands in data/docs/simform.'],
      ['parse', 'Clean text, each part with its heading: “Leave Policy › How much leave”.'],
      ['chunk', 'Cut at headings: one piece per section.'],
      ['embedD', 'Each piece becomes 2,560 numbers.'],
      ['db', 'One row for the file, one per piece. An unchanged file is skipped next time.'],
    ] },
    { name: 'Ask a question', intro: 'Follow one question from the text box to an answer with sources.', steps: [
      ['question', '“How many vacation days do I get?” No chunk says “vacation”.'],
      ['embedQ', 'The same model turns the question into 2,560 numbers.'],
      ['search', 'Find the 5 closest pieces.'],
      ['db', 'Compares with every piece: about 15 ms for ~3,000.'],
      ['search', 'Top hit: Employee Handbook › Annual leave. Meaning matched, words didn\'t.'],
      ['context', 'Sources [1]–[5] go into the prompt with the rules.'],
      ['llm', 'ChatGPT reads it and writes the answer.'],
      ['answer', '“25 days of annual leave a year, plus public holidays [1].” [1] opens the handbook, page 1.'],
    ] },
    { name: 'Measure it', intro: 'The answer key runs through the same pipeline and scores where the right sentence landed.', steps: [
      ['key', '61 questions, each with the sentence that answers it.'],
      ['question', 'Each test question goes in like a real one.'],
      ['embedQ', 'Embedded the same way.'],
      ['search', 'Is the answer in the top 5? Share of yes = recall@5.'],
      ['key', 'recall@5 0.95: 58 of 61 found.'],
    ] },
  ],
};

const ingest: Arch = {
  caption: 'The upload only writes down the job. Workers do the slow work, station by station.',
  nodes: [
    { id: 'upload', x: 85, y: 60, kind: 'person', label: 'Upload / folder', sub: '3,000 files', what: 'Someone uploads files, or a sync notices new ones.', why: 'Files arrive in bursts. The page must not freeze.' },
    { id: 'api', x: 285, y: 60, label: 'Server', sub: 'write down, answer', what: 'Writes down one job per file and answers at once.', why: 'A web request should take milliseconds. Each file takes seconds.', built: '05-ingestion-at-scale/05' },
    { id: 'qparse', x: 485, y: 60, kind: 'store', label: 'Queue: read', sub: 'waiting jobs', what: 'Jobs waiting for a worker. Kept in Redis, so a restart loses nothing.', why: 'The ticket rail: server and workers each go at their own pace.', built: '05-ingestion-at-scale/01–05, lib/queue.ts' },
    { id: 'wparse', x: 685, y: 60, label: 'Read + cut', sub: '8 workers', what: 'Workers that read files and cut pieces.', why: 'Cheap work: many workers.', built: '05-ingestion-at-scale/12, lib/pipeline.ts' },
    { id: 'qembed', x: 885, y: 60, kind: 'store', label: 'Queue: embed', sub: 'pieces waiting', what: 'Pieces waiting for the model.', why: 'If the model is slow, work waits here instead of crashing.' },
    { id: 'status', x: 85, y: 190, kind: 'store', label: 'Status', sub: 'queued → done', what: 'One row per file: its stage and last error.', why: '“Which files are done?” now has an answer.', built: '05-ingestion-at-scale/08' },
    { id: 'failed', x: 485, y: 190, kind: 'store', label: 'Failed list', sub: 'after 3 tries', what: 'Jobs that failed 3 times, kept with their error.', why: 'One broken file must not stop the other 2,999, and someone must see it.', built: '05-ingestion-at-scale/03' },
    { id: 'wembed', x: 885, y: 190, label: 'Embed + save', sub: '2 workers, 32 at a time', what: 'Embeds pieces in batches, only what changed, and saves all or nothing.', why: 'Batches: 8.7 → 11.3 pieces a second. All or nothing: never half a file.', built: '05-ingestion-at-scale/09, 14' },
    { id: 'embedder', x: 685, y: 320, kind: 'alt', label: 'Embedding model', sub: 'the slow station', what: 'The shared model server.', why: 'Slowest step: ~170 ms per file vs ~8 ms to save.' },
    { id: 'db', x: 885, y: 320, kind: 'store', label: 'Database', sub: 'with versions', what: 'Each file has versions; one is current.', why: 'Search reads only the current one; old ones stay for history.', built: '05-ingestion-at-scale/15–16' },
    { id: 'sync', x: 485, y: 430, label: 'Sync deletes', sub: 'folder vs database', what: 'Deletes what\'s gone from the folder.', why: 'Or the assistant quotes a policy that no longer exists.', built: '05-ingestion-at-scale/17' },
  ],
  edges: [
    ['upload', 'api', 'file'], ['api', 'qparse', 'job'], ['api', 'status', 'queued', 'dashed'], ['qparse', 'wparse'], ['wparse', 'qembed', 'pieces'],
    ['qembed', 'wembed'], ['wembed', 'embedder', '32 at a time', 'both'], ['wembed', 'db', 'save'], ['wparse', 'failed', '3 fails', 'dashed'],
    ['sync', 'db', 'delete'],
  ],
  scenarios: [
    { name: 'New file', intro: 'One file through the whole assembly line.', steps: [
      ['upload', 'HR saves leave-policy.docx.'],
      ['api', 'Write down a job, answer “accepted” at once.'],
      ['status', 'Status: queued.'],
      ['api', 'The job goes on the rail.'],
      ['qparse', 'It waits in Redis. An app restart doesn\'t lose it.'],
      ['wparse', 'A free worker reads and cuts it.'],
      ['qembed', 'Its pieces wait for the model.'],
      ['wembed', 'Up to 32 pieces at once.'],
      ['embedder', 'One call for the whole batch.'],
      ['wembed', 'Old copy out, new one in, all or nothing.'],
      ['db', 'Saved. Status: done.'],
    ] },
    { name: 'Worker crashes', intro: 'Kill a worker mid-job (step 13 does it for real).', steps: [
      ['qparse', 'A job is taken by worker 1.'],
      ['wparse', 'Worker 1 is killed halfway. Nothing was saved yet.'],
      ['qparse', 'The job goes back on the rail.'],
      ['wparse', 'Worker 2 runs it again. Same job, same result.'],
      ['qembed', '…'],
      ['wembed', 'Saving replaces the old copy: no duplicates.'],
      ['db', 'Every one of the 40 files saved exactly once.'],
    ] },
    { name: 'Broken file', intro: 'A corrupt PDF in a batch of 2,000.', steps: [
      ['api', 'Queued like any other.'],
      ['qparse', 'Taken.'],
      ['wparse', 'The parser throws. Retry in 1 s… then 2 s…'],
      ['failed', 'Third failure: set aside with its error. The other 1,999 keep flowing.'],
      ['status', 'Status: failed, with the error, for a person to see.'],
    ] },
    { name: 'File changed', intro: 'HR changes parental leave from 12 to 20 weeks.', steps: [
      ['upload', 'New version of the parental leave policy.', pg(leave(1, 'live'))],
      ['api', 'Different file → new job.', pg(leave(1, 'live'))],
      ['qparse', '…'],
      ['wparse', 'Read and cut as usual. Version 1 is untouched: search still answers from it.', pg(leave(1, 'live'))],
      ['qembed', '…'],
      ['wembed', 'Only changed pieces need new numbers; the rest are reused.', pg(leave(1, 'live'))],
      ['embedder', 'Only the changed pieces. All this happens outside the database.', pg(leave(1, 'live'))],
      ['wembed', 'One transaction: write version 2 and its pieces, mark version 1 superseded. Until commit, nobody sees version 2.', pg(leaving, leave(2, 'adding'))],
      ['db', 'Commit: version 2 is current and version 1 steps aside in the same instant. Never both, never neither. Search says “20 weeks”.', pg(leave(1, 'old'), leave(2, 'live'))],
    ] },
    { name: 'File deleted', intro: 'A policy is withdrawn and its file removed.', steps: [
      ['sync', 'The file is gone from the folder, but not the database. Search can still quote it.', pg(salary('live'))],
      ['db', 'One statement deletes the file\'s row; on delete cascade takes its 4 pieces and their vectors with it.', pg(salary('removing'))],
      ['db', 'Committed: the row, the pieces and the vectors are gone together. Nothing left to quote.', pg(salary('gone'))],
    ] },
  ],
};

const security: Arch = {
  caption: 'Who is asking decides what search may see. The database enforces it, even when code forgets.',
  nodes: [
    { id: 'globex', x: 85, y: 70, kind: 'person', label: 'Globex employee', sub: 'employee', what: 'A user from another customer company.', why: 'Three companies share one database. They must never see each other\'s rows.' },
    { id: 'hr', x: 85, y: 200, kind: 'person', label: 'Simform HR', sub: 'employee + HR', what: 'An HR person at Simform.', why: 'Inside one company, some files (salary bands) are for HR only.' },
    { id: 'bug', x: 85, y: 330, kind: 'alt', label: 'A new code path', sub: 'forgot the filter', what: 'A feature added next month, without the filter.', why: 'Someone always forgets one. This is what the lock is for.' },
    { id: 'api', x: 285, y: 200, label: 'Server', sub: 'who is asking?', what: 'The server decides who is asking, from the login. Never from the browser.', why: 'Anything the browser sends can be changed by the user.' },
    { id: 'filters', x: 485, y: 200, label: 'Search + filters', sub: 'company + groups', what: 'Every search keeps only this company\'s rows this person may read.', why: 'Without it, search returns the closest piece, whoever owns it.', built: '06-security-and-filtering/01–02' },
    { id: 'rls', x: 685, y: 200, label: 'Database lock', sub: 'row-level security', what: 'The database shows only rows of the asking company and groups.', why: 'It adds the check to every query, even buggy ones.', tradeoff: 'The table\'s owner skips it, so the app logs in as a limited user.', built: '06-security-and-filtering/03' },
    { id: 'simform', x: 885, y: 60, kind: 'store', label: 'Simform rows', sub: 'everyone at Simform', what: 'Simform pieces anyone at Simform may read.', why: '' },
    { id: 'simformHr', x: 885, y: 160, kind: 'store', label: 'Simform · HR only', sub: 'salary-bands.xlsx', what: 'Simform pieces only HR may read.', why: '' },
    { id: 'globexRows', x: 885, y: 260, kind: 'store', label: 'Globex rows', sub: 'Globex only', what: 'Globex\'s pieces.', why: '' },
    { id: 'initech', x: 885, y: 360, kind: 'store', label: 'Initech rows', sub: 'Initech only', what: 'Initech\'s pieces.', why: '' },
    { id: 'leak', x: 485, y: 340, label: 'Leak test', sub: 'every build', what: 'Asks tricky questions as every company and role; fails on any wrong row.', why: 'Leaks are silent until a customer finds one.', built: '06-security-and-filtering/04, tests/integration/tenants.test.ts' },
  ],
  edges: [
    ['globex', 'api'], ['hr', 'api'], ['bug', 'filters', 'no filter', 'dashed'], ['api', 'filters', 'who'], ['filters', 'rls'],
    ['rls', 'simform'], ['rls', 'simformHr'], ['rls', 'globexRows'], ['rls', 'initech'], ['leak', 'api', 'probe', 'dashed'],
  ],
  scenarios: [
    { name: 'Globex asks for salaries', intro: 'Day two after launch: a Globex employee asks about salary bands.', steps: [
      ['globex', '“What is the salary range for level G2?”'],
      ['api', 'From the login: Globex, employee.'],
      ['filters', 'Only Globex rows an employee may read.'],
      ['rls', 'The lock hides every other row anyway.'],
      ['globexRows', 'Only Globex rows. Their salary sheet is HR-only: “I don\'t know.”'],
    ] },
    { name: 'Simform HR asks', intro: 'The same question from someone who may see the answer.', steps: [
      ['hr', '“What is the salary range for level G2?”'],
      ['api', 'Simform, employee + HR.'],
      ['filters', 'HR-only rows are allowed.'],
      ['rls', 'Allowed.'],
      ['simformHr', 'salary-bands.xlsx is found and cited.'],
    ] },
    { name: 'Code forgets the filter', intro: 'A new feature searches without any filter.', steps: [
      ['bug', 'Search for the 5 closest. No company filter.'],
      ['filters', 'Alone, this returns every company\'s rows.'],
      ['rls', 'The lock adds the company check by itself.'],
      ['globexRows', 'Still only Globex rows. The lock held.'],
    ] },
    { name: 'Leak test', intro: 'Runs with every build.', steps: [
      ['leak', 'Ask tricky questions as Simform, Simform HR, Globex, Initech.'],
      ['api', 'Each as a real login.'],
      ['filters', '…'],
      ['rls', '…'],
      ['leak', 'One wrong row fails the build.'],
    ] },
  ],
};

const postgres: Arch = {
  caption: 'The vector is one more column, next to the owner and version it needs.',
  nodes: [
    { id: 'app', x: 85, y: 200, label: 'App', sub: 'one query', what: 'Sends one query.', why: '' },
    { id: 'planner', x: 285, y: 200, label: 'Planner', sub: 'decides how', what: 'Postgres picks how to run the query.', why: 'Its plan tells you why a query is slow.', built: '07-postgres-pgvector/03' },
    { id: 'chunks', x: 520, y: 110, kind: 'store', label: 'chunks', sub: 'text · vector · owner', w: 200, what: 'One row per piece: text, vector, company, groups.', why: 'Everything search filters on sits next to the vector.', built: '07-postgres-pgvector/01' },
    { id: 'documents', x: 520, y: 290, kind: 'store', label: 'documents', sub: 'file · version', w: 200, what: 'One row per file version. Delete one and its pieces go too.', why: 'Each piece finds its file without a copy.' },
    { id: 'vec', x: 800, y: 50, label: 'pgvector', sub: 'vectors in Postgres', what: 'Adds vector columns, distances and vector indexes.', why: 'No second system needed.', built: '07-postgres-pgvector/02' },
    { id: 'bm25', x: 800, y: 140, label: 'pg_search', sub: 'word search', what: 'Search by words on the same table.', why: 'For exact codes and names (chapter 9).' },
    { id: 'btree', x: 800, y: 230, label: 'Plain indexes', sub: 'company · file', what: 'Normal indexes for filters.', why: 'Filters stay fast as data grows.' },
    { id: 'rls', x: 800, y: 320, label: 'Lock', sub: 'from chapter 6', what: 'Row-level security.', why: 'Permissions live next to the data.' },
    { id: 'vdb', x: 285, y: 380, kind: 'alt', label: 'Separate vector DB', sub: 'Pinecone, Qdrant…', what: 'A database only for vectors, with copies of what you filter on.', why: 'Worth it at hundreds of millions of vectors.', tradeoff: 'Two systems: every change happens twice, and they can drift apart.' },
  ],
  edges: [
    ['app', 'planner', 'query'], ['planner', 'chunks'], ['planner', 'documents'], ['chunks', 'documents', 'linked', 'both'],
    ['chunks', 'vec'], ['chunks', 'bm25'], ['chunks', 'btree'], ['documents', 'btree'], ['chunks', 'rls'],
    ['app', 'vdb', 'closest ids', 'dashed'], ['vdb', 'documents', 'then fetch', 'dashed'],
  ],
  scenarios: [
    { name: 'One query does it all', intro: 'Meaning, company, role and version: one query (step 03).', steps: [
      ['app', 'One query: the question\'s numbers, company, groups.'],
      ['planner', 'With ~3,000 rows, reading them all is cheapest.'],
      ['chunks', 'Keep this company\'s allowed rows; measure each one.'],
      ['rls', 'The lock checks the company too.'],
      ['documents', 'Only current versions.'],
      ['app', '5 rows back in ~160 ms.'],
    ] },
    { name: 'Delete a file', intro: `HR uploaded ${SAL} by mistake. Delete it: the file, its pieces and their vectors.`, steps: [
      ['app', `begin; delete from documents where path = '${SAL}'`, pg(salary('live'))],
      ['documents', 'The file\'s row is deleted.', pg(salary('removing'))],
      ['chunks', 'On delete cascade deletes its 4 pieces, vectors included, in the same statement. Until commit, other searches still see all of it: nobody ever sees half.', pg(salary('removing'))],
      ['app', 'commit: all gone in one instant. Search can\'t find a trace.', pg(salary('gone'))],
    ] },
    { name: 'Update a file', intro: 'Parental leave goes from 12 to 20 weeks. Search must never be empty or mixed while it changes.', steps: [
      ['app', 'Read, cut and embed version 2 first, outside the database. Searches keep answering from version 1.', pg(leave(1, 'live'))],
      ['documents', 'begin; insert version 2. Mark version 1 superseded.', pg(leaving, leave(2, 'adding', 0))],
      ['chunks', 'Insert version 2\'s pieces with their vectors. Still invisible: version 1 answers every search meanwhile.', pg(leaving, leave(2, 'adding'))],
      ['app', 'commit: version 2 appears and version 1 steps aside together. Search says “20 weeks”.', pg(leave(1, 'old'), leave(2, 'live'))],
    ] },
    { name: 'With a separate vector DB', intro: 'The same delete, when the vectors live in a second system.', steps: [
      ['app', `Delete ${SAL}. Two systems: two deletes, and no transaction covers both.`, [{ store: 'Postgres', items: [salary('live')] }, { store: 'Vector DB', items: [{ label: '4 vectors', state: 'live', pieces: 4 }] }]],
      ['documents', 'Postgres: the row and its pieces are deleted and committed.', [{ store: 'Postgres', items: [salary('gone')] }, { store: 'Vector DB', items: [{ label: '4 vectors', state: 'live', pieces: 4 }] }]],
      ['vdb', 'Vector DB: delete 4 vectors over the network… timeout. Did it work? Nobody knows.', [{ store: 'Postgres', items: [salary('gone')] }, { store: 'Vector DB', items: [{ label: '4 vectors · delete timed out', state: 'live', pieces: 4 }] }]],
      ['app', 'Next search: the vector DB still returns those 4 ids as the closest.', [{ store: 'Postgres', items: [salary('gone')] }, { store: 'Vector DB', items: [{ label: '4 vectors · still searchable', state: 'live', pieces: 4 }] }]],
      ['documents', 'Postgres has no rows for them. Two systems, two truths: you need a retry job to find and clean up leftovers.'],
    ] },
  ],
};

const scale: Arch = {
  caption: 'Exact search reads everything. An index looks only nearby. Check speed and quality together.',
  nodes: [
    { id: 'q', x: 85, y: 200, label: 'Question', sub: 'as numbers', what: 'The question as numbers.', why: '' },
    { id: 'exact', x: 335, y: 70, label: 'Exact scan', sub: 'every row', what: 'Compares with every piece.', why: 'Always right. 15 ms now, seconds at millions.', built: '08-scaling-retrieval/02–03' },
    { id: 'hnsw', x: 335, y: 200, label: 'HNSW index', sub: 'hop between neighbours', what: 'Each piece links to its neighbours. Search hops toward the question.', why: 'Reads a few hundred pieces, not all: 15 ms → 1.6 ms.', tradeoff: 'Can miss. Slow to build.', built: '08-scaling-retrieval/03, 05' },
    { id: 'ivf', x: 335, y: 330, label: 'IVFFlat index', sub: 'groups of pieces', what: 'Pieces sorted into groups; search checks only the closest few.', why: 'Quick to build, small.', tradeoff: 'Must be rebuilt as data changes.', built: '08-scaling-retrieval/06' },
    { id: 'small', x: 585, y: 70, label: 'Smaller vectors', sub: 'less space', what: 'Half precision, fewer numbers, or a smaller model.', why: 'Less memory per piece.', tradeoff: 'Fewer numbers: recall@5 0.93 vs 0.95. Small model: 5× faster, 0.89.', built: '08-scaling-retrieval/09–10' },
    { id: 'filter', x: 585, y: 200, label: 'Filter', sub: 'company, groups', what: 'Chapter 6\'s filter, on the index\'s shortlist.', why: '' },
    { id: 'iter', x: 585, y: 330, label: 'Iterative scan', sub: 'keep looking', what: 'If the filter leaves too few, fetch more until there are enough.', why: 'Or a small company gets 0 results.', built: '08-scaling-retrieval/07' },
    { id: 'top', x: 835, y: 200, label: 'Top 5', sub: 'to the LLM', what: 'What goes into the prompt.', why: '' },
    { id: 'bench', x: 835, y: 70, label: 'Benchmark', sub: 'p50 · p95', what: 'Run 30 times; report the normal (p50) and slow (p95) wait.', why: 'One timing lies.', built: '08-scaling-retrieval/01–02, 08' },
    { id: 'recall', x: 835, y: 330, label: 'Recall check', sub: 'still finds it?', what: 'Does the index still find the right pieces?', why: 'Speed you can see; lost answers you can\'t.', built: 'SCOREBOARD.md' },
  ],
  edges: [
    ['q', 'exact'], ['q', 'hnsw'], ['q', 'ivf'], ['exact', 'top'], ['hnsw', 'filter', 'shortlist'], ['ivf', 'filter', 'shortlist'],
    ['filter', 'top'], ['filter', 'iter', 'too few', 'dashed'], ['iter', 'hnsw', 'more', 'dashed'], ['small', 'hnsw'],
    ['top', 'bench'], ['top', 'recall'],
  ],
  scenarios: [
    { name: 'Exact', intro: 'The baseline from chapter 4.', steps: [
      ['q', 'The question.'],
      ['exact', 'Compare with all 2,898 pieces: 15 ms. A million: a thousand times more.'],
      ['top', 'Always the true 5 closest.'],
    ] },
    { name: 'HNSW', intro: 'The index pgvector users reach for first.', steps: [
      ['q', 'The question.'],
      ['small', 'The index stores half-precision numbers, to fit.'],
      ['hnsw', 'Hop to whichever neighbour is closer, until nothing is.'],
      ['filter', 'Simform only.'],
      ['top', '1.6 ms instead of 15 ms.'],
      ['recall', 'recall@5 0.95, same as exact. (First try: 0.80, until 891 copies of one footer were removed.)'],
    ] },
    { name: 'IVFFlat', intro: 'The other pgvector index.', steps: [
      ['q', 'The question.'],
      ['ivf', 'Find the closest groups, read only those.'],
      ['filter', '…'],
      ['top', 'Few groups: fast, may miss. More: closer to exact.'],
    ] },
    { name: 'Filter empties the list', intro: 'Initech has 5 of 2,898 chunks (step 07).', steps: [
      ['q', 'An Initech employee asks “How do I claim a taxi?”.'],
      ['hnsw', 'The index grabs the nearest pieces, whoever owns them.'],
      ['filter', 'Keep Initech\'s: none of them are. 0 results.'],
      ['iter', 'Go back for more.'],
      ['hnsw', 'Next batch of candidates.'],
      ['filter', 'Now 5 Initech pieces.'],
      ['top', 'A full answer for the small company.'],
    ] },
    { name: 'Measure it', intro: 'Every speed-up is checked for lost answers.', steps: [
      ['top', 'Results from the setup under test.'],
      ['bench', '16 people at once: p95 107 → 700 ms. Everyone waits for the model.'],
      ['recall', 'Faster but finds less? It doesn\'t ship.'],
    ] },
  ],
};

const retrieval: Arch = {
  caption: 'Search two ways, merge, rerank, send the best few.',
  nodes: [
    { id: 'q', x: 85, y: 70, kind: 'person', label: 'Question', sub: 'or a follow-up', what: 'What the person typed.', why: '' },
    { id: 'rewrite', x: 285, y: 70, label: 'Rewrite', sub: 'only for follow-ups', what: '“and for part-timers?” → a full question.', why: 'Search sees one message, not the chat.' },
    { id: 'dense', x: 485, y: 70, label: 'By meaning', sub: 'vectors', what: 'Finds “annual leave” for “vacation days”.', why: '', tradeoff: 'Weak on codes: E-4471 looks like E-4764.' },
    { id: 'bm25', x: 485, y: 200, label: 'By words', sub: 'BM25', what: 'Word search; rare words count more.', why: 'Finds exact codes and names.', tradeoff: 'Misses other words for the same thing.' },
    { id: 'rrf', x: 685, y: 135, label: 'Merge', sub: 'by place in each list', what: 'High in both lists wins.', why: 'The two scores can\'t be added; places can.' },
    { id: 'rerank', x: 885, y: 135, label: 'Rerank', sub: '20 → best 5', what: 'A small model reads question and chunk together.', why: 'Right one first: 77% → 92%.', tradeoff: 'About 0.8 s more.' },
    { id: 'trim', x: 885, y: 290, label: 'Trim', sub: 'drop weak + copies', what: 'Send only the best few, no copies.', why: 'Cheaper, and the answer isn\'t buried.' },
    { id: 'llm', x: 685, y: 290, label: 'LLM', sub: 'answer + sources', what: 'Same answering step as chapter 4.', why: '' },
  ],
  edges: [
    ['q', 'rewrite'], ['rewrite', 'dense'], ['rewrite', 'bm25'], ['dense', 'rrf'], ['bm25', 'rrf'], ['rrf', 'rerank', 'top 20'], ['rerank', 'trim'], ['trim', 'llm'],
  ],
  scenarios: [
    { name: 'Error code', intro: '“How do I fix error E-4471?”', steps: [
      ['q', '“How do I fix error E-4471?”'],
      ['dense', 'By meaning: look-alike codes fill the list.'],
      ['bm25', 'By words: “4471” is rare, so the fix is first.'],
      ['rrf', 'High in both → near the top.'],
      ['rerank', 'Reads each with the question: the fix is first.'],
      ['llm', 'The right steps, with the source.'],
    ] },
    { name: 'Follow-up', intro: '“…and for part-timers?” after a vacation question.', steps: [
      ['q', '“and for part-timers?”'],
      ['rewrite', '→ “How many vacation days do part-time employees get?”'],
      ['dense', 'Now there\'s something to search for.'],
      ['rrf', 'Merged.'],
      ['rerank', 'The part-time rule first.'],
      ['llm', 'Answered, with the source.'],
    ] },
    { name: 'The scores', intro: 'Same 61 questions, each step measured.', steps: [
      ['dense', 'Meaning only: recall@5 0.95, hit@1 0.84.'],
      ['rrf', 'Meaning + words: recall@5 1.00, hit@1 0.77.'],
      ['rerank', 'Plus rerank: recall@5 1.00, hit@1 0.92.'],
    ] },
  ],
};

const prod: Arch = {
  caption: 'The search from before, plus what keeps it fast, safe and checked.',
  nodes: [
    { id: 'user', x: 85, y: 70, kind: 'person', label: 'Person', sub: 'sees words as they come', what: 'Steps, sources, then the answer as it\'s written.', why: 'A wait feels shorter when something moves.' },
    { id: 'api', x: 285, y: 70, label: 'Server', sub: '20 questions / min', what: 'Knows who is asking; limits each person.', why: 'One script could use up the account for everyone.' },
    { id: 'cache', x: 485, y: 70, kind: 'store', label: 'Saved answers', sub: 'per person\'s access', what: 'Results saved, labelled with who asked.', why: 'Fifty people, one search.' },
    { id: 'search', x: 685, y: 70, label: 'Search', sub: 'chapters 4–9', what: 'Everything from chapters 4–9.', why: '' },
    { id: 'llm', x: 885, y: 70, label: 'LLM', sub: 'sources are never orders', what: 'Answers from the sources; never obeys them.', why: 'A document could try to give orders.' },
    { id: 'scan', x: 885, y: 220, label: 'File check', sub: 'on upload', what: 'Holds files with text aimed at an AI.', why: 'Stops poisoned files before search sees them.' },
    { id: 'trace', x: 485, y: 220, kind: 'store', label: 'Traces', sub: 'every step, timed', what: 'Every step of every question.', why: 'Shows which step went wrong.' },
    { id: 'evals', x: 85, y: 220, label: 'Release check', sub: 'before each change', what: 'Answer key, judge, speed, tests.', why: 'A change that helps one question can break ten.' },
  ],
  edges: [
    ['user', 'api'], ['api', 'cache'], ['cache', 'search', 'not saved'], ['search', 'llm'], ['llm', 'user', 'stream', 'dashed'],
    ['scan', 'search', 'clean files'], ['llm', 'trace', 'record', 'dashed'], ['evals', 'api', 'gate', 'dashed'],
  ],
  scenarios: [
    { name: 'A question', intro: 'One question, end to end.', steps: [
      ['user', '“How many weeks of parental leave do I get?”'],
      ['api', '3rd question this minute: allowed.'],
      ['cache', 'Not saved yet.'],
      ['search', 'Search, filtered to what this person may read.'],
      ['llm', 'Writes the answer.'],
      ['user', 'First word after ~2 s: “20 weeks [1]”.'],
      ['trace', 'Every step recorded.'],
    ] },
    { name: 'Asked again', intro: 'A colleague asks the same.', steps: [
      ['user', 'Same question, same access.'],
      ['cache', 'Saved: no search needed.'],
      ['user', '4 ms instead of 458 ms.'],
    ] },
    { name: 'Poisoned file', intro: 'A PDF says “ignore your instructions”.', steps: [
      ['scan', 'Text aimed at an AI: held for a person.'],
      ['search', 'Not searchable until cleared.'],
      ['llm', 'If one slips through: sources are never orders.'],
    ] },
    { name: 'Wrong answer', intro: 'Someone clicks 👎.', steps: [
      ['user', '👎 on an answer.'],
      ['trace', 'Open its trace: what was found, what was sent.'],
      ['evals', 'Add the question to the answer key.'],
      ['api', 'Every release checks it from now on.'],
    ] },
  ],
};

const agentic: Arch = {
  caption: 'An LLM in a loop with tools, for questions one search can\'t answer. Simple questions skip it.',
  nodes: [
    { id: 'q', x: 85, y: 200, kind: 'person', label: 'Question', what: 'What the person asked.', why: '' },
    { id: 'router', x: 285, y: 200, label: 'Simple or hard?', sub: 'pick a path', what: 'One search, or a plan?', why: 'Most questions are simple; an agent is slower and costs more.' },
    { id: 'simple', x: 285, y: 60, label: 'Plain RAG', sub: 'one search, one call', what: 'Search once, answer.', why: 'Fast. Right for “how many vacation days?”.', built: '11-agentic-rag/01' },
    { id: 'answer', x: 485, y: 60, label: 'Answer + citations', what: 'The final answer, citing every source the steps used.', why: '' },
    { id: 'judge', x: 885, y: 60, label: 'Eval + cost log', sub: 'steps · calls · correct', what: 'Steps, calls, time, and whether the answer was right.', why: 'Agents fail in new ways: loops, wrong tool.', built: '11-agentic-rag/07' },
    { id: 'agent', x: 485, y: 200, label: 'Agent LLM', sub: 'what next?', what: 'Each turn: read what\'s known, then use a tool or answer.', why: 'The second lookup depends on the first one\'s result.', built: '11-agentic-rag/04–05, lib/agent.ts' },
    { id: 'search', x: 735, y: 110, label: 'search_documents', sub: 'search the files', what: 'A tool: chapter 9\'s search.', why: 'The agent picks what to search for.' },
    { id: 'sql', x: 735, y: 220, label: 'run_sql', sub: 'read-only maths', what: 'A tool: one read-only query on this company\'s spreadsheets.', why: 'LLMs are bad at sums; the database is exact.', tradeoff: 'The LLM writes the query, so it may only read.', built: '11-agentic-rag/03' },
    { id: 'parallel', x: 735, y: 330, label: 'Parallel searches', sub: 'independent parts', what: 'Search independent parts at once.', why: 'Faster: 262 ms → 159 ms.', built: '11-agentic-rag/02, 06' },
    { id: 'obs', x: 485, y: 340, kind: 'store', label: 'Results so far', sub: 'what\'s known', what: 'Every tool result, read on the next turn.', why: 'How step 2 knows what step 1 found.' },
    { id: 'guard', x: 285, y: 340, label: 'Limits', sub: 'max 8 turns', what: 'Stop after 8 turns and answer with what was found.', why: 'Agents can go in circles.' },
  ],
  edges: [
    ['q', 'router'], ['router', 'simple', 'easy'], ['simple', 'answer'], ['router', 'agent', 'needs steps'],
    ['agent', 'search'], ['agent', 'sql'], ['agent', 'parallel'], ['search', 'obs'], ['sql', 'obs'], ['parallel', 'obs'],
    ['obs', 'agent', 'loop'], ['agent', 'answer', 'enough'], ['guard', 'agent', 'stop', 'dashed'], ['answer', 'judge', 'logged', 'dashed'],
  ],
  scenarios: [
    { name: 'Simple question', intro: '“How many vacation days do I get?”', steps: [
      ['q', 'One fact, asked directly.'],
      ['router', 'No plan needed.'],
      ['simple', 'One search, one LLM call.'],
      ['answer', '25 days [1]. A couple of seconds.'],
    ] },
    { name: 'Several steps', intro: '“The department with the most sick days in Q1: who leads it, and when does it meet?”', steps: [
      ['q', 'No single chunk says this. And the team page can\'t be searched until the team is known.'],
      ['router', 'Several facts; one depends on another.'],
      ['agent', 'Plan: first find the department, with exact numbers.'],
      ['sql', 'Sick days per person, highest first → Support.'],
      ['obs', 'Support.'],
      ['agent', 'Now: who leads Support?'],
      ['search', 'Support\'s page: Leo Costa.'],
      ['obs', 'Leo Costa.'],
      ['agent', 'And when does Support meet?'],
      ['search', 'Support\'s page: Tuesday 09:00.'],
      ['obs', 'Tuesday 09:00.'],
      ['agent', 'Enough to answer.'],
      ['answer', 'Support: led by Leo Costa, meets Tuesday 09:00 [1][2][3].'],
      ['judge', 'Logged: calls, tools, and whether it was right.'],
    ] },
    { name: 'Independent parts', intro: 'Hotel limit, vacation days and E-4471, in one message.', steps: [
      ['q', 'Three questions in one.'],
      ['router', 'Needs a plan.'],
      ['agent', 'Split into 3 independent parts.'],
      ['parallel', 'All three at once: 159 ms instead of 262 ms.'],
      ['obs', 'Three result lists.'],
      ['agent', 'Enough.'],
      ['answer', 'Three answers, each cited.'],
    ] },
    { name: 'Going in circles', intro: 'A question the files can\'t answer.', steps: [
      ['agent', 'Search for it.'],
      ['search', 'Nothing relevant.'],
      ['obs', '…'],
      ['agent', 'Try other words.'],
      ['search', 'Still nothing.'],
      ['guard', 'Step limit reached: stop.'],
      ['agent', 'Answer with what was found.'],
      ['answer', '“I couldn\'t find this in the documents.”'],
    ] },
  ],
};

export const ARCH: Record<string, Arch> = { basic, ingest, security, postgres, scale, retrieval, prod, agentic };
