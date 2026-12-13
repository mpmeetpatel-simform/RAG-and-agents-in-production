// ① The upload that froze
// SimAI v1 indexes an upload inside the web request. Noor sends 3,000 files; the page gives up long before the end.
// A real HTTP server and a real request. The work is pretend: 20 ms per file stands in for read + cut + embed
// (the real thing is much slower: see how long chapter 4's step 3 took per file). Needs nothing running.
import { createServer } from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { noorsUpload } from '../../data/make-legal.ts';

const files = await noorsUpload();
const GIVE_UP = 5_000; // a gateway like nginx gives up after 60 s by default; here, after 5 s

// The v1 server: index every file, then answer. Nothing goes back to the page until the very end.
let done = 0, pageGone = false;
const server = createServer(async (req, res) => {
  res.on('close', () => { if (!res.writableEnded) pageGone = true; });
  for (const _ of files) { await sleep(20); done++; } // pretend: read → cut → embed → store
  res.end(`${files.length} files indexed`);
});
await new Promise<void>(ok => server.listen(0, ok));
const port = (server.address() as { port: number }).port;

console.log(`Noor uploads ${files.length.toLocaleString('en')} contracts. The page waits for the answer…\n`);
const started = performance.now();
const ticker = setInterval(() => console.log(`  ${((performance.now() - started) / 1000).toFixed(0)} s   page: still spinning   server: ${done} files done`), 1000);
try {
  await fetch(`http://localhost:${port}/upload`, { method: 'POST', signal: AbortSignal.timeout(GIVE_UP) });
} catch {
  clearInterval(ticker);
  console.log(`\n✗ After ${GIVE_UP / 1000} s the page gives up: “504 Gateway Timeout”. Noor sees an error.`);
}
const atCut = done;
await sleep(100);
console.log(`  Files done at that moment: ${atCut}. Was the server told the page left? ${pageGone ? 'Yes. It carries on anyway.' : 'No.'}`);

await sleep(2_000);
console.log(`\n2 s later, the server is still working, in the dark: ${done} files done.`);
console.log('Nobody is waiting for its answer. Noor thinks it failed, so she uploads all 3,000 again.\n');
console.log(`Which files made it in? ${done} of ${files.length.toLocaleString('en')}, for now. Only this server's memory knows,`);
console.log('and a restart wipes that. The fix: answer at once, and do the work somewhere else (step 2).');
process.exit(0);
