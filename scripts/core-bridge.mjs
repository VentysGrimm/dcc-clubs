const ID = "dcc-clubs";
const CAPABILITIES = ["clubs.content", "clubs.games", "clubs.merchants", "clubs.quests"];
let core;
function emit(topic, payload) {
  try { core?.events.publish(topic, foundry.utils.deepClone(payload), { source: ID }); }
  catch (error) { core?.diagnostics.report("warn", "clubs-bridge-publish", error.message, { topic }); }
}
Hooks.once("ready", () => {
  core = game.dccCore;
  if (!core) return console.info("DCC Clubs | DCC Core not active; standalone mode retained.");
  const check = core.compatibility.check({ moduleId: ID, requiredApi: 1, minimumFoundry: 14, maximumFoundry: 14 });
  if (!check.compatible) { core.diagnostics.report("warn", "module-incompatible", ID + " cannot use this Core/Foundry version.", check); return; }
  core.registry.register(ID, { title: "DCC Clubs", version: game.modules.get(ID)?.version ?? "unknown", apiVersion: 1, capabilities: CAPABILITIES });
  core.registry.setStatus(ID, "active");
  Hooks.on("dccClubs:contentImported", payload => emit("clubs.content.imported", payload));
  Hooks.on("updateActor", actor => { const club = actor.getFlag(ID, "club"); if (club) emit("clubs.actor.updated", { actorId: actor.id, actorName: actor.name, club }); });
  Hooks.on("dccClubs:gameCompleted", payload => emit("clubs.game.completed", payload));
  Hooks.on("dccClubs:questUpdated", payload => emit("clubs.quest.updated", payload));
  core.events.subscribe("systemai.announcement.created", event => Hooks.callAll("dccClubs:systemAnnouncement", foundry.utils.deepClone(event.payload)), { owner: ID });
  emit("clubs.bridge.ready", { version: game.modules.get(ID)?.version ?? null });
  console.info("DCC Clubs | DCC Core bridge active.");
});
