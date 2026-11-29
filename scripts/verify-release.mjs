#!/usr/bin/env node
/**
 * Post-pack / post-release audit.
 *
 *   node scripts/verify-release.mjs            # inspect the local tarball only
 *   node scripts/verify-release.mjs --final    # also require market/catalog/git in sync
 *
 * Keep this dependency-free: it must run before anything is installed.
 */

import { readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const final = process.argv.includes('--final');
const failures = [];

function check(ok, message) {
  if (ok) {
    console.log(`  ok   ${message}`);
  } else {
    console.error(`  FAIL ${message}`);
    failures.push(message);
  }
}

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${command} ${args.join(' ')} failed: ${result.stderr || result.stdout}`);
  return result.stdout;
}

const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const version = pkg.version;
const tarball = join(root, 'build', `dsh-disk-ops-${version}.tgz`);
console.log(`verify dsh-disk-ops@${version}`);
console.log(`tarball ${tarball}`);

try {
  await stat(tarball);
  check(true, 'tarball exists');
} catch {
  check(false, 'tarball exists');
  process.exit(1);
}

const entries = run('tar', ['-tzf', tarball]).trim().split('\n').filter(Boolean);
const docs = entries.filter((entry) => entry.startsWith('package/docs/')).sort();
const expectedDocs = [
  'package/docs/artifacts-0.2.png',
  'package/docs/dsh-0.2.png',
  'package/docs/home-0.2.png',
];
check(docs.length === expectedDocs.length && expectedDocs.every((name) => docs.includes(name)), 'only the 3 public docs are packaged');
const forbidden = entries.filter((entry) =>
  /package\/(src|tests|dist|node_modules)\//.test(entry)
  || /package\/docs\/(ui-|dsh-wireframe|dsh-integration|.*wireframes\.html)/.test(entry),
);
check(forbidden.length === 0, 'no internal drafts / source / tests in tarball');
if (forbidden.length > 0) console.error('       ' + forbidden.join('\n       '));

const patch = run('tar', ['-xOzf', tarball, 'package/cordis.patch.yml']);
const patchBody = patch.split('\n').filter((line) => !line.trim().startsWith('#')).join('\n');
check(!patchBody.includes('file://'), 'cordis.patch.yml has no file:// URL');
check(!patchBody.includes('/Users/'), 'cordis.patch.yml has no local absolute path');

const readme = await readFile(join(root, 'README.md'), 'utf8');
const images = [...readme.matchAll(/!\[[^\]]*\]\((docs\/[^)]+)\)/g)].map((match) => match[1]);
check(images.length > 0, 'README has public screenshots');
for (const image of images) {
  check(entries.includes(`package/${image}`), `README image packaged: ${image}`);
}

const textNames = ['README.md', 'PUBLISH.md', 'CHANGELOG.md', 'DESIGN.md', 'package.json'];
let text = '';
for (const name of textNames) {
  try { text += '\n' + run('tar', ['-xOzf', tarball, `package/${name}`]); } catch { /* optional */ }
}
check(!/\/Users\/pason|pason_kaggle|gemma-4-developer-agent|name-that-llm|santan2026/.test(text), 'package text has no real workspace paths/names');

if (final) {
  const market = JSON.parse(await readFile(join(root, 'market', 'index.json'), 'utf8'));
  const marketVersion = market?.plugins?.[0]?.versions?.[0]?.version;
  check(marketVersion === version, `market/index.json version is ${version}`);

  const catalog = await readFile(join(root, 'market', 'awesome-dsh-plugin.yml'), 'utf8');
  check(catalog.includes(`dsh-disk-ops-${version}.tgz`), `community catalog tarball points at ${version}`);
  check(catalog.includes(`releases/download/v${version}/`), `community catalog tarball uses tag v${version}`);

  const status = run('git', ['status', '--porcelain']).trim();
  check(status === '', 'git working tree is clean');
  if (status !== '') console.error(status);
}

if (failures.length > 0) {
  console.error(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log(`\nall checks passed${final ? ' (final)' : ''}`);
