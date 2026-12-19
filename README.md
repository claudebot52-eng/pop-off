# Pop Off

Two-player answer-chain trivia for phones. Take turns naming answers to one prompt, no repeats, rarer answers score more,
balloon pops on you = lose a life, 600 points = extra life, last one standing wins.

- Online: one player taps **Create game**, sends the 5-letter code or invite link, the other joins. Phones link directly (PeerJS relay, no accounts, no server of ours).
- Same phone: pass and play.
- "Should count?": if a right answer is missing from a list, the other player can accept it.

Add prompts in `data/*.js`: `{ t: 'Topic', q: 'Prompt', p: 1 /* people: surname alone ok */, a: ['Answer|alias', ...] }`, common answers first, rare last.

Checks: `node tests/lint.js`, `node tests/engine.test.js`, `python tests/online.py <outdir>` (two simulated phones, needs a local server on port 8766).
Deploy: `./deploy.sh`.

## Version 3 (2026-12-19)

- Up to 4 players in one room. Game starts by itself 3 seconds after the last arrival. Late arrivals join at the next round; a fifth device only watches.
- Host = first device there. If it goes away another device carries on from its copy; a reload on any device returns to the same game (state kept in localStorage `popoff_live`).
- Rule switches on the home screen (`S.cfg`): steal, power-ups (freeze / skip / peek), streak bonus, sudden death, loser picks topic, picture rounds. Online, the most recently changed settings among the players are used.
- Picture rounds: `js/pics.js` (flag list) + `img/flags/<code>.png` (from flagcdn.com, 320 px). Every fourth round.
- Banter: reactions and one-liners (relay topic `b`), a personal line shown when someone else pops.
- All-time record per room / vs computer / same phone, kept on each device (`popoff_rec_*`).
- Relay topics now `popoff3/<room>/{hi,s,k,a,b,bye}`: `s` full state, `k` light clock + typing tick.
- Tests: `node tests/engine.test.js`, `tests/look.py <out>` (solo, all features), `tests/online.py <out> [url]` (2 to 5 simulated phones).
