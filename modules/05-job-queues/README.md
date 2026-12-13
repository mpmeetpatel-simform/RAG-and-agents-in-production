# Job queues: every file, every change

> Every team sends files, all day: thousands at once, the same file twice, new versions, copies, deletions. A queue takes them all, the page never waits, and SimAI holds each file once, as it is now.

Arjun: “Now the **whole company**.” Every team uploads to SimAI, all day. First in line: **Noor**, who runs Legal.

## A day of files

**What arrives at SimAI on a normal day?**

```viz
day-of-files
```

- Chapter 4's code was built for one folder, indexed once.
- Two fixes: do the work **later**, in the background. And ask **one question** of every file.

## What an upload costs

**Start with the biggest: what happens when Noor uploads 3,000 contracts?**

```viz
upload-today
```

- Every file goes through chapter 4's four steps: about **1 second** each.
- 3,000 files: about **50 minutes**, while the page waits.

## The page gives up

**Can a page wait 50 minutes?**

```viz
frozen-upload
```

- No. After about a minute, the page gives up with an error.
- The server keeps going, but nobody knows **which files made it in**.

## Do the work later

**How does a busy restaurant never keep you waiting at the counter?**

> **Everyday example:** the waiter writes your order on a ticket and comes back to you at once. The cooks take the tickets, one by one.

```viz
pipeline-worker
```

- **Job**: one file to index. (The ticket.)
- **Queue**: the jobs waiting, oldest first. (The row of tickets.)
- **Worker**: a program that takes a job and runs the four steps. (The cook.)

## In code: BullMQ

**What does that look like?** **BullMQ** is a library that gives you the queue and the workers.

```ts
// The upload page: one job per file, then answer at once.
const queue = new Queue('index', { connection });
await queue.addBulk(files.map(file => ({ name: 'index', data: { file } })));

// The worker: its own program. Inside, chapter 4's four steps.
new Worker('index', job => syncFile(job.data), { connection });
```

- `addBulk` is the upload. `new Worker` is the cook.
- `syncFile` runs chapter 4's read → cut → embed → store, when the file needs it. More on that soon.

## Where the queue lives: Redis

**If the app restarts, are the jobs lost?**

> **Everyday example:** a whiteboard in the hallway. Every program can see it, and it's still there after the app restarts.

```viz
redis-keys
```

- **Redis**: a small, fast database every program can reach. BullMQ keeps the queue in it.
- A job sits in one list at a time: **wait → active → completed**, or **failed**.

## More workers

**One worker: 50 minutes. Ten workers: 5?**

> **Everyday example:** more cooks help, until they all wait for the same four stoves.

```viz
workers
```

- More workers help until the **embedding model** is full.
- After that, extra workers just wait.

## Every file, one question

**Uploaded twice, edited, copied, deleted: what should the worker do?**

```viz
file-cases
```

- **Fingerprint**: a short code made from a file's bytes. Same bytes, same code. One letter changed, a new code.
- SimAI keeps a **file list** in Redis: every name, with its fingerprint.
- Only **bytes never seen** are embedded. Everything else is a quick lookup.

## In code: one question

**What does the worker run for each job?**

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
- The full version: `syncFile` in `lib/background.ts`. Step 5 runs every case on Redis and Qdrant.

## When a file fails

**One contract is a broken PDF. What happens to the other 2,999?**

```viz
retries
```

- Each file is its own job, so one bad file can't stop the rest.
- A failed job is **tried again**, after 1 s, then 2 s. After 3 tries it goes to the **failed list**, with the reason.

## When a worker crashes

**A worker crashes halfway through a file. Is the file lost?**

```viz
crash
```

- No. The job goes **back in the queue**, and another worker does it.
- Doing a file twice is safe: storing it **replaces** the old copy.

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

Every contract is in. Then Noor asks about a **scanned** contract, and SimAI finds nothing: the scan came out **empty**. In isn't the same as read well.
