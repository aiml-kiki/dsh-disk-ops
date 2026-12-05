import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdir, writeFile, rm, utimes, symlink } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createPlan, verifyPlan, verifyPlanItem } from '../lib/core/plan.js';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureRoot = join(here, '..', '.tmp-test', 'plan');
const policy = { roots: [fixtureRoot], protected: [] };
const rules = [
  { id: 'test-root', category: '测试', kind: 'prefix', path: fixtureRoot, safety: 'safe', action: 'trash' },
];

test('plan records identity and re-verifies it', async () => {
  const dir = join(fixtureRoot, 'junk');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'a.bin'), 'hello');

  const plan = await createPlan([{ path: dir, size: 5 }], { policy, rules });
  assert.equal(plan.items.length, 1);
  assert.match(plan.token, /^[0-9a-f]{8}$/);
  assert.ok(Date.parse(plan.expires_at) > Date.now());
  assert.equal(verifyPlan(plan, plan.token).ok, true);
  assert.equal(verifyPlan(plan, 'deadbeef').ok, false);

  const verified = await verifyPlanItem(plan.items[0], policy);
  assert.equal(verified.ok, true);

  await utimes(dir, new Date(2000, 0, 1), new Date(2000, 0, 1));
  const changed = await verifyPlanItem(plan.items[0], policy);
  assert.equal(changed.ok, false);

  await rm(fixtureRoot, { recursive: true, force: true });
});

test('plan skips paths that no rule covers', async () => {
  const plan = await createPlan([{ path: join(fixtureRoot, 'not-covered') }], {
    policy,
    rules: [],
  });
  assert.equal(plan.items.length, 0);
  assert.equal(plan.skipped.length, 1);
  assert.equal(typeof plan.skipped[0].reason, 'string');
});

test('expired plan is refused', async () => {
  const dir = join(fixtureRoot, 'junk2');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'a.bin'), 'x');
  const plan = await createPlan([{ path: dir }], { policy, rules });
  const expired = { ...plan, expires_at: new Date(Date.now() - 1000).toISOString() };
  assert.equal(verifyPlan(expired, plan.token).ok, false);
  await rm(fixtureRoot, { recursive: true, force: true });
});

test('manual plan accepts an uncovered path as risky', async () => {
  const dir = join(fixtureRoot, 'manual');
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, 'a.bin'), 'x');

  const plan = await createPlan([{ path: dir, size: 1 }], { policy, rules: [], manual: true });
  assert.equal(plan.manual, true);
  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0].rule_id, 'manual');
  assert.equal(plan.items[0].safety, 'risky');

  const protectedPlan = await createPlan([{ path: dir }], {
    policy: { roots: [fixtureRoot], protected: [dir] },
    rules: [],
    manual: true,
  });
  assert.equal(protectedPlan.items.length, 0);
  await rm(fixtureRoot, { recursive: true, force: true });
});

test('plan deduplicates parent/child paths and ignores untrusted displayed sizes', async () => {
  const dir = join(fixtureRoot, 'overlap');
  const file = join(dir, 'a.txt');
  await mkdir(dir, { recursive: true });
  await writeFile(file, 'hello');
  const plan = await createPlan([{ path: file, size: 999999 }, { path: dir, size: 999999 }, { path: dir }], { policy, rules });
  assert.equal(plan.items.length, 1);
  assert.equal(plan.items[0].path, dir);
  assert.equal(plan.skipped.length, 2);
  assert.notEqual(plan.total, 999999);
  const filePlan = await createPlan([{ path: file, size: 999999 }], { policy, rules });
  assert.equal(filePlan.items[0].logical_size, 5);
  assert.equal((await verifyPlanItem(filePlan.items[0], policy)).ok, true);
  await rm(dir, { recursive: true, force: true });
});

test('automatic plans exclude directories containing deliveries; manual plans show impacts', async () => {
  const dir = join(fixtureRoot, 'delivered');
  const file = join(dir, 'report.md');
  await mkdir(dir, { recursive: true });
  await writeFile(file, 'report');
  const assetLinks = [{ path: file, session_id: 's1', relation: 'delivery', state: 'confirmed' }];
  const automatic = await createPlan([{ path: dir }], { policy, rules, assetLinks, associationStatus: 'complete' });
  assert.equal(automatic.items.length, 0);
  assert.match(automatic.skipped[0].reason, /交付产物/);
  const manual = await createPlan([{ path: dir }], { policy, rules, assetLinks, manual: true });
  assert.equal(manual.items[0].impacts[0].session_id, 's1');
  const candidate = await createPlan([{ path: dir }], { policy, rules,
    assetLinks: [{ ...assetLinks[0], relation: 'candidate', state: 'pending' }] });
  assert.equal(candidate.items.length, 1);
  await rm(dir, { recursive: true, force: true });
});

test('saved versions cannot be trashed by selecting the store or its ancestor', async () => {
  const dir = join(fixtureRoot, 'contains-versions');
  const assetRoot = join(dir, 'assets');
  await mkdir(assetRoot, { recursive: true });
  for (const path of [dir, assetRoot]) {
    const plan = await createPlan([{ path }], { policy, rules, manual: true, assetRoot });
    assert.equal(plan.items.length, 0);
    assert.match(plan.skipped[0].reason, /独立版本/);
  }
  await rm(dir, { recursive: true, force: true });
});

test('directory aliases do not duplicate the same target and direct symlinks are not trashed', async () => {
  const dir = join(fixtureRoot, 'real-directory');
  const alias = join(fixtureRoot, 'alias');
  await mkdir(dir, { recursive: true }); await writeFile(join(dir, 'file'), 'hello');
  await symlink(dir, alias);
  const plan = await createPlan([{ path: alias }, { path: dir }], { policy, rules, manual: true });
  assert.equal(plan.items.length, 1); assert.equal(plan.items[0].path, dir);
  assert.match(plan.skipped[0].reason, /符号链接/);
  await rm(alias); await rm(dir, { recursive: true, force: true });
});

test('a parent directory alias cannot bypass neverDelete for a nested file', async () => {
  const dir = join(fixtureRoot, 'kept-real'); const alias = join(fixtureRoot, 'kept-alias');
  await mkdir(dir, { recursive: true }); const file = join(dir, 'keep.md'); await writeFile(file, 'keep');
  await symlink(dir, alias);
  const plan = await createPlan([{ path: join(alias, 'keep.md') }], { policy, rules, manual: true, neverDelete: [file] });
  assert.equal(plan.items.length, 0); assert.match(plan.skipped[0].reason, /保护名单/);
  await rm(alias); await rm(dir, { recursive: true, force: true });
});
