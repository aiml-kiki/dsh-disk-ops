/** Application layer joining host history with plugin-owned metadata. */
import { mkdir, readFile, rename, writeFile, realpath } from 'node:fs/promises';
import { posix } from 'node:path';
import { randomUUID } from 'node:crypto';
import { getDshIndex, artifactType, isSensitiveArtifact, readArtifactFlags } from './dsh-index.js';
import { dataDir } from './platform.js';
import { isInside } from './path-safety.js';
import { readAssetState, upsertLinks, discoverCandidates } from './assets.js';

let metadataQueue = Promise.resolve();
export async function readSessionMeta() {
  try {
    const value = JSON.parse(await readFile(posix.join(dataDir(), 'session-meta.json'), 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error('会话整理信息无法读取，请先修复数据文件');
    return {};
  }
}

export function setSessionMeta(sessionId, patch) {
  const operation = metadataQueue.catch(() => {}).then(async () => {
    if (!sessionId || typeof sessionId !== 'string' || ['__proto__', 'constructor', 'prototype'].includes(sessionId)) throw new Error('无效会话');
    const data = await readSessionMeta();
    const previous = Object.hasOwn(data, sessionId) ? data[sessionId] : {};
    const next = { ...previous };
    if (Object.hasOwn(patch, 'tags')) {
      if (!Array.isArray(patch.tags) || patch.tags.some((tag) => typeof tag !== 'string' || tag.length > 40) || patch.tags.length > 20) throw new Error('标签最多 20 个，每个不超过 40 字');
      next.tags = [...new Set(patch.tags.map((tag) => tag.trim()).filter(Boolean))];
    }
    if (Object.hasOwn(patch, 'favorite')) {
      if (typeof patch.favorite !== 'boolean') throw new Error('收藏状态必须是布尔值');
      next.favorite = patch.favorite;
    }
    data[sessionId] = next;
    await mkdir(dataDir(), { recursive: true });
    const temporary = posix.join(dataDir(), `session-meta.${randomUUID()}.tmp`);
    await writeFile(temporary, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
    await rename(temporary, posix.join(dataDir(), 'session-meta.json'));
    return next;
  });
  metadataQueue = operation;
  return operation;
}

export function deliveryLinks(index) {
  return (index.artifacts ?? []).flatMap((artifact) => (artifact.deliveries ?? []).map((delivery) => ({
    path: artifact.path, session_id: delivery.session_id, relation: 'delivery', state: 'confirmed',
    evidence_id: delivery.evidence_id ?? `delivery:${delivery.session_id}:${delivery.presented_at}:${artifact.path}`,
    source: 'delivery', time: delivery.presented_at, reason: 'DSH 明确交付记录',
  })));
}

export async function getManagedIndex(ctx, options = {}) {
  const index = await getDshIndex(ctx, options);
  const metadata = await readSessionMeta();
  let assets = await readAssetState();
  if (index.ok) {
    const links = deliveryLinks(index);
    for (let offset = 0; offset < links.length; offset += 1000) assets = await upsertLinks(links.slice(offset, offset + 1000));
  }
  const sessions = (index.sessions ?? []).map((session) => ({ ...session, ...(metadata[session.id] ?? {}) }));
  const artifacts = (index.artifacts ?? []).map((artifact) => ({ ...artifact }));
  // Manually associated/candidate files remain associated files, not deliveries.
  // Only a delivery link may add an item to the global product library.
  for (const link of assets.links.filter((item) => item.state === 'confirmed' && item.relation === 'delivery')) {
    if (artifacts.some((artifact) => artifact.path === link.path)) continue;
    const session = sessions.find((item) => item.id === link.session_id);
    artifacts.push({ path: link.path, name: posix.basename(link.path), type: artifactType(link.path),
      sensitive: isSensitiveArtifact(link.path), exists: null, file_status: 'unchecked', bytes: null,
      workspace_id: session?.workspace_id ?? null, workspace_title: session?.workspace_title ?? null,
      session_count: 1, delivered_at: link.time, deliveries: [{ session_id: link.session_id,
        session_title: session?.title ?? link.session_id, presented_at: link.time }], flag: null });
  }
  const workspaces = (index.workspaces ?? []).map((workspace) => ({ ...workspace,
    sessions: sessions.filter((session) => session.workspace_id === workspace.id || workspace.id === 'unassigned' && !session.workspace_id),
    artifacts: artifacts.filter((artifact) => artifact.workspace_id === workspace.id),
  }));
  return { ...index, sessions, artifacts, workspaces, assets: { ...assets, flags: await readArtifactFlags(), session_meta: metadata } };
}

export function assetReadPolicy(index) {
  return {
    roots: (index.workspaces ?? []).filter((workspace) => workspace.path && workspace.status !== 'missing-dir').map((workspace) => workspace.path),
    allowedPaths: (index.assets?.links ?? []).filter((link) => link.state === 'confirmed' && link.relation === 'delivery').map((link) => link.path),
  };
}

export async function discoverManagedCandidates(index, workspaceIds, options = {}) {
  if (!index.ok) throw new Error('DSH 会话索引不可用，无法补查关联');
  const settings = index.assets?.settings ?? (await readAssetState()).settings;
  const chosen = workspaceIds ?? settings.workspace_ids;
  if (!Array.isArray(chosen) || chosen.length === 0) throw new Error('请先选择要跟踪的工作区');
  const workspaces = index.workspaces.filter((workspace) => chosen.includes(workspace.id));
  if (workspaces.length !== chosen.length) throw new Error('所选工作区不存在，请刷新后重试');
  const extras = (settings.extra_roots ?? []).map((path) => ({ id: `extra:${path}`, path, status: 'ok' }));
  const sessions = index.sessions.concat(extras.flatMap((extra) => index.sessions
    .filter((session) => chosen.includes(session.workspace_id)).map((session) => ({ ...session, workspace_id: extra.id }))));
  const result = await discoverCandidates({ sessions, workspaces: workspaces.concat(extras),
    settings: { ...settings, workspace_ids: chosen.concat(extras.map((extra) => extra.id)) }, history_days: settings.history_days },
    { roots: workspaces.map((workspace) => workspace.path) });
  const latest = (await readAssetState()).settings;
  if (options.background && (!latest.tracking_enabled || JSON.stringify(latest.workspace_ids.slice().sort()) !== JSON.stringify(chosen.slice().sort()) ||
      JSON.stringify((latest.extra_roots ?? []).slice().sort()) !== JSON.stringify((settings.extra_roots ?? []).slice().sort()))) {
    return { ...result, links: [], partial: true, warnings: [...result.warnings, '跟踪设置已变化，本轮候选未写入'] };
  }
  await upsertLinks(result.links);
  return result;
}

/** Canonical paths prevent directory aliases from hiding a known delivery. */
export async function cleanupContext(ctx, options = {}) {
  const index = options.cachedOnly ? { assets: await readAssetState(), ok: false } : await getManagedIndex(ctx, options);
  const links = await Promise.all((index.assets?.links ?? []).map(async (link) => ({ ...link,
    real_path: await realpath(link.path).catch(() => link.path),
  })));
  return { assetLinks: links, associationStatus: index.ok && index.index_status !== 'partial' && !index.stale ? 'complete' : 'partial' };
}

export function containedDeliveries(path, links) {
  return links.filter((link) => link.state === 'confirmed' && link.relation === 'delivery' &&
    (isInside(path, link.path) || isInside(path, link.real_path ?? link.path)));
}
