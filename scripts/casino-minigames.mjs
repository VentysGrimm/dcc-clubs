const MODULE_ID = "dcc-clubs";
const casinoGames = [
  ["three-draw-bluff", "Three-Draw Bluff"], ["hazard-wheel", "Hazard Wheel"],
  ["house-challenge", "House Challenge"], ["crown-and-cinders", "Crown & Cinders"],
  ["last-call", "Last Call"], ["pair-of-kings", "Pair of Kings"], ["wheel-of-fortune", "Wheel of Fortune"]
];
const roll = sides => Math.floor(Math.random() * sides) + 1;
const credits = n => `${n} credits`;
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function casinoChat(title, body) {
  return ChatMessage.create({ speaker: { alias: "Desperado Casino Dealer" }, content: `<h2>${title}</h2>${body}` });
}
function askDialog(title, content, buttons) {
  return new Promise(resolve => new Dialog({ title, content, buttons: Object.fromEntries(Object.entries(buttons).map(([key, button]) => [key, { label: button.label, callback: html => resolve(button.run(html)) }])), default: Object.keys(buttons)[0], close: () => resolve(null) }).render(true));
}
function parsePlayers(raw, min, max, minStake, maxStake) {
  const players = raw.split("\n").map(line => {
    const [name, stakeText, sideText] = line.split("|").map(part => part.trim());
    return { name, stake: Number(stakeText), side: sideText ? Number(sideText) : 0 };
  }).filter(player => player.name);
  if (players.length < min || players.length > max || players.some(p => !Number.isInteger(p.stake) || p.stake < minStake || p.stake > maxStake || !Number.isInteger(p.side) || p.side < 0 || p.side > 5)) {
    throw new Error(`Enter ${min}–${max} players with whole-number stakes from ${minStake} to ${maxStake}. Optional side stakes must be whole numbers of 0 or more.`);
  }
  return players;
}
async function setupPlayers(title, instructions, min, max, minStake, maxStake, side = false) {
  const example = side ? "Player 1 | 10 | 2\nPlayer 2 | 10 | 0" : "Player 1 | 10\nPlayer 2 | 10";
  const raw = await askDialog(title, `<p>${instructions}</p><p>One player per line: <code>Name | stake${side ? " | side stake | exact result (Hazard Wheel) or low/middle/high (Fortune)" : ""}</code>.</p><textarea name="players" style="width:100%;height:120px">${example}</textarea>`, { start: { label: "Start game", run: html => html.find('[name="players"]').val() } });
  if (raw === null) return null;
  try { return parsePlayers(raw, min, max, minStake, maxStake); } catch (error) { ui.notifications.error(error.message); return setupPlayers(title, instructions, min, max, minStake, maxStake, side); }
}
async function hazardWheel() {
  const players = await setupPlayers("Hazard Wheel", "Independent bets; stakes 10–50. Optional exact-result side stake 0–5 is entered after the main stake.", 1, 20, 10, 50, true);
  if (!players) return;
  const result = roll(6);
  const rows = players.map(p => {
    const main = result === 1 ? 0 : result <= 3 ? p.stake : result <= 5 ? Math.floor(p.stake * 1.25) : Math.floor(p.stake * 1.5);
    const side = p.side ? (p.side <= 5 && Number(p.call) === result ? p.side * 4 : 0) : 0;
    return `<tr><td>${escapeHtml(p.name)}</td><td>${p.stake}</td><td>${main}</td><td>${side}</td></tr>`;
  }).join("");
  await casinoChat("Hazard Wheel", `<p>1d6 result: <b>${result}</b>.</p><table><tr><th>Player</th><th>Main stake</th><th>Main return</th><th>Exact-result side return</th></tr>${rows}</table><p>Returns include stake. Side stake only wins if its entered value equals the result. Side return is 4× the side stake when the entered exact-result call matches; verify side stakes are 0–5.</p>`);
}
async function wheelFortune() {
  const players = await setupPlayers("Wheel of Fortune", "Independent bets; main stake 5–50 credits. Optional color side stake is entered as 0–5 credits.", 1, 20, 5, 50, true);
  if (!players) return;
  const result = roll(12);
  const band = result <= 5 ? "Empty purse" : result <= 8 ? "Fortune's favor" : result <= 10 ? "Silver prize" : result === 11 ? "Golden prize" : "Grand fortune";
  const multiplier = result <= 5 ? 0 : result <= 8 ? 1 : result <= 10 ? 1.5 : result === 11 ? 3 : 5;
  const rows = players.map(p => {
    const main = Math.floor(p.stake * multiplier);
    const group = result <= 4 ? "low" : result <= 8 ? "middle" : "high";\n    const side = p.side && p.call.toLowerCase() === group ? Math.floor(p.side * 2) : 0;
    return `<tr><td>${escapeHtml(p.name)}</td><td>${p.stake}</td><td>${main}</td><td>${side}</td></tr>`;
  }).join("");
  await casinoChat("Wheel of Fortune", `<p>1d12 result: <b>${result} — ${band}</b>.</p><table><tr><th>Player</th><th>Main stake</th><th>Main return</th><th>Side return*</th></tr>${rows}</table><p>Color side wagers pay 2× total return when the selected low (1–4), middle (5–8), or high (9–12) group hits. Main returns include the original stake.</p>`);
}
async function houseChallenge() {
  const raw = await askDialog("House Challenge", `<p>Two contestants stake equally (10–100 credits). Choose an agreed contest and enter their check totals.</p><label>Contestant A <input name="a"></label><label>Contestant B <input name="b"></label><label>Stake each (10–100) <input name="stake" type="number" min="10" max="100" value="10"></label><label>A check total <input name="rollA" type="number"></label><label>B check total <input name="rollB" type="number"></label>`, {
    resolve: { label: "Resolve contest", run: html => ({ a: html.find('[name="a"]').val(), b: html.find('[name="b"]').val(), stake: Number(html.find('[name="stake"]').val()), rollA: Number(html.find('[name="rollA"]').val()), rollB: Number(html.find('[name="rollB"]').val()) }) }
  });
  if (!raw) return;
  if (!raw.a || !raw.b || !Number.isInteger(raw.stake) || raw.stake < 10 || raw.stake > 100 || !Number.isFinite(raw.rollA) || !Number.isFinite(raw.rollB)) return ui.notifications.error("Enter two names, a 10–100 credit stake, and both check totals.");
  const pot = raw.stake * 2, fee = Math.floor(pot * .1);
  if (raw.rollA === raw.rollB) { const sudden = await askDialog("House Challenge — Tie", "The checks tied. Play one sudden-death round or split the pot?", { sudden: { label: "Sudden death", run: () => true }, split: { label: "Split pot", run: () => false } }); if (sudden) { const next = await askDialog("House Challenge — Sudden-death checks", `<p>Choose a different contest approach and enter the new check totals.</p><label>${escapeHtml(raw.a)} <input name="a" type="number"></label><label>${escapeHtml(raw.b)} <input name="b" type="number"></label>`, { resolve: { label: "Resolve", run: html => ({ a: Number(html.find("[name=a]").val()), b: Number(html.find("[name=b]").val()) }) } }); if (!next || !Number.isFinite(next.a) || !Number.isFinite(next.b)) return ui.notifications.error("Enter both sudden-death check totals."); if (next.a === next.b) return casinoChat("House Challenge — Second tie", `<p>Sudden death tied again. Split ${credits(pot)}; house fee waived.</p>`); const winner = next.a > next.b ? raw.a : raw.b; return casinoChat("House Challenge — Sudden death", `<p>Sudden-death totals: ${escapeHtml(raw.a)} ${next.a}, ${escapeHtml(raw.b)} ${next.b}. ${escapeHtml(winner)} wins ${credits(pot - fee)} after fee.</p>`); } return casinoChat("House Challenge — Tie", `<p>${escapeHtml(raw.a)} and ${escapeHtml(raw.b)} tied at ${raw.rollA}. Split the ${credits(pot)} pot; fee waived.</p>`); }
  const winner = raw.rollA > raw.rollB ? raw.a : raw.b;
  await casinoChat("House Challenge", `<p>${escapeHtml(raw.a)} rolled ${raw.rollA}; ${escapeHtml(raw.b)} rolled ${raw.rollB}.</p><p><b>Winner:</b> ${escapeHtml(winner)} receives ${credits(pot - fee)} after the 10% house fee (${credits(fee)}).</p>`);
}
async function crownAndCinders() {
  const players = await setupPlayers("Crown & Cinders", "2–8 players, stake 5–20 credits each. Each player may optionally raise once by their original stake.", 2, 8, 5, 20);
  if (!players) return;
  const target = roll(6) + roll(6);
  const results = [];
  for (const p of players) {
    const choice = await askDialog(`Crown & Cinders — ${p.name}`, `Dealer target is <b>${target}</b>. Choose call, raise once, or fold.`, {
      call: { label: "Call", run: () => "call" }, raise: { label: "Raise", run: () => "raise" }, fold: { label: "Fold", run: () => "fold" }
    });
    if (choice === "fold" || choice === null) { results.push({ ...p, folded: true, committed: p.stake }); continue; }
    const committed = p.stake * (choice === "raise" ? 2 : 1);
    const total = roll(6) + roll(6);
    results.push({ ...p, folded: false, committed, total, returned: total > target ? committed * 2 : total === target ? committed : 0, natural: total === 12 });
  }
  const rows = results.map(p => `<li>${escapeHtml(p.name)}: ${p.folded ? "folded" : `rolled ${p.total}; ${credits(p.returned)} return${p.natural ? " (natural 12 bonus applies; GM award one extra stake)" : ""}`}</li>`).join("");
  await casinoChat("Crown & Cinders", `<p>Dealer target: <b>${target}</b>.</p><ul>${rows}</ul><p>Winning returns are 2× committed stake; ties push; losses return 0. A natural 12 bonus is called out for GM award per journal rule.</p>`);
}
async function lastCall() {
  const players = await setupPlayers("Last Call", "1–6 players; stake 5–25 credits. Each player can bank or press after each roll, up to four presses after the opening roll.", 1, 6, 5, 25);
  if (!players) return;
  const output = [];
  for (const p of players) {
    let total = 0, presses = 0, returned = 0, reason = "";
    while (true) {
      const die = roll(6); total += die;
      if (die === 1) { reason = "natural 1 — lost"; break; }
      if (total >= 21) { reason = "bust — lost"; break; }
      const bank = await askDialog(`Last Call — ${p.name}`, `Roll: <b>${die}</b>. Running total: <b>${total}</b>. Bank now or press again?`, {
        bank: { label: "Bank", run: () => true }, press: { label: "Press", run: () => false }
      });
      if (bank === null || bank) {
        returned = total >= 15 ? p.stake * 2 : p.stake;
        reason = `banked at ${total}`; break;
      }
      if (presses >= 4) { returned = total >= 15 ? p.stake * 2 : p.stake; reason = "maximum presses reached; auto-banked"; break; }
      presses++;
    }
    output.push(`<li>${escapeHtml(p.name)}: ${reason}; rolls total ${total}; return ${credits(returned)}</li>`);
  }
  await casinoChat("Last Call", `<ul>${output.join("")}</ul><p>Returns include original stake. Natural 1 and 21+ bust lose the stake.</p>`);
}
async function pairOfKings() {
  const raw = await askDialog("Pair of Kings", `<p>Exactly two players. Enter names, equal stakes (10–40), and Personality check totals. Dice are rolled secretly by the tool.</p><label>Player A <input name="a"></label><label>Player B <input name="b"></label><label>Stake each <input name="stake" type="number" min="10" max="40" value="20"></label><label>A Personality total <input name="pa" type="number"></label><label>B Personality total <input name="pb" type="number"></label>`, {
    resolve: { label: "Deal hidden dice", run: html => ({ a: html.find('[name="a"]').val(), b: html.find('[name="b"]').val(), stake: Number(html.find('[name="stake"]').val()), pa: Number(html.find('[name="pa"]').val()), pb: Number(html.find('[name="pb"]').val()) }) }
  });
  if (!raw) return;
  if (!raw.a || !raw.b || !Number.isInteger(raw.stake) || raw.stake < 10 || raw.stake > 40 || !Number.isFinite(raw.pa) || !Number.isFinite(raw.pb)) return ui.notifications.error("Enter two names, a 10–40 credit stake, and both Personality totals.");
  const a = roll(6) + roll(6), b = roll(6) + roll(6);
  const initiative = raw.pa === raw.pb ? raw.a : raw.pa > raw.pb ? raw.a : raw.b;
  const response = await askDialog("Pair of Kings — Betting", `Hidden rolls dealt. ${escapeHtml(initiative)} has initiative. Will the first player raise 5 credits?`, {
    raise: { label: "Raise 5", run: () => true }, stand: { label: "Stand", run: () => false }
  });
  let raised = !!response;
  if (raised) {
    const opponent = raiseBy === raw.a ? raw.b : raw.a;\n    const called = await askDialog("Pair of Kings — Response", `${escapeHtml(opponent)}: call the 5-credit raise or fold?`, {
      call: { label: "Call", run: () => true }, fold: { label: "Fold", run: () => false }
    });
    if (!called) { const pot = raw.stake * 2 + 5, fee = Math.floor(pot * .1); return casinoChat("Pair of Kings", `<p>${escapeHtml(opponent)} folded. ${escapeHtml(raiseBy)} takes ${credits(pot - fee)} after the 10% house fee.</p>`); }
  }
  const pot = raw.stake * 2 + (raised ? 10 : 0), fee = Math.floor(pot * .1);
  if (a === b) { const sudden = await askDialog("Pair of Kings — Tie", "Both hidden totals match. Play sudden death or split the pot?", { sudden: { label: "Sudden death", run: () => true }, split: { label: "Split pot", run: () => false } }); if (!sudden) return casinoChat("Pair of Kings — Tie", `<p>Both players rolled ${a}. Split ${credits(pot)}; house fee waived.</p>`); let da = roll(6), db = roll(6); if (da === db) { da = roll(6); db = roll(6); } if (da === db) return casinoChat("Pair of Kings — Second tie", `<p>Sudden-death dice tied twice. Split ${credits(pot)}.</p>`); const winner = da > db ? raw.a : raw.b; return casinoChat("Pair of Kings — Sudden death", `<p>Sudden-death dice: ${escapeHtml(raw.a)} ${da}, ${escapeHtml(raw.b)} ${db}. ${escapeHtml(winner)} receives ${credits(pot - fee)}.</p>`); }
  const winner = a > b ? raw.a : raw.b;
  await casinoChat("Pair of Kings — Reveal", `<p>${escapeHtml(raw.a)}: ${a}. ${escapeHtml(raw.b)}: ${b}.</p><p><b>${escapeHtml(winner)}</b> wins ${credits(pot - fee)} after the 10% fee.</p>`);
}
async function runCasinoGame(id) {
  if (!game.user.isGM) return ui.notifications.warn("Only the GM can operate casino games.");
  try {
    if (id === "hazard-wheel") return await hazardWheel();
    if (id === "wheel-of-fortune") return await wheelFortune();
    if (id === "house-challenge") return await houseChallenge();
    if (id === "crown-and-cinders") return await crownAndCinders();
    if (id === "last-call") return await lastCall();
    if (id === "pair-of-kings") return await pairOfKings();
    if (id === "three-draw-bluff") return ui.notifications.info("Use the dedicated Three-Draw Bluff menu.");
  } catch (error) { console.error("DCC Clubs | Casino minigame error", error); ui.notifications.error(error.message); }
}
class CasinoMinigamesMenu extends FormApplication {
  static get defaultOptions() { return foundry.utils.mergeObject(super.defaultOptions, { id: "dcc-clubs-casino-games", title: "Desperado Casino Minigames", width: 460, height: "auto" }); }
  async _renderInner() {
    const root = document.createElement("div");
    root.innerHTML = '<h2>Desperado Casino</h2><p>Choose a GM-operated minigame. Results are posted to chat; the GM remains responsible for collecting and distributing credits.</p>' + casinoGames.filter(([id]) => id !== "three-draw-bluff").map(([id, name]) => `<p><button type="button" data-game="${id}" style="width:100%">Run ${name}</button></p>`).join("");
    root.querySelectorAll("button[data-game]").forEach(button => button.addEventListener("click", () => runCasinoGame(button.dataset.game)));
    return root;
  }
  async _updateObject() {}
}
Hooks.once("init", () => {
  game.settings.registerMenu(MODULE_ID, "casinoMinigamesMenu", { name: "Desperado Casino Minigames", label: "Open Casino Minigames", hint: "Run the six GM-assisted casino minigames.", icon: "fas fa-dice", type: CasinoMinigamesMenu, restricted: true });
});
