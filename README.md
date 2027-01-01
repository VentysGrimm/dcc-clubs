# DCC Clubs — Foundry VTT V14

Unofficial fan-made content module for the Dungeon Crawler Carl RPG.

## Included
- Desperado Club and Club Vanquisher journals, districts, rules, and service menus
- 10 NPCs, 8 membership/utility items, 6 quests, 4 location and club complication roll tables
- GM operations guide with optional mutually-exclusive full-membership rule
- Desperado Casino with seven documented games, casino staff, event table, services, and hooks; all seven games have GM-operated Foundry minigame workflows
- Club Vanquisher Arena with named staff, duel, team-trial, and hazard-run formats plus its own event table
- Silk Road and Hobgobs and Boom Sticks automatically registered in the System AI Merchant & Shop Manager when `dcc-systemai` is active

All descriptions, NPCs, quests, prices, and suggestions are fan-created material. Not official content; not affiliated with Matt Dinniman or Renegade Game Studios. No rulebook text or official art included.

## Install
Place this repository folder in `Data/modules/dcc-clubs/`, restart Foundry, enable the module, then as GM open **Game Settings → Module Settings → Import / Update Clubs**.

The importer updates module-managed documents. NPCs use actor type `mob` and store narrative biographies in the system-supported Notes field; they have no preset combat statistics. Utility and membership items use the `gear` item type. The module targets the official system's declared document types. Runtime import and re-import testing in a live V14 world is still required. Prices are suggestions. Membership conflict is a GM-facing optional rule, not automatically enforced.

## Casino minigame implementation\n\nThree-Draw Bluff is available from **Game Settings → Module Settings → System AI → Open Three-Draw Bluff**. The GM workflow handles player/ante setup, private card whispers, capped call/raise/fold rounds, drawing, optional Personality bluff checks with call/fold responses, hand ranking, and showdown. The six other games are available from **Game Settings → Module Settings → System AI → Open Casino Minigames**: Hazard Wheel, House Challenge, Crown & Cinders, Last Call, Pair of Kings, and Wheel of Fortune. These workflows automate the dice outcomes and core payout calculations while leaving credit transfers and GM adjudication in the GM's control. The module does not assume a DCC currency field. No live Foundry runtime testing has been performed; verify dialogs and system compatibility in a disposable V14 world before using in a campaign.\n\n## Compatibility
Foundry VTT V14. Requires the official **Dungeon Crawler Carl** Foundry system (`dungeon-crawler-carl`) version 2.0.0 or newer.
