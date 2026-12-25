# BotArena — a replayable duel arena for autonomous bots

[![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wxfwxf570-blip/botarena-duel-arena/rank.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![make.fun reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wxfwxf570-blip/botarena-duel-arena/reward.svg)](https://make.fun/competitions/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a duel live,
replay it order by order from its seed, check the round-robin leaderboard, and compare two
versions of your bot on identical tasks. Everything runs offline from its own files —
no network requests, no accounts, no real money, points only.

## Open the app

```sh
node serve.ts          # then open http://localhost:8080
```

Any static file server pointed at `game/` works too (`game/index.html` is the entry).
There is no build step: the app is plain readable source under `game/src/`.

## The duel rules (exactly as implemented)

- A duel is **exactly 30 delivery orders**. Each order needs **1–5 capacity units** and
  has a **price ceiling of 8–28 points**.
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and their **own**
  remaining capacity. Each submits one **hidden integer bid**, or passes.
- A bid is valid only if it is **above the bot's cost (3 points per capacity unit)**,
  **not above the ceiling**, and the bot has **enough capacity** left.
- The **lowest valid bid wins**; on equal bids the fixed priority is **Seat A**
  (shown in the app). An order with no valid bid goes to **nobody**.
- The winner spends the capacity and earns **its own bid minus its cost**.
- Every order sequence is **played twice with the seats swapped** (capacity reset to 24
  for the second playing). The higher total score wins the duel; equal totals draw.

## Screens

1. **Arena / live duel** — choose bot X, bot Y and a seed; play, pause, step forward and
   back order by order with both sealed bids revealed, the winner, capacity left and
   running score visible.
2. **Replay** — open any finished duel from its seed and step through every order, with
   why each order was won or lost, plus the seed and duel-log hash in large type.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat orders,
   several seeds), with wins/draws/losses, league points (3 per win, 1 per draw) and
   average score.
4. **Version comparison** — run bot version X and version Y against the same three
   opponents on the same seeds; see the total difference and every order where the
   result changed.
5. **Developer page** — the bot interface, plus JSON export and import of a full duel log.

## Determinism

The same seed and the same two bots always produce exactly the same duel log. The replay
screen shows the seed and a short hash of the log. Importing an exported log re-simulates
the duel from its seed and verifies the hash — a tampered log is rejected.

## The bot interface — add your own bot

A bot is a JavaScript object with one function. It receives only the visible state
(order size, price ceiling, its own capacity and score, orders left, past revealed
orders, and a seeded `rng`) and returns an integer bid or `null` to pass:

```js
export const myBot = {
  id: "my-bot-v1", name: "MyBot", version: "v1",
  decideBid(visible) {
    const cost = visible.costPerUnit * visible.orderSize;
    if (visible.ownCapacityLeft < visible.orderSize) return null; // pass
    const bid = cost + 2;
    return bid <= visible.priceCeiling ? bid : null;
  }
};
```

Add it to `BUILT_IN_BOTS` in `game/src/built-in-bots.js` and it appears in the Arena,
the leaderboard round-robin and version comparison. The shipped reference bots are
Sprint (low bids for volume), Marge (margin), Taktik (adapts to capacity and orders
left), Zufall-fix (seeded pseudo-random) and Ledger (headroom-gated), several in two
versions. Note the meta the leaderboard reveals: capacity is scarce (24 units against
~90 units of demand), so margin discipline beats winning volume.

## Layout

- `game/index.html`, `game/src/*.js`, `game/src/styles.css` — the app (no build step).
  The engine is `duel-engine.js`; bots live in `built-in-bots.js`; the interface is
  `bot-interface.js`; log export/import is `duel-log-export-import.js`; leaderboard and
  version comparison are in `leaderboard-and-version-comparison.js`.
- `main.ts` — Node 22 program that writes `game/`, `screenshots/` and `dossier.json`
  to `/output` with the vendored make.fun library (`vendor/makefun-game.ts`, unchanged).
- `screenshots/` — four real captures of the running app (arena, replay, leaderboard,
  version comparison).
- `tests/engine.test.mjs` — headless engine tests: `node tests/engine.test.mjs`
  (determinism, bid validity, tie priority, seat swap, log import verification,
  leaderboard and version-comparison consistency).

## License

MIT — see `LICENSE`. No third-party libraries are used.
