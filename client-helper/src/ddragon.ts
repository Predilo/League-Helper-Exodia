import { ChampionEntry } from './types';

interface DDragonChampionRaw {
  id: string;
  key: string;
  name: string;
  image: {
    full: string;
  };
}

interface DDragonResponse {
  data: Record<string, DDragonChampionRaw>;
}

const FALLBACK_VERSION = '15.22.1';

export async function fetchChampions(): Promise<{
  version: string;
  champions: ChampionEntry[];
}> {
  let version = FALLBACK_VERSION;
  try {
    const versionsRes = await fetch(
      'https://ddragon.leagueoflegends.com/api/versions.json'
    );
    if (versionsRes.ok) {
      const versions = (await versionsRes.json()) as string[];
      if (Array.isArray(versions) && versions[0]) {
        version = versions[0];
      }
    }
  } catch {
    // Use fallback version
  }

  const champsRes = await fetch(
    `https://ddragon.leagueoflegends.com/cdn/${version}/data/en_US/champion.json`
  );
  if (!champsRes.ok) {
    throw new Error(`Failed to fetch champion catalog (${champsRes.status})`);
  }

  const payload = (await champsRes.json()) as DDragonResponse;
  const champions: ChampionEntry[] = Object.values(payload.data)
    .map((c) => ({
      id: Number(c.key),
      name: c.name,
      key: c.id,
      imageUrl: `https://ddragon.leagueoflegends.com/cdn/${version}/img/champion/${c.image.full}`,
    }))
    .filter((c) => Number.isFinite(c.id))
    .sort((a, b) => a.name.localeCompare(b.name));

  return { version, champions };
}
