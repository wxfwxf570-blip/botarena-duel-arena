// The BotArena bot interface: a bot is a plain object with a decideBid function.
// decideBid(visibleState) returns one hidden integer bid, or null to pass.
// visibleState shows only what the rules allow: the order size, the price ceiling,
// the bot's own remaining capacity and score, orders left, and past revealed orders.
// It never shows the opponent's capacity, score, or current bid (bids are sealed).
export const BOT_INTERFACE_EXAMPLE = `export const myBot = {
  id: "my-bot-v1", name: "MyBot", version: "v1",
  decideBid(visible) {
    // visible: { orderIndex, ordersLeft, orderSize, priceCeiling,
    //            ownCapacityLeft, ownScore, costPerUnit, seat, history, rng }
    const cost = visible.costPerUnit * visible.orderSize;
    if (visible.ownCapacityLeft < visible.orderSize) return null; // pass
    const bid = cost + 2;                       // integer, above cost
    return bid <= visible.priceCeiling ? bid : null;
  }
};`;

export function makeVisibleStateForBot({ seat, order, orderIndex, ordersLeft, ownCapacityLeft, ownScore, history, rng }) {
  return Object.freeze({
    seat,
    orderIndex,
    ordersLeft,
    orderSize: order.size,
    priceCeiling: order.ceiling,
    ownCapacityLeft,
    ownScore,
    costPerUnit: 3,
    history: history.slice(),
    rng,
  });
}

export function isWellFormedBot(bot) {
  return Boolean(bot && typeof bot.id === "string" && typeof bot.name === "string"
    && typeof bot.decideBid === "function");
}
