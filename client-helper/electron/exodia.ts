import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { shell } from 'electron';

const REMOTE_HANDBOOK_URL =
  'https://raw.githubusercontent.com/Predilo/League-Helper-Exodia/main/arena-exodia-builds.html';

let cachedHandbookPath: string | null = null;

interface ExodiaBuildRaw {
  id?: string;
  title?: string;
  champs?: string[];
  duoRoles?: Array<{
    role?: string;
    champs?: string[];
  }>;
}

export interface ExodiaBuildMatch {
  id: string;
  title: string;
  url: string;
}

function normalizeChampToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

const METASRC_SLUG_OVERRIDES: Record<string, string> = {
  nunuwillump: 'nunu',
  nunu: 'nunu',
  monkeyking: 'wukong',
  wukong: 'wukong',
  renataglasc: 'renata',
};

/**
 * Converts a League champion display name (e.g. "Dr. Mundo", "Kai'Sa", "Bel'Veth",
 * "Twisted Fate") into a metasrc.com Arena URL slug.
 */
export function buildMetaSrcArenaUrl(championName: string): string {
  const compact = normalizeChampToken(championName);
  const override = METASRC_SLUG_OVERRIDES[compact];
  const slug =
    override ??
    championName
      .toLowerCase()
      .replace(/['’`.]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

  return `https://www.metasrc.com/lol/arena/champions/${slug}/build`;
}

function fetchText(url: string, redirects = 3): Promise<string | null> {
  return new Promise((resolve) => {
    if (redirects < 0) {
      resolve(null);
      return;
    }
    const req = https.get(
      url,
      {
        timeout: 8000,
        headers: { 'User-Agent': 'Client-Tools-Handbook-Sync' },
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          void fetchText(res.headers.location, redirects - 1).then(resolve);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      }
    );
    req.on('error', () => resolve(null));
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
  });
}

/**
 * Configures the local cache path in %APPDATA% and downloads the latest
 * arena-exodia-builds.html from GitHub in the background for standalone `.exe` users.
 */
export async function syncExodiaHandbook(userDataDir: string): Promise<boolean> {
  cachedHandbookPath = path.join(userDataDir, 'arena-exodia-builds.html');

  // If a local repo/adjacent handbook exists, no need to overwrite anything,
  // but we still refresh the cache in case the .exe is moved later.
  const html = await fetchText(REMOTE_HANDBOOK_URL);
  if (!html || !html.includes('const BUILDS = [')) {
    return fs.existsSync(cachedHandbookPath);
  }

  try {
    fs.mkdirSync(path.dirname(cachedHandbookPath), { recursive: true });
    fs.writeFileSync(cachedHandbookPath, html, 'utf8');
    return true;
  } catch {
    return fs.existsSync(cachedHandbookPath);
  }
}

/**
 * Resolves arena-exodia-builds.html: prefers a local repo/adjacent copy first,
 * falling back to the auto-synced copy in %APPDATA%\lol-arena-helper\.
 */
export function resolveExodiaHtmlPath(): string | null {
  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
  const candidates = [
    ...(portableDir
      ? [
          path.resolve(portableDir, 'arena-exodia-builds.html'),
          path.resolve(portableDir, '../arena-exodia-builds.html'),
          path.resolve(portableDir, '../../arena-exodia-builds.html'),
        ]
      : []),
    path.resolve(__dirname, '../../arena-exodia-builds.html'),
    path.resolve(__dirname, '../../../arena-exodia-builds.html'),
    path.resolve(process.cwd(), '../arena-exodia-builds.html'),
    path.resolve(process.cwd(), 'arena-exodia-builds.html'),
    ...(cachedHandbookPath ? [cachedHandbookPath] : []),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function extractJsArrayFromHtml(html: string, marker: string): ExodiaBuildRaw[] {
  const startIdx = html.indexOf(marker);
  if (startIdx === -1) return [];

  const arrayStart = html.indexOf('[', startIdx);
  if (arrayStart === -1) return [];

  // Walk brackets cleanly (respecting strings & escapes) to extract the exact JS array literal
  let depth = 0;
  let inString: '"' | "'" | '`' | null = null;
  let escaped = false;
  let arrayEnd = -1;

  for (let i = arrayStart; i < html.length; i++) {
    const ch = html[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (inString) {
      if (ch === '\\') {
        escaped = true;
      } else if (ch === inString) {
        inString = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inString = ch;
    } else if (ch === '[') {
      depth++;
    } else if (ch === ']') {
      depth--;
      if (depth === 0) {
        arrayEnd = i;
        break;
      }
    }
  }

  if (arrayEnd === -1) return [];

  try {
    const arraySource = html.slice(arrayStart, arrayEnd + 1);
    return new Function(`"use strict"; return (${arraySource});`)() as ExodiaBuildRaw[];
  } catch {
    return [];
  }
}

/**
 * Parses `const BUILDS = [...]` and `const REQUEST_BUILDS = [...]` from
 * arena-exodia-builds.html and returns all non-duo builds where the given
 * champion is listed in `build.champs`.
 */
export function findMainExodiaBuilds(
  champIdentifiers: string[]
): ExodiaBuildMatch[] {
  const htmlPath = resolveExodiaHtmlPath();
  if (!htmlPath) return [];

  const targetTokens = new Set(
    champIdentifiers.map(normalizeChampToken).filter(Boolean)
  );
  if (targetTokens.size === 0) return [];

  let html: string;
  try {
    html = fs.readFileSync(htmlPath, 'utf8');
  } catch {
    return [];
  }

  const sources: Array<{ marker: string; hashPrefix: 'build' | 'request' }> = [
    { marker: 'const BUILDS = [', hashPrefix: 'build' },
    { marker: 'const REQUEST_BUILDS = [', hashPrefix: 'request' },
  ];

  const baseFileUrl = pathToFileURL(htmlPath).toString();
  const matches: ExodiaBuildMatch[] = [];

  for (const { marker, hashPrefix } of sources) {
    const builds = extractJsArrayFromHtml(html, marker);
    for (const build of builds) {
      if (!build || typeof build.id !== 'string') continue;

      // Never open duo-required or supporting-duo builds
      if (Array.isArray(build.duoRoles) && build.duoRoles.length > 0) continue;

      const mainChamps = build.champs ?? [];

      const isMain = mainChamps.some((c) =>
        targetTokens.has(normalizeChampToken(c))
      );

      if (isMain) {
        matches.push({
          id: build.id,
          title: build.title || build.id,
          url: `${baseFileUrl}#${hashPrefix}/${encodeURIComponent(build.id)}`,
        });
      }
    }
  }

  return matches;
}

function findWindowsBrowserExe(): string | null {
  if (process.platform !== 'win32') return null;
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(localAppData, 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const exe of candidates) {
    if (exe && fs.existsSync(exe)) return exe;
  }
  return null;
}

/**
 * Opens each matching build URL in the user's browser as separate tabs in the
 * existing window while preserving the `#build/<id>` hash fragment.
 * (Windows ShellExecute strips `#hash` from `file://` URLs, so we launch the
 * browser executable directly with all URLs as arguments when available.)
 */
export async function openUrlsInBrowserTabs(urls: string[]): Promise<void> {
  if (urls.length === 0) return;

  const browserExe = findWindowsBrowserExe();

  if (browserExe) {
    const child = spawn(browserExe, ['--new-window', ...urls], {
      detached: true,
      stdio: 'ignore',
    });
    child.unref();
    return;
  }

  for (let i = 0; i < urls.length; i++) {
    await shell.openExternal(urls[i]);
    if (i < urls.length - 1) {
      await new Promise((r) => setTimeout(r, 180));
    }
  }
}

export async function openExodiaBuildsInTabs(
  matches: ExodiaBuildMatch[]
): Promise<void> {
  await openUrlsInBrowserTabs(matches.map((m) => m.url));
}
