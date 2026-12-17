---
name: arena-exodia-research
description: Research, verify, and audit League of Legends Arena Exodia builds and superlative high-roll combinations on the current live patch. Use this skill whenever the user asks to find new Arena Exodias, high-roll builds, broken augment/item/champion combos, check whether a build still works on the current patch, investigate a King Nidhogg or YouTube/Reddit Arena combo, audit an existing Arena build list, or distinguish true Exodias from "just strong" or outdated builds — even if they don't explicitly say "research", "audit", or "Exodia".
---

# Arena Exodia Research & Verification

Find and verify **real, currently working** League of Legends Arena **Exodia** builds and **Superlative High-Roll** combinations. Never output theorized AI combos, outdated past-patch interactions, or "just strong" normal builds.

By default, return a **verified research report** cleanly separating **True Exodias**, **Superlative High-Rolls**, and **Rejected / Caveat Candidates**. Only modify `arena-exodia-builds.html` (or any other project file) when the user explicitly asks you to update it.

---

## Core Principle: Why This Process Exists

Arena research fails in predictable ways when agents skip verification:
1. **Stale patch memory:** Riot tweaks Arena augments, items, and champion overrides (`cherry`) every few patches (`Slow & Steady` removed in 26.15, `Hellfire Hatchet` gutted in 26.4, `ADAPt` removed from Ryze, `Imperial Mandate` reworked to immobilize-only).
2. **Hidden champion `cherry` overrides:** Summoner's Rift ratios lie in Arena — e.g., Fiora's passive is halved in Arena (`2% + 2%/100 bAD`, needing `4,900` bAD for a 1-Vital one-shot), while Rammus Q/R are massively buffed (`150%`/`100%` AP) and Kled's remount CD is cut `30s → 5s`.
3. **Misread CommunityDragon data & hidden ICDs:** Augment arrays are **1-indexed** (`mValues[1..MaxLevel]`), and tooltips hide per-spell lockouts (`Magic Missile` is `0.334% × 3 = 1.0%` TOTAL on a `6s` per-cast CD; `Puppeteer` has a `3s` `CooldownPerSpellID`; `Moonflair Spellblade` refunds `0.3s/hit`, not `0.5s`).
4. **Arena system rules:** **Combo Breaker**, **80% escalating Grievous Wounds**, **Reaper's Toll**, **Serpent's Fang**, **free Arcane Sweeper**, and **Ring of Fire** kill paper-only combos in real matches.
5. **Confirmation bias:** The agent that discovers a cool combo will unconsciously rationalize why it works. Separating **Discovery** from an **Adversarial Skeptic Verifier** eliminates 50–80% of false positives.

---

## Mandatory 5-Stage Pipeline

Follow all 5 stages in order. Do not skip Stage 1 or Stage 4.

### Stage 1 — Live Patch & Binary Grounding (Always First)
Before searching for combos, establish live ground truth using the bundled helper script `scripts/fetch-live-arena-data.mjs`:

1. Run `node skills/arena-exodia-research/scripts/fetch-live-arena-data.mjs --patch` to get the exact live Data Dragon version (e.g., `16.24.1` → Patch `26.24`).
2. Search the web for the official Riot Patch Notes for that exact patch (Arena balance changes, augment removals/reworks, item changes, and SR champion changes that carry into Arena).
3. If running inside this repository, inspect `arena-exodia-builds.html` (`BUILDS`, `REQUEST_BUILDS`, and `CAVEATS`) so you never duplicate already-covered builds or re-propose known patched interactions.

### Stage 2 — Multi-Source Proven Discovery (Zero Theorizing)
Spawn parallel discovery subagents (2–4 non-overlapping tracks, or run sequentially if subagents are unavailable) anchored in **real gameplay and community proof** — never invent combos on paper:

- **Primary Video Source:** **King Nidhogg** (`https://www.youtube.com/@KingNidhogg`, channel ID `UCOpXSpY3_kbXHCODrg5ed5Q`). Run `node skills/arena-exodia-research/scripts/fetch-live-arena-data.mjs --nidhogg` to fetch his latest uploads directly from YouTube RSS, and search `site:youtube.com "King Nidhogg" Arena` for recent viral high-rolls.
- **Secondary Proven Sources:** `r/LeagueArena` (recent patch threads), `arenasweats.lol/wiki/`, `wiki.leagueoflegends.com` (Arena pages), and other verified high-elo Arena creators (Vandiril, Solarbacca, etc.).
- See `references/sources-and-queries.md` for exact feed URLs and search patterns.

Every raw candidate exiting Stage 2 must include:
- Exact source link (YouTube video / Reddit thread / wiki page) + date/recency
- Claimed champion(s), core augments, and core items
- Claimed mechanism (why it supposedly breaks the game)

### Stage 3 — The 7-Question Verification Gate (Mandatory for Every Candidate)
Inspect every candidate's exact live binary data using `scripts/fetch-live-arena-data.mjs`:
- `--aug "<name or id>"` → checks `arena/en_us.json` AND `v1/cherry-augments.json`
- `--item "<name or id>"` → checks `v1/items.json` AND `items.cdtb.bin.json`
- `--champ "<ChampionId>"` → checks `<champ>.bin.json` including `DataValuesModeOverride.cherry`

Read `references/verification-checklist.md` for exact array-indexing rules and Arena system traps. Every candidate must have concrete, evidence-backed answers to **all 7 questions**:

1. **Q1 — Current Patch Existence:** Do all champions, augments, and items exist in the live patch, and are none removed, disabled on that champion, or mode-restricted?
2. **Q2 — Exact Live Binary Math & ICDs:** What are the exact live CDragon `dataValues` / `items.cdtb.bin.json` numbers (using `mValues[1..MaxLevel]` — never index `0` or values past `MaxLevel`), including hidden ICDs (`Cooldown`, `SpellIDCD`, `CooldownPerSpellID`, `PerSpellLockout`)?
3. **Q3 — Champion Arena (`cherry`) Overrides:** Does `<champ>.bin.json` (`DataValuesModeOverride.cherry`) nerf or buff the core ability/passive in Arena? Recompute the math with the Arena override, never Summoner's Rift numbers.
4. **Q4 — Arena System-Rule Stress Test:** Does any Arena mechanic break it in real matches?
   - **Combo Breaker** (`5s` immobilizing CC in `7s` → `3s` CC immunity)
   - **80% Escalating Grievous Wounds** (collapses pure heal-tanks)
   - **Reaper's Toll** (permanent round Max-HP shred — kills pure HP bags)
   - **Serpent's Fang** (shield shred)
   - **Free Arcane Sweeper** (reveals/disables traps, shrooms, boxes)
   - **Ring of Fire** (breaks bush-dependent or long-range-only loops in final circles)
   - **QSS / Zhonya's / Spellshields / Tenacity**
5. **Q5 — Classification Gate (Exodia vs. Superlative High-Roll vs. Reject):**
   - **True Exodia (`Extreme` / `OP`, 86–99):** Genuinely breaks game rules — infinite/exponential stat loop, `0s`/permanent untargetability or invulnerability, unavoidable `100%+` Max-HP deletion, or degenerate rule-bypass that wins through normal counterplay.
   - **Superlative High-Roll (`High-Roll`, 82–85):** Not an infinite loop and has real counterplay, **but** dramatically stronger than normal Arena builds and proven to warp/stomp lobbies when hit.
   - **REJECT (`<82`):** "Just strong" synergy, win-more Round 11 RNG, or generic stat-stick.
6. **Q6 — Real-World Proof & Patch-Gap Check:** Is there real gameplay proof (video/post/wiki)? If the clip is from an older patch, verify whether any patch since then nerfed or broke any piece.
7. **Q7 — Breakpoints, Conditions & Traps:** What exact augment level (`Lv. 2+`), stat threshold (e.g., Warmog's `1,350` bonus HP), or anti-synergy trap (e.g., `Knight's Vow` / `Spirit Link` breaking Warmog's, `Jeweled Gauntlet` not double-critting natively-critting spells) must the player know?

### Stage 4 — Separate Adversarial Skeptic Pass (Mandatory)
Spawn at least **one fresh Skeptic Verifier subagent** (never the same agent that discovered the candidates) whose **sole mandate is to try to DISPROVE** every candidate against Q1–Q7:
- Reject any candidate that fails Q1–Q4, lacks Q6 proof, or falls below Q5's bar — and record the exact rejection reason so it is never re-proposed.
- Fix any misread ratio, missing `Lv. 2+` tag, or overstated claim before output.
- If the user asked strictly for **True Exodias**, drop `<86` builds (or clearly quarantine `82–85` builds in a separate "Superlative High-Rolls" section, never mixed into Exodias).

### Stage 5 — Verified Report Output (and Optional HTML Update)
Present the final verified report using this structure:

```markdown
## Patch [X.Y] Live Grounding
- Live Data Dragon: [version] | Arena Patch Notes summary (relevant changes only)

## Verified True Exodias (86–99)  [if any survived]
### [Build Title] — [OP / Extreme / High (score)] | Difficulty: [Low..Very high]
- **Champions:** [list or Duo Role Split: Role 1 + Role 2]
- **Core:** [Augments (with Lv. tags if required) + Items]
- **Optional Amplifiers:** [list]
- **Chain:** [3–4 short arrows showing the exact loop/burst]
- **Live Patch [X.Y] Math & Proof:** [exact verified CDragon numbers + why it passes Q1–Q4]
- **Conditions, Counterplay & Traps:** [honest weaknesses + anti-synergies]
- **Sources:** [clickable YouTube / Reddit / CDragon links]

## Verified Superlative High-Rolls (82–85)  [if requested or relevant]
(Same card format)

## Rejected / Disproven Candidates
- **[Candidate]:** [exact live binary / Arena rule / patch reason it failed]
```

**Only when the user explicitly asks to update `arena-exodia-builds.html`:**
1. Verify every new champion, item, and augment icon URL returns `HTTP 200` against live Data Dragon (`versions[0]`) and CommunityDragon.
2. Add duo-dependent builds using the `duoRoles` split format (`Role 1 + Role 2` with per-role Core/Optional loadouts).
3. Run `node --check` on the extracted `<script>` block plus a data-integrity check (no missing keys, no duplicate IDs, no broken pivot links) before finishing.

---

## Keeping This Skill in Sync
Canonical Git-tracked source: `skills/arena-exodia-research/`
Synced Antigravity copy: `.agents/skills/arena-exodia-research/`

Whenever editing any file under `skills/arena-exodia-research/`, run:
```powershell
node skills/arena-exodia-research/scripts/sync-to-agents.mjs
```
