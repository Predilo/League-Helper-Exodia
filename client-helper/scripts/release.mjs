import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

const GITHUB_OWNER = 'Predilo';
const GITHUB_REPO = 'League-Helper-Exodia';
const clientHelperDir = path.resolve(import.meta.dirname, '..');
const repoRoot = path.resolve(clientHelperDir, '..');
const pkgPath = path.join(clientHelperDir, 'package.json');
const exePath = path.join(clientHelperDir, 'binary', 'Client Tools.exe');

const bumpKind = process.argv[2] || 'patch'; // patch | minor | major

function run(cmd, args, cwd = repoRoot, extraEnv = {}) {
  const isNpm = cmd === 'npm';
  const res = spawnSync(isNpm && process.platform === 'win32' ? 'npm.cmd' : cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: isNpm && process.platform === 'win32',
    env: { ...process.env, ...extraEnv },
  });
  if (res.status !== 0) {
    throw new Error(`Command failed: ${cmd} ${args.join(' ')} (exit ${res.status})`);
  }
}

function bumpVersion(current, kind) {
  const parts = current.split('.').map((n) => Number.parseInt(n, 10) || 0);
  let [maj, min, pat] = [parts[0] ?? 1, parts[1] ?? 0, parts[2] ?? 0];
  if (kind === 'major') {
    maj += 1;
    min = 0;
    pat = 0;
  } else if (kind === 'minor') {
    min += 1;
    pat = 0;
  } else {
    pat += 1;
  }
  return `${maj}.${min}.${pat}`;
}

function getGitHubToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();

  try {
    const out = execFileSync('git', ['credential', 'fill'], {
      input: 'protocol=https\nhost=github.com\n\n',
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const match = out.match(/^password=(.+)$/m);
    if (match && match[1]) return match[1].trim();
  } catch {
    // Ignore
  }
  return null;
}

async function createGitHubRelease(tag, version, notes) {
  const token = getGitHubToken();
  if (!token) {
    console.warn(
      '[release] No GitHub token found in env or git credential manager. Opening GitHub Releases page...'
    );
    const url = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/new?tag=${encodeURIComponent(
      tag
    )}&title=${encodeURIComponent(`Client Tools ${tag}`)}`;
    spawnSync('cmd.exe', ['/c', 'start', '', url], { stdio: 'ignore' });
    return;
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Client-Tools-Release-Script',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  console.log(`[release] Creating GitHub Release ${tag}...`);
  const createRes = await fetch(
    `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases`,
    {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tag_name: tag,
        name: `Client Tools ${tag}`,
        body: notes || `Release ${tag}`,
        draft: false,
        prerelease: false,
      }),
    }
  );

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(
      `GitHub release creation failed (HTTP ${createRes.status}): ${errText}`
    );
  }

  const release = await createRes.json();
  const uploadBase = String(release.upload_url).replace(/\{[^}]+\}$/, '');
  const uploadUrl = `${uploadBase}?name=${encodeURIComponent('Client Tools.exe')}`;

  console.log(`[release] Uploading Client Tools.exe to ${tag}...`);
  const exeBytes = fs.readFileSync(exePath);
  const uploadRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      ...headers,
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(exeBytes.length),
    },
    body: exeBytes,
  });

  if (!uploadRes.ok) {
    const errText = await uploadRes.text();
    throw new Error(
      `Asset upload failed (HTTP ${uploadRes.status}): ${errText}`
    );
  }

  const uploaded = await uploadRes.json();
  console.log(`[release] Published ${release.html_url}`);
  console.log(`[release] Direct EXE download: ${uploaded.browser_download_url}`);
}

async function main() {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const prevVersion = pkg.version || '1.0.0';
  const nextVersion = bumpVersion(prevVersion, bumpKind);
  const tag = `v${nextVersion}`;

  // Grab the triggering commit's subject for release notes
  let commitSummary = `Client Tools ${tag}`;
  try {
    commitSummary = execFileSync('git', ['log', '-1', '--pretty=%s'], {
      cwd: repoRoot,
      encoding: 'utf8',
    }).trim();
  } catch {
    // ignore
  }

  console.log(`[release] Bumping version ${prevVersion} -> ${nextVersion}`);
  pkg.version = nextVersion;
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

  console.log('[release] Building portable client-helper/binary/Client Tools.exe...');
  run('npm', ['run', 'build:exe'], clientHelperDir);

  if (!fs.existsSync(exePath)) {
    throw new Error(`Expected built executable at ${exePath}`);
  }

  console.log(`[release] Committing version bump & tagging ${tag}...`);
  run('git', ['add', 'client-helper/package.json'], repoRoot);
  run(
    'git',
    ['commit', '--no-verify', '-m', `Release ${tag}`],
    repoRoot,
    { SKIP_RELEASE_HOOK: '1', SKIP_EXE_BUILD: '1' }
  );
  run('git', ['tag', '-a', tag, '-m', `Release ${tag}`], repoRoot);
  run('git', ['push', 'origin', 'main', tag], repoRoot);

  await createGitHubRelease(tag, nextVersion, commitSummary);
}

main().catch((err) => {
  console.error('[release] Failed:', err.message || err);
  process.exit(1);
});
