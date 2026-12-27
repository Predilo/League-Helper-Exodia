import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import https from 'node:https';
import { spawn } from 'node:child_process';
import { app, shell } from 'electron';

const GITHUB_OWNER = 'Predilo';
const GITHUB_REPO = 'League-Helper-Exodia';
const LATEST_RELEASE_URL = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  downloadUrl: string | null;
  releaseNotes: string;
  canSelfUpdate: boolean;
  error?: string;
}

interface GitHubReleaseAsset {
  name?: string;
  browser_download_url?: string;
}

interface GitHubReleaseResponse {
  tag_name?: string;
  html_url?: string;
  body?: string;
  draft?: boolean;
  prerelease?: boolean;
  assets?: GitHubReleaseAsset[];
}

function parseSemver(raw: string): [number, number, number] {
  const cleaned = raw.trim().replace(/^v/i, '').split('-')[0];
  const parts = cleaned.split('.').map((n) => Number.parseInt(n, 10) || 0);
  return [parts[0] ?? 0, parts[1] ?? 0, parts[2] ?? 0];
}

function isNewerVersion(latest: string, current: string): boolean {
  const [lMaj, lMin, lPat] = parseSemver(latest);
  const [cMaj, cMin, cPat] = parseSemver(current);
  if (lMaj !== cMaj) return lMaj > cMaj;
  if (lMin !== cMin) return lMin > cMin;
  return lPat > cPat;
}

function fetchJson<T>(
  url: string
): Promise<{ data: T | null; error?: string }> {
  return new Promise((resolve) => {
    const req = https.get(
      url,
      {
        timeout: 8000,
        headers: {
          'User-Agent': 'Client-Tools-Updater',
          Accept: 'application/vnd.github+json',
        },
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          void fetchJson<T>(res.headers.location).then(resolve);
          return;
        }
        if (res.statusCode !== 200) {
          res.resume();
          resolve({
            data: null,
            error:
              res.statusCode === 403
                ? 'GitHub rate limit reached. Try again in a minute.'
                : `GitHub returned HTTP ${res.statusCode ?? 0}.`,
          });
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          try {
            resolve({
              data: JSON.parse(Buffer.concat(chunks).toString('utf8')) as T,
            });
          } catch {
            resolve({ data: null, error: 'Invalid response from GitHub.' });
          }
        });
      }
    );
    req.on('error', () =>
      resolve({ data: null, error: 'Could not reach GitHub. Check your internet.' })
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({ data: null, error: 'Update check timed out.' });
    });
  });
}

function downloadFile(url: string, destPath: string, redirects = 5): Promise<void> {
  return new Promise((resolve, reject) => {
    if (redirects < 0) {
      reject(new Error('Too many redirects while downloading update.'));
      return;
    }

    const req = https.get(
      url,
      {
        timeout: 60000,
        headers: { 'User-Agent': 'Client-Tools-Updater' },
      },
      (res) => {
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          downloadFile(res.headers.location, destPath, redirects - 1)
            .then(resolve)
            .catch(reject);
          return;
        }

        if (res.statusCode !== 200) {
          res.resume();
          reject(new Error(`Download failed (HTTP ${res.statusCode ?? 0}).`));
          return;
        }

        const fileStream = fs.createWriteStream(destPath);
        res.pipe(fileStream);
        fileStream.on('finish', () => {
          fileStream.close(() => resolve());
        });
        fileStream.on('error', (err) => {
          fileStream.close();
          try {
            fs.unlinkSync(destPath);
          } catch {
            // ignore
          }
          reject(err);
        });
      }
    );

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Update download timed out.'));
    });
  });
}

export async function checkForGitHubUpdate(): Promise<UpdateInfo> {
  const currentVersion = app.getVersion();
  const fallback: UpdateInfo = {
    currentVersion,
    latestVersion: currentVersion,
    updateAvailable: false,
    releaseUrl: `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`,
    downloadUrl: null,
    releaseNotes: '',
    canSelfUpdate: Boolean(process.env.PORTABLE_EXECUTABLE_FILE),
  };

  const { data: release, error } =
    await fetchJson<GitHubReleaseResponse>(LATEST_RELEASE_URL);
  if (!release || !release.tag_name || release.draft) {
    return {
      ...fallback,
      error: error ?? 'No published release found.',
    };
  }

  const latestVersion = release.tag_name.replace(/^v/i, '');
  const updateAvailable = isNewerVersion(latestVersion, currentVersion);
  const exeAsset = (release.assets ?? []).find((a) =>
    (a.name ?? '').toLowerCase().endsWith('.exe')
  );

  return {
    currentVersion,
    latestVersion,
    updateAvailable,
    releaseUrl: release.html_url || fallback.releaseUrl,
    downloadUrl: exeAsset?.browser_download_url ?? null,
    releaseNotes: (release.body ?? '').trim(),
    canSelfUpdate: Boolean(
      process.env.PORTABLE_EXECUTABLE_FILE && exeAsset?.browser_download_url
    ),
  };
}

/**
 * If running from portable `Client Tools.exe` and a `.exe` asset exists on the
 * GitHub Release, downloads the new binary to %TEMP%, swaps it in place after
 * this process exits, and relaunches automatically. Otherwise opens the release page.
 */
export async function installGitHubUpdate(
  info: UpdateInfo,
  onQuitBeforeSwap: () => void
): Promise<{ ok: boolean; mode: 'self-update' | 'browser'; error?: string }> {
  const portableExe = process.env.PORTABLE_EXECUTABLE_FILE;

  if (!portableExe || !info.downloadUrl) {
    await shell.openExternal(info.releaseUrl);
    return { ok: true, mode: 'browser' };
  }

  const tempExe = path.join(os.tmpdir(), 'Client-Tools-Update.exe');
  const scriptPath = path.join(os.tmpdir(), 'client-tools-apply-update.cmd');

  try {
    await downloadFile(info.downloadUrl, tempExe);

    const script = [
      '@echo off',
      'timeout /t 2 /nobreak >nul',
      ':retry',
      `move /y "${tempExe}" "${portableExe}" >nul 2>&1`,
      'if errorlevel 1 (',
      '  timeout /t 1 /nobreak >nul',
      '  goto retry',
      ')',
      `start "" "${portableExe}"`,
      'del "%~f0"',
      '',
    ].join('\r\n');

    fs.writeFileSync(scriptPath, script, 'utf8');

    const child = spawn('cmd.exe', ['/c', scriptPath], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });
    child.unref();

    onQuitBeforeSwap();
    return { ok: true, mode: 'self-update' };
  } catch (err) {
    return {
      ok: false,
      mode: 'self-update',
      error: err instanceof Error ? err.message : 'Update failed.',
    };
  }
}
