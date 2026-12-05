/**
 * Cleanup plans: "show me exactly what would be deleted", then execute only
 * that same set after the user confirms.
 *
 * A plan is immutable and short-lived. Every item records identity (dev/inode,
 * mtime, size) at plan time; commit re-stats and refuses anything that moved.
 */

import { createHash } from 'node:crypto';
import { stat, lstat } from 'node:fs/promises';
import { posix } from 'node:path';
import { assertDeletableReal, isInside, realPathOf } from './path-safety.js';
import { directorySize, dataDir } from './platform.js';
import { isDeletable, loadUserRules, matchPath, mergeRules } from './rules.js';
import { readAssetState } from './assets.js';

/** Plans expire quickly so a stale confirmation cannot delete later files. */
export const PLAN_TTL_MS = 10 * 60 * 1000;

/**
 * @typedef {object} PlanItem
 * @property {number} id
 * @property {string} path
 * @property {number|null} size
 * @property {boolean} is_dir
 * @property {number} mtime_ms
 * @property {number} ino
 * @property {number} dev
 * @property {string} rule_id
 * @property {string} category
 * @property {string} safety
 */

/**
 * Build a plan from candidate paths. Candidates that no longer match a
 * `trash` rule, are protected, or cannot be stat'ed are reported in `skipped`
 * and never enter `items`.
 *
 * @param {Array<{path:string, size?:number|null}>} candidates
 * @returns {Promise<{
 *   plan_id:string, token:string, created_at:string, expires_at:string,
 *   items:PlanItem[], skipped:Array<{path:string, reason:string}>, total:number
 * }>}
 */
export async function createPlan(candidates, options = {}) {
  const user = await loadUserRules();
  const merged =
    Array.isArray(options.rules)
      ? { rules: options.rules, ignore: options.ignore ?? [], neverDelete: options.neverDelete ?? [] }
      : mergeRules(user);
  const policy = options.policy ?? {};
  const manual = options.manual === true;
  const canonicalKeep = await Promise.all(merged.neverDelete.map((path) => realPathOf(path)));
  const assetLinks = options.assetLinks ?? await Promise.all((await readAssetState()).links.map(async (link) => ({
    ...link, real_path: await realPathOf(link.path),
  })));
  /** @type {PlanItem[]} */
  const items = [];
  /** @type {Array<{path:string, reason:string}>} */
  const skipped = [];

  // Validate shallowest paths first: one filesystem object is processed once,
  // including when the basket contains both a directory and its descendants.
  const ordered = await Promise.all(candidates.map(async (candidate) => ({ ...candidate,
    canonical: typeof candidate.path === 'string' ? await realPathOf(candidate.path) : '' })));
  ordered.sort((a, b) => a.canonical.split('/').length - b.canonical.split('/').length || a.canonical.length - b.canonical.length);
  for (const candidate of ordered) {
    if (typeof candidate.path !== 'string' || !posix.isAbsolute(candidate.path)) {
      skipped.push({ path: String(candidate.path ?? ''), reason: '路径必须是绝对路径' });
      continue;
    }
    const path = posix.normalize(candidate.path);
    const real = candidate.canonical;
    const ancestor = items.find((item) => isInside(item.path, path) || isInside(item.real_path, real));
    if (ancestor) {
      skipped.push({ path, reason: `已包含在 ${ancestor.path}，不重复处理` });
      continue;
    }
    const assetRoot = options.assetRoot ?? posix.join(dataDir(), 'assets');
    const realAssetRoot = await realPathOf(assetRoot);
    if (isInside(path, assetRoot) || isInside(assetRoot, path) || isInside(real, realAssetRoot) || isInside(realAssetRoot, real)) {
      skipped.push({ path, reason: '包含插件保存的独立版本或索引，不随清理移除' });
      continue;
    }
    const impacts = assetLinks.filter((link) => link.state === 'confirmed' &&
      link.relation === 'delivery' && (isInside(path, link.path) || isInside(real, link.real_path ?? link.path)));
    if (impacts.length > 0 && !manual) {
      skipped.push({ path, reason: '包含已确认的 DSH 交付产物，请手动选择并检查关联影响' });
      continue;
    }
    const rule = matchPath(path, merged.rules, merged.ignore);
    if (rule === undefined && !manual) {
      skipped.push({ path, reason: '没有匹配的清理规则' });
      continue;
    }
    if (rule !== undefined && rule.action !== 'trash' && !manual) {
      skipped.push({ path, reason: `规则 ${rule.id} 只报告，不删除` });
      continue;
    }
    if (!isDeletable(path, { neverDelete: merged.neverDelete, ...policy })) {
      skipped.push({ path, reason: '在保护名单内' });
      continue;
    }
    try {
      await assertDeletableReal(path, policy);
      const canonicalRoots = policy.roots ? await Promise.all(policy.roots.map((root) => realPathOf(root))) : undefined;
      if (!isDeletable(real, { ...policy, ...(canonicalRoots ? { roots: canonicalRoots } : {}), neverDelete: canonicalKeep })) {
        skipped.push({ path, reason: '真实路径在保护名单内' });
        continue;
      }
    } catch (error) {
      skipped.push({ path, reason: messageOf(error) });
      continue;
    }
    try {
      if ((await lstat(path)).isSymbolicLink()) {
        skipped.push({ path, reason: '符号链接不作为清理目标，请检查真实文件' });
        continue;
      }
      const info = await stat(path);
      const measured = info.isDirectory() ? await directorySize(path, 1500) : null;
      items.push({
        id: items.length + 1,
        path,
        real_path: real,
        size: info.isDirectory() ? measured.size : (typeof info.blocks === 'number' ? info.blocks * 512 : info.size),
        logical_size: info.size,
        size_status: measured?.status ?? 'complete',
        is_dir: info.isDirectory(),
        mtime_ms: Math.round(info.mtimeMs),
        ino: info.ino,
        dev: info.dev,
        rule_id: rule === undefined ? 'manual' : rule.id,
        category: rule === undefined ? '手动选择' : rule.category,
        safety: rule === undefined ? 'risky' : rule.safety,
        impacts: impacts.map((link) => ({ path: link.path, session_id: link.session_id, relation: link.relation })),
      });
    } catch (error) {
      skipped.push({ path, reason: `无法读取：${messageOf(error)}` });
    }
  }

  const created = new Date();
  const expires = new Date(created.getTime() + PLAN_TTL_MS);
  const digest = digestItems(items);
  return {
    plan_id: digest.slice(0, 12),
    token: digest.slice(0, 8),
    created_at: created.toISOString(),
    expires_at: expires.toISOString(),
    items,
    skipped,
    manual,
    association_status: options.associationStatus ?? 'unchecked',
    total: items.reduce((sum, item) => sum + (item.size ?? 0), 0),
  };
}

/**
 * Stable hash over identity fields; any change to an item changes the token.
 *
 * @param {PlanItem[]} items
 * @returns {string}
 */
export function digestItems(items) {
  const canonical = items
    .map((item) => `${item.path}\u0000${item.ino}\u0000${item.dev}\u0000${item.mtime_ms}\u0000${item.size ?? ''}\u0000${item.logical_size ?? ''}\u0000${JSON.stringify(item.impacts ?? [])}`)
    .join('\u0001');
  return createHash('sha256').update(canonical).digest('hex');
}

/**
 * Verify a plan is still valid as a whole (not expired, token matches).
 *
 * @param {{expires_at:string, token:string, items:PlanItem[]}} plan
 * @param {string} token
 * @returns {{ok:true}|{ok:false, reason:string}}
 */
export function verifyPlan(plan, token) {
  if (Date.parse(plan.expires_at) < Date.now()) return { ok: false, reason: '计划已过期，请重新扫描' };
  if (plan.token !== token) return { ok: false, reason: '确认串不匹配' };
  return { ok: true };
}

/**
 * Re-stat one item at commit time. Anything that changed is skipped.
 *
 * @param {PlanItem} item
 * @returns {Promise<{ok:true, real:string}|{ok:false, reason:string}>}
 */
export async function verifyPlanItem(item, policy = {}) {
  try {
    const real = await assertDeletableReal(item.path, policy);
    const info = await stat(real);
    if (info.ino !== item.ino || info.dev !== item.dev) return { ok: false, reason: '文件已变化（inode）' };
    if (!item.is_dir && info.size !== (item.logical_size ?? item.size)) return { ok: false, reason: '文件已变化（大小）' };
    if (Math.round(info.mtimeMs) !== item.mtime_ms) return { ok: false, reason: '文件已变化（时间）' };
    return { ok: true, real };
  } catch (error) {
    return { ok: false, reason: messageOf(error) };
  }
}

/**
 * @param {unknown} error
 * @returns {string}
 */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}
