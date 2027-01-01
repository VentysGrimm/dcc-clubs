const MODULE_ID = "dcc-clubs";
const SUITS = ["clubs", "diamonds", "hearts", "spades"];
const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
const RANK_VALUE = Object.fromEntries(RANKS.map((rank, index) => [rank, index + 2]));

function makeDeck() {
  const deck = SUITS.flatMap(suit => RANKS.map(rank => ({ rank, value: RANK_VALUE[rank], suit })));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function cardText(card) { return `${card.rank} of ${card.suit}`; }
function handValue(cards) {
  const values = cards.map(card => card.value).sort((a, b) => b - a);
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const flush = cards.every(card => card.suit === cards[0].suit);
  const unique = [...new Set(values)].sort((a, b) => b - a);\n  const straight = unique.length === 3 && (unique[0] - unique[2] === 2 || unique.join(",") === "14,3,2");\n  const straightValues = unique.join(",") === "14,3,2" ? [3, 2, 1] : values;
  let category = 0, kickers = values;
  if (groups[0][1] === 3) { category = 4; kickers = [groups[0][0]]; }
  else if (flush && straight) { category = 5; kickers = values; }
  else if (groups[0][1] === 2) { category = 3; kickers = [groups[0][0], groups[1][0]]; }
  else if (flush) category = 2;
  else if (straight) category = 1;
  return { category, kickers, label: ["High card", "Straight", "Flush", "Pair", "Three of a kind", "Straight flush"][category] };
}
function compareHands(a, b) {
  const av = handValue(a), bv = handValue(b);
  if (av.category !== bv.category) return av.category - bv.category;
  for (let i = 0; i < Math.max(av.kickers.length, bv.kickers.length); i++) {
    const diff = (av.kickers[i] ?? 0) - (bv.kickers[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}
function whisper(user, content) {
  if (!user) return;
  ChatMessage.create({ content, whisper: [user.id], speaker: { alias: "Desperado Casino Dealer" } });
}

class ThreeDrawBluffMenu extends FormApplication {
  static get defaultOptions() {
    return foundry.utils.mergeObject(super.defaultOptions, { id: "dcc-clubs-three-draw-bluff", title: "Three-Draw Bluff", width: 420, height: "auto" });
  }
  async _renderInner() {
    const root = document.createElement("div");
    root.innerHTML = '<h2>Three-Draw Bluff</h2><p>Open the GM-controlled table to run a complete hand for 2–6 players.</p><button type="button">Start a hand</button>';
    root.querySelector("button").addEventListener("click", () => ThreeDrawBluff.start());
    return root;
  }
  async _updateObject() {}
}

class ThreeDrawBluff {
  static start() {
    if (!game.user.isGM) return ui.notifications.warn("Only the GM can run the casino table.");
    const content = '<p>Enter one player per line as <code>Player name | User name | ante</code>. User name is the Foundry user name used for private card whispers. Example: <code>Rook | RookPlayer | 10</code>.</p><textarea name="players" style="width:100%;height:130px">Player 1 |  | 10\nPlayer 2 |  | 10</textarea><p>Ante and each bet must be 5–25 credits. Players without a matching user name are shown to the GM only.</p>';
    new Dialog({
      title: "Three-Draw Bluff — Set up hand",
      content,
      buttons: {
        deal: { label: "Collect antes & deal", callback: html => {
          const players = html.find('[name="players"]').val().split("\n").map(line => {
            const [name, userName, anteText] = line.split("|").map(part => part.trim());
            return { name, userName, ante: Number(anteText) };
          }).filter(player => player.name);
          if (players.length < 2 || players.length > 6 || players.some(player => !Number.isInteger(player.ante) || player.ante < 5 || player.ante > 25)) {
            ui.notifications.error("Enter 2–6 players with whole-number antes from 5 to 25 credits.");
            return;
          }
          const users = game.users.contents;
          for (const player of players) player.user = users.find(user => user.name.toLowerCase() === player.userName.toLowerCase());
          ThreeDrawBluff.run(players);
        } }
      },
      default: "deal"
    }).render(true);
  }

  static async run(players) {
    const deck = makeDeck();
    const state = { players: players.map(player => ({ ...player, cards: [deck.pop(), deck.pop(), deck.pop()], folded: false, committed: player.ante })), deck, pot: players.reduce((sum, player) => sum + player.ante, 0), round: 1 };
    for (const player of state.players) whisper(player.user, `<h2>Three-Draw Bluff — Your concealed hand</h2><p>${player.cards.map(cardText).join("<br>")}</p><p>Keep these cards secret until the showdown.</p>`);
    await ThreeDrawBluff.showStatus(state, "Antes collected. Three cards dealt; each player has received a private whisper.");
    await ThreeDrawBluff.betting(state, "Opening betting", 1);
    const active = state.players.filter(player => !player.folded);
    if (active.length > 1) await ThreeDrawBluff.drawPhase(state);
    if (state.players.filter(player => !player.folded).length > 1) await ThreeDrawBluff.betting(state, "Final betting", 2);
    ThreeDrawBluff.showdown(state);
  }

  static showStatus(state, message) {
    const rows = state.players.map(player => `<li>${player.name}: ${player.folded ? "folded" : "active"} — committed ${player.committed} credits</li>`).join("");
    new Dialog({ title: "Three-Draw Bluff — Table", content: `<p>${message}</p><p><b>Pot:</b> ${state.pot} credits</p><ul>${rows}</ul>`, buttons: { next: { label: "Continue" } }, default: "next" }).render(true);
    return Promise.resolve();
  }

  static async betting(state, title, round) {
    for (const player of state.players.filter(item => !item.folded)) {
      if (state.players.filter(item => !item.folded).length < 2) break;
      await new Promise(resolve => new Dialog({
        title: `Three-Draw Bluff — ${title}`,
        content: `<p><b>${player.name}</b> is up. Pot: ${state.pot} credits. Current commitment: ${player.committed}.</p><p>Enter a raise amount from 0 to 25 credits. A raise is added to the pot; 0 checks/calls.</p><input name="raise" type="number" min="0" max="25" value="0" style="width:100%"><p><label><input type="checkbox" name="fold"> Fold instead</label></p>`,
        buttons: {
          act: { label: "Submit action", callback: html => {
            if (html.find('[name="fold"]').is(":checked")) player.folded = true;
            else {
              const amount = Number(html.find('[name="raise"]').val());
              if (!Number.isInteger(amount) || amount < 0 || amount > 25) { ui.notifications.error("Raise must be a whole number from 0 to 25."); return false; }
              player.committed += amount; state.pot += amount;
            }
            resolve();
          } }
        },
        close: () => resolve()
      }).render(true));
    }
    state.round = round;
  }

  static async drawPhase(state) {
    for (const player of state.players.filter(item => !item.folded)) {
      await new Promise(resolve => new Dialog({
        title: `Three-Draw Bluff — Draw phase: ${player.name}`,
        content: `<p>Your current hand (GM view): ${player.cards.map(cardText).join(", ")}</p><p>Choose how many cards to discard (0–2). Replacements are dealt immediately.</p><select name="discard"><option value="0">Stand pat (0)</option><option value="1">Discard 1</option><option value="2">Discard 2</option></select>`,
        buttons: { draw: { label: "Draw", callback: html => {
          const count = Number(html.find('[name="discard"]').val());
          player.cards.splice(0, count);
          while (player.cards.length < 3) player.cards.push(state.deck.pop());
          whisper(player.user, `<h2>Three-Draw Bluff — Updated hand</h2><p>${player.cards.map(cardText).join("<br>")}</p>`);
          resolve();
        } } },
        close: () => resolve()
      }).render(true));
    }
  }

  static async bluffPhase(state) {
    const active = state.players.filter(player => !player.folded);
    if (active.length < 2) return;
    const options = active.map(player => `<option value="${player.name}">${player.name}</option>`).join("");
    await new Promise(resolve => new Dialog({
      title: "Three-Draw Bluff — Optional Personality bluff",
      content: `<p>GM may skip this step. Choose the player attempting the one-time bluff, then enter the rolled Personality check and the highest opposing Personality score.</p><select name="bluffer" style="width:100%">${options}</select><label>Bluffer's check total <input name="check" type="number" style="width:100%"></label><label>Highest opposing Personality score <input name="target" type="number" style="width:100%"></label>`,
      buttons: {
        skip: { label: "Skip bluff", callback: () => resolve() },
        check: { label: "Resolve bluff", callback: html => {
          const bluffer = active.find(player => player.name === html.find('[name="bluffer"]').val());
          const check = Number(html.find('[name="check"]').val());
          const target = Number(html.find('[name="target"]').val());
          if (!Number.isFinite(check) || !Number.isFinite(target)) { ui.notifications.error("Enter both check totals."); return false; }
          if (check <= target) {
            ChatMessage.create({ content: `${bluffer.name}'s Personality bluff fails. The player may still take an ordinary final betting action.` });
            resolve();
            return;
          }
          state.pot += bluffer.ante;
          bluffer.committed += bluffer.ante;
          ChatMessage.create({ content: `${bluffer.name} succeeds on the Personality bluff and announces a raise of ${bluffer.ante} credits. Each opponent must call or fold.` });
          resolve();
        } }
      },
      close: () => resolve()
    }).render(true));
    // A successful bluff is a pressure raise. The GM records opponents' calls/folds in the final betting stage.
  }

  static showdown(state) {
    const active = state.players.filter(player => !player.folded);
    if (!active.length) {
      ChatMessage.create({ content: `Three-Draw Bluff ended with no active players. Pot of ${state.pot} credits requires GM review.` });
      return;
    }
    const ranked = active.map(player => ({ player, value: handValue(player.cards) })).sort((a, b) => compareHands(b.player.cards, a.player.cards));
    const best = ranked[0];
    const winners = ranked.filter(entry => compareHands(entry.player.cards, best.player.cards) === 0).map(entry => entry.player);
    const share = Math.floor(state.pot / winners.length);
    const remainder = state.pot - share * winners.length;
    const result = ranked.map(entry => `<li>${entry.player.name}: ${entry.value.label} — ${entry.player.cards.map(cardText).join(", ")}</li>`).join("");
    ChatMessage.create({ content: `<h2>Three-Draw Bluff — Showdown</h2><p>Pot: ${state.pot} credits</p><ul>${result}</ul><p><b>Winner(s):</b> ${winners.map(player => player.name).join(", ")}. Each receives ${share} credits${remainder ? `; ${remainder} credit(s) remain for GM allocation` : ""}.</p><p>GM: distribute the pot manually and resolve any optional Personality bluff or disputes.</p>` });
  }
}

Hooks.once("init", () => {
  game.settings.registerMenu(MODULE_ID, "threeDrawBluffMenu", {
    name: "Three-Draw Bluff",
    label: "Open Three-Draw Bluff",
    hint: "Run a GM-controlled Three-Draw Bluff hand.",
    icon: "fas fa-clone",
    type: ThreeDrawBluffMenu,
    restricted: true
  });
});
