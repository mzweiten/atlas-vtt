#!/usr/bin/env node
/**
 * Builds, typechecks, tests, commits, and pushes ONE Atlas VTT companion plugin
 * to its own dedicated branch on origin (e.g. plugin/atlas-5e-pc-sheet).
 *
 * Usage:
 *   node scripts/build-and-push-plugin.mjs atlas-5e-pc-sheet
 *   node scripts/build-and-push-plugin.mjs atlas-5e-encounter --no-push
 *   node scripts/build-and-push-plugin.mjs atlas-5e-action-wheel --dry-run
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ALLOWED_PLUGINS = new Set([
  'atlas-5e-pc-sheet',
  'atlas-5e-encounter',
  'atlas-5e-action-wheel',
]);

const args = process.argv.slice(2);
const plugin = args.find((a) => !a.startsWith('--'));
const dryRun = args.includes('--dry-run');
const noPush = args.includes('--no-push');
const branchArgIdx = args.indexOf('--branch');
const branch =
  branchArgIdx !== -1 && args[branchArgIdx + 1]
    ? args[branchArgIdx + 1]
    : `plugin/${plugin}`;

if (!plugin || !ALLOWED_PLUGINS.has(plugin)) {
  console.error(`Usage: node scripts/build-and-push-plugin.mjs <${[...ALLOWED_PLUGINS].join('|')}> [--branch <name>] [--no-push] [--dry-run]`);
  process.exit(1);
}

const repoRoot = process.cwd();
const pluginDir = path.join(repoRoot, 'plugins', plugin);
if (!fs.existsSync(pluginDir)) {
  console.error(`Plugin directory not found: ${pluginDir}`);
  process.exit(1);
}

function run(cmd, cmdArgs, cwd = repoRoot) {
  console.log(`\n> ${cmd} ${cmdArgs.join(' ')}`);
  if (dryRun) return;
  execFileSync(cmd, cmdArgs, { cwd, stdio: 'inherit', shell: process.platform === 'win32' });
}

// 1. Install, typecheck, test, and build the selected plugin.
run('npm', ['install', '--no-audit', '--no-fund'], pluginDir);
run('npm', ['run', 'typecheck'], pluginDir);
run('npm', ['test'], pluginDir);
run('npm', ['run', 'build'], pluginDir);

// 2. Verify ready-to-drop Obsidian plugin assets exist.
for (const file of ['main.js', 'manifest.json', 'styles.css']) {
  const full = path.join(pluginDir, 'dist', file);
  if (!dryRun && !fs.existsSync(full)) {
    console.error(`Missing built asset: ${full}`);
    process.exit(1);
  }
}

// 3. Switch to (or create) the dedicated plugin branch, commit, and push.
const existingBranch = (() => {
  try {
    execFileSync('git', ['rev-parse', '--verify', branch], { cwd: repoRoot, stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

if (existingBranch) {
  run('git', ['checkout', branch]);
} else {
  run('git', ['checkout', '-b', branch]);
}

run('git', ['add', `plugins/${plugin}`]);

let hasStaged = true;
if (!dryRun) {
  try {
    execFileSync('git', ['diff', '--cached', '--quiet'], { cwd: repoRoot });
    hasStaged = false;
  } catch {
    hasStaged = true;
  }
}

if (hasStaged) {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  run('git', ['commit', '-m', `build(${plugin}): update source & dist (${stamp})`]);
} else {
  console.log(`\nNo changes staged for plugins/${plugin}; skipping commit.`);
}

if (!noPush) {
  run('git', ['push', '-u', 'origin', branch]);
}

console.log(`\nDone: ${plugin} ${dryRun ? '(dry run)' : `ready on branch ${branch}`}.`);
