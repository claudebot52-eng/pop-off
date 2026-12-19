# Pop Off

Two-player answer-chain trivia for phones. Take turns naming answers to one prompt, no repeats, rarer answers score more,
balloon pops on you = lose a life, 600 points = extra life, last one standing wins.

- Online: one player taps **Create game**, sends the 5-letter code or invite link, the other joins. Phones link directly (PeerJS relay, no accounts, no server of ours).
- Same phone: pass and play.
- "Should count?": if a right answer is missing from a list, the other player can accept it.

Add prompts in `data/*.js`: `{ t: 'Topic', q: 'Prompt', p: 1 /* people: surname alone ok */, a: ['Answer|alias', ...] }`, common answers first, rare last.

Checks: `node tests/lint.js`, `node tests/engine.test.js`, `python tests/online.py <outdir>` (two simulated phones, needs a local server on port 8766).
Deploy: `./deploy.sh`.
