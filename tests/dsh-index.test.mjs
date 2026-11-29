import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = await mkdtemp(join(tmpdir(), 'dsh-disk-index-'));
process.env.DSH_HOME = home;

const { buildDshIndex, applySessionAction, setArtifactFlag } = await import('../lib/core/dsh-index.js');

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
