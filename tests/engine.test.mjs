// Headless engine tests: node tests/engine.test.mjs
import assert from "node:assert";
import { runDuel, generateOrderSequence, validateBid, resolveSealedBids, DUEL_RULES } from "../game/src/duel-engine.js";
import { BUILT_IN_BOTS, findBotById } from "../game/src/built-in-bots.js";
import { exportDuelLogJson, importDuelLogJson } from "../game/src/duel-log-export-import.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "../game/src/leaderboard-and-version-comparison.js";

let passed = 0;
const check = (name, fn) => { fn(); passed++; console.log("ok -", name); };

check("order sequence: exactly 30, size 1-5, ceiling 8-28", () => {
  for (const seed of [1, 42, "arena-7", 2026]) {
    const orders = generateOrderSequence(seed);
    assert.equal(orders.length, 30);
    for (const o of orders) {
      assert.ok(o.size >= 1 && o.size <= 5, JSON.stringify(o));
      assert.ok(o.ceiling >= 8 && o.ceiling <= 28, JSON.stringify(o));
    }
  }
});

check("determinism: same seed + bots -> identical log hash and log", () => {
  const a = runDuel(findBotById("taktik-v2"), findBotById("sprint-v1"), 42);
  const b = runDuel(findBotById("taktik-v2"), findBotById("sprint-v1"), 42);
  assert.equal(a.logHash, b.logHash);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = runDuel(findBotById("taktik-v2"), findBotById("sprint-v1"), 43);
  assert.notEqual(a.logHash, c.logHash);
});

check("bid validity: above cost, at/under ceiling, integer, capacity", () => {
  const order = { size: 3, ceiling: 20 }; // cost 9
  assert.equal(validateBid(9, order, 24).valid, false);   // not above cost
  assert.equal(validateBid(10, order, 24).valid, true);
  assert.equal(validateBid(20, order, 24).valid, true);   // at ceiling
  assert.equal(validateBid(21, order, 24).valid, false);  // above ceiling
  assert.equal(validateBid(12.5, order, 24).valid, false);
  assert.equal(validateBid(12, order, 2).valid, false);   // capacity 2 < size 3
  assert.equal(validateBid(null, order, 24).reason, "pass");
});

check("resolution: lowest valid wins, tie -> Seat A, none valid -> nobody", () => {
  const order = { size: 2, ceiling: 18 };
  assert.equal(resolveSealedBids(order, 10, 24, 8, 24).winnerSeat, "B");
  assert.equal(resolveSealedBids(order, 8, 24, 10, 24).winnerSeat, "A");
  assert.equal(resolveSealedBids(order, 9, 24, 9, 24).winnerSeat, "A"); // fixed tie priority
  assert.equal(resolveSealedBids(order, null, 24, null, 24).winnerSeat, null);
  assert.equal(resolveSealedBids({ size: 5, ceiling: 8 }, 16, 24, null, 24).winnerSeat, null); // ceiling below cost+1
  assert.equal(resolveSealedBids(order, 6, 24, 12, 24).winnerSeat, "B"); // 6 = cost, invalid
});

check("duel structure: two playings, seats swapped, capacity reset to 24, totals add up", () => {
  const duel = runDuel(findBotById("marge-v2"), findBotById("zufall-fix-v1"), 137);
  assert.equal(duel.playings.length, 2);
  assert.equal(duel.playings[0].seatA.botId, "marge-v2");
  assert.equal(duel.playings[1].seatA.botId, "zufall-fix-v1"); // swapped
  assert.equal(duel.playings[1].seatB.botId, "marge-v2");
  for (const p of duel.playings) {
    assert.equal(p.rounds.length, 30);
    assert.deepEqual(p.rounds.map((r) => [r.size, r.ceiling]),
      duel.orders.map((o) => [o.size, o.ceiling])); // identical sequence
    let capA = 24, capB = 24, scoreA = 0, scoreB = 0;
    for (const r of p.rounds) {
      if (r.winnerSeat === "A") { capA -= r.size; scoreA += r.bidA - 3 * r.size; }
      if (r.winnerSeat === "B") { capB -= r.size; scoreB += r.bidB - 3 * r.size; }
      assert.equal(r.capacityA, capA); assert.equal(r.capacityB, capB);
      assert.equal(r.scoreA, scoreA); assert.equal(r.scoreB, scoreB);
      assert.ok(capA >= 0 && capB >= 0);
    }
  }
  assert.equal(duel.totalX, duel.playings[0].seatA.score + duel.playings[1].seatB.score);
  assert.equal(duel.totalY, duel.playings[0].seatB.score + duel.playings[1].seatA.score);
});

check("every built-in bot only bids validly or passes, across seeds", () => {
  for (const bot of BUILT_IN_BOTS) {
    for (const seed of [3, 42, 999]) {
      const duel = runDuel(bot, findBotById("taktik-v1"), seed);
      for (const p of duel.playings) for (const r of p.rounds) {
        for (const [bid, valid] of [[r.bidA, r.validA], [r.bidB, r.validB]]) {
          if (bid !== null) assert.equal(valid, true, `${bot.id} bid ${bid} invalid: ${JSON.stringify(r)}`);
        }
      }
    }
  }
});

check("log export/import round-trips and tampering is rejected", () => {
  const duel = runDuel(findBotById("sprint-v2"), findBotById("marge-v1"), 2026);
  const ok = importDuelLogJson(exportDuelLogJson(duel));
  assert.equal(ok.ok, true); assert.equal(ok.duel.logHash, duel.logHash);
  const tampered = exportDuelLogJson(duel).replace('"totalX": ' + duel.totalX, '"totalX": 999');
  assert.equal(importDuelLogJson(tampered).ok, false);
  assert.equal(importDuelLogJson("{}").ok, false);
});

check("leaderboard round-robin: both seat orders, league points consistent", () => {
  const { rows, duelsPlayed } = runRoundRobinLeaderboard([11, 42]);
  assert.equal(rows.length, BUILT_IN_BOTS.length);
  assert.equal(duelsPlayed, 28 * 2 * 2); // 28 pairs x 2 seeds x 2 seat orders
  for (const r of rows) {
    assert.equal(r.played, 28);
    assert.equal(r.wins + r.draws + r.losses, r.played);
    assert.equal(r.leaguePoints, r.wins * 3 + r.draws);
  }
});

check("version comparison: identical tasks, changed orders listed", () => {
  const cmp = compareBotVersions("taktik-v1", "taktik-v2", ["sprint-v1", "marge-v1", "zufall-fix-v1"]);
  assert.equal(cmp.duelsPerVersion, 18);
  assert.equal(cmp.diff, cmp.totalY - cmp.totalX);
  assert.ok(Array.isArray(cmp.changedOrders));
  console.log(`   taktik v1=${cmp.totalX} v2=${cmp.totalY} diff=${cmp.diff} changedOrders=${cmp.changedOrders.length}`);
});

console.log(`\n${passed} tests passed`);
const demo = runDuel(findBotById("taktik-v2"), findBotById("sprint-v1"), 42);
console.log(`demo duel seed=42 Taktik v2 vs Sprint v1 totals ${demo.totalX}-${demo.totalY} hash ${demo.logHash}`);
