// Makes the photos of a folder small, removes their hidden place and date, and uploads them to the private album.
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runAlbum, wranglerRunner } from './albumLib.mjs';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

process.exitCode = await runAlbum({
  argv: process.argv.slice(2),
  env: process.env,
  // npm runs scripts from the repository root; a relative folder is meant from where the command was typed.
  cwd: process.env.INIT_CWD ?? process.cwd(),
  repoRoot,
  log: console.log,
  error: console.error,
  run: wranglerRunner(repoRoot, spawn),
});
