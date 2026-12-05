/**
 * Plan execution: re-verify each item, move it to the Trash, write the audit
 * trail. Trash only — permanent deletion lives in `emptyTrash`.
 */

import { lstat, mkdir, readdir, realpath, rename, rm, stat } from 'node:fs/promises';
import { posix } from 'node:path';
import { homeDir, isPrivatePath, moveToTrash } from './platform.js';
import { appendAudit, readAudit } from './audit.js';
import { verifyPlanItem } from './plan.js';
import { assertDeletableReal, isInside } from './path-safety.js';

/**
 * @param {{plan_id:string, items:Array<any>}} plan
 * @param {{ids?:number[]}} [options]
 * @returns {Promise<{
 *   plan_id:string,
 *   trashed:Array<{path:string,size:number|null,method:string}>,
 *   skipped:Array<{path:string,reason:string}>,
 *   total:number
 * }>}
 */
export async function executePlan(plan, options = {}) {
  const wanted = Array.isArray(options.ids) ? new Set(options.ids) : null;
  const runnable = [];
  const skipped = [];

  for (const item of plan.items) {
    if (wanted !== null && !wanted.has(item.id)) continue;
    const verified = await verifyPlanItem(item);
    if (!verified.ok) {
      skipped.push({ path: item.path, reason: verified.reason });
      continue;
    }
    runnable.push({ ...item, real: verified.real });
  }

  const moved = runnable.length > 0 ? await moveToTrash(runnable.map((item) => item.real)) : [];
  const trashed = [];
  const records = [];

  for (let index = 0; index < runnable.length; index += 1) {
    const item = runnable[index];
    const result = moved[index];
    if (result.ok) {
      trashed.push({ path: item.path, size: item.size, method: result.method, trash_path: result.trash_path });
      records.push({
        ts: new Date().toISOString(),
        action: 'trash',
        path: item.path,
        size: item.size,
        method: result.method,
        trash_path: result.trash_path,
        trash_dev: result.trash_dev,
        trash_ino: result.trash_ino,
        plan_id: plan.plan_id,
        category: item.category,
        safety: item.safety,
        ok: true,
      });
    } else {
      skipped.push({ path: item.path, reason: result.message ?? '移入废纸篓失败' });
      records.push({
        ts: new Date().toISOString(),
        action: 'trash',
        path: item.path,
        size: item.size,
        method: result.method,
        plan_id: plan.plan_id,
        category: item.category,
        safety: item.safety,
        ok: false,
        error: result.message,
      });
    }
  }
  await appendAudit(records);
  return {
    plan_id: plan.plan_id,
    trashed,
    skipped,
    total: trashed.reduce((sum, item) => sum + (item.size ?? 0), 0),
  };
}



export class TrashRestoreError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'TrashRestoreError';
    this.code = code;
    this.status = status;
  }
}

/**
 * Restore one item recorded by executePlan. Requires the exact Trash path and
 * a matching successful trash audit record; never overwrites an existing path.
 *
 * @param {{path:string, trash_path:string}} request
 * @param {{home?:string, trashRoot?:string}} [options]
 * @returns {Promise<{path:string, trash_path:string}>}
 */
export async function restoreTrashItem(request, options = {}) {
  const home = options.home ?? homeDir();
  const trashRoot = options.trashRoot ?? posix.join(home, '.Trash');
  const target = posix.normalize(String(request?.path ?? ''));
  const trashPath = posix.normalize(String(request?.trash_path ?? ''));
  if (!posix.isAbsolute(target) || !isInside(home, target) || target === home) {
    throw new TrashRestoreError('invalid-path', '只能恢复到用户主目录内的原始路径。', 403);
  }
  if (isPrivatePath(target)) throw new TrashRestoreError('protected-path', '此目录受 macOS 隐私保护，不能自动恢复。', 403);
  if (!posix.isAbsolute(trashPath) || !isInside(trashRoot, trashPath)) {
    throw new TrashRestoreError('invalid-trash-path', '废纸篓路径无效。', 403);
  }
  let realTrashRoot;
  let realTrashed;
  try {
    realTrashRoot = await realpath(trashRoot);
    realTrashed = await realpath(trashPath);
  } catch {
    throw new TrashRestoreError('trash-missing', '废纸篓中的文件已不存在，可能已被清空。', 404);
  }
  if (!isInside(realTrashRoot, realTrashed)) {
    throw new TrashRestoreError('invalid-trash-path', '废纸篓路径越界。', 403);
  }
  let info;
  try {
    info = await lstat(realTrashed);
  } catch {
    throw new TrashRestoreError('trash-missing', '废纸篓中的文件已不存在。', 404);
  }
  if (info.isSymbolicLink() || (!info.isFile() && !info.isDirectory())) {
    throw new TrashRestoreError('invalid-trash-item', '废纸篓条目不是普通文件或目录，拒绝恢复。', 403);
  }
  try {
    await lstat(target);
    throw new TrashRestoreError('target-exists', '原路径已存在，未覆盖现有文件。', 409);
  } catch (error) {
    if (error instanceof TrashRestoreError) throw error;
    if (error?.code !== 'ENOENT') throw new TrashRestoreError('target-unreadable', `无法检查原路径：${error?.message || error}`, 500);
  }
  const records = await readAudit(2000);
  const record = [...records].reverse().find((item) => item.action === 'trash' && item.ok === true &&
    item.path === target && item.trash_path === trashPath);
  if (!record) throw new TrashRestoreError('no-audit', '没有找到与该路径匹配的清理记录，拒绝恢复。', 404);
  if (records.some((item) => item.action === 'restore' && item.ok === true && item.trash_path === trashPath)) {
    throw new TrashRestoreError('already-restored', '该项目已经恢复过。', 409);
  }
  if (Number.isFinite(record.trash_ino) && record.trash_ino !== info.ino) {
    throw new TrashRestoreError('trash-changed', '废纸篓条目已变化，拒绝恢复。', 409);
  }
  if (Number.isFinite(record.trash_dev) && record.trash_dev !== info.dev) {
    throw new TrashRestoreError('trash-changed', '废纸篓条目已变化，拒绝恢复。', 409);
  }
  try {
    await mkdir(posix.dirname(target), { recursive: true });
    await rename(realTrashed, target);
  } catch (error) {
    throw new TrashRestoreError('restore-failed', `恢复失败：${error?.message || error}`, 500);
  }
  await appendAudit([{ ts: new Date().toISOString(), action: 'restore', path: target, trash_path: trashPath, ok: true }]);
  return { path: target, trash_path: trashPath };
}

/**
 * Permanently delete everything directly inside ~/.Trash. Requires the exact
 * entry count as confirmation; refuses when the count does not match.
 *
 * @param {{confirmCount:number}} options
 * @returns {Promise<{ok:boolean, message:string, removed:number, freed:number}>}
 */
export async function emptyTrash(options) {
  const trash = posix.join(homeDir(), '.Trash');
  await assertDeletableReal(trash);
  let entries;
  try {
    entries = await readdir(trash, { withFileTypes: true });
  } catch {
    return { ok: false, message: '无法读取废纸篓', removed: 0, freed: 0 };
  }
  const wanted = Number(options.confirmCount);
  if (!Number.isInteger(wanted) || wanted !== entries.length) {
    return {
      ok: false,
      message: `确认数量不匹配：当前 ${entries.length} 项，确认数 ${Number.isFinite(wanted) ? wanted : '无效'}`,
      removed: 0,
      freed: 0,
    };
  }
  let freed = 0;
  let removed = 0;
  const records = [];
  for (const entry of entries) {
    const path = posix.join(trash, entry.name);
    let size = null;
    try {
      const info = await stat(path);
      size = info.size;
    } catch {
      /* ignore */
    }
    try {
      await rm(path, { recursive: true, force: true });
      removed += 1;
      if (typeof size === 'number') freed += size;
      records.push({ ts: new Date().toISOString(), action: 'trash-empty', path, size, ok: true });
    } catch (error) {
      records.push({
        ts: new Date().toISOString(),
        action: 'trash-empty',
        path,
        size,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  await appendAudit(records);
  return { ok: true, message: `已永久删除 ${removed} 项`, removed, freed };
}
