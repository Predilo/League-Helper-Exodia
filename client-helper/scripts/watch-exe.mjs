import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const root = path.resolve(import.meta.dirname, '..');
const watchTargets = ['src', 'electron', 'assets', 'index.html'];

let timer = null;
let building = false;
let queued = false;

function runBuild() {
  if (building) {
    queued = true;
    return;
  }
  building = true;
  console.log('\n[watch:exe] Rebuilding client-helper/binary/Client Tools.exe...');
  const child = spawn('npm.cmd', ['run', 'build:exe'], {
    cwd: root,
    stdio: 'inherit',
    shell: true,
  });
  child.on('exit', (code) => {
    building = false;
    console.log(
      code === 0
        ? '[watch:exe] Updated client-helper/binary/Client Tools.exe'
        : `[watch:exe] Build exited with code ${code}`
    );
    if (queued) {
      queued = false;
      runBuild();
    }
  });
}

function scheduleBuild(filename) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    console.log(`[watch:exe] Change detected: ${filename}`);
    runBuild();
  }, 600);
}

for (const target of watchTargets) {
  const full = path.join(root, target);
  if (!fs.existsSync(full)) continue;
  fs.watch(full, { recursive: true }, (_event, filename) => {
    scheduleBuild(filename || target);
  });
}

console.log('[watch:exe] Watching client-helper for changes to auto-update binary/Client Tools.exe...');
