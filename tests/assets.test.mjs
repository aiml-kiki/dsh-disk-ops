import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, realpath, stat, symlink, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readAssetState, upsertLinks, updateLink, updateSettings, saveVersion, readPreview, assertAssetPath, discoverCandidates, readVersionPreview } from '../lib/core/assets.js';

async function fixture() {
  const base = await mkdtemp(join(tmpdir(), 'disk-assets-'));
  const workspace = join(base, 'workspace');
  const dataRoot = join(base, 'assets');
  await mkdir(workspace);
  return { base, workspace, dataRoot, roots: [workspace] };
}
const delivery = (path, session_id = 's1') => ({ path, session_id, relation: 'delivery', source: 'deliverables/presented', evidence_id: 'event:1', time: '2026-12-01T00:00:00.000Z' });

test('associations are many-to-many, idempotent, and user decisions survive history rebuilds', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'report.md');
  const candidate = { ...delivery(path), relation: 'candidate', source: 'mtime-window' };
  let state = await upsertLinks([candidate, delivery(path, 's2')], options);
  assert.equal(state.links.length, 2);
  const pending = state.links.find((link) => link.state === 'pending');
  await updateLink({ id: pending.id, state: 'rejected' }, options);
  await upsertLinks([candidate], options);
  const before = await stat(join(options.dataRoot, 'state.json'));
  state = await upsertLinks([candidate], options);
  const after = await stat(join(options.dataRoot, 'state.json'));
  assert.equal(state.links.find((link) => link.id === pending.id).state, 'rejected');
  assert.equal(before.ino, after.ino, 'unchanged evidence does not rewrite the atomic state file');
  assert.equal(state.links.length, 2);
  await assert.rejects(upsertLinks([{ ...candidate, state: 'confirmed' }], options), { code: 'unproven-link' });
  state = await updateLink({ id: pending.id, state: 'confirmed' }, options);
  assert.equal(state.links.find((link) => link.id === pending.id).resolved_by, 'user');
});

test('simultaneous settings and association mutations preserve both updates', async () => {
  const options = await fixture();
  await Promise.all([
    upsertLinks([delivery(join(options.workspace, 'a.txt'))], options),
    upsertLinks([delivery(join(options.workspace, 'b.txt'))], options),
    updateSettings({ tracking_enabled: false, workspace_ids: ['w1'] }, options),
  ]);
  const state = await readAssetState(options);
  assert.equal(state.links.length, 2);
  assert.equal(state.settings.tracking_enabled, false);
  assert.deepEqual(state.settings.workspace_ids, ['w1']);
});

test('corrupt and unknown-format state is retained rather than silently overwritten', async () => {
  const options = await fixture();
  await mkdir(options.dataRoot);
  const file = join(options.dataRoot, 'state.json');
  await writeFile(file, '{broken');
  await assert.rejects(upsertLinks([delivery(join(options.workspace, 'x'))], options), { code: 'asset-state-unavailable' });
  assert.equal(await readFile(file, 'utf8'), '{broken');
});

test('saved version is independent of later changes and accurately describes its capture time', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'report.md');
  await writeFile(path, 'old content');
  const version = await saveVersion({ path, session_id: 's1' }, options);
  assert.equal(version.bytes, 11);
  assert.match(version.sha256, /^[a-f0-9]{64}$/);
  assert.equal(version.kind, 'current-content');
  await writeFile(path, 'new content');
  assert.equal(await readFile(version.storage_path, 'utf8'), 'old content');
  assert.equal((await readAssetState(options)).versions.length, 1);
});

test('per-file and total version budgets reject without evicting or recording partial versions', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'small.txt');
  await writeFile(path, '123456');
  await updateSettings({ max_file_bytes: 5 }, options);
  await assert.rejects(saveVersion({ path }, options), { code: 'version-file-budget' });
  await updateSettings({ max_file_bytes: 10, max_total_bytes: 10 }, options);
  const first = await saveVersion({ path }, options);
  await assert.rejects(saveVersion({ path }, options), { code: 'version-total-budget' });
  assert.equal((await readAssetState(options)).versions.length, 1);
  assert.equal(await readFile(first.storage_path, 'utf8'), '123456');
});

test('parallel saves cannot both pass a shared space budget', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'small.txt');
  await writeFile(path, '123456');
  await updateSettings({ max_total_bytes: 10 }, options);
  const outcomes = await Promise.allSettled([saveVersion({ path }, options), saveVersion({ path }, options)]);
  assert.equal(outcomes.filter((item) => item.status === 'fulfilled').length, 1);
  assert.equal((await readAssetState(options)).versions.length, 1);
});

test('path reads reject outside roots, prefix lookalikes, symlink escapes and plugin state', async () => {
  const options = await fixture();
  const outside = join(options.base, 'outside.txt');
  await writeFile(outside, 'private');
  await assert.rejects(readPreview(outside, options), { code: 'path-outside-workspace' });
  const lookalike = options.workspace + '-other';
  await mkdir(lookalike);
  await writeFile(join(lookalike, 'x.txt'), 'private');
  await assert.rejects(readPreview(join(lookalike, 'x.txt'), options), { code: 'path-outside-workspace' });
  const alias = join(options.workspace, 'escape.txt');
  await symlink(outside, alias);
  await assert.rejects(readPreview(alias, options), { code: 'path-outside-workspace' });
  await assert.rejects(readPreview(alias, { ...options, allowedPaths: [alias] }), { code: 'path-outside-workspace' });
  await updateSettings({ workspace_ids: ['w1'] }, options);
  await assert.rejects(readPreview(join(options.dataRoot, 'state.json'), { ...options, roots: [options.base] }), { code: 'protected-path' });
  await assert.rejects(saveVersion({ path: join(options.dataRoot, 'state.json') }, { ...options, roots: [options.base] }), { code: 'protected-path' });
  const explicit = await realpath(outside);
  assert.equal((await readPreview(explicit, { ...options, allowedPaths: [explicit] })).text, 'private');
});

test('basic previews are bounded, never execute HTML and validate image bytes', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'report.html');
  await writeFile(path, '<script>alert(1)</script>');
  const html = await readPreview(path, options);
  assert.equal(html.kind, 'text');
  assert.match(html.text, /<script>/);
  const big = join(options.workspace, 'big.txt');
  await writeFile(big, 'x'.repeat(250_000));
  const preview = await readPreview(big, options);
  assert.equal(preview.text.length, 200_000);
  assert.equal(preview.truncated, true);
  const fakeImage = join(options.workspace, 'fake.png');
  await writeFile(fakeImage, '<svg onload="alert(1)">');
  assert.equal((await readPreview(fakeImage, options)).kind, 'unsupported');
  await assert.rejects(assertAssetPath(options.workspace, options), { code: 'not-a-file' });
});

test('history discovery requires selected workspace and actual activity windows, preserves concurrent ambiguity', async () => {
  const options = await fixture();
  const now = Date.parse('2026-12-05T00:00:00Z');
  const modified = now - 60_000;
  const path = join(options.workspace, 'report.txt');
  await writeFile(path, 'report');
  await utimes(path, modified / 1000, modified / 1000);
  const input = {
    workspaces: [{ id: 'w1', path: options.workspace }],
    sessions: [
      { id: 's1', workspace_id: 'w1', activity_windows: [{ start: modified - 1, end: modified + 1 }] },
      { id: 's2', workspace_id: 'w1', activity_windows: [{ start: new Date(modified - 1).toISOString(), end: new Date(modified + 1).toISOString() }] },
      { id: 's3', workspace_id: 'w1', created_at: new Date(modified - 100_000).toISOString() },
    ],
  };
  assert.equal((await discoverCandidates(input, { ...options, now })).links.length, 0);
  const result = await discoverCandidates({ ...input, settings: { workspace_ids: ['w1'] } }, { ...options, now });
  assert.equal(result.links.length, 2);
  assert.ok(result.links.every((link) => link.state === 'pending' && link.relation === 'candidate'));
  assert.deepEqual(new Set(result.links.map((link) => link.session_id)), new Set(['s1', 's2']));
});

test('discovery excludes old files, generated directories and escaped symlinks and reports bounded partial scans', async () => {
  const options = await fixture();
  const now = Date.now();
  for (const name of ['node_modules', '.git', 'build']) {
    await mkdir(join(options.workspace, name));
    await writeFile(join(options.workspace, name, 'generated.txt'), 'generated');
  }
  const old = join(options.workspace, 'old.txt');
  await writeFile(old, 'old');
  await utimes(old, (now - 40 * 86_400_000) / 1000, (now - 40 * 86_400_000) / 1000);
  const outside = join(options.base, 'outside');
  await mkdir(outside);
  await writeFile(join(outside, 'private.txt'), 'secret');
  await symlink(outside, join(options.workspace, 'linked-dir'));
  const input = { settings: { workspace_ids: ['w1'] }, workspaces: [{ id: 'w1', path: options.workspace }], sessions: [{ id: 's1', workspace_id: 'w1', activity_windows: [{ start: now - 50 * 86_400_000, end: now + 1000 }] }] };
  assert.equal((await discoverCandidates(input, { ...options, now })).links.length, 0);
  assert.equal((await discoverCandidates(input, { ...options, maxEntries: 1 })).partial, true);
});

test('invalid settings cannot silently expand scan scope or corrupt budgets', async () => {
  const options = await fixture();
  for (const patch of [{ max_total_bytes: -1 }, { tracking_enabled: 'yes' }, { workspace_ids: 'all' }, { unexpected: true }, { extra_roots: ['/'] }]) {
    await assert.rejects(updateSettings(patch, options), { code: 'invalid-settings' });
  }
  assert.equal((await readAssetState(options)).settings.max_total_bytes, 500_000_000);
});


test('saved version preview is registered, independent, bounded and hash verified', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'report.html');
  await writeFile(path, '<script>original</script>');
  const version = await saveVersion({ path }, options);
  await writeFile(path, 'replacement');
  const preview = await readVersionPreview(version.id, options);
  assert.equal(preview.kind, 'text');
  assert.equal(preview.text, '<script>original</script>');
  assert.equal(preview.verified, true);
  await assert.rejects(readVersionPreview('../state.json', options), { code: 'version-not-found' });
  await writeFile(version.storage_path, '<script>tampered</script>');
  await assert.rejects(readVersionPreview(version.id, options), { code: 'version-changed' });
});

test('saved version preview rejects a substituted storage-directory symlink', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'report.txt');
  await writeFile(path, 'original');
  const version = await saveVersion({ path }, options);
  const { rename, unlink } = await import('node:fs/promises');
  const original = join(options.dataRoot, 'versions');
  const moved = join(options.base, 'outside-versions');
  await rename(original, moved);
  await symlink(moved, original);
  await assert.rejects(readVersionPreview(version.id, options), { code: 'protected-path' });
});


test('orphaned copies count toward space budget and a redirected versions directory rejects saves', async () => {
  const options = await fixture();
  const path = join(options.workspace, 'report.txt');
  await writeFile(path, '123456');
  const directory = join(options.dataRoot, 'versions');
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'orphan'), '123456');
  await updateSettings({ max_total_bytes: 10 }, options);
  await assert.rejects(saveVersion({ path }, options), { code: 'version-total-budget' });
  assert.equal((await readAssetState(options)).versions.length, 0);
  const { rename } = await import('node:fs/promises');
  const moved = join(options.base, 'moved-versions');
  await rename(directory, moved);
  await symlink(moved, directory);
  await assert.rejects(saveVersion({ path }, options), { code: 'protected-path' });
});
