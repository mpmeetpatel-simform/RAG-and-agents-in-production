// Rate limits
// One user sends 25 questions in a burst. The first 20 go through; the rest are told when to try again.
import { allow } from '../../lib/cache.ts';

const user = `demo-${Date.now()}`; // a fresh user each run
let ok = 0, refused = 0, retryIn = 0;
for (let i = 1; i <= 25; i++) {
  const r = await allow(user, 20, 60);
  if (r.ok) ok++; else { refused++; retryIn = r.retryIn; }
  if (i === 20 || i === 21) console.log(`  request ${i}: ${r.ok ? 'allowed' : `refused, try again in ${r.retryIn} s`}`);
}
console.log(`\n25 requests in a burst: ${ok} allowed, ${refused} refused (retry in ${retryIn} s).`);
console.log('The app does the same: 20 questions per minute per user, then HTTP 429 “Too many requests”.');
process.exit(0);
