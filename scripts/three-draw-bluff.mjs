const MODULE_ID = "dcc-clubs";
const SYSTEMAI_SETTINGS_ID = "dcc-systemai";
const SUITS = ["clubs", "diamonds", "hearts", "spades"];
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const VALUES = Object.fromEntries(RANKS.map((rank, index) => [rank, index + 2]));
const cardName = card => `${card.rank} of ${card.suit}`;
const rollDeck = () => {
  const deck = SUITS.flatMap(suit => RANKS.map(rank => ({ rank, value: VALUES[rank], suit })));
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  return deck;
};
function scoreHand(cards) {
  const values = cards.map(card => card.value).sort((a, b) => b - a);
  const unique = [...new Set(values)].sort((a, b) => b - a);
  const counts = new Map(); values.forEach(value => counts.set(value, (counts.get(value) || 0) + 1));
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(card => card.suit === cards[0].suit);
  const wheel = unique.join(",") === "14,3,2";
  const straight = unique.length === 3 && (unique[0] - unique[2] === 2 || wheel);
  const straightRanks = wheel ? [3, 2, 1] : values;
  if (groups[0][1] === 3) return { rank: 6, name: "Three of a kind", tie: [groups[0][0]] };
  if (flush && straight) return { rank: 5, name: "Straight flush", tie: straightRanks };
  if (straight) return { rank: 4, name: "Straight", tie: straightRanks };
  if (flush) return { rank: 3, name: "Flush", tie: values };
  if (groups[0][1] === 2) return { rank: 2, name: "Pair", tie: [groups[0][0], groups[1][0]] };
  return { rank: 1, name: "High card", tie: values };
}
function compareHands(a, b) {
  const x = scoreHand(a), y = scoreHand(b);
  if (x.rank !== y.rank) return x.rank - y.rank;
  for (let i = 0; i < Math.max(x.tie.length, y.tie.length); i++) if ((x.tie[i] || 0) !== (y.tie[i] || 0)) return (x.tie[i] || 0) - (y.tie[i] || 0);
  return 0;
}
function dialog(title, content, buttons) {
  return new Promise(resolve => new Dialog({ title, content, buttons: Object.fromEntries(Object.entries(buttons).map(([key, item]) => [key, { label: item.label, callback: html => resolve(item.run(html)) }])), default: Object.keys(buttons)[0], close: () => resolve(null) }).render(true));
}
function privateCards(player, label) {
  if (player.user) ChatMessage.create({ speaker: { alias: "Desperado Casino Dealer" }, whisper: [player.user.id], content: `<h2>Three-Draw Bluff — ${label}</h2><p>${player.cards.map(cardName).join("<br>")}</p><p>Keep your hand concealed.</p>` });
}
async function bettingRound(state, label) {
  const active = state.players.filter(player => !player.folded);
  if (active.length < 2) return;
  let currentBet = Math.max(...active.map(player => player.committed));
  let pending = new Set(active.map(player => player.name));
  const raised = new Set();
  let guard = 0;
  while (pending.size && state.players.filter(player => !player.folded).length > 1 && guard++ < 50) {
    const player = state.players.find(item => item.name === [...pending][0]);
    pending.delete(player.name);
    if (player.folded) continue;
    const due = currentBet - player.committed;
    const canRaise = !raised.has(player.name) && player.committed + due + player.ante <= 25;
    const action = await dialog(`Three-Draw Bluff — ${label}: ${player.name}`,
      `<p>Pot: ${state.pot} credits. Current bet: ${currentBet}. Your contribution: ${player.committed}. To call: ${due}.</p><p>Raise adds one ante (${player.ante}) and is limited to once per player this round. Total contribution may not exceed 25 credits.</p>`,
      { call: { label: due ? `Call ${due}` : "Check", run: () => "call" }, ...(canRaise ? { raise: { label: "Raise one ante", run: () => "raise" } } : {}), fold: { label: "Fold", run: () => "fold" } });
    if (action === "fold" || action === null) { player.folded = true; continue; }
    if (action === "raise") {
      const amount = due + player.ante;
      player.committed += amount; state.pot += amount; currentBet = player.committed; raised.add(player.name);
      pending = new Set(state.players.filter(p => !p.folded && p.name !== player.name && p.committed < currentBet).map(p => p.name));
    } else {
      player.committed += due; state.pot += due;
    }
    if ([...pending].every(name => { const p = state.players.find(x => x.name === name); return !p || p.folded || p.committed === currentBet; })) pending.clear();
  }
}
async function startThreeDraw() {
  if (!game.user.isGM) return ui.notifications.warn("Only the GM can run this table.");
  const raw = await dialog("Three-Draw Bluff — Set up", '<p>One player per line: <code>Character name | Foundry user name (optional) | ante (5–25)</code>.</p><textarea name="players" style="width:100%;height:130px">Player 1 |  | 5\nPlayer 2 |  | 5</textarea>', { deal: { label: "Collect antes and deal", run: html => html.find('[name="players"]').val() } });
  if (!raw) return;
  const users = game.users.contents;
  const players = raw.split("\n").map(line => {
    const [name, userName, anteText] = line.split("|").map(value => value.trim());
    return { name, user: users.find(user => user.name.toLowerCase() === (userName || "").toLowerCase()), ante: Number(anteText), committed: Number(anteText), folded: false, raised: false };
  }).filter(player => player.name);
  if (players.length < 2 || players.length > 6 || players.some(player => !Number.isInteger(player.ante) || player.ante < 5 || player.ante > 25) || players.some(player => player.ante !== players[0].ante)) return ui.notifications.error("Enter 2–6 players with the same whole-number ante from 5–25 credits.");
  const deck = rollDeck(), state = { players, pot: players.reduce((sum, p) => sum + p.ante, 0) };
  for (const player of players) { player.cards = [deck.pop(), deck.pop(), deck.pop()]; privateCards(player, "Your initial hand"); }
  await bettingRound(state, "Opening betting");
  if (players.filter(p => !p.folded).length > 1) {
    for (const player of players.filter(p => !p.folded)) {
      const count = await dialog(`Three-Draw Bluff — Draw: ${player.name}`, `<p>GM view: ${player.cards.map(cardName).join(", ")}</p><p>Choose 0, 1, or 2 cards to discard. Replacements are drawn immediately.</p><select name="count"><option value="0">Stand pat</option><option value="1">Discard 1</option><option value="2">Discard 2</option></select>`, { draw: { label: "Draw cards", run: html => Number(html.find('[name="count"]').val()) } });
      const discard = Number.isInteger(count) && count >= 0 && count <= 2 ? count : 0;
      player.cards.splice(0, discard);
      while (player.cards.length < 3) player.cards.push(deck.pop());
      privateCards(player, "Your updated hand");
    }
  }
  if (players.filter(p => !p.folded).length > 1) {
    const active = players.filter(p => !p.folded);
    const bluff = await dialog("Three-Draw Bluff — Optional Personality bluff", "<p>Choose whether to use the optional bluff check. The GM enters the check and the highest opposing Personality score.</p><select name='player'>" + active.map(p => `<option value="${p.name}">${p.name}</option>`).join("") + "</select><label>Bluffer check total <input name='check' type='number'></label><label>Highest opposing Personality score <input name='target' type='number'></label>", { attempt: { label: "Attempt bluff", run: html => ({ name: html.find('[name="player"]').val(), check: Number(html.find('[name="check"]').val()), target: Number(html.find('[name="target"]').val()) }) }, skip: { label: "Skip", run: () => null } });
    if (bluff && Number.isFinite(bluff.check) && Number.isFinite(bluff.target)) {
      const player = active.find(p => p.name === bluff.name);
      if (player && bluff.check > bluff.target && player.committed + player.ante <= 25) {
        const raise = player.ante; player.committed += raise; state.pot += raise;
        for (const opponent of active.filter(p => p !== player)) {
          const response = await dialog(`Bluff response — ${opponent.name}`, `<p>${player.name} succeeded on the Personality bluff and raised ${raise} credits. Call or fold?</p>`, { call: { label: "Call", run: () => "call" }, fold: { label: "Fold", run: () => "fold" } });
          if (response === "fold" || response === null) opponent.folded = true;
          else if (opponent.committed + raise <= 25) { opponent.committed += raise; state.pot += raise; } else { opponent.folded = true; ChatMessage.create({ content: `${opponent.name} cannot cover the bluff raise within the 25-credit table limit and folds.` }); }
        }
      } else ChatMessage.create({ content: `${player?.name || "Bluff"} failed the Personality bluff or could not raise within the 25-credit table limit.` });
    }
  }
  if (players.filter(p => !p.folded).length > 1) await bettingRound(state, "Final betting");
  const active = players.filter(p => !p.folded);
  if (active.length === 1) return ChatMessage.create({ content: `<h2>Three-Draw Bluff</h2><p>${active[0].name} wins the ${state.pot}-credit pot by making all opponents fold. Distribute the pot.</p>` });
  if (!active.length) return ChatMessage.create({ content: `<h2>Three-Draw Bluff</h2><p>No active players remain. GM review required; pot: ${state.pot}.</p>` });
  const best = active.reduce((winner, player) => compareHands(player.cards, winner.cards) > 0 ? player : winner);
  const winners = active.filter(player => compareHands(player.cards, best.cards) === 0);
  const share = Math.floor(state.pot / winners.length), remainder = state.pot % winners.length;
  const reveal = active.map(player => `<li>${player.name}: ${scoreHand(player.cards).name} — ${player.cards.map(cardName).join(", ")}</li>`).join("");
  ChatMessage.create({ content: `<h2>Three-Draw Bluff — Showdown</h2><p>Pot: ${state.pot} credits</p><ul>${reveal}</ul><p><b>Winner(s):</b> ${winners.map(p => p.name).join(", ")}. Each receives ${share} credits. ${remainder ? remainder + " indivisible credit(s) remain with the house." : ""}</p>` });
}
class ThreeDrawBluffMenu extends FormApplication {
  static get defaultOptions() { return foundry.utils.mergeObject(super.defaultOptions, { id: "dcc-clubs-three-draw-bluff", title: "Three-Draw Bluff", width: 420, height: "auto" }); }
  async _renderInner() {
    const root = document.createElement("div");
    root.innerHTML = '<h2>Three-Draw Bluff</h2><p>GM-controlled three-card draw poker-style game.</p><button type="button">Start a hand</button>';
    root.querySelector("button").addEventListener("click", startThreeDraw);
    return root;
  }
  async _updateObject() {}
}
Hooks.once("init", () => game.settings.registerMenu(SYSTEMAI_SETTINGS_ID, "dccClubsThreeDrawBluff", { name: "Three-Draw Bluff", label: "Open Three-Draw Bluff", hint: "Run a GM-controlled Three-Draw Bluff hand.", icon: "fas fa-clone", type: ThreeDrawBluffMenu, restricted: true }));
