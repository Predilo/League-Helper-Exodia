# Primary Sources & Discovery Queries

Use these proven sources during **Stage 2 (Multi-Source Proven Discovery)**. Never invent combos from theory alone — anchor every candidate in at least one real gameplay clip, post, or wiki entry, then verify in live CDragon binary data.

---

## 1. Primary YouTube Creators
- **King Nidhogg (Primary):**
  - Channel: `https://www.youtube.com/@KingNidhogg`
  - Channel ID: `UCOpXSpY3_kbXHCODrg5ed5Q`
  - Direct RSS Feed: `https://www.youtube.com/feeds/videos.xml?channel_id=UCOpXSpY3_kbXHCODrg5ed5Q`
  - Helper command: `node skills/arena-exodia-research/scripts/fetch-live-arena-data.mjs --nidhogg`
  - Web search queries:
    - `site:youtube.com "King Nidhogg" Arena exodia OR broken OR infinite OR 100% 2026`
    - `site:youtube.com "King Nidhogg" "League Arena Gameplay" 2026`
- **Other High-Signal Creators (Secondary):**
  - **Vandiril** (Arena bug/math-break verifications): `site:youtube.com "Vandiril" Arena 2026`
  - **Solarbacca / high-elo OTPs** (champion-specific Arena math breaks): `site:youtube.com Arena "one shot" OR "exodia" <champion> 2026`

## 2. Community & Wiki Sources
- **r/LeagueArena:** `https://www.reddit.com/r/LeagueArena/new/`
  - Queries:
    - `site:reddit.com/r/LeagueArena exodia OR "high roll" OR "highroll" OR broken 2026`
    - `site:reddit.com/r/LeagueArena "<augment or champion>" Arena`
- **ArenaSweats Wiki:** `https://arenasweats.lol/wiki/`
  - Queries: `site:arenasweats.lol "<champion or augment>"`
- **League of Legends Wiki (Arena mode & champion pages):** `https://wiki.leagueoflegends.com/en-us/Arena_(League_of_Legends)`
  - Queries: `site:wiki.leagueoflegends.com Arena "<champion or augment>"`

## 3. Official Riot Live Data Endpoints (Used by `fetch-live-arena-data.mjs`)
- **Live Data Dragon Versions:** `https://ddragon.leagueoflegends.com/api/versions.json`
- **Live DDragon Champions / Items:** `https://ddragon.leagueoflegends.com/cdn/<ver>/data/en_US/{champion,item}.json`
- **Live CDragon Arena Augments (`id < 1000`):** `https://raw.communitydragon.org/latest/cdragon/arena/en_us.json`
- **Live CDragon Full Cherry/Kiwi Augment Table (600 entries):** `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json`
- **Live CDragon Items + Binary Item Calcs:**
  - `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/items.json`
  - `https://raw.communitydragon.org/latest/game/items.cdtb.bin.json`
- **Live CDragon Champion Binary (with `DataValuesModeOverride.cherry`):**
  - `https://raw.communitydragon.org/latest/game/data/characters/<champLower>/<champLower>.bin.json`
