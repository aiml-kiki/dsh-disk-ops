/** Local association evidence, bounded previews and user-requested saved versions. */
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, opendir, readFile, realpath, rename, stat, unlink } from 'node:fs/promises';
import { posix } from 'node:path';
import { dshHome, isPrivatePath } from './platform.js';

export const DEFAULT_ASSET_SETTINGS = Object.freeze({
  tracking_enabled: true, workspace_ids: [], extra_roots: [], history_days: 30,
  max_file_bytes: 50_000_000, max_total_bytes: 500_000_000,
});
const queues = new Map();
const RELATIONS = new Set(['delivery', 'modified', 'manual', 'candidate']);
const STATES = new Set(['confirmed', 'pending', 'rejected']);
const EXCLUDED = new Set(['.git', '.hg', '.svn', 'node_modules', 'vendor', '.next', '.nuxt', 'dist', 'build', 'target', '.cache', '__pycache__', '.venv', 'venv', '.Trash']);
const TEXT_EXTENSIONS = new Set(['.txt', '.md', '.markdown', '.json', '.jsonl', '.csv', '.tsv', '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.go', '.rs', '.java', '.c', '.cpp', '.h', '.css', '.html', '.htm', '.xml', '.yaml', '.yml', '.toml', '.log', '.sh', '.sql', '.ini', '.conf']);
const IMAGE_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };

export class AssetError extends Error {
  constructor(code, message, status = 400) { super(message); this.name = 'AssetError'; this.code = code; this.status = status; }
}
const rootOf = (options = {}) => posix.resolve(options.dataRoot || posix.join(dshHome(), 'disk-ops', 'assets'));
const inside = (path, root) => path === root || path.startsWith(root + '/');
const timestamp = (options) => new Date(options?.now ?? Date.now()).toISOString();
const hash = (value) => createHash('sha256').update(value).digest('hex');
const emptyState = () => ({ schema_version: 1, links: [], versions: [], settings: { ...DEFAULT_ASSET_SETTINGS, workspace_ids: [], extra_roots: [] } });

async function serial(options, action) {
  const root = rootOf(options);
  const previous = queues.get(root) || Promise.resolve();
  const next = previous.catch(() => {}).then(action);
  queues.set(root, next);
  try { return await next; } finally { if (queues.get(root) === next) queues.delete(root); }
}

export async function readAssetState(options = {}) {
  try {
    const state = JSON.parse(await readFile(posix.join(rootOf(options), 'state.json'), 'utf8'));
    if (state.schema_version !== 1 || !Array.isArray(state.links) || !Array.isArray(state.versions) || !state.settings || typeof state.settings !== 'object') {
      throw new Error('unsupported schema');
    }
    if (Array.isArray(state.settings) ||
      state.links.some((link) => !link || typeof link.id !== 'string' || typeof link.path !== 'string' || !posix.isAbsolute(link.path) || typeof link.session_id !== 'string' || !RELATIONS.has(link.relation) || !STATES.has(link.state)) ||
      state.versions.some((version) => !version || typeof version.id !== 'string' || typeof version.storage_path !== 'string' || !Number.isSafeInteger(version.bytes) || version.bytes < 0) ||
      ['workspace_ids','extra_roots'].some((key) => state.settings[key] !== undefined && (!Array.isArray(state.settings[key]) || state.settings[key].some((value) => typeof value !== 'string'))) ||
      ['history_days','max_file_bytes','max_total_bytes'].some((key) => state.settings[key] !== undefined && (!Number.isSafeInteger(state.settings[key]) || state.settings[key] < 1))) {
      throw new Error('invalid asset data');
    }
    return { ...state, settings: { ...DEFAULT_ASSET_SETTINGS, ...state.settings, workspace_ids: [...(state.settings.workspace_ids || [])], extra_roots: [...(state.settings.extra_roots || [])] } };
  } catch (error) {
    if (error.code === 'ENOENT') return emptyState();
    throw new AssetError('asset-state-unavailable', '关联索引无法读取；保留原数据，请修复后重试。', 503);
  }
}

async function writeState(state, options) {
  const root = rootOf(options);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const temporary = posix.join(root, `.state-${randomUUID()}.tmp`);
  try {
    const file = await open(temporary, 'wx', 0o600);
    try { await file.writeFile(JSON.stringify(state) + '\n'); await file.sync(); } finally { await file.close(); }
    await rename(temporary, posix.join(root, 'state.json'));
  } finally { await unlink(temporary).catch(() => {}); }
  return state;
}

function normalizedLink(link, options) {
  if (!link || typeof link.session_id !== 'string' || !link.session_id.trim() || typeof link.path !== 'string' || !posix.isAbsolute(link.path)) {
    throw new AssetError('invalid-link', '关联需要会话 ID 与绝对文件路径。');
  }
  const relation = link.relation || 'candidate';
  if (!RELATIONS.has(relation)) throw new AssetError('invalid-relation', '不支持的关联类型。');
  const path = posix.normalize(link.path);
  const evidence = String(link.evidence_id || `${link.source || relation}:${link.time || ''}`);
  const state = link.state || (relation === 'candidate' ? 'pending' : 'confirmed');
  if (!STATES.has(state)) throw new AssetError('invalid-state', '不支持的关联状态。');
  // A time coincidence remains pending unless a person explicitly confirms it.
  if (relation === 'candidate' && state === 'confirmed' && link.resolved_by !== 'user') {
    throw new AssetError('unproven-link', '时间候选不能自动确认为关联。');
  }
  return {
    id: hash(`${link.session_id}\0${path}\0${relation}\0${evidence}`).slice(0, 24),
    session_id: link.session_id, path, relation, state,
    source: String(link.source || relation).slice(0, 160), evidence_id: evidence.slice(0, 1024),
    time: link.time || timestamp(options), reason: String(link.reason || '').slice(0, 2000),
    ...(typeof link.workspace_id === 'string' ? { workspace_id: link.workspace_id } : {}),
    ...(link.resolved_by === 'user' ? { resolved_by: 'user' } : {}),
  };
}

export async function upsertLinks(links, options = {}) {
  if (!Array.isArray(links) || links.length > 20_000) throw new AssetError('invalid-links', '关联批次无效或过大。');
  const incoming = links.map((link) => normalizedLink(link, options));
  return serial(options, async () => {
    const state = await readAssetState(options);
    const before = JSON.stringify(state.links);
    const index = new Map(state.links.map((link) => [link.id, link]));
    for (const link of incoming) {
      const existing = index.get(link.id);
      // Rebuilt history cannot overwrite user decisions.
      index.set(link.id, existing?.resolved_by === 'user' ? existing : { ...existing, ...link });
    }
    if (incoming.length === 0) return state;
    state.links = [...index.values()];
    if (JSON.stringify(state.links) === before) return state;
    return writeState(state, options);
  });
}

export async function updateLink(patch, options = {}) {
  if (!patch || !STATES.has(patch.state)) throw new AssetError('invalid-state', '请选择确认、排除或待确认。');
  return serial(options, async () => {
    const state = await readAssetState(options);
    const link = state.links.find((item) => item.id === patch.id);
    if (!link) throw new AssetError('link-not-found', '关联记录不存在。', 404);
    link.state = patch.state;
    link.resolved_by = 'user';
    link.resolved_at = timestamp(options);
    return writeState(state, options);
  });
}

export async function updateSettings(patch, options = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) throw new AssetError('invalid-settings', '设置格式无效。');
  const allowed = new Set(Object.keys(DEFAULT_ASSET_SETTINGS));
  for (const key of Object.keys(patch)) if (!allowed.has(key)) throw new AssetError('invalid-settings', `不支持的设置：${key}`);
  if ('tracking_enabled' in patch && typeof patch.tracking_enabled !== 'boolean') throw new AssetError('invalid-settings', '后台关联开关必须为布尔值。');
  if ('workspace_ids' in patch && (!Array.isArray(patch.workspace_ids) || patch.workspace_ids.length > 256 || patch.workspace_ids.some((id) => typeof id !== 'string' || id.length > 512))) throw new AssetError('invalid-settings', '工作区列表无效。');
  if ('extra_roots' in patch && (!Array.isArray(patch.extra_roots) || patch.extra_roots.length > 16 || patch.extra_roots.some((path) => typeof path !== 'string' || !posix.isAbsolute(path) || posix.normalize(path) === '/' || inside(posix.normalize(path), rootOf(options))))) throw new AssetError('invalid-settings', '附加目录必须是有效的绝对路径。');
  for (const key of ['history_days', 'max_file_bytes', 'max_total_bytes']) {
    if (key in patch && (!Number.isSafeInteger(patch[key]) || patch[key] < 1 || patch[key] > (key === 'history_days' ? 3650 : 100_000_000_000))) throw new AssetError('invalid-settings', `设置数值无效：${key}`);
  }
  return serial(options, async () => {
    const state = await readAssetState(options);
    state.settings = { ...state.settings, ...patch, workspace_ids: [...new Set(patch.workspace_ids || state.settings.workspace_ids)], extra_roots: [...new Set(patch.extra_roots || state.settings.extra_roots || [])] };
    return writeState(state, options);
  });
}

/** Authorize against real workspace roots, or a trusted explicit delivery path. */
async function authorizedFile(path, options) {
  if (typeof path !== 'string' || !posix.isAbsolute(path)) throw new AssetError('invalid-path', '文件路径必须是绝对路径。');
  const normalized = posix.normalize(path);
  if (isPrivatePath(normalized)) throw new AssetError('protected-path', '此目录受 macOS 隐私保护。', 403);
  let target;
  try { target = await realpath(normalized); } catch (error) {
    throw new AssetError(error.code === 'ENOENT' ? 'file-missing' : 'file-unavailable', error.code === 'ENOENT' ? '文件不存在。' : '文件不可读取。', error.code === 'ENOENT' ? 404 : 403);
  }
  if (isPrivatePath(target)) throw new AssetError('protected-path', '此目录受 macOS 隐私保护。', 403);
  const dataRoot = rootOf(options);
  const realDataRoot = await realpath(dataRoot).catch(() => dataRoot);
  if (inside(normalized, dataRoot) || inside(target, realDataRoot)) throw new AssetError('protected-path', '插件索引和保存版本不作为源文件读取。', 403);
  const roots = await Promise.all((options.roots || []).map(async (root) => ({ given: posix.resolve(root), real: await realpath(root).catch(() => null) })));
  const allowedRoot = roots.some((root) => root.real && inside(target, root.real) && inside(normalized, root.given));
  // Explicit delivery permission must not follow a symlink outside its recorded path.
  const allowedPath = (options.allowedPaths || []).some((item) => posix.normalize(item) === normalized) && target === normalized;
  if (!allowedRoot && !allowedPath) throw new AssetError('path-outside-workspace', '文件不在已授权工作区或明确交付记录内。', 403);
  const source = await open(target, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await source.stat();
    if (!info.isFile()) throw new AssetError('not-a-file', '只能读取普通文件。');
    const current = await stat(normalized);
    if (current.dev !== info.dev || current.ino !== info.ino || await realpath(normalized) !== target) throw new AssetError('file-changed', '文件路径发生变化，请重试。', 409);
    return { source, info, target, path: normalized };
  } catch (error) { await source.close(); throw error; }
}

export async function assertAssetPath(path, options = {}) {
  const { source, target, info } = await authorizedFile(path, options);
  await source.close();
  return { path: posix.normalize(path), real: target, info };
}

const unchanged = (a, b) => a.dev === b.dev && a.ino === b.ino && a.size === b.size && a.mtimeMs === b.mtimeMs && a.ctimeMs === b.ctimeMs;

export async function saveVersion(request, options = {}) {
  return serial(options, async () => {
    const state = await readAssetState(options);
    const { source, info, target, path } = await authorizedFile(request?.path, options);
    let destination;
    try {
      // Charge orphaned snapshots left by a crash too; never silently evict them.
      let storedBytes = 0;
      try {
        const directory = posix.join(rootOf(options), 'versions');
        if (await realpath(directory) !== posix.join(await realpath(rootOf(options)), 'versions')) throw new AssetError('protected-path', '版本存储目录不能指向外部路径。', 403);
        const entries = await opendir(directory);
        for await (const entry of entries) {
          const saved = await lstat(posix.join(directory, entry.name));
          if (!saved.isFile()) throw new AssetError('protected-path', '版本存储包含异常文件，请检查后重试。', 403);
          storedBytes += saved.size;
        }
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      const used = Math.max(storedBytes, state.versions.reduce((sum, item) => sum + item.bytes, 0));
      if (info.size > state.settings.max_file_bytes) throw new AssetError('version-file-budget', '文件超过单个版本预算，请调整预算后重试。', 413);
      if (used + info.size > state.settings.max_total_bytes) throw new AssetError('version-total-budget', '已保存版本超过总预算；不会自动删除旧版本。', 413);
      const id = randomUUID();
      const directory = posix.join(rootOf(options), 'versions');
      await mkdir(directory, { recursive: true, mode: 0o700 });
      if (await realpath(directory) !== posix.join(await realpath(rootOf(options)), 'versions')) throw new AssetError('protected-path', '版本存储目录不能指向外部路径。', 403);
      destination = posix.join(directory, id);
      const output = await open(destination, 'wx', 0o600);
      const digest = createHash('sha256');
      let bytes = 0;
      try {
        const buffer = Buffer.alloc(64 * 1024);
        while (true) {
          const { bytesRead } = await source.read(buffer, 0, buffer.length, bytes);
          if (!bytesRead) break;
          bytes += bytesRead;
          if (bytes > state.settings.max_file_bytes || used + bytes > state.settings.max_total_bytes) throw new AssetError('file-changed', '保存期间文件变大，已取消保存。', 409);
          digest.update(buffer.subarray(0, bytesRead));
          await output.writeFile(buffer.subarray(0, bytesRead));
        }
        await output.sync();
      } finally { await output.close(); }
      if (bytes !== info.size || !unchanged(info, await source.stat()) || !unchanged(info, await stat(path)) || await realpath(path) !== target) throw new AssetError('file-changed', '保存期间文件发生变化，已取消保存。', 409);
      const version = {
        id, path, session_id: typeof request.session_id === 'string' ? request.session_id : null,
        saved_at: timestamp(options), bytes, sha256: digest.digest('hex'),
        storage_path: destination, name: posix.basename(path), kind: 'current-content',
        note: '保存时的当前内容，不代表历史交付时的版本。',
      };
      state.versions.push(version);
      await writeState(state, options);
      destination = undefined;
      return version;
    } finally { await source.close(); if (destination) await unlink(destination).catch(() => {}); }
  });
}

function imageSignature(mime, bytes) {
  if (mime === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (mime === 'image/jpeg') return bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (mime === 'image/gif') return /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString('ascii'));
  if (mime === 'image/webp') return bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP';
  return false;
}

export async function readPreview(path, options = {}) {
  const { source, info } = await authorizedFile(path, options);
  try {
    const ext = posix.extname(path).toLowerCase();
    const base = { path, name: posix.basename(path), bytes: info.size, modified_at: info.mtime.toISOString() };
    const mime = IMAGE_MIME[ext];
    if (!mime && !TEXT_EXTENSIONS.has(ext)) return { ...base, kind: 'unsupported', message: '此格式请在系统应用中打开。' };
    const cap = mime ? 5_000_000 : 200_000;
    if (mime && info.size > cap) return { ...base, kind: 'unsupported', message: '图片超过 5 MB 预览上限。' };
    const buffer = Buffer.alloc(Math.min(info.size, cap));
    const { bytesRead } = await source.read(buffer, 0, buffer.length, 0);
    const bytes = buffer.subarray(0, bytesRead);
    if (!unchanged(info, await source.stat())) throw new AssetError('file-changed', '预览期间文件发生变化，请刷新。', 409);
    if (mime) {
      if (!imageSignature(mime, bytes)) return { ...base, kind: 'unsupported', message: '图片内容与格式不符。' };
      return { ...base, kind: 'image', mime, data_url: `data:${mime};base64,${bytes.toString('base64')}`, truncated: false };
    }
    if (bytes.includes(0)) return { ...base, kind: 'unsupported', message: '二进制文件不提供文本预览。' };
    return { ...base, kind: 'text', text: bytes.toString('utf8'), truncated: info.size > cap };
  } finally { await source.close(); }
}

/** Bounded metadata-only traversal. No time-based candidate is auto-confirmed. */
export async function discoverCandidates(input, options = {}) {
  const settings = { ...DEFAULT_ASSET_SETTINGS, ...(input.settings || {}), ...(input.history_days ? { history_days: input.history_days } : {}) };
  const now = options.now ?? Date.now();
  const cutoff = now - settings.history_days * 86_400_000;
  const maxEntries = options.maxEntries ?? 10_000;
  const deadline = Date.now() + (options.budgetMs ?? 3000);
  const links = [], warnings = [];
  let scanned = 0, partial = false;
  const selected = new Set(settings.workspace_ids);
  const workspaces = (input.workspaces || []).filter((workspace) => selected.has(workspace.id));
  const dataRoot = rootOf(options);
  const signal = options.signal;
  for (const workspace of workspaces) {
    let root;
    try { root = await realpath(workspace.path); } catch { warnings.push(`工作区不可读取：${workspace.id}`); continue; }
    if (isPrivatePath(root)) { warnings.push(`跳过隐私保护目录：${workspace.id}`); continue; }
    const sessions = (input.sessions || []).filter((session) => session.workspace_id === workspace.id);
    const stack = [root];
    while (stack.length) {
      if (scanned >= maxEntries || Date.now() > deadline || signal?.aborted) { partial = true; break; }
      const directory = stack.pop();
      if (inside(directory, dataRoot) || isPrivatePath(directory)) continue;
      try { if (!inside(await realpath(directory), root)) continue; } catch { continue; }
      let entries;
      try { entries = await opendir(directory); } catch { warnings.push(`目录不可读取：${directory}`); partial = true; continue; }
      for await (const entry of entries) {
        if (scanned >= maxEntries || Date.now() > deadline || signal?.aborted) { partial = true; break; }
        scanned += 1;
        if (entry.isSymbolicLink() || EXCLUDED.has(entry.name)) continue;
        const path = posix.join(directory, entry.name);
        if (inside(path, dataRoot) || isPrivatePath(path)) continue;
        if (entry.isDirectory()) { stack.push(path); continue; }
        if (!entry.isFile()) continue;
        let info;
        try {
          // Re-resolve after traversal to reject directory symlink substitutions.
          if (!inside(await realpath(path), root)) continue;
          info = await lstat(path);
          if (!info.isFile()) continue;
        } catch { continue; }
        if (info.mtimeMs < cutoff || info.mtimeMs > now + 1000) continue;
        for (const session of sessions) {
          // Consumers supply actual event windows; never use creation-to-now.
          const windows = session.activity_windows || [];
          const matching = windows.find((window) => {
            const start = typeof window.start === 'number' ? window.start : Date.parse(window.start);
            const end = typeof window.end === 'number' ? window.end : Date.parse(window.end);
            return Number.isFinite(start) && Number.isFinite(end) && start <= info.mtimeMs && info.mtimeMs <= end;
          });
          if (!matching) continue;
          if (links.length >= 20_000) { partial = true; break; }
          links.push(normalizedLink({
            session_id: session.id, workspace_id: workspace.id, path,
            relation: 'candidate', state: 'pending', source: 'mtime-window',
            evidence_id: `mtime:${info.mtimeMs}`, time: info.mtime.toISOString(),
            reason: '位于此工作区，修改时间落在该会话实际活动时段；尚不能证明由该会话创建或修改。',
          }, options));
        }
      }
    }
    if (partial && (scanned >= maxEntries || Date.now() > deadline || signal?.aborted)) break;
  }
  return { links, scanned, partial, warnings, generated_at: timestamp(options) };
}

/** Preview only a registered saved version; a caller cannot supply a storage path. */
export async function readVersionPreview(id, options = {}) {
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) throw new AssetError('version-not-found', '保存版本不存在。', 404);
  const state = await readAssetState(options);
  const version = state.versions.find((item) => item.id === id);
  if (!version) throw new AssetError('version-not-found', '保存版本不存在。', 404);
  const expected = posix.join(rootOf(options), 'versions', id);
  const canonicalRoot = await realpath(rootOf(options));
  if (version.storage_path !== expected || await realpath(expected) !== posix.join(canonicalRoot, 'versions', id)) throw new AssetError('protected-path', '保存版本路径校验失败。', 403);
  const file = await open(expected, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size !== version.bytes) throw new AssetError('version-changed', '保存版本内容已发生变化。', 409);
    const base = { path: version.path, name: version.name, bytes: version.bytes, saved_at: version.saved_at, version_id: id };
    if (info.size > 50_000_000) return { ...base, kind: 'unsupported', message: '保存版本超过 50 MB 校验预览上限。' };
    const ext = posix.extname(version.name).toLowerCase();
    const mime = IMAGE_MIME[ext];
    const cap = mime ? 5_000_000 : 200_000;
    const digest = createHash('sha256');
    const chunks = [];
    const buffer = Buffer.alloc(64 * 1024);
    let read = 0, kept = 0;
    while (true) {
      const { bytesRead } = await file.read(buffer, 0, buffer.length, read);
      if (!bytesRead) break;
      read += bytesRead;
      if (read > 50_000_000) throw new AssetError('version-changed', '保存版本内容已发生变化。', 409);
      digest.update(buffer.subarray(0, bytesRead));
      if (kept < cap) { const portion = buffer.subarray(0, Math.min(bytesRead, cap - kept)); chunks.push(Buffer.from(portion)); kept += portion.length; }
    }
    if (read !== info.size || !unchanged(info, await file.stat()) || digest.digest('hex') !== version.sha256) throw new AssetError('version-changed', '保存版本校验失败，内容可能已被修改。', 409);
    const bytes = Buffer.concat(chunks);
    if (mime && info.size <= cap && imageSignature(mime, bytes)) return { ...base, kind: 'image', mime, data_url: `data:${mime};base64,${bytes.toString('base64')}`, truncated: false, verified: true };
    if (!mime && TEXT_EXTENSIONS.has(ext) && !bytes.includes(0)) return { ...base, kind: 'text', text: bytes.toString('utf8'), truncated: info.size > cap, verified: true };
    return { ...base, kind: 'unsupported', message: '此格式不提供内联预览。', verified: true };
  } finally { await file.close(); }
}

export const readSavedVersion = readVersionPreview;
