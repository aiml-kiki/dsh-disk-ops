/**
 * Read-only DSH history index for the panel's `DSH 数据` tab.
 *
 * The index is assembled only from DSH Host services:
 *   - sessionQuery.listSessions / readTitleSnapshots / readSession
 *   - sessionPersistence.list (sizeBytes / eventCount)
 *   - workspaceRegistry.list (paths and sessionIds)
 *   - workspaceController.follow (archived / pinned baseline)
 *
 * It never deletes a session or an artifact. Session archive/pin are the only
 * mutations, and they go through workspaceRegistry's documented methods.
 */

import { appendFile, mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { posix } from 'node:path';
import { cacheDir } from './platform.js';
import { directorySize, dshHome, homeDir, levelSizes } from './platform.js';
import { readCacheRecord, writeCache } from './cache.js';

/** Cache key used by cache.js. */
const INDEX_CACHE_KEY = 'dsh-index';
/** Reuse an index for one hour. */
export const DSH_INDEX_TTL_MS = 60 * 60 * 1000;

const SENSITIVE_PATTERN = /简历|resume|合同|contract|offer|证件|护照|visa|工资|salary|身份证|体检|体检报告|cv/i;

// A rebuild must not decode every unchanged historical session again. Keys
// include persisted size/event count; live sessions are always read afresh.
const sessionLogCaches = new WeakMap();
let indexRevision = 0;
const flagQueues = new Map();

/** Replay committed directory events without treating an inherited prefix as
 * the child's own activity or deliveries. Relative historical paths must use
 * the directory that was committed when each event was emitted. */
function cwdAfter(events, initial) {
  let cwd = initial;
  for (const event of events) {
    if (event?.type === 'working-directory/change' && typeof event.data?.cwd === 'string' && posix.isAbsolute(event.data.cwd)) cwd = posix.normalize(event.data.cwd);
  }
  return cwd;
}

/** `SessionRecord.live` only means attached in ctx.sessions. Archive admission
 * in dsh-agent instead consults AgentRegistry.get(id)?.status. An unavailable
 * registry cannot prove activity: leave it unknown and let the archive API
 * perform the authoritative admission check. */
function agentRunningState(ctx, sessionId) {
  try {
    const agents = ctx?.get?.('agents');
    if (!agents || typeof agents.get !== 'function') return null;
    const agent = agents.get(sessionId);
    if (!agent) return false;
    if (agent.status === 'running') return true;
    if (agent.status === 'idle') return false;
    return null;
  } catch { return null; }
}

export function sessionActivity(events = [], createdAt = null) {
  const times = events.filter((event) => /^(user\/message|assistant\/message|tool\/|deliverables\/)/.test(event?.type || ''))
    .map((event) => typeof event.time === 'number' ? event.time : Date.parse(event.time))
    .filter(Number.isFinite).sort((a, b) => a - b);
  const windows = [];
  for (const time of times) {
    const last = windows.at(-1);
    if (!last || time - last.end > 15 * 60_000) windows.push({ start: time, end: time });
    else last.end = time;
  }
  return { last_activity_at: times.length ? new Date(times.at(-1)).toISOString() : createdAt,
    activity_windows: windows };
}

const TYPE_BY_EXT = {
  '.md': '文档', '.txt': '文档', '.rtf': '文档',
  '.pdf': 'PDF', '.doc': '文档', '.docx': '文档',
  '.xls': '表格', '.xlsx': '表格', '.csv': '表格', '.tsv': '表格',
  '.ppt': '演示', '.pptx': '演示', '.key': '演示',
  '.html': 'HTML', '.htm': 'HTML', '.css': '代码', '.js': '代码', '.mjs': '代码',
  '.ts': '代码', '.tsx': '代码', '.jsx': '代码', '.json': '数据', '.yml': '配置', '.yaml': '配置',
  '.png': '图片', '.jpg': '图片', '.jpeg': '图片', '.webp': '图片', '.gif': '图片', '.svg': '图片',
  '.zip': '压缩包', '.tar': '压缩包', '.gz': '压缩包', '.tgz': '压缩包', '.7z': '压缩包', '.rar': '压缩包',
};

export class DshActionError extends Error {
  /**
   * @param {string} code
   * @param {string} message
   * @param {number} [status]
   */
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'DshActionError';
    this.code = code;
    this.status = status;
  }
}

/** @returns {string} */
export function dshIndexPath() {
  return posix.join(cacheDir(), `${INDEX_CACHE_KEY}.json`);
}

/** @returns {string} */
function flagsPath() {
  return posix.join(dshHome(), 'disk-ops', 'dsh-flags.json');
}

/** @returns {string} */
function actionsPath() {
  return posix.join(dshHome(), 'disk-ops', 'dsh-actions.ndjson');
}

/** @param {unknown} value @returns {string|null} */
export function normalizeArtifactPath(value, cwd) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  let raw = value.trim();
  if (raw.startsWith('~/')) raw = posix.join(homeDir(), raw.slice(2));
  else if (!posix.isAbsolute(raw)) raw = posix.resolve(cwd || homeDir(), raw);
  return posix.normalize(raw);
}

/** @param {string} path */
export function artifactType(path) {
  const dot = path.lastIndexOf('.');
  if (dot < 0) return '其他';
  return TYPE_BY_EXT[path.slice(dot).toLowerCase()] || '其他';
}

/** @param {string} path */
export function isSensitiveArtifact(path) {
  return SENSITIVE_PATTERN.test(path);
}

/** @returns {Promise<Record<string, 'keep'|'ignore'>>} */
export async function readArtifactFlags() {
  try {
    const raw = await readFile(flagsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('invalid flag state');
    const out = {};
    for (const [path, flag] of Object.entries(parsed)) {
      if (typeof path === 'string' && (flag === 'keep' || flag === 'ignore')) out[path] = flag;
    }
    return out;
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw new DshActionError('artifact-flags-unavailable', '产物整理标记无法读取；保留原文件，请修复后重试。', 503);
  }
}

/** @param {Record<string,string>} flags */
async function writeFlags(flags) {
  await mkdir(posix.dirname(flagsPath()), { recursive: true });
  const temporary = `${flagsPath()}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(flags, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  await rename(temporary, flagsPath());
}

/**
 * Build the DSH index from live Host services.
 *
 * @param {any} ctx
 * @returns {Promise<any>}
 */
export async function buildDshIndex(ctx) {
  const query = typeof ctx?.get === 'function' ? ctx.get('sessionQuery') : undefined;
  if (!query || typeof query.listSessions !== 'function' || typeof query.readSession !== 'function') {
    return {
      ok: false,
      error: 'dsh-unavailable',
      message: 'DSH 会话服务不可用；请在 DSH 内打开此面板。',
      generated_at: new Date().toISOString(),
    };
  }

  const persistence = typeof ctx?.get === 'function' ? ctx.get('sessionPersistence') : undefined;
  const registry = typeof ctx?.get === 'function' ? ctx.get('workspaceRegistry') : undefined;
  const controller = typeof ctx?.get === 'function' ? ctx.get('workspaceController') : undefined;

  /** @type {any[]} */
  let records = [];
  try {
    records = await query.listSessions();
  } catch (error) {
    return {
      ok: false,
      error: 'dsh-unavailable',
      message: `读取会话列表失败：${messageOf(error)}`,
      generated_at: new Date().toISOString(),
    };
  }

  /** @type {any[]} */
  let snapshots = [];
  if (persistence && typeof persistence.list === 'function') {
    try {
      snapshots = await persistence.list();
    } catch {
      snapshots = [];
    }
  }

  const snapshotById = new Map();
  for (const snapshot of snapshots) {
    if (snapshot?.header?.id) snapshotById.set(snapshot.header.id, snapshot);
  }

  const ids = records.map((record) => record.header.id);
  /** @type {Map<string, any>} */
  const titleById = new Map();
  try {
    const titles = typeof query.readTitleSnapshots === 'function'
      ? await query.readTitleSnapshots(ids)
      : [];
    for (const result of titles) {
      if (result?.status === 'fulfilled' && result.value?.title?.title) {
        titleById.set(result.sessionId, result.value.title);
      }
    }
  } catch {
    /* titles are optional */
  }

  /** @type {Map<string, any>} */
  const logById = new Map();
  const failedSessions = [];
  let logCache = sessionLogCaches.get(ctx);
  if (!logCache) { logCache = new Map(); sessionLogCaches.set(ctx, logCache); }
  await mapLimit(records, 4, async (record) => {
    const id = record.header.id;
    const snapshot = snapshotById.get(id);
    const signature = snapshot && Number.isFinite(snapshot.sizeBytes) && Number.isFinite(snapshot.eventCount)
      ? `${snapshot.sizeBytes}:${snapshot.eventCount}` : null;
    try {
      const known = logCache.get(id);
      const log = !record.live && signature && known?.signature === signature
        ? known.log : await query.readSession(id);
      if (log && Array.isArray(log.events)) {
        // A fork may include the parent's prefix. Those deliveries and activity
        // belong to the parent, not to the child that inherited its context.
        const inherited = Math.max(0, Math.min(log.events.length, Math.floor(Number(log.inheritedEventCount) || 0)));
        const ownEvents = log.events.slice(inherited);
        const initialCwd = cwdAfter(log.events.slice(0, inherited), record.header.cwd || homeDir());
        const finalCwd = cwdAfter(ownEvents, initialCwd);
        logById.set(id, { ...log, events: ownEvents, initial_cwd: initialCwd, final_cwd: finalCwd });
        if (signature && !record.live) logCache.set(id, { signature, log });
      } else failedSessions.push(id);
    } catch {
      failedSessions.push(id);
    }
  });
  const validIds = new Set(ids);
  for (const id of logCache.keys()) if (!validIds.has(id)) logCache.delete(id);
  // Bound retained logs as well as their number. Uncached sessions are still indexed.
  let cacheBytes = 0;
  for (const [id, value] of [...logCache].reverse()) {
    cacheBytes += Number(value.signature.split(':')[0]) || 0;
    if (cacheBytes > 32 * 1024 * 1024 || logCache.size > 128) logCache.delete(id);
  }

  const workspaceState = await readWorkspaceState(registry, controller);

  /** @type {any[]} */
  const sessions = records.map((record) => {
    const header = record.header || {};
    const snapshot = snapshotById.get(header.id);
    const title = titleById.get(header.id)?.title || fallbackTitle(header);
    const log = logById.get(header.id);
    const artifactCount = log ? countArtifactEvents(log.events) : 0;
    return {
      id: header.id,
      title,
      cwd: log?.final_cwd || header.cwd || null,
      created_at: header.createdAt ? new Date(header.createdAt).toISOString() : null,
      ...sessionActivity(log?.events, header.createdAt ? new Date(header.createdAt).toISOString() : null),
      index_status: log ? 'complete' : 'unavailable',
      parent_session: header.parentSession || null,
      origin: header.origin || null,
      live: record.live === true,
      running: agentRunningState(ctx, header.id),
      persisted: record.persisted === true,
      size_bytes: typeof snapshot?.sizeBytes === 'number' ? snapshot.sizeBytes : null,
      event_count: typeof snapshot?.eventCount === 'number' ? snapshot.eventCount : (log ? log.events.length : null),
      archived: workspaceState.archived.has(header.id),
      pinned: workspaceState.pinned.has(header.id),
      artifact_count: artifactCount,
      workspace_id: null,
      workspace_title: null,
    };
  });

  assignSessionWorkspaces(sessions, workspaceState.items);
  const sessionById = new Map(sessions.map((session) => [session.id, session]));

  /** @type {Map<string, any>} */
  const artifactMap = new Map();
  /** @type {Map<string, Set<string>>} */
  const sessionArtifacts = new Map();
  let deliveries = 0;

  for (const session of sessions) {
    const log = logById.get(session.id);
    if (!log) continue;
    const seen = new Set();
    let eventCwd = log.initial_cwd || session.cwd || homeDir();
    for (const event of log.events) {
      if (event?.type === 'working-directory/change') {
        eventCwd = cwdAfter([event], eventCwd);
        continue;
      }
      if (event?.type !== 'deliverables/presented') continue;
      const files = event.data && Array.isArray(event.data.files) ? event.data.files : [];
      for (const file of files) {
        if (!file || typeof file.path !== 'string') continue;
        const path = normalizeArtifactPath(file.path, eventCwd);
        if (path === null) continue;
        deliveries += 1;
        seen.add(path);
        let artifact = artifactMap.get(path);
        if (!artifact) {
          artifact = {
            path,
            name: posix.basename(path),
            type: artifactType(path),
            bytes: null,
            mtime: null,
            exists: false,
            sensitive: isSensitiveArtifact(path),
            workspace_id: null,
            workspace_title: null,
            deliveries: [],
            session_count: 0,
            delivered_at: null,
            flag: null,
          };
          artifactMap.set(path, artifact);
        }
        artifact.deliveries.push({
          evidence_id: `delivery:${session.id}:${event.seq ?? event.time ?? deliveries}:${path}`,
          session_id: session.id,
          session_title: session.title,
          presented_at: event.time ? new Date(event.time).toISOString() : null,
          turn: event.data?.turn ?? null,
          call_id: event.data?.callId ?? null,
        });
        if (event.time && (!artifact.delivered_at || event.time > Date.parse(artifact.delivered_at))) {
          artifact.delivered_at = new Date(event.time).toISOString();
        }
      }
    }
    if (seen.size > 0) sessionArtifacts.set(session.id, seen);
  }

  for (const artifact of artifactMap.values()) {
    artifact.session_count = new Set(artifact.deliveries.map((delivery) => delivery.session_id)).size;
    artifact.deliveries.sort((a, b) => String(b.presented_at || '').localeCompare(String(a.presented_at || '')));
    const session = artifact.deliveries[0] ? sessionById.get(artifact.deliveries[0].session_id) : null;
    artifact.workspace_id = workspaceForPath(artifact.path, workspaceState.items)?.id || session?.workspace_id || null;
    artifact.workspace_title = workspaceState.items.find((item) => item.id === artifact.workspace_id)?.title
      || session?.workspace_title || null;
  }

  const flags = await readArtifactFlags();
  await mapLimit([...artifactMap.values()], 8, async (artifact) => {
    try {
      const info = await stat(artifact.path);
      if (info.isFile()) {
        artifact.exists = true;
        artifact.file_status = 'exists';
        artifact.bytes = info.size;
        artifact.mtime = info.mtime.toISOString();
      }
    } catch (error) {
      artifact.exists = error.code === 'ENOENT' ? false : null;
      artifact.file_status = error.code === 'ENOENT' ? 'missing' : error.code === 'EACCES' || error.code === 'EPERM' ? 'permission-denied' : 'unavailable';
    }
    artifact.flag = flags[artifact.path] || null;
  });

  for (const session of sessions) {
    session.artifact_count = sessionArtifacts.get(session.id)?.size || 0;
  }

  const workspaces = await buildWorkspaces(workspaceState, sessions, [...artifactMap.values()]);
  const summary = await buildSummary({ sessions, artifacts: [...artifactMap.values()], deliveries });

  return {
    ok: true,
    schema_version: 1,
    index_status: failedSessions.length ? 'partial' : 'complete',
    warnings: failedSessions.length ? [`${failedSessions.length} 个会话未能读取，关联检查不完整`] : [],
    generated_at: new Date().toISOString(),
    dsh_home: dshHome(),
    summary,
    workspaces,
    sessions,
    artifacts: [...artifactMap.values()].sort((a, b) => String(b.delivered_at || '').localeCompare(String(a.delivered_at || ''))),
    cache: summary.cache,
  };
}

/**
 * Cached index. A cached index is returned immediately; pass `refresh` to
 * rebuild. A failed rebuild falls back to the cached copy.
 *
 * @param {any} ctx
 * @param {{refresh?:boolean}} [options]
 * @returns {Promise<any>}
 */
export async function getDshIndex(ctx, options = {}) {
  const cached = await readCacheRecord(INDEX_CACHE_KEY);
  if (cached && options.refresh !== true) {
    return { ...cached.record, cached: true, stale: cached.age > DSH_INDEX_TTL_MS };
  }
  try {
    const revision = indexRevision;
    const index = await buildOnce(ctx);
    if (index.ok === true && revision === indexRevision) await writeCache(INDEX_CACHE_KEY, index);
    return { ...index, cached: false, stale: revision !== indexRevision };
  } catch (error) {
    if (cached) {
      return { ...cached.record, cached: true, stale: true, error: `刷新失败：${messageOf(error)}` };
    }
    throw error;
  }
}

/** @type {Promise<any>|null} */
let building = null;

/** @param {any} ctx */
async function buildOnce(ctx) {
  if (building !== null) return building;
  building = buildDshIndex(ctx).finally(() => { building = null; });
  return building;
}

/** Remove the cached index so the next read rebuilds it. */
export async function invalidateDshIndex() {
  indexRevision += 1;
  await unlink(dshIndexPath()).catch(() => {});
}

/**
 * Archive/unarchive/pin/unpin one session. No delete path exists.
 *
 * @param {any} ctx
 * @param {string} action
 * @param {string} sessionId
 */
export async function applySessionAction(ctx, action, sessionId) {
  const registry = typeof ctx?.get === 'function' ? ctx.get('workspaceRegistry') : undefined;
  if (!registry || typeof registry.archiveSession !== 'function') {
    throw new DshActionError('dsh-unavailable', 'DSH 工作区服务不可用。', 503);
  }
  if (typeof sessionId !== 'string' || sessionId.trim() === '') {
    throw new DshActionError('invalid-session', '缺少 sessionId。', 400);
  }
  if (!['archive', 'unarchive', 'pin', 'unpin'].includes(action)) {
    throw new DshActionError('invalid-action', `不支持的会话动作：${action}`, 400);
  }
  try {
    if (action === 'archive') await registry.archiveSession(sessionId);
    else if (action === 'unarchive') await registry.unarchiveSession(sessionId);
    else if (action === 'pin') await registry.pinSession(sessionId);
    else await registry.unpinSession(sessionId);
    await invalidateDshIndex();
    await appendDshAction({ action, session_id: sessionId, ok: true });
    return { action, session_id: sessionId };
  } catch (error) {
    const code = error && typeof error === 'object' && typeof error.code === 'string' ? error.code : '';
    await appendDshAction({ action, session_id: sessionId, ok: false, error: code || messageOf(error) });
    if (/active/i.test(code) || /active|running/i.test(messageOf(error))) {
      throw new DshActionError('session-active', '会话正在运行，不能归档；请先结束当前回合。', 409);
    }
    if (/pin|archiv/i.test(code)) {
      throw new DshActionError('session-state', messageOf(error), 409);
    }
    throw new DshActionError('session-action-failed', `会话操作失败：${messageOf(error)}`, 500);
  }
}

/**
 * Persist an artifact keep/ignore flag. This writes only the plugin's flag
 * file; it never touches the artifact itself.
 *
 * @param {string} path
 * @param {'keep'|'ignore'|'clear'} flag
 */
export async function setArtifactFlag(path, flag) {
  const normalized = normalizeArtifactPath(path, homeDir());
  if (normalized === null) throw new DshActionError('invalid-path', '缺少产物路径。', 400);
  if (!['keep', 'ignore', 'clear'].includes(flag)) throw new DshActionError('invalid-flag', '标记必须为保留、忽略或清除。', 400);
  const key = flagsPath();
  const previous = flagQueues.get(key) || Promise.resolve();
  const operation = previous.catch(() => {}).then(async () => {
    const flags = await readArtifactFlags();
    if (flag === 'clear') delete flags[normalized];
    else flags[normalized] = flag;
    await writeFlags(flags);
    await invalidateDshIndex();
    return { path: normalized, flag: flag === 'clear' ? null : flag };
  });
  flagQueues.set(key, operation);
  try { return await operation; } finally { if (flagQueues.get(key) === operation) flagQueues.delete(key); }
}

/**
 * Read the recent DSH action log; the panel's small "最近清理" card uses it.
 * @param {number} [limit]
 */
export async function readDshActions(limit = 5) {
  try {
    const raw = await readFile(actionsPath(), 'utf8');
    const rows = raw.split('\n').filter(Boolean).map((line) => {
      try { return JSON.parse(line); } catch { return null; }
    }).filter(Boolean);
    return rows.slice(-Math.max(1, Math.min(50, limit))).reverse();
  } catch {
    return [];
  }
}

async function appendDshAction(record) {
  try {
    await mkdir(posix.dirname(actionsPath()), { recursive: true });
    await appendFile(actionsPath(), `${JSON.stringify({ ts: new Date().toISOString(), ...record })}\n`, 'utf8');
  } catch {
    /* audit must not fail the action */
  }
}

// ── workspaces ─────────────────────────────────────────────────────────────

/**
 * @param {any} registry
 * @param {any} controller
 */
function baseNameSafe(path) {
  return posix.basename(String(path || '')) || 'Workspace';
}

async function readWorkspaceState(registry, controller) {
  /** @type {any[]} */
  let items = [];
  if (registry && typeof registry.list === 'function') {
    try {
      items = registry.list().map((workspace) => ({
        id: workspace.id,
        title: workspace.title || posix.basename(workspace.path),
        path: workspace.path,
        sessionIds: Array.isArray(workspace.sessionIds) ? workspace.sessionIds : [],
        status: 'ok',
      }));
    } catch {
      items = [];
    }
  }

  /** @type {Set<string>} */
  const archived = new Set();
  /** @type {Set<string>} */
  const pinned = new Set();
  if (controller && typeof controller.follow === 'function') {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 1200);
    try {
      for await (const frame of controller.follow(abort.signal)) {
        if (frame?.type === 'baseline' && frame.value) {
          if (Array.isArray(frame.value.items) && frame.value.items.length > 0) {
            items = frame.value.items.map((workspace) => ({
              id: workspace.workspaceId || workspace.id,
              title: workspace.title || baseNameSafe(workspace.path),
              path: workspace.path,
              sessionIds: Array.isArray(workspace.sessionIds) ? workspace.sessionIds : [],
              status: 'ok',
            }));
          }
          for (const id of frame.value.archivedSessionIds || []) archived.add(id);
          for (const id of frame.value.pinnedSessionIds || []) pinned.add(id);
          break;
        }
      }
    } catch {
      /* baseline is optional; registry items still work */
    } finally {
      clearTimeout(timer);
      abort.abort();
    }
  }

  await mapLimit(items, 6, async (item) => {
    try {
      const info = await stat(item.path);
      item.status = info.isDirectory() ? 'ok' : 'missing-dir';
    } catch {
      item.status = 'missing-dir';
    }
  });

  return { items, archived, pinned };
}

/** @param {any[]} sessions @param {any[]} workspaces */
function assignSessionWorkspaces(sessions, workspaces) {
  const bySession = new Map();
  for (const workspace of workspaces) {
    for (const id of workspace.sessionIds || []) bySession.set(id, workspace);
  }
  for (const session of sessions) {
    let workspace = bySession.get(session.id) || null;
    if (!workspace && session.cwd) workspace = workspaceForPath(session.cwd, workspaces);
    session.workspace_id = workspace ? workspace.id : null;
    session.workspace_title = workspace ? workspace.title : null;
  }
}

/** @param {string} path @param {any[]} workspaces */
function workspaceForPath(path, workspaces) {
  let best = null;
  let bestLength = -1;
  for (const workspace of workspaces) {
    const root = workspace.path;
    if (typeof root !== 'string' || root === '') continue;
    if (path === root || path.startsWith(root.endsWith('/') ? root : `${root}/`)) {
      if (root.length > bestLength) {
        best = workspace;
        bestLength = root.length;
      }
    }
  }
  return best;
}

/** @param {any} state @param {any[]} sessions @param {any[]} artifacts */
async function buildWorkspaces(state, sessions, artifacts) {
  let items = state.items;
  if (items.length === 0) {
    const byCwd = new Map();
    for (const session of sessions) {
      if (!session.cwd) continue;
      if (!byCwd.has(session.cwd)) {
        byCwd.set(session.cwd, {
          id: `cwd:${session.cwd}`,
          title: posix.basename(session.cwd),
          path: session.cwd,
          sessionIds: [],
          status: 'ok',
        });
      }
      byCwd.get(session.cwd).sessionIds.push(session.id);
    }
    items = [...byCwd.values()];
    assignSessionWorkspaces(sessions, items);
    for (const artifact of artifacts) {
      const owner = workspaceForPath(artifact.path, items);
      if (owner) { artifact.workspace_id = owner.id; artifact.workspace_title = owner.title; }
    }
  }

  const workspaces = items.map((workspace) => {
    const wsSessions = sessions
      .filter((session) => session.workspace_id === workspace.id)
      .sort((a, b) => String(b.last_activity_at || '').localeCompare(String(a.last_activity_at || '')));
    const wsArtifacts = artifacts.filter((artifact) => artifact.workspace_id === workspace.id);
    return {
      id: workspace.id,
      title: workspace.title || posix.basename(workspace.path),
      path: workspace.path,
      status: workspace.status || 'ok',
      bytes: null,
      bytes_status: 'pending',
      session_count: wsSessions.length,
      artifact_count: wsArtifacts.length,
      session_bytes: wsSessions.reduce((sum, session) => sum + (session.size_bytes || 0), 0),
      artifact_bytes: wsArtifacts.reduce((sum, artifact) => sum + (artifact.bytes || 0), 0),
      last_session_at: wsSessions[0]?.last_activity_at || null,
      sessions: wsSessions,
      artifacts: wsArtifacts,
    };
  });

  const unassignedSessions = sessions
    .filter((session) => session.workspace_id === null)
    .sort((a, b) => String(b.last_activity_at || '').localeCompare(String(a.last_activity_at || '')));
  const unassignedArtifacts = artifacts.filter((artifact) => artifact.workspace_id === null);
  if (unassignedSessions.length > 0 || unassignedArtifacts.length > 0) {
    workspaces.push({
      id: 'unassigned',
      title: '未归属',
      path: '',
      status: 'unassigned',
      bytes: null,
      bytes_status: 'unassigned',
      session_count: unassignedSessions.length,
      artifact_count: unassignedArtifacts.length,
      session_bytes: unassignedSessions.reduce((sum, session) => sum + (session.size_bytes || 0), 0),
      artifact_bytes: unassignedArtifacts.reduce((sum, artifact) => sum + (artifact.bytes || 0), 0),
      last_session_at: unassignedSessions[0]?.last_activity_at || null,
      sessions: unassignedSessions,
      artifacts: unassignedArtifacts,
    });
  }

  await mapLimit(workspaces, 4, async (workspace) => {
    if (workspace.status === 'missing-dir') {
      workspace.bytes_status = 'missing';
      return;
    }
    if (workspace.status === 'unassigned' || workspace.path === '') {
      workspace.bytes_status = 'unassigned';
      return;
    }
    const sized = await directorySize(workspace.path, 5000);
    workspace.bytes = sized.size;
    workspace.bytes_status = sized.status;
  });

  workspaces.sort((a, b) => (b.bytes ?? -1) - (a.bytes ?? -1));
  return workspaces;
}

async function buildSummary({ sessions, artifacts, deliveries }) {
  const root = dshHome();
  const [attachments, cacheSize, plugins, storages, cacheDirs] = await Promise.all([
    safeSize(posix.join(root, 'attachments')),
    safeSize(posix.join(root, 'cache')),
    safeSize(posix.join(root, 'profiles', '.generations', 'live')),
    safeSize(posix.join(root, 'storages')),
    safeCacheDirs(posix.join(root, 'cache')),
  ]);
  const sessionBytes = sessions.reduce((sum, session) => sum + (session.size_bytes || 0), 0);
  const total = [sessionBytes, attachments, cacheSize, plugins, storages]
    .filter((value) => typeof value === 'number')
    .reduce((sum, value) => sum + value, 0);
  return {
    sessions: { count: sessions.length, bytes: sessionBytes },
    artifacts: { count: artifacts.length, deliveries },
    attachments: { bytes: attachments },
    cache: { bytes: cacheSize, dirs: cacheDirs },
    plugins: { bytes: plugins, note: 'live 依赖，不建议清理' },
    storages: { bytes: storages },
    total_bytes: total,
  };
}

async function safeSize(path) {
  try {
    const result = await directorySize(path, 4000);
    return result.size;
  } catch {
    return null;
  }
}

async function safeCacheDirs(path) {
  try {
    const result = await levelSizes(path, 2500);
    return result.entries.map((entry) => ({
      name: posix.basename(entry.path),
      bytes: entry.size,
    })).sort((a, b) => b.bytes - a.bytes);
  } catch {
    return [];
  }
}

function countArtifactEvents(events) {
  let count = 0;
  for (const event of events) {
    if (event?.type !== 'deliverables/presented') continue;
    const files = event.data && Array.isArray(event.data.files) ? event.data.files : [];
    for (const file of files) if (file && typeof file.path === 'string') count += 1;
  }
  return count;
}

function fallbackTitle(header) {
  if (header.cwd) return posix.basename(header.cwd) || '未命名会话';
  return `会话 ${String(header.id || '').slice(0, 8)}`;
}

/** @param {string} text */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Run async work with a small concurrency cap; one rejection is isolated.
 * @template T
 * @param {readonly T[]} items
 * @param {number} limit
 * @param {(item:T,index:number)=>Promise<any>} fn
 */
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let index = 0;
  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
    for (;;) {
      const current = index;
      index += 1;
      if (current >= items.length) return;
      try {
        results[current] = await fn(items[current], current);
      } catch (error) {
        results[current] = undefined;
      }
    }
  });
  await Promise.all(workers);
  return results;
}

