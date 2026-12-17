#!/usr/bin/env node
/**
 * Syncs the canonical Git-tracked skill folder:
 *   skills/arena-exodia-research/ -> .agents/skills/arena-exodia-research/
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(srcDir, '../..');
const dstDir = path.join(repoRoot, '.agents', 'skills', 'arena-exodia-research');

fs.rmSync(dstDir, { recursive: true, force: true });
fs.cpSync(srcDir, dstDir, { recursive: true });

console.log(`Synced skill cleanly:\n  From: ${srcDir}\n  To  : ${dstDir}`);
