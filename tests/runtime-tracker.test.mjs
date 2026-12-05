import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, realpath, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startAssetTracking } from '../lib/core/runtime-tracker.js';

async function fixture(t) {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'disk-tracker-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, 'result.md');
  await writeFile(file, '# result');
  const callbacks = new Map(); const watchers = []; const links = []; const scans = []; const invalidations = [];
  const settings = { tracking_enabled: true, workspace_ids: ['w1'], history_days: 30 };
  const ctx = { get: () => ({ get: () => root }), on(name, callback) { callbacks.set(name, callback); return () => callbacks.delete(name); } };
  const tracker = startAssetTracking(ctx, {
    getSettings: async () => settings,
    loadIndex: async () => ({ ok: true, workspaces: [{ id: 'w1', path: root }] }),
    discover: async (input) => scans.push(input), persistLinks: async (items) => links.push(...items), invalidate: () => invalidations.push(true),
    watch(path, options, callback) { const w = { path, options, callback, closed: false, on() {}, close() { this.closed = true; } }; watchers.push(w); return w; },
    debounceMs: 5, pollMs: 60000,
  });
  t.after(() => tracker.dispose());
  await tracker.refresh();
  const session = { id: 's1', header: { cwd: '/wrong' } };
  const emit = (type, data, seq) => callbacks.get('session/event')?.(session, { type, data, seq, time: Date.now() });
  return { root, file, settings, callbacks, tracker, watchers, links, scans, invalidations, emit };
}

test('host event pairs a successful write using dynamic cwd, but ignores reads, shell, failed and dangling writes', async (t) => {
  const f = await fixture(t);
  f.emit('tool/call', { name: 'write', callId: 'a', arguments: JSON.stringify({ file_path: 'result.md' }) }, 1);
  f.emit('tool/result', { message: { source: { callId: 'a' }, content: [], isError: false } }, 2);
  for (const [id, name, error] of [['b', 'read', false], ['c', 'bash', false], ['d', 'write', true]]) {
    f.emit('tool/call', { name, callId: id, arguments: JSON.stringify({ path: 'result.md' }) }, id.charCodeAt(0));
    f.emit('tool/result', { message: { source: { callId: id }, content: [], isError: error } }, id.charCodeAt(0) + 10);
  }
  f.emit('tool/call', { name: 'write', callId: 'pending', arguments: '{"path":"result.md"}' }, 200);
  await f.tracker.refresh();
  assert.equal(f.links.length, 1);
  assert.equal(f.links[0].path, f.file);
  assert.equal(f.links[0].relation, 'modified');
  assert.equal(f.links[0].state, 'confirmed');
  assert.equal(f.links[0].session_id, 's1');
});

test('file watcher schedules discovery without inventing an attributed relationship and disposes resources', async (t) => {
  const f = await fixture(t);
  const before = f.scans.length;
  f.watchers[0].callback('change', 'result.md');
  await new Promise((resolve) => setTimeout(resolve, 20));
  await f.tracker.refresh();
  assert.ok(f.scans.length > before);
  assert.equal(f.links.length, 0);
  f.tracker.dispose();
  assert.equal(f.callbacks.size, 0);
  assert.ok(f.watchers.every((watcher) => watcher.closed));
  assert.equal(f.tracker.status().coverage, 'stopped');
});

test('pause stops watchers and prevents relationships; resuming backfills selected workspace', async (t) => {
  const f = await fixture(t);
  f.settings.tracking_enabled = false;
  await f.tracker.refresh();
  f.emit('deliverables/presented', { files: [{ path: 'result.md' }] }, 1);
  await f.tracker.refresh();
  assert.equal(f.links.length, 0);
  assert.ok(f.watchers.every((watcher) => watcher.closed));
  assert.equal(f.tracker.status().coverage, 'paused');
  f.settings.tracking_enabled = true;
  await f.tracker.refresh();
  assert.equal(f.tracker.status().coverage, 'active');
  assert.deepEqual(f.scans.at(-1).workspace_ids, ['w1']);
  assert.equal(f.scans.at(-1).history_days, 30);
  assert.ok(f.tracker.status().gap);
});

test('successful tool through escaping symlink is refused, and unselected roots are not watched', async (t) => {
  const f = await fixture(t);
  const other = await mkdtemp(join(tmpdir(), 'disk-tracker-other-'));
  t.after(() => rm(other, { recursive: true, force: true }));
  const file = join(other, 'out.md'); await writeFile(file, 'outside');
  await symlink(file, join(f.root, 'escape.md'));
  f.emit('tool/call', { name: 'write', callId: 'x', arguments: '{"path":"escape.md"}' }, 1);
  f.emit('tool/result', { message: { source: { callId: 'x' }, content: [] } }, 2);
  await f.tracker.refresh(); assert.equal(f.links.length, 0);
  f.settings.workspace_ids = [];
  await f.tracker.refresh(); assert.equal(f.tracker.status().monitoring, false);
});

test('PTC write and legacy wrapper errors are paired by their own call identity', async (t) => {
  const f = await fixture(t);
  f.emit('tool/ptc-dispatch', { name: 'write', subCallId: 'ptc', arguments: { path: 'result.md' }, content: [], isError: false }, 1);
  f.emit('tool/call', { name: 'edit', callId: 'old', arguments: '{"path":"result.md"}' }, 2);
  f.emit('tool/result', { message: { source: { callId: 'old' }, content: [{ type: 'tool-result', content: [], isError: true }] } }, 3);
  await f.tracker.refresh();
  assert.equal(f.links.length, 1); assert.equal(f.links[0].source, 'tool');
});

test('replayed durable delivery and tool events do not duplicate relationships', async (t) => {
  const f = await fixture(t);
  for (let round = 0; round < 2; round += 1) {
    f.emit('deliverables/presented', { files: [{ path: 'result.md' }] }, 1);
    f.emit('tool/call', { name: 'write', callId: 'same', arguments: '{"path":"result.md"}' }, 2);
    f.emit('tool/result', { message: { source: { callId: 'same' }, content: [] } }, 3);
    await f.tracker.refresh();
  }
  assert.equal(f.links.length, 2);
  assert.deepEqual(f.links.map((link) => link.relation), ['delivery', 'modified']);
});

test('missing host event service degrades to file discovery without fabricated confirmed links', async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'disk-tracker-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  let count = 0;
  const tracker = startAssetTracking({}, {
    getSettings: () => ({ tracking_enabled: true, workspace_ids: ['w1'] }),
    loadIndex: () => ({ workspaces: [{ id: 'w1', path: root }] }),
    discover: () => { count += 1; },
    watch: () => ({ on() {}, close() {} }),
  });
  t.after(() => tracker.dispose());
  await tracker.refresh();
  assert.equal(tracker.status().event_feed, false);
  assert.ok(count > 0);
});

test('healthy idle workspaces are not recursively scanned on every refresh; activity invalidates history', async (t) => {
  const f = await fixture(t);
  const count = f.scans.length;
  await f.tracker.refresh(); await f.tracker.refresh();
  assert.equal(f.scans.length, count);
  f.emit('assistant/message', { message: { content: [] } }, 100);
  await new Promise((resolve) => setTimeout(resolve, 15));
  await f.tracker.refresh();
  assert.equal(f.invalidations.length, 1);
  assert.ok(f.scans.length > count);
  assert.equal(f.links.length, 0);
});

test('explicit extra directories are observed and direct writes remain session attributed', async (t) => {
  const f = await fixture(t);
  const extra = await realpath(await mkdtemp(join(tmpdir(), 'disk-extra-')));
  t.after(() => rm(extra, { recursive: true, force: true }));
  const target = join(extra, 'output.md'); await writeFile(target, 'extra');
  f.settings.extra_roots = [extra]; await f.tracker.refresh();
  assert.equal(f.tracker.status().selected_workspaces, 2);
  f.emit('tool/call', { name: 'write', callId: 'extra', arguments: JSON.stringify({ path: target }) }, 100);
  f.emit('tool/result', { message: { source: { callId: 'extra' }, content: [] } }, 101);
  await f.tracker.refresh();
  assert.equal(f.links[0].path, target); assert.equal(f.links[0].session_id, 's1');
});
