// The BotArena duel engine: sealed-bid delivery orders, exactly as the brief states.
// 30 orders, size 1-5 units, price ceiling 8-28 points, cost 3 points per unit,
// each bot starts each playing with 24 capacity, lowest valid bid wins,
// equal bids go to Seat A (fixed priority, shown in the app), no valid bid = nobody.
// Every order sequence is played twice with the seats swapped; higher total wins.
import { makeSeededRandom, randomIntBetween } from "./seeded-random.js";
import { makeVisibleStateForBot } from "./bot-interface.js";

export const DUEL_RULES = Object.freeze({
  ordersPerSequence: 30,
  minOrderSize: 1,
  maxOrderSize: 5,
  minCeiling: 8,
  maxCeiling: 28,
  costPerUnit: 3,
  startingCapacity: 24,
  tiePrioritySeat: "A",
  playingsPerDuel: 2,
});

export function generateOrderSequence(seed) {
  const rng = makeSeededRandom("orders:" + seed);
  const orders = [];
  for (let i = 0; i < DUEL_RULES.ordersPerSequence; i++) {
    orders.push({
      index: i,
      size: randomIntBetween(rng, DUEL_RULES.minOrderSize, DUEL_RULES.maxOrderSize),
      ceiling: randomIntBetween(rng, DUEL_RULES.minCeiling, DUEL_RULES.maxCeiling),
    });
  }
  return orders;
}

export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: "pass" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "not an integer bid" };
  if (capacityLeft < order.size) return { valid: false, reason: "not enough capacity" };
  if (bid <= DUEL_RULES.costPerUnit * order.size) return { valid: false, reason: "bid not above cost" };
  if (bid > order.ceiling) return { valid: false, reason: "bid above ceiling" };
  return { valid: true, reason: "valid" };
}

export function resolveSealedBids(order, bidA, capacityA, bidB, capacityB) {
  const checkA = validateBid(bidA, order, capacityA);
  const checkB = validateBid(bidB, order, capacityB);
  let winnerSeat = null;
  let why = "no valid bid — order goes to nobody";
  if (checkA.valid && checkB.valid) {
    if (bidA < bidB) { winnerSeat = "A"; why = "Seat A bid lower"; }
    else if (bidB < bidA) { winnerSeat = "B"; why = "Seat B bid lower"; }
    else { winnerSeat = DUEL_RULES.tiePrioritySeat; why = "equal bids — fixed priority: Seat A"; }
  } else if (checkA.valid) { winnerSeat = "A"; why = "only Seat A bid validly"; }
  else if (checkB.valid) { winnerSeat = "B"; why = "only Seat B bid validly"; }
  return { winnerSeat, why, checkA, checkB };
}

// One playing of the 30-order sequence: seatBotA sits in Seat A, seatBotB in Seat B.
export function playOrderSequence(orders, seatBotA, seatBotB, seed, playingNumber) {
  const seats = [
    { seat: "A", bot: seatBotA, capacityLeft: DUEL_RULES.startingCapacity, score: 0,
      rng: makeSeededRandom(`bot:${seed}:${playingNumber}:${seatBotA.id}:A`) },
    { seat: "B", bot: seatBotB, capacityLeft: DUEL_RULES.startingCapacity, score: 0,
      rng: makeSeededRandom(`bot:${seed}:${playingNumber}:${seatBotB.id}:B`) },
  ];
  const history = [];
  const rounds = [];
  for (const order of orders) {
    const bids = seats.map((s) => {
      const visible = makeVisibleStateForBot({
        seat: s.seat, order, orderIndex: order.index,
        ordersLeft: orders.length - order.index,
        ownCapacityLeft: s.capacityLeft, ownScore: s.score, history, rng: s.rng,
      });
      const raw = s.bot.decideBid(visible);
      return raw === undefined ? null : raw;
    });
    const { winnerSeat, why, checkA, checkB } = resolveSealedBids(
      order, bids[0], seats[0].capacityLeft, bids[1], seats[1].capacityLeft);
    const cost = DUEL_RULES.costPerUnit * order.size;
    let profit = 0;
    if (winnerSeat) {
      const w = seats[winnerSeat === "A" ? 0 : 1];
      profit = bids[winnerSeat === "A" ? 0 : 1] - cost;
      w.capacityLeft -= order.size;
      w.score += profit;
    }
    const round = {
      playing: playingNumber, orderIndex: order.index, size: order.size, ceiling: order.ceiling,
      cost, bidA: bids[0], bidB: bids[1],
      validA: checkA.valid, validB: checkB.valid, reasonA: checkA.reason, reasonB: checkB.reason,
      winnerSeat, why, profit,
      capacityA: seats[0].capacityLeft, capacityB: seats[1].capacityLeft,
      scoreA: seats[0].score, scoreB: seats[1].score,
    };
    rounds.push(round);
    history.push(Object.freeze({ ...round }));
  }
  return {
    playing: playingNumber,
    seatA: { botId: seatBotA.id, score: seats[0].score, capacityLeft: seats[0].capacityLeft },
    seatB: { botId: seatBotB.id, score: seats[1].score, capacityLeft: seats[1].capacityLeft },
    rounds,
  };
}

// A full duel: the same order sequence twice, seats swapped, capacity reset to 24 each playing.
export function runDuel(botX, botY, seed) {
  const orders = generateOrderSequence(seed);
  const playing1 = playOrderSequence(orders, botX, botY, seed, 1);
  const playing2 = playOrderSequence(orders, botY, botX, seed, 2);
  const totalX = playing1.seatA.score + playing2.seatB.score;
  const totalY = playing1.seatB.score + playing2.seatA.score;
  const duel = {
    format: "botarena-duel/1",
    seed: String(seed),
    botX: { id: botX.id, name: botX.name, version: botX.version },
    botY: { id: botY.id, name: botY.name, version: botY.version },
    orders, playings: [playing1, playing2],
    totalX, totalY,
    winnerBotId: totalX === totalY ? null : (totalX > totalY ? botX.id : botY.id),
  };
  duel.logHash = hashDuelLog(duel);
  return duel;
}

export function canonicalDuelLogText(duel) {
  const lines = [`seed=${duel.seed} X=${duel.botX.id} Y=${duel.botY.id}`];
  for (const p of duel.playings) {
    lines.push(`playing=${p.playing} A=${p.seatA.botId} B=${p.seatB.botId}`);
    for (const r of p.rounds) {
      lines.push([r.orderIndex, r.size, r.ceiling, r.bidA ?? "pass", r.bidB ?? "pass",
        r.winnerSeat ?? "-", r.profit, r.capacityA, r.capacityB, r.scoreA, r.scoreB].join(","));
    }
  }
  lines.push(`totals=${duel.totalX},${duel.totalY}`);
  return lines.join("\n");
}

export function hashDuelLog(duel) {
  const text = canonicalDuelLogText(duel);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return ((h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0")).slice(0, 12);
}
