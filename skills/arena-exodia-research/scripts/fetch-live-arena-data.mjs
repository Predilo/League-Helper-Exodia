#!/usr/bin/env node
/**
 * Deterministic live Riot Data Dragon, CommunityDragon & King Nidhogg RSS fetcher
 * for the arena-exodia-research skill.
 *
 * Usage:
 *   node fetch-live-arena-data.mjs --patch
 *   node fetch-live-arena-data.mjs --aug "Magic Missile"
 *   node fetch-live-arena-data.mjs --item "Puppeteer"
 *   node fetch-live-arena-data.mjs --champ Fiora
 *   node fetch-live-arena-data.mjs --nidhogg
 */

const args = process.argv.slice(2);
const flag = args[0];
const query = args.slice(1).join(' ').trim();

const fetchJson = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'arena-exodia-research/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.json();
};

const fetchText = async (url) => {
  const res = await fetch(url, { headers: { 'User-Agent': 'arena-exodia-research/1.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${url}`);
  return res.text();
};

if (!flag || flag === '--help' || flag === '-h') {
  console.log(`Usage:
  --patch             Show live Data Dragon version & CDragon Arena augment count
  --aug <name|id>     Inspect augment in arena/en_us.json & v1/cherry-augments.json
  --item <name|id>    Inspect Arena item in v1/items.json & items.cdtb.bin.json
  --champ <champId>   Inspect champion Arena (cherry) overrides in <champ>.bin.json
  --nidhogg           List latest 15 videos from King Nidhogg's YouTube RSS feed`);
  process.exit(0);
}

if (flag === '--patch') {
  const [versions, arena] = await Promise.all([
    fetchJson('https://ddragon.leagueoflegends.com/api/versions.json'),
    fetchJson('https://raw.communitydragon.org/latest/cdragon/arena/en_us.json')
  ]);
  console.log(`Live Data Dragon Version : ${versions[0]}`);
  console.log(`Recent DDragon Versions  : ${versions.slice(0, 5).join(', ')}`);
  console.log(`CDragon Arena Augments   : ${arena.augments?.length ?? 0}`);
  process.exit(0);
}

if (flag === '--aug') {
  if (!query) { console.error('Provide an augment name or numeric ID.'); process.exit(1); }
  const [arena, cherry] = await Promise.all([
    fetchJson('https://raw.communitydragon.org/latest/cdragon/arena/en_us.json'),
    fetchJson('https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/cherry-augments.json')
  ]);
  const qLower = query.toLowerCase();
  const isNum = /^\d+$/.test(query);

  const arenaMatches = (arena.augments || []).filter(a =>
    isNum ? String(a.id) === query : (a.name || '').toLowerCase().includes(qLower)
  );
  const cherryMatches = cherry.filter(a =>
    isNum ? String(a.id) === query : (a.nameTRA || '').toLowerCase().includes(qLower)
  );

  console.log(`=== arena/en_us.json (${arenaMatches.length} match(es)) ===`);
  for (const a of arenaMatches) {
    console.log(JSON.stringify({
      id: a.id,
      name: a.name,
      rarity: a.rarity,
      iconLarge: a.iconLarge,
      desc: a.desc,
      dataValues: a.dataValues
    }, null, 2));
  }

  console.log(`\n=== v1/cherry-augments.json (${cherryMatches.length} match(es)) ===`);
  for (const a of cherryMatches.slice(0, 5)) {
    console.log(JSON.stringify({
      id: a.id,
      nameTRA: a.nameTRA,
      rarity: a.rarity,
      augmentLargeIconPath: a.augmentLargeIconPath
    }, null, 2));
  }
  process.exit(0);
}

if (flag === '--item') {
  if (!query) { console.error('Provide an item name or numeric ID.'); process.exit(1); }
  const versions = await fetchJson('https://ddragon.leagueoflegends.com/api/versions.json');
  const ddVer = versions[0];
  const [items, bin, ddItems] = await Promise.all([
    fetchJson('https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/items.json'),
    fetchJson('https://raw.communitydragon.org/latest/game/items.cdtb.bin.json'),
    fetchJson(`https://ddragon.leagueoflegends.com/cdn/${ddVer}/data/en_US/item.json`)
  ]);
  const qLower = query.toLowerCase();
  const isNum = /^\d+$/.test(query);
  const matches = items.filter(it =>
    isNum ? String(it.id) === query : (it.name || '').toLowerCase().includes(qLower)
  );

  // Prefer items actively enabled on Map 30 (Arena), then Arena ID prefixes
  matches.sort((a, b) => {
    const mA = ddItems.data[String(a.id)]?.maps?.['30'] ? 0 : 1;
    const mB = ddItems.data[String(b.id)]?.maps?.['30'] ? 0 : 1;
    if (mA !== mB) return mA - mB;
    const score = id => (String(id).startsWith('44') || String(id).startsWith('22') || (id >= 4000 && id < 4100)) ? 0 : 1;
    return score(a.id) - score(b.id);
  });

  console.log(`=== v1/items.json + DDragon ${ddVer} Map 30 check (${matches.length} match(es), showing up to 4) ===`);
  for (const it of matches.slice(0, 4)) {
    const binEntry = bin[`Items/${it.id}`];
    const ddEntry = ddItems.data[String(it.id)];
    console.log(JSON.stringify({
      id: it.id,
      name: it.name,
      enabledOnMap30: Boolean(ddEntry?.maps?.['30']),
      priceTotal: it.priceTotal,
      description: it.description,
      binDataValues: binEntry?.mDataValues ?? null
    }, null, 2));
  }
  process.exit(0);
}

if (flag === '--champ') {
  if (!query) { console.error('Provide a champion ID (e.g. Fiora, Rammus, TahmKench).'); process.exit(1); }
  const slug = query.toLowerCase().replace(/[^a-z0-9]/g, '');
  const bin = await fetchJson(`https://raw.communitydragon.org/latest/game/data/characters/${slug}/${slug}.bin.json`);
  let found = 0;
  for (const [k, v] of Object.entries(bin)) {
    const cherry = v?.mSpell?.DataValuesModeOverride?.cherry;
    if (cherry) {
      found++;
      console.log(`\n=== CHERRY OVERRIDE: ${k} ===`);
      console.log(JSON.stringify(cherry, null, 2));
    }
  }
  if (found === 0) {
    console.log(`No DataValuesModeOverride.cherry found in ${slug}.bin.json (uses base SR spell values).`);
  }
  process.exit(0);
}

if (flag === '--nidhogg') {
  const xml = await fetchText('https://www.youtube.com/feeds/videos.xml?channel_id=UCOpXSpY3_kbXHCODrg5ed5Q');
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 15);
  console.log(`=== King Nidhogg Latest ${entries.length} Uploads ===`);
  for (const m of entries) {
    const block = m[1];
    const title = (block.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
    const videoId = (block.match(/<yt:videoId>([\s\S]*?)<\/yt:videoId>/) || [])[1] || '';
    const pub = ((block.match(/<published>([\s\S]*?)<\/published>/) || [])[1] || '').slice(0, 10);
    console.log(`${pub} | ${title} | https://www.youtube.com/watch?v=${videoId}`);
  }
  process.exit(0);
}

console.error(`Unknown flag: ${flag}. Use --help.`);
process.exit(1);
