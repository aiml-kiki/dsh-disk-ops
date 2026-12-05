import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = await mkdtemp(join(tmpdir(), 'dsh-disk-index-'));
process.env.DSH_HOME = home;

const { buildDshIndex, applySessionAction, setArtifactFlag, readArtifactFlags, sessionActivity } = await import('../lib/core/dsh-index.js');

const workspacePath = join(home, 'workspace');
const docs = join(workspacePath, 'docs');
const privateDir = join(workspacePath, 'private');
await mkdir(docs, { recursive: true });
await mkdir(privateDir, { recursive: true });
const artifactA = join(docs, 'report.md');
const artifactB = join(privateDir, 'resume.pdf');
await writeFile(artifactA, '# report\n');
await writeFile(artifactB, 'resume\n');

function presented(seq, time, files) {
  return {
    type: 'deliverables/presented',
    seq,
    time,
    data: { turn: 1, callId: 'call_' + seq, files },
  };
}

const records = [
  { header: { id: 's1', createdAt: Date.parse('2026-11-26T10:00:00Z'), cwd: workspacePath }, live: false, persisted: true },
  { header: { id: 's2', createdAt: Date.parse('2026-11-25T10:00:00Z'), cwd: workspacePath }, live: false, persisted: true },
];

const events = {
  s1: [presented(1, Date.parse('2026-11-26T10:01:00Z'), [{ path: 'docs/report.md', description: 'report' }])],
  s2: [presented(1, Date.parse('2026-11-25T10:01:00Z'), [{ path: 'private/resume.pdf' }, { path: `docs/report.md` }])],
};

const fakeRegistry = {
  last: null,
  list() {
    return [{
      id: 'w1',
      title: 'Workspace',
      path: workspacePath,
      sessionIds: ['s1', 's2'],
      async status() { return 'ok'; },
    }];
  },
  async archiveSession(id) { this.last = ['archive', id]; },
  async unarchiveSession(id) { this.last = ['unarchive', id]; },
  async pinSession(id) { this.last = ['pin', id]; },
  async unpinSession(id) { this.last = ['unpin', id]; },
};

const ctx = {
  get(name) {
    if (name === 'sessionQuery') {
      return {
        async listSessions() { return records; },
        async readTitleSnapshots(ids) {
          return ids.map((sessionId) => ({
            sessionId,
            status: 'fulfilled',
            value: { session: records.find((record) => record.header.id === sessionId).header, title: { title: sessionId === 's1' ? '交付 A' : '交付 B' } },
          }));
        },
        async readSession(sessionId) {
          return { session: records.find((record) => record.header.id === sessionId).header, inheritedEventCount: 0, events: events[sessionId] };
        },
      };
    }
    if (name === 'sessionPersistence') {
      return {
        async list() {
          return [
            { header: records[0].header, sizeBytes: 1024, eventCount: 12 },
            { header: records[1].header, sizeBytes: 2048, eventCount: 24 },
          ];
        },
      };
    }
    if (name === 'workspaceRegistry') return fakeRegistry;
    if (name === 'workspaceController') {
      return {
        async *follow(signal) {
          yield {
            type: 'baseline',
            value: {
              items: [{ workspaceId: 'w1', path: workspacePath, title: 'Workspace', sessionIds: ['s1', 's2'], createdAt: '', updatedAt: '' }],
              archivedSessionIds: ['s2'],
              pinnedSessionIds: ['s1'],
            },
          };
          await new Promise(() => {});
        },
      };
    }
    return undefined;
  },
};

test('builds workspaces, sessions, artifacts and flags from DSH services', async () => {
  const index = await buildDshIndex(ctx);
  assert.equal(index.ok, true);
  assert.equal(index.workspaces.length, 1);
  assert.equal(index.workspaces[0].session_count, 2);
  assert.equal(index.workspaces[0].artifact_count, 2);
  assert.equal(index.sessions.find((session) => session.id === 's1').title, '交付 A');
  assert.equal(index.sessions.find((session) => session.id === 's2').archived, true);
  assert.equal(index.sessions.find((session) => session.id === 's1').pinned, true);
  const report = index.artifacts.find((artifact) => artifact.path === artifactA);
  assert.equal(report.session_count, 2);
  assert.equal(report.exists, true);
  assert.equal(report.bytes, 9);
  const resume = index.artifacts.find((artifact) => artifact.path === artifactB);
  assert.equal(resume.sensitive, true);
  assert.equal(resume.workspace_id, 'w1');
});

test('artifact flags are persisted in the plugin data dir', async () => {
  await setArtifactFlag(artifactA, 'keep');
  const index = await buildDshIndex(ctx);
  const report = index.artifacts.find((artifact) => artifact.path === artifactA);
  assert.equal(report.flag, 'keep');
  await setArtifactFlag(artifactA, 'clear');
});

test('session actions go through workspaceRegistry and never delete', async () => {
  const registry = fakeRegistry;
  const result = await applySessionAction(ctx, 'archive', 's1');
  assert.deepEqual(result, { action: 'archive', session_id: 's1' });
  assert.deepEqual(registry.last, ['archive', 's1']);
  await assert.rejects(() => applySessionAction(ctx, 'delete', 's1'), /不支持的会话动作/);
});

test('activity uses durable event time and separates idle gaps', () => {
  const first = Date.parse('2026-12-01T10:00:00Z');
  const result = sessionActivity([
    { type: 'user/message', time: first },
    { type: 'tool/call', time: first + 60_000 },
    { type: 'tool/result', time: first + 70_000 },
    { type: 'assistant/message', time: first + 3_600_000 },
    { type: 'some/cache/event', time: first + 8_000_000 },
  ]);
  assert.equal(result.last_activity_at, new Date(first + 3_600_000).toISOString());
  assert.equal(result.activity_windows.length, 2);
  assert.equal(result.activity_windows[0].end, first + 70_000);
});

test('rebuilding unchanged persisted sessions reuses decoded logs', async () => {
  let reads = 0;
  const cachedContext = { get(name) {
    const service = ctx.get(name);
    if (name !== 'sessionQuery') return service;
    return { ...service, async readSession(id) { reads += 1; return service.readSession(id); } };
  } };
  await buildDshIndex(cachedContext);
  await buildDshIndex(cachedContext);
  assert.equal(reads, 2);
});

test('fallback cwd workspaces own their sessions and artifacts', async () => {
  const withoutRegistry = { get(name) {
    return ['workspaceRegistry', 'workspaceController'].includes(name) ? undefined : ctx.get(name);
  } };
  const result = await buildDshIndex(withoutRegistry);
  assert.equal(result.workspaces.length, 1);
  assert.equal(result.workspaces[0].session_count, 2);
  assert.equal(result.workspaces[0].artifact_count, 2);
});

test('historical deliveries resolve against event-time cwd; forks inherit cwd but not deliveries or activity', async () => {
  const first = join(workspacePath, 'first');
  const second = join(workspacePath, 'second');
  await mkdir(first, { recursive: true }); await mkdir(second, { recursive: true });
  await writeFile(join(first, 'report.md'), 'first'); await writeFile(join(second, 'report.md'), 'second');
  const start = Date.parse('2026-12-01T10:00:00Z');
  const parentEvents = [
    { seq: 0, type: 'user/message', time: start, data: {} },
    { ...presented(1, start + 1000, [{ path: 'report.md' }]) },
    { seq: 2, type: 'working-directory/change', time: start + 2000, data: { cwd: second } },
    { ...presented(3, start + 3000, [{ path: 'report.md' }]) },
  ];
  const childEvents = [...parentEvents,
    { seq: 4, type: 'user/message', time: start + 10000, data: {} },
    presented(5, start + 11000, [{ path: 'report.md' }]),
  ];
  const history = {
    parent: { events: parentEvents, inheritedEventCount: 0 },
    child: { events: childEvents, inheritedEventCount: parentEvents.length },
    empty: { events: parentEvents, inheritedEventCount: parentEvents.length },
  };
  const historyContext = { get(name) {
    if (name === 'sessionQuery') return {
      async listSessions() { return ['parent', 'child', 'empty'].map((id) => ({ header: { id, cwd: first, createdAt: start + (id === 'parent' ? 0 : 9000), ...(id !== 'parent' ? { parentSession: 'parent' } : {}) } })); },
      async readSession(id) { return history[id]; },
    };
    return ctx.get(name);
  } };
  const index = await buildDshIndex(historyContext);
  const original = index.artifacts.find((artifact) => artifact.path === join(first, 'report.md'));
  const changed = index.artifacts.find((artifact) => artifact.path === join(second, 'report.md'));
  assert.deepEqual(original.deliveries.map((delivery) => delivery.session_id), ['parent']);
  assert.deepEqual(changed.deliveries.map((delivery) => delivery.session_id).sort(), ['child', 'parent']);
  const parent = index.sessions.find((session) => session.id === 'parent');
  const child = index.sessions.find((session) => session.id === 'child');
  const empty = index.sessions.find((session) => session.id === 'empty');
  assert.equal(parent.cwd, second);
  assert.equal(child.cwd, second);
  assert.equal(empty.cwd, second);
  assert.equal(child.artifact_count, 1);
  assert.equal(empty.artifact_count, 0);
  assert.deepEqual(child.activity_windows, [{ start: start + 10000, end: start + 11000 }]);
  assert.equal(child.last_activity_at, new Date(start + 11000).toISOString());
  assert.deepEqual(empty.activity_windows, []);
  assert.equal(empty.last_activity_at, new Date(start + 9000).toISOString());
});

test('simultaneous artifact flags preserve every update and reject unsupported values', async () => {
  const paths = Array.from({ length: 20 }, (_, index) => join(docs, `flag-${index}.md`));
  await Promise.all(paths.map((path, index) => setArtifactFlag(path, index % 2 ? 'ignore' : 'keep')));
  const flags = await readArtifactFlags();
  paths.forEach((path, index) => assert.equal(flags[path], index % 2 ? 'ignore' : 'keep'));
  await assert.rejects(() => setArtifactFlag(paths[0], 'delete'), /标记必须/);
  assert.equal((await readArtifactFlags())[paths[0]], 'keep');
  await Promise.all(paths.map((path) => setArtifactFlag(path, 'clear')));
});

test('corrupt artifact flags remain untouched instead of being silently replaced', async () => {
  const path = join(home, 'disk-ops', 'dsh-flags.json');
  const previous = await readFile(path, 'utf8');
  try {
    await writeFile(path, '{broken');
    await assert.rejects(() => setArtifactFlag(artifactA, 'keep'), /无法读取/);
    assert.equal(await readFile(path, 'utf8'), '{broken');
  } finally { await writeFile(path, previous); }
});

test('attached session availability is separate from actual agent running status', async () => {
  const activeContext = { get(name) {
    if (name === 'agents') return { get(id) { return { status: id === 's1' ? 'idle' : 'running' }; } };
    const service = ctx.get(name);
    if (name === 'sessionQuery') return { ...service, async listSessions() { return records.map((record) => ({ ...record, live: true })); } };
    return service;
  } };
  const index = await buildDshIndex(activeContext);
  const idle = index.sessions.find((session) => session.id === 's1');
  const running = index.sessions.find((session) => session.id === 's2');
  assert.equal(idle.live, true);
  assert.equal(idle.running, false);
  assert.equal(running.live, true);
  assert.equal(running.running, true);
});

test('missing or unsupported agent status remains unknown; absent registered agent is idle', async () => {
  const unknown = await buildDshIndex(ctx);
  assert.ok(unknown.sessions.every((session) => session.running === null));
  const variants = { get(name) {
    if (name === 'agents') return { get(id) { return id === 's1' ? { status: 'future-state' } : undefined; } };
    return ctx.get(name);
  } };
  const index = await buildDshIndex(variants);
  assert.equal(index.sessions.find((session) => session.id === 's1').running, null);
  assert.equal(index.sessions.find((session) => session.id === 's2').running, false);
  const unavailable = { get(name) { if (name === 'agents') throw new Error('service unavailable'); return ctx.get(name); } };
  const failed = await buildDshIndex(unavailable);
  assert.ok(failed.sessions.every((session) => session.running === null));
});
