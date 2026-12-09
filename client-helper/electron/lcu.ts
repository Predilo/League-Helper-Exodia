import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface LcuCredentials {
  port: number;
  password: string;
  protocol: string;
  pid: number;
}

export interface LcuResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
}

const COMMON_LOCKFILE_PATHS = [
  'C:\\Riot Games\\League of Legends\\lockfile',
  'D:\\Riot Games\\League of Legends\\lockfile',
  'E:\\Riot Games\\League of Legends\\lockfile',
  'C:\\Program Files\\Riot Games\\League of Legends\\lockfile',
];

function parseLockfile(raw: string): LcuCredentials | null {
  const parts = raw.trim().split(':');
  if (parts.length < 5) return null;
  const pid = Number(parts[1]);
  const port = Number(parts[2]);
  const password = parts[3];
  const protocol = parts[4] || 'https';
  if (!Number.isFinite(port) || port <= 0 || !password) return null;
  return { pid, port, password, protocol };
}

/**
 * Discovers LCU credentials from LeagueClientUx.exe command line args on Windows,
 * falling back to common lockfile paths.
 */
export async function discoverLcuCredentials(): Promise<LcuCredentials | null> {
  // 1. Try querying LeagueClientUx.exe command line via PowerShell (works regardless of install drive)
  if (process.platform === 'win32') {
    try {
      const { stdout } = await execFileAsync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          "(Get-CimInstance Win32_Process -Filter \"Name='LeagueClientUx.exe'\" | Select-Object -First 1).CommandLine",
        ],
        { timeout: 3000, windowsHide: true }
      );

      const cmdLine = stdout.trim();
      if (cmdLine) {
        const portMatch = cmdLine.match(/--app-port=(\d+)/);
        const tokenMatch = cmdLine.match(/--remoting-auth-token=([^\s"]+)/);
        const pidMatch = cmdLine.match(/--app-pid=(\d+)/);
        if (portMatch && tokenMatch) {
          return {
            port: Number(portMatch[1]),
            password: tokenMatch[1],
            protocol: 'https',
            pid: pidMatch ? Number(pidMatch[1]) : 0,
          };
        }
      }
    } catch {
      // Fall through to lockfile check
    }
  }

  // 2. Fallback to common lockfile paths
  for (const lockfilePath of COMMON_LOCKFILE_PATHS) {
    try {
      if (fs.existsSync(lockfilePath)) {
        const raw = fs.readFileSync(lockfilePath, 'utf8');
        const creds = parseLockfile(raw);
        if (creds) return creds;
      }
    } catch {
      // Ignore unreadable lockfile
    }
  }

  return null;
}

export class LcuClient {
  private creds: LcuCredentials | null = null;
  private agent = new https.Agent({ rejectUnauthorized: false });

  setCredentials(creds: LcuCredentials | null) {
    this.creds = creds;
  }

  getCredentials(): LcuCredentials | null {
    return this.creds;
  }

  request<T = unknown>(
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    endpoint: string,
    body?: unknown
  ): Promise<LcuResponse<T>> {
    return new Promise((resolve) => {
      if (!this.creds) {
        resolve({ ok: false, status: 0, data: null });
        return;
      }

      const auth = Buffer.from(`riot:${this.creds.password}`).toString('base64');
      const payload = body !== undefined ? JSON.stringify(body) : undefined;

      const req = https.request(
        {
          hostname: '127.0.0.1',
          port: this.creds.port,
          path: endpoint.startsWith('/') ? endpoint : `/${endpoint}`,
          method,
          agent: this.agent,
          timeout: 2500,
          headers: {
            Authorization: `Basic ${auth}`,
            Accept: 'application/json',
            ...(payload !== undefined
              ? {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(payload),
                }
              : {}),
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (chunk: Buffer) => chunks.push(chunk));
          res.on('end', () => {
            const raw = Buffer.concat(chunks).toString('utf8');
            const status = res.statusCode ?? 0;
            let parsed: T | null = null;
            if (raw.length > 0) {
              try {
                parsed = JSON.parse(raw) as T;
              } catch {
                parsed = raw as unknown as T;
              }
            }
            resolve({
              ok: status >= 200 && status < 300,
              status,
              data: parsed,
            });
          });
        }
      );

      req.on('error', () => {
        resolve({ ok: false, status: 0, data: null });
      });

      req.on('timeout', () => {
        req.destroy();
        resolve({ ok: false, status: 0, data: null });
      });

      if (payload !== undefined) {
        req.write(payload);
      }
      req.end();
    });
  }
}

export function getConfigFilePath(userDataDir: string): string {
  return path.join(userDataDir, 'arena-helper-config.json');
}
