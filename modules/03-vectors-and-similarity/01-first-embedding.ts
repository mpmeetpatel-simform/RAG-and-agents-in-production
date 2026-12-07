// Your first embedding
// Turn one sentence into numbers. Look at how many there are.
//
// Needs: the Embedder (Qwen3-Embedding-4B on port 8082). Start it on the app's Setup page.
import '../../lib/env.ts'; // reads .env (the URLs of the local models)
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { embed } from 'ai';

// The embedding model runs on your Mac and speaks the same API as OpenAI.
const local = createOpenAICompatible({ name: 'local', baseURL: process.env.EMBED_URL ?? 'http://localhost:8082/v1' });
const model = local.embeddingModel(process.env.EMBED_MODEL ?? 'qwen3-embedding-4b');

const text = 'How many vacation days do I get?';

const started = performance.now();
const { embedding } = await embed({ model, value: text });
const ms = Math.round(performance.now() - started);

console.log(`text:       "${text}"`);
console.log(`dimensions: ${embedding.length}`);
console.log(`first 6:    [${embedding.slice(0, 6).map(n => n.toFixed(4)).join(', ')}]`);
console.log(`took:       ${ms} ms`);

// From now on we use the helper in lib/ai.ts, which does exactly this:
//   import { embed } from '../../lib/ai.ts';   const [vector] = await embed([text]);
