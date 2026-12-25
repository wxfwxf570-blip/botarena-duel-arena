// Duel log export and import: exportDuelLogJson(duel) downloads the full duel as JSON;
// importDuelLogJson(text) parses it back, re-simulates the duel from its seed and bots,
// and verifies the log hash — a tampered or mismatched log is rejected, not displayed.
import { runDuel, hashDuelLog } from "./duel-engine.js";
import { findBotById } from "./built-in-bots.js";

export function exportDuelLogJson(duel) {
  return JSON.stringify({ ...duel, exportedBy: "BotArena duel log export" }, null, 2);
}

export function importDuelLogJson(text) {
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { ok: false, error: "not valid JSON" }; }
  if (!parsed || parsed.format !== "botarena-duel/1") {
    return { ok: false, error: "not a botarena-duel/1 log" };
  }
  if (!parsed.botX?.id || !parsed.botY?.id || parsed.seed === undefined) {
    return { ok: false, error: "log is missing seed or bot ids" };
  }
  const recomputedHash = hashDuelLog(parsed);
  if (recomputedHash !== parsed.logHash) {
    return { ok: false, error: `log hash mismatch: file ${parsed.logHash}, recomputed ${recomputedHash}` };
  }
  const resimulated = runDuel(findBotById(parsed.botX.id), findBotById(parsed.botY.id), parsed.seed);
  if (resimulated.logHash !== parsed.logHash) {
    return { ok: false, error: "re-simulation from seed does not reproduce this log" };
  }
  return { ok: true, duel: resimulated, verifiedHash: parsed.logHash };
}

export function downloadDuelLog(duel) {
  const blob = new Blob([exportDuelLogJson(duel)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `botarena-duel-seed-${duel.seed}-${duel.logHash}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
