# Atlas VTT — 5e PC Sheet

Companion Obsidian plugin living under `plugins/atlas-5e-pc-sheet/` that consumes Atlas VTT's public API (`atlas-vtt:api-ready`, `api.tokens.addMenuItem`, `api.dice.roll`) without modifying upstream Atlas VTT core files.

## Features
- **Compact Side Pane (`ItemView`)**: Quick-glance AC, Prof, Speed, Hit Dice, HP bar with quick damage/heal, Spell Slot & Pact Magic pips, tracked class features, Short/Long Rest buttons, and an **Expand Full Sheet** button.
- **Full PC Sheet Modal**: Tabbed editor covering *Overview* (identity, classes & multiclassing, ability scores, saving throws, skills), *Spells* (SRD 5.1 + Vault homebrew search/add, prepared toggle, slot casting), *Features & Feats* (SRD 5.1 auto-sync + Vault/custom entries with recharge counters), and *HP, Hit Dice & Rest*.
- **All 12 Core 5e (2014) Classes (SRD 5.1)**: Barbarian, Bard, Cleric, Druid, Fighter, Monk, Paladin, Ranger, Rogue, Sorcerer, Warlock, and Wizard.
- **Exact Multiclass Spellcasting & Pact Magic**: Standard 1st–9th slot table (PHB p. 165) plus separate Warlock Pact Magic slots (short-rest recharge).
- **Short & Long Rest Automation**: Spends multiclass hit dice with CON modifier, recovers `max(1, floor(totalLevel / 2))` hit dice on long rest (largest first), and resets slots/features by recharge tag.
- **Vault Homebrew Folders**: Drop Markdown notes with YAML frontmatter in your configured folders (`5e/Spells`, `5e/Feats`, `5e/Features`, `5e/Classes`) to mix custom content seamlessly with SRD 5.1.

## Build & Test
```bash
cd plugins/atlas-5e-pc-sheet
npm install
npm run typecheck
npm test
npm run build
```
Copy `dist/main.js`, `dist/manifest.json`, and `dist/styles.css` into `<vault>/.obsidian/plugins/atlas-5e-pc-sheet/`.

## Homebrew Note Examples
**Spell (`5e/Spells/My Spell.md`)**:
```yaml
---
name: Frost Lance
level: 1
school: Evocation
casting_time: 1 action
range: 60 feet
duration: Instantaneous
concentration: false
ritual: false
classes: [sorcerer, wizard]
damage: 2d6 cold
---
Hurl a shard of ice at a target you can see within range.
```

**Feat / Feature (`5e/Feats/My Feat.md`)**:
```yaml
---
name: Tactical Reflexes
max_uses: 2
recharge: short
---
When you roll initiative, you may spend a use to swap with a willing ally.
```

## Upstream Compatibility CI
`.github/workflows/pc-sheet-compat.yml` runs on every PR to:
1. Check clean mergeability against upstream `atlas-vtt/atlas-vtt` (`beta` and `main`).
2. Verify the public Atlas API hooks remain intact.
3. Typecheck, run the Vitest rules suite, build `dist/{main.js,manifest.json,styles.css}`, and upload the ready-to-drop plugin artifact.
