// Leaderboard round-robin and bot version comparison, both driven by the real duel engine.
// Leaderboard: every pair of built-in bots, both seat orders, several seeds per pairing;
// wins/draws/losses, league points (3 win / 1 draw) and average score.
// Version comparison: version X and version Y face the same three opponents on the same
// seeds; identical order sequences, so every changed order is listed.
import { runDuel } from "./duel-engine.js";
import { BUILT_IN_BOTS, findBotById } from "./built-in-bots.js";

export function runRoundRobinLeaderboard(seeds = [11, 42, 137, 2026]) {
  const table = new Map(BUILT_IN_BOTS.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, leaguePoints: 0, scoreSum: 0, marginSum: 0,
  }]));
  let duelsPlayed = 0;
  for (let i = 0; i < BUILT_IN_BOTS.length; i++) {
    for (let j = i + 1; j < BUILT_IN_BOTS.length; j++) {
      for (const seed of seeds) {
        for (const [x, y] of [[BUILT_IN_BOTS[i], BUILT_IN_BOTS[j]], [BUILT_IN_BOTS[j], BUILT_IN_BOTS[i]]]) {
          const duel = runDuel(x, y, seed);
          duelsPlayed++;
          const rowX = table.get(x.id), rowY = table.get(y.id);
          rowX.played++; rowY.played++;
          rowX.scoreSum += duel.totalX; rowY.scoreSum += duel.totalY;
          rowX.marginSum += duel.totalX - duel.totalY;
          rowY.marginSum += duel.totalY - duel.totalX;
          if (duel.winnerBotId === null) {
            rowX.draws++; rowY.draws++; rowX.leaguePoints += 1; rowY.leaguePoints += 1;
          } else if (duel.winnerBotId === x.id) {
            rowX.wins++; rowY.losses++; rowX.leaguePoints += 3;
          } else {
            rowY.wins++; rowX.losses++; rowY.leaguePoints += 3;
          }
        }
      }
    }
  }
  const rows = [...table.values()].map((r) => ({
    ...r, averageScore: r.scoreSum / r.played, averageMargin: r.marginSum / r.played,
  })).sort((a, b) => b.leaguePoints - a.leaguePoints || b.averageMargin - a.averageMargin);
  return { rows, duelsPlayed, seeds };
}

function outcomeForVersionBot(duel) {
  // Per playing/order: did the version bot (always botX here) win, and what profit?
  const out = [];
  for (const p of duel.playings) {
    for (const r of p.rounds) {
      const mySeat = p.playing === 1 ? "A" : "B";
      out.push({
        playing: p.playing, orderIndex: r.orderIndex, size: r.size, ceiling: r.ceiling,
        myBid: mySeat === "A" ? r.bidA : r.bidB,
        oppBid: mySeat === "A" ? r.bidB : r.bidA,
        won: r.winnerSeat === mySeat,
        profit: r.winnerSeat === mySeat ? r.profit : 0,
      });
    }
  }
  return out;
}

export function compareBotVersions(versionXId, versionYId, opponentIds, seeds = [7, 42, 99, 137, 555, 2026]) {
  const versionX = findBotById(versionXId), versionY = findBotById(versionYId);
  const perOpponent = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0, drawsX = 0, drawsY = 0;
  for (const opponentId of opponentIds) {
    const opponent = findBotById(opponentId);
    let oppTotalX = 0, oppTotalY = 0;
    for (const seed of seeds) {
      const duelX = runDuel(versionX, opponent, seed);
      const duelY = runDuel(versionY, opponent, seed);
      oppTotalX += duelX.totalX; oppTotalY += duelY.totalX;
      if (duelX.winnerBotId === versionX.id) winsX++; else if (!duelX.winnerBotId) drawsX++;
      if (duelY.winnerBotId === versionY.id) winsY++; else if (!duelY.winnerBotId) drawsY++;
      const outX = outcomeForVersionBot(duelX), outY = outcomeForVersionBot(duelY);
      for (let k = 0; k < outX.length; k++) {
        if (outX[k].won !== outY[k].won || outX[k].profit !== outY[k].profit) {
          changedOrders.push({ opponent, seed, ...outY[k],
            bidX: outX[k].myBid, wonX: outX[k].won, profitX: outX[k].profit });
        }
      }
    }
    totalX += oppTotalX; totalY += oppTotalY;
    perOpponent.push({ opponent, totalX: oppTotalX, totalY: oppTotalY, diff: oppTotalY - oppTotalX });
  }
  return { versionX, versionY, seeds, perOpponent, changedOrders,
    totalX, totalY, diff: totalY - totalX, winsX, winsY, drawsX, drawsY,
    duelsPerVersion: opponentIds.length * seeds.length };
}
