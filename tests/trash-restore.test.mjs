import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, lstat, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = await mkdtemp(join(tmpdir(), 'disk-ops-restore-'));
const home = join(root, 'home');
const trashRoot = join(home, '.Trash');
const dataHome = join(root, 'host');
process.env.DSH_HOME = dataHome;
await mkdir(trashRoot, { recursive: true });
const { appendAudit, readAudit } = await import('../lib/core/audit.js');
const { restoreTrashItem } = await import('../lib/core/trash.js');
after(() => rm(root, { recursive: true, force: true }));

async function seed(name, content = 'restore me') {
  const target = join(home, 'Documents', name);
  const trashed = join(trashRoot, name);
  await writeFile(trashed, content);
  const info = await lstat(trashed);
  await appendAudit([{ ts: new Date().toISOString(), action: 'trash', path: target, trash_path: trashed,
    trash_dev: info.dev, trash_ino: info.ino, ok: true }]);
  return { target, trashed, info };
}

test('restores a recorded trash item to its original path and audits the restore', async () => {
  const item = await seed('note.md');
  const result = await restoreTrashItem({ path: item.target, trash_path: item.trashed }, { home, trashRoot });
  assert.equal(result.path, item.target);
  assert.equal(await readFile(item.target, 'utf8'), 'restore me');
  const entries = await readAudit(10);
  assert.ok(entries.some((entry) => entry.action === 'restore' && entry.ok === true && entry.path === item.target));
});

test('refuses to overwrite an existing original path', async () => {
  const item = await seed('existing.md');
  await mkdir(join(home, 'Documents'), { recursive: true });
  await writeFile(item.target, 'already here');
  await assert.rejects(() => restoreTrashItem({ path: item.target, trash_path: item.trashed }, { home, trashRoot }), /原路径已存在/);
  assert.equal(await readFile(item.target, 'utf8'), 'already here');
});

test('refuses a trash path outside the trash root and a missing audit record', async () => {
  const item = await seed('outside.md');
  await assert.rejects(() => restoreTrashItem({ path: item.target, trash_path: join(home, 'Documents', 'outside.md') }, { home, trashRoot }), /废纸篓路径无效/);
  await assert.rejects(() => restoreTrashItem({ path: join(home, 'Documents', 'unknown.md'), trash_path: item.trashed }, { home, trashRoot }), /没有找到/);
});
