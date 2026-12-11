// It forgets you: the app sends the chat
// Leo sends three messages. Print the exact request each turn sends, once from an app that sends only the new message, once from one that sends the whole chat.
// Needs nothing: runs on Node alone. The model is a simulated one that, like a real one, can only use what's in the request.
import { runChat } from '../../lib/limits.ts';

for (const whole of [false, true]) {
  console.log(`\n========== App ${whole ? 'B sends the whole chat' : 'A sends only the new message'} ==========`);
  runChat(whole).forEach((turn, i) => {
    console.log(`\n— turn ${i + 1}: the request (≈${turn.tokens} tokens) —`);
    console.log(JSON.stringify({ messages: turn.request }, null, 2));
    console.log(`reply: ${turn.reply}`);
  });
}
console.log(`
The model is the same in both apps. App A's model never saw “I'm Leo”, so it can't know.
App B's request grows every turn: the model doesn't remember, the app re-sends everything.`);
