# Handing True Grind to Antigravity — Workflow Guide

## Why "feed it the doc" didn't work

Antigravity is an **agentic coding IDE** (Plan Mode → Implementation Plan artifact → code → browser-tested verification), not a document-to-game compiler. Our two design docs are excellent as a *reference bible*, but on their own they're missing the three things an engineering agent actually needs to start:

1. **A tech stack.** Never specified until now. **Resolved: TypeScript + Phaser 3, via Vite.**
2. **A scoped, buildable first slice.** The docs describe a finished game with 134 classes, procedural dungeons, tile-based building, mood, crafting, etc. all at once. No agent — human or AI — should be asked to build all of that in one task. That's not a failure of the agent, it's a mis-sized ask.
3. **Machine-readable data**, not prose tables. Both docs already write requirements as JSON in places — that's the format to hand over directly, not re-derive from markdown every session.

This handoff fixes all three.

## What to give Antigravity, and where

Set up the workspace folder like this before opening Antigravity:

```
true-grind/
├── docs/
│   ├── true_grind_gdd.md       (full reference — background only)
│   ├── class_system.md          (full reference — background only)
│   └── milestone_1_brief.md     (the actual task for this session)
└── data/
    ├── weapons.json
    ├── classes.json
    └── enemies.json
```

The `docs/` folder is **context, not instructions** — tell Antigravity to consult it for flavor/fantasy/naming, not to try to implement all of it. The `milestone_1_brief.md` is the actual scoped task. The `data/` files are the authoritative source of truth for numbers — the agent should read and extend these files as new content is added, not hand-code weapon/class stats into game logic.

## The prompting workflow (repeat per milestone)

1. **Open a fresh Antigravity task, in Plan Mode.** Don't reuse one long-running task across the whole project — one milestone per task keeps context small and focused.
2. **Prompt it something like this** (adapt per milestone):

   > Read `docs/milestone_1_brief.md` — that's your task. Use `docs/true_grind_gdd.md` and `docs/class_system.md` only as background reference for terminology and fantasy, not as additional scope. Use `data/*.json` as the authoritative schema for weapons/classes/enemies — extend those files if you need new fields, don't hardcode game data into scripts. **Do not write any code yet.** First produce a Task and Implementation Plan artifact, listing the files you'll create and the order you'll build them in. Wait for my approval before executing.

3. **Review the Plan artifact.** Push back on anything that scope-creeps beyond the milestone brief — this is the point where you catch "and I'll also add a building system" before it happens.
4. **Approve, let it execute**, and use the built-in Browser Preview to actually check the running result yourself rather than trusting a "done" status.
5. **Commit to git before starting the next milestone.** Stage (don't push) each working milestone so a bad next run is easy to diff against and roll back from.
6. **Start the next milestone as a new task**, pointing at the next brief (`milestone_2_brief.md`, etc.) once you're happy with the current one.

### Lesson from Milestone 2.1: for stateful/timing bugs, demand real evidence, not a checklist

M2.1 went through five rounds of bugfixes on the same enemy AI, and the walkthroughs for two of those rounds confidently claimed a bug was "fixed and verified" when it demonstrably wasn't — the agent's own manual-verification checklist isn't reliable proof for anything involving state machines, timing, or per-frame logic, because it's easy for an agent to describe what the code *should* do without having actually confirmed what it *does* do frame-by-frame.

What actually broke the stalemate: requiring the walkthrough to include **real console log output from a live browser run** — actual state transitions, actual distance values, actual timestamps — not a description of the fix or a list of checked boxes. Once that was required, the true root cause (a movement-state check that went false mid-animation, causing a 60fps repath loop) showed up immediately in the logs.

**Going forward:** for anything involving a state machine, a timer, or per-frame/per-tick logic (enemy AI, skill cooldowns, scene transitions, status effect ticking), ask for actual log output or a screen recording as part of the walkthrough *before* treating it as done — not just when a bug has already resisted two fix attempts. It's cheap to ask for up front and expensive to discover you need it after multiple false "verified" claims.

## Milestone roadmap (build in this order)

| # | Milestone | Depends On |
|---|---|---|
| 1 | Single character, tile grid, click-to-move, one weapon, one enemy, basic auto-combat, single HP bar | — ✅ done |
| 2 | Two-bar HP (Critical state), Energy bar, skill auto-cast/cooldowns, status effects | M1 ✅ done |
| 2.1 | **Bugfix pass:** enemy pursuit stopping partway, unreliable click-to-engage targeting, enemy aggro-on-damage | M2 |
| 3 | Outpost scene, portal scene transition, Skill Loadout (5 equipped slots, outpost-only swapping), per-skill Autocast toggle | M2.1 |
| 3.1 | Polish/bugfix pass: HUD toggle, dungeon autocast button wiring | M3 |
| 4 | Tile-based build mode, indoor/enclosure detection, first crafting station | M3.1 |
| 5.0 | **Foundational retrofit:** real Level/EXP system replacing the flat proficiency counter used since M1, per-level stat bonuses for Short Swords | M4 |
| 5 | Construction skill (build cost reduction, demolish refund scaling — now built on M5.0's Level system), Automatic Room Classification | M5.0 |
| 5.5 | Hidden Defensive & Regen Skills: Evasion, Parry, Block, Counterattack, Resilience, Health Regen, Mana Regen | M5.0 |
| 6 | Research tree, Skill Books, Alchemy + cure recipes | M2, M5 |
| 7 | Food/Hunger/Spoilage, Mood system (now consumes Room Classification from M5) | M5 |
| 8 | Fixed 4-person party, shared party inventory, dual-wielding unlock | M1, M2 |
| 8.1 | **Bugfix saga (5+ rounds):** portal group movement, strict tile no-stacking, 2×2 formation, full-group engage-on-click — the biggest post-milestone stabilization pass in the project | M8 |
| 9 | **Shield + Bestiary Expansion.** Add Shield as a real equippable item (finally live-verifies Block, gate-tested only since M5.5); add Goblin, Skeleton, and Undead as real implemented enemies using the harvest-tag design already written in `true_grind_gdd.md` Section 11.5. Gives the party-combat engine from M8/8.1 actual content to exercise, and is the first real test of the swarm-trap open question | M8.1 |
| 10 | **Gathering + Cooking.** One gathering skill (Foraging is the simplest starting point) plus the Cooking profession, closing the placeholder-ingredient debt both Milestone 6 (Alchemy's Bandage used Wood) and Milestone 7 (Ration was debug-only) explicitly incurred | M9 |
| 11 | **Combat Medic + Full-Group Retaliation.** Both preconditions have existed since M8 and were explicitly deferred rather than built — Combat Medic's unlock (reviving downed companions) and the group-retaliation behavior captured during the M8.1 bugfix rounds | M9 |
| 12 | **Second full class chain.** Vanguard (Short Swords + Shield, now buildable thanks to M9) as the second real class beyond Fencer, with its own 5-skill kit — the first real proof the class-unlock and skill-kit systems generalize beyond the one example that's existed since Milestone 1 | M9, M5.5 |
| 13 | Procedural dungeon generation, Regions, full bestiary continuation | M9–M12 |

Never ask Antigravity to jump ahead in this list — each milestone assumes the previous ones already work and are committed. **Milestone 3 was inserted after playtesting M2** — the Outpost scene turned out to be a shared prerequisite for both the Skill Loadout system and the building/crafting work originally planned as M3, so it made sense to build the location itself first and let both later milestones build on it. **Milestone 5 was inserted after M4's plan review** — Construction (the skill governing build cost/refund) and Automatic Room Classification are both direct extensions of M4's `BuildingSystem`, best built while that code is fresh rather than bolted on during the unrelated M6 (research tree) work. M4 itself intentionally ships with a flat 100% demolish refund as a placeholder, per `true_grind_gdd.md` Section 9.4 — that's superseded once M5 lands. **Milestone 5.0 was inserted after discovering a foundational gap during M5 review** — every trainable stat since Milestone 1 (Short Swords proficiency) was implemented as a flat counter compared directly against tier thresholds, with no real Level/EXP split and no per-level stat bonuses, despite that being the game's core stated pillar since the very first design conversation. Construction's tier table was about to be built on the same flawed model. M5.0 fixes the underlying system once, retroactively for Short Swords and for Construction if it was already built, before any more skills get added on top of the wrong foundation.

**Milestone 5.5 was added at the same time as this curve retune request** — Evasion, Parry, Block, Counterattack, Resilience, and the two Regen skills were fully specified in the design doc but never scheduled into any actual milestone. It needs one reconciliation before it's built: those skills were originally designed with their own proc-then-directly-add-0.1 growth model, written before M5.0 formalized the shared Level/EXP system. Once M5.0 lands, procs on these skills should grant **EXP** feeding the same shared curve, not increment a raw value directly — bring them onto the universal system rather than leaving a second, different leveling model running in parallel.

**Milestones 9–12 replace what was originally a single Milestone 9 (procedural dungeon generation, Regions, full bestiary), reordered after a full project review.** The original plan would have built a randomization system with almost nothing to randomize — one enemy, one weapon pair, one crafting station. Multiple systems accumulated real, explicitly-flagged debt while party-combat infrastructure absorbed a disproportionate amount of engineering time (an entire multi-round stabilization saga in 8.1): Shield has been the single most-referenced missing piece blocking Block, Vanguard, and meaningful weapon choice since M5.5; Cooking and gathering were placeholder-ingredient debt since M6/M7; Combat Medic and group retaliation have had their preconditions sitting unused since M8. Content now comes before the procedural system that would distribute it — the renumbered Milestone 13 is what the roadmap always called Milestone 9, just built once there's something worth generating dungeons full of.

**Not-yet-numbered future item, captured during M11 planning:** the item-based revive system (Alchemy-crafted, 3-second channel, interrupted by damage) is a real, resolved design spec sitting in `true_grind_gdd.md` Section 6, not yet assigned a milestone. It should probably land once Alchemy's recipe catalog is expanded beyond Bandage — worth reconsidering when scoping whatever milestone eventually deepens the Alchemy/Cooking crafting side further. Current instant revive (`R` key, Party Overview button, console helper) is confirmed to be an intentional testing convenience, not the final mechanic.

**Not-yet-numbered future item, captured during Milestone 13 planning:** the Return Teleporter Crystal mechanic (no free portal home once inside the dungeon — the player must find a crystal placed somewhere in the generated layout to retreat, and interacting with it offers a Continue-to-next-floor vs. Return-to-Outpost choice) is a real, resolved design spec sitting in `true_grind_gdd.md` Section 11.1a. Explicitly deferred by design — the current instant bidirectional portal is a testing convenience, not the final mechanic, matching the same distinction already made for instant revive vs. the future item-based revive system. Implement once active testing of other systems no longer benefits from the easy-return workflow. Worth noting: this also implies multi-floor dungeon progression (Continue → a new, deeper floor), which isn't otherwise specified anywhere yet — that's a real scope addition to keep in mind, not just a portal-placement change.

**Roadmap update after Milestone 14 review — captured during Milestone 15 (Healing Magic) planning:**

1. **Milestone 15 (Healing Magic) now includes Energy Regen** as an eighth hidden defensive/regen skill, added specifically because Mana Regen's gate (requires a magic-school proficiency) leaves every physical class with zero resource-sustain training path — see `class_system.md`'s Hidden Defensive & Regen Skills section for the full mechanic.
2. **Energy/Mana economy rebalancing is explicitly deferred, not urgent, but real** — the current Energy regen rate lets skills auto-fire with effectively no resource constraint. Not fixed now; will be addressed once Energy/Mana potions exist via Alchemy and Energy Regen/Mana Regen are live and tunable together as one balance pass, rather than three separate half-fixes. **Concrete tuning target, captured during Milestone 18 planning:** at early proficiency levels, a spell's Energy cost should be steep enough that a caster with no potions runs dry after roughly 4-5 casts, not dozens. **Correction to the "offensive magic needs no melee conduit" reasoning used when Fire Magic was scoped:** that claim only accounted for one reason a caster might need to fall back to melee (a support spell that can never hit an enemy). Running out of Energy entirely is a second, independent reason that applies to *every* magic school, offensive or not — a Fire mage at 0 Energy is exactly as stuck as an unequipped healer. **Once this rebalance actually makes running dry a real, frequent occurrence (not just theoretically possible), every magic-wielding character — not just Healing Magic's — should be able to equip a Staff and physically fight while Energy regenerates**, generalizing the Staff/spell split from Milestone 15 to all schools, not just support ones. Not built now — Milestone 18's Fire Magic stays self-contained under the current loose economy, where this scenario essentially never comes up; revisit once the rebalance lands and 0-Energy states become common.
3. **Potions boosting regen should also grant bonus EXP toward the relevant regen skill** while active — a resolved design principle, not yet implementable since Energy/Mana potions don't exist yet. See `class_system.md`.
4. **Changeable party leader** — currently fixed to whichever character was created at game start; the ability to designate a different party member as Leader (affecting portal-trigger behavior, camera follow, etc.) is a real future feature, not yet scheduled.
5. **Enemy respawn overhaul — flagged as the clear next priority after Milestone 15.** The current per-enemy debug respawn timer (built for early single-Wolf testing) is explicitly a testing convenience, not final design, and it actively undermines real dungeon-clearing by refilling cleared rooms every few seconds. The intended mechanic — no individual respawns, a floor-wide timer that repopulates one random room when it expires — is fully specified in `true_grind_gdd.md` Section 11.5. This affects the core feel of the dungeon loop more than almost anything else currently outstanding.

**Two more items captured during Milestone 16 review:**
1. **Floor timer calibration expectation.** As more gathering node types and dungeon content get added in future milestones, players legitimately taking longer per floor — and triggering the 300-second floor timer more often — is expected and acceptable, not a regression to defensively tune away. Revisit the actual duration once real content density changes.
2. **Gathering channel + combat interrupt** — a real, resolved design captured in `true_grind_gdd.md` Section 11.2: gathering nodes take a few seconds to harvest (a visible progress bar), and taking damage during that window cancels the gather (no rewards, bar resets) and immediately starts combat with the attacker. Not implemented yet — current Foraging harvests instantly. Worth building once more gathering types exist, since it should apply uniformly to all of them, not be retrofitted onto each one separately.

**Captured during Milestone 18 review — Burn's future-facing design principle (not an M18 change, since no named Fire Magic skills exist yet):** once Fire Magic gets its own 5-skill kit in a future milestone, each named skill should define its own Burn behavior explicitly — guaranteed, elevated chance, or none at all — rather than universally inheriting the base attack's proc chance forever. The base attack's chance (and its per-level/class scaling) is the *default*, not a rule every future skill must follow.
**Decided during the same review:** Ember Adept (Milestone 18's Tier 0 class) does not get a Burn-chance hidden bonus — kept minimal like every other Tier 0 class. Burn-chance class bonuses are deferred to a future, more developed fire-specialization class once one exists.

**Caught during Milestone 19 plan review:** `slime_gel` was proposed as a Mana Potion ingredient, but no Slime enemy has ever been implemented — corrected to `ectoplasm` (an existing, verified Skeleton/Undead drop already tagged for Alchemy). Also flagged: Healing Magic's melee-fallback logic (Milestone 15) was built entirely under the old abundant-Energy assumption and has no explicit branch for "ally needs healing but Energy is insufficient" — needs the same fix Fire Magic's new fallback is getting in Milestone 19, not left as a latent gap now that scarcity is real.

**Rejected during the Healing/Fire Magic EXP misattribution bugfix review:** a proposed fix used `entityName === 'Valerie'` as a fallback condition to disambiguate a bare Staff equip between Healing Magic and Fire Magic. Hardcoded name checks in core combat logic are never acceptable — this project has consistently generalized per-character behavior since Milestone 8 specifically to avoid this. The ambiguity is real (a bare Staff doesn't inherently declare its caster's intended school), but must be resolved via actual trained proficiency (which school the character has invested EXP in, or their unlocked class) with "no autocast, melee only" as the sane default when neither resolves — never by name.

**Resolved and shipped: Skinning and Butchering (Milestone 32).** No longer deferred — kept here only as a historical note that this was once a captured-ahead-of-time idea that paid off.

**Deferred during Milestone 39 (Gardening) planning: Living Vegetable enemies, not yet a milestone.** Enemies that complement Gardening — thematically vegetable/fruit-based, dropping the same produce type they're based on plus Seeds, giving combat a second source of gardening materials alongside dedicated dungeon vegetable nodes. Deliberately not built alongside Gardening itself; captured here so the intent isn't lost. Start with one representative type when picked up, matching the established "smallest correct version first" pattern (Elite/Epic/Boss each started with one before any expansion).

**Major deferred design vision, captured during Dark Knight passive-imbuement discussion — NOT to be built now, explicitly deferred:** every trainable stat in the game (weapon proficiencies, class levels, crafting professions, gathering skills) should eventually give a small, continuous, real stat bonus at every single level gained — not just at specific unlock thresholds. Stated example: roughly +1 HP (or +0.5 HP) per level, similarly for Energy and possibly other stats. The motivation: right now, most levels between named unlock thresholds don't feel meaningfully different from each other — a Level 47 in some skill isn't distinguishable from Level 43 unless a milestone happens to land there. This would make every single point of grinding, in any stat, feel like real, felt character growth, not just progress toward the next specific unlock. Explicitly confirmed: keep working as normal for now; this is a real, intended future direction, not something to start building yet.

**Directly connected technical requirement, confirmed as universal, not Dark-Knight-specific:** every class's Class Level should genuinely continue leveling up to 100, even though named skill unlocks stop at each class's own capstone (typically Level 40). The Level 40 capstone was always meant as "where the last named skill unlocks," never as a hard level cap — this needs a real, explicit audit across every existing class, not assumed to already work correctly just because nothing has tested it before.

**Captured during Milestone 49 (Spears) planning: Javelin class, deferred, not yet a milestone.** Requires `Spears` + `Throwing Weapons` — Throwing Weapons doesn't exist yet as a built weapon type (still on the original master weapon backlog). Same shape as Bows→Scout and Longswords→Dark Knight: build Throwing Weapons as its own weapon milestone first, and Javelin becomes a natural, immediately-buildable follow-up, matching that proven sequencing pattern.

**Captured during Milestone 49 (Spears) planning: a genuinely new mechanical category — Armor Proficiency (Light/Medium/Heavy), leveled through wear, not yet designed or built.** Surfaced because Dragoon (Lancer's evolution) is meant to require a Heavy Armor proficiency threshold. This is significant: every armor piece built so far (Milestones 28 and 33 — Helmet, Body Armor, Necklace, Ring, Accessory) is static equipment with flat stat bonuses. Nothing about wearing armor currently levels up the way weapons, magic, gathering, or crafting proficiencies do. If this is ever built, it would need:
- A real decision on whether wearing any armor trains one generic "armor" proficiency, or whether the specific weight class worn (light/medium/heavy) trains its own distinct proficiency — the latter seems more consistent with how this game already handles school-specific magic training (casting Fire Magic trains `fire_magic` specifically, not a generic "magic" stat).
- Every existing armor piece (Leather Cap, Leather Armor, Silk Cowl, Silk Robe, Bone Necklace, Wolf Claw Ring, Venom Charm) retroactively tagged with a weight class before this could function correctly.
- Confirmed explicitly as genuinely future work — "nothing to worry about now," per direct instruction — but real enough that Dragoon should not be attempted until this exists properly, not built around a shortcut or a fake stand-in requirement.

**Flagged during Milestone 54's citation audit, not yet resolved: M49's shipped "Lancer" and "Hoplite" classes appear to have swapped names relative to `class_system.md`.** The doc's actual entries are Spearman (Spears 10) and Lancer (Spears 30 + Shields 10) — but the game shipped "Lancer" at Spears 10 and "Hoplite" at Spears 30 + Shields 10. Also newly discovered: the doc's real evolution for Lancer is "Storm Lancer" (Spears 30 + Lightning Magic 30 + Lancer Lv 15), a different gate than the previously-discussed "Dragoon" (Heavy Armor). Not yet decided: whether to rename the shipped classes, and whether Dragoon or Storm Lancer (or both) is the intended direction for Lancer's evolution. Deliberately not auto-corrected — retroactive renames have real save/reference consequences worth handling deliberately, not reflexively.

**Captured during Research Points earnability discussion: puzzle minigames for locked doors/chests, connected as a possible future Research Points source.** This was a pre-existing deferred idea from early design capture (puzzle minigames for locked content), not something new. If picked up, it's worth considering as an additional RP source alongside Elite/Epic/Boss kills, lockboxes, and discovery bonuses — but it's a genuine new mechanic requiring real scope, not a number tweak, and should get its own dedicated milestone rather than being folded into the RP-earnability fix.

**Design decision confirmed: no death-wipe punishment for the default difficulty, deliberately.** A full party wipe simply returns the party to the Outpost with zero resource loss or penalty. Real consequences (resource loss, permadeath, or similar) are explicitly reserved for a future harder-difficulty mode, not abandoned as an idea — just not part of the base experience for now.

**Resolved and shipped: Milestone — Tutorial & Onboarding (Alpha-Ready).**
- Built an interactive, non-blocking 10-step onboarding flow managed by `TutorialSystem` and the `#guild-guide-widget` HUD component.
- Strictly maintained "orientation, not documentation" scope discipline — teaching party recruitment, 2x2 movement/camera, portal transition, combat autocast/wipe penalty, safe room gathering, research unlocking, station building, gear forging, and pointing to the Guild Knowledge Base (`[K]`) for deep references.
- Corrected real playtest misconceptions directly in-game (explicitly clarifying that genuinely cleared rooms are safe from ambushes and party wipes carry zero penalty).
- Tutorial progress persists cleanly through storage checkpoints (`GameState` save/load) and survives reloads.
- No gating or hard progression blocks: dismissing early (`✕`) leaves the entire game unconstrained.
- Fully verified via headless browser (Puppeteer) executing the real cold-start loop with live console evidence. Recommended follow-up: run a real human naive test pass before wide alpha distribution.

**Resolved and shipped: Milestone — Armor Proficiency (Light/Medium/Heavy).**
- **Design Resolution**: Confirmed specific weight class leveling (`light_armor`, `medium_armor`, `heavy_armor`) over generic proficiency, matching the school-specific magic and distinct weapon architecture.
- **True Armor Tagging vs. Pure Stat Jewelry**:
  - The 4 true armor pieces in `data/armors.json` (Helmet and Body) are explicitly tagged with their weight class:
    - `leather_cap`: `light` (1.0kg wolf pelt headwear)
    - `leather_armor`: `medium` (5.0kg reinforced wolf hide tunic)
    - `silk_cowl`: `light` (1.0kg spider silk cowl)
    - `silk_robe`: `light` (3.0kg spider silk robe)
  - The 3 jewelry/accessory pieces have **no `weightClass` tag** (pure stat items, zero involvement in armor proficiency):
    - `bone_necklace`: slot `necklace` (+20 HP)
    - `wolf_claw_ring`: slot `ring` (+14 HP)
    - `venom_charm`: slot `accessory` (+26 HP, +5kg carry capacity)
- **Explicit Slot Exclusion & EXP Consistency**:
  - All combat wear hooks (`hit`, `attack`, `kill`) and weight class introspection (`getEquippedArmorWeightClasses()`) **explicitly evaluate only true armor slots (`helmet` and `body`)**, ignoring jewelry slots entirely.
  - Implemented real EXP-on-use pattern: +1 EXP per piece per hit taken (`awardArmorWearExp('hit')`), +1 EXP per unique weight class worn per combat attack (`awardArmorWearExp('attack')`), and +2 EXP per unique weight class on defeating enemies (`awardArmorWearExp('kill')`).
  - **Hit vs. Attack/Kill Distinction (Deliberate Design)**:
    - `hit` is **per-piece**: each true armor piece covering the body absorbs incoming impact (+1 EXP each). Wearing two light pieces (cowl + robe) awards +2 `light_armor` EXP per hit because more armor surface area protects the character.
    - `attack` and `kill` are **per-unique-class**: offensive combat maneuvers are performed within the armor encumbrance class as a whole, not per piece. Deduplication avoids artificial EXP inflation from equipping multiple lightweight items while still cleanly awarding +1/+2 EXP across all active weight classes for mixed loadouts.
  - Follows universal `LevelingSystem` curve with floating combat level-up notifications.
  - Discoveries feed `GameState.discoveredProficiencies`, Knowledge Base Codex, and Party Overview.
- **Resolved Deliberate Gap — `heavy_armor` Trainable from Starter Tier**:
  - Previously untrainable prior to endgame Void armor. Now fully resolved: `iron_greathelm` and `iron_plate_armor` provide starter-tier heavy armor crafted at level 0 armorsmithing from floor-1 materials (`ore`, `leather`), allowing immediate training of `heavy_armor` from the early game. Mid-tier progression continues with `steel_greathelm` and `steel_plate_armor`.
- **Zero Regressions**: Preserved 50/50 two-bar HP split, Outpost-only equip rules, Critical HP floor-of-1 safety, and save/snapshot persistence.

**Resolved and shipped: Milestone — Spellsword.**
- **Citation & Line References**:
  - Exact citation in `docs/class_system (1).md` line 127: `| Spellsword | Longswords 30 + Arcane 10 | Warrior-mage hybrid trainee |`.
  - Also cited at line 157 as a prerequisite for Battlemage (`Spellsword Lv 30 + Fire Magic 20`).
  - GDD Section 12.2 audit confirmed Spellsword is absent from Section 12.2; the 5-skill kit is transparently framed as an original, authentic hybrid design.
- **Weapon Discipline (Pure Longsword Specialist)**:
  - Spellsword has **exactly one valid weapon: Longswords (1H or 2H)**.
  - Zero staff, wand, or Arcane conduit equip path. Regression tests explicitly assert the absence of any conduit/spell weapon pairing in `data/classes.json`.
- **One-Directional Secondary EXP Flow**:
  - Implements the Dark Knight passive-imbuement pattern: every Longsword attack or skill awards full primary EXP (+2 `longswords` EXP) and a secondary share (+1 `arcane_magic` EXP) via `passiveImbuement.secondaryExp`.
- **Unconditional Arcane Magic Scaling**:
  - Spellsword skills scale directly and unconditionally with the character's `arcane_magic` level (`+0.15 * arcane_magic level`), without being gated behind weapon checks.
  - Formally verified with an exact numeric check in tests: Arcane Magic 30 provides precisely `+4.5` bonus damage (`30 × 0.15`).
- **Full 5-Skill Kit (1, 10, 20, 30, 40 Unlock Cadence)**:
  - `arcane_strike` (Lv 1, 12 EN, 2.5s CD): 150% damage melee thrust + Arcane scaling.
  - `runic_infusion` (Lv 10, 18 EN, 12s CD): 8s self-buff imbuing the blade with +25% magic damage and +4 energy siphon on hit.
  - `spell_ward` (Lv 20, 20 EN, 14s CD): 6s protective ward granting 40 shield HP absorption and +20% Parry bonus.
  - `dimensional_lunge` (Lv 30, 25 EN, 8s CD): 4-tile gap-closer teleport and strike dealing 190% damage + Arcane scaling.
  - `blade_beam` (Lv 40 capstone, 35 EN, 15s CD): 4-tile piercing wave dealing 260% damage + Arcane scaling; resonates with Runic Infusion to refund 10 EN and cleave adjacent targets for 60% damage.
- **Status Effects & Passives**:
  - Registered `arcane_vulnerability` (+15% damage amplification), `runic_infusion` (+25% magic damage, +4 energy siphon), and `spell_ward` (40 shield HP, +20% parry).
  - Passive imbuement proc applies `arcane_vulnerability` on melee hits with scaling chance (5% at Lv 1 to 50% at Lv 50+).
- **Verification & Integrity**:
  - Unit test suite `test/milestone_spellsword.test.ts` (all 7 tests passing).
  - Regression test suites `test/milestone_armor_proficiency.test.ts` and `test/milestone58.test.ts` pass cleanly.
  - TypeScript type check (`tsc --noEmit`) and production bundle build (`npm run build`) pass with zero errors.

**Resolved and shipped: Urgent Bugfix — Downed Leader Soft-Lock Elimination (Crystal/Portal Access & Emergency Leader Swap).**
- **The Issue**: Real human playtesting identified that when the Leader is Downed in the dungeon and no revive items are available, the session completely soft-locked. The crystal previously required the Leader specifically to arrive to trigger it, Downed units cannot move or act, and Milestone 45 restricted leader swapping to Outpost-only.
- **Defense-in-Depth Solution (Both Components Shipped)**:
  1. **Generalized Crystal & Portal Interaction (`MainScene.ts`, `OutpostScene.ts`)**:
     - Removed the "Leader only" requirement for Teleporter Crystal and Portal interactions.
     - Any conscious, living party member adjacent to the Teleporter Crystal (or Outpost Portal) immediately opens the crystal modal (or triggers portal transition).
     - When commanded to move toward the crystal/portal, all conscious party members pathfind towards adjacent tiles, and whichever conscious member arrives first triggers the interaction.
     - Downed characters are not commanded to move.
  2. **Emergency Mid-Dungeon Leader Swap Exception (`HUD.ts`, `MainScene.ts`)**:
     - Added an explicit, narrow exception to the Outpost-only leader swap rule: leadership can be reassigned mid-dungeon specifically when the current Leader is Downed or dead.
     - In `HUD.ts`, the "👑 Make Leader" button is rendered in the dungeon only on conscious allies when the current leader is Downed.
     - In `MainScene.ts`, `changePartyLeader(newLeaderIdx)` verifies that the current leader is Downed before allowing the swap, reorders `this.party` to place the new leader at index 0, updates camera follow, updates `progressionSystem`, and saves snapshots.
     - The moment a conscious companion becomes Leader, normal Outpost-only leader-swap restrictions immediately re-lock.
  3. **Transition Integrity (Downed Members Carried Over)**:
     - Verified with adversarial test scenario: party transitions operate on the entire `this.party` roster via `GameState.savePartySnapshot(this.party, ...)`. All party members — including Downed ones located far away from the interaction point — travel together, correctly retaining their Downed status, 0 HP, and clickable revive icon upon arrival in the new scene.
- **Verification**:
  - `test/downedPartyTransitionVerification.test.ts` (100% pass)
  - `test/downedLeaderSoftlockFix.test.ts` (100% pass across all 5 test cases)
  - Production build (`npm run build`) clean with 0 errors.

**Resolved and shipped: Milestone — Thrower (Reachable & Complete).**
- **Citation & Line References**:
  - Exact citation in `docs/class_system (1).md` line 136: `| Thrower | Throwing Weapons 30 + Daggers 10 | Quick-handed skirmisher |`.
  - Cited at line 500: `Throwing Weapons is now covered (Skirmisher -> Thrower), but it doesn't yet have an Expert/Master-tier class of its own`.
  - GDD Section 12.2 audit confirmed Thrower is absent from Section 12.2; the 5-skill kit is transparently framed as an original, authentic hybrid design.
- **Genuine Hybrid Identity (Throwing Weapons + Daggers)**:
  - Unlocked at `throwing_weapons: 30` + `daggers: 10` in `data/classes.json`.
  - Dual hidden skill bonuses: `evasion: 0.05` and `counterattack: 0.05`.
  - Allowed sidearm pairing in `Player.ts`: can equip Throwing Weapons main + Dagger offhand, or Dagger main + Throwing Weapons offhand without requiring universal Dual Wielding.
  - Cross-proficiency hybrid damage scaling (+0.15 to +0.25 scaling per partner weapon proficiency level).
  - Cross-proficiency EXP training: attacks award EXP to both proficiencies (+2 wielded, +1/+2 partner).
- **Full 5-Skill Kit (1, 10, 20, 30, 40 Unlock Cadence)**:
  - `quick_toss` (Lv 1, 12 EN, 3.0s CD, 3 tiles): 140% weapon damage + partner scaling + Bleed check.
  - `skirmish_step` (Lv 10, 18 EN, 7.0s CD, 4s duration): tactical self-buff granting +35% Evasion.
  - `fan_of_knives` (Lv 20, 22 EN, 6.0s CD, 3 tiles): 160% weapon damage + 50% splash cleave to adjacent enemies within 1 tile.
  - `crippling_volley` (Lv 30, 26 EN, 9.0s CD, 4 tiles): 185% weapon damage + 50% Slow and Bleed for 4s.
  - `blade_barrage` (Lv 40 capstone, 35 EN, 12.0s CD, 4 tiles): 260% weapon damage + elevated hybrid scaling (+0.25/level); synergizes with `skirmish_step` to deal +25% bonus damage and refund 10 energy.
- **Alchemical Bomber Audit & Explicit Deferral**:
  - Audited `Alchemical Bomber` requirement in `docs/class_system (1).md` line 269: `Alchemy 30 + Throwing Weapons 60 + Journeyman Alchemist Lv 15`.
  - Line 250 records `Journeyman Alchemist` as a Tier 2 crafting mastery class requiring `Alchemy 30, req. Apprentice Alchemist Lv 10`.
  - Neither `Journeyman Alchemist` nor `Apprentice Alchemist` exists in `data/classes.json` or anywhere in the codebase.
  - Alchemical Bomber is explicitly deferred to a future Crafting Mastery & Alchemy Expansion milestone, adhering to the project's strict prerequisite tracking discipline (matching Dragoon and Javelin precedents) rather than inventing a shortcut stand-in.
- **Verification**:
  - `test/milestone_thrower.test.ts` (100% pass across all tests).
  - Production build (`npm run build`) clean with 0 errors.

**Resolved and shipped: Milestone — Third Named Region (Glacial Caverns).**
- **Depth Boundary & Progression Continuum**:
  - Extends dungeon progression past Floor 10 into deep subterranean stratum.
  - Capped `infernal_caldera` at `maxFloor: 10`, cleanly encapsulating the Floor 10 Boss milestone chamber.
  - Established `glacial_caverns` starting at Floor 11 (`minFloor: 11`), fulfilling the requirement of a real, specific depth threshold meaningfully deeper than Floor 6.
  - Complete 4-biome ladder:
    - Ancient Crypts: Floors 1–2 (Upper Stone Chambers, slate gray & soft purple `#a78bfa`)
    - Abyssal Depths: Floors 3–5 (Deep Void Stratum, obsidian & vibrant violet `#c084fc`, Floor 5 Boss Chamber)
    - Infernal Caldera: Floors 6–10 (Scorched Subterranean Core, basalt & incandescent magma orange `#f97316`, Floor 10 Boss Chamber)
    - Glacial Caverns: Floors 11+ (Sub-Zero Crystalline Depths, deep glacial slate & radiant cyan `#06b6d4`)
- **Visual & Thematic Distinction**:
  - Procedurally generated `tile-glacial-walkable`: deep sub-zero oceanic glacial slate foundation (`0x082f49`), rime frost border (`0x0284c7`), radiant cyan ice fissures (`0x06b6d4`, `0x67e8f9`), translucent ice pockets (`0x22d3ee`, `0xa5f3fc`), and diamond dust frost glints (`0xf0fdf4`).
  - Procedurally generated `tile-glacial-obstacle`: pitch arctic permafrost bedrock (`0x030712`), frost crystalline frame (`0x0284c7`), jagged glacial ice crag facets (`0x0c4a6e`), central sapphire/cyan ice spires (`0x0369a1`, `0x38bdf8`), sub-zero crystal fissures (`0x0891b2`, `0x22d3ee`), and diamond glacial core flares.
  - Distinct `#06b6d4` accent color dynamically tinting the HUD location badge.
  - Atmospheric tagline: `"The Sub-Zero Crystalline Depths"`.
- **System Parity & Zero Generation Impact**:
  - Data-driven configuration registered in `data/dungeonConfig.json` and mirrored in `DataLoader.DEFAULT_REGIONS`.
  - Zero modifications to core procedural dungeon generation logic (`DungeonGenerator.ts`). Multi-seed deterministic test standard confirmed 100% byte-identical room layouts, coordinates, grid matrices, and crystal/portal positions across seeds 42, 100, 777, and 9999.
  - Teleporter crystal modal accurately announces next region only at cross-boundary floors (Floor 2→3: "Abyssal Depths", Floor 5→6: "Infernal Caldera", Floor 10→11: "Glacial Caverns"), and omits next-region preview when continuing descent within the same region.
- **Stale Assertions Fixed**:
  - Audited and updated prior region milestone test suites (`test/milestone44.test.ts` and `test/milestone56.test.ts`) where region counts were strictly asserted as 3 and Infernal Caldera was asserted as uncapped into Floor 50. All tests now pass cleanly without regressions.
- **Verification**:
  - `test/milestone_third_named_region.test.ts`: 100% pass across all 6 unit, topology, and deterministic invariance tests.
  - `test/verify_milestone_third_region_browser.mjs`: Live browser E2E test executing a real continue-chain descent from Outpost -> Floor 1 -> Floor 2 -> Floor 3 -> Floor 5 -> Floor 6 -> Floor 10 -> Floor 11 (Glacial Caverns) -> Return to Outpost -> Fresh Re-entry.
  - `npm run build`: Production bundle builds cleanly with 0 TypeScript errors.

**Resolved and shipped: Milestone — Second Boss Enemy (Glacial Sovereign).**
- **Boss Archetype & Thematic Identity**:
  - Distinct identity from Abyssal Colossus: while Abyssal Colossus is a massive melee tank/brute (1 tile range, 500 HP, 35 damage, Titanic Cleave, Earthshaker Stun, Berserk Enrage frenzy), **Glacial Sovereign** is an icy crystalline monarch / ranged artillery spellcaster (4 tile range, 420 HP, 32 cold damage, 8 aggro radius, 1400ms attack cadence).
  - Procedural avatar texture `glacial_sovereign-avatar` (36x36 diamond frost carapace, sharp cyan border `#06b6d4`, crystal horns, crown spire, frost facets, glowing azure eyes, pulsing glacial heart crystal).
  - Cyan boss badge (`'👑 BOSS 👑'`, style `#06b6d4`) and distinct 8-point snowflake frost aura particles.
- **Signature Combat Mechanics**:
  - **Glacial Spike Nova / Permafrost Shards**: 40% cold splash damage fracturing to all other living party members within 3 tiles of the primary target upon ranged projectile impact.
  - **Rime Frostbite**: 100% inflicts `frostbite` (4500ms duration, 1500ms tick, 3 frost damage/tick, 50% movement speed slow).
  - **Permafrost Glaciation & Crystalline Barrier (<= 50% HP)**: Phase transition at or below 210 HP. Unlike Abyssal Colossus's attack speed/move speed frenzy Enrage, Glacial Sovereign encases itself in permafrost, conjuring a 100 HP Crystalline Ice Barrier (`iceBarrierHp: 100`) that completely absorbs incoming damage before main HP until shattered, and updates badge to `'❄️ CRYO SOVEREIGN ❄️'`.
  - **Frost Thorns Reflection**: While glaciated, reflects 15% of all incoming melee damage back to attackers as cold damage.
- **Spawn Logic, Thematic Regional Fit & Floor 10 Deliberate Resolution**:
  - Zero modification to Boss-tier spawn rates or floor-interval logic (guaranteed every 5th floor + random chance unchanged).
  - Explicit regional boss alignment eliminating accidental thematic mismatches:
    - **Floor 5 (Abyssal Depths, Floors 3–5)**: Explicitly routes to `abyssal_colossus` via `abyssal_depths.bossEnemyId`.
    - **Floor 10 (Infernal Caldera, Floors 6–10)**: Explicitly routes to `abyssal_colossus` via `infernal_caldera.bossEnemyId = "abyssal_colossus"`. This avoids silent fallback or random `bossPool` roulette that could inappropriately drop an ice monarch into the volcanic core. As a massive dark subterranean stone titan with tectonic Earthshaker Tremors, `abyssal_colossus` serves as the deliberate, documented subterranean boss placeholder for Infernal Caldera pending a future dedicated Fire/Magma Boss milestone. Multi-seed testing confirms 0% Glacial Sovereign bleed into Infernal Caldera.
    - **Floor 15+ (Glacial Caverns, Floors 11+)**: Explicitly routes to `glacial_sovereign` via `glacial_caverns.bossEnemyId`.
  - `bossPool: ["abyssal_colossus", "glacial_sovereign"]` registered in `data/dungeonConfig.json` with backward-compatible fallback `bossEnemyId: "abyssal_colossus"`.
- **Harvest & Drop Table**:
  - 4-item salvage/rare drop table in `data/enemies.json`:
    - `glacial_core` (salvage, 1.0 roll chance, amount [1, 2], sellValue 75, craftable into cryo catalysts)
    - `rime_carapace` (salvage, 0.85 roll chance, amount [1, 3], sellValue 65, craftable into frost mail)
    - `glacial_essence` (salvage, 0.70 roll chance, amount [2, 4], sellValue 50, pure cryo reagents)
    - `eye_of_the_sovereign` (rare_drop, 0.20 roll chance, amount [1, 1], sellValue 220, prized monarch relic)
  - Registered items in `data/items.json` and tooltips in `src/ui/HUD.ts`.
  - Guaranteed 20 Research Points awarded upon defeat via `calculateResearchPointsForEnemy`.
- **Verification**:
  - `test/milestone_second_boss.test.ts`: 100% pass across all unit tests, including dedicated multi-seed testing of Floor 5, Floor 10 (50 random seeds verifying 100% Abyssal Colossus with 0% Glacial Sovereign bleed), and Floor 15.
  - `test/milestone34.test.ts`: 100% pass across all tests and 100-floor boss chamber simulations.
  - `test/milestone_third_named_region.test.ts`: 100% pass.
  - `test/verify_milestone_second_boss_browser.mjs`: Live browser E2E test in real Chrome instance verifying procedural generation on Floor 5 (`abyssal_colossus`), Floor 10 (`abyssal_colossus`), Floor 15 (`glacial_sovereign`), texture generation, ranged attacks, Glacial Spike Nova splash damage, Rime Frostbite affliction, Permafrost Glaciation barrier absorption, Frost Thorns reflection, and +20 RP award.
  - `npm run build`: Production bundle (`tsc && vite build`) compiles cleanly with 0 errors.

**Resolved and shipped: Milestone — Water Terrain Generation.**
- **Tile & Obstacle Classification**:
  - `TileType.FLOOR = 0`: Walkable floor terrain.
  - `TileType.WALL = 1`: Impassable stone/bedrock obstacle.
  - `TileType.WATER = 2`: Impassable water terrain (hard obstacle for movement, interactable from adjacent tiles).
  - Stated walkability rule: water is strictly impassable to normal movement. EasyStar acceptable tiles remain strictly `[0]`.
  - `Pathfinder`:
    - `isObstacle(x, y)`: Returns true for wall (`1`) and water (`2`).
    - `isWater(x, y)`: Returns true only for water (`2`).
    - `isWall(x, y)`: Returns true only for wall (`1`).
    - `isWalkable(x, y)`: Returns true only for floor (`0`).
    - `hasLineOfSight(start, end)`: Water does not block vision or ranged projectiles (`isWall` blocks LOS).
- **Procedural Visual Asset Ladder (Quad-Biome Theming)**:
  - `tile-water` (Ancient Crypts / Standard): Subterranean freshwater cistern pool with soft ripples, caustic fluid lines, stone basin trim, and reflection glints.
  - `tile-abyssal-water` (Abyssal Depths): Bioluminescent void spring with deep obsidian-purple foundation, radiant violet/magenta ripples, and glowing spore particles.
  - `tile-caldera-water` (Infernal Caldera): Volcanic thermal pool / hot spring with scorched basalt rim, swirling incandescent amber/orange currents, and bubbling heat glints.
  - `tile-glacial-water` (Glacial Caverns): Freezing sub-zero glacial melt pool with oceanic cyan base, frosted rime border, sharp ice-fracture wavelets, and floating diamond frost flecks.
  - Registered in `data/dungeonConfig.json` and mirrored in `DataLoader.DEFAULT_REGIONS`.
- **Procedural Placement Invariants (`DungeonGenerator.ts`)**:
  - Restricts water generation to eligible rooms (`gathering`, `light_combat`) with minimum dimensions of 5x5.
  - Excluded from `entrance` and `boss` chambers.
  - **Corridor Exclusion**: Confined strictly to room interior; 0 water tiles placed in corridors.
  - **Doorway Clearance**: Every water tile maintains Chebyshev distance >= 2 from all room perimeter doorway thresholds.
  - **Feature Exclusion**: Strictly forbids spawning on `portalPos`, `crystalPos`, room center, enemy spawns, or gathering node / bush spawns.
  - **Intra-Room Traversal Guarantee**: Intra-room BFS verifies that all room doorway entrances can reach every other doorway entrance and the room center through walkable floor (`0`) without obstruction.
  - **Global Connectivity Invariant**: Verified via BFS from `portalPos` across all room centers and `crystalPos`.
  - Driven by a deterministic local PRNG (`roomWaterSeed`), ensuring zero perturbation of sequential multi-floor RNG simulations.
- **Adjacent-Tile Interaction**:
  - Clicking on water routes selected party members to the nearest open adjacent walkable tile facing the water pool, mirroring gathering node interaction mechanics.
  - Dispatches feedback toast (`"The water here looks too deep to cross."`).
  - Scene methods: `isWater(x, y)`, `getWaterTiles()`, and `interactWithWater(waterTile, character)`.
- **Verification**:
  - `test/milestone_water_terrain.test.ts`: 100% pass across all 7 unit, topology, and multi-seed tests (500 seeds tested: 0 corridor bottlenecks < 2 tiles, 0 doorway bottlenecks, 100% full graph connectivity, 100% byte-for-byte deterministic seed invariance).
  - `test/test_corridor_doorway_widths.ts`: 100% pass across 500 seeds.
  - `test/milestone34.test.ts`: 100% pass across all tests and 100-floor boss encounter simulations.
  - `test/milestone44.test.ts`, `test/milestone56.test.ts`, and `test/milestone_third_named_region.test.ts`: 100% pass.
  - `test/verify_water_terrain_browser.mjs`: Live Chrome E2E browser test verifying water rendering, Pathfinder queries, click-to-water dispatch, and adjacent-tile movement.
  - `npm run build`: Production bundle (`tsc && vite build`) compiles cleanly with 0 errors.

**Resolved and shipped: Milestone — Fishing.**
- **Specification & Documentation Audit (Documented vs Newly Designed Transparency Standard)**:
  - **Already-Documented in Design Docs**:
    - `docs/true_grind_gdd (2).md` Section 11.2 (Lines 308–310): Line 310 explicitly named `fishing spots (Fishing)` as one of the dungeon gathering nodes alongside Trees (Woodcutting), bushes (Foraging), rocks (Mining), and dig spots (Digging).
    - `docs/true_grind_gdd (2).md` Section 11.2 universal gathering specification (Lines 312–314): Line 312 specifies channel-based interaction with progress bar ("takes a few real seconds") and combat damage interrupt (cancels attempt, wipes progress, zero yield/EXP, enters combat). Line 314 specifies node depletion rules (stays depleted for floor visit, reset only on fresh floor). *Note: The specific numeric duration of "2.5 seconds" (2500ms) is an inference adopted from the codebase standard in `data/gatheringNodes.json` (Line 2: `"defaultChannelDurationMs": 2500`), not a literal quote from the GDD.*
    - `docs/true_grind_gdd (2).md` Section 11.2a Gathering Mode specification (Lines 316–318): Lines 316–318 specify the dedicated hotkey, dragging to draw a marquee selection area encompassing multiple nodes, and party queue execution. Line 329 also explicitly specifies that new node types should enter the same universal pool without special-case selection logic.
    - `docs/class_system (1).md` lines 208, 221, 237:
      - Line 208: Defines `Fishing` as an optional extra gathering skill.
      - Line 221: Gathering Skills table lists `| Fishing | Fish, aquatic reagents | Cooking, Alchemy |`.
      - Line 237: Cooking Recipe Tiers table lists `Fishing` among ingredient sources.
  - **Newly Designed / Extrapolated to Complete Implementation**:
    - No specific numeric loot tables or item weights were written in the original docs: implemented a balanced standard loot table in `data/gatheringNodes.json` yielding `raw_fish` (70% weight, 1x) and `aquatic_reagent` (30% weight, 1x), awarding standard +15 EXP.
    - Added item definitions in `data/items.json`: `raw_fish` ("Raw Fish", 0.3 weight, gathering) and `aquatic_reagent` ("Aquatic Reagent", 0.1 weight, reagents).
    - No Tier 0 class for Fishing was named in `class_system.md`: added Tier 0 Novice class `angler` in `data/classes.json` (`fishing: 10`, novice, fantasy: *"Patient hands, a line in the water, and an eye on the ripples"*), exactly matching the pattern of `Excavator` (`digging: 10`).
- **8th Gathering Skill Mechanics**:
  - Registered `fishing` proficiency across `data/player.json`, `ProgressionSystem.ts`, `DataLoader.ts`, and `HUD.ts` (accent color `#38bdf8`, Knowledge Base discipline entry).
  - Procedural node placement (`spawnWaterFishingSpots` in `MainScene.ts`): automatically populates interactive `fishing_spot` nodes on water tiles in rooms with water pools that maintain adjacent walkable floor clearance.
  - Node visuals: `TextureGenerator.ts` generates luminous swirling water ripples and fish silhouette for `fishing-spot`, and calm dissipated ripples for `fishing-spot-depleted`.
  - Adjacent-bank channeling: interacting with a fishing spot paths the character to an open adjacent walkable bank tile facing the water (`dist <= 1.5`), channeling for 2500ms with floating progress bar. Clicking a water tile containing an active fishing spot also seamlessly begins fishing.
  - On completion: awards resource yields, grants +15 Fishing EXP, displays floating text/toasts (`"🎣 Caught Raw Fish (+15 Fishing EXP)"`), and sets node state to `Fished Out` for remainder of floor visit.
- **Gathering Mode Auto-Queue Integration**:
  - Drag marquee selection in Gathering Mode encompasses `fishing_spot` nodes without any special-case handling.
  - Auto-queue dispatches available workers to shore tiles adjacent to fishing spots to execute channeling and advance through the queue.
- **Tier 0 Class Unlock**:
  - Reaching level 10 in `fishing` unlocks the `Angler` class and notifies the progression system.
- **Zero Regression on Water Terrain Generation**:
  - Water terrain placement logic in `DungeonGenerator.ts` left strictly untouched.
  - Impassable water movement and LOS invariants fully preserved.
- **Verification**:
  - `test/verify_fishing_browser.mjs`: 100% pass across all 6 live browser E2E suites: schema validation, procedural spawning, adjacent-shore channeling, +15 Fishing EXP and item yields, depleted label update, Gathering Mode drag marquee/queue integration, and Tier 0 Angler unlock.
  - `test/verify_water_terrain_browser.mjs`: 100% pass across live Pathfinder queries and adjacent-tile water approach.
  - `npm run build`: Production bundle (`tsc && vite build`) compiles cleanly with 0 errors.

**Resolved and shipped: Fishing Correction — Research Gate, Craftable Fishing Rod, and Generic Personal Tool Requirement.**
- **Research Tree Gate (`research_fishing`)**:
  - Gated Fishing behind the research unlock `research_fishing` in `data/researchTree.json` (Cost: 10 RP, category: `'gathering'`, prereqs: `[]`), matching the existing unlock paradigm of Digging, Skinning, Butchering, and Gardening.
  - `spawnWaterFishingSpots()` in `MainScene.ts` checks `GameState.getInstance().isFishingUnlocked()` (`this.isResearchCompleted('research_fishing')`); fishing spot nodes are completely hidden and never placed in dungeon waters while locked.
  - Registered node icon `🎣` in `HUD.ts` with research completion feedback toast.
  - Unlocking tested via modal interaction (`scene.hud.openResearchTreeModal()` spending 10 RP via UI button).
- **Craftable Fishing Rod (`fishing_rod`)**:
  - Added `fishing_rod` item definition to `data/items.json` (`category: "reagents"`, `weight: 1.0`, `icon: "🎣"`), matching the tool classification of `lockpick`.
  - Added `fishing_rod` recipe to `data/blacksmithRecipes.json` (`requiredLevel: 0`, `expGranted: 20`, ingredients: `wood: 3, spider_silk: 2`).
  - Implements Outpost crafting routing rules: consumes materials from shared party stockpile, awards +20 Blacksmithing EXP to the Party Leader, and deposits the rod into the Leader's personal inventory.
- **Generic Data-Driven Tool Requirement Schema (`requiredToolItemId`)**:
  - Extended `GatheringNodeDef` interface in `src/types/game.ts` with optional `requiredToolItemId?: string;`.
  - Configured `"requiredToolItemId": "fishing_rod"` on `fishing_spot` in `data/gatheringNodes.json` and `DataLoader.ts`.
  - Implemented generic `canInteractWithGatheringNode(node, character)` in `MainScene.ts`: validates depleted state, incapacitation, and presence of `requiredToolItemId` in character's personal inventory with **zero hardcoded skill checks** (audited in Test 7: no `skillId === 'fishing'` or any skill name in the interaction/tool-check path).
  - Verified with synthetic dummy node (`synthetic_resonator_matrix`) and synthetic dummy tool (`synthetic_plasma_resonator`), proving 100% data-driven engine support.
- **Personal Inventory & Non-Consumption Mechanics**:
  - Tool item must be carried personally in the specific character's inventory (`character.getItemCount(...) > 0`). Party members lacking the tool cannot interact or channel.
  - The tool is **persistently carried and not consumed** upon successful harvest completion.
  - **Mid-Channel Removal Edge Case**: If the required tool is removed mid-channel (e.g., inventory transfer), channeling aborts immediately with zero yield and node remains unharvested.
  - **Gathering Mode Auto-Queue Filtering**: Marquee drag selection skips tool-lacking nodes when no party member carries the tool with **exactly one warning toast** (audited in Test 5), while tool carriers are correctly assigned and unassigned nodes remain safely queued.
- **One-Time Pre-Gate Save Migration**:
  - Added migration logic to `GameState.restoreFromLoadedSnapshot(snap)`: automatically grants `research_fishing` if the Party Leader or any companion in an existing save file possesses Fishing progress (`currentExp > 0` or `level > 0`), preventing locked-out states on prior saves while preserving the lock for fresh games.
- **Seed Determinism Invariance (`MainScene.create()`)**:
  - Full-scene generation invariance verified across seeds using `MainScene.create()`.
  - Tested 8 seeds (all spawning $\ge 1$ fishing spots when unlocked), confirming byte-for-byte exact equality of all non-fishing entities (enemies matched by id, position, hp; non-fishing gathering nodes matched by id and position; dungeon rooms matched by position, dimensions, type; and water tiles matched by position) between locked and unlocked scene builds.
- **Verification**:
  - `test/fishing_correction.test.ts`: 100% pass across all unit and integration tests (static schema, Blacksmith crafting transaction, full scene seed invariance, retroactive save migration, personal inventory tool check and mid-channel cancellation, Gathering Mode single toast, synthetic generic node proof, and zero skill-name code audit).
  - `test/verify_fishing_browser.mjs`: 100% pass across live Chrome E2E browser tests (modal RP research unlock, Blacksmith rod crafting from stockpile to leader inventory, personal inventory tool check, shore channeling with crafted rod, rod non-consumption, dual-case Gathering Mode marquee queue/skip toast, and Tier 0 Angler unlock).
  - `test/milestone26.test.ts`: 100% pass across all 10 Gathering Mode regression tests.
  - `test/milestone_water_terrain.test.ts` & `test/verify_water_terrain_browser.mjs`: 100% pass across water terrain unit and browser tests.
  - `npm run build`: Production bundle (`tsc && vite build`) compiles cleanly with 0 errors.

**Resolved and shipped: Crafting Output Routing & Equipment Conservation.**
- **Crafting Output to Character Inventory**:
  - All Outpost crafting stations (Blacksmithing, Armorsmithing, Bowyer, Alchemy, Cooking) route crafted output goods and crafting EXP directly to the active Party Leader's personal inventory grid, adding to their carried weight.
  - Raw crafting inputs consume centrally from the shared party stockpile (`GameState`), allowing an empty-handed promoted leader to craft cleanly without personal reagents.
  - Explicit `resultItemId` audit: verified all 6 Alchemy recipes (`bandage`, `antidote`, `energy_potion`, `mana_potion`, `revive_potion`, `escape_stone`) specify valid item targets matching `data/items.json`.
- **Data-Driven Recipe Coverage**:
  - Full audit across all 13 physical weapon families and 5 armor slots confirms 100% recipe coverage across Blacksmithing, Armorsmithing, and Bowyer (with Fist documented as an unarmed baseline).
- **Equipment Source-of-Truth & Conservation Rule**:
  - **Equipping Rule**: `handleSlotDrop` deducts from the character's personal inventory first; if not present, it deducts from the shared party stockpile via `gameState.consumeItem`.
  - **Unequipping / Swapping Rule**: Removed or swapped gear returns exclusively to that character's personal inventory (`member.addItem`), never duplicated into the stockpile.
  - **Walkthrough Note for the Record**:
    > *"Because removed gear always returns to personal inventory, any item equipped from the stockpile migrates into that character's bag when it's unequipped, and adds to their carried weight."*
  - **Conservation Invariant Verification (`test/craftingInventoryRouting.test.ts` Test 2)**:
    - *Stockpile-Sourced Equip*: Starting at Personal=0, Stockpile=1, equipping decrements Stockpile 1 -> 0 and increments Equipped 0 -> 1 (`Total = 1`).
    - *Direct Unequip*: Direct unequip from paperdoll without weapon swap decrements Equipped 1 -> 0 and increments Personal 0 -> 1 into carried bag (`Total = 1`).
    - *Both-Stores Priority*: When present in both stores (Personal=1, Stockpile=1), equipping consumes personal inventory first (Personal 1 -> 0, Stockpile untouched at 1, Equipped 0 -> 1, `Total = 2`).
    - *10 Stockpile-Sourced Cycles*: 10 cycles alternating Stockpile 1 -> 0 -> 1 and Personal 0 -> 1 -> 0 with redeposit between cycles, proving exact item conservation (`Total = 1`) across all 30 steps.
    - *10 Swap Cycles Dual-Weapon Tracking*: 10 cycles of Katana-to-Greatsword swapping logging and asserting constant totals for both Katana (`Total = 2`) and Greatsword (`Total = 10`) at every step.
- **Stash Exploit Closure & Drag Restrictions**:
  - Unowned equipment in party overview modals is marked non-draggable (`draggable="false"`).
  - `handleSlotDrop` strictly validates item presence in either personal bag or stockpile before allowing equips, closing client-side injection / duplication exploits.
- **Encumbrance Recalculation Across All Routes**:
  - Encumbrance and speed penalties (-80%) update reliably across every route: item drops, gathering yields, stockpile deposits, inter-party transfers, and companion promotions.
- **Verification**:
  - `test/craftingInventoryRouting.test.ts`: 100% pass across all 7 test suites (recipe audit, 5-part equipment conservation suite, encumbrance routing, alchemy item targets, empty-handed leader input source, debug flag gating, stash exploit closure).
  - `test/craftingStationRecipeFilter.test.ts`: 100% pass across all 9 suites (unlocked filtering, Cooking undiscovered count secrecy, OutpostScene leader change re-renders).
  - `test/milestone51.test.ts` & `test/milestone35.test.ts`: 100% regression pass.
  - `npm run build`: Production bundle (`tsc && vite build`) compiles cleanly with 0 errors.

**Resolved and shipped: Dungeon Floor & Water Rendering Overhaul — Phaser Tilemap GID Root Cause, Regional Floor Restoration, and Seamless Multi-Variant Water System.**
- **Phaser 3 Tilemap GID Root Cause**:
  - In Phaser 3, `tilemap.addTilesetImage(name, key, tileWidth, tileHeight, tileMargin, tileSpacing, gid)` defaults `gid` to `0` if omitted.
  - When multiple tilesets are registered without an explicit `gid`, each call registers at GID 0. During `BuildTilesetIndex`, Phaser maps tile indices sequentially starting from each tileset's `firstgid` (`index = firstgid + localId`). Each successive registration without a distinct `gid` overwrote index 0 (`tiles[0]`) with its own texture, leaving higher indices (`1`, `2`) unmapped (`NULL_TILESET`, rendering completely transparent/invisible).
- **Historical Git Audit (When Did It Break?)**:
  - `addTilesetImage` was audited across git history using `git log -S "addTilesetImage"`:
    - **Milestone 1 (`9d57f61`)**: Registered `tile-walkable` then `tile-obstacle` without GIDs. `tiles[0]` was overwritten with `tile-obstacle`. Floor rendered as wall texture, and walls (`1`) were invisible (`NULL_TILESET`). **Perimeter walls have been invisible since Day One of the project.**
    - **Outpost Milestone 4 (`71a3bf1`)**: Registered `tile-outpost-grass` then `tile-outpost-wall` without GIDs. `tiles[0]` was overwritten with `tile-outpost-wall`. All grass rendered as wall, and outpost walls were invisible.
    - **Water Terrain Milestone (`5e137af`)**: Added `tile-water` as the 3rd tileset without GID. Overwrote `tiles[0]` with `tile-water`. All dungeon floors rendered as water, while walls (`1`) and water pools (`2`) were unrendered.
  - **Important Retrospective Note**:
    > *Earlier handoff and milestone entries describing regional tile visuals (Ancient Crypts slate, Abyssal Depths basalt, Infernal Caldera fiery floor, Glacial Caverns rime) were verified from texture generation canvas previews only and were never actually visible in-game until this fix. With this fix, authentic regional floors and perimeter walls render in-game for the first time.*
- **Tileset & Layer Scope Verification**:
  - Full codebase audit (`git grep`) confirms **no other `addTilesetImage` calls, tilemap instantiations, or overlay/decoration layers exist anywhere in the codebase** outside of `MainScene.ts` and `OutpostScene.ts`.
- **Code Audit: Zero Gameplay Reads on Rendered Tilemap Indices**:
  - Verified across all files: zero gameplay systems (pathfinding, fishing, interaction clicks, build mode, fog of war, minimap) read tile types from the Phaser tilemap layer (`getTileAt`, `layer.data`).
  - All game mechanics strictly query `gridMatrix[y][x]` or `Pathfinder.isWalkable(x, y)`. Assigning distinct GIDs `2`, `3`, and `4` for water variants introduces zero gameplay regressions.
- **Explicit GID Registration**:
  - `MainScene.ts`: Registered explicit GIDs: `tile-walkable` (GID 0), `tile-obstacle` (GID 1), `tile-water` (GID 2), `tile-water-1` (GID 3), `tile-water-2` (GID 4).
  - `OutpostScene.ts`: Registered `tile-outpost-grass` (GID 0) and `tile-outpost-wall` (GID 1).
- **Seamless Procedural Water System (3 Variants Per Biome)**:
  - Overhauled `TextureGenerator.ts` across all 4 biomes (`tile-water`, `tile-abyssal-water`, `tile-caldera-water`, `tile-glacial-water`) generating 12 total textures (base, `-1`, `-2`).
  - Completely removed outer `strokeRect` borders that created artificial grid patterns.
  - Wavelets and caustics are generated $\ge 4\text{px}$ from tile boundaries, guaranteeing zero tile-edge clipping or seams.
  - **Infernal Caldera Mineral Water**: Caldera water uses a dark thermal mineral base (`0x221815`) with amber steam wavelets (`0xd97706`), rendering unambiguously as liquid water and preventing visual confusion with upcoming hazardous lava mechanics.
- **Deterministic Coordinate Hash Variant Selection**:
  - In `MainScene.ts`, water tiles are assigned variants using a 32-bit coordinate hash with `Math.imul`:
    `const h = (Math.imul(wt.x, 374761393) ^ Math.imul(wt.y, 668265263)) ^ 0x5bf03635;`
    `this.tilemap.putTileAt(2 + (Math.abs(h) % 3), wt.x, wt.y, false, 0);`
  - Coordinate-only; does not advance or mutate dungeon RNG, fully preserving seed determinism.
- **Rendered-Texture Assertions in E2E Browser Test**:
  - Extended `test/verify_water_terrain_browser.mjs` to assert actual rendered texture keys via `layer.data[y][x].tileset.image.key`:
    - Outpost grass tiles assert `tile-outpost-grass` (0 wrong).
    - Outpost wall tiles assert `tile-outpost-wall` (0 unrendered).
    - MainScene floor tiles assert `activeRegion.walkableTexture` (0 wrong).
    - MainScene wall tiles assert `activeRegion.obstacleTexture` (0 wrong).
    - MainScene water tiles assert regional water texture variants (0 wrong).
- **Verification**:
  - `test/milestone_water_terrain.test.ts`: 100% pass across all 7 unit and topology tests (all 12 variants verified, 500-seed regression with 0 reachability/bottleneck failures, seed determinism verified).
  - `test/fishing_correction.test.ts`: 100% pass across all 7 tests.
  - `test/verify_water_terrain_browser.mjs`: 100% pass across Outpost rendering, dungeon floor/wall/water rendering, pathfinding, and adjacent interaction.
  - `test/verify_fishing_browser.mjs`: 100% pass across live fishing E2E workflows.
  - `cmd /c npm run build`: Production bundle (`tsc && vite build`) compiles cleanly with 0 TypeScript errors.

**Resolved and shipped: Urgent Alpha Checkpoint Fixes — Second-Wipe Soft-Lock, Stale Scene State, Dungeon Floor Seed Diversity, and Dual Wielding EXP Leak.**
- **Bug 1: Second Party Wipe Soft-Lock & Stale Scene State**:
  - **Root Cause**: Phaser 3 caches and reuses Scene instances (`MainScene` and `OutpostScene`). On the first party wipe, `MainScene.handlePartyWipe()` set `this.isWiping = true`. However, neither `MainScene.create()` nor `init()` reset `isWiping`. When the player returned from the Outpost and wiped a second time, the check `if (this.isWiping || this.isTransitioning) return;` suppressed the wipe flow, leaving the party downed indefinitely.
  - **Root Fix**: Implemented Phaser `init()` and dedicated `resetPerVisitState()` methods on both `MainScene` and `OutpostScene`. Every per-visit field is systematically reset on entry.
  - **Comprehensive Field Audit**:
    - *MainScene Per-Visit (Reset in init / resetPerVisitState)*: `isWiping` (`false`), `isTransitioning` (`false`), `isCameraLocked` (`true`), `floorTimerRemainingMs` (`floorTimerDurationMs`), `bossEncounterAnnounced` (`false`), `enemies` (`[]`), `selectedMembers` (`clear()`), `lastMoveDestinationHighlights` (`[]`), `activeMoveHighlights` (`[]`), `tileClaimOverlay` (`destroy()`), `activeGatherChannels` (`destroy() + clear()`), `activeReviveChannels` (`destroy() + clear()`), `gatheringArrivalTimers` (`remove() + clear()`), `gatheringNodes` (`respawnTimer.remove() + []`), `isGatheringMode` (`false`), `isGatheringDrag` (`false`), `gatherDragStart` (`null`), `currentGatherSelectionHighlights` (`[]`), `gatheringQueue` (`[]`), `gatheringQueueWorkers` (`clear()`), `gatheringWorkerNodeAssignments` (`clear()`), `dungeon` (`null` on exit/wipe/continue, preserved only when explicitly passed to restart), `assignedSeed` (`null`), `currentFloorSeed` (`undefined`).
    - *MainScene Cross-Visit / Persistent*: `gameState`, `pathfinder`, `combatSystem`, `gatheringSystem`, `buildingSystem`, `hud`, `player`, `party`, `mapWidth`, `mapHeight`, `tileSize`.
    - *OutpostScene Per-Visit (Reset in init / resetPerVisitState)*: `isTransitioning` (`false`), `isBuildMode` (`false`), `isPlacementValid` (`false`), `selectedBuildableDef` (`null`), `placementGhost` (`destroy() + null`), `roomLabels` (`destroy() + []`), `placementWarningText` (`destroy() + null`), `wallCandidateHighlights` (`[]`), `selectedMembers` (`clear()`), `lastMoveDestinationHighlights` (`[]`), `activeMoveHighlights` (`[]`).
    - *OutpostScene Cross-Visit / Persistent*: `gameState`, `pathfinder`, `buildingSystem`, `hud`, `player`, `party`.
  - **Verification**: Verified via `test/verify_three_consecutive_wipes.mjs` in a real browser session (3 consecutive wipes taking lethal damage, returning to Outpost each time with 100% reliability).
- **Bug 2: Dungeon Layout Reused on Re-entry**:
  - **Root Cause**: `this.dungeon = this.dungeon || DungeonGenerator.generate(...)` reused the first generated dungeon object across all subsequent portal entries and continue descents.
  - **Root Fix**: Added `DungeonGenerator.createRng(seed)` using a deterministic Linear Congruential Generator. Added `seed` to `GeneratedDungeon`. `MainScene` generates a unique random seed for each portal entry and crystal Continue, sets `this.dungeon.seed`, and nulls `this.dungeon` upon transition to Outpost, wipe, or crystal Continue descent (`executeContinueDescent`).
  - **Verification**: Verified via `test/verify_floor_seeds_and_determinism.mjs`:
    - 3 consecutive portal entries produced 3 distinct seeds (`10984`, `984196`, `853110`) and distinct room layouts.
    - Crystal Continue generated a fresh floor with new seed `507963`.
    - Identical seeds produced 100% byte-identical `gridMatrix`, room rects, `portalPos`, and `crystalPos`.
- **Bug 3: Dual Wielding EXP Leak on Sidearms**:
  - **Root Cause**: `CombatSystem` awarded `dual_wielding` proficiency EXP whenever `attacker.offhandWeapon` was present, and `Player.isDualWielding()` only checked if `offhandWeapon !== null`. Valerie (Scout, Bow + Dagger sidearm) was treated as dual wielding, struck with daggers at range, and received `dual_wielding` EXP.
  - **Root Fix**:
    - Updated `Player.isDualWielding()` to strictly require: mainhand is 1H melee (`category === 'melee_1h' && !twoHanded`), offhand is 1H melee (`category === 'melee_1h' && !twoHanded`), and `isDualWieldUnlocked()` is true.
    - Added `isLegitimatelyDualWielding(member)` in `CombatSystem.ts` and guarded all 3 EXP awarding routes: skill damage, offhand strike, and kill.
    - Sidearms (Bow + Dagger, Throwing Weapons + Dagger, Spear + Throwing Weapons) strictly isolated and gain 0 `dual_wielding` EXP.
    - Existing save files audited: `data/player.json` initializes at 0 EXP; test saves in `milestone8.test.ts` and `milestone_persistent_saves.test.ts` left untouched.
  - **Verification**: Verified via `test/verify_dual_wield_leak.mjs` (Valerie gained 0 `dual_wielding` EXP in combat, sidearms rejected, and legitimate dual wielder gained DW EXP only with DW perk unlocked).
- **Full Regression Verification Passed**:
  - `downedLeaderSoftlockFix.test.ts`: 100% pass (all 5 softlock scenarios).
  - `downedPartyTransitionVerification.test.ts`: 100% pass (descent and wipe preserve all party members).
  - `verify_milestone_third_region_browser.mjs`: 100% pass (full 11-floor continue-chain into Glacial Caverns and return to Outpost).
  - `milestone_water_terrain.test.ts`: 100% pass (all 7 tests, 500 seeds verified).
  - `fishing_correction.test.ts`: 100% pass (all 7 tests).
  - `milestone_thrower.test.ts`: 100% pass (all 9 tests).
  - `verify_water_terrain_browser.mjs`: 100% pass.
  - `verify_fishing_browser.mjs`: 100% pass.
  - `scripts/alpha_checkpoint_harness_v2.mjs`: 100% pass across all stages (cold start boot, build mode placement, tutorial progression, 5-seed deadlock re-test with 0 stalls, 15-trip realistic play loop, research unlock, blacksmith crafting, inventory routing, and return combat).
  - `npm run build`: Production bundle (`tsc && vite build`) built cleanly in 3.65s with 0 errors.

**Resolved and shipped: Fix — Digging Spots Must Add to the Floor, Not Reshuffle It.**
- **Root Cause**:
  - `DungeonGenerator.ts` assigned node types using `nodeTypes[(rIdx + i) % nodeTypes.length]` with `nodeTypes.push('dig_spot')` when `isDiggingUnlocked` was true.
  - Pushing `'dig_spot'` into the array expanded `nodeTypes.length` from 3 to 4, shifting modulo indexing across every room for identical seeds and mutating non-dig gathering node types and positions.
  - Furthermore, `dig_spot` consumed room gathering slots from `randInt(minB, maxB)`, reducing non-dig gathering nodes on every floor (from 9–11 down to 6–9 across audited seeds). Unlocking Digging penalized the player by depriving them of Wood, Ore, and Herbs.
- **Root Fix**:
  - **Base Gathering Modulo Pool Isolation**: In `DungeonGenerator.ts`, `nodeTypes` is strictly locked to `['foraging_bush', 'woodcutting_tree', 'mining_rock']`. All base gathering nodes (and rare vegetable nodes) generate with 100% byte-for-byte identical types, positions, counts, and RNG consumption regardless of whether Digging is locked or unlocked.
  - **Additive Post-Generation Placement Pass**: Dig spots are placed in a dedicated pass after the floor, corridors, water terrain, rooms, portal, crystal, enemies, and base nodes are generated.
  - **Deterministic Local PRNG**: Derived `digRng` directly from `(floorSeed ^ 0x9E3779B9) >>> 0`, where `floorSeed = options?.currentFloorSeed ?? options?.seed`. Strictly avoids calling or perturbing the shared dungeon RNG stream.
  - **Target Count (2–3 Spots)**: Evaluates `targetCount = 2 + Math.floor(digRng() * 2)`, guaranteeing exactly 2 or 3 dig spots per floor when unlocked (0 when locked).
  - **Placement Invariants (Reusing Water-Terrain Checks)**:
    - Floor tiles only (`gridMatrix[y][x] === 0`). Never wall (`1`) or water (`2`).
    - Strictly inside eligible rooms (`room.type !== 'entrance' && room.type !== 'boss'`). Never in corridors.
    - Inside room interior (`x >= room.x + 1 && x <= room.x + room.width - 2`, `y >= room.y + 1 && y <= room.y + room.height - 2`), never on perimeter walls.
    - Clearance from doorways: Identifies doorway threshold perimeter tiles; candidate tiles must not be doorway tiles and must maintain >= 1-tile clearance from any doorway tile.
    - Zero entity overlap: Avoids `portalPos`, `crystalPos`, room center, enemies in `enemySpawns`, base nodes in `bushSpawns`, water tiles in `waterTiles`, and other placed dig spots.
  - **Integration & Non-Retroactivity**: Placed dig spots are appended to `bushSpawns`, allowing `MainScene.create()` to instantiate them without special cases. Pre-existing floors generated prior to research unlock retain their `bushSpawns` without retroactively gaining dig spots.
- **Verification Evidence**:
  - `test/milestone_alpha_digging_determinism.test.ts`: 100% pass across all 8 seeds with `MainScene.create()`. Every non-dig gathering node (exact count, position, and type), enemy, room, water tile, portal, and crystal is 100% identical between locked and unlocked. Dig spot counts: exactly 0 when locked, 2–3 when unlocked. Coordinates per seed and room boundaries printed in runner output.
  - `test/milestone_alpha_dig_placement_validity.test.ts`: 100% pass across 500 seeds with 0 invalid tiles, 0 corridor placements, 0 doorway clearance violations, 0 entrance/boss room placements, and 0 entity overlaps (1241 total dig spots placed, avg 2.48/floor).
  - `test/milestone26.test.ts`: 100% pass across all 11 tests, including Test 11 where the party marquee-selects a mix of base nodes and dig spots and gathers both simultaneously in parallel.
  - `test/milestone30.test.ts`: 100% pass across all 7 tests (strict gating, non-retroactivity, 4-item loot table, excavator unlock).
  - `test/milestone_water_terrain.test.ts`: 100% pass across all 7 tests (500 seeds verified).
  - `test/fishing_correction.test.ts`: 100% pass across all 7 tests (seed determinism and scene invariance).
  - `test/milestone32.test.ts`: 100% pass across all 7 tests.
  - `npm run build`: Production bundle (`tsc && vite build`) compiled cleanly in 3.23s with 0 errors.

**Resolved and shipped: Milestone — Revive Economy: Starting Revives, Bones, and Bone Meal.**
- **Expanded Starting Consumable Kit (New Games Only)**:
  - In `src/systems/GameState.ts`, new game initialization seeds Guild Hero and Valerie with personal consumable kits:
    - 5x Revive Potion (2.5 kg)
    - 5x Bandage (0.5 kg)
    - 5x Antidote (1.0 kg)
    - 5x Energy Potion (1.5 kg)
    - Total: 20 items, 5.5 kg carried.
  - Summoned recruits (e.g. Kaelen via `createBlankRecruitSnapshot`) receive 0 starting consumables (`inventory: {}`).
  - Stockpile begins with 0 consumable items.
  - Carry weight verified: Guild Hero carried weight is 8.5 kg / 45.0 kg (3.0 kg short_swords + 5.5 kg kit); Valerie carried weight is 8.5 kg / 45.0 kg (2.0 kg bows + 1.0 kg daggers + 5.5 kg kit). Both characters remain well under the 45.0 kg encumbrance threshold (18.9% capacity, 36.5 kg spare capacity).
  - Existing saves loaded via `loadFromDisk` are preserved untouched.
- **Bones & Enemy Loot Rebalance**:
  - Reused existing `bone` item (`data/items.json`).
  - Common enemy drops consolidated to a single 40% any-drop roll (`dropChance: 0.40`), picking at most 1 item from weighted loot table via `CombatSystem.rollCommonEnemyDrop`.
  - All skeletal/vertebrate common enemies drop bones (Wolf weight 3, Goblin weight 3, Goblin Archer weight 2, Skeleton weight 2, Skeleton Archer weight 2, Undead weight 2).
  - Non-skeletal enemies (Slime, Giant Spider) drop 0 bones across all kills.
  - Elite/Epic/Boss retain independent tiered rolls; added `bone` as `rare_drop` (35%) to Orc Warrior and Void Knight. Abyssal Colossus and Glacial Sovereign drop 0 bones.
  - Ectoplasm preserved at approved baseline weight 1 on Skeleton and Undead (~0.46 drops/cleared Floor 1).
- **Bone Meal & Revive Potion Rebalance**:
  - Added `bone_meal` item to `data/items.json` (weight 0.1 kg, reagents category, icon 🥣).
  - Added Alchemy recipe: 1 Bone $\rightarrow$ 2 Bone Meal (requiredLevel: 0, 20 EXP).
  - Rebalanced Revive Potion recipe: 2 Bone Meal + 1 Wild Herb $\rightarrow$ 1 Revive Potion (requiredLevel: 0, 40 EXP).
  - Both recipes explicitly declare `requiredLevel: 0` and `resultCount`.
  - Scaled by player mood multiplier uniformly in `src/ui/HUD.ts`: $\text{Craft Yield} = \text{recipe.resultCount} \times (1 + \text{moodTier.alchemyYieldBonus})$. Standard mood yields 2 Bone Meal and 1 Revive Potion; Euphoric mood (+100%) yields 4 Bone Meal and 2 Revive Potions.
- **Carried-Only Consumable Consumption Rule**:
  - All consumable use draws **strictly from carried bags** (acting character's personal bag first, then party members' bags in order):
    - Revive Potion (`MainScene`, `OutpostScene`, `Player.consumeCarriedConsumable`): Stockpile fallback removed; channel consumes from carried bags.
    - Bandages (`Player.applyBandage`, `HUD.applyBandage`): Only consumed from carried bags.
    - Antidotes (`Player.applyAntidote`, `HUD.applyAntidote`): Only consumed from carried bags.
    - Energy & Mana Potions (`Player.drinkPotion`): Only consumed from carried bags.
    - Escape Stones (`MainScene.useEscapeStone`): Only consumed from carried bags.
    - Lockpicks (`LockpickingSystem`, `HUD.handleLockpickBox`): Consumed from carried bags when player entity is provided.
  - **The Single Food Exception (Owner Decision)**:
    - At the Outpost (`Player.isAtOutpost() === true`): Auto-eat and manual eating check actor's bag, then party members, and may fall back to the central stockpile (`consumeOldestFood`).
    - In the Dungeon (`Player.isAtOutpost() === false`): Food comes strictly from carried bags; zero stockpile fallback.
- **HUD Counters**:
  - `src/ui/HUD.ts` rows for Bandages, Energy Potions, Mana Potions, Revive Potions, and Escape Stones updated to display total party-carried counts ($\sum_{\text{member} \in \text{party}} \text{member.getItemCount(itemId)}$) instead of stockpile totals.
- **Verification Evidence**:
  - `test/milestone_revive_economy.test.ts`: 100% pass across all 6 test suites:
    1. Starting inventory (Hero 5/5/5/5, Valerie 5/5/5/5, Kaelen 0, Stockpile 0) and carry weight (8.5 kg / 45.0 kg, encumbered = false).
    2. Common enemy drop simulation (1000 kills each): 40% drop rate verified, 0 multi-drops, correct skeletal bone drops, 0 bones for Slime and Spider, bone rare_drops on Orc Warrior and Void Knight, 0 bones on Bosses.
    3. Crafting chain: 1 Bone $\rightarrow$ 2 Bone Meal $\rightarrow$ 1 Revive Potion, stockpile deduction, leader personal inventory deposit, EXP awards, and Euphoric mood yield scaling.
    4. Carried-only consumption: stockpile-only fails for Revive, Bandage, Antidote, Energy Potion; carried items succeed from actor or party bags.
    5. Food Outpost exception: hungry character with empty bag eats from stockpile at Outpost, strictly fails to eat from stockpile in Dungeon.
    6. Live dungeon revive: Downed ally revived to 50% HP using carried potion.
  - `test/craftingStationRecipeFilter.test.ts`: 100% pass (Test 7 updated to assert 7 Unlocked / 7 All at Lv 0 with Bone Meal and Revive Potion).
  - `test/craftingInventoryRouting.test.ts`: 100% pass (all 7 tests).
  - `test/milestone32.test.ts`: 100% pass (Butchering bones intact).
  - `test/research_points.test.ts`: 100% pass (Kill RP intact).
  - `scripts/alpha_checkpoint_harness_v2.mjs`: 100% pass across all 13 stages (browser headless crawl, combat, loot, crafting, returning).
  - `npm run build`: Production bundle (`tsc && vite build`) compiled cleanly in 3.24s with 0 errors.

**Resolved and shipped: Bugfix + Small Feature — Duplicate Crafted Gear & Equipment Stash Owned-Only Toggle.**
- **Duplicate Crafted Gear Bugfix**:
  - **Root Cause**: In `src/ui/HUD.ts`, crafting completion handlers across Blacksmithing, Armorsmithing, Bowyer, and Alchemy were calling both `activeLeader.addItem(...)` **and** `gameState.addItem(...)`, creating one copy in the leader's bag and an extra duplicate copy in the central stockpile. Cooking experimentation and recipe cooking also duplicated prepared dishes into `gameState.foodItems`.
  - **Fix**: Removed duplicate `gameState.addItem` / `gameState.addFoodItem` calls from all 5 crafting stations. All crafted outputs route strictly to the active leader's inventory (`leader.addItem`), with zero additions to the central stockpile.
  - **Single Copy Invariant for Gear**: Enforced strict condition: weapons, shields, armor, and accessories **always craft exactly 1 copy**, regardless of character mood level. The mood bonus multiplier (e.g. +100% on Euphoric mood) remains exclusive to stackable consumables (potions, bone meal, food dishes) and craftable reagents.
  - **Equip Lockout**: When 1 copy of gear is crafted and equipped by the leader, companion equip attempts are strictly rejected (`canEquip` / `handleSlotDrop` returns false).
- **Codebase Add-Item Audit (Single-Destination Routing)**:
  - Full codebase audit completed for all item deposit pathways:
    | Source / Pathway | Destination Store | Status |
    |---|---|---|
    | Blacksmithing (`forgeRecipe`) | Leader personal bag (`player.addItem`) | Fixed (stockpile duplicate removed; gear locked to 1x) |
    | Armorsmithing (`craftArmorRecipe`) | Leader personal bag (`player.addItem`) | Fixed (stockpile duplicate removed; gear locked to 1x) |
    | Bowyer (`craftBowRecipe`) | Leader personal bag (`player.addItem`) | Fixed (stockpile duplicate removed; gear locked to 1x) |
    | Alchemy (`craftRecipe`) | Leader personal bag (`player.addItem`) | Fixed (stockpile duplicate removed; mood multiplier applies) |
    | Cooking (`cookRecipe` & Experimentation) | Leader personal bag (`player.addFoodItem`) | Fixed (stockpile duplicate removed) |
    | Combat kill drops (`rollCommonEnemyDrop`, Elite, Boss) | Central stockpile (`gameState.addItem`) | Verified correct (1 destination) |
    | Dungeon gathering nodes (Foraging, Mining, Woodcutting) | Gatherer personal bag (`character.addItem`) | Verified correct (1 destination) |
    | Corpse harvesting (Skinning, Butchering) | Harvester personal bag (`player.addItem`) | Verified correct (1 destination) |
    | Lockbox rewards (`handleLockpickBox`) | Opener personal bag (`player.addItem`) | Verified correct (1 destination) |
    | Outpost Gardening & Seed Maker | Central stockpile (`gameState.addItem`) | Verified correct (1 destination) |
- **Equipment Stash "Owned Only" Toggle Feature**:
  - Added `#stash-toggle-filter-btn` in the Equipment Stash header inside `.party-equipment-inventory .inventory-filter-tabs` next to the category tabs (All, Weapons, Armor, Jewelry, Items).
  - Styled using the Outpost station toggle pattern (`.stockpile-toggle-btn.crafting-toggle-btn`).
  - **Default State**: ON (`stashFilterOwnedOnly = true`). Displays `✅ Showing: Owned Only` with teal border/background. Only items currently owned across personal bags or central stockpile are shown. Unowned catalog items and "Craft Required" badges are hidden.
  - **Catalog State**: OFF (`stashFilterOwnedOnly = false`). Displays `👁️ Showing: All Gear`. Displays the complete equipment catalog with "Craft Required" badges on unowned items and `draggable="false"`.
  - **Empty State**: When Owned Only is ON and no gear is owned, renders empty-state notice: `"No gear owned yet — craft some at the Outpost stations."`.
  - Category tabs filter correctly in both Owned Only and Full Catalog modes.
  - `openPartyOverviewModal()` now calls `renderPartyOverviewModal(true)` to guarantee a fresh rebuild and accurate stash count rendering upon opening.
- **Non-Destructive Save Audit Helper**:
  - Implemented `GameState.auditSavedDuplicateGear()` and window binding `(window as any).__auditSavedDuplicateGear()`.
  - Non-destructively inspects `localStorage` for `RPG_TRUE_GRIND_SAVE_V1` and reports:
    - Total duplicate gear copies and specific locations (member personal bags, equipped slots, and stockpile).
    - Stockpiled alchemy consumables (e.g. `bone_meal`, `revive_potion`).
  - Guarantees zero mutation or stripping of player save data.
- **Verification Evidence**:
  - `test/duplicate_gear_and_stash_toggle.test.ts`: Dedicated test suite verifying:
    1. Station × Mood yield table across all stations and mood tiers (Lowest/Depressed 0%, Normal 0%, Euphoric +100%) -> gear strictly 1x, consumables receive mood multiplier.
    2. Single-copy equip lockout strictly enforced across party members.
    3. Stash Owned-Only toggle filtering, category tab switching, and empty state notice.
    4. Non-destructive save audit helper execution without mutating save data.
  - `test/verify_stash_toggle_browser.mjs`: Puppeteer headless Chrome browser test verifying DOM elements, dynamic toggling, save audit helper, and capturing clean screenshots:
    - `stash_toggle_on.png`: Equipment Stash in default Owned Only mode with empty notice and active toggle button.
    - `stash_toggle_off.png`: Equipment Stash in All Gear mode showing catalog items with "Craft Required" badges.
  - `test/craftingInventoryRouting.test.ts`: 100% pass (all 7 tests passing).
  - `test/craftingStationRecipeFilter.test.ts`: 100% pass (all 9 tests passing).
  - `test/milestone35.test.ts`: 100% pass (all 10 tests passing).
  - `test/milestone_revive_economy.test.ts`: 100% pass (all 6 tests passing).
  - `npm run build`: Production bundle (`tsc && vite build`) compiled cleanly in 3.29s with 0 errors.

**Resolved and shipped: Milestone — Item Flow Unification (Bags During the Run, Auto-Deposit at Home) + Food in Bags.**
- **Core Item Flow Architecture**:
  1. **Dungeon Run Pickups (Carried Bags Only, Encumbrance Applies, Stockpile Delta = 0)**:
     - Gathering nodes (Foraging, Mining, Woodcutting): items add exclusively to gatherer's personal bag (`character.addItem`).
     - Corpse harvests (Skinning, Butchering): items add exclusively to harvester's personal bag (`character.addItem`).
     - Combat enemy drops (Common, Elite, Epic, Boss): kill drops route to killer's personal bag; if killer is downed or dead, drops route to Party Leader (`party[0]`).
     - Dungeon lockboxes: opened rewards route to opener's bag; if opener is downed or dead, rewards route to Party Leader (`party[0]`).
     - Stockpile delta during dungeon exploration is strictly 0.
  2. **Auto-Deposit on Arrival at Outpost**:
     - Arriving at the Outpost from the dungeon (Portal, Teleporter Crystal, Escape Stone, or Party Wipe recovery) moves all crafting materials and reagents from party members' bags into the central stockpile (`GameState.autoDepositPartyMaterials(this.party)`).
     - Consumables, food, gear, and tools (`lockpick`, `fishing_rod` flagged with `keepOnReturn: true`) stay in the personal bags.
     - Single summary toast notification displayed: e.g. `📦 Deposited to stockpile: 10 Wood, 5 Ore, 2 Wolf Pelt`.
     - Party snapshot saved immediately with updated personal bags.
  3. **Explicit Transition Flag (`{ fromDungeon: true }`)**:
     - Transitions from `MainScene` (`executeTransitionToOutpost()` and `finishWipe()`) pass `{ fromDungeon: true }` in `scene.start('OutpostScene', { fromDungeon: true })`.
     - `OutpostScene.init(data)` and `create(data)` capture `fromDungeon`. Fresh game starts, new games, and save loads pass no flag and deposit 0 items.
  4. **Food Holding Freshness & Quality in Personal Bags**:
     - Character personal bags store `foodItems: FoodItemInstance[]` (`id`, `name`, `acquiredDay`, `quality`).
     - Cooking dishes (recipes and experimentation) creates dish instances directly into the cook's bag with rolled quality.
     - Spoilage check (`GameState.checkFoodSpoilage(activeParty)`) checks both party personal bags and stockpile on day advance.
     - `Player.eatFood()` consumes the oldest instance first across actor bag -> party bags -> stockpile (Outpost only), preserving rolled `quality` and applying quality multipliers (hunger restored, buff duration, HP regen rate).
     - Save migration automatically detects legacy plain food counts in snapshots and converts them to `FoodItemInstance`s with `acquiredDay = currentGameDay` and `quality = 'common'`, logging each migration to the console.
  5. **Tools in Bags**:
     - `lockpick` and `fishing_rod` are configured with `keepOnReturn: true`.
     - Retained in personal bags across auto-deposits, enabling carried interactions without depletion or auto-stash.
  6. **Locked Box Dual-Context Opening**:
     - Opening lockbox in dungeon: all rewards route to opener personal bag.
     - Opening lockbox at Outpost: material rewards immediately deposit to central stockpile, non-materials stay in bag.
  7. **Duplicate Item IDs Audit (Reported Only, Zero Deletion/Merge)**:
     - `ore` vs `iron_ore`: `ore` is the live, active ID across all mining nodes, blacksmith recipes, and HUD stockpile. `iron_ore` is dead data.
     - `wild_herbs` vs `herbs`: `wild_herbs` is the live, active ID across nodes, alchemy/cooking recipes, and HUD. `herbs` is dead data.
  8. **Skill Books Flow**:
     - Research Tree currency is Research Points (RP), not physical skill books. Skill books are consumed directly by characters (`ResearchSystem.consumeSkillBook`), hence they correctly **KEEP** in personal bags.
- **Verification Evidence**:
  - `test/item_flow_unification.test.ts`: Dedicated test suite verifying:
    1. Conservation per source: gathering, corpse harvests, combat drops, and dungeon lockbox rewards route to personal bags with stockpile delta = 0.
    2. Round-trip auto-deposit on Outpost return with `{ fromDungeon: true }`; fresh boot/save load deposits 0.
    3. Wipe recovery sets `{ fromDungeon: true }` and triggers identical auto-deposit without item loss.
    4. Food quality, oldest-eaten consumption, quality multipliers (1.5x hunger, 25s buff, 3 HP/s), bag spoilage, and legacy save migration.
    5. Tools (`lockpick`, `fishing_rod`) retained in bag with functional interactions.
    6. Outpost locked box opens and deposits material rewards immediately to stockpile while non-materials stay in bag.
  - `scripts/alpha_checkpoint_harness_v2.mjs`: Ran end-to-end full cold-start loop with headless browser; completed all 13 stages successfully with Trip #1 dungeon return, auto-deposit to stockpile, blacksmith station crafting mace, equipping mace, and dungeon combat.
  - Regression Suites Passing:
    - `test/craftingInventoryRouting.test.ts` (100% pass)
    - `test/fishing_correction.test.ts` (100% pass)
    - `test/milestone38.test.ts` (100% pass)
    - `test/milestone_revive_economy.test.ts` (100% pass)
    - `test/milestone26.test.ts` (100% pass)
    - `test/milestone32.test.ts` (100% pass)
    - `test/tutorialOnboarding.test.ts` (100% pass)
  - `npm run build`: Production bundle (`tsc && vite build`) compiled cleanly with 0 errors.

**Resolved and shipped: Milestone — Small Polish & Audit Pass.**
- **1. Tutorial Step 6 (`return_outpost`) Rewording**:
  - Reworded Step 6 instruction and Valerie mentor quote to point the player directly to the Teleporter Crystal as the primary way home from the dungeon, noting Escape Stones only as a later craftable item.
  - Step ID (`return_outpost`), position (Step 6/10), and completion triggers were strictly preserved.
  - Verified completion trigger fires on crystal return: `MainScene.executeContinueDescent` / crystal modal calls `executeTransitionToOutpost()` which executes `TutorialSystem.getInstance().completeStepId('return_outpost')` (line 1828), and `OutpostScene.create()` also advances `return_outpost` upon scene arrival (lines 578-580).
- **2. Dead Item Data Removal (`iron_ore`, `herbs`)**:
  - Repo-wide search confirmed neither `iron_ore` nor `herbs` was referenced in any live drop tables, recipes, gathering nodes, HUD elements, or save persistence paths. (The live IDs are `ore` and `wild_herbs`).
  - Removed dead definitions from `data/items.json`.
  - Updated synthetic tests in `test/milestone51.test.ts`, `test/verify_milestone51_live.mjs`, and `test/wipeAndReviveAudit.test.ts` to utilize the live IDs (`ore`, `wild_herbs`).
- **3. Hunger and Mood System Audit (Report Only)**:
  - Documented precise drain rates, mood effects across combat and alchemy crafting yield, starvation penalties, and mood recovery mechanics with exact file and line references.
- **Verification Evidence**:
  - `tutorial_step6_return_outpost.png`: Browser screenshot verifying new Step 6 text rendered in the Guild Guide HUD widget.
  - `test/tutorialOnboarding.test.ts`: 100% pass (all 4 test blocks passing).
  - `test/item_flow_unification.test.ts`: 100% pass (all 6 tests passing).
  - `test/craftingInventoryRouting.test.ts`: 100% pass (all 7 tests passing).
  - `test/milestone51.test.ts`: 100% pass (all 9 tests passing).
  - `test/wipeAndReviveAudit.test.ts`: 100% pass (all 4 tests passing).
  - `npm run build`: Production bundle (`tsc && vite build`) compiled cleanly with 0 errors.

**Resolved and shipped: Milestone — Freeze Hunger & Mood at Neutral (Until Food Content Milestone).**
- **1. Data-Driven Feature Switches**:
  - Configured in `data/moodEffects.json`: `"hungerEnabled": false` and `"moodEnabled": false`.
  - Added schema support in `src/types/game.ts` (`MoodEffectsData`) and helper methods in `src/utils/DataLoader.ts` (`isHungerEnabled()`, `isMoodEnabled()`, `setHungerEnabled(bool)`, `setMoodEnabled(bool)`).
- **2. Fixed Neutral State & Combat/Crafting Normalization**:
  - While switches are disabled, character Hunger is held at 100 (never drains or triggers auto-eat) and Mood is held at 50 in the Content tier.
  - At Mood 50, combat damage multiplier is strictly ×1.0, combat accuracy bonus is +0, and alchemy yield bonus is 0. Party fights at neutral baseline without penalties.
- **3. Save State Preservation & Overrides**:
  - Existing saves load into neutral state (`hunger: 100`, `mood: 50`) while switches are off without deleting historical saved values (`savedHunger`, `savedMood`).
  - Snapshots taken while switches are off preserve original saved values. Turning switches back to `true` restores original values faithfully.
- **4. Food Consumption & Spoilage Continuity**:
  - `Player.eatFood()` continues to work normally: eating food consumes the item, refreshes the Well Fed HP regen buff (+2 HP/s), while keeping hunger at 100 and mood at 50.
  - Food shelf life and spoilage checks on game day advance remain fully active.
- **5. HUD Presentation**:
  - Top HUD bar displays `${hunger} / ${maxHunger} (paused)` and `${mood} / ${maxMood} (${moodTier.name}) (paused)` in neutral grey `#9ca3af`.
  - Party Overview roster displays `(paused)` suffix with `#9ca3af` text for both meters.
  - Alchemy crafting modal indicates `(paused)` status on the mood banner.
  - Re-enabling the switches automatically restores original tier colors and eliminates paused indicators.
- **Verification Evidence**:
  - `test/hungerMoodFreeze.test.ts`: Dedicated test suite verifying:
    1. Data switches in `data/moodEffects.json` default to `false`.
    2. Simulated 10 minutes in dungeon with switches OFF keeps Hunger at 100 and Mood at 50 with combat damage ×1.0 and accuracy +0.
    3. Simulated 10 minutes in dungeon with switches ON reproduces exact drain rates: hunger empties in 200s (3.3 min), mood drains to 0, combat damage ×0.85 (-15%) and accuracy -0.10 (-10%).
    4. Eating stew while frozen applies Well Fed buff and heals 10 HP over 5s while meters hold at 100 and 50.
    5. Food spoilage check remains active on day advance while meters are frozen.
    6. Existing saves load into neutral state without deleting saved values; switches ON restores original values.
    7. HUD displays `(paused)` and grey `#9ca3af` style when frozen, normal colors when active.
  - Regressions:
    - `test/milestone_revive_economy.test.ts`: 100% pass (all 6 tests passing).
    - `test/item_flow_unification.test.ts`: 100% pass (all 6 tests passing).
    - `test/engageCombatHold.test.ts`: 100% pass (all 4 tests passing).
    - `test/darkKnightPassiveImbuement.test.ts`: 100% pass (all 8 tests passing).
  - Production Build: `npm run build` compiled cleanly with 0 TypeScript/vite errors.

**Resolved and shipped: Milestone — Regen Refinement (Out of Combat = 2× In Combat) + Critical-HP-First Healing Audit.**
- **1. Universal Out-of-Combat Multiplier (2× everywhere)**:
  - Base and passive regen sources recover at exactly 2× out of combat compared to in combat (`out = in × 2.0`), driven by `DataLoader.getOutOfCombatRegenMultiplier()` (configured as `outOfCombatRegenMultiplier: 2.0` in `data/player.json`).
  - No hardcoded out-of-combat values; all passive sources store their baseline in-combat amount and derive out-of-combat.
- **2. In-Combat Baseline Numbers (Data-Driven)**:
  - **Base Energy Regen**: Set to `0.5` EN/s in `data/player.json` (derived out-of-combat: `1.0` EN/s). This deliberately slows passive resting (0 -> 100 Energy takes ~100s instead of ~20s), pushing players toward crafting Energy potions and proper run preparation.
  - **Base HP Regen**: Added `0.25` HP/s in `data/player.json` (derived out-of-combat: `0.5` HP/s). Handled through a fractional accumulator (`hpFractionalAccumulator`) so fractional rates cleanly deliver whole-point heals (60s in combat yields exactly 15 HP).
  - **Hidden Skills (`health_regen`, `energy_regen`, `mana_regen`)**:
    - Stored in `data/hiddenSkills.json` as in-combat amounts: Lv 1-29 gives 0.5 HP / 2 EN / 2 EN per proc. Lv 30+: 1 / 5 / 5; Lv 60+: 2 / 8 / 8; Lv 90+: 3 / 12 / 12.
    - Derived out-of-combat amounts tick at exactly 2× (Lv 1 gives 1.0 HP / 4 EN / 4 EN).
    - Removed `inCombat` tier gating flags; all tiers proc in and out of combat.
  - **Potion Interaction**: Active `energy_regen` / `mana_regen` potion buffs grant the matching hidden skill ticks at the out-of-combat rate (2×) even while engaged in combat, plus +50% bonus EXP.
  - **Well Fed Buff**: Stored in-combat rate in `data/food.json` (`hpRegenPerSec` halved to 1.0 for Ration/Herb Stew, 0.5 for Veggie Stew, 1.5 for Beast Stew); scales with `currentRegenMultiplier` to provide the original full recovery out-of-combat (2.0 HP/s).
- **3. Critical-HP-First Healing Sink & Audit**:
  - `Entity.heal()` (and `Player.heal()`) verified as the single healing sink across all paths (potions, bandages, food Well Fed buff, passive base HP regen, hidden skills, life leech, paladin heals, etc.).
  - Always fills Critical HP first before overflowing to Main HP.
  - Downed characters do not passively regenerate HP or Energy.
  - **Healing Pathways Classification**:
    | Source / Pathway | Trigger / Scaling | Healing Sink & Invariant |
    |---|---|---|
    | Health Potion | Immediate consumable channel | `Entity.heal()`, Critical HP first, 10s CD |
    | Bandage / First Aid | Immediate consumable / skill | `Entity.heal()`, Critical HP first |
    | Well Fed Food Buff | Passive regen over time (1.0–3.0 HP/s) | `Entity.heal()`, Critical HP first |
    | Base HP Regen | Passive tick (0.25 in-combat, 0.5 OOC) | `Entity.heal()`, Critical HP first via fractional accumulator |
    | Hidden Skill `health_regen` | Passive tick | `Entity.heal()`, Critical HP first |
    | Hidden Skill `life_steal` | Direct melee damage hit (`0.001 * Lv`, stacks additively with skill `lifesteal`) | `Entity.heal()`, Critical HP first, downed members never heal |
    | Skill `lifesteal` (`drain_strike`) | Direct weapon/spell hit (`hitDamage * effect.lifesteal`) | `Entity.heal()`, Critical HP first |
    | Paladin Heals (`lay_on_hands`) | Active cast | `Entity.heal()`, Critical HP first |
- **4. Verification & Caster Dry Test**:
  - Verified caster dry test with 0 potions: Fire Mage runs dry after 4 casts (5.2s), matching the target 4-5 casts constraint.
  - Full test suite `test/regenRefinement.test.ts` (100% pass) and audit suite `test/hpRegenFillOrderAudit.test.ts` (100% pass across 13 tests).
  - Production Build: `npm run build` compiled cleanly with 0 TypeScript/vite errors.

**Resolved and shipped: Milestone — Test-Suite Hygiene + Ore Pacing Check.**
- **1. Test-Suite Hygiene (Fix Tests Only, Zero Game Code Changes)**:
  - Fixed stale assertions in `test/milestone15.test.ts` (Healing Magic cost read dynamically from `skills.json` instead of pre-M19 15), `test/milestone11.test.ts` (First Aid cost read dynamically from `skills.json` instead of pre-M19 20), and `test/item_flow_unification.test.ts` (Well Fed HP rate asserts stored in-combat rate 1.5 HP/s and derived out-of-combat rate 3.0 HP/s).
  - Swept through test suites with stale hardcoded values from earlier milestones and updated them to data-driven checks or correct modern values (`milestone14.test.ts`, `milestone17.test.ts`, `milestone18.test.ts`, `milestone20.test.ts`, `milestone23.test.ts`, `milestone25.test.ts`, `milestone27.test.ts`, `milestone29.test.ts`, `milestone31.test.ts`, `milestone34.test.ts`, `milestone36.test.ts`, `milestone37.test.ts`, `milestone42.test.ts`, `milestone45.test.ts`, `milestone52.test.ts`, `classLevel100Audit.test.ts`, `downedTransitionTwoBar.test.ts`, `lockedContentAndExpAudit.test.ts`, `milestone_persistent_saves.test.ts`, `partyOverviewLiveDropdown.test.ts`, `research_points.test.ts`, `reviveIconLifecycleVerification.test.ts`, `universalHiddenSkills.test.ts`, `unlockQueueAndDebugPanel.test.ts`).
  - Added test runner infrastructure:
    - `"test": "node scripts/run_all_tests.mjs"` in `package.json`: sequentially runs all 96 unit test files with per-file PASS/FAIL execution times and non-zero exit on failure.
    - `"test:e2e": "node scripts/run_e2e_tests.mjs"` in `package.json`: separates browser Puppeteer E2E tests (`test/dungeonAutocast.test.ts`, `test/e2e_blacksmith_crafting.test.ts`, `test/e2e_pacing_audit.test.ts`, `test/combatRetaliationLoop.test.ts`).
  - Result: **96 / 96 suites PASS (100% green, 0 failures, ~140s total runtime)**.
- **2. Ore Pacing Check (Report Only, Zero Tuning Changes)**:
  - **Zero-Minute Trips Root Cause**: Harness bug in `scripts/test_3_seeds_pacing.mjs`. In Outpost, calling `m.rest()` reset character HP/Energy in memory but never updated the persistent party snapshot via `GameState.savePartySnapshot(op.party, op.time.now)`. Furthermore, re-entering the dungeon bypassed the snapshot gate, leaving party snapshots marked as downed from previous wipes. Upon dungeon loading, `MainScene` reconstructed downed entities and broke immediately at room 0 (`party.every(m => m.state === 'dead' || m.state === 'downed')`). Additionally, `elapsedSec` was read from `scene.time.now` after `executeTransitionToOutpost()` stopped the scene clock, recording `0.00m`. Fixed in harness; re-runs completely eliminated zero-minute trips across all seeds.
  - **Comparative Pacing (`c8b87eb^` vs `c8b87eb`)**:
    - Seed 1: `c8b87eb^` crafted mace in 3 trips (5.17 min); `c8b87eb` crafted mace in 4 trips (5.38 min) due to tighter in-combat sustain causing an early retreat on Trip 2 (0.58 min vs 1.72 min).
    - Seed 2: `c8b87eb^` crafted mace in 2 trips (2.29 min); `c8b87eb` crafted mace in 3 trips (3.92 min).
    - Seed 3: `c8b87eb` crafted mace in 2 trips (2.88 min).
  - **Ore Supply Per Floor (20 Seeds Generated)**:
    - Rock veins count: exactly 100 veins across 20 seeds = **5.00 rock veins / floor average**.
    - Ore yield per vein: **100% drop chance**, exactly **1 Ore per vein** (`data/gatheringNodes.json:38-53` and `src/scenes/MainScene.ts:3122-3149`).
    - Average ore per fully cleared floor: **5.00 Ore**.
    - Pre-digging fix (`73db085^`): identical 5.00 veins/floor; digging nodes are additive and separate.
  - **Harness & Outpost Behavior**:
    - Party ends trips at full HP/Energy due to out-of-combat regeneration (3.5 HP/s, 1.0 EN/s) and Valerie's out-of-combat heals during the ~15-20s walk to the return crystal. Outpost resting further tops off stats. Harness clears all rooms sequentially before crystal return.
  - **First Weapon Crafting Costs**:
    - Mace: 4 Ore, 2 Wood (requires Blacksmithing Lv 0, `data/blacksmithRecipes.json:3-14`).
    - Comparison: Daggers (2 Ore, 1 Wood), Short Sword (3 Ore, 1 Wood), Throwing Weapons (3 Ore, 1 Wood), Longsword 1H (4 Ore, 2 Wood), Iron Shield (4 Ore, 2 Wood), Spear (4 Ore, 3 Wood), Katana (5 Ore, 2 Wood), Crossbow (5 Ore, 3 Wood), Longsword 2H (7 Ore, 3 Wood), Greatsword (8 Ore, 3 Wood), Hunting Bow (0 Ore, 4 Wood, 2 Silk).

**Resolved and shipped: Milestone — Crafting Mastery, Apprentice Rank.**
- **1. Crafting Mastery Decoupling & Classes**:
  - Implemented 4 Apprentice classes from `class_system.md`: `apprentice_smith`, `apprentice_armorer`, `apprentice_bowyer`, and `apprentice_alchemist` in `data/classes.json`. (Cooking deferred per owner decision; Construction deferred per note).
  - Categorized with `category: "crafting"` and governed by a centralized `isCraftingClass(id)` helper.
  - Decoupled from combat: Crafting classes are passive, unlock automatically at proficiency 10, never replace or occupy `activeClass`, never appear in the Loadout shelf combat class swapper, and never receive combat kill EXP.
  - Save migration: Any character with a crafting class in `activeClass` has it automatically migrated back to `null` with a logged notice.
- **2. Shared Crafting Architecture**:
  - Pure crafting logic extracted from UI into `CraftingSystem.applyCraft(crafter, recipe, professionId)`.
  - Class EXP awarded per craft equals the recipe's profession EXP (`expGranted`) and progresses on standard curve (`50 + level * 4`).
  - Stackables Perk: +1% bonus yield chance per Apprentice class level (capped at 15%), proccing +1 extra item. Applied after existing mood multiplier.
  - Gear Perk: +1% primary stats per class level (capped at 15%). Weapon: `baseDamage`; Shield: `baseBlock`; Armor/Jewelry: `hpBonus`.
  - Duplicate gear rule strictly enforced: Gear always crafts exactly 1 copy (bonus yield never applies to gear).
- **3. Persistent Gear Instances (`GearItemInstance`)**:
  - Only gear crafted with `bonusPercent > 0` generates an instance ID (`gear_<baseItemId>_<timestamp>_<rand>`). Non-bonus crafts produce the standard base ID, preventing save bloat.
  - Stored centrally in `GameState.gearInstances` and saved with the game save file.
  - Routed through `getBaseItemId(id)` and `resolveGearStats(id)`.
  - Fully compatible with equip/unequip, weapon proficiency checks, drag-and-drop paperdoll, stockpile inventory, Equipment Stash Owned-Only toggle, and non-destructive `auditSavedDuplicateGear`.
- **4. UI & Tooltips**:
  - Station headers display crafter's rank and current perk bonus (e.g. `🔨 Apprentice Smith Lv 8: +8% gear stats`).
  - Tooltips and paperdoll display crafted badge and provenance (e.g. `Crafted by Aria, +8%`).
  - Party Overview displays crafting class & level alongside combat class (e.g. `⚔️ [Combat] · 🔨 [Crafting]`).
- **5. Design Decisions & Documentation Recorded**:
  - Recipe-Tier Decision: Existing recipes (levels 0–10) are the starter band and remain intact (Mace at level 0). All future recipe tiers will use 30 / 60 / 90.
  - Git Log Citation: `apprentice_armorer` originated in commit `ac2687d` (Milestone 28); `apprentice_bowyer` originated in commit `9ab2690` (Milestone 36-37).
  - Deferred Features: Section 9 of `docs/deferred_features.md` updated—`Apprentice Alchemist` is implemented, and `Alchemical Bomber` is deferred waiting on `Journeyman Alchemist`.
  - Cheapest EXP-per-Material Table:
    - Blacksmithing: `lockpick` (1 Ore -> 10 EXP = 10.0 EXP/mat)
    - Armorsmithing: `leather_cap` (2 Wolf Pelts -> 25 EXP = 12.5 EXP/mat)
    - Bowyer: `hunting_bow` (4 Wood, 1 Bowstring -> 25 EXP = 5.0 EXP/mat)
    - Alchemy: `antidote` (1 Wild Herbs -> 25 EXP = 25.0 EXP/mat)
- **6. Verification**:
  - `test/crafting_mastery_apprentice.test.ts` (7/7 tests pass):
    - Recipe levels adhere to starter band (0-10) with Alchemy at 0.
    - Decoupled classes unlock at proficiency 10 without displacing combat class.
    - Class EXP awarded per craft equals profession EXP.
    - Monte Carlo simulation (1,000 runs) confirms ~5% yield at Lv 5 and ~15% yield at Lv 20 (capped).
    - Crafted Mace at Apprentice Lv 8 scales baseDamage (+8%: 7 -> 7.56); 0% for non-apprentice.
    - GearItemInstance survives save/load round-trip with full fidelity.
    - Systems integration verifies stash count, auto-deposit, duplicate audit, and activeClass migration.
  - Regression suites all pass cleanly (`duplicate_gear_and_stash_toggle.test.ts`, `milestone_persistent_saves.test.ts`, `craftingInventoryRouting.test.ts`, `craftingStationRecipeFilter.test.ts`).

---

### Milestone: Gear Salvage (Completed)

- **1. Pre-Check (Item 0)**:
  - Cataloged all 25 craftable weapons, shields, armor, and accessories across Blacksmithing (14), Armorsmithing (7), and Bowyer (4).
  - Identified uncraftable gear: magic spell conduits/pseudo-weapons, element staves (`fire_staff` from starting kit), and `fist`.
  - Audited gear locations at Outpost: party bags (`player.inventory`), shared stockpile (`gameState.inventory`), and equipped slots (`player.equippedWeapon`, `offhandWeapon`, etc.).
  - Stop condition check: Gear without recipes does not comprise the majority of gear; `getBaseItemId` resolves cleanly. Proceeded to build without stop.
- **2. Core Mechanics & Architecture**:
  - `salvageRefundRate: 0.5` and `salvageExpRate: 0.5` placed in a single data location: `data/blacksmithRecipes.json`, read centrally via `DataLoader`.
  - Added `CraftingSystem.applySalvage(member, itemIdOrInstanceId, options)` to shared system layer, keeping HUD logic strictly presentational.
  - Type-only import pattern maintained for `Player` in `CraftingSystem.ts` to ensure headless test suites never load Phaser or DOM globals unexpectedly.
  - **Recipe Matching by Output Item ID**: `CraftingSystem.getRecipeForGear(id)` strictly matches `resultWeaponId || resultArmorId || resultItemId === baseId`, preventing false-positive mismatches between recipe ID and output item ID (e.g. `short_sword` -> `short_swords`, `iron_shield` -> `shields`, `greatsword` -> `greatswords`, `hunting_bow` -> `bows`, `quarterstaff` -> `staff`).
  - **Probabilistic Rounding Refund**: 50% refund on each ingredient per salvaged unit using `floor(val) + (random() < fraction ? 1 : 0)`, ensuring exact 50% average across runs. Refunds route straight to stockpile. Mood multiplier and Apprentice bonus yield do not apply.
  - **EXP Award**: 50% of recipe's profession EXP rounded up (e.g. Greatsword 35 -> 18, Silk Robe 75 -> 38, War Bow 80 -> 40). If salvager holds the matching Apprentice class, an equal amount of Class EXP is granted.
  - **What Cannot Be Salvaged**: Equipped gear (must unequip first), consumables (`bandage`), materials (`ore`), tools with `keepOnReturn: true` (`lockpick`, `fishing_rod`), and gear with no recipe (`fire_staff`, magic conduits, unarmed).
  - **Bonus Gear Lifecycle**: Salvaging a `GearItemInstance` cleanly unregisters it from `GameState.gearInstances`, removing it from live state, persistent saves, and duplicate gear audits.
- **3. Station UI Integration**:
  - Integrated `#blacksmithing-salvage-container`, `#armorsmithing-salvage-container`, and `#bowyer-salvage-container` into the three gear crafting stations.
  - Lists unequipped salvageable items from both party bags and the stockpile with expected refund (e.g. "≈ 4 Ore, 1.5 Wood, 1 Steel Scrap") and EXP granted.
  - "Salvage ×N" supported for plain multi-count items. Confirmation prompt (`window.confirm`) requested when salvaging bonus gear (noted for future UI modal polish).
  - Action toast displayed: `"Salvaged [Item] → +[Refunds], +[EXP] [Profession] EXP"`.
- **4. Grind Table: Effect of Craft-and-Salvage Loops (Item 3 Report)**:
  *Assumptions: ~4.5 Ore/floor, ~8.2 Wood/floor, ~2.3 Wolf Pelts/floor. Lv 0 -> 5 requires 290 EXP; Lv 0 -> 10 requires 680 EXP.*
  - **Blacksmithing (`daggers` - 2 Ore, 1 Wood -> 15 EXP | Salvage: +1 Ore, +0.5 Wood, +8 EXP | Net: 1 Ore, 0.5 Wood for 23 EXP)**:
    - *Without salvage*: Lv 5 = 8.59 floors; Lv 10 = 20.15 floors (7.5 EXP/ore).
    - *With salvage*: Lv 5 = **2.80 floors** (12.6 net ore); Lv 10 = **6.57 floors** (29.6 net ore) [**67.4% reduction**].
    - *(With `mace`)*: Lv 5 = **3.39 floors** (15.3 net ore); Lv 10 = **7.95 floors** (35.8 net ore) [**67.1% reduction**].
  - **Armorsmithing (`leather_cap` - 2 Wolf Pelts -> 25 EXP | Salvage: +1 Wolf Pelt, +13 EXP | Net: 1 Wolf Pelt for 38 EXP)**:
    - *Without salvage*: Lv 5 = 10.09 floors; Lv 10 = 23.65 floors (12.5 EXP/pelt).
    - *With salvage*: Lv 5 = **3.32 floors** (7.6 net pelts); Lv 10 = **7.78 floors** (17.9 net pelts) [**67.1% reduction**].
  - **Bowyer (`quarterstaff` - 5 Wood -> 20 EXP | Salvage: +2.5 Wood, +10 EXP | Net: 2.5 Wood for 30 EXP)**:
    - *Without salvage*: Lv 5 = 8.84 floors; Lv 10 = 20.73 floors (4.0 EXP/wood).
    - *With salvage*: Lv 5 = **2.95 floors** (24.2 net wood); Lv 10 = **6.91 floors** (56.7 net wood) [**66.7% reduction**].
- **5. Verification**:
  - `test/salvage.test.ts`:
    - Group 1: Verified real salvage per station (Blacksmithing: `greatswords` -> 4 Ore, 1 Steel Scrap, 1.5 Wood, 18 EXP; Armorsmithing: `silk_robe` -> 1 Wolf Pelt, 2.5 Spider Silk, 38 EXP; Bowyer: `war_bow` -> 4 Wood, 1 Wolf Claw, 2 Spider Silk, 40 EXP). 1,000-run Monte Carlo simulations confirm exact 50% integer and probabilistic ingredient refunds within ±0.5% error.
    - Group 2: Equipped gear, materials (`ore`), consumables (`bandage`), tools (`lockpick`, `fishing_rod`), and uncraftable gear (`fire_staff`) properly rejected.
    - Group 3: Accurate bag/stockpile decrements, bonus gear instance unregistration, storage persistence cleanup, and duplicate audit invariant verified.
  - Regression suites passed: `test/craftingInventoryRouting.test.ts`, `test/duplicate_gear_and_stash_toggle.test.ts`, `test/milestone_persistent_saves.test.ts`.
  - Full suite: `npm test -- --quiet` passes **98/98 test suites (0 failures)**.
  - Build passed: `npm run build` succeeds with zero errors.

---

### Milestone: Use Buttons + 4-Slot Consumable Quick Bar (Completed)

- **1. Pre-Check (Item 0 Raw Script Output)**:
  - All consumable item IDs in data:
    - `bandage`: cures bleed (MainScene.applyBandage / Player.consumeCarriedConsumable); hotkey: [H]
    - `antidote`: cures poison (MainScene.applyAntidote / Player.consumeCarriedConsumable); hotkey: [J]
    - `energy_potion`: restores +35 energy, buffs energy regen +2/s for 15s (Player.drinkPotion); hotkey: none
    - `mana_potion` / `potion_mana`: restores +35 energy/mana, buffs regen (HUD KeyP handler / Player.drinkPotion); hotkey: [P]
    - `revive_potion`: revives downed ally (MainScene.interactReviveAlly / OutpostScene.interactReviveAlly); hotkey: none (formerly [R] removed)
    - `escape_stone`: teleports party to Outpost (MainScene.useEscapeStone); hotkey: [T]
    - `health_potion`: future item (restores +50 HP, 10s cooldown); hotkey: none
    - `ration`, `vegetable`, `herb_stew`, `beast_stew`: food items (Player.eatFood); hotkey: none (ration had HUD Eat button)
  - Keybind audit on `1`–`4` and `F1`–`F4`:
    - `1`–`4`: previously selected party members in MainScene.ts:587-590 and HUD.ts:1727.
    - `F1`–`F4`: completely unbound across codebase.
  - Reviving mechanism: reviver requires adjacency (distance <= 1.5 tiles) and a 3000ms channel via `MainScene.interactReviveAlly` or `OutpostScene.interactReviveAlly`. Quick-slot revive initiates this exact revive flow.
  - Stop conditions checked: `F1`–`F4` were free; all consumables have callable system functions.
- **2. Core Architecture & Smart Targeting**:
  - Centralized in `src/systems/ConsumableSystem.ts`:
    - `useConsumable(itemId, options)` and `canUseConsumable(itemId, options)` with zero targeting logic in HUD.
    - Targeting table rules enforced:
      - Revive Potion: selected member if downed; otherwise closest downed ally to leader. Initiates existing revive flow. Non-consumption if no downed ally.
      - Bandage: selected member if bleeding; otherwise any bleeding member. Non-consumption if not bleeding.
      - Antidote: selected member if poisoned; otherwise any poisoned member. Non-consumption if not poisoned.
      - Energy / Mana Potion: selected member; leader if none or multiple. Non-consumption if energy full.
      - Health Potion: selected member if injured; otherwise member with lowest HP%. 10s cooldown. Non-consumption if HP full.
      - Food: selected member or leader. Blocked in combat. Non-consumption if hunger full.
      - Escape Stone: party-wide. Blocked in combat or at Outpost.
    - Carried-only priority: item is consumed from the target's bag first, then other party members' bags in order. Stockpile items cannot be used except food at the Outpost.
- **3. UI & HUD Integration**:
  - Consumable `Use` buttons added across party member bags (Party Overview modal and Stockpile modal carried rows) with dynamic disabled state and informative tooltips explaining why an item cannot be used.
  - Outpost Stockpile food cards include an `Eat` button (with disabled state if party is full). Stockpile cards for other items have no Use button.
  - Consumable Quick Bar HUD added: 4 slots (`1, 2, 3, 4`) docked party-wide at bottom of screen (below portrait dock).
  - Slots display item icon, party carried count (greyed out when 0), and a live cooldown overlay for items with cooldowns (e.g. Health Potion).
  - Drag-and-drop from personal bag rows onto quick slots, "Assign to Slot 1–4" dropdown on bag rows, and right-click to clear a slot.
  - Quick slot assignments persisted in GameState snapshot with new game defaults (`1: Revive Potion, 2: Bandage, 3: Energy Potion, 4: Antidote`), while legacy saves start empty `[null, null, null, null]`.
- **4. Keybind Move**:
  - Party selection moved from `1`–`4` to `F1`–`F4` with `preventDefault()` to prevent default browser F1 (help) / F3 (find) actions.
  - Quick slots `1`–`4` bound to keys `1`–`4` (`Digit1`–`Digit4`).
  - Hotkeys `[H]` (Bandage), `[J]` (Antidote), `[T]` (Escape Stone), and `[P]` (Mana Potion) preserved as they were.
  - Updated portrait status badges to `[F1]`–`[F4]`, portrait tooltips, and tests (`milestone25.test.ts`, `keyBindingAudit.test.ts`).
- **5. Verification**:
  - `test/consumableQuickBar.test.ts` (9/9 tests pass):
    - Default slots for new game and empty slots for legacy saves across save/load.
    - Smart targeting for Bandage, Antidote, Energy Potion, Revive Potion, Health Potion, Escape Stone, and Food.
    - Zero consumption and warn toast when item cannot apply.
    - Carried-only enforcement: target bag first, then party bags; stockpile items rejected, except food at Outpost.
    - Hotkeys `1`–`4` trigger quick slots and `F1`–`F4` select party members with `preventDefault()`.
  - Regression suites passed: `test/keyBindingAudit.test.ts`, `test/milestone_revive_economy.test.ts`, `test/milestone25.test.ts`.
  - Full suite: `npm test -- --quiet` passes **99/99 test suites (0 failures)**.
  - Production build: `npm run build` succeeds with zero errors.

**Resolved and shipped: Milestone — Tutorial Expansion (Alchemy Step + 4th Party Member) + New Health Potion.**
- **0. Pre-Fixes & Data-Driven Cleanup**:
  - **Bug A (Food eating while Hunger is frozen)**: In `ConsumableSystem.ts`, eating is no longer blocked when `hungerEnabled === false` even if hunger is at 100. When hunger is enabled, food is gated only if target is at full hunger *and* already has the `well_fed` buff.
  - **Bug B (Health Potion Data Invariants)**: Health Potion heal amount and cooldown live strictly in `data/items.json` (`healAmount: 30`, `cooldownMs: 10000`, `weight: 0.3`, `category: "consumables"`). Nothing hardcoded in `ConsumableSystem`. Recipe in `data/alchemyRecipes.json` references `health_potion` requiring 2 Wild Herbs, Lv 0, 25 EXP without duplicating heal/cooldown numbers.
- **1. Research Balance & Station Costs (Owner Decision)**:
  - Both `research_blacksmithing_station` and `research_alchemy_station` reduced from 10 RP to 5 RP each in `data/researchTree.json`.
  - Cold-start viability: a first dungeon run yields ~10–12 RP, cleanly affording both Blacksmithing (5) and Alchemy (5).
  - Step 7 objective and instruction updated to 5 RP.
  - Step 10 is `alchemy_station` with sub-objectives: "Research Alchemy Station (5 RP) ☐ / Place it in the Outpost ☐". If < 5 RP, hint directs player: "Earn more Research Points in the dungeon."
- **2. Health Potion Consumption & Mechanics**:
  - Carried-only priority, target bag first, then party bags; rejects stockpile-only potions.
  - Heals instantly through `Entity.heal()`, filling Critical HP first, then Main HP.
  - Per-character 10s cooldown tracked via `Player.healthPotionCooldownRemainingMs` and ticked down in `Player.update()`. Quick bar slot displays live cooldown overlay.
  - Smart targeting: selected member if injured, otherwise member with lowest HP%. Uninjured targets are protected from potion consumption. AI party members do not auto-drink. Not in starting kit.
- **3. Alchemy Step & Guild Supply Crate**:
  - Tutorial expanded from 10 to 13 steps: Steps 1..9 stable, Step 10 (`alchemy_station`), Step 11 (`alchemy_crafting`), Step 12 (`knowledge_base`), Step 13 (`summon_fourth_member`).
  - Step 11 sub-objectives: Health Potion ☐ / Mana Potion ☐ / Revive Potion ☐.
  - One-time Guild Supply Crate: upon entering Step 11, checks stockpile against needed reagents (5 herbs, 1 ectoplasm, 1 bone, counting existing `bone_meal / 2`). Exactly tops up missing amount once per save, setting persistent `hasReceivedTutorialSupplyCrate = true` and displaying toast: `📦 Guild Supply Crate received! Missing alchemy reagents delivered to Outpost stockpile.`.
  - Intermediate crafted reagents: `CraftingSystem.canAfford`, `applyCraft`, and `HUD.openAlchemyModal` support consuming ingredients from crafter's carried bag in addition to stockpile, allowing newly brewed Bone Meal in bag to craft Revive Potion immediately.
  - In-progress save migration: preserved cleanly by stable step ID or migrated index.
- **4. Fourth Party Member Summon & Gating**:
  - Fourth recruit definition moved into data (`data/recruits.json`): name placeholder "Barris", role avatar "🪄", quote, introLine, equipped with `healing_staff`. Hardcoded "Barris" and hammer icon removed from `index.html` template.
  - Gated generic "+ Summon Recruit" button:
    - 2 members: opens Kaelen kit selection modal.
    - 3 members: disabled while tutorial is active until Step 13 (`summon_fourth_member`). If tutorial is completed or dismissed, button becomes unlocked.
    - Summoned 4th recruit: Level 0 across all proficiencies, no class, no skills, empty bag, equipped with `healing_staff`. Healing Staff auto-casts and trains Healing Magic EXP at Lv 0.
    - 4 members: disabled ("Party is full (maximum 4 members)"). Prevents 5th member summon or duplicate companions.
- **5. Verification**:
  - Headless unit & integration test: `test/tutorialExpansion.test.ts` (7/7 tests passed):
    - Health Potion data invariants, Critical HP priority fill, 10s per-character cooldown, lowest HP% targeting, full HP prevention, carried-only requirement.
    - Bug A food eating with frozen hunger vs enabled.
    - Both crafting stations 5 RP and 10 RP unlocks both.
    - Guild Supply Crate math, delivery, and persistence.
    - 13-step progression, dynamic sub-objectives, and save migrations.
    - 4th party member summon gating, recruit data, and 4-member party cap.
    - Healing Staff Lv 0 healing and healing_magic EXP progression.
  - Updated existing tests: `test/consumableQuickBar.test.ts`, `test/milestone6.test.ts`, `test/research_points.test.ts`, `test/craftingStationRecipeFilter.test.ts`, `test/craftingInventoryRouting.test.ts`.
  - Browser verification: `scripts/verify_tutorial_flow_browser.mjs` executed cleanly from Step 1 through Step 13, verifying crate delivery and 4th recruit summon with minimal output.
  - Full suite: `npm test -- --quiet` passes all test suites.
  - Production build: `npm run build` completes cleanly with zero errors.

**Resolved and shipped: Follow-up — Tutorial Step Integrity & Stockpile-First Bag-Second Crafting Deduction Rule.**
- **1. Tutorial Steps Integrity Confirmed**:
  - The step definitions in code (`src/systems/TutorialSystem.ts`) and browser script (`scripts/verify_tutorial_flow_browser.mjs`) were never modified away from the original design:
    Steps 1–9 (`guild_roster`, `movement`, `first_expedition`, `basic_combat`, `safe_gathering`, `return_outpost`, `research_station`, `construct_station`, `forge_upgrade`), Step 10 (`alchemy_station`), Step 11 (`alchemy_crafting`), Step 12 (`knowledge_base`), Step 13 (`summon_fourth_member`).
  - Raw code step definitions and real browser script console outputs verified and pasted directly without retyping.
- **2. Crafting Deduction Order Pinned Down (Stockpile First, Bag Second)**:
  - In `CraftingSystem.applyCraft()`: Ingredients are deducted from the **stockpile first** (`Math.min(stockpileCount, needed)`), and only remaining needed quantities are deducted from the **crafting member's own bag second** (`crafter.removeItem(item, fromCarried)`).
  - Other party members' bags are never checked and never touched.
  - Applies to every crafting station through the shared `CraftingSystem` (`applyCraft` and `canAfford`), with UI modals in `HUD.ts` (Blacksmithing, Armorsmithing, Bowyer, Cooking, Alchemy) checking `CraftingSystem.canAfford(recipe, player)` and displaying combined counts.
- **3. Verification Evidence**:
  - Added Test 8 to `test/tutorialExpansion.test.ts` (8/8 tests passed):
    - Split ingredient test: 1 bone meal in stockpile, 1 in crafter bag, 10 in ally bag. After craft, stockpile is 0, crafter bag is 0, ally bag is untouched at 10. Totals match recipe exactly with no double counting.
    - Stockpile-first priority test: 10 wood in stockpile, 5 in crafter bag. 2 consumed from stockpile, crafter bag completely untouched (still 5).
    - Partial split test: 1 ore in stockpile, 5 in crafter bag. Recipe uses 4: stockpile is 0 (1 used), crafter bag is 2 (3 used). Total used is 4.
    - Cross-bag barrier test: crafter lacks items, ally has plenty. Craft fails and no items are consumed.
  - Production Build: `npm run build` compiled cleanly with 0 TypeScript/vite errors.
**Resolved and shipped: Urgent Bugfix — Name Fields Trigger Hotkeys Instead of Typing.**
- **1. Root Cause**:
  - Phaser's `KeyboardPlugin.addKey` defaults `enableCapture` to `true`, registering keys into `KeyboardManager.captures` which called `preventDefault()` on native browser keydown events for all game hotkeys (`W, A, S, D, SPACE, B, H, G, R, C, X, Z, 1-4, etc.`). This prevented bound letters from typing into `<input>` fields.
  - In addition, keydown listeners on `window` and Phaser scene polling lacked a unified text field guard, so typing letters triggered game actions (Build Mode toggle, Gathering Mode toggle, quick-slot consumption, bandages, and party selections).
- **2. One Shared Guard (`src/utils/inputGuard.ts`)**:
  - Added `isTypingInTextField(e?: Event | KeyboardEvent | null): boolean` that inspects `e.target` and `document.activeElement` for `input`, `textarea`, `select`, or `[contenteditable]`.
  - Added `initKeyboardGuards(Phaser)` which centralizes interception by patching Phaser's prototypes:
    - `KeyboardPlugin.prototype.isActive`: Returns `false` while typing, suppressing key queue processing and scene key event emissions across all scenes.
    - `KeyboardManager.prototype.startListeners`: Returns early from `onKeyDown`/`onKeyUp` while typing, suppressing event queuing and preventing `event.preventDefault()`.
    - `Key.prototype.onDown`: Bails early if typing.
  - Added the shared guard at the entry point of the global HUD keydown listener in `src/ui/HUD.ts` and before keyboard polling in `MainScene.ts` and `OutpostScene.ts`.
- **3. Phaser Key Capture & Focus Lifecycle**:
  - Implemented `disableGameKeyboard()` and `enableGameKeyboard()`:
    - Disables `game.input.keyboard.enabled` and sets `preventDefault = false` / `disableGlobalCapture()`, plus `scene.input.keyboard.resetKeys()`.
    - Hooks `focusin` (capture phase) on `window` to disable Phaser keyboard input and captures immediately when any text field is focused.
    - Hooks `focusout` (capture phase) to restore Phaser keyboard input and captures once focus leaves all text fields.
    - Modal open/close hooks in `HUD.ts` (`openNewGameModal`, `closeNewGameModal`, `openRecruitModal`, `closeRecruitModal`, `openSummonFourthModal`, `closeSummonFourthModal`) invoke `disableGameKeyboard()` / `enableGameKeyboard()`, ensuring protection works in both scenes and when the new-game modal opens before scenes are fully active.
- **4. Enter & Escape Handling (Modal Confirmation & Cancel)**:
  - Document capture-phase keydown handler intercepts `Enter` and `Escape` when `isTypingInTextField` is true:
    - `Enter`: Confirms the modal (`confirm-new-game-btn`, `confirm-summon-recruit-btn`, `confirm-summon-fourth-btn`, or generic modal confirm button).
    - `Escape`: Cancels or closes the modal (`close-new-game-btn`, `close-summon-recruit-btn`, `close-summon-fourth-btn`, or generic modal close button).
    - Calls `e.preventDefault()` and `e.stopPropagation()` so neither key leaks to the game.
- **5. HTML Name Input Maxlength**:
  - Updated `maxlength` from 16 to 32 on the three name fields in `index.html` (`new-game-hero-name`, `recruit-name-input`, `fourth-name-input`) so full test strings like `BFHJKNOPRTWASD1234` type without browser truncation.
- **6. Verification Evidence**:
  - Browser E2E (`test/verify_name_fields_hotkey_guard.mjs`):
    - All 3 name fields focused and typed `BFHJKNOPRTWASD1234`; field values assert exactly to the test string.
    - Verified 0 game actions triggered (no build mode, no gathering mode, no quick-slot use, no party selection, no panel toggle).
    - Verified Escape closes modals cleanly without reaching the game.
    - Verified Enter confirms modals without reaching the game.
    - Verified after blur, hotkeys are fully restored (e.g. `B` toggles Build Mode on and off).
  - Test suites:
    - `test/keyBindingAudit.test.ts`: Passed (4/4 tests).
    - `test/playtestRound1.test.ts`: Passed (10/10 tests).
  - Production build: `npm run build` succeeds cleanly.

---

### Milestone 59 (2026-10-01) - Bugfix: Party Pass-Through & Input Guard Headless Compatibility

**Resolved and shipped: Party Pass-Through (Allies Never Block Like Walls in Transit) & Name-Field Hardening.**
- **1. Pathfinder Ally-Free Routing**:
  - Completely removed ally point costs (`setAdditionalPointCost(x, y, 4)` abandoned). Pathfinding strictly ignores allies in both `findPath` and `find2x2Path`.
  - In open rooms, member A pathfinding straight through ally B's tile generates the exact same straight line and step length as an empty grid with zero detours or sidestepping.
  - Engaging an enemy standing directly behind an ally generates a direct, unbent path straight through the ally.
- **2. Entity Movement & Anti-Stacking Rules**:
  - In transit (`path.length > 1`), friendly party members pass through each other smoothly with zero yields and zero 400ms timeouts.
  - At final destination (`path.length === 1`), anti-stacking is strictly preserved:
    - If an ally is stationary on the destination tile, the unit concludes its arrival on the current tile so two units never occupy the same resting tile.
    - If an ally is vacating towards a different destination, the unit advances in lockstep without stalling.
  - 2x2 formations stream through 1-tile bottlenecks via 1x1 compression fallback and reform at destination with zero stacked units.
  - Living enemies remain hard, impassable obstacles under all conditions; Swarm-Trap invariant is strictly preserved.
- **3. Bundled Name-Field & Hotkey Guard Fixes**:
  - Restored `maxlength="16"` and `(1–16 chars)` on all three name inputs in `index.html` (`#new-game-hero-name`, `#recruit-name-input`, `#fourth-name-input`).
  - Added explicit `input?.blur()` on modal close in `src/ui/HUD.ts` (`closeNewGameModal`, `closeRecruitModal`, `closeSummonFourthModal`).
  - Browser verification test (`test/verify_name_fields_hotkey_guard.mjs`) tests 16-character string (`BFHJKNOPRTWASD12`), modal Escape cancellation, input blurring, and verifies pressing `B` after Escape opens Build Mode.
  - Protected `src/utils/inputGuard.ts` with checks (`typeof window !== 'undefined'`, `typeof document !== 'undefined' && typeof document.addEventListener === 'function'`) preventing headless Node test runners from throwing `TypeError: document.addEventListener is not a function`.
  - **Handoff Note for Future Maintainers**: `src/utils/inputGuard.ts` monkey-patches Phaser prototypes (`KeyboardPlugin.prototype.isActive`, `KeyboardManager.prototype.startListeners`, and `Key.prototype.onDown`). When upgrading Phaser in `package.json`, re-audit these prototype monkey-patches to ensure compatibility with updated Phaser internal input pipeline APIs.
- **4. Test Suite & Build Verification**:
  - All 102 test suites passing (100% green, 0 failures) via `npm test -- --quiet`.
  - Production bundle verified with `npm run build`.

---

### Milestone: Four Schools (Water, Earth, Nature, Wind) (2026-10-03)

**Resolved and shipped: Four Combat Magic Schools, Staves, Elementals Enabled, and Proficiencies.**
- **1. Water Magic (`water_magic` & `water_staff`)**:
  - Single-target DPS: 7 damage / 1400 ms = 5.00 DPS, 20 EN cost (14.29 EN/s).
  - Primary: 20% chance to inflict Slow (-50% move speed for 3s).
  - Secondary (Tidal Heal): Restores 2 HP on hit to the most injured living ally within 4-tile spell range (prioritizing Critical HP first).
- **2. Earth Magic (`earth_magic` & `earth_staff`)**:
  - Single-target DPS: 10 damage / 1800 ms = 5.56 DPS, 22 EN cost (12.22 EN/s).
  - Primary: 20% chance to Stun (2s duration on player cast; 1s duration override on elemental attack).
  - Secondary (Stoneskin): Applies -10% damage taken (`damageTakenMultiplier: 0.90`) for 4s to all living party members; refreshed on cast, not stacked.
- **3. Nature Magic (`nature_magic` & `nature_staff`)**:
  - Single-target DPS: 7 damage / 1400 ms = 5.00 DPS, 20 EN cost (14.29 EN/s).
  - Primary: 30% chance to inflict timed Poison (6s duration, 3 ticks of 2 damage = 6 total damage).
  - Secondary (Regrowth): Applies 1 HP/s HoT for 4s to the most injured ally. Enforces exactly one active Regrowth per caster (applying to a new ally removes the caster's previous Regrowth).
  - Persistent Poison Guard: Applying timed Nature poison never overwrites or downgrades existing persistent poison (e.g. from Spiders or Venom Charm).
- **4. Wind Magic (`wind_magic` & `wind_staff`)**:
  - Single-target DPS: 5 damage / 1000 ms = 5.00 DPS, 14 EN cost (14.00 EN/s).
  - Primary / Secondary (Line Pierce): Deals full 5 damage to primary target plus up to 2 enemies behind it within a 1-tile corridor, up to 3 tiles past primary target (`proj > 0`, `proj <= 3 tiles + 4`, `perp <= 1 tile`). Max 3 targets hit total. No status effect.
- **5. Crafting & Salvage**:
  - Added Enchanting recipes for `water_staff`, `earth_staff`, `nature_staff`, `wind_staff` at the Magical Weapon Station (120 EXP, Lv 0 Enchanting requirement).
  - Salvage refund rates (50% materials refund & 60 Enchanting EXP) verified across all 4 staves.
- **6. Elementals Enabled & Drops**:
  - All 10 elementals enabled in `data/craftingConfig.json`.
  - Elemental attack status effects: Earth (1s stun), Nature (6s timed poison), Ice (frostbite), Water (slow), Holy (blind), Fire (burn), Lightning (shock), Dark (curse), Arcane/Wind (plain damage).
- **7. Backward-Compatible Save Loading**:
  - `water_magic`, `earth_magic`, `nature_magic`, `wind_magic` initialized in `ProgressionSystem.initDefaultProficiencies()`.
  - Old save snapshots missing the four proficiencies load safely at Lv 0 with 0 EXP.
- **8. Verification & Test Suite**:
  - Dedicated test suite `test/milestone_four_schools.test.ts` (10/10 passed).
  - Updated legacy suite thresholds in `test/milestone47.test.ts`, `test/milestone57.test.ts`, and `test/milestone_magical_crafting.test.ts` for 10-school configuration.
  - Production build: `npm run build` succeeds cleanly.
  - Full test suite: `npm test -- --quiet` (105/105 suites passed, 100% green).

---

### Milestone: The Infernal Caldera (Band 3) (2026-10-04)

**Resolved and shipped: Band 3 Region Roster, Magma Tyrant Milestone Boss, Drop Table Rebalancing, and Status Effects.**
- **1. Band 3 Caldera Roster & Pool Tuning**:
  - Implemented 4 custom caldera enemies in `data/enemies.json`:
    - `cinder_hound` (Common, 32 HP, 7 Melee Dmg, 900ms Interval, 15% Burn proc, drops `monster_meat`, `bone`, corpse skinning `wolf_pelt`, butchering `wolf_meat`).
    - `magma_brute` (Common, 65 HP, 14 Melee Dmg, 1700ms Interval, 15% Stun proc [1s duration], drops `ore`, `bone`).
    - `ash_wraith` (Common, 28 HP, 9 Melee Dmg, 1250ms Interval, 4-tile range, 20% Curse proc [-25% outgoing damage for 5s, no DoT], drops `ectoplasm`, `bone`).
    - `obsidian_sentry` (Common, 75 HP, 5 Melee Dmg, 1600ms Interval, drops `ore`, `clay`).
  - Strict 70/30 Core vs Carry-over split in `data/dungeonConfig.json`: Core enemies (Hound 25, Brute 18, Wraith 15, Sentry 12 = 70%), Carry-over (Undead 15, Spider 15 = 30%).
  - Removed Goblin Archer and Skeleton Archer from Band 3 to prevent bowstring dilution.
  - Zero gemstone drops from all 4 common enemies (elemental gemstones exclusively drop from elemental enemies and the Magma Tyrant).
- **2. Magma Tyrant (Band 3 Milestone Boss, F10)**:
  - Base Stats: 1200 HP, 600 Critical HP (two sequential pools = 1800 total effective health), 30 Melee Damage, 1400ms attack interval, 25 Research Points.
  - Mechanics: Cleave splash (50% damage to adjacent melee targets), Burn proc (35% chance to inflict 4s Burn at 4 DPS / 4 dmg per tick), Enrage phase at <= 50% HP (attack interval reduced to 950ms, move speed increased to 105).
  - Explicitly NO Stun on Magma Tyrant; Stun remains unique to Magma Brute (1s) and Abyssal Colossus (Milestone 34 shockwave).
  - Guaranteed F10 spawn in dedicated boss chamber across 100% of seeds; zero bleed into F5 or F15.
- **3. Director-Approved Drop Table Execution**:
  - `void_plate`: 1 at 50% chance.
  - `void_essence`: 1 at 50% chance.
  - Gemstone: Guaranteed 1 elemental gemstone per kill (50% Fire Gemstone, 50% Lightning Gemstone).
  - `void_core`: 10% chase drop.
  - Verified across 1,000 kills simulation and live drops in `CombatSystem.ts:2966-2991`.
- **4. Procedural Avatars & Bestiary**:
  - Registered unique procedural pixel art canvases in `src/utils/TextureGenerator.ts`: `enemy-cinder-hound`, `enemy-magma-brute`, `enemy-ash-wraith`, `enemy-obsidian-sentry`, `enemy-magma-tyrant`.
  - Added full Bestiary entries in `src/ui/HUD.ts` with research milestones, item drop tags, and lore.
- **5. Status Effect Hardening**:
  - All on-hit status procs strictly reference canonical definitions from `data/statusEffects.json`:
    - Burn: 4000ms duration, 1000ms tick interval, 4 damage per tick (4 DPS, 16 damage total).
    - Stun: Exclusive to `magma_brute` (1000ms duration override on canonical stun).
    - Curse: Standard 5000ms duration, 5000ms tick interval, 0 damage per tick, -25% outgoing damage reduction (`damageReductionPercent: 0.25`), no DoT.
- **6. Verification & Test Evidence**:
  - Dedicated verification test suite `test/milestone_infernal_caldera.test.ts` passed (all 4 sections: Bands 1 & 2 unchanged, boss routing F5/F10, gemstone exclusion, 1,000 kills drop rates).
  - Updated legacy assertion routing in `test/milestone34.test.ts` and `test/milestone_second_boss.test.ts` passed 100%.
  - Production build: `npm run build` succeeds cleanly.

---

### Bugfix: Guild-Wide Gear Ownership & Paperdoll/Stash Unification (2026-10-04)

**Resolved and shipped: Gear belongs to the guild, not the crafter. Equipment crafted or found by any party member can be equipped by any party member.**
- **1. Root Cause Diagnosis**:
  - `HUD.handleSlotDrop` checked ownership exclusively against `targetMember.getItemCount(payload.itemId)` and `gameState.getItemCount(payload.itemId)`. Because crafted gear lands in the crafter's personal bag (`crafter.addItem`), another party member attempting to equip it was blocked with "Cannot equip <Item> — you do not own this equipment, craft it first."
  - Furthermore, `GearItemInstance` crafting IDs were not resolved through `getBaseItemId` when checking target bag / stockpile.
- **2. Shared Ownership & Source Resolution Helper (`src/utils/gearResolver.ts`)**:
  - Implemented `resolvePartyGearSource` and `getPartyGearOwnership`.
  - Priority order strictly enforced:
    1. Target's personal bag
    2. Another party member's bag (prefers highest bonus instance across members)
    3. Stockpile (Outpost only)
    4. Equipped on another party member (stripping gear only occurs if no free copy exists anywhere)
  - Exact instance IDs in drag payloads are preserved with 100% fidelity without substitution.
  - Moving equipped gear unequips it from the donor (reverting donor slot to default fist/empty) and triggers toast `"<Item> moved from <Donor> to <Target>."`. Target's prior equipped gear goes to target's personal bag.
- **3. Conservation & Outpost-Only Equipping**:
  - Gear equips are strictly Outpost-only (unchanged from existing rules in `Player.ts` and `HUD.ts`).
  - Total item counts across all bags, stockpile, and equipped slots are strictly conserved (no duplication, no loss).
  - One item cannot be equipped on two characters simultaneously.
- **4. Equipment Stash Display & Filter**:
  - Unified ownership check: Stash uses `getPartyGearOwnership(item.id, party, gameState, isOutpost, currentPlayer)`.
  - Split badge displayed when teammates are wearing copies: `x{total} ({wornCount} worn by {memberName})`.
  - "Owned Only" toggle considers worn items as owned.
- **5. Verification & Test Evidence**:
  - Dedicated verification test suite `test/guild_gear_ownership_equip.test.ts` (8/8 passed).
  - Updated companion equip assertion in `test/duplicate_gear_and_stash_toggle.test.ts` (4/4 passed).
  - Regression suites passed: `test/milestone35.test.ts` (10/10), `test/crafting_mastery_apprentice.test.ts` (7/7), `test/playtestRound1.test.ts` (10/10).
---

### Playtest Round 2: Quick Fixes and Poison Resistance (2026-10-04)

**Resolved and shipped: Playtest Round 2 quick fixes across gear inventory management, spider poison tuning, healing staff autocast threshold, early dungeon wood gathering density, and the Poison Resistance hidden passive proficiency.**

- **1. Gear Bag Store & Drop Confirmation**:
  - **Store Button at Outpost**: Added a "Store" button on every gear entry in a bag, rendered strictly when `isOutpost` is true. Invokes `gameState.depositGearItem(player, itemId)` to move the exact instance (preserving crafter bonuses and unique properties) from bag to stockpile.
  - **Store All Gear Button**: Added in the personal bag header at Outpost. Invokes `gameState.depositAllUnequippedGear(player)` moving all unequipped weapons and armor from the player's bag to the stockpile, leaving equipped gear strictly untouched.
  - **Drop Gear Confirmation Modal**: Added `#drop-confirm-modal` modal markup and controller in `HUD.ts`. Dropping any gear item anywhere prompts: *"Drop {ItemName}? It will be destroyed. This can't be undone."* with Confirm (destroys) and Cancel (preserves item). Consumables and materials continue to drop directly.
  - **Conservation**: Bag count −1 and stockpile +1, zero loss or corruption of instances. Refused outside Outpost.
- **2. Spider Poison Proc Reduction**:
  - In `data/enemies.json`, updated `spider.poisonChance` from `0.35` to `0.10` (10% proc chance).
  - Maintained canonical persistent poison behavior (lasts until cured by Antidote, Cleanse, or Downed state).
- **3. Healing Staff Autocast Threshold**:
  - Added `healThresholdPercent: 0.70` to `WeaponDef` interface in `src/types/game.ts` and populated `data/weapons.json` (`healing_magic` and `healing_staff`).
  - In `CombatSystem.ts` (`checkAndAutocastHealingMagic`), healer scans living non-downed allies within range and only triggers when combined HP ratio (`(hp + criticalHp) / (maxHp + maxCriticalHp)`) is `<= 0.70`.
  - Targets the ally with the lowest combined HP ratio below threshold. If no ally is `<= 70%`, method returns `false`, smoothly falling through to normal staff melee attacks.
- **4. Early Dungeon Wood Gathering Density**:
  - In `src/utils/DungeonGenerator.ts`, weighted resource node selection on Floors 1–5 to 50% trees (`['woodcutting_tree', 'foraging_bush', 'woodcutting_tree', 'mining_rock']`).
  - Yields ~1.46× (~1.5×) wood yield on F1–5 while preserving F6+ node generation and maintaining the relative lower node count on F5 (boss floor).
- **5. Poison Resistance Hidden Skill**:
  - Registered `'poison_resistance'` in `HIDDEN_SKILL_IDS` in `ProgressionSystem.ts` and in `data/hiddenSkills.json`.
  - Grants +5 EXP per poison damage tick on the standard proficiency curve. Discovered on first tick; loads at Lv 0 for old saves.
  - Tiers:
    - Lv 1: 5% chance to cure poison on each tick.
    - Lv 25: 25% chance to resist poison application, 5% cure per tick.
    - Lv 50: 50% chance to resist poison application, 50% cure per tick.
    - Lv 100: Complete immunity to poison.
  - Floating combat text: `"RESISTED"` / `"CURED"` in poison green (`#16a34a`) and combat log entries. Automatically listed in Knowledge Base upon discovery.
- **6. Verification & Test Evidence**:
  - Dedicated verification test suite: `test/playtest_round2_fixes.test.ts` (all 5 items passed 100%).
  - Full test suite run: `npm test -- --quiet` passed (108/108 suites green, including deterministic pass on `milestone20.test.ts`).
  - Production build: `npm run build` succeeds cleanly.
---

### Milestone: Environments Every 5 Floors, Area Boss Gates and Boss Tuning (2026-10-06)

**Resolved and shipped: 5-floor biome cadence, milestone area boss gating, new Bone Warden boss, Abyssal Colossus tuning, and elemental gemstone drops.**

- **1. Region Layout Cadence (5 Floors per Biome)**:
  - F1–5: Ancient Crypts (`ancient_crypts`) ending in F5 milestone boss chamber.
  - F6–10: Abyssal Depths (`abyssal_depths`) ending in F10 milestone boss chamber.
  - F11–15: Infernal Caldera (`infernal_caldera`) ending in F15 milestone boss chamber.
  - F16–20+: Glacial Caverns (`glacial_caverns`) ending in F20 milestone boss chamber.
  - Maintained region-held Elite and Epic depth scaling via `depthScalingOffset` (Crypts: 0, Abyss: 0, Caldera: 5, Glacial: 10) so Elite/Epic odds do not artificially spike due to deeper floor numbers.
- **2. Boss Tuning & New Crypts Boss (Bone Warden)**:
  - Added `bone_warden` (Crypts Boss on F5): HP 240, shieldHp 120, meleeDamage 19, 25% cleave splash, enrage at 50% HP, no stun. Guaranteed drops: 3 bone, 2 ore, 1 Holy or Dark Gemstone (50/50), +20 RP. Procedural avatar and bestiary entry wired.
  - Tuned `abyssal_colossus` (Abyss Boss on F10): Reduced melee damage from 36 to 28; reduced stun chance from 30% to 15% (hits primary target only, not cleave targets). Guaranteed drops: 1 Arcane, Water, or Earth Gemstone (1/3 each), +20 RP.
  - Tuned `glacial_sovereign` (Glacial Boss on F20): Guaranteed drops: 1 Ice or Wind Gemstone (50/50), +20 RP.
- **3. Area Boss Gates & Old Save Migration**:
  - Teleporter Crystal "Continue Descent" is locked on milestone floors (F5, F10, F15, F20) until that area's boss has been killed at least once (`defeatedAreaBosses: Set<string>`) or killed in the current run (`bossesDefeatedThisRun: Set<string>`).
  - "Return to Outpost" remains always enabled.
  - Attempting to continue descent while locked triggers warning toast and modal lock preview: `🔒 Way Down Sealed (Defeat [Boss Name])`.
  - Backward compatibility: old saves automatically unlock gates if `max(lifetimeDungeonFloorCount, dungeonFloorCount) > gateFloor`, logging migration to console.
- **4. Director Rules & Biome Integrity**:
  - **No random bosses in Ancient Crypts (F1–4)**; Bone Warden appears strictly on F5.
  - **No random bosses while tutorial is incomplete** in any region.
  - Elemental home bands mapped strictly by `currentRegion.id` (Crypts=1, Abyss=2, Caldera=3, Glacial=4), completely eliminating floor-number fallbacks.
  - Early-wood bonus tied to `ancient_crypts` region ID.
- **5. Verification & Test Evidence**:
  - Dedicated verification test suite: `test/milestone_environments_every_5_floors.test.ts` (all 7/7 tests passed).
  - Verified supply script: `scripts/recompute_band3_supply.ts` at F11–15 matches baseline Caldera rates.
  - Full test suite run: `npm test -- --quiet` passed (109/109 suites green).
  - Production build: `npm run build` succeeds cleanly.

### Milestone: Abyssal Depths Expansion (F6–10): New Core Enemies (2026-10-06)

**Resolved and shipped: Expanded Abyssal Depths core enemy roster with three new enemies (Deep Crawler, Abyssal Lurker, Void Thrall), wired status procs (Bleed, Blind, Slow), tuned pool weights, procedural avatars, bestiary entries, and verified Band 2 supply rates.**

- **1. Three New Abyss Core Enemies**:
  - `deep_crawler` (Fast Melee Fodder): 28 HP (14 crit HP), 6 melee damage, 950 ms interval, 105 move speed, 6 aggro radius, 15% Bleed proc (`bleedChance: 0.15`). Drops: bone (wt 2), steel_scrap (wt 1), spider_venom (wt 2, rare); skinning: 1 spider_silk.
  - `abyssal_lurker` (Ranged Back-liner): 22 HP (11 crit HP), 5 damage, 1100 ms interval, 85 move speed, 7 aggro radius, 4-tile attack range (`attackRangeTiles: 4`), 15% Blind proc (`blindChance: 0.15`). Drops: bone (wt 2), ectoplasm (wt 2, rare).
  - `void_thrall` (Slow Tanky Front-liner): 48 HP (24 crit HP), 7 melee damage, 1600 ms interval, 60 move speed, 5 aggro radius, 20% Slow proc (`slowChance: 0.20`). Drops: steel_scrap (wt 2), bone (wt 2).
- **2. Status Effect Procs Wired**:
  - Extended `EnemyDef` in `src/types/game.ts` with `bleedChance?: number; slowChance?: number; blindChance?: number;`.
  - Wired on-hit application in `src/systems/CombatSystem.ts` (alongside existing Burn and Curse blocks) using canonical status definitions from `data/statusEffects.json`:
    - Bleed: 6000ms duration, 3 dmg/s DoT (18 total dmg), floating `'BLEEDING!'` text.
    - Slow: 3000ms duration, 50% movement speed penalty, floating `'SLOWED!'` text.
    - Blind: 4000ms duration, 35% accuracy/hit penalty, floating `'BLINDED!'` text.
- **3. Abyssal Depths Pool Configuration**:
  - Maintained 70/30 Core/Carry-Over split in `data/dungeonConfig.json`.
  - Core (70 weight total): `spider` (20), `deep_crawler` (16), `abyssal_lurker` (14), `void_thrall` (10), `undead` (10).
  - Carry-Over (30 weight total): `skeleton` (10), `goblin_archer` (10), `wolf` (10).
  - Elite (`orc_warrior`, 12%–15.2% depth scaling) and Elemental spawns (50% per floor) unchanged.
- **4. Procedural Avatars & Knowledge Base**:
  - Added procedural avatars in `src/utils/TextureGenerator.ts`: `deep_crawler-avatar` (multi-segmented violet carapace with glowing cyan cluster eyes), `abyssal_lurker-avatar` (spectral void shroud with radiant violet eye aperture), and `void_thrall-avatar` (dark-iron armored brute with glowing void runes and cold blue slitted eyes).
  - Added bestiary descriptions to `data/enemies.json` for automatic discovery and rendering in the Knowledge Base modal.
- **5. Supply Verification (F6–10)**:
  - `spider_silk`: 3.556 -> 3.204 / floor (-9.9%, well within the 15% threshold).
  - `steel_scrap`: +18.6% boost (0.752 -> 0.892 / floor), speeding up 10 Steel weapon/shield recipes from 2.7 to 2.2 floors/craft.
  - `bone`: +35.3% boost (1.008 -> 1.364 / floor), speeding up Composite Bow from 2.0 to 1.5 floors/craft.
  - `ectoplasm`: +15.3% boost (0.444 -> 0.512 / floor) with Lurker drops.
  - `spider_venom`: -37.5% (1.504 -> 0.940 / floor), Venom Charm crafts at 2.1 flr (well under 4.0 flr threshold).
### Class Program, Step 1: Skill Engine & Data-Driven Effects (2026-10-07)

**Resolved and shipped: Built the generic, data-driven skill effect engine (`SkillSystem`), companion AI skill selector (`selectSkillForCompanion`), progression requirement evaluator extensions (`triggerCount`, `oneOf`, `anyOf`), Ember Adept pilot kit, and verified behavioural equivalence across existing combat companion kits.**

- **1. Skill Engine Architecture (`SkillSystem.ts`)**:
  - Implemented generic execution engine handling primitive effects (`damage`, `applyStatus`, `heal`, `healOverTime`, `shield`, `buff`/`debuff`, `cleanse`, `taunt`, `resource`, `reactive`).
  - Added support for area shapes (`cleave` and `radius`), conditional modifiers (`lowHealthBonus`, `requiresTargetStatus`), spell overcharge interaction, and mood multipliers.
  - Excluded physical knockback per owner instruction.
  - Replaced hardcoded skill ID branches in companion AI (`checkAndAutocastAllyHeal`, `checkAndAutocastSelfBuffs`, gap-closer approach, and in-range rotation) with metadata-driven evaluation (`ai.role`, `ai.priority`, `ai.condition`).
- **2. Evaluator Extensions (`ProgressionSystem.ts`)**:
  - Implemented `triggerCount`, `oneOf`, and `anyOf` with nested recursive evaluation in `evaluateRequirement()`.
  - Added tracking and helpers: `recordTrigger()`, `getTriggerCount()`, `triggerCounts` map.
- **3. Pilot Kit: Ember Adept (`data/skills.json`)**:
  - Defined full 5-skill kit via pure data: `scorch` (1.1x dmg, 60% burn), `firebolt` (1.6x dmg, 85% burn), `flame_wave` (1.4x cleave dmg, 70% burn), `ignite` (1.8x dmg, 100% burn 6s), `firestorm` (2.2x 3-tile radial aoe, 90% burn).
  - Validated skill economy so basic cast efficiency is respected.
- **4. Verification & Test Evidence**:
  - Dedicated unit tests: `test/skill_primitives.test.ts` (primitives + Ember Adept data execution), `test/evaluator_extensions.test.ts` (triggerCount, oneOf, anyOf), `test/skill_migration_golden_master.test.ts` (golden master damage & 14-kit companion AI equivalence).
  - Full test suite: `npm test -- --quiet` passed all 113/113 suites cleanly.
  - Production build: `npm run build` succeeds cleanly with zero TypeScript errors.

### Class Program, Step 1 Follow-Up: Skill Engine Fixes & AI Equivalence (2026-10-07)

**Resolved and shipped: Applied 4 code and data fixes to the Skill Engine, verified AI selector range/AoE/HoT logic, added explicit AI metadata to all 10 legacy fallback skills, retuned Scorch burn chance to 0.40, renamed Abyss proc check test block, and verified full 114-suite test pass.**

- **1. Rotation enemiesInRadius AoE Filter (`SkillSystem.ts`)**:
  - Implemented living-enemy count check within skill area radius around target using Chebyshev distance.
  - AoE rotation skills (e.g. Firestorm, Flame Wave) now skip if living count < `condition.enemiesInRadius`.
- **2. Rotation Range Filter (`SkillSystem.ts`)**:
  - Companions in rotation now skip skills whose `rangeTiles` < `distanceTiles`. Prevents close-range skills (e.g. Flame Wave at range 2) from starving ranged fillers (e.g. Scorch at range 4).
- **3. HoT 70% Combined-HP Rule (`SkillSystem.ts`)**:
  - Gated HoT auto-selection (`regenerate` / `healOverTime`) behind `allyHpBelow ?? 0.70` combined HP threshold matching direct heals.
### Class Program, Step 1 Follow-Up 2: Restored Weapon Skill Combat Parity, AI Equivalence & Stacking Amplification (2026-10-07)

**Resolved and shipped: Restored Power Strike & Thrust damage multipliers, added shared post-hit helper (`executeWeaponSkillAttack`) ensuring complete parity with legacy combat (accuracy roll, on-hit procs, aggro, EXP), removed `selfHpBelow` from `guard_up` and `unbreakable` (triggering on threat at 100% HP), built exhaustive 14-kit exact-ID equivalence test suite, added additive damage amplification stacking test, and created committed `scripts/skill_efficiency.ts`.**

- **1. Weapon Skill Multipliers & Post-Hit Parity (`skills.json`, `CombatSystem.ts`, `SkillSystem.ts`)**:
  - Restored `power_strike` multiplier to 2.0 and `thrust` to 1.5.
  - Implemented shared `executeWeaponSkillAttack()` helper called by both legacy branch and `SkillSystem.execute` for `scaling: "weapon"`. Handles accuracy roll with `accuracyBonus`, dual-wield penalty, blind penalty, floating 'MISS' text, target aggro (`isAggroed`), floating damage numbers, target defeat, weapon on-hit procs (`bleed`, `burn`, `stun`), dual-wield EXP, and armor-wear EXP.
  - Verified `scaling: "spell"` matches legacy spell behavior (e.g. `arcane_bolt`): guaranteed hit, no accuracy roll, no weapon on-hit procs.
- **2. Guard Up & Unbreakable Threat Trigger (`skills.json`, `SkillSystem.ts`)**:
  - Removed `condition.selfHpBelow` from `guard_up` and `unbreakable` in `skills.json` so they cast whenever there is active threat, off cooldown, and affordable, regardless of HP.
  - Retained `selfHpBelow` engine condition support in `SkillSystem.selectSkillForCompanion` for future kits.
- **3. Golden Master Literal Numeric & 14-Kit AI Equivalence Tests (`test/skill_migration_golden_master.test.ts`)**:
  - Exact literal numeric comparisons: `power_strike` deals exactly 20 (2.0 × base 10), `thrust` deals exactly 15 (1.5 × base 10), +30% accuracy edge-case hit at roll 0.75, 0 damage on miss at roll 0.95, and forced bleed proc.
  - Exact companion skill ID assertions across all 14 companion kits and 5 scenarios (out of range, in range, low-HP ally, harmful status ally, downed ally) plus defensive threat triggers.
- **4. Additive Damage Amplification Stacking (`test/skill_migration_golden_master.test.ts`)**:
  - Verified Expose (+25%) and Arcane Vulnerability (+15%) stack additively to exactly ×1.40 (100 base damage -> 140 damage dealt).
- **5. Standalone Skill Efficiency Script (`scripts/skill_efficiency.ts`)**:
  - Committed standalone script calculating dynamic efficiency table directly from `data/skills.json` and `data/statusEffects.json`.
- **6. Tests & Build Verification**:
  - Production build: `npm run build` succeeds cleanly.
  - Test suite: `npm test -- --quiet` passes all 114/114 test suites cleanly.

### Class Program, Step 1: Director Decisions & Behavioural Changes

The following three intentional behavioural changes were reviewed and accepted by the Director:

1. **Skill Selection Order (Data Priority vs. Loadout Order)**:
   - **Legacy behaviour**: The legacy loop cast the first eligible skill in equipped loadout order (`0ea77ea` L1380).
   - **New behaviour**: The new AI selector casts the highest `ai.priority` among eligible skills. For example, a Swordsman at full energy opens with `cross_cut` (priority 65) rather than `blade_strike` (priority 55).
   - **Rationale**: Required for data-driven priority selection, AoE filtering, openers, finishers, and execute conditions to function correctly.
   - **Handoff mapping**: Column relabelled as *"new priority selection (intentional change from loadout order)"*.

2. **Kill Shot Execution Gate**:
   - **Legacy behaviour**: Scout cast Kill Shot whenever off cooldown, with 2× execute multiplier applying if target HP was < 40%.
   - **New behaviour**: Gated behind `condition.enemyHpBelow: 0.4`, holding cast until execute threshold to maximize damage efficiency per energy spent.

3. **Gap-Closer Default Range Standard**:
   - **New behaviour**: Melee gap-closer range default standardized to 5 → 1 (`iaido_quickdraw`), ensuring melee gap-closers require closing to melee engagement distance.

### Class Program, Step 1 Carry-Over Fix: Generic Fallback & Hit-Gated Proficiency EXP (2026-10-07)

**Resolved and shipped: Closed the single carry-over fix from the Skill Engine milestone sign-off at `32bf2d5`. Wired `castSkill` generic fallback to `executeWeaponSkillAttack`, gated Shield Bash stun to hits only, restored Blessed Weapons +5 and `NORMAL PUNCH!` floating text, and made weapon proficiency EXP strictly hit-gated (+2 on hit, 0 on miss) while preserving EXP for spell and non-damage skills.**

- **1. Generic Fallback Combat Parity (`CombatSystem.ts`)**:
  - `castSkill`'s generic fallback for effect-less skills (`shield_bash`, `normal_punch`, `crushing_blow`) now computes damage using the effective weapon (`proficiencyId ?? id`) and mood multiplier, applies Blessed Weapons `+5 HOLY!` bonus, and delegates to `executeWeaponSkillAttack()`.
  - Re-established hit rolls, weapon procs, `isAggroed`, and EXP on this branch.
  - Added cosmetic check for `normal_punch` in `executeWeaponSkillAttack` displaying `NORMAL PUNCH! -<dmg>` in `#ea580c`.
- **2. Hit-Gated Shield Bash Stun (`CombatSystem.ts`)**:
  - Shield Bash 2-second Stun is now explicitly gated behind `isHit`: on a miss, 0 damage is dealt and no stun status is applied; on a hit, full damage is dealt and the 2s stun is applied.
- **3. Hit-Gated Weapon EXP with Spell & Utility Preservation (`SkillSystem.ts`, `CombatSystem.ts`)**:
  - Moved weapon proficiency EXP award into `executeWeaponSkillAttack`: exactly `+2` weapon EXP awarded on confirmed hit, `0` EXP awarded on a miss.
  - In `SkillSystem.execute`, skipped the `+2` award only when `effects` contains a `scaling: "weapon"` damage effect (preventing double-awards on hits and granting nothing on misses).
  - All other skills (spells, heals, buffs, shields, etc.) retain their unconditional `+2` proficiency EXP award.
- **4. Verification & Build Evidence**:
  - Targeted test suite: `npx tsx test/skill_engine_fixes.test.ts` passes all 6 tests, including Test 6 covering Shield Bash forced miss (0 dmg, no stun, 0 EXP), Shield Bash forced hit (88 HP, stun applied, exactly +2 EXP), Thrust forced miss (0 dmg, 0 EXP), Thrust forced hit (85 HP, exactly +2 EXP), and Scorch spell at roll 0.99 (guaranteed hit, retains +2 EXP).
  - Production build: `npm run build` succeeds cleanly. Full test suite skipped per milestone instructions.

### Class Program, Wave 1: Tier 0 Weapon Classes (10 Kits, Data-Only) (2026-10-08)

**Resolved and shipped: Built full 5-skill kits as data on the Skill Engine for all 10 Tier 0 weapon classes (Guardian, Squire, Brute, Cutthroat, Marksman, Bludgeoner, Lancer, Skirmisher, Staff Adept, Brawler), added Brute and Cutthroat class entries to `classes.json`, made `bonusDamagePercent` generic across caster active status effects, migrated `crushing_blow` to `effects` with full backward-compatibility and golden row validation, extended `scripts/skill_efficiency.ts` with bleed EV and filler audits, and verified 100% test pass across all 115 test suites.**

- **1. Generic `bonusDamagePercent` Engine Support (`CombatSystem.ts`, `SkillSystem.ts`)**:
  - Replaced ID-specific `runic_infusion` bonus damage lookups with a generic sum across all caster active status effects in player basic attacks, legacy skill damage, and the generic Skill Engine (`SkillSystem.execute`).
  - Preserved gear passive imbuement calculations and Runic Infusion's energy siphon on-hit logic. Verified exact numeric equivalence (golden test: 32.3 damage and +4 EN siphoned).
- **2. New Tier 0 Classes (`classes.json`)**:
  - Added `brute` (Novice, Greatswords 10, hiddenSkillBonuses: `{ resilience: 0.05 }`).
  - Added `cutthroat` (Novice, Daggers 10, hiddenSkillBonuses: `{ evasion: 0.05 }`).
- **3. Full 5-Skill Weapon Kits (`skills.json`)**:
  - **Guardian** (Shields 10): `shield_slam` (1.2×, 20% stun), `brace` (DT 0.75 for 5s), `challenge` (AoE taunt radius 3, 5s), `bulwark` (30 shield to lowest ally for 8s), `last_stand` (DT 0.5 for 6s + 15% self heal at HP < 35%).
  - **Squire** (Longswords 10): `measured_cut` (1.4×), `sunder` (1.2× + Amp 0.10 for 6s), `wide_swing` (1.2× cleave 1.5), `second_wind` (heal self 20% at HP < 50%), `valiant_strike` (2.4× + 8% self heal).
  - **Brute** (Greatswords 10): `heavy_swing` (1.6×), `cleaving_arc` (1.3× cleave 1.5), `skull_crack` (1.4×, 35% stun), `reckless_fury` (Dmg +0.25 for 6s), `earthshaker` (2.4× radius 2, 25% stun).
  - **Cutthroat** (Daggers 10): `quick_stab` (1.3× across 2 hits), `lacerate` (1.0×, 80% bleed), `shadowstep` (teleportBehind range 4 + 1.5×), `dirty_trick` (0.8×, 100% blind), `eviscerate` (1.8×, ×1.5 if target bleeding).
  - **Marksman** (Bows 10): `aimed_shot` (1.4×, range 4), `hobbling_shot` (1.1×, 100% slow), `volley` (1.1× radius 1.5), `steady_aim` (Dmg +0.20 for 8s), `deadeye` (2.6×, ×1.3 execute below 40% HP).
  - **Bludgeoner** (Mace 10): `crushing_blow` (migrated to effects 1.8×, preserving golden row parity), `concuss` (1.2×, 30% stun), `armor_crack` (1.0× + Amp 0.20 for 6s), `bonebreaker` (1.5×, 100% slow), `judgment_hammer` (2.6×, 50% stun).
  - **Lancer** (Spears 10): `jab` (1.4×), `charge` (dash range 4 + 1.4×), `sweep` (1.2× cleave 1.5), `hold_the_line` (DT 0.8 for 8s), `skewer` (2.4× + 100% expose).
  - **Skirmisher** (Throwing 10): `hurl` (1.3×, range 3), `barbed_throw` (1.0×, 60% bleed), `hit_and_run` (Eva 0.30 for 6s), `scatter_throw` (1.0× radius 1.5), `opening_volley` (2.1× across 3 hits, 50% bleed).
  - **Staff Adept** (Staff 10): `staff_strike` (1.4×), `rap_the_knuckles` (1.1× + Weaken 0.20 for 5s), `whirling_staff` (1.0× cleave 1.5, 50% slow), `focused_breath` (energyRestore 25, 0 EN cost), `pressure_point` (1.8×, 40% stun).
  - **Brawler** (Fist 10): `normal_punch` (existing legacy fallback preserved), `jab_cross` (1.4× across 2 hits), `haymaker` (2.0×, 20% stun), `bob_and_weave` (Eva 0.35 for 5s), `consecutive_normal_punches` (2.4× across 6 hits).
- **4. Tests & Economy Validation (`test/class_wave1.test.ts`, `scripts/skill_efficiency.ts`)**:
  - `test/class_wave1.test.ts`: Data schema validation for all 50 skills, Crushing Blow golden row (exact 18 damage, miss 0 damage, hit-gated +2 EXP), and 10-class 60s simulated fight where all 10 companions cast 5/5 distinct skills.
  - `scripts/skill_efficiency.ts`: Evaluated damage per EN including bleed and burn expected value; confirmed 0 filler skills (CD ≤ 3s) exceeded +25% above `blade_strike`.
  - Production build: `npm run build` succeeds cleanly.
  - Test suite: `npm test -- --quiet` passes all 115/115 test suites cleanly.

### Class Program, Wave 3: Utility Classes as Passive Perks (Excavator, Angler, Locksmith) (2026-10-10)

**Resolved and shipped: Implemented Excavator, Angler, and Locksmith as passive perk classes without combat kits, matching the Crafting Mastery architecture. Categorized all three as `"crafting"` in `data/classes.json` to keep them out of combat systems (loadout selection, active class assignment, and combat kill EXP). Generalized `CraftingSystem.getCrafterPerks` and added sibling helper `getGatherPerks`. Wired Excavator's bonus yield to Digging harvests, Angler's bonus yield to Fishing catches, and Locksmith's Steady Hands perk to failed lockpick attempts, while preserving existing hidden skill bonuses and proficiency curves.**

- **1. Data Categorization & Combat System Exclusion (`data/classes.json`, `src/utils/gearResolver.ts`)**:
  - Added `"category": "crafting"` to `excavator`, `angler`, and `locksmith` in `data/classes.json`.
  - Via `isCraftingClass()` in `gearResolver.ts`, all three classes are excluded from the active class loadout dropdown (`HUD.ts`) and cannot be assigned as `player.activeClass` (`Player.ts`).
  - Combat kills grant class EXP only to `killer.activeClass`, keeping utility classes strictly out of combat systems.
  - Preserved Locksmith's existing `hiddenSkillBonuses: { "evasion": 0.05 }`.
- **2. Generalized Perk Helper (`CraftingSystem.ts`)**:
  - Generalized `CraftingSystem.getCrafterPerks(crafterOrProgression, professionId)` to accept `Player`, `ProgressionSystem`, or `{ progression: ProgressionSystem }`.
  - Added mappings in `getMatchingClassId()` for `digging` (`excavator`), `fishing` (`angler`), and `lockpicking` (`locksmith`).
  - Formula: `perk% = min(15, classLevel)`, returning `0` if the class is locked or Lv 0.
  - Formatted `perkDescription`:
    - Excavator Lv 7: `"Excavator Lv 7: +7% bonus yield"`
    - Angler Lv 7: `"Angler Lv 7: +7% bonus yield"`
    - Locksmith Lv 7: `"Locksmith Lv 7: 7% chance to save a lockpick on a failed roll"`
  - Added sibling alias `CraftingSystem.getGatherPerks(member, skillId)`.
- **3. In-Game Harvesting & Lockpicking Perks (`MainScene.ts`, `LockpickingSystem.ts`)**:
  - **Excavator (Digging)**: In `MainScene.harvestGatheringNode()`, when digging a spot, `perk%` chance to roll an extra drop from the loot table (or resource). Each completed dig awards `expGranted` (15) class EXP to the acting character's Excavator class only.
  - **Angler (Fishing)**: In `MainScene.harvestGatheringNode()`, when catching fish, `perk%` chance to yield +1 extra fish/item (`awardedCount += 1`). Each completed catch awards `expGranted` (15) class EXP to the acting character's Angler class only.
  - **Locksmith (Lockpicking)**: In `LockpickingSystem.attemptUnlock()`, `calculateSuccessRate()` is strictly unchanged. On a failed roll, `perk%` chance (Steady Hands) that the lockpick is saved intact (not consumed). Each successful pick awards `SUCCESS_EXP` (35) class EXP to the acting character's Locksmith class only.
- **4. UI & Modal Display (`HUD.ts`)**:
  - Party Overview Modal (`renderPartyOverviewModal`): Displays active perk description in each revealed proficiency row (e.g. `Lv 10 (0/90) — Excavator Lv 10: +10% bonus yield`).
  - Inventory Locked Box Card: Displays active leader's Locksmith perk text alongside lockpick requirement.
  - Cooking Modal: Displays Apprentice Cook perk description alongside cooking proficiency level.
- **5. Validation Suite (`test/class_wave3.test.ts`)**:
  - Verified no perk at Lv 0 (locked).
  - Verified Lv 10 forced rolls below 10% trigger perk (extra yield or saved pick) and rolls above 10% do not.
  - Verified Lv 40 perk caps at 15% (rolls at 12% trigger, rolls at 18% do not).
  - Verified class EXP routes exclusively to the acting character.
  - Verified Locksmith success rates are identical across all levels with and without the class.

### Class Program, Tier 1 Wave A: Weapon Classes (7 Kits, Data-Only) (2026-10-10)

**Resolved and shipped: Implemented the 7 Tier 1 weapon classes without kits (Hoplite, Duelist, Ranger, Reaver, Shadow Initiate, Sharpshooter, Battle Medic) with full 5-skill kits (35 skills total) as pure data in `data/skills.json` and added their adept class definitions with requirements and hiddenSkillBonuses in `data/classes.json`. Fixed `scripts/skill_efficiency.ts` to compute direct damage from each magic school's real baseDamage, aligning DoT expected values. Added comprehensive validation and smoke test suite in `test/class_t1_wave_a.test.ts`.**

- **1. Class Entries (`data/classes.json`)**:
  - `hoplite`: Existing entry preserved; given 5-skill kit in `data/skills.json`.
  - `duelist`: Adept tier, requirements Short Swords 30 + Daggers 10, hiddenSkillBonuses: `{ "evasion": 0.05 }`.
  - `ranger`: Adept tier, requirements Bows 30 + Daggers 10, hiddenSkillBonuses: `{ "evasion": 0.05 }`.
  - `reaver`: Adept tier, requirements Greatswords 30 + Brute Lv 5, hiddenSkillBonuses: `{ "resilience": 0.05 }`.
  - `shadow_initiate`: Adept tier, requirements Daggers 30 + Dark Magic 10, hiddenSkillBonuses: `{ "counterattack": 0.05 }`.
  - `sharpshooter`: Adept tier, requirements Crossbows 30 + Bows 10, hiddenSkillBonuses: `{ "parry": 0.05 }`.
  - `battle_medic`: Adept tier, requirements Mace 30 + Healing Magic 10, hiddenSkillBonuses: `{ "health_regen": 0.05 }`.
- **2. 35-Skill Weapon Kits (`data/skills.json`)**:
  - **Hoplite**: `phalanx_thrust` (1.5×), `shield_wall` (DT 0.7 for 6s), `spear_wall` (1.4× cleave 1.5, 100% slow), `rallying_cry` (taunt radius 3 for 5s + shield 20 self for 6s), `impaling_charge` (move dash range 4 + 2.8×, 40% stun).
  - **Duelist**: `flurry_cut` (1.5× hits: 2), `sidestep` (Eva 0.35 for 6s), `disarming_strike` (1.2× + Weaken 0.25 for 5s), `exploit_opening` (1.8×, ×1.4 vs bleed), `thousand_cuts` (3.0× hits: 6, 80% bleed).
  - **Ranger**: `swift_shot` (1.5×, range 4), `hunters_mark` (0.8× + Amp 0.15 for 8s, range 4), `multishot` (1.3× radius 1.5, range 4), `tumble` (Eva 0.35 for 6s), `barbed_arrow` (2.8×, 100% bleed, range 4).
  - **Reaver**: `rending_swing` (1.8×), `bloodlust` (Dmg +0.30 for 6s), `whirlwind` (1.6× radius 1.5 center: "caster", 50% bleed), `savage_cleave` (1.6× cleave 1.5 + Amp 0.15 for 6s), `executioner` (3.2×, ×1.5 below 35% HP).
  - **Shadow Initiate**: `shade_stab` (1.5× hits: 2), `veil` (Eva 0.40 for 4s), `shadow_strike` (move teleportBehind range 4 + 1.8×), `cursed_blade` (1.2×, 100% curse for 5s), `assassinate` (3.0×, ×1.5 vs curse).
  - **Sharpshooter**: `piercing_bolt` (1.5× line maxTargets: 2, range 4), `steady_breath` (Dmg +0.25 for 8s), `crippling_bolt` (1.3×, 100% slow, range 4), `armor_piercer` (1.6×, 100% expose, range 4), `headshot` (3.2×, ×1.4 below 40% HP, range 4).
  - **Battle Medic**: `mending_strike` (1.4× + heal 6 lowest ally), `field_dressing` (heal 25 lowest ally, range 4), `concussive_blow` (1.3×, 35% stun), `battle_triage` (HoT 5/s for 6s lowest ally, range 4), `rallying_hammer` (2.4× + heal 15 party).
- **3. Script & Efficiency Retune (`scripts/skill_efficiency.ts`)**:
  - Updated magic schools baseline calculation to compute direct damage from school baseDamage, bringing Frost Shard to +22.9% and Thorn Dart to +11.4%.
  - Added Tier 1 Wave A audit section; verified 0 filler skills exceed the +25% cap against `blade_strike`.
- **4. Test Suite (`test/class_t1_wave_a.test.ts`)**:
  - Validated all 7 classes and 35 skills for effects, cadence, AI roles, and status effect integrity.
  - Verified 60s simulated 3-enemy fight with ally at 60% HP: all 7 classes cast at least 4 of 5 skills (Hoplite 5/5, Duelist 5/5, Ranger 5/5, Reaver 5/5, Shadow Initiate 4/5, Sharpshooter 5/5, Battle Medic 5/5).
  - Full test suite: 118/118 suites pass cleanly (`npm test -- --quiet`).

### Class Program, Tier 1 Wave B: Magic Classes (7 Kits, Data-Only) (2026-10-10)

**Resolved and shipped: Implemented the 7 Tier 1 magic classes (Flamecaller, Frostcaller, Stormtouched, Windwalker, Naturalist, Priest, Warlock) with full 5-skill kits (35 skills total) as pure data in `data/skills.json` and added their adept class definitions with requirements (School 30) and `hiddenSkillBonuses: { mana_regen: 0.05 }` in `data/classes.json`. Normalized weapon-skill efficiency in `scripts/skill_efficiency.ts` using primary weapon baseDamage. Added comprehensive validation and smoke test suite in `test/class_t1_wave_b.test.ts`.**

- **1. Class Entries (`data/classes.json`)**:
  - `flamecaller`: Adept tier, requirements Fire Magic 30, hiddenSkillBonuses: `{ "mana_regen": 0.05 }`.
  - `frostcaller`: Adept tier, requirements Water Magic 30, hiddenSkillBonuses: `{ "mana_regen": 0.05 }`.
  - `stormtouched`: Adept tier, requirements Lightning Magic 30, hiddenSkillBonuses: `{ "mana_regen": 0.05 }`.
  - `windwalker`: Adept tier, requirements Wind Magic 30, hiddenSkillBonuses: `{ "mana_regen": 0.05 }`.
  - `naturalist`: Adept tier, requirements Nature Magic 30, hiddenSkillBonuses: `{ "mana_regen": 0.05 }`.
  - `priest`: Adept tier, requirements Holy Magic 30, hiddenSkillBonuses: `{ "mana_regen": 0.05 }`.
  - `warlock`: Adept tier, requirements Dark Magic 30, hiddenSkillBonuses: `{ "mana_regen": 0.05 }`.
- **2. 35-Skill Magic Kits (`data/skills.json`)**:
  - **Flamecaller**: `fireball` (1.1× radius 1, burn 40%), `combust` (1.6×, ×1.4 vs burn), `heat_wave` (1.4× line 4, burn 60%), `kindle` (Dmg +0.25 for 8s), `inferno` (3.0× radius 2.5, burn 100%).
  - **Frostcaller**: `frost_tide` (1.1×, slow 40% + heal 4 lowest ally), `undertow` (1.4× + Weaken 0.20 for 5s), `tidal_surge` (1.4× line 4, slow 100%), `renewing_mist` (HoT 5/s for 6s lowest ally), `deluge` (2.8× radius 2, slow 100% + heal 12 party).
  - **Stormtouched**: `arc_bolt` (1.1× chain 3, shock 35%), `static_charge` (Dmg +0.25 for 8s), `forked_lightning` (1.6× chain 4), `thunder_strike` (2.0×, shock 60%), `tempest` (3.0× chain 5, shock 50%).
  - **Windwalker**: `cutting_gale` (1.1× line 4), `slipstream` (Eva 0.35 for 6s), `vacuum_blade` (1.6× line 4 + Weaken 0.20 for 5s), `squall` (1.3× radius 1.5, slow 100%), `hurricane` (3.0× line 6, bleed 60%).
  - **Naturalist**: `venom_thorn` (1.1×, poison 40% for 6s), `rejuvenate` (HoT 5/s for 6s lowest ally), `strangling_vines` (1.2×, slow 100% + Weaken 0.20 for 5s), `toxic_bloom` (1.3× radius 1.5, poison 100% for 6s), `natures_wrath` (2.8×, ×1.4 vs poison + heal 10 party).
  - **Priest**: `holy_light` (heal 22 lowest ally), `chastise` (1.5×, blind 40%), `sanctuary` (shield 35 lowest ally for 8s), `divine_grace` (heal 18 party), `holy_fire` (2.6× radius 2, expose 100%).
  - **Warlock**: `eldritch_bolt` (1.1×, curse 45%), `drain_life` (1.4× + heal self 12% max HP), `agony` (1.0× + Amp 0.20 for 8s), `shadow_ward` (shield 30 self for 8s), `soul_rend` (3.0×, ×1.4 vs curse + heal self 10% max HP).
- **3. Script & Efficiency Retune (`scripts/skill_efficiency.ts`)**:
  - Normalized weapon skills using each class's primary weapon baseDamage (e.g. `short_swords` 5, `bows` 6, `greatswords` 16).
  - Evaluated all 35 Tier 1 Wave B skills against magic school basic cast baselines; verified 0 filler skills (CD ≤ 3s) exceed the +25% cap.
- **4. Test Suite (`test/class_t1_wave_b.test.ts`) & Milestone Test Updates**:
  - Validated all 7 classes and 35 skills for effects, cadence, AI roles, generic buff stats, timed poison (6000ms), and status effect integrity.
  - Verified 60s simulated 3-enemy fight with ally at 60% HP: all 7 classes cast 5 of 5 skills (Flamecaller 5/5, Frostcaller 5/5, Stormtouched 5/5, Windwalker 5/5, Naturalist 5/5, Priest 5/5, Warlock 5/5).
  - Updated legacy placeholder assertions in `test/milestone37.test.ts` and `test/milestone47.test.ts` to assert Priest and Warlock are registered as Tier 1 (`adept`).
  - Production build: `npm run build` succeeds cleanly.
  - Full test suite: 119/119 suites pass cleanly (`node scripts/run_all_tests.mjs --quiet`).

### Legacy Skill Migration: Batch C (Final 15 Skills & Full Removal of Per-Skill Branches) (2026-10-12)

**Resolved and shipped: Completed Batch C of the Legacy Skill Migration, migrating the final 15 skills (`retaliate`, `kenjutsu_deflection`, `mass_revive`, `mana_shield`, `overcharge`, `arcane_nova`, `runic_infusion`, `riposte`, `soul_drain`, `oblivion_strike`, `heavenly_decapitation`, `heartseeker_hurl`, `arcane_bolt`, `blade_beam`, `blade_barrage`) to data-driven `effects` in `data/skills.json`. Fully removed the legacy switch/fallback from `CombatSystem.castSkill` (zero per-skill `skillId ===` branches remain across CombatSystem and SkillSystem).**

- **1. Status Effects & Generic Fields**:
  - `data/statusEffects.json`: Removed unused `holyBonusDamage: 5` from `blessed_weapons`.
  - Generic status properties implemented:
    - `energySiphonOnHit`: Summed across active status effects and awarded on every basic weapon and skill hit.
    - `damageToEnergyPercent`: Generic in `Entity.takeDamage` replacing hardcoded `mana_shield` ID check.
    - `reflectPercent`: Generic on shield statuses in `CombatSystem.ts` replacing hardcoded `kenjutsu_deflection` check.
    - `counterOnHit`: `{ consume: true }` generic on-hit/evade/parry/block counter trigger in `CombatSystem.ts` replacing `retaliate` check.
    - `nextSpell`: `{ damageMultiplier, energyCostMultiplier }` generic spell modification consumed on next spell cast.
- **2. Skill Effects & SkillSystem Engine Extensions**:
  - `lifesteal`: Heals caster for a fraction of actual damage dealt (e.g. `soul_drain` 0.5).
  - `resourceDump`: Consumes up to `maxBonusEnergy` surplus EN for `perEnergy` bonus damage (e.g. `oblivion_strike`, `heavenly_decapitation`).
  - `distanceBonus`: Adds distance multiplier per tile between caster and target (e.g. `heartseeker_hurl` 0.1).
  - `requiresSelfStatus`: Conditional synergy granting bonus damage multiplier, energy refund, and/or area cleave if caster has status (e.g. `blade_beam`, `blade_barrage`).
  - `revive`: Revives downed allies within radius tiles via `ally.revive(caster)` (e.g. `mass_revive`).
  - `consumeStatus`: Removes active status from caster upon execution (e.g. `riposte`).
  - `asCounterattack`: Routes counterattack damage execution through `executePlayerCounterattack` to preserve crit and weapon logic.
- **3. Complete Elimination of Legacy Fallback**:
  - Deleted legacy fallback blocks in `CombatSystem.castSkill`. Every single skill now executes through data-driven `SkillSystem.execute`.
  - Data test verifies all 240 skills in `skills.json` have non-empty `effects` and an `ai` configuration.
- **4. Verification & Testing**:
  - Comprehensive unit test suite `test/legacy_batch_c.test.ts` covering literal golden rows for all 15 skills.
  - All 122 test suites pass cleanly (`node scripts/run_all_tests.mjs --quiet`).
  - Production build: `npm run build` succeeds cleanly.

### Class Program, Tier 2 Wave A: Weapon and Hybrid Expert Classes (11 Kits, Data-Only) (2026-10-12)

**Resolved and shipped: Implemented the 11 Tier 2 (Expert) classes (Blademaster, Assassin, Shadowblade, Arcane Archer, Storm Archer, Witch Hunter, Knight, Paladin, Juggernaut, Battlemage, Storm Lancer) with full 5-skill kits (55 skills total) as pure data in `data/skills.json` and registered their expert class entries with requirements and `hiddenSkillBonuses` in `data/classes.json`. Added generic data-only status effects `runic_quiver` and `retaliation_stance` in `data/statusEffects.json`. Fixed `blink` AI role to defensive with `enemiesInRadius: 1` and `radiusTiles: 1`. Added comprehensive test suite `test/class_t2_wave_a.test.ts`.**

- **0. Carry-over (`data/skills.json`)**:
  - `blink`: Changed AI role from `gapCloser` to `defensive`, priority `65`, `condition: { enemiesInRadius: 1 }` with `radiusTiles: 1`.
- **1. Class Entries (`data/classes.json`)**:
  - `blademaster`: Expert tier, requirements Katana 60 + Longswords 30 + Ronin Lv 15, `hiddenSkillBonuses: { parry: 0.05 }`.
  - `assassin`: Expert tier, requirements Daggers 60 + Dark Magic 30 + Shadow Initiate Lv 15, `hiddenSkillBonuses: { evasion: 0.05 }`.
  - `shadowblade`: Expert tier, requirements Daggers 30 + Dark Magic 30 + Shadow Initiate Lv 15, `hiddenSkillBonuses: { counterattack: 0.05 }`.
  - `arcane_archer`: Expert tier, requirements Bows 30 + Arcane 30 + Ranger Lv 15, `hiddenSkillBonuses: { evasion: 0.05 }`.
  - `storm_archer`: Expert tier, requirements Bows 30 + Lightning Magic 30 + Ranger Lv 15, `hiddenSkillBonuses: { evasion: 0.05 }`.
  - `witch_hunter`: Expert tier, requirements Crossbows 30 + Holy Magic 30 + Sharpshooter Lv 15, `hiddenSkillBonuses: { parry: 0.05 }`.
  - `knight`: Expert tier, requirements Short Swords 60 + Shields 60 + Vanguard Lv 20, `hiddenSkillBonuses: { block: 0.05 }`.
  - `paladin`: Expert tier, requirements Shields 30 + Holy Magic 30 + Vanguard Lv 15, `hiddenSkillBonuses: { block: 0.05 }`.
  - `juggernaut`: Expert tier, requirements Greatswords 60 + Shields 30 + Reaver Lv 15, `hiddenSkillBonuses: { resilience: 0.05 }`.
  - `battlemage`: Expert tier, requirements Longswords 30 + Fire Magic 30 + Arcane 10 + Spellsword Lv 15, `hiddenSkillBonuses: { parry: 0.05 }`.
  - `storm_lancer`: Expert tier, requirements Spears 30 + Lightning Magic 30 + Hoplite Lv 15, `hiddenSkillBonuses: { counterattack: 0.05 }`.
- **2. New Data-Only Statuses (`data/statusEffects.json`)**:
  - `runic_quiver`: `bonusDamagePercent: 0.15`, `energySiphonOnHit: 3`, duration 10s.
  - `retaliation_stance`: `counterOnHit: { consume: false }`, duration 5s (triggers counterattack on every hit taken).
- **3. 55-Skill Expert Kits (`data/skills.json`)**:
  - **Blademaster**: `twin_style_cut` (1.6× hits: 2), `sword_dance_stance` (Dmg +0.25 for 8s), `crescent_sweep` (1.6× cleave 1.5 maxTargets: 3), `iaijutsu` (2.4×, ×1.4 vs bleed, 100% bleed), `thousand_blade_storm` (3.6× hits: 6, 100% bleed).
  - **Assassin**: `shiv` (1.6× hits: 2), `vanish` (Eva 0.50 for 3s), `ambush` (move teleportBehind range 4 + 2.0×, 100% expose), `toxin_blade` (1.3×, 100% poison for 6s), `death_mark` (3.6×, exec ×1.6 below 30%).
  - **Shadowblade**: `umbral_slash` (1.4× + PB dark_magic, 30% curse), `shadow_siphon` (1.6×, lifesteal: 0.3), `night_veil` (DT 0.75 for 6s), `hex_blade` (1.4× + Amp 0.20 for 6s), `eclipse` (3.2× radius 2 center: "caster", 100% curse).
  - **Arcane Archer**: `arcane_arrow` (1.5× + PB arcane_magic, range 4), `seeking_volley` (1.3× chain maxTargets: 3 radius 3 falloff 0.25, range 4), `runic_quiver` (buff status `runic_quiver`), `piercing_ray` (1.8× line maxTargets: 4, 100% arcane_vulnerability, range 4), `starfall` (3.4× radius 2, range 4).
  - **Storm Archer**: `static_arrow` (1.5×, 25% shock, range 4), `chain_shot` (1.4× chain maxTargets: 3 radius 3 falloff 0.3, range 4), `tailwind_draw` (Dmg +0.20 for 8s), `thunder_arrow` (2.2×, 60% shock, range 4), `storm_barrage` (3.4× chain maxTargets: 5 radius 3 falloff 0.2, 40% shock, range 4).
  - **Witch Hunter**: `silver_bolt` (1.6× + PB holy_magic, range 4), `purging_shot` (1.4×, 50% blind, range 4), `consecrated_ward` (shield 40 self for 8s), `judgment_bolt` (2.2×, 100% expose, range 4), `inquisition` (3.6×, exec ×1.4 below 40%, range 4).
  - **Knight**: `shield_strike` (1.4×, 15% stun), `bulwark_stance` (DT 0.6 for 6s), `valorous_strike` (2.4× + Weaken 0.25 for 6s), `provoke` (taunt radius 4 for 6s + shield 40 self for 8s), `last_bastion` (DT 0.3 for 6s + heal self 20%).
  - **Paladin**: `holy_strike` (1.4× + PB holy_magic + heal 5 lowest ally), `lay_on_hands` (heal 40 lowest ally, range 4), `aura_of_protection` (party DT 0.85 for 8s), `consecration` (1.6× radius 1.5 center: "caster", 30% blind), `divine_judgment` (3.2× + heal 15 party).
  - **Juggernaut**: `crushing_swing` (1.9×), `iron_hide` (DT 0.65 for 8s), `earthquake_slam` (2.0× radius 1.5 center: "caster", 40% stun), `retaliation_stance` (buff status `retaliation_stance`), `cataclysm` (3.8×, resourceDump maxBonusEnergy: 25 perEnergy: 0.04).
  - **Battlemage**: `flame_blade` (1.5× + PB fire_magic, 30% burn), `pyre_stance` (Dmg +0.25 for 8s), `fire_lunge` (move dash range 4 + 1.8×, 60% burn), `blazing_arc` (1.6× cleave 1.5 maxTargets: 3, 60% burn), `meteor_strike` (3.6× radius 1.5, 100% burn).
  - **Storm Lancer**: `charged_thrust` (1.5× + PB lightning_magic, 20% shock), `lightning_charge` (move dash range 4 + 1.8×, 50% shock), `arc_sweep` (1.4× chain maxTargets: 3 radius 2 falloff 0.3), `static_guard` (DT 0.75 for 6s), `thunder_impale` (3.4× line maxTargets: 3, 60% shock).
  - All status descriptions explicitly state status effects land on the main target only.
- **4. Efficiency Audit (`scripts/skill_efficiency.ts`)**:
  - Evaluated all 55 Tier 2 Wave A skills against `blade_strike` baseline; 0 filler skills (CD ≤ 3s) exceed the +25% cap.
  - Level 40 skills range within 3.2×–3.8× weapon scaling.
- **5. Test Suite (`test/class_t2_wave_a.test.ts`) & Milestone Updates**:
  - Data validation verified all 11 classes (tier: expert, requirements, fantasy, hiddenSkillBonuses) and 55 skills (requirements, ai, cadence 1/10/20/30/40, valid generic statuses, range 4 for ranged, status wording).
  - Smoke test: All 11 classes at Lv 40 in 3-enemy fight with ally at 60% HP cast at least 4 of 5 skills within 60s.
  - Cast-based tests:
    - `runic_quiver` -> +3 EN per hit verified on basic attacks and skill casts.
    - `retaliation_stance` -> verified 2 hits in 5s trigger 2 counterattacks without consuming stance.
    - `aura_of_protection` -> verified all party members take ×0.85 damage.
    - `cataclysm` -> verified resource dump spends up to 25 bonus EN (+4% per EN) and caps appropriately.
  - Fixed pre-existing evasion flakiness in `test/milestone20.test.ts` by advancing attack ticks until un-evaded hit lands.
  - Full test suite: 123/123 suites pass cleanly (`npm test -- --quiet`).
  
### Class Program Tier 2 Wave B: Magic Expert Classes (5 kits, data-only) + Item 0 Data Fix

**Resolved and shipped: Implemented the 5 magic Tier 2 (Expert) classes (Elementalist, Aquamancer, Cryomancer, Geomancer, Cleric) with full 5-skill kits (25 skills total) as pure data in `data/skills.json` and registered their class entries with requirements and `hiddenSkillBonuses: { mana_regen: 0.05 }` in `data/classes.json`. Cleaned up `applyStatus.durationMs` across `skills.json` per Item 0 rules (shock and blind now strictly use statusEffects.json default durations; only poison is allowed durationMs unless durationOverrideReason is set). Added test suite `test/class_t2_wave_b.test.ts` and updated `scripts/skill_efficiency.ts`.**

- **Item 0 Data Fix (`data/skills.json`, `test/class_t2_wave_a.test.ts`, `test/class_t2_wave_b.test.ts`)**:
  - Removed `durationMs` from all `applyStatus` entries across Tier 2 Wave A skills except `poison` (`static_arrow`, `thunder_arrow`, `storm_barrage`, `charged_thrust`, `lightning_charge`, `thunder_impale` no longer specify 4000ms shock; `purging_shot` and `consecration` no longer specify 5000ms blind; non-poison bleed/stun/expose/curse/burn entries stripped).
  - Also cleaned legacy skills `umbral_step` and `dirty_trick` so zero skills in `skills.json` apply `shock` or `blind` with an explicit `durationMs`.
  - Added strict assertion in `test/class_t2_wave_a.test.ts` and `test/class_t2_wave_b.test.ts`: `applyStatus.durationMs` is forbidden except for `poison` or where a skill explicitly provides `durationOverrideReason`.
- **1. Class Entries (`data/classes.json`)**:
  - `elementalist`: Expert tier, requirements Fire Magic 30 + Water Magic 30 + Wind Magic 30, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `aquamancer`: Expert tier, requirements Water Magic 60 + Frostcaller Lv 15, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `cryomancer`: Expert tier, requirements Ice Magic 60 + Frost Initiate Lv 15, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `geomancer`: Expert tier, requirements Earth Magic 60 + Stoneheart Initiate Lv 15, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `cleric`: Expert tier, requirements Holy Magic 30 + Healing Magic 30 + Priest Lv 15, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
- **2. 25 Magic Expert Skills (`data/skills.json`)**:
  - **Elementalist**:
    - `prismatic_bolt` (Lv 1, EN 20, CD 3s, AI rotation 30): 1.1× spell damage, 20% chance to burn.
    - `elemental_attunement` (Lv 10, EN 20, CD 18s, AI defensive 55): Dmg +0.25 (`bonusDamagePercent: 0.25`) for 8s.
    - `steam_burst` (Lv 20, EN 28, CD 9s, AI rotation 55 condition `enemiesInRadius: 2`): 1.6× spell damage in 1.5 radius, 100% slow.
    - `cyclone_flame` (Lv 30, EN 30, CD 10s, AI rotation 55): 1.8× spell damage in a line (`maxTargets: 4`), 60% burn.
    - `elemental_convergence` (Lv 40, EN 44, CD 18s, AI rotation 85 condition `enemiesInRadius: 2`): 3.4× spell damage in 2.0 radius, 100% burn.
  - **Aquamancer**:
    - `tidal_lash` (Lv 1, EN 20, CD 3s, AI rotation 30): 1.1× spell damage, 40% slow + heal 5 lowest ally.
    - `cleansing_wave` (Lv 10, EN 24, CD 10s, AI support 75 condition `requiresHarmfulStatus: true`): cleanse lowest ally + heal 15 lowest ally.
    - `riptide_current` (Lv 20, EN 28, CD 9s, AI rotation 55): 1.8× spell damage in a line (`maxTargets: 4`) + Weaken 0.25 (`damageReductionPercent: 0.25`) for 6s.
    - `tidal_barrier` (Lv 30, EN 28, CD 14s, AI support 60): shield 45 on lowest ally for 8s.
    - `tsunami` (Lv 40, EN 46, CD 18s, AI rotation 85): 3.2× spell damage in a line (`maxTargets: 6`), 100% slow + heal 15 party.
  - **Cryomancer**:
    - `ice_shard_volley` (Lv 1, EN 20, CD 3s, AI rotation 30): 1.1× spell damage, 10% frostbite.
    - `deep_freeze` (Lv 10, EN 26, CD 9s, AI rotation 55): 1.6× spell damage, ×1.3 vs frostbite (`requiresTargetStatus: { status: "frostbite", multiplier: 1.3 }`), 40% stun.
    - `blizzard` (Lv 20, EN 30, CD 10s, AI rotation 60 condition `enemiesInRadius: 2`): 1.4× spell damage in 2.0 radius, 100% frostbite.
    - `frozen_armor` (Lv 30, EN 22, CD 18s, AI defensive 55): DT 0.70 (`damageTakenMultiplier: 0.70`) for 8s.
    - `absolute_zero` (Lv 40, EN 46, CD 18s, AI finisher 80): 3.4× spell damage, ×1.4 vs frostbite, 50% stun.
  - **Geomancer**:
    - `stone_spike` (Lv 1, EN 22, CD 3s, AI rotation 30): 1.1× spell damage, 25% stun.
    - `earthen_bulwark` (Lv 10, EN 26, CD 20s, AI defensive 60): party DT 0.85 (`damageTakenMultiplier: 0.85`, target `party`) for 8s.
    - `rockslide` (Lv 20, EN 30, CD 9s, AI rotation 55): 1.6× spell damage in a line (`maxTargets: 4`), 100% slow.
    - `seismic_shock` (Lv 30, EN 32, CD 11s, AI rotation 60 condition `enemiesInRadius: 2`): 1.8× spell damage in 2.0 radius, 40% stun.
    - `tectonic_rupture` (Lv 40, EN 46, CD 20s, AI rotation 85 condition `enemiesInRadius: 2`): 3.4× spell damage in 2.0 radius, 60% stun.
  - **Cleric**:
    - `greater_heal` (Lv 1, EN 22, CD 3s, AI support 75 condition `allyHpBelow: 0.70`): heal 30 lowest ally.
    - `renew` (Lv 10, EN 24, CD 9s, AI support 70): HoT 7/s for 6s (42 total, `tickIntervalMs: 1000`) on lowest ally.
    - `holy_word_shield` (Lv 20, EN 30, CD 14s, AI support 60): shield 50 on lowest ally for 8s.
    - `sanctified_ground` (Lv 30, EN 40, CD 16s, AI support 85 condition `allyHpBelow: 0.60`): heal 22 party.
    - `resurrection` (Lv 40, EN 50, CD 60s, radiusTiles 8, AI support 95 condition `requiresDownedAlly: true`): revive downed allies within 8 tiles.
  - All status descriptions state that status effects land on the main target only.
- **3. Efficiency Audit (`scripts/skill_efficiency.ts`)**:
  - Added Section 8 evaluating the 25 Wave B skills against their schools' basic casts from `weapons.json` (`fire_magic`, `water_magic`, `ice_magic`, `earth_magic`, `holy_magic`).
  - Audited filler skills: 0 fillers exceeded the +25% cap above their school basic cast (`prismatic_bolt` +0.1% w/ proc / +10% direct + burn EV; `tidal_lash` +10.0%; `ice_shard_volley` +22.9%; `stone_spike` +10.0%).
  - Reported heal efficiency in HP/EN: `greater_heal` (1.364 HP/EN), `renew` (1.750 HP/EN), `holy_word_shield` (1.667 Shield/EN), `sanctified_ground` (1.650 HP/EN party), `tidal_lash` (0.250 HP/EN), `cleansing_wave` (0.625 HP/EN).
- **4. Test Suite (`test/class_t2_wave_b.test.ts`, `test/class_t2_wave_a.test.ts`) & Milestone 37 Test Fix**:
  - Data validation: All 5 classes and 25 skills validated cleanly, including exact expected-table verification (`en`, `cd`, `role`, `priority`, `condition`) in both `test/class_t2_wave_b.test.ts` (25 skills) and `test/class_t2_wave_a.test.ts` (55 skills).
  - Smoke test: All 5 classes at Lv 40 in 3-enemy fight with ally at 60% HP + timed poison cast at least 4 of 5 skills within 60s.
  - Cast-based tests:
    - `earthen_bulwark` -> verified every party member takes ×0.85 damage.
    - `resurrection` -> verified downed ally within 8 tiles revives, downed ally beyond 8 tiles remains downed, and caster's `Ally Revived` progression stat increments.
    - `cleansing_wave` -> verified poisoned ally is cleansed AND healed 15 HP.
  - Updated `test/milestone37.test.ts` where an old check asserted `cleric` was `undefined` ("not registered prematurely") to assert that `cleric` is registered with tier `expert`.
  - Full test suite: 124/124 suites pass cleanly (`npm test -- --quiet`).
  - Production build: `npm run build` succeeds cleanly.

### Class Program, Tier 3: Master Classes (8 Kits, Data-Only) (2026-10-12)

**Resolved and shipped: Implemented the 8 Tier 3 (Master) classes (Sword Saint, Death Knight, Celestial Knight, Shadow Monk, Demon Hunter, Arcane Knight, Elemental Knight, Tempest) with full 5-skill kits (40 skills total) as pure data in `data/skills.json`, added their `master` tier entries with requirements and `hiddenSkillBonuses` in `data/classes.json`, and added the 2 generic status effects (`mirror_stance`, `mana_blade`) in `data/statusEffects.json`. Added validation, expected-table guard, 60s smoke test, and 4 cast-based tests in `test/class_t3.test.ts`, and updated `scripts/skill_efficiency.ts`.**

- **1. Class Entries (`data/classes.json`)**:
  - `sword_saint`: Master tier, requirements Katana 90 + Longswords 60 + Blademaster Lv 25, `hiddenSkillBonuses: { parry: 0.05 }`.
  - `death_knight`: Master tier, requirements Greatswords 90 + Dark Magic 60 + Juggernaut Lv 25 + Dark Knight Lv 20, `hiddenSkillBonuses: { resilience: 0.05 }`.
  - `celestial_knight`: Master tier, requirements Longswords 90 + Holy Magic 60 + Healing Magic 30 + Knight Lv 25 + Paladin Lv 20, `hiddenSkillBonuses: { parry: 0.05 }`.
  - `shadow_monk`: Master tier, requirements Short Swords 60 + Daggers 60 + Dark Magic 30 + Assassin Lv 20, `hiddenSkillBonuses: { evasion: 0.05 }`.
  - `demon_hunter`: Master tier, requirements Short Swords 60 + Crossbows 60 + Holy Magic 30 + Witch Hunter Lv 20, `hiddenSkillBonuses: { evasion: 0.05 }`.
  - `arcane_knight`: Master tier, requirements Longswords 90 + Arcane 90 + Battlemage Lv 25, `hiddenSkillBonuses: { parry: 0.05 }`.
  - `elemental_knight`: Master tier, requirements Longswords 30 + Fire Magic 30 + Water Magic 30 + Lightning Magic 30 + Battlemage Lv 20 + Elementalist Lv 20, `hiddenSkillBonuses: { parry: 0.05 }`.
  - `tempest`: Master tier, requirements Bows 30 + Lightning Magic 30 + Wind Magic 60 + Storm Archer Lv 20, `hiddenSkillBonuses: { evasion: 0.05 }`.
- **2. New Data-Only Statuses (`data/statusEffects.json`)**:
  - `mirror_stance`: `counterOnHit: { consume: false }`, `evasionBonus: 0.2`, duration 4s.
  - `mana_blade`: `bonusDamagePercent: 0.3`, `energySiphonOnHit: 4`, duration 10s.
- **3. 40 Master Class Skills (`data/skills.json`)**:
  - **Sword Saint**: `heavenly_cut` (1.7× hits: 2), `mirror_stance` (buff status `mirror_stance`), `thousand_petal_slash` (2.0× cleave 1.5 maxTargets: 4, bleed 100%), `void_step` (teleportBehind 4 + 2.4×, ×1.5 vs bleed), `final_form_flash` (4.2× hits: 8, exec ×1.3 below 40%).
  - **Death Knight**: `grave_cleave` (2.0×, lifesteal: 0.15), `unholy_armor` (DT 0.6 for 8s), `death_grip` (taunt radius 4 for 5s + shield 50 self for 8s), `plague_strike` (1.8×, curse 100% + Amp 0.20 for 6s), `army_of_ruin` (4.0× radius 2 center: "caster", lifesteal: 0.25).
  - **Celestial Knight**: `radiant_blade` (1.6× + PB holy_magic + heal 6 lowest ally), `celestial_ward` (party DT 0.8 for 8s), `judgment_of_light` (2.4× radius 1.5, blind 50%), `seraphic_restoration` (heal 30 party + cleanse party), `heavens_verdict` (4.0× + heal 25 party).
  - **Shadow Monk**: `shadow_palm` (1.7× hits: 3), `phantom_step` (Eva 0.50 for 5s), `nerve_strike` (1.8×, stun 50%), `umbral_flurry` (teleportBehind 4 + 2.6× hits: 4, bleed 100%), `thousand_shadows` (4.2× hits: 10, curse 100%).
  - **Demon Hunter**: `blessed_bolt` (1.6× + PB holy_magic, range 4), `hunters_brand` (1.0×, expose 100%, range 4), `consecrated_volley` (1.8× chain maxTargets: 4 radius 3 falloff 0.2, range 4), `holy_ward` (shield 60 self for 8s), `banishment` (4.2×, exec ×1.5 below 40%, range 4).
  - **Arcane Knight**: `arcane_edge` (1.6× + PB arcane_magic), `mana_blade` (buff status `mana_blade`), `spell_breaker` (2.2×, arcane_vulnerability 100%), `arcane_overload` (2.8× + `requiresSelfStatus: { status: "mana_blade", multiplier: 1.3, energyRefund: 15, area: cleave 1.5 maxTargets 3 }`), `astral_annihilation` (4.4×, `resourceDump: { maxBonusEnergy: 30, perEnergy: 0.04 }`).
  - **Elemental Knight**: `elemental_strike` (1.6× + PB fire_magic, burn 20%), `frost_brand` (1.8×, slow 100% + Weaken 0.20 for 6s), `storm_edge` (2.0× chain maxTargets: 3 radius 2 falloff 0.3, shock 40%), `elemental_aegis` (DT 0.7 for 8s), `trinity_slash` (4.0× hits: 3, burn 100%, shock 50%).
  - **Tempest**: `gale_arrow` (1.5× line maxTargets: 3, range 4), `storm_shroud` (Eva 0.40 for 6s), `thunderstorm` (2.0× chain maxTargets: 5 radius 3 falloff 0.2, shock 40%, range 4), `cyclone_shot` (2.4× line maxTargets: 5, slow 100%, range 4), `eye_of_the_storm` (4.2× radius 2.5, shock 60%, range 4).
- **4. Efficiency Audit (`scripts/skill_efficiency.ts`)**:
  - Added Section 9 evaluating all 40 Tier 3 skills against `blade_strike` baseline; verified 0 filler skills (CD ≤ 3s) exceed the +25% cap (`heavenly_cut` +13.8%, `radiant_blade` -4.8%, `shadow_palm` +13.8%, `blessed_bolt` -4.8%, `arcane_edge` -4.8%, `elemental_strike` +14.3%, `gale_arrow` +0.4%).
- **5. Test Suite (`test/class_t3.test.ts`)**:
  - Data validation + expected-table guard across all 8 Master classes, 2 status effects, and 40 skills.
  - Smoke test: All 8 classes at Lv 40 in 3-enemy fight with ally at 60% HP + timed poison cast at least 4 of 5 skills within 60s.
  - Cast-based tests verified `mirror_stance` (2 hits -> 2 counters), `mana_blade` + `arcane_overload` (+15 EN refund, ×1.3 multiplier, cleave), `seraphic_restoration` (party cleanse + 30 party heal), and `astral_annihilation` (up to 30 EN dump).
  - Full test suite: 125/125 suites pass cleanly (`npm test -- --quiet`).
  - Production build: `npm run build` succeeds cleanly.

### Druid Staff + Overgrown Grove Event (2026-10-12)

**Resolved and shipped: Replaced the `druid_staff` stub with the full combo weapon/conduit definition (`melee_2h`, `baseDamage: 9`, `proficiencyId: "druid_staff"`, `spellWeaponId: "nature_magic"`, `castCrossTraining: { proficiencyId: "druid_staff", amount: 1 }`), registered the `druid_staff` proficiency across progression/player/HUD/save systems, fixed the dry-cast fallback in `CombatSystem.getEffectiveWeaponForAttack` so staves with explicit `proficiencyId` (including `druid_staff`, `reinforced_staff`, and `void_staff`) swing with their own weapon stats, implemented the pure Overgrown Grove event in `DungeonGenerator` with caller-driven pity tracking in `MainScene`/`GameState`, and added the `ancient_treant` elite enemy with generic `bandStats`, Nature poison proc, and `firstKillGuaranteed` Druid Staff drop.**

- **1. Druid Staff & `druid_staff` Proficiency (`data/weapons.json`, `data/player.json`, `src/systems/ProgressionSystem.ts`, `src/utils/DataLoader.ts`, `src/ui/HUD.ts`)**:
  - Replaced `druid_staff` in `data/weapons.json`: `category: "melee_2h"`, `twoHanded: true`, `weight: 3.0`, `attackIntervalMs: 1300`, `baseDamage: 9`, `baseAccuracy: 0.70`, `proficiencyId: "druid_staff"`, `proficiencyDescription`, `spellWeaponId: "nature_magic"`, `levelBonus: { damagePerLevel: 0.45, accuracyPerLevel: 0.003 }`, `castCrossTraining: { proficiencyId: "druid_staff", amount: 1 }`.
  - Registered `druid_staff` at `{ level: 0, currentExp: 0 }` in `data/player.json`, `ProgressionSystem.initDefaultProficiencies()`, and `GameState.restoreFromLoadedSnapshot()` (backfilling legacy saves for hero and party members).
  - Updated `DataLoader.getTrainableStatDef()` to read `weapon.proficiencyDescription` when present (data-driven, no weapon-ID branch), removed `'druid_staff'` from `DataLoader.getMagicSchoolIds()` fallback, and added `case 'druid_staff': return '#16a34a';` in `HUD.getStatColor()`.
- **2. Conduit Cross-Training & Dry-Fallback Fix (`src/systems/CombatSystem.ts`, `src/systems/SkillSystem.ts`)**:
  - `castCrossTraining`: Applied generically on basic-attack casts (`CombatSystem.executePlayerBasicAttack`) and non-weapon-damage skill casts (`SkillSystem.execute`) only when the proficiency trained by the cast equals the conduit's own spell ID (`dataLoader.getSpellForConduit(equipped)` -> `nature_magic`). Non-Nature skills cast while wielding the Druid Staff award 0 `druid_staff` EXP.
  - Dry-fallback fix (`CombatSystem.getEffectiveWeaponForAttack`): Returning `equipped` when `equipped.proficiencyId && equipped.category !== 'magic'` ensures `druid_staff` swings with `baseDamage: 9` and trains `druid_staff`, and also fixes the pre-existing bug where `reinforced_staff` (`baseDamage: 9`) and `void_staff` (`baseDamage: 11`) fell back to generic `staff` (`baseDamage: 7`) stats on melee swings.
- **3. Overgrown Grove Event & Pure Pity Architecture (`src/utils/DungeonGenerator.ts`, `src/scenes/MainScene.ts`, `src/systems/GameState.ts`)**:
  - `DungeonGenerator.generate` remains pure (free of `GameState`): accepts `options.grove?: { staffObtained: boolean; misses: number }` (defaulting to `{ staffObtained: true, misses: 0 }`) and returns `overgrownGrove: { roomIndex: number; treantPos: GridPos } | null` and `groveEligible: boolean`.
  - Eligible on floor 3+ when tutorial is complete; rolls on independent seeded stream `DungeonGenerator.createRng(groveSeed * 37 + 2029)` with 6% chance, or guaranteed when `!groveOpts.staffObtained && groveOpts.misses >= 15`.
  - Converts one existing `gathering` room (or `light_combat` fallback, never entrance, crystal, or boss room): removes existing enemy spawns in that room, places 1 `ancient_treant` at room centre, 2 `nature_elemental`s, and +3 `foraging_bush` nodes.
  - `MainScene` passes `grove` options from `GameState`, calls `GameState.getInstance().applyGroveGenerationResult(this.dungeon)` to update `grovePityCounter` (Grove spawned -> `0`, eligible & no Grove -> `+1`, ineligible -> unchanged), shows the floor arrival toast (`"🌳 An ancient presence stirs… an Overgrown Grove lies on this floor."`), and renders the `"🌳 Overgrown Grove"` label above `treantPos`.
- **4. Ancient Treant & Druid Staff Drop (`data/enemies.json`, `src/scenes/MainScene.ts`, `src/systems/CombatSystem.ts`)**:
  - Added `ancient_treant` (`tier: "elite"`, `school: "nature"`, `attackRangeTiles: 1`, `aggroRadius: 5`, `moveSpeed: 60`, `researchPoints: { min: 8, max: 12 }`, `bandStats` for bands 1–4).
  - `MainScene` applies `enemyDef.bandStats` generically when spawning enemies; `CombatSystem` widens the elemental status proc gate to `(enemy.enemyData.tier === 'elemental' || enemy.enemyData.school)` so the Treant gets the 25% Nature poison proc.
  - Added `firstKillGuaranteed` harvest method in `CombatSystem`: first Treant kill ever guarantees 1 `druid_staff` into the guild stockpile (`gameState.addItem`) and sets `worldFlags.druidStaffObtained = true`; subsequent kills roll `h.chance` (15%). Added `h.chance` support to general `rare_drop` entries (`wild_herbs` 0.5).
- **5. Verification (`test/milestone_druid_staff_grove.test.ts`)**:
  - 7-part test suite verifying Druid Staff data & trainable stat description, melee swing (`druid_staff` & `void_staff` Change 3 fix), basic-attack & skill cast cross-training (including Change 2 non-Nature skill 0 EXP check), Random Magic Staff exclusion, Overgrown Grove 200-floor 6% rate + eligibility gates + pure `options.grove` & caller pity updates (Change 1) + converted room contents, Ancient Treant `bandStats` + Nature poison proc + kill-driven first-kill guarantee & 15% repeat drop, and save round-trip + legacy save compatibility.
  - Full test suite: 126/126 suites pass cleanly (`npm test -- --quiet`).
  - Production build: `npm run build` succeeds cleanly.

### Druid Staff Class Kits (5 Classes, 25 Skills, Data-Only) (2026-10-12)

**Resolved and shipped: Implemented the 5 Druid Staff class kits (`grove_walker`, `herbalist`, `druid`, `necromancer`, `natures_avatar`) with their class entries in `data/classes.json` and full 5-skill kits (25 skills total) in `data/skills.json`, added Section 10 to `scripts/skill_efficiency.ts`, and added `test/class_druid.test.ts` covering data validation, the expected-table guard, the 60s smoke test, and all 5 cast-based tests.**

- **1. Class Entries (`data/classes.json`)**:
  - `grove_walker` (Grove Walker): Novice tier, requirements Druid Staff 10 (`druid_staff: 10`), fantasy `"Wandering nature novice"`, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `herbalist` (Herbalist): Adept tier, requirements Druid Staff 30 + Nature Magic 10 (`druid_staff: 30`, `nature_magic: 10`), fantasy `"Nature's apprentice"`, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `druid` (Druid): Expert tier, requirements Druid Staff 30 + Nature Magic 60 + Herbalist Lv 15, fantasy `"Master of nature"`, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `necromancer` (Necromancer): Master tier, requirements Druid Staff 10 + Dark Magic 90 + Warlock Lv 25, fantasy `"Death magic specialist"`, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
  - `natures_avatar` (Nature's Avatar): Master tier, requirements Druid Staff 60 + Nature Magic 90 + Healing Magic 30 + Druid Lv 25, fantasy `"Near-mythical champion of nature"`, `hiddenSkillBonuses: { mana_regen: 0.05 }`.
- **2. 25 Class Skills (`data/skills.json`)**:
  - **Grove Walker**: `bark_lash` (1.0× + PB DS, poison 30% 6s, 20 EN, 3s CD, rotation 30), `barkskin` (DT 0.8 for 6s self, 18 EN, 16s CD, defensive 55), `sapling_mend` (HoT 3/s for 6s lowestAlly, 18 EN, 10s CD, support 60), `thicket` (1.0× radius 1.5, slow 100%, 24 EN, 9s CD, rotation 55 ≥2), `verdant_surge` (2.4× + PB DS, poison 100% 6s + heal 10 party, 36 EN, 16s CD, finisher 75).
  - **Herbalist**: `herbal_dart` (1.1× + PB DS, poison 40% 6s, 20 EN, 3s CD, rotation 30), `soothing_herbs` (heal 20 lowestAlly, 20 EN, 6s CD, support 70), `antidote_brew` (cleanse lowestAlly + heal 12 lowestAlly, 22 EN, 10s CD, support 75 `requiresHarmfulStatus`), `noxious_cloud` (1.3× radius 1.5, poison 100% 6s, 28 EN, 9s CD, rotation 55 ≥2), `panacea` (heal 16 party + cleanse party, 40 EN, 18s CD, support 85 `allyHpBelow: 0.6`).
  - **Druid**: `thornlash` (1.1× + PB DS, poison 40% 6s, 20 EN, 3s CD, rotation 30), `barkskin_ward` (party DT 0.85 for 8s, 28 EN, 20s CD, defensive 60), `rejuvenation_grove` (HoT 6/s for 6s lowestAlly, 22 EN, 9s CD, support 70), `entangling_roots` (1.8× radius 2, slow 100% + Weaken 0.20 for 6s, 32 EN, 11s CD, rotation 60 ≥2), `wrath_of_the_wild` (3.3× + PB DS, radius 2, ×1.3 vs poison, 46 EN, 18s CD, rotation 85 ≥2).
  - **Necromancer**: `grave_bolt` (1.1×, curse 45%, 20 EN, 3s CD, rotation 30), `bone_armor` (shield 60 self for 8s, 26 EN, 18s CD, defensive 60), `plague_of_decay` (1.8× radius 2, poison 100% 6s + Amp 0.20 for 6s, 32 EN, 10s CD, rotation 60 ≥2), `raise_the_fallen` (`revive` `radiusTiles: 6`, 46 EN, 60s CD, support 95 `requiresDownedAlly`), `death_toll` (4.2×, ×1.4 vs curse, exec ×1.3 below 40%, 50 EN, 20s CD, finisher 85).
  - **Nature's Avatar**: `avatar_thorns` (1.2× + PB DS, poison 30% 6s, 20 EN, 3s CD, rotation 30), `ironbark` (DT 0.6 for 8s self, 26 EN, 18s CD, defensive 60), `lifebloom` (heal 20 lowestAlly + HoT 5/s for 6s lowestAlly, 30 EN, 8s CD, support 75), `gaias_embrace` (heal 30 party + cleanse party, 44 EN, 20s CD, support 85 `allyHpBelow: 0.5`), `wrath_of_gaia` (4.2× + PB DS, radius 2.5, poison 100% 6s + heal 20 party, 52 EN, 20s CD, rotation 90 ≥2).
- **3. Efficiency Audit (`scripts/skill_efficiency.ts`)**:
  - Added Section 10 evaluating all 25 skills against their school's basic cast (`nature_magic` for Druid line, `dark_magic` for Necromancer); 0 fillers exceeded the +25% cap (`bark_lash` +0.0%, `herbal_dart` +14.8%, `thornlash` +14.8%, `avatar_thorns` +15.9%, `grave_bolt` +10.0%).
- **4. Verification (`test/class_druid.test.ts`)**:
  - Data validation + expected-table guard + `durationMs` rule across all 5 classes and 25 skills.
  - Smoke test: All 5 classes at Lv 40 (Druid line with `druid_staff`, Necromancer with `dark_staff`) in a 3-enemy fight with ally at 60% HP + timed poison cast at least 4 of 5 skills within 60s.
  - Cast-based tests verified `bark_lash` PB (+7.5 damage at Druid Staff 60 vs 10), `thornlash` cross-training (+2 `nature_magic` EXP and +1 `druid_staff` EXP), `raise_the_fallen` (downed ally within 6 tiles revives), `panacea` (heals party +16 HP and cleanses poison from `toxin_blade`), and `gaias_embrace` AI (not picked at 90% HP despite poison; picked at 45% HP).
  - Full test suite: 127/127 suites pass cleanly (`npm test -- --quiet`).
  - Production build: `npm run build` succeeds cleanly.

### Class Program, Tier 4: Prestige Classes (8 Kits + HUD Prerequisite Formatter Fix) (2026-10-12)

**Resolved and shipped: Implemented `formatRequirement(req)` in `src/utils/formatRequirement.ts` and wired it into `HUD.ts` (~L8646) to format simple and nested (`anyOf`, `oneOf`) class prerequisites without throwing, added the 8 Tier 4 (`prestige`) classes (`swordmaster`, `weaponmaster`, `archmage`, `grand_paladin`, `dark_lord`, `archdruid`, `elemental_sovereign`, `deathbringer`) with `hiddenSkillBonuses` at `0.08` in `data/classes.json` and their 40 skills in `data/skills.json`, added Section 11 to `scripts/skill_efficiency.ts`, and added `test/class_t4.test.ts` covering unit tests for `formatRequirement`, data validation + expected-table guard + `durationMs` rule, unlock tests (`evaluateRequirements`), the 60s smoke test, and 3 cast-based tests.**

- **0. UI Fix (`src/utils/formatRequirement.ts`, `src/ui/HUD.ts`)**:
  - Replaced `r.target.replace('_', ' ') Lv${r.value}` in `HUD.ts` (which threw on `anyOf`/`oneOf` requirements lacking `target` and only replaced the first underscore) with pure recursive helper `formatRequirement(req)`.
  - Formats `proficiency` as `"Katana 100"`, `classLevel` using the class definition's display name (falling back to title-cased ID) as `"Sword Saint Lv 30"`, `anyOf` with `count: N` as `"Any N of: (A, B, C)"`, and `anyOf` without `count` or `oneOf` as `"One of: (A, B)"`.
- **1. Class Entries (`data/classes.json`)**:
  - `swordmaster` (Swordmaster): `tier: "prestige"`, Katana 100 + Short Swords 60 + Longswords 60 + Sword Saint Lv 30, `hiddenSkillBonuses: { parry: 0.08 }`.
  - `weaponmaster` (Weaponmaster): `tier: "prestige"`, `anyOf` count 5 of 12 physical weapon proficiencies ≥ 60 (katana, short_swords, longswords, greatswords, daggers, mace, spears, bows, crossbows, throwing_weapons, staff, fist; excluding shields and druid_staff) + `anyOf` count 2 of 16 melee classes ≥ 20, `hiddenSkillBonuses: { parry: 0.08 }`.
  - `archmage` (Archmage): `tier: "prestige"`, Arcane Magic 100 + `anyOf` count 3 of 7 elemental/nature schools ≥ 30 + `oneOf` (Arcane Knight Lv 25 or Elementalist Lv 25), `hiddenSkillBonuses: { mana_regen: 0.08 }`.
  - `grand_paladin` (Grand Paladin): `tier: "prestige"`, Short Swords 100 + Shields 100 + Holy Magic 90 + Healing Magic 60 + Celestial Knight Lv 30, `hiddenSkillBonuses: { parry: 0.08 }`.
  - `dark_lord` (Dark Lord): `tier: "prestige"`, Greatswords 100 + Dark Magic 100 + Death Knight Lv 30, `hiddenSkillBonuses: { resilience: 0.08 }`.
  - `archdruid` (Archdruid): `tier: "prestige"`, Druid Staff 100 + Nature Magic 100 + Healing Magic 30 + Nature's Avatar Lv 30, `hiddenSkillBonuses: { mana_regen: 0.08 }`.
  - `elemental_sovereign` (Elemental Sovereign): `tier: "prestige"`, Fire Magic 100 + Water Magic 100 + Lightning Magic 100 + Wind Magic 100 + `oneOf` (Elemental Knight Lv 25 or Tempest Lv 25), `hiddenSkillBonuses: { mana_regen: 0.08 }`.
  - `deathbringer` (Deathbringer): `tier: "prestige"`, Dark Magic 100 + Greatswords 100 + Daggers 60 + `oneOf` (Necromancer Lv 30 or Death Knight Lv 30), `hiddenSkillBonuses: { resilience: 0.08 }`.
- **2. 40 Prestige Class Skills (`data/skills.json`)**:
  - **Swordmaster**: `peerless_cut` (1.7× hits: 3, 16 EN, 3s CD), `sword_aura` (Dmg +0.30 for 8s self, 28 EN, 20s CD), `crescent_storm` (2.4× cleave 1.5 maxTargets: 5, bleed 100%, 32 EN, 8s CD, ≥2), `flash_step` (teleportBehind 4 + 2.8×, ×1.5 vs bleed, 30 EN, 10s CD), `ten_thousand_blades` (5.0× hits: 10, exec ×1.4 below 40%, 50 EN, 18s CD).
  - **Weaponmaster**: `adaptive_strike` (2.0×, 22 EN, 4s CD), `battle_hardened` (DT 0.65 for 8s self, 26 EN, 18s CD), `arsenal_sweep` (2.4× cleave 1.5 maxTargets: 4, expose 100%, 32 EN, 9s CD, ≥2), `titan_breaker` (3.0×, stun 50%, 30 EN, 10s CD), `masters_onslaught` (4.8× hits: 6, ×1.3 vs expose, 50 EN, 18s CD).
  - **Archmage**: `arcane_torrent` (1.1× spell, 20 EN, 3s CD), `arcane_aegis` (shield 70 self for 8s, 28 EN, 18s CD), `prismatic_storm` (2.4× spell radius 2, arcane_vulnerability 100%, 34 EN, 10s CD, ≥2), `time_warp` (party Dmg +0.20 for 8s, 32 EN, 22s CD), `arcane_cataclysm` (5.0× spell radius 2.5, resourceDump maxBonusEnergy: 30 perEnergy: 0.04, 56 EN, 22s CD, ≥2).
  - **Grand Paladin**: `sacred_strike` (1.6× + PB holy_magic + heal 6 lowestAlly, 18 EN, 3s CD), `aegis_of_faith` (party DT 0.75 for 8s, 32 EN, 22s CD), `hammer_of_justice` (2.4×, stun 60%, 30 EN, 10s CD), `divine_intervention` (heal 40 party + cleanse party, 48 EN, 24s CD, ally<0.5), `judgment_day` (4.8× + PB holy_magic, radius 2 center: "caster", blind 100% + heal 30 party, 56 EN, 22s CD, ≥2).
  - **Dark Lord**: `ruinous_cleave` (2.0×, lifesteal: 0.2, 22 EN, 4s CD), `shroud_of_dread` (taunt radius 4 for 5s + shield 70 self for 8s, 30 EN, 14s CD, enemiesInRadius: 1), `abyssal_rend` (2.4×, curse 100% + Amp 0.25 for 6s, 32 EN, 9s CD), `soul_harvest` (3.0× radius 2 center: "caster", lifesteal: 0.3, 36 EN, 12s CD, ≥2), `apocalypse` (5.0× radius 2.5 center: "caster", ×1.3 vs curse, curse 100%, 56 EN, 22s CD, ≥2).
  - **Archdruid**: `elder_thorn` (1.2× spell + PB druid_staff, poison 30% 6s, 20 EN, 3s CD), `heartwood_ward` (party DT 0.8 for 8s, 32 EN, 22s CD), `overgrowth` (heal 25 lowestAlly + HoT 6/s for 6s lowestAlly, 32 EN, 8s CD), `world_tree` (heal 45 party + cleanse party, 52 EN, 24s CD, ally<0.5), `primal_cataclysm` (5.0× spell + PB druid_staff, radius 2.5, ×1.3 vs poison, poison 100% 6s + heal 25 party, 58 EN, 22s CD, ≥2).
  - **Elemental Sovereign**: `sovereign_bolt` (1.1× spell, burn 20%, 20 EN, 3s CD), `elemental_ward` (shield 70 self for 8s, 28 EN, 18s CD), `tempest_chain` (2.4× spell chain maxTargets: 5 radius 3 falloff 0.2, shock 40%, 34 EN, 10s CD, ≥2), `sovereign_maelstrom` (2.8× spell radius 2, slow 100% + Weaken 0.25 for 6s, 36 EN, 12s CD, ≥2), `elemental_apotheosis` (5.0× spell radius 3, burn 100%, shock 60%, 58 EN, 22s CD, ≥2).
  - **Deathbringer**: `reaping_strike` (2.0×, curse 30%, 22 EN, 4s CD), `deaths_embrace` (DT 0.6 for 8s self, 26 EN, 18s CD), `harvest_of_souls` (2.6× cleave 1.5 maxTargets: 4, lifesteal: 0.2, 32 EN, 9s CD, ≥2), `shadow_execution` (teleportBehind 4 + 3.0×, exec ×1.5 below 40%, 32 EN, 10s CD), `final_reckoning` (5.2×, ×1.4 vs curse, exec ×1.3 below 30%, 56 EN, 22s CD).
- **3. Efficiency Audit (`scripts/skill_efficiency.ts`)**:
  - Added Section 11 evaluating all 40 Tier 4 Prestige skills; 0 fillers exceeded the +25% cap (`peerless_cut` +13.8%, `adaptive_strike` -2.6%, `sacred_strike` -4.8%, `ruinous_cleave` -2.6%, `reaping_strike` -2.6%, `arcane_torrent` +10.0% vs Arcane, `elder_thorn` +15.9% vs Nature, `sovereign_bolt` +0.1% vs Fire).
- **4. Verification (`test/class_t4.test.ts`)**:
  - Verified `formatRequirement(req)` across all 4 requirement shapes and the real Weaponmaster entry.
  - Validated all 8 Prestige classes and 40 skills against `expectedT4Table` and the `durationMs` rule.
  - Verified unlock paths via `evaluateRequirements` for Archmage, Weaponmaster (including Shields 60 exclusion), and Deathbringer.
  - Verified all 8 classes cast at least 4 of 5 skills in the 60s 3-enemy + poisoned ally smoke test.
  - Verified cast-based mechanics for `time_warp` (every party member deals ×1.20), `divine_intervention` (cleanses poison from `toxin_blade` + heals party 40), and `final_reckoning` (cursed target below 30% HP takes ×1.4 × ×1.3 = ×1.82 base damage).
  - Full test suite: 128/128 suites pass cleanly (`npm test -- --quiet`).
  - Production build: `npm run build` succeeds cleanly.

### Perception, Hidden Caches, and Explorer Crafting Class (2026-10-13)

**Resolved and shipped: Implemented the Perception non-combat proficiency, procedurally generated Hidden Caches, live cache detection loop, data-driven single-use `hidden_cache` gathering node, and the Explorer crafting class.**

- **1. Perception Proficiency (`ProgressionSystem`, `DataLoader`, `HUD`, `GameState`, `player.json`)**:
  - Registered `perception` everywhere `digging` is registered: `ProgressionSystem.initProficiencies`, `data/player.json`, `DataLoader.getTrainableStatDef` ("Notice what others walk past: hidden caches, and later traps and secrets."), `HUD.getStatColor` (`#06b6d4`), and knowledge base gathering discipline list.
  - Backfilled legacy snapshots in `GameState.restoreFromLoadedSnapshot` with `{ level: 0, currentExp: 0 }` for player and party members.
  - Room exploration training: +2 Perception EXP per living party member on first entry per room per floor (with entrance room awarded on floor arrival; resetting on floor regeneration).
  - Cache reveal training: +10 Perception EXP to the revealing party member.
- **2. Hidden Caches Procedural Dungeon Generation (`DungeonGenerator`)**:
  - Gated to floor 2+ (`floorNumber >= 2`), post-tutorial (`isTutorialComplete`), and digging unlocked (`isDiggingUnlocked`).
  - Placed 1 cache + 50% chance of a 2nd cache (average 1.5 per eligible floor).
  - Excluded entrance, crystal room, boss rooms, and Overgrown Grove room. Placed at most one per room on open interior walkable tiles not occupied by spawns, water, portal, or crystal.
  - Dedicated isolated seeded PRNG stream (`seed * 43 + 3079`) guaranteeing 100% determinism without altering layouts, elementals, or Grove rolls.
- **3. Detection Loop & Reveal Mechanics (`MainScene`)**:
  - Undiscovered caches are completely invisible (no sprite, no label, no collision).
  - 1000 ms periodic detection loop checking living party members within Chebyshev radius 3 (or 4 with Explorer Lv 10+): `chance = min(0.90, 0.05 + 0.01 * Perception + explorerBonus)`.
  - Stepping onto the cache tile reveals it unconditionally.
  - Injectable `cacheDetectionRng` allowing deterministic verification in tests.
  - On reveal: displays toast `"👁️ {name} spotted a Hidden Cache!"`, awards +10 Perception EXP (+15 Explorer class EXP if unlocked), and spawns `hidden_cache` node.
- **4. Data-Driven `hidden_cache` Node & Explorer Crafting Class (`gatheringNodes.json`, `classes.json`, `CraftingSystem`)**:
  - Added `hidden_cache` to `data/gatheringNodes.json` with `skillId: "digging"`, `channelDurationMs: 3000`, `expGranted: 25`, `respawnTimeMs: 0`, `label: "Hidden Cache"`, `depletedLabel: "Emptied"`, `color: "#eab308"`.
  - Added Change 1 data-driven node extensions: `bonusLootPerk: "perception"` (rolls extra loot on success via `cacheBonusRollChance`) and `bonusClassExp: [{ classId: "explorer", amount: 25 }]` (grants class EXP if class unlocked).
  - Single-use: digging sets `isHarvested: true` and depleted label `"Emptied"`; with `respawnTimeMs: 0`, it cannot be dug twice and never respawns.
  - Added `explorer` to `data/classes.json` (`tier: "expert"`, `category: "crafting"`), unlocking at Digging 60 + Perception 30 + Excavator Lv 20.
  - Integrated into `CraftingSystem.getMatchingClassId` and `getCrafterPerks` with Keen Eye (+level% detection chance), Wide Search (4-tile radius from Lv 10), and Treasure Sense (+level% extra loot roll).
- **5. Verification (`test/milestone_perception_explorer.test.ts`)**:
  - Verified seeds 1–50 against pre-cache fingerprint fixture `test/fixtures/dungeon_determinism_pre_cache_seeds_1_50.json` (100% match).
  - Verified `rooms[i].id === i` invariant across all generated floors.
  - Validated 200 eligible floor generations averaging 1.510 caches per floor, with 0 on ineligible floors and no invalid room/tile placements.
  - Validated detection rolls at fixed seeds (Perception 0 at 0.04/0.06, Perception 50 at 0.54/0.56, Perception 50 + Explorer 15 at 0.69/0.71, 4-tile distance gate at Lv 10, unconditional stepping reveal).
  - Validated room entry training (+2 once per room, resetting on floor regeneration) and reveal training (+10 Perception, +15 Explorer).
  - Validated `hidden_cache` harvesting, Digging/Excavator/Explorer EXP grants, Treasure Sense extra loot draw, single-use depletion, and old-save backfill.
  - Extracted pure detection, room exploration, stepping, and node harvest bonus logic into shared helpers in `src/utils/perception.ts` (`computeDetectionChance`, `runDetectionTick`, `findStepReveals`, `findNewlyEnteredRooms`, `rollNodeBonuses`) utilized directly by both `MainScene` and tests without mock duplicates.
  - Trimmed determinism fixture `test/fixtures/dungeon_determinism_pre_cache_seeds_1_50.json` to `{ seed: sha256 }` only (52 lines) while preserving exact SHA-256 byte parity.
  - Production build: `npm run build` succeeds cleanly.

### Balance & Polish Pass, Part 1: Data Lint + Balance Simulation (2026-10-14)

**Resolved and shipped: Executed the balance measurement pass without gameplay retunes: cleaned 38 legacy skills to use default durations, preserved 4 explicit overrides with `durationOverrideReason`, added `test/data_lint.test.ts` global guard, implemented single-cast probe (`scripts/skill_probe.ts`), and implemented 85-class simulation (`scripts/balance_sim.ts`) across real and unlimited energy modes.**

- **0. Data Hygiene (`data/skills.json`, `src/types/game.ts`, `test/data_lint.test.ts`)**:
  - Removed `durationMs` from 38 legacy non-poison `applyStatus` effects matching default durations in `statusEffects.json`.
  - Preserved the 4 deliberate overrides (`trap_snare` slow 4000ms, `pinning_spear` slow 4000ms, `crippling_volley` slow 4000ms, `ignite` burn 6000ms) with `durationOverrideReason`.
  - Added `durationOverrideReason?: string` to `SkillEffectApplyStatus` and `SkillDef` in `src/types/game.ts`.
  - Added global guard `test/data_lint.test.ts` asserting: unique skill/class IDs, exactly 5 skills per combat class, valid status effect references, valid requirement targets across recursive `anyOf`/`oneOf`, `applyStatus.durationMs` only on poison or with `durationOverrideReason`, and non-empty `effects`, `ai`, and `description` for all 425 skills.
- **1. Single-Cast Probe (`scripts/skill_probe.ts`, `docs/balance/skill_probe.csv`)**:
  - Measured all 297 damage-dealing skills on a Lv 40 caster with 0 proficiencies against a 100,000-HP stationary dummy with fixed hit roll (0 procs).
  - Evaluated damage against `expected = effective base damage × multiplier` (base 6 for Katana weapon scaling, base 10 for Fire Staff spell scaling).
  - Produced `docs/balance/skill_probe.csv` (297 rows). 291 skills in-band (0.90–1.15). Identified the 6 out-of-band skills: 1 reactive counterattack (`riposte` dealt 0 due to no incoming attack) and 5 surplus energy dumps (`oblivion_strike`, `heavenly_decapitation`, `cataclysm`, `astral_annihilation`, `arcane_cataclysm`). Multi-hit skills divide cleanly without over-multiplying.
- **2. Class Simulation (`scripts/balance_sim.ts`, `docs/balance/class_sim.csv`)**:
  - Simulated all 85 combat classes across 3 fixed seeds (1, 2, 3) in a 90s fight (dt = 250ms) against 3 dummy enemies (100k HP, 0 dmg at range 1, 1.4, 3) and an ally held at 60% HP with timed poison.
  - Set requirement chain proficiencies to tier benchmark (novice 30, adept 50, expert 70, master 90, prestige 100).
  - Applied weapon selection rules (first weapon proficiency in chain for weapon scaling, conduit staff for magic, `druid_staff` for Druid line, `dark_staff` for Necromancer, `fist` for Brawler) and logged selected weapons per row.
  - Evaluated both `real` mode (base 0.5/s energy regen through per-frame engine loop) and `unlimited` mode (refill to 100 below 60 EN).
  - Produced `docs/balance/class_sim.csv` capturing `dps_real`, `dps_unlimited`, `hps_real`, `hps_unlimited`, `casts_real`, `casts_unlimited`, `en_spent_real`, and `seconds_until_energy_below_20`.
- **3. Verification**:
  - Global data lint test `test/data_lint.test.ts` passes 100%.
  - Full suite `npm test -- --quiet` passes all 130 test suites.
  - Production build `npm run build` succeeds cleanly.

### Balance & Polish Pass, Part 2: Weapon Scaling, Cheap Basic Casts, Harness Fixes & Ronin AI Self-Damage Engine Guard (2026-10-15)

**Resolved and shipped: Executed Balance Pass Part 2: fixed Greatsword scaling and 19 weapon rungs in `weapons.json`, added `data_lint` check 7, implemented cheap magic basic casts (cost ÷ 4) across all 11 schools, froze legacy filler costs in `scripts/skill_efficiency.ts`, fixed companion self-damage engine bug in `SkillSystem.ts` with dedicated test suite, updated simulation harness with chasing dummies and shield equips, excluded Brawler from tier medians, re-measured simulation/probe CSVs, and verified all 131 test suites.**

- **1. Behaviour Changes (Companion Self-Damage Guard in `src/systems/SkillSystem.ts`)**:
  - **Engine Guard**: In `SkillSystem.ts`, offensive `damage` effects can no longer target the caster or friendly party members when autocast by companion AI from defensive or support roles (e.g. `flowing_step`, `arcane_nova`, `holy_nova`).
  - If a damage effect receives a party member or caster as primary target, it automatically resolves to the nearest living enemy within `rangeTiles` (or `null` if none in range). Caster-centred area attacks (`center: "caster"`) continue to hit all valid enemies in radius without damaging friendlies.
  - Added targeted test suite `test/companion_self_damage_fix.test.ts` verifying all 3 skills through live AI execution: Ronin takes 0 self-damage on `flowing_step` while dummy takes damage; Arcane Initiate takes 0 self-damage on `arcane_nova` while area enemies are struck; Combat Medic heals ally on `holy_nova` while ally takes 0 damage and enemies in radius are struck.
  - **Ronin Diagnosis**: On commit `52fa4d1`, Ronin cast `flowing_step` defensively targeting himself every 7s, downing himself at ~15s in unlimited mode (resulting in only 4.0 DPS and 8 casts). With the engine fix, Ronin survives all 90s: unlimited casts rose from 8 to 73, and DPS rose from 4.0 to 55.0. Real mode casts: 6 casts, 35.1 DPS.
- **2. Weapon Scaling Fixes (`data/weapons.json`, `test/data_lint.test.ts`)**:
  - `greatswords`: Added `baseAccuracy: 0.6` and `levelBonus: { accuracyPerLevel: 0.004, damagePerLevel: 0.8 }` (0.57 DPS/lvl, aligning with 2H longswords and halberds).
  - Inherited base weapon `levelBonus` for all 19 crafted/advanced weapon rungs: `steel_sword`, `void_blade`, `steel_longsword_1h`, `steel_longsword_2h`, `void_longsword_1h`, `void_longsword_2h`, `steel_katana`, `void_katana`, `steel_greatsword`, `void_greatsword`, `steel_spear_1h`, `steel_halberd_2h`, `void_spear_1h`, `void_halberd_2h`, `steel_dagger`, `void_dagger`, `composite_bow`, `steel_crossbow`, `void_staff`, and `throwing_weapons` (serrated, heavy, reinforced, war).
  - Fixed `void_greatsword.proficiencyId` from `"longswords"` to `"greatswords"`.
  - Added Check 7 to `test/data_lint.test.ts` asserting all non-magic, non-offhand weapons have `levelBonus.damagePerLevel > 0`.
- **3. Cheap Basic Casts (`data/weapons.json`, `scripts/skill_efficiency.ts`, test suites)**:
  - Divided basic cast energy costs by 4 (rounded) across all 11 magic schools: Arcane, Water, Ice, Nature, Lightning, Holy, Dark: 20 -> 5 EN; Fire, Earth, Healing: 22 -> 6 EN; Wind: 14 -> 4 EN.
  - Set `levelBonus.energyCostReductionPerLevel` to 0.03 across all 11 schools (Math.max(1, ...) floor preserved).
  - In `scripts/skill_efficiency.ts`: Frozen legacy reference basic cast costs (20, 22, 14) so existing filler efficiency ratings remain invariant (0 filler skills flagged).
  - Updated 8 test suites hardcoding legacy 20/22 cast expectations (`milestone18`, `milestone19`, `milestone23`, `milestone27`, `milestone37`, `milestone47`, `milestone57`, `milestone_four_schools`, `healingStaffExpBugfix`).
- **4. Harness Fixes & Re-Measurement (`scripts/balance_sim.ts`, `docs/balance/class_sim.csv`)**:
  - Dummies now pursue at `moveSpeed: 90` with synchronous pathfinder resolution and per-tick updates (`dummy1`, `dummy2`, `dummy3`).
  - Guardian equipped with `short_swords` + `shields`.
  - All 1H classes with `shields` in their requirement chain now equip offhand `shields`.
  - Excluded `brawler` from tier medians and marked it `brawler (intended outlier)`.
  - Re-measured and committed `docs/balance/class_sim.csv` and `docs/balance/skill_probe.csv`.
- **5. Verification**:
  - Data lint `test/data_lint.test.ts`: PASS (all 7 checks).
  - Companion self-damage test `test/companion_self_damage_fix.test.ts`: PASS (all 3 cases).
  - Full test suite: `npm test -- --quiet` passes all 131 test suites cleanly.
  - Production build: `npm run build` succeeds cleanly.

### Stat Gains & Uncapped Attribute Scaling (STR, DEX, INT), Valerie Sidearm Conservation, and Sim Re-measurement (2026-10-16)

**Resolved and shipped: Implemented the owner's founding vision of linear uncapped per-level stat gains (Max HP, Max Critical HP, Max Energy, and in-combat Energy Regen) and core attributes (STR, DEX, INT) scaling physical, ranged physical, and magical damage/flat healing. Implemented Valerie's off-hand dagger lifecycle conservation across transitions/unequips with bag returns and class-change confirmation prompts. Extended class levels to 100 without artificial caps. Added Check 8 to `test/data_lint.test.ts`. Re-ran balance simulation, updated test suites, and verified 100% test pass rate.**

- **1. Linear Uncapped Stat Gains (`data/statGains.json`, `src/systems/StatGainsSystem.ts`, `src/entities/Player.ts`)**:
  - Derived, idempotent per-level stat calculation via `StatGainsSystem.calculateStatGains` invoked on character initialization, level up, class level up, and class unlocks.
  - Linear gains per category (all caps removed per owner direction):
    - **Weapon**: +0.5 Max HP, +0.25 Max Critical HP, +0.005 In-combat EN/s.
    - **Magic school**: +0.5 Max Energy, +0.02 In-combat EN/s.
    - **Profession / Gathering / Utility**: +0.1 Max HP, +0.05 Max Critical HP, +0.1 Max Energy.
    - **Class levels (1–100)**: +0.2 Max HP, +0.1 Max Critical HP, +0.002 In-combat EN/s.
  - Safe restoration on load (`Math.min(maxCriticalHp, snapshot.criticalHp)`), avoiding free critical HP on load.
  - Dynamic mid-run expansion (`isMidRun`): when Max HP / Critical HP / Max Energy increases mid-run, current values increase by the same amount.
  - `data_lint` Check 8: Every one of the 56 default proficiencies in `ProgressionSystem` is registered exactly once in `statGains.json` (assigned to weapon, magic, profession, or excluded).
- **2. Core Attributes: STR, DEX, INT Linear Scaling (`data/statGains.json`, `data/classes.json`, `src/systems/CombatSystem.ts`, `src/systems/SkillSystem.ts`)**:
  - Base attribute 1.0 for all characters.
  - Growth:
    - Melee weapons (+0.1 STR per level).
    - Ranged weapons (`bows`, `crossbows`, `throwing_weapons`: +0.1 DEX per level).
    - Magic schools (+0.1 INT per level).
    - `druid_staff`: +0.05 STR, +0.05 INT per level.
    - Class levels (combat classes): +0.02 to the class's `primaryAttribute` per level gained above level 1.
  - Multiplier: `1.0 + 0.02 * (attribute - 1.0)`.
  - Unified scaling hook in `SkillSystem.ts` (where `hitDamage` is finalized):
    - `scaling: "weapon"`: scales by `dexMultiplier` if `effectiveWeapon.category === 'ranged'`, else `strMultiplier`. Primary targets, cleave targets, radius area hits, chains, and lifesteal all receive the properly scaled hit damage.
    - `scaling: "spell"`: scales by `intMultiplier`.
    - Flat heals and shields (`healing_staff` basic heal, `heal.amount`, `healOverTime.amountPerTick`, `shield.shieldAmount`) scale with `intMultiplier`. Proportional heals (`heal.percent`), revives, and status ticks/DoTs remain exempt.
  - Primary attribute assigned to all 85 combat classes in `data/classes.json` (38 STR, 13 DEX, 34 INT); 9 crafting classes omitted.
- **3. Valerie Sidearm Conservation (`src/entities/Player.ts`, `src/ui/HUD.ts`)**:
  - Valerie retains her off-hand Dagger across floor transitions, Outpost visits, and save/load cycles.
  - When unequipping off-hand due to 2H weapon equipping or class switching, the unequipped item is returned directly to the character's inventory bag.
  - A persistent >=6s warning toast is displayed: `"{name}'s off-hand {item} was unequipped: {reason}"`.
  - Confirmation prompt when switching Valerie from Scout to a class unable to dual-wield sidearms: `"Switching Valerie to {Class} will unequip her off-hand Dagger. Continue?"`.
- **4. Verification & Testing**:
  - `test/attributesSystem.test.ts`: 7 targeted tests for uncapped STR/DEX/INT scaling, cleave scaling, and DoT exemption.
  - `test/valerieSidearmConservation.test.ts`: 4 targeted tests verifying dagger conservation across all lifecycle states.
  - `test/data_lint.test.ts`: Passes all 8 checks.
  - Full test suite: `npm test -- --quiet` passed all 134 test suites cleanly.
  - Production build: `npm run build` succeeds cleanly.

### Armor Mitigation, Armor Training Stat Gains, Weight Scaling & Gear Gaps (2026-10-16)

**Resolved and shipped: Implemented armor damage mitigation, linear stat and attribute gains for armor proficiencies (`light_armor`, `medium_armor`, `heavy_armor`), weight reduction on worn armor pieces scaling with armor training, dynamic mid-run encumbrance recalculation, 8 new crafted armor pieces closing starter and mid-tier equipment gaps across light, medium, and heavy armor, and comprehensive HUD stat/tooltip integration.**

- **1. Armor Rating & Mitigation Formula (`data/armors.json`, `src/types/game.ts`, `src/entities/Player.ts`, `src/systems/CombatSystem.ts`)**:
  - Added `armorRating` and `tier` (`'starter' | 'mid' | 'void'`) to `ArmorDef`. Every true armor piece (helmet or body) has an `armorRating`.
  - Effective rating calculation: $R_i = \text{armorRating} \times (1 + 0.02 \times \text{proficiencyLevel})$.
  - Mitigation formula: $\text{reduction} = \frac{R}{R + 100}$, where $R = \sum R_i$ across all worn armor pieces. No cap.
  - Applied to every enemy direct hit (melee, ranged, and spells) after evasion, parry, and block, and before shields and resilience.
  - Floor of 1 on mitigated damage if incoming direct damage is $\ge 1$.
  - DoTs, traps, reflect (Frost Thorns), fall damage, and self-inflicted damage remain strictly exempt from armor mitigation.
- **2. Armor Proficiency Stat Gains & Attribute Growth (`data/statGains.json`, `test/data_lint.test.ts`)**:
  - Created `"armor"` category in `data/statGains.json` granting +0.3 Max HP per proficiency level.
  - Moved `light_armor`, `medium_armor`, and `heavy_armor` out of `excluded` into `armor`.
  - Added attribute gains:
    - `light_armor`: +0.05 DEX per level.
    - `medium_armor`: +0.025 STR, +0.025 DEX per level.
    - `heavy_armor`: +0.05 STR per level.
  - `data_lint` Check 8 verified passing (all 56 proficiencies registered exactly once).
- **3. Worn Weight Reduction & Mid-Run Encumbrance Refresh (`src/entities/Player.ts`)**:
  - Each level of an armor proficiency reduces the carried weight of worn pieces of that class by 0.5% (floor at $0.5 \times$ original weight).
  - Only equipped armor is lightened; armor in bags weighs full catalog weight.
  - `recalculateDerivedStats()` invokes `this.updateEncumbrance()`, ensuring mid-run level-ups instantly recalculate carried weight and update encumbrance state.
- **4. Behavior Change: Boss Splash & Shard Hits Gated on rawDamage > 0 & Mitigated by Recipient**:
  - In `src/systems/CombatSystem.ts`, Boss Cleave shockwave (`member.takeDamage(splashDamage)`) and Glacial Sovereign shards (`member.takeDamage(shardDamage)`) now gate on `rawDamage > 0` (previously gated on `actualDamage > 0`), calculate splash/shard damage from the raw hit (`rawDamage * ratio`), and apply the **recipient's own** `applyArmorMitigation`.
  - If a reflect-shield on the primary target absorbs the full hit (`actualDamage` reaches 0), neighbors in range still take the cleave shockwave, mitigated by their own armor.
- **5. Gear Gaps Filled (`data/armors.json`, `data/armorsmithRecipes.json`)**:
  - Added 8 new armor pieces using existing gathered/dropped materials (`leather`, `wolf_pelt`, `ore`, `bone`, `orc_hide`, `undead_ashes`, `silk`):
    - Light: `padded_tunic` (starter body).
    - Medium: `reinforced_leather_helm` (starter helmet), `studded_leather_helm` (mid helmet), `studded_leather_armor` (mid body).
    - Heavy: `iron_greathelm` (starter helmet), `iron_plate_armor` (starter body), `steel_greathelm` (mid helmet), `steel_plate_armor` (mid body).
  - `hpBonus` follows strict tier and slot rules (Starter Helm: 15, Starter Body: 25; Mid Helm: 30, Mid Body: 50). Weight class governs rating vs. weight trade-offs.
  - All pieces include explicit 50/50 Max HP and Critical HP split descriptions and full salvage support through `CraftingSystem.getRecipeForGear`.
  - Heavy armor is now trainable from starter tier via `iron_greathelm` and `iron_plate_armor`.
- **6. HUD & Character Sheet Integration (`src/ui/HUD.ts`)**:
  - Character sheet displays `"Armor: R {effectiveRating} · −{reduction}% damage taken"` row beneath defenses (hidden when $R = 0$).
  - Paperdoll and inventory tooltips display `"Armor {rating} ({weightClass})"`.
  - Armor proficiency rows display `"+{X}% armor rating · −{Y}% worn weight"`.
- **7. Party Member `takeDamage` and Direct HP Reduction Classification Table**:

| Site | What it is | Armor |
|---|---|---|
| `CombatSystem.ts` L880 before mitigation | Enemy direct hit (Fortune's Shield Lv 30) | **Full Negation** (0 dmg, "LUCKY!" on `luckRng`) |
| `CombatSystem.ts` L875 `target.takeDamage(actualDamage)` | Enemy direct hit (melee, ranged or spell) | **Mitigated** |
| `CombatSystem.ts` L898 `member.takeDamage(splashDamage)` | Boss cleave shockwave | **Mitigated** (recipient's armor) |
| `CombatSystem.ts` L953 `member.takeDamage(shardDamage)` | Glacial Sovereign shards | **Mitigated** (recipient's armor) |
| `CombatSystem.ts` L2347 `member.takeDamage(reflectDamage)` | Frost Thorns reflect | Exempt |
| `Entity.ts` L650 `this.takeDamage(damage)` | Frostbite DoT tick (3 dmg / 1.5s) / generic DoT tick | Exempt |
| `MainScene.ts` `actor.takeDamage(dmg, 'Chest Trap')` | Blade chest trap (15% max HP) | Exempt (no armor mitigation, no Fortune's Shield) |

> **RNG Note (Checklist 11):** Puzzle Luck procs (on secret doors, locked chests, trap disarms, and puzzle loot) intentionally use `puzzleInteractionRng` (seeded `floorSeed * 61 + 4133` via `createPassiveRng`) rather than `Math.random` so puzzle runs remain deterministic. Do not replace with `Math.random`.
| `SkillSystem.ts` L793 `caster.hp -= cost` | Skill `hpCost` (self) | Exempt |
| `CombatSystem.ts` L1246 `onHitStatuses` | Enemy on-hit status proc site (triggered when `actualDamage > 0`) | Status roll via `statusRng` |
| `CombatSystem.ts` L1374, L1796, L2340 | Party hitting enemies | n/a |

- **8. Verification & Committed Evidence Logs**:
  - `test/armorProgressionMitigation.test.ts`: Automated end-to-end tests covering mitigation, exempt damage, wear EXP, stat/attribute gains, worn weight reduction, mid-run encumbrance flip, 8 recipe crafting/salvage, starter heavy armor training, "heavy doesn't dominate" data guard, and the reflect-shield splash cleave test.
  - Evidence committed:
    - `docs/evidence/armorProgressionMitigation.log`
    - `docs/evidence/data_lint.log`
    - `docs/evidence/gear_ladder_milestone.log`
    - `docs/evidence/milestone28.log`
    - `docs/evidence/milestone33.log`
    - `docs/evidence/milestone_armor_proficiency.log`
    - `docs/evidence/milestone58.log`
    - `docs/evidence/salvage.log`
    - `docs/evidence/crafting_mastery_apprentice.log`
    - `docs/evidence/craftingInventoryRouting.log`
    - `docs/evidence/statGainsAndClassLevel100.log`
    - `docs/evidence/milestone_second_boss.log`
  - Production build: `npm run build` succeeds cleanly.

### Class: Dragoon (Tier 2 Heavy-Armor Spear Line) (2026-10-17)

**Resolved and shipped: Implemented the Dragoon class directly per Director specification as the martial Tier 2 spear evolution alongside Storm Lancer. The prerequisite heavy armor system and starter iron gear are now utilized end-to-end to train heavy armor proficiency, unlock Dragoon, and scale Dragoon's signature attacks.**

- **1. Class Definition & Progression (`data/classes.json`)**:
  - `id`: `dragoon`, `name`: `Dragoon`, `tier`: `expert`.
  - Requirements (ANDed): `spears: 60`, `heavy_armor: 30`, `hoplite: 15`.
  - Fantasy: `"Armored dragon-knight who strikes from the sky"`.
  - Hidden skill bonus: `{ "resilience": 0.05 }`.
  - Primary attribute: `str` (assigned via `scripts/assign_primary_attribute.ts`).
  - Total classes: 94 → **95**; Combat classes: 85 → **86** (STR: 38 → **39**, DEX: 13, INT: 34); Crafting classes: 9.
- **2. The 5-Skill Kit (`data/skills.json`)**:
  - `drake_thrust` (Class Lv 1): 1.5× weapon damage + PB heavy (+0.15 per Heavy Armor level), 16 EN, 3 s CD, Range 1, AI rotation 30 (+0.4% efficiency vs `blade_strike`).
  - `iron_scales` (Class Lv 10): DT 0.7 for 6 s (self buff `damageTakenMultiplier: 0.7`, `durationMs: 6000`), 22 EN, 15 s CD, Range —, AI defensive 60.
  - `dragon_dive` (Class Lv 20): move `leap` + 2.2× weapon damage + PB heavy (+0.15), radius 1.5 around target, 30% stun chance (no `durationMs`), 28 EN, 10 s CD, Range 4, AI gapCloser 60.
  - `wyrmpiercer` (Class Lv 30): 2.6× weapon damage, line AoE (`maxTargets: 3`), 100% expose (no `durationMs`), 30 EN, 9 s CD, Range 1, AI rotation 60 (`condition: { "enemiesInRadius": 2 }`).
  - `highwind` (Class Lv 40): move `leap` + 3.6× weapon damage + PB heavy (+0.15), radius 2 around target, ×1.3 vs exposed targets (`requiresTargetStatus: { "status": "expose", "multiplier": 1.3 }`), 44 EN, 18 s CD, Range 5, AI finisher 85.
  - Total skills: 425 → **430**.
- **3. Balance Simulation (`scripts/balance_sim.ts`, `docs/balance/class_sim.csv`)**:
  - Dragoon row added deterministically with zero changes to any existing class rows:
    - `dragoon,expert,spears,60.7,122,0,0,10,41,208,2.8`
  - Peer expert melee comparisons:
    - `storm_lancer`: 60.6 real DPS
    - `knight`: 56.5 real DPS
    - `juggernaut`: 62.8 real DPS
  - New summary: Expert overall median 49.0 DPS, melee-only median 58.0 DPS.
- **4. Edited Tests**:
  - `test/data_lint.test.ts`: Updated combat class count assertion from 85 → 86.
  - `test/milestone49.test.ts`: In TEST 8, updated historical deferral check from asserting Dragoon absent to confirming Dragoon is implemented and present in `classes.json`.
- **5. Verification & Testing**:
  - `test/class_dragoon.test.ts`: 7 automated tests covering expected-table guards, durationMs checks, 5 unlock boundary permutations, end-to-end heavy armor leveling through real hits (`awardArmorWearExp('hit')`), PB heavy scaling normalized by `strMultiplier` (4.5 diff), Dragon Dive leap and target-centered radius 1.5 splash, Highwind 1.3× expose synergy, and 60s 3-enemy smoke test (4/5 skills cast).
  - Production build: `npm run build` succeeds cleanly.

### Bug Reports: In-Game Event Log, UI Dialog, and GitHub Reports Server (2026-10-17)

**Resolved and shipped: Built the client-side event log ring buffer, in-game bug reporting modal with F8 hotkey and crash prompt banner, and lightweight Node.js server to persist bug reports directly to a private GitHub repository via the GitHub Contents API without storing reports or credentials on Railway.**

- **1. In-Game Event Log (`src/systems/EventLog.ts`)**:
  - In-memory ring buffer holding up to 2,000 entries. Nothing written to disk per frame.
  - Entry structure: `{ t, at, floor, cat, msg, data? }`.
  - Categories: `session`, `floor`, `room`, `combat`, `damage`, `skill`, `equip`, `class`, `progression`, `item`, `craft`, `party`, `save`, `ui`, `error`.
  - Floor tracking with `setLocation(floor | 'Outpost')` stamping every entry with the current location.
  - Formatted text serialization via `toText()`: `[+00:12:03.512] F3 equip   Valerie: off-hand Daggers unequipped: Greatswords is two-handed`.
  - Item spam protection: `logItemTransaction()` aggregates rapid (<1s) same-entity, same-item transactions into a single running total.
  - Re-entrancy guard on console interception and crash prompt throttling (max once per 60s, triggered only by uncaught `window.onerror` / `unhandledrejection`).
- **2. Read-Only Bug Report Bundle (`src/systems/BugReport.ts`)**:
  - `buildLiveSnapshot()` creates a deep-copy snapshot of party members, progression, and outpost/stockpile fields without calling mutating scene snapshot methods or touching `GameState`.
  - Extracts both `liveSnapshot` and raw `lastSavedFile` (`localStorage['RPG_TRUE_GRIND_SAVE_V1']`).
  - Assembles `BugReportBundle` with short ID (`TG-XXXXXX`), build commit hash (`__APP_VERSION__`), build date (`__BUILD_DATE__`), browser/screen telemetry, session duration, and full event log.
- **3. "Report a Bug" UI Dialog (`src/ui/BugReportModal.ts`)**:
  - Triggered via F8 hotkey, HUD "Report Bug" button, and Title Screen "Report Bug" button.
  - Form includes "What happened?" (required, up to 2,000 chars with live counter), "What did you expect?" (optional), and category selector.
  - Submits via `POST /api/bug-report`. On failure (server unavailable or offline), immediately offers fallback JSON download of the exact bundle.
  - Non-blocking crash prompt banner (`⚠️ Something went wrong. Send a bug report?`) on uncaught errors with "Crash" pre-selected.
- **4. Production Node Server (`server/`)**:
  - Zero runtime dependencies (`server/index.js`, `server/staticHandler.js`, `server/reportHandler.js`).
  - `GET /api/health` returning `{ ok: true, version }` without leaking secrets.
  - `POST /api/bug-report` enforcing 2 MB stream cap while reading chunks (returns 413 immediately), IP rate limiting (5 reports per 10 minutes per IP using `X-Forwarded-For`), strict `application/json` check (415), sanitized commit message, and dual-file commit (`reports/YYYY-MM-DD/HHMMSS_<reportId>.json` and `.log`) via GitHub Contents API `PUT /repos/{owner}/{repo}/contents/{path}`.
  - **Sequential Writes & Collision Fix**: Writes the `.json` file first, then the `.log` sequentially. On a 409 Conflict, retries that PUT once after 500 ms. If the `.json` succeeds but `.log` fails, returns `{ ok: true, reportId }` to prevent losing reports while logging a server warning without credentials.
  - **UTC Paths**: Both date (`YYYY-MM-DD`) and time (`HHMMSS`) in the file path are derived from `toISOString()`.
  - **Rate Limit Map Cleanup**: Stale IPs whose timestamps have all expired are pruned during checks so memory cannot grow unbounded.
  - Static file serving with correct MIME types (`.js`, `.css`, `.png`, `.wasm`, `.svg`, etc.), SPA fallback to `dist/index.html`, and path traversal protection against `..` and encoded `%2e%2e` attempts (returns 403 Forbidden).
- **5. Behaviour Changes**:
  - `package.json`: Updated `"start": "node server/index.js"` (replacing `vite preview`) and added `"engines": { "node": ">=20" }` for Railway deployment with native `fetch`.
  - Vite config defines `__APP_VERSION__` (resolving `RAILWAY_GIT_COMMIT_SHA` -> git HEAD -> `'unknown'`) and `__BUILD_DATE__`.
- **6. Setup Guide (`docs/bug_reports_setup.md`)**:
  - Step-by-step non-developer instructions covering private repo creation, fine-grained PAT creation (Contents: Read and write), Railway environment variables (`GITHUB_REPORTS_TOKEN`, `GITHUB_REPORTS_REPO`), Railway start command verification (`npm start`), `/api/health` verification, and token renewal procedure.
- **7. Verification & Committed Evidence Logs**:
  - `test/event_log.test.ts`: Ring buffer bounds (2,000 kept), `toText()` with 7-char location column alignment, location stamping, item merging, console capture, re-entrancy, crash throttling.
  - `test/bug_report_bundle.test.ts`: Bundle field completeness, read-only snapshot guarantee, round-trip save restoration, and late-game bundle size measurement under realistic full-game conditions (full 4-member party, 25 item stacks each, 95 classes, full stockpile, 2,000 log entries -> 817,339 bytes / ~0.779 MB, well under the 1.5 MB threshold).
  - `test/event_log_instrumentation.test.ts`: 2H off-hand removal with reason, class change/cancel, level-ups, floor transitions, combat fight summary (1 per fight).
  - `test/server_bug_report.test.ts`: Valid report sequential GitHub dispatch, 409 Conflict retry (3 calls total), partial failure tolerance (.json 201 + .log 500 -> 200 OK), 2 MB stream capping (413), rate limiting (429), missing token (503), GitHub API failure (502), Content-Type enforcement (415), CORS absence, and authentic `sample_bug_report.log` capture from decoded PUT payload.
  - `test/server_static.test.ts`: `/api/health` check, MIME type delivery, SPA fallback, traversal rejection (403).
  - Evidence committed:
    - `docs/evidence/event_log.log`
    - `docs/evidence/bug_report_bundle.log`
    - `docs/evidence/event_log_instrumentation.log`
    - `docs/evidence/server_bug_report.log`
    - `docs/evidence/server_static.log`
    - `docs/evidence/sample_bug_report.log` (generated from real instrumentation and server log formatter)
    - `docs/evidence/full_suite.log` (141/141 test suites passed)
  - Production build: `npm run build` succeeds cleanly.

### Class Skill Rebalance, Part B: Per-Class Spell Multiplier & Tuning (2026-10-17)

**Resolved and shipped: Implemented `spellDamageMultiplier` on 28 combat caster classes, integrated class multiplier into basic spell attacks and skill spell scaling, updated UI display in loadout and knowledge base, validated determinism diff against 67efd5a, and verified single-target / pack progression medians.**

- **1. Data Definition & Validation (`data/classes.json`, `test/data_lint.test.ts`)**:
  - Added optional number `spellDamageMultiplier` (default 1.0) to 28 combat caster classes across Novice, Adept, Expert, Master, and Prestige tiers.
  - Healers (`medic`, `combat_medic`, `restoration_mage`, `cleric`), hybrid melee (`spellsword`, `battlemage`), and `archmage` intentionally left at 1.0.
  - Data lint rule (Check 9 in `test/data_lint.test.ts`) validates that any present `spellDamageMultiplier` is a number in $(0, 2]$.
- **2. Engine Integration (`src/entities/Player.ts`, `src/systems/CombatSystem.ts`, `src/systems/SkillSystem.ts`)**:
  - `Player.ts`: Added `classSpellDamageMultiplier: number = 1.0`. Evaluated in `recalculateDerivedStats` from active combat class definition (`classes.json`). `setActiveClass()` invokes `recalculateDerivedStats(true)` upon class swap or clear.
  - `CombatSystem.ts` (~L2226): In `executePlayerBasicAttack`, multiplied `attrMult` by `member.classSpellDamageMultiplier` when `isSpell` is true.
  - `SkillSystem.ts` (~L415): Multiplied `attrMult` by `caster.classSpellDamageMultiplier` when `effect.scaling === 'spell'`.
  - Non-scaling integrity preserved: heals, HoTs, shields, DoT ticks, reflect, and weapon-scaling damage remain strictly unaffected.
- **3. UI Display (`src/ui/HUD.ts`)**:
  - Displays `Spell damage ×<val>` on active class card in Outpost Loadout modal and Knowledge Base class details when multiplier $\neq 1.0$.
- **4. Combat Sim & Diff Verification (`scripts/balance_sim.ts`, `scripts/sim_diff.ts`, `scripts/sim_summary.ts`)**:
  - Diff check against baseline `67efd5a`: exactly 28 changed classes, 58 unchanged classes, 86 vs 86 rows. All 58 unchanged classes bit-for-bit identical across combat output metrics.
  - Single-target medians: Novice 71.1%, Adept 73.5%, Expert 74.9%, Master 75.0% (meeting 70–82% target band).
  - Prestige pack trimming: `elemental_sovereign` reduced from 208% to 162.0% (within 145–175% band); `archmage` at 145.2%.
- **5. Edited Tests**:
  - `test/attributesSystem.test.ts`: In Test 4, isolated INT attribute scaling by clearing active class before testing INT-only damage (22.0), and added explicit assertion verifying Ember Adept active applies 1.25× multiplier ($20 \times 1.10 \times 1.25 = 27.5$).
- **6. Verification & Committed Evidence Logs**:
  - `test/class_spell_multiplier.test.ts`: 6 test suites covering basic attack spell scaling, physical weapon non-scaling, skill spell damage scaling, non-scaling immunity for heals/shields/DoTs/reflect, active class switching recalculation, and UI text rendering.
  - `test/data_lint.test.ts`: All 9 data lint checks pass.
  - Evidence committed:
    - `docs/evidence/data_lint.log`
    - `docs/evidence/class_spell_multiplier.log`
    - `docs/evidence/balance_sim.log`
    - `docs/evidence/sim_summary.log`
    - `docs/evidence/sim_diff.log`
    - `docs/evidence/full_suite.log` (143/143 test suites passed)
  - Production build: `npm run build` succeeds cleanly.

### Glacial Caverns: Native Enemies, Frostbite Proc, Recalibrated Sovereign & Food Drops Wiring (2026-10-20)

**Resolved and shipped: Implemented the native Glacial Caverns (F16–20) enemy roster, generic `frostbiteChance` proc, Frost Troll elite with E6 recipe scroll, Glacial Sovereign recalibration (F20 boss), Glacial meat sources via butchering, and wired all uncalled Cooking drop rolls from `cookingConfig.json` into real runtime game paths.**

- **0. Food & Cooking Drop Rolls Wired (Item 0)**:
  - `CombatSystem.ts` (~L2930): On enemy defeat, rolls `ingredientDropChance` (12%), rolls `chefBonusRollFactor` (0.0035 * highest Chef level in party) to highest Chef's bag, applies 2% `peppercornSeedChance` swap on pepper results, and rolls `lostRecipeChanceByTier` (elite 5%, epic 5%, boss 20%).
  - `MainScene.ts` (~L3605): On gathering node harvest, foraging bushes roll 8% `herbRollChance` (thyme 40%, rosemary 35%, sage 25%) and separate 1% `saffronRollChance`; woodcutting trees roll 5% `cinnamonRollChance`.
  - RNG Isolation: Uses dedicated seeded RNG streams (`cookingLootRng` in CombatSystem and `cookingLootRollFn` / `cookingLootRng` in MainScene) so material harvest rolls are bit-for-bit identical kill-for-kill and harvest-for-harvest with cooking rolls on vs off.
  - Data Guard: `test/cooking_drops.test.ts` validates that all 8 config keys are active in `src/` outside `DataLoader.ts` and `types/game.ts`.

- **1. Native Glacial Commons (`data/enemies.json`, `data/dungeonConfig.json`)**:
  - `frostfang_stalker` (common): 40+20 HP, 8 dmg, 900ms interval, 105 speed, range 1, aggro 7, frostbite 15%, drops: bone (weight 2), wolf_claw (weight 1, rare). Corpse: skinning `wolf_pelt`, butchering `glacial_meat` (10% `prime_glacial_meat`). Cooking: `black_pepper` (weight 1).
  - `glacier_yeti` (common): 80+40 HP, 16 dmg, 1700ms interval, 70 speed, range 1, aggro 6, stun 10%, drops: bone (weight 2), steel_scrap (weight 1). Corpse: butchering `glacial_meat` (10% `prime_glacial_meat`). Cooking: `salt` (weight 2).
  - `ice_wraith` (common): 34+17 HP, 10 dmg, 1250ms interval, 80 speed, range 4, aggro 8, frostbite 20%, drops: ectoplasm (weight 2), glacial_essence (weight 1). Cooking: `black_pepper` (weight 2).
  - `rime_golem` (common): 95+47 HP, 6 dmg, 1600ms interval, 60 speed, range 1, aggro 6, slow 25%, drops: ore (weight 3), steel_scrap (weight 1). Cooking: `salt` (weight 2).
  - Region Pool (`glacial_caverns`): 70% Core (stalker 22, wraith 18, yeti 16, golem 14) / 30% Carry (cinder_hound 10, magma_brute 10, ash_wraith 10).
  - Stand-in Removal: `undead`, `skeleton_archer`, `spider`, and `skeleton` strictly removed from Glacial Caverns.

- **2. Generic Enemy Frostbite Proc (`src/systems/CombatSystem.ts`, `src/types/game.ts`)**:
  - Added `frostbiteChance?: number;` to `EnemyDef`.
  - Wired in enemy attack resolution (`CombatSystem.ts` ~L1130) applying canonical `frostbite` from `statusEffects.json` (4500ms duration, 1500ms interval, 3 dmg/tick = 2 DPS, 0.5 move speed).
  - Added DoT tick row to `takeDamage` table.

- **3. Glacial Elite: Frost Troll (`data/enemies.json`, `data/dungeonConfig.json`)**:
  - `frost_troll`: tier elite, 110+55 HP, 15 dmg, 1300ms interval, 85 speed, 5 RP (range 4–7), slow 20%.
  - Drops: steel_scrap [2,3], glacial_essence 1, rare orc_heavy_hide.
  - `lostRecipeScrolls: ["lost_recipe_frostbite_broth"]`: native source for E6 Frostbite Broth.
  - Configured as `glacial_caverns.eliteEnemyId`. Epic remains `void_knight`.

- **4. Glacial Sovereign Recalibration (`data/enemies.json`, `src/systems/CombatSystem.ts`, `scripts/calibrate_combat_sim.ts`)**:
  - Replaced inline 100% frostbite application with generic 25% canonical proc (`frostbiteChance: 0.25`), preserving Glacial Spike Nova cleave and permafrost shards.
  - Calibrated HP: 2400 HP + 1200 crit HP (3600 total EHP; 2:1 ratio).
  - Combat sim results: Band 3 party in Void gear achieves 100.0% win rate (ABOVE BAND / sim ceiling); Band 2 party achieves 3.2% win rate (MET, < 25% target).
  - Mean fight length: ~36.4s (vs ~29.2s for Magma Tyrant).

- **5. Behaviour Changes**:
  - Glacial Sovereign frostbite proc shifted from custom inline 100% object to 25% data-driven canonical proc.
  - Generalized `stunChance` in `CombatSystem.ts` to apply to any enemy with `stunChance` in data (magma_brute and glacier_yeti; Abyssal Colossus boss stun path remains dedicated).
  - `isEnemyAnimalType` and `isEnemyButcherEligible` in `MainScene.ts` made completely data-driven (reading `corpseHarvest.skinning` and `corpseHarvest.butchering` respectively with zero hardcoded ID fallback lists).
  - Cooking drop rolls (ingredient drops, chef party bonus, peppercorn swap, lost recipe scrolls, foraging herbs/saffron, woodcutting cinnamon) are now actively rolled in runtime paths.

- **6. Edited Tests**:
  - `test/milestone_second_boss.test.ts`: Updated Sovereign HP assertion from 420 + 210 to 2400 + 1200; updated combat test damage from 215 to 1205 to test critical HP transition; seeded Math.random for 25% frostbite check.
  - `test/milestone34.test.ts`: Updated elite classification in the 100-floor procedural generation enemy distribution assertion to recognize the new Glacial elite `frost_troll` (`espawn.enemyId === 'orc_warrior' || espawn.enemyId === 'frost_troll'`).

- **7. Verification & Committed Evidence Logs**:
  - `test/cooking_drops.test.ts`: Monte Carlo verification of all 7 cooking drop rules across 10,000 seeded kills and harvests.
  - `test/glacial_enemies.test.ts`: All 8 test suites pass (schema invariants, 70/30 pool weights, zero stand-ins, frostbite proc rates, butchering prime rate, Frost Troll E6 scroll, Sovereign calibration, determinism fixture, and data guards).
  - `scripts/recompute_glacial_supply.ts`: Headless simulation comparing c343c01 vs current commit over 50 seeds F16–20; bowstring (-100%) and spider_silk (-100%) flagged as expected removals.
  - `scripts/calibrate_combat_sim.ts`: Calibrated Sovereign danger simulation and sweep table.
  - `test/data_lint.test.ts`: Global data lint passes with all 10 checks green.
  - Committed logs:
    - `docs/evidence/cooking_drops.log`
    - `docs/evidence/glacial_enemies.log`
    - `docs/evidence/glacial_supply.log`
    - `docs/evidence/sovereign_calibration.log`
    - `docs/evidence/data_lint.log`
    - `docs/evidence/full_suite.log`


---

## Checklist 12: Character Appearance (2026-12-03)

- **Data & Contract (`data/appearance.json`)**: Added `skinTones`, `hairStyles`, `hairColors`, `outfitColors`, `defaults` (`hero`, `valerie`, `kaelen`, `barris`), and `fixed` (`["valerie"]`), loaded via `DataLoader.getAppearanceData()` and validated in `test/data_lint.test.ts`.
- **Appearance → art pipeline**: The four ID lists in `data/appearance.json` (`skinTones`, `hairStyles`, `hairColors`, `outfitColors`) are the stable contract for future sprite layers. Never rename or remove existing IDs; future sprite-layer asset paths or atlases should key directly off `{ skinTone, hairStyle, hairColor, outfitColor }`.
- **Save & Model (`src/utils/appearance.ts`, `src/entities/Player.ts`, `src/systems/GameState.ts`)**: Added `Player.appearance` and `CharacterSnapshot.appearance`. Roles are resolved by stable character ID (`getAppearanceRoleForCharacterId`), fixed roles always resolve from data, old saves migrate on load, and unknown IDs fall back to role defaults with an `EventLog` warning.
- **Drawing & Picker (`src/utils/appearanceCanvas.ts`, `src/utils/TextureGenerator.ts`, `src/ui/appearancePicker.ts`, `src/ui/HUD.ts`)**: Shared `drawAppearanceBust` renders 28×28 px map tokens (`ensureAppearanceTexture`), `#party-portrait-avatar-<i>` portraits, and the 96×96 px picker preview, with `player-avatar`/`companion-avatar` and role icons preserved as fallbacks.
