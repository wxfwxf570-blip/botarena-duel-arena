// BotArena app: Arena live duel, deterministic Replay, Leaderboard round-robin,
// bot Version comparison, and the Developer page (bot interface + duel log export/import).
// Every screen is driven by the real duel engine in duel-engine.js — no hard-coded results.
import { runDuel, DUEL_RULES } from "./duel-engine.js";
import { BUILT_IN_BOTS, findBotById, botDisplayName } from "./built-in-bots.js";
import { BOT_INTERFACE_EXAMPLE } from "./bot-interface.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from "./duel-log-export-import.js";
import { runRoundRobinLeaderboard, compareBotVersions } from "./leaderboard-and-version-comparison.js";

const params = new URLSearchParams(location.search);
const state = {
  view: params.get("shot") || "arena",
  botXId: params.get("x") || "taktik-v2",
  botYId: params.get("y") || "ledger-v1",
  seed: params.get("seed") || "7",
  cursor: Number(params.get("step") || 0), // orders revealed so far, 0..60
  playing: false,
  timer: null,
  importMessage: "",
  compareX: "taktik-v1",
  compareY: "taktik-v2",
};
state.duel = runDuel(findBotById(state.botXId), findBotById(state.botYId), state.seed);
if (state.view === "arena" && !params.get("step")) state.cursor = 17;
if (state.view === "replay" && !params.get("step")) state.cursor = 41;

const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function robotAvatar(bot, size = 76) {
  return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 100 100" aria-hidden="true">
    <line x1="50" y1="8" x2="50" y2="22" stroke="${bot.color}" stroke-width="5"/>
    <circle cx="50" cy="8" r="6" fill="${bot.color}"/>
    <rect x="16" y="22" width="68" height="56" rx="14" fill="#16233f" stroke="${bot.color}" stroke-width="4"/>
    <circle cx="36" cy="46" r="7" fill="${bot.color}"/><circle cx="64" cy="46" r="7" fill="${bot.color}"/>
    <rect x="34" y="62" width="32" height="6" rx="3" fill="${bot.color}"/>
    <rect x="6" y="40" width="10" height="22" rx="4" fill="${bot.color}"/>
    <rect x="84" y="40" width="10" height="22" rx="4" fill="${bot.color}"/>
  </svg>`;
}

function allRounds(duel) { return duel.playings.flatMap((p) => p.rounds); }
function seatBotsAt(duel, cursor) {
  const playing = cursor > 30 ? duel.playings[1] : duel.playings[0];
  return { playing, botA: findBotById(playing.seatA.botId), botB: findBotById(playing.seatB.botId) };
}
function snapshotAt(duel, cursor) {
  const rounds = allRounds(duel);
  const { playing, botA, botB } = seatBotsAt(duel, Math.max(1, cursor));
  const inPlaying = Math.min(cursor, 30) - (playing.playing === 2 ? 0 : 0);
  const revealedInPlaying = playing.playing === 1 ? Math.min(cursor, 30) : Math.max(0, cursor - 30);
  const last = revealedInPlaying > 0 ? playing.rounds[revealedInPlaying - 1] : null;
  const next = revealedInPlaying < 30 ? playing.rounds[revealedInPlaying] : null;
  const firstPlayingTotals = cursor > 30
    ? { x: duel.playings[0].seatA.score, y: duel.playings[0].seatB.score } : { x: 0, y: 0 };
  const scoreA = last ? last.scoreA : 0, scoreB = last ? last.scoreB : 0;
  const totalX = firstPlayingTotals.x + (playing.playing === 1 ? scoreA : scoreB);
  const totalY = firstPlayingTotals.y + (playing.playing === 1 ? scoreB : scoreA);
  return { rounds, playing, botA, botB, last, next, revealedInPlaying,
    capacityA: last ? last.capacityA : DUEL_RULES.startingCapacity,
    capacityB: last ? last.capacityB : DUEL_RULES.startingCapacity,
    scoreA, scoreB, totalX, totalY, inPlaying };
}

function header() {
  const tabs = [["arena", "Arena"], ["replay", "Replay"], ["leaderboard", "Leaderboard"],
    ["compare", "Version compare"], ["developer", "Developer"]];
  return `<header class="top">
    <div><div class="logo"><span class="bot">BOT</span><span class="arena">ARENA</span></div>
    <div class="tagline">Sealed-bid delivery duels for autonomous bots — deterministic, replayable, comparable.</div></div>
    <nav class="tabs">${tabs.map(([id, label]) =>
      `<button data-view="${id}" class="${state.view === id ? "active" : ""}">${label}</button>`).join("")}</nav>
  </header>
  <div class="rules-strip">30 orders · size <b>1–5 units</b> · ceiling <b>8–28 pts</b> · cost <b>3 pts/unit</b> ·
  start <b>24 capacity</b> · hidden integer bid or pass · <b>lowest valid bid wins</b> ·
  <span class="tie">equal bids → Seat A</span> · sequence played <b>twice, seats swapped</b></div>`;
}

function botOptions(selectedId) {
  return BUILT_IN_BOTS.map((b) =>
    `<option value="${b.id}" ${b.id === selectedId ? "selected" : ""}>${esc(botDisplayName(b))}</option>`).join("");
}

function botCard(seat, bot, capacity, score, bid, bidRevealed, isWinner) {
  const pips = Array.from({ length: 24 }, (_, i) =>
    `<span class="pip" ${i < capacity ? `style="background:${bot.color}"` : ""}></span>`).join("");
  return `<section class="bot-card ${isWinner ? "winner" : ""}">
    <div class="bot-head">${robotAvatar(bot)}
      <div><div class="seat">SEAT ${seat}${seat === "A" ? " · TIE PRIORITY" : ""}</div>
      <div class="name" style="color:${bot.color}">${esc(botDisplayName(bot))}</div>
      <div class="blurb">${esc(bot.blurb)}</div></div></div>
    <div class="big-stats">
      <div><div class="num">${score}</div><div class="lab">Score (playing)</div></div>
      <div><div class="num">${capacity}<span style="font-size:22px;color:var(--muted)">/24</span></div>
      <div class="lab">Capacity left</div></div>
    </div>
    <div class="pips">${pips}</div>
    <div class="bid-box"><span>Sealed bid</span>
      ${bidRevealed
        ? `<span>${bid === null ? "PASS" : bid + " pts"} ${isWinner ? "★ WINS" : ""}</span>`
        : `<span class="sealed">▓▓▓ HIDDEN</span>`}</div>
  </section>`;
}

function duelStage(duel, cursor) {
  const s = snapshotAt(duel, cursor);
  const shown = s.last || s.next;
  const orderNo = shown ? shown.orderIndex + 1 : 30;
  const blocks = Array.from({ length: 5 }, (_, i) =>
    `<span class="block ${shown && i < shown.size ? "" : "empty"}"></span>`).join("");
  const verdict = s.last
    ? (s.last.winnerSeat
        ? `Seat ${s.last.winnerSeat} wins · profit +${s.last.profit} pts<br><span style="color:var(--muted);font-size:15px">${esc(s.last.why)}</span>`
        : `No valid bid — nobody<br><span style="color:var(--muted);font-size:15px">${esc(s.last.why)}</span>`)
    : "Bids are sealed…";
  const dots = s.playing.rounds.map((r, i) => {
    const cls = i < s.revealedInPlaying
      ? (r.winnerSeat === "A" ? "a" : r.winnerSeat === "B" ? "b" : "none") : "";
    return `<span class="dot ${cls} ${i === s.revealedInPlaying - 1 ? "now" : ""}"></span>`;
  }).join("");
  return `
  <div class="playing-label">Playing ${s.playing.playing} of 2
    <span>— same 30 orders${s.playing.playing === 2 ? ", seats swapped, capacity reset to 24" : ""} ·
    order ${Math.max(1, orderNo)} / 30 revealed</span></div>
  <div class="stage" style="margin-top:10px">
    ${botCard("A", s.botA, s.capacityA, s.scoreA, s.last?.bidA ?? null, Boolean(s.last), s.last?.winnerSeat === "A")}
    <section class="order-card">
      <div class="kicker">DELIVERY ORDER #${orderNo}</div>
      <div class="size">${shown ? shown.size : "–"}<span style="font-size:26px;color:var(--muted)"> units</span></div>
      <div class="blocks">${blocks}</div>
      <div class="order-meta">price ceiling <span class="ceil">${shown ? shown.ceiling : "–"} pts</span><br>
      cost ${shown ? shown.cost : "–"} pts (3 × ${shown ? shown.size : "–"}) · valid bid: ${shown ? shown.cost + 1 : "–"}–${shown ? shown.ceiling : "–"}</div>
      <div class="verdict">${verdict}</div>
    </section>
    ${botCard("B", s.botB, s.capacityB, s.scoreB, s.last?.bidB ?? null, Boolean(s.last), s.last?.winnerSeat === "B")}
  </div>
  <div class="timeline">${dots}</div>`;
}

function logTable(duel, cursor, limit = 9) {
  const rounds = allRounds(duel).slice(0, cursor);
  const rows = rounds.slice(-limit).map((r) => {
    const p = duel.playings[r.playing - 1];
    const winner = r.winnerSeat
      ? `<span class="win-${r.winnerSeat.toLowerCase()}">${esc(botDisplayName(findBotById(r.winnerSeat === "A" ? p.seatA.botId : p.seatB.botId)))}</span>`
      : `<span class="win-none">nobody</span>`;
    const globalIndex = (r.playing - 1) * 30 + r.orderIndex + 1;
    return `<tr class="${globalIndex === cursor ? "now" : ""}">
      <td>P${r.playing} #${r.orderIndex + 1}</td><td>${r.size}u</td><td>≤${r.ceiling}</td>
      <td>${r.bidA ?? "pass"}</td><td>${r.bidB ?? "pass"}</td><td>${winner}</td>
      <td>${r.profit ? "+" + r.profit : "—"}</td><td>${r.capacityA}/${r.capacityB}</td>
      <td>${r.scoreA}–${r.scoreB}</td></tr>`;
  }).join("");
  return `<table><thead><tr><th>Order</th><th>Size</th><th>Ceil</th><th>Bid A</th><th>Bid B</th>
    <th>Winner</th><th>Profit</th><th>Cap A/B</th><th>Score A–B</th></tr></thead>
    <tbody>${rows || `<tr><td colspan="9" class="note">Press Play or Step to reveal the first sealed bids.</td></tr>`}</tbody></table>`;
}

function seedHashPanel(duel, cursor, big = false) {
  const s = snapshotAt(duel, cursor);
  const done = cursor >= 60;
  const winner = done
    ? (duel.winnerBotId ? `${esc(botDisplayName(findBotById(duel.winnerBotId)))} wins the duel`
        : "Duel drawn")
    : "Duel in progress…";
  return `<div class="seed-hash ${big ? "big" : ""}">
    <div class="lab">SEED</div><div class="seed">${esc(duel.seed)}</div>
    <div class="lab">DUEL LOG HASH</div><div class="hash">${duel.logHash}</div>
    <div class="totals">${esc(botDisplayName(findBotById(duel.botX.id)))} <b>${s.totalX}</b>
      — <b>${s.totalY}</b> ${esc(botDisplayName(findBotById(duel.botY.id)))}<br>
      <span style="color:var(--green)">${winner}</span></div>
    <p class="note">Same seed + same bots ⇒ identical log &amp; hash. Import re-simulates and verifies it.</p></div>`;
}

function transportControls() {
  return `<div class="controls">
    <button class="btn" id="btn-back">◀ Step back</button>
    <button class="btn primary" id="btn-play">${state.playing ? "❚❚ Pause" : "▶ Play duel"}</button>
    <button class="btn" id="btn-step">Step forward ▶</button>
    <button class="btn" id="btn-restart">↺ Restart</button>
    <button class="btn" id="btn-finish">Finish ⏭</button>
    <span class="note">Order ${state.cursor} / 60 revealed (2 playings × 30)</span></div>`;
}

function renderArena() {
  return `${header()}
  <div class="controls">
    <label>Bot X</label><select id="sel-x">${botOptions(state.botXId)}</select>
    <label>Bot Y</label><select id="sel-y">${botOptions(state.botYId)}</select>
    <label>Seed</label><input type="text" id="inp-seed" value="${esc(state.seed)}" size="8">
    <button class="btn primary" id="btn-new">New duel</button>
    <button class="btn" id="btn-random-seed">Random seed</button>
  </div>
  ${duelStage(state.duel, state.cursor)}
  ${transportControls()}
  <div class="bottom-grid">
    <section class="panel"><h3>Revealed orders — sealed bids, winner, capacity, score</h3>
      ${logTable(state.duel, state.cursor, 7)}</section>
    <section class="panel">${seedHashPanel(state.duel, state.cursor)}</section>
  </div>
  <footer>BotArena runs fully offline from its own files. No network, no accounts, no real money — points only.</footer>`;
}

function renderReplay() {
  const s = snapshotAt(state.duel, state.cursor);
  const why = s.last ? esc(s.last.why) : "Step forward to reveal an order.";
  return `${header()}
  <div class="controls">
    <h2 class="view-title" style="margin:0 8px 0 0">Replay</h2>
    <label>Bot X</label><select id="sel-x">${botOptions(state.botXId)}</select>
    <label>Bot Y</label><select id="sel-y">${botOptions(state.botYId)}</select>
    <label>Seed</label><input type="text" id="inp-seed" value="${esc(state.seed)}" size="8">
    <button class="btn primary" id="btn-new">Open replay from seed</button>
    <button class="btn" id="btn-export">Export duel log JSON</button>
  </div>
  ${duelStage(state.duel, state.cursor)}
  <div class="bottom-grid" style="grid-template-columns:1fr 1.35fr">
    <section class="panel">${seedHashPanel(state.duel, state.cursor, true)}</section>
    <section class="panel"><h3>Why this order went the way it did</h3>
      <p style="font-size:25px;font-weight:850;line-height:1.3;margin:4px 0">${why}</p>
      <p class="note">Valid bid = integer, above cost (3 × size), at or under the ceiling, with
      enough capacity left. Lowest valid bid wins; equal bids go to Seat A (fixed priority);
      no valid bid means the order goes to nobody. Winner spends the capacity and earns bid − cost.
      Same seed + same bots always reproduces this exact log.</p>
      ${transportControls()}</section>
  </div>`;
}

function renderLeaderboard() {
  const { rows, duelsPlayed, seeds } = runRoundRobinLeaderboard();
  const maxPts = Math.max(...rows.map((r) => r.leaguePoints));
  const body = rows.map((r, i) => `<tr>
    <td><b>${i + 1}</b></td>
    <td><span style="color:${r.bot.color};font-weight:900">${esc(botDisplayName(r.bot))}</span></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b>${r.leaguePoints}</b></td><td>${r.averageScore.toFixed(1)}</td>
    <td>${r.averageMargin >= 0 ? "+" : ""}${r.averageMargin.toFixed(1)}</td></tr>`).join("");
  const bars = rows.map((r) => `<div class="bar-row">
    <span style="color:${r.bot.color}">${esc(botDisplayName(r.bot))}</span>
    <span class="bar"><div style="width:${(r.leaguePoints / maxPts) * 100}%;background:${r.bot.color}"></div></span>
    <span>${r.leaguePoints} pts</span></div>`).join("");
  return `${header()}
  <h2 class="view-title">Leaderboard — round-robin of all built-in bots</h2>
  <p class="note">Every pair, both seat orders, seeds ${seeds.join(", ")}: <b>${duelsPlayed} duels</b>
  (each duel = the same 30 orders twice, seats swapped). League points: 3 per win, 1 per draw.
  Recomputed live by the duel engine — change a bot and the table changes.</p>
  <div class="bottom-grid" style="grid-template-columns:1.7fr 1fr">
    <section class="panel"><table><thead><tr><th>#</th><th>Bot</th><th>P</th><th>W</th><th>D</th><th>L</th>
      <th>League pts</th><th>Avg score</th><th>Avg margin</th></tr></thead><tbody>${body}</tbody></table></section>
    <section class="panel"><h3>League points</h3>${bars}
      <p class="note">Capacity is the scarce resource: 24 units against ~90 units of demand,
      so margin discipline beats winning volume.</p></section>
  </div>`;
}

function renderCompare() {
  const cmp = compareBotVersions(state.compareX, state.compareY,
    ["sprint-v1", "marge-v1", "zufall-fix-v1"]);
  const maxTotal = Math.max(cmp.totalX, cmp.totalY);
  const oppRows = cmp.perOpponent.map((o) => `<tr>
    <td>${esc(botDisplayName(o.opponent))}</td><td>${o.totalX}</td><td>${o.totalY}</td>
    <td class="${o.diff >= 0 ? "diff-pos" : "diff-neg"}"><b>${o.diff >= 0 ? "+" : ""}${o.diff}</b></td></tr>`).join("");
  const changed = cmp.changedOrders.slice(0, 8).map((c) => `<tr>
    <td>${esc(botDisplayName(c.opponent))}</td><td>seed ${c.seed}</td><td>P${c.playing} #${c.orderIndex + 1}</td>
    <td>${c.size}u ≤${c.ceiling}</td><td>${c.bidX ?? "pass"} → ${c.myBid ?? "pass"}</td>
    <td>${c.wonX ? "won +" + c.profitX : "lost"} → ${c.won ? "won +" + c.profit : "lost"}</td></tr>`).join("");
  return `${header()}
  <h2 class="view-title">Version comparison — identical tasks, both versions</h2>
  <div class="controls">
    <label>Version X</label><select id="sel-cx">${botOptions(state.compareX)}</select>
    <label>Version Y</label><select id="sel-cy">${botOptions(state.compareY)}</select>
    <span class="note">Same 3 opponents (Sprint v1, Marge v1, Zufall-fix v1) × same seeds
    ${cmp.seeds.join(", ")} = ${cmp.duelsPerVersion} duels each, identical order sequences.</span>
  </div>
  <div class="bottom-grid" style="grid-template-columns:1fr 1.5fr">
    <section class="panel"><h3>Total score across all duels</h3>
      <div class="bar-row"><span style="color:${cmp.versionX.color}">${esc(botDisplayName(cmp.versionX))}</span>
        <span class="bar"><div style="width:${cmp.totalX / maxTotal * 100}%;background:${cmp.versionX.color}"></div></span>
        <span>${cmp.totalX}</span></div>
      <div class="bar-row"><span style="color:${cmp.versionY.color}">${esc(botDisplayName(cmp.versionY))}</span>
        <span class="bar"><div style="width:${cmp.totalY / maxTotal * 100}%;background:${cmp.versionY.color}"></div></span>
        <span>${cmp.totalY}</span></div>
      <p style="font-size:25px;font-weight:900;margin:8px 0" class="${cmp.diff >= 0 ? "diff-pos" : "diff-neg"}">
        ${esc(botDisplayName(cmp.versionY))} ${cmp.diff >= 0 ? "+" : ""}${cmp.diff} pts vs ${esc(botDisplayName(cmp.versionX))}</p>
      <p class="note">Duel wins: X ${cmp.winsX} (draws ${cmp.drawsX}) · Y ${cmp.winsY} (draws ${cmp.drawsY}).
      ${cmp.changedOrders.length} individual orders changed outcome between versions.</p>
      <table><thead><tr><th>Opponent</th><th>X total</th><th>Y total</th><th>Diff</th></tr></thead>
      <tbody>${oppRows}</tbody></table></section>
    <section class="panel"><h3>Orders where the result changed (first 8 of ${cmp.changedOrders.length})</h3>
      <table><thead><tr><th>Opponent</th><th>Seed</th><th>Order</th><th>Size/Ceil</th>
      <th>Bid X → Y</th><th>Outcome X → Y</th></tr></thead><tbody>${changed}</tbody></table>
      <h3 style="margin-top:16px">Developer: bot interface + duel log</h3>
      <p class="note">A bot is one function: <code>decideBid(visibleState)</code> → integer bid or
      <code>null</code> to pass. Full interface on the Developer tab.
      <button class="btn" id="btn-export">Export duel log JSON</button>
      <button class="btn" data-view="developer">Import &amp; verify a log</button></p></section>
  </div>`;
}

function renderDeveloper() {
  return `${header()}
  <h2 class="view-title">Developer page — write a bot, export &amp; import duel logs</h2>
  <div class="bottom-grid">
    <section class="panel"><h3>The bot interface (bot-interface.js)</h3>
      <pre class="code">${esc(BOT_INTERFACE_EXAMPLE)}</pre>
      <p class="note">Add your bot object to <code>BUILT_IN_BOTS</code> in
      <code>game/src/built-in-bots.js</code> and it appears in the Arena, the leaderboard
      round-robin and version comparison. <code>visibleState</code> never contains the
      opponent's capacity, score or current bid — bids stay sealed until both are in.
      <code>visible.rng</code> is seeded per duel, so random bots stay deterministic.</p></section>
    <section class="panel"><h3>Duel log export / import (duel-log-export-import.js)</h3>
      <p class="note">Current duel: seed <b>${esc(state.duel.seed)}</b>, log hash
      <b class="seed-hash">${state.duel.logHash}</b></p>
      <div class="controls">
        <button class="btn primary" id="btn-export">Export duel log JSON</button>
        <button class="btn" id="btn-fill-export">Show log JSON below</button>
      </div>
      <textarea id="import-text" placeholder="Paste a BotArena duel log JSON here, then import — it is re-simulated from its seed and the hash is verified."></textarea>
      <div class="controls"><button class="btn primary" id="btn-import">Import &amp; verify log</button>
      <span id="import-result">${state.importMessage}</span></div>
      <p class="note">A tampered log fails verification: the hash is recomputed and the duel is
      re-simulated from seed + bot ids before anything is displayed.</p></section>
  </div>`;
}

function render() {
  app.innerHTML = `<div class="wrap">${
    state.view === "replay" ? renderReplay()
    : state.view === "leaderboard" ? renderLeaderboard()
    : state.view === "compare" ? renderCompare()
    : state.view === "developer" ? renderDeveloper()
    : renderArena()}</div>`;
  wire();
}

function stopPlaying() {
  state.playing = false;
  if (state.timer) clearInterval(state.timer);
  state.timer = null;
}
function newDuelFromControls() {
  stopPlaying();
  state.botXId = document.getElementById("sel-x").value;
  state.botYId = document.getElementById("sel-y").value;
  state.seed = document.getElementById("inp-seed").value.trim() || "7";
  state.duel = runDuel(findBotById(state.botXId), findBotById(state.botYId), state.seed);
  state.cursor = 0;
  render();
}

function wire() {
  app.querySelectorAll("[data-view]").forEach((b) =>
    b.addEventListener("click", () => { stopPlaying(); state.view = b.dataset.view; render(); }));
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", fn); };
  on("btn-new", newDuelFromControls);
  on("btn-random-seed", () => {
    document.getElementById("inp-seed").value = String(Math.floor(Math.random() * 100000));
    newDuelFromControls();
  });
  on("btn-step", () => { stopPlaying(); state.cursor = Math.min(60, state.cursor + 1); render(); });
  on("btn-back", () => { stopPlaying(); state.cursor = Math.max(0, state.cursor - 1); render(); });
  on("btn-restart", () => { stopPlaying(); state.cursor = 0; render(); });
  on("btn-finish", () => { stopPlaying(); state.cursor = 60; render(); });
  on("btn-play", () => {
    if (state.playing) { stopPlaying(); render(); return; }
    if (state.cursor >= 60) state.cursor = 0;
    state.playing = true; render();
    state.timer = setInterval(() => {
      state.cursor = Math.min(60, state.cursor + 1);
      if (state.cursor >= 60) stopPlaying();
      render();
    }, 650);
  });
  on("btn-export", () => downloadDuelLog(state.duel));
  on("btn-fill-export", () => {
    document.getElementById("import-text").value = exportDuelLogJson(state.duel);
  });
  on("btn-import", () => {
    const text = document.getElementById("import-text").value;
    const result = importDuelLogJson(text);
    if (result.ok) {
      state.duel = result.duel;
      state.botXId = result.duel.botX.id; state.botYId = result.duel.botY.id;
      state.seed = result.duel.seed; state.cursor = 60;
      state.importMessage = `<span class="ok">✓ Log verified — hash ${result.verifiedHash} reproduced from seed. Showing the imported duel in Replay.</span>`;
      state.view = "replay";
    } else {
      state.importMessage = `<span class="bad">✗ Import rejected: ${esc(result.error)}</span>`;
    }
    render();
  });
  const cx = document.getElementById("sel-cx"), cy = document.getElementById("sel-cy");
  if (cx) cx.addEventListener("change", () => { state.compareX = cx.value; render(); });
  if (cy) cy.addEventListener("change", () => { state.compareY = cy.value; render(); });
}

render();
