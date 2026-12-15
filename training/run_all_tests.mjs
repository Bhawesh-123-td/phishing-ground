/**
 * Unified cross-shell JS verification runner for Phishing Ground — Cipher Desk.
 * Runs feature parity, ORT-Web parity, game core, and campaign/validation/AI suites.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const suites = [
  'training/test_parity.mjs',
  'training/test_ortweb_node.mjs',
  'training/test_game_core.mjs',
  'training/test_campaign.mjs',
];

let passed = 0;
for (const rel of suites) {
  console.log(`\n=== Running ${rel} ===`);
  const res = spawnSync(process.execPath, [path.join(root, rel)], {
    cwd: root,
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    console.error(`\nFAILED: ${rel} (exit code ${res.status ?? 1})`);
    process.exit(res.status || 1);
  }
  passed += 1;
}

console.log(`\nALL ${passed}/${suites.length} JS TEST SUITES PASSED.`);
