import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';

const temporary = await mkdtemp(join(tmpdir(), 'disk-ops-route-'));
const root = await realpath(temporary);
process.env.DSH_HOME = join(root, 'host');
const workspace = join(root, 'workspace');
const report = join(workspace, 'report.md');
const other = join(workspace, 'notes.txt');
await mkdir(workspace);
await writeFile(report, '# delivered report');
await writeFile(other, 'associated notes');
const now = Date.now();
const events = [{ seq: 0, type: 'user/message', time: now - 3000, data: {} },
  { seq: 1, type: 'deliverables/presented', time: now - 1000, data: { files: [{ path: report }] } }];
const header = { id: 's1', cwd: workspace, createdAt: now - 5000 };
const disposers = [];
const listeners = new Map();
let route;
const { apply } = await import('../lib/index.js');
const ctx = {
  logger: { warn() {}, info() {} },
  effect(fn) { const dispose = fn(); if (typeof dispose === 'function') disposers.push(dispose); },
  on(name, fn) { listeners.set(name, fn); return () => listeners.delete(name); },
  commands: { register() {} }, tools: { register() {} }, systemPrompt: { context() {} },
  connection: { requestRejection() {} },
  webServer: { register(definition) { route = definition.handler; } },
  get(name) {
    if (name === 'sessionQuery') return { async listSessions() { return [{ header, live: false }]; },
      async readSession() { return { events, inheritedEventCount: 0 }; },
      async readTitleSnapshots() { return [{ sessionId: 's1', status: 'fulfilled', value: { title: { title: 'Report session' } } }]; } };
    if (name === 'sessionPersistence') return { async list() { return [{ header, sizeBytes: 100, eventCount: events.length }]; } };
    if (name === 'workspaceRegistry') return { list() { return [{ id: 'w1', title: 'Example workspace', path: workspace, sessionIds: ['s1'] }]; } };
    if (name === 'workspaceController') return { async *follow() { yield { type: 'baseline', value: { items: [{ id: 'w1', path: workspace, title: 'Example workspace', sessionIds: ['s1'] }], archivedSessionIds: [], pinnedSessionIds: [] } }; } };
  },
};
apply(ctx, {});
after(async () => { for (const dispose of disposers.reverse()) dispose(); await rm(root, { recursive: true, force: true }); });
async function request(path, body) {
  const req = body === undefined ? {} : Readable.from([JSON.stringify(body)]);
  req.method = body === undefined ? 'GET' : 'POST'; req.url = '/disk-ops/' + path;
  let status, value;
  await route(req, { writeHead(code) { status = code; }, end(text) { value = JSON.parse(text); } });
  return { status, ...value };
}

test('managed index imports delivery evidence and returns plugin session metadata', async () => {
  const index = await request('dsh?refresh=1');
  assert.equal(index.ok, true);
  assert.equal(index.assets.links.filter((link) => link.relation === 'delivery').length, 1);
  const updated = await request('assets/session-meta', { session_id: 's1', tags: ['research', 'research'], favorite: true });
  assert.equal(updated.ok, true);
  const next = await request('dsh');
  assert.deepEqual(next.sessions[0].tags, ['research']);
  assert.equal(next.assets.session_meta.s1.favorite, true);
  assert.equal(events.length, 2);
});

test('manual association requires an existing session and a scoped file', async () => {
  const rejected = await request('assets/link', { session_id: 's1', path: '/etc/hosts' });
  assert.equal(rejected.status, 403);
  const missing = await request('assets/link', { session_id: 'unknown', path: other });
  assert.equal(missing.ok, false);
  const linked = await request('assets/link', { session_id: 's1', path: other });
  assert.equal(linked.ok, true);
  assert.equal(linked.assets.links.find((link) => link.path === other).relation, 'manual');
  const preview = await request('assets/preview?path=' + encodeURIComponent(other));
  assert.equal(preview.preview.text, 'associated notes');
});

test('saving and viewing an independent version survives source changes', async () => {
  const saved = await request('assets/version', { session_id: 's1', path: report });
  assert.equal(saved.ok, true);
  await writeFile(report, '# changed later');
  const viewed = await request('assets/preview?version_id=' + saved.version.id);
  assert.equal(viewed.ok, true);
  assert.equal(viewed.preview.text, '# delivered report');
  assert.equal(viewed.preview.verified, true);
  const arbitrary = await request('assets/preview?path=' + encodeURIComponent(saved.version.storage_path));
  assert.equal(arbitrary.status, 403);
});

test('settings reject unknown workspaces and allow explicit discovery while background is paused', async () => {
  assert.equal((await request('assets/settings', { workspace_ids: ['unknown'] })).ok, false);
  const settings = await request('assets/settings', { workspace_ids: ['w1'], tracking_enabled: false });
  assert.equal(settings.ok, true);
  const found = await request('assets/discover', { workspace_ids: ['w1'] });
  assert.equal(found.ok, true);
  assert.ok(found.scanned >= 2);
  assert.equal((await request('assets/settings')).settings.tracking_enabled, false);
});

test('version budgets fail visibly without deleting saved versions', async () => {
  await request('assets/settings', { max_file_bytes: 1 });
  const rejected = await request('assets/version', { session_id: 's1', path: report });
  assert.equal(rejected.status, 413);
  assert.match(rejected.message, /预算/);
  const index = await request('dsh');
  assert.equal(index.assets.versions.length, 1);
});
