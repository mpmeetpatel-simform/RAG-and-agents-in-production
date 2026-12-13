# Job queues: every file, every change

> Every team sends files, all day: thousands at once, the same file twice, new versions, copies, deletions. A queue takes them all, the page never waits, and SimAI holds each file once, as it is now.

Arjun: “Now the **whole company**.” Every team uploads to SimAI, all day. First in line: **Noor**, who runs Legal.

## A day of files

**What arrives at SimAI on a normal day?**

```viz
day-of-files
```

- Chapter 4's code indexes every file **while the page waits**: about 1 second a file. Noor's 3,000 contracts take about **50 minutes**, and the page gives up after **1 minute**.
- Two fixes: do the work **later**, in the background. And ask **one question** of every file.

## Take the order, cook later

**How does a busy restaurant never keep you waiting?**

> **Everyday example:** the waiter writes your order on a ticket and comes back to you at once. Cooks take the tickets, oldest first. A burnt dish is cooked again; if a cook goes home, another cook takes the ticket.

```viz
job-board
```

- **Job**: one file to index (the ticket). **Queue**: the jobs waiting (the row of tickets). **Worker**: a program that takes a job and runs chapter 4's four steps (the cook).
- **Retry**: a job that fails is tried again after 1 s, then 2 s. After 3 tries it goes to the **failed list**, with the reason. One bad file never stops the rest.
- **Lock**: a worker keeps renewing it while it works. If the worker dies, the lock runs out and the job goes back in the queue.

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

## More workers

**One worker: 50 minutes. Ten workers: 5?**

> **Everyday example:** more cooks help, until they all wait for the same four stoves.

```viz
workers
```

- More workers help until the **embedding model** is full. After that, extra workers just wait.

## Every file, one question

**Uploaded twice, edited, copied, deleted: what should the worker do?**

```viz
file-cases
```

- **Fingerprint**: a short code made from a file's bytes. Same bytes, same code. One letter changed, a new code.
- SimAI keeps a **file list** in Redis: every name, with its fingerprint.
- Only **bytes never seen** are embedded. Everything else is a quick lookup.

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
- The 30 copies are **not embedded**. The 3 broken PDFs end in the **failed list**, with the reason.
- Then press **Upload all again**: every job runs, and nothing is embedded twice.
- Try it for real: **Playground → 5 · Job queues**. Upload, edit, copy and delete files, and ask its chat.

## SimAI so far, and the next problem

```viz
simai 5
```

Every team's files are in, and so is everything else on the shared drive: **Leo's January payslip** too. SimAI v2 answers anyone, from any file. On Monday, Aman, who has no payslip yet, asks: “What is my salary?”
