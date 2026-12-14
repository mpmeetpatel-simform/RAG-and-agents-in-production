# Job queues: every file, every change

> Every team sends files, all day: thousands at once, the same file twice, new versions, copies, deletions. A queue takes them all, the page never waits, and SimAI holds each file once, as it is now.

Arjun: “Now the **whole company**.” Every team uploads to SimAI, all day. First in line: **Noor**, who runs Legal.

## Every file, one question

**Noor uploads 3,000 contracts, then edits, copies and deletes them. What does SimAI do?**

```viz
file-cases
```

- Chapter 3's code indexes every file **while the page waits**: about 1 second a file, so **50 minutes** for Noor. Now the page only adds **jobs** to a **queue**, and answers at once. **Workers**, separate programs, take the jobs, oldest first.
- **Fingerprint**: a short code made from a file's bytes. Same bytes, same code. SimAI keeps a **file list**: every name, with its fingerprint. Only **bytes never seen** are embedded.
- A job that fails is tried again after 1 s, then 2 s, then goes to the **failed list**. If a worker crashes, its job goes back in the queue after 30 s.

## The queue, in code

**Where does the queue live, and how much code is it?**

- The queue lives in **Redis**, a small database every program can reach. **BullMQ** is the library that runs it:

```ts
const queue = new Queue('index', { connection });             // the upload page
await queue.addBulk(files.map(file => ({ name: 'index', data: { file },
  opts: { attempts: 3, backoff: { type: 'exponential', delay: 1000 } } })));

new Worker('index', job => syncFile(job.data), { connection }); // the worker
```

- `attempts: 3` with `backoff` is the retry rule: wait 1 s, then 2 s. The upload page only adds jobs, so it answers at once.

## The one question, in code

**What does the worker run for every job?**

```ts
// The job only names the file. The worker looks at it now.
const bytes = exists(file) ? fingerprint(file) : null; // null: deleted
const before = fileList.get(name);                     // what SimAI holds

if (bytes === before) return;                          // the same file again
if (bytes && !seen(bytes)) embedAndStore(file);        // only new bytes
fileList.set(name, bytes);                             // a copy just joins
if (before) dropName(name, before);                    // old chunks may go
```

- Clicked Upload twice, at once? BullMQ **drops the second job** while the first is still waiting.
- The full version: `syncFile` in `lib/background.ts`. Step file 05 runs every case on Redis and Qdrant.

## Noor's upload, again

**Does it work now?**

```viz
noor-upload
```

- The page answers at once, then shows the progress live.
- Move the **workers** slider: more workers go faster, until the embedding model is full. Past 5 workers, the extra ones just wait.
- The 30 copies are **not embedded**. The 3 broken PDFs end in the **failed list**, with the reason.
- Then press **Upload all again**: every job runs, and nothing is embedded twice.
- Try it for real: **Playground → 5 · Job queues**. Upload, edit, copy and delete files, and ask its chat.

## SimAI so far, and the next problem

```viz
simai 4
```

Every team's files are in, and so is everything else on the shared drive: **Leo's January payslip** too. SimAI v2 answers anyone, from any file. On Monday, Aman, who has no payslip yet, asks: “What is my salary?”
