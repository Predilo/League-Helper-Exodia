# Arena Verification Checklist & Known Traps

Read this reference during **Stage 3 (7-Question Gate)** and **Stage 4 (Adversarial Skeptic Pass)** to avoid the most common false positives in League of Legends Arena research.

---

## 1. CommunityDragon Data Reading Rules

1. **1-Indexed Augment Level Arrays (`mValues[1..MaxLevel]`):**
   - In `cdragon/arena/en_us.json`, `dataValues` arrays use index `0` as a fallback and indices `1..MaxLevel` for live levels `Lv. 1 .. Lv. Max`.
   - **Never read past `MaxLevel`!** Example: `Heavy Hitter` (`id=181`) has `MaxLevel: 2.0` and `HealthPercent: [0.035, 0.035, 0.05, 0.07]` — live values are **`3.5%` (Lv. 1) and `5.0%` (Lv. 2)**. Index `3` (`7%`) is unreachable.
   - Example: `Apex Inventor` (`id=2`, `MaxLevel: 2.0`) is **`100` Item Haste (`50%` CDR) at Lv. 1** and **`300` Item Haste (`75%` CDR) at Lv. 2**.
   - Example: `Omni Soul` (`id=62`, `MaxLevel: 3.0`) is **`2 / 3 / 4` Dragon Souls** across Lv. 1–3 (not 3 at Lv. 1).
   - Example: `Goliath` (`id=41`, `MaxLevel: 3.0`) is **`+15% / +30% / +50%` HP**, **`+10% / +20% / +30%` AF**, **`+30% / +60% / +100%` Size**.

2. **Watch for Per-Missile vs Total Tooltip Traps:**
   - Example: `Magic Missile` (`id=133`) has `MaxHealthDamagePerMissile: 0.00334`, `NumberOfMissiles: 3`, `MaxHealthDamageTooltip: 1`, `Cooldown: 6`. That is `0.334% × 3 = 1.0%` Max HP true damage **TOTAL** per volley on a **`6.0s` per-cast CD** — NOT `1%` per missile and NOT triggered on every DoT tick.

3. **Check `DataValuesModeOverride.cherry` in `<champ>.bin.json`:**
   - Arena overrides live under `mSpell.DataValuesModeOverride.cherry`.
   - **Nerf examples:** Fiora passive halved (`3% + 4%/100 bAD` → `2% + 2%/100 bAD`, needing `4,900` bAD for 100% 1-Vital); Gragas E nerfed (`15–13s` CD, `25%` hit refund); Tahm Kench E grey health (`17%–47%`); Taric E flattened to `16s`; Vladimir passive nerfed (`AP→HP 160→130`, `HP→AP 3.33%→2%`).
   - **Buff examples:** Rammus Q (`+200%` MS, `150%` AP) & R (`100%` AP, `40s` CD); Kled `MountCD` cut `30.0s → 5.0s`; Kassadin all 4 abilities buffed; Aurelion Sol W CD halved.

4. **Arena Augment Pool (`arena/en_us.json` vs `v1/cherry-augments.json`):**
   - `arena/en_us.json` lists the core 225 Arena augments (`id < 1000`).
   - `v1/cherry-augments.json` contains all 600 entries, including newer Cherry augments (`374–397` like `Wild Fire`, `Spellcraft`, `Chroma Flux`) AND `id >= 1000` (`ARAM_*` / `kiwi/` icons like `Purist: Caster`, `Protein Shake`, `Double Tap`, `Titan's Resolve`). Always check both files and verify real-game footage when referencing `id >= 1000` or `374–397` augments.

---

## 2. Arena System-Rule Stress Tests (Q4)

Test every candidate against all 7 Arena mechanics:

| Arena System Mechanic | Exact Rule | What It Kills / Who Bypasses It |
|---|---|---|
| **Combo Breaker** | `5s` of **immobilizing** CC within `7s` → cleanse + `3s` CC immunity | Kills naive permastun loops (Gragas E, Zilean Q-only, Alistar). **Bypassed** by self-untargetability (Vlad W, Yi Q, Fizz E), stealth, and slows (Zilean 99% E). Polymorph (Silence+Disarm+Slow) does not reliably trigger it, but IS reduced by Tenacity. |
| **80% Escalating Grievous Wounds** | Arena GW items (`Morello`, `Mortal Reminder`, `Chempunk`) escalate `40% → 80%` GW after heavy healing under GW | Kills pure heal-tanks (e.g., Rengar `156%` double-W heal collapses to `31.2%`). **Bypassed** by shield loops, raw HP + shields (Kassadin/Ryze), and state/bar restores (Kled Skaarl remount). |
| **Reaper's Toll (`443090`)** | On-hit `%` Max-HP true damage that **permanently reduces Max HP** for the round | Kills pure HP bags without instant kill pressure (Sion HP, Tankzilla). |
| **Serpent's Fang (`226695`)** | Cuts shields by `35%–50%` | Punishes shield-only stalls (`Crack Open That Egg`, pure enchanter shields). |
| **Free Arcane Sweeper** | Built-in Arena trinket reveals/disables traps, boxes, shrooms | Limits pure Shaco box / Teemo shroom stalls. |
| **Ring of Fire** | Shrinks arena to tiny center circle (often zero bushes, `<500` range) | Breaks bush-dependent loops (Qiyana Perma-Grass) and long-range-only loops (`>600` Skilled Sniper, `>700` Diamond-Tipped Spear) in final circles. |
| **Item & Augment ICDs** | Hidden `Cooldown`, `SpellIDCD`, `CooldownPerSpellID`, `PerSpellLockout` | Always check raw JSON: `Puppeteer` (`3.0s` per-SpellID, Apex doesn't work), `Righteous Fury` (`3.0s` per-source), `Moonflair` (`0.3s/hit`, excludes dashes/blinks), `Ethereal Weapon` (`1.5s` per target, `HitCount: 1/2/3/4`). |

---

## 3. Historical Removals & Confirmed Traps (Do Not Re-Propose)

- **`Slow & Steady` (`id=250`):** Removed from Arena in Patch 26.15.
- **`ADAPt` Ryze:** `ADAPt` removed from Ryze's augment pool.
- **`Back to Basics` on Udyr / Elise / Jayce / Nidalee:** Blocked from rolling it.
- **`Jeweled Gauntlet` double-crit:** Abilities that natively crit (GP Q/E, Garen E, MF R, Lucian R, Samira R) cannot double-crit multiplicatively with JG or Vulnerability.
- **`Twin Mask` (`443080`):** Currently **DISABLED / out of Arena rotation** (`maps["30"]: false` in live Data Dragon) — ALWAYS verify `enabledOnMap30: true` via `fetch-live-arena-data.mjs --item` before citing any Arena item! (Even when enabled historically, Riot patched its infinite recursion.)
- **`Wordless Promise` (`4016`):** Nerfed `20% → 10%` AP/AH share; no longer recursive.
- **`Talisman of Ascension` + `Dawncore`:** Conflicting/disabled BMR conversion.
- **`Hellfire Hatchet` (`4017`):** Patch 26.4 gutted base Current-HP burn `15–37% → 7–21% (+0.05–0.15% * Lethality)`.
- **`Imperial Mandate` (`224005`):** Reworked to trigger **only on Immobilizing effects**, NOT slows (does not proc on Ashe W).
- **`Symphony of War` (`id=79`):** Reworked Lethal Tempo — no longer grants `+50` attack range.
- **`Knight's Vow` & `Spirit Link` on Warmog's Yuumi:** Redirected damage puts Yuumi in combat and constantly breaks Warmog's `4s` OOC timer.
- **`Dual Wield` on Jhin:** Bugged/bait interaction with Whisper's fixed AS conversion.
- **`Aim for the Head` (`id=336`):** Caps Crit Chance at `50%` (severe anti-synergy with `Sword of the Divine`).
- **`Unique: Manaflow` (Only ONE Tear item in Arena):** Base shop items (`Archangel's Staff`, `Manamune`, `Winter's Approach`) share `Unique: Manaflow` — you **cannot** buy multiple Tear items (`Muramana` + `Seraph's` / `Fimbulwinter`) together! Always pair your 1 chosen Tear item (`Muramana` with `ADAPt`, or `Seraph's` otherwise) with non-Manaflow Mana items (`Rod of Ages`, `Blackfire Torch`, `Malignance`, `Detonation Orb`, `Frozen Heart`).
