// Built-in deterministic bot strategies, each in two versions for version comparison.
// Every bot only uses its visible state; Zufall-fix draws from the seeded rng it is given,
// so the same seed always reproduces the same bids. A bid must beat cost (3/unit)
// and stay at or under the ceiling, otherwise the bot passes (returns null).
function bidAtMargin(visible, margin) {
  const cost = visible.costPerUnit * visible.orderSize;
  if (visible.ownCapacityLeft < visible.orderSize) return null;
  const bid = Math.min(cost + margin, visible.priceCeiling);
  return bid > cost ? bid : null;
}
function shareOfCeiling(visible, share) {
  const cost = visible.costPerUnit * visible.orderSize;
  if (visible.ownCapacityLeft < visible.orderSize) return null;
  const bid = Math.max(cost + 1, Math.round(visible.priceCeiling * share));
  return bid <= visible.priceCeiling && bid > cost ? bid : null;
}

export const BUILT_IN_BOTS = [
  { id: "sprint-v1", name: "Sprint", version: "v1", family: "Sprint", color: "#22d3ee",
    blurb: "Bids cost+1 to win volume early.",
    decideBid: (v) => bidAtMargin(v, 1) },
  { id: "sprint-v2", name: "Sprint", version: "v2", family: "Sprint", color: "#38bdf8",
    blurb: "Learned capacity is scarce: cost+3, skips orders with under 3 headroom.",
    decideBid: (v) => (v.priceCeiling - 3 * v.orderSize < 3 ? null : bidAtMargin(v, 3)) },
  { id: "marge-v1", name: "Marge", version: "v1", family: "Marge", color: "#f59e0b",
    blurb: "Bids 82% of the ceiling, hunting margin over volume.",
    decideBid: (v) => shareOfCeiling(v, 0.82) },
  { id: "marge-v2", name: "Marge", version: "v2", family: "Marge", color: "#fbbf24",
    blurb: "75% of ceiling; drops to 65% when capacity is plentiful late.",
    decideBid: (v) => shareOfCeiling(v, v.ordersLeft <= 10 && v.ownCapacityLeft >= 10 ? 0.65 : 0.75) },
  { id: "taktik-v1", name: "Taktik", version: "v1", family: "Taktik", color: "#a78bfa",
    blurb: "Adapts margin to capacity left vs orders left.",
    decideBid(v) {
      const pressure = v.ownCapacityLeft / Math.max(1, v.ordersLeft);
      const margin = pressure > 0.9 ? 1 : pressure > 0.55 ? 3 : 6;
      return bidAtMargin(v, margin);
    } },
  { id: "taktik-v2", name: "Taktik", version: "v2", family: "Taktik", color: "#c084fc",
    blurb: "Prices off headroom (ceiling minus cost), scaled by capacity pressure.",
    decideBid(v) {
      const headroom = v.priceCeiling - v.costPerUnit * v.orderSize;
      if (headroom < 2) return null;
      const pressure = v.ownCapacityLeft / Math.max(1, v.ordersLeft);
      const share = pressure > 0.8 ? 0.35 : pressure > 0.5 ? 0.5 : 0.65;
      return bidAtMargin(v, Math.max(2, Math.round(headroom * share)));
    } },
  { id: "zufall-fix-v1", name: "Zufall-fix", version: "v1", family: "Zufall-fix", color: "#34d399",
    blurb: "Seeded pseudo-random margin 1-8; same seed, same bids.",
    decideBid: (v) => bidAtMargin(v, 1 + Math.floor(v.rng() * 8)) },
  { id: "ledger-v1", name: "Ledger", version: "v1", family: "Ledger", color: "#fb7185",
    blurb: "Only bids when ceiling leaves at least 4 points of headroom.",
    decideBid(v) {
      const cost = v.costPerUnit * v.orderSize;
      if (v.priceCeiling - cost < 4) return null;
      return bidAtMargin(v, 4);
    } },
];

export function findBotById(botId) {
  return BUILT_IN_BOTS.find((b) => b.id === botId) || BUILT_IN_BOTS[0];
}
export function botDisplayName(bot) { return `${bot.name} ${bot.version}`; }
