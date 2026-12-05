/** Host-owned observation. File changes only trigger candidate discovery; they
 * never prove which session wrote a file. All host resources have a disposer. */
import { watch as watchFs } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { isAbsolute, relative, resolve, sep } from 'node:path';

const WRITERS = new Set(['write', 'create', 'edit', 'str_replace', 'str-replace-editor', 'multi-edit']);
const EXCLUDED = new Set(['.git', 'node_modules', '.next', '.cache', '__pycache__', 'dist', 'build', 'target']);
const inside = (root, path) => path === root || path.startsWith(root + sep);
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
function argsOf(value) {
  if (object(value)) return value;
  try { const parsed = JSON.parse(value); return object(parsed) ? parsed : {}; } catch { return {}; }
}
function failed(message) {
  return message.isError === true || (Array.isArray(message.content) && message.content.some((block) => block?.type === 'tool-result' && block.isError === true));
}

/**
 * Dependencies isolate the observer from storage and make fake-host tests possible.
 * discover({index,workspace_ids,history_days}) performs bounded candidate backfill.
 * persistLinks([{session_id,path,relation,state,source,evidence_id,time}]) is idempotent.
 */
export function startAssetTracking(ctx, options = {}) {
  const { getSettings = async () => ({}), loadIndex = async () => ({}),
    discover = async () => {}, persistLinks = async () => {}, invalidate = () => {},
    watch = watchFs, debounceMs = 500, pollMs = 30000 } = options;
  const watchers = new Map();
  const calls = new Map();
  const seen = new Set();
  let pendingEvents = 0;
  let configurationKey = '';
  let disposed = false;
  let timer = null;
  let running = Promise.resolve();
  let refreshRequested = false;
  let generation = 0;
  let cachedIndex = {};
  let discoveryNeeded = true;
  let backfillPartial = false;
  const info = { enabled: false, monitoring: false, event_feed: false, coverage: 'paused',
    selected_workspaces: 0, watched_workspaces: 0, last_scan_at: null,
    gap: { since: new Date().toISOString(), reason: '启动前的文件变化未实时观察' }, error: null };
  const reportError = (error) => { info.error = String(error?.message || error); info.coverage = 'partial'; };
  const serialize = (fn) => {
    running = running.then(() => disposed ? undefined : fn()).catch(reportError);
    return running;
  };
  function stopWatchers() {
    for (const watcher of watchers.values()) watcher.close();
    watchers.clear(); info.watched_workspaces = 0; info.monitoring = false;
  }
  function schedule() {
    discoveryNeeded = true;
    if (disposed || timer) return;
    timer = setTimeout(() => { timer = null; void refresh(); }, debounceMs);
    timer.unref?.();
  }
  async function configuration() {
    const settings = await getSettings();
    if (disposed) return null;
    const enabled = settings.tracking_enabled === true;
    const ids = Array.isArray(settings.workspace_ids) ? settings.workspace_ids : [];
    const nextKey = JSON.stringify([enabled, [...ids].sort(), [...(settings.extra_roots || [])].sort()]);
    if (configurationKey !== nextKey) {
      configurationKey = nextKey; generation += 1; calls.clear(); discoveryNeeded = true;
    }
    info.enabled = enabled; info.selected_workspaces = ids.length + (settings.extra_roots || []).length;
    if (!enabled || ids.length === 0) {
      calls.clear(); stopWatchers();
      info.coverage = 'paused';
      info.gap ||= { since: new Date().toISOString(), reason: !enabled ? '自动关联已暂停' : '尚未选择跟踪工作区' };
      return null;
    }
    return { settings, ids };
  }
  async function selectedRoots(index, ids, extraRoots = []) {
    const roots = [];
    for (const workspace of index.workspaces || []) {
      if (!ids.includes(workspace.id) || !isAbsolute(workspace.path || '') || workspace.status === 'missing-dir') continue;
      try { roots.push({ id: workspace.id, alias: resolve(workspace.path), path: await realpath(workspace.path) }); } catch (error) { reportError(error); }
    }
    for (const path of extraRoots) {
      try { roots.push({ id: `extra:${path}`, extra: true, alias: resolve(path), path: await realpath(path) }); } catch (error) { reportError(error); }
    }
    return roots;
  }
  const rootEnabled = (root, settings) => root.extra ? settings.extra_roots?.includes(root.alias) : settings.workspace_ids?.includes(root.id);
  async function refreshNow() {
    const config = await configuration();
    if (!config || disposed) return;
    info.error = null;
    const index = await loadIndex();
    if (disposed) return;
    if (index?.ok === false) throw new Error(index.message || 'DSH 会话服务不可用');
    cachedIndex = index || {};
    const roots = await selectedRoots(cachedIndex, config.ids, config.settings.extra_roots);
    const keep = new Set(roots.map((root) => root.path));
    for (const [path, watcher] of watchers) if (!keep.has(path)) { watcher.close(); watchers.delete(path); }
    for (const root of roots.slice(0, 32)) {
      if (watchers.has(root.path)) continue;
      try {
        const watcher = watch(root.path, { recursive: true, persistent: false }, (_event, filename) => {
          const parts = filename ? String(filename).split(/[\\/]/) : [];
          if (parts.some((part) => EXCLUDED.has(part)) || parts.includes('disk-ops')) return;
          schedule();
        });
        watcher.on?.('error', (error) => {
          reportError(error); watcher.close(); watchers.delete(root.path);
          info.watched_workspaces = watchers.size;
          info.gap = { since: new Date().toISOString(), reason: '文件监听中断，等待补查' };
        });
        watchers.set(root.path, watcher);
      } catch (error) { reportError(error); }
    }
    info.watched_workspaces = watchers.size;
    info.monitoring = watchers.size > 0 || info.event_feed;
    info.coverage = info.error || !info.event_feed || roots.length > 32 || roots.length !== info.selected_workspaces ? 'partial' : 'active';
    // A healthy watcher lets idle workspaces remain idle. Polling is a fallback
    // for missed capabilities/errors, not a full recursive scan every 30 s.
    if (discoveryNeeded || backfillPartial || info.coverage === 'partial') {
      discoveryNeeded = false;
      const result = await discover({ index: cachedIndex, workspace_ids: config.ids, history_days: config.settings.history_days || 30 });
      backfillPartial = !!(result?.partial || result?.warnings?.length);
      if (backfillPartial) {
        info.coverage = 'partial';
        info.gap = { since: new Date().toISOString(), reason: result.warnings?.join('；') || '本轮补查达到预算上限，部分目录未完成' };
      }
      if (!disposed) info.last_scan_at = new Date().toISOString();
    }
  }
  function refresh() {
    if (disposed) return Promise.resolve();
    if (refreshRequested) return running.then(() => refresh());
    refreshRequested = true;
    return serialize(async () => { try { await refreshNow(); } finally { refreshRequested = false; } });
  }
  async function processEvent(session, event, cwd, eventGeneration) {
    const config = await configuration();
    if (!config || disposed || generation !== eventGeneration || !session?.id || !event) return;
    const eventKey = Number.isSafeInteger(event.seq) ? `${session.id}:${event.seq}:${event.type}` : null;
    if (eventKey && seen.has(eventKey)) return;
    if (eventKey) {
      seen.add(eventKey);
      if (seen.size > 10000) seen.delete(seen.values().next().value);
    }
    const index = cachedIndex;
    const roots = await selectedRoots(index, config.ids, config.settings.extra_roots);
    const data = object(event.data) ? event.data : {};
    const time = Number.isFinite(event.time) ? event.time : Date.now();
    const stamp = new Date(time).toISOString();
    if (event.type === 'deliverables/presented') {
      const links = [];
      for (const file of Array.isArray(data.files) ? data.files : []) {
        if (typeof file?.path !== 'string' || !isAbsolute(cwd || '')) continue;
        const path = resolve(cwd, file.path);
        if (!roots.some((root) => (inside(root.path, path) || inside(root.alias, path)))) continue;
        links.push({ session_id: session.id, path, relation: 'delivery', state: 'confirmed', source: 'delivery', evidence_id: `delivery:${session.id}:${event.seq}:${path}`, time: stamp, reason: 'DSH 明确交付记录' });
      }
      const latest = await getSettings();
      const allowed = links.filter((link) => roots.some((root) => rootEnabled(root, latest)
        && (inside(root.path, link.path) || inside(root.alias, link.path))));
      if (allowed.length && !disposed && latest.tracking_enabled === true && generation === eventGeneration) {
        await persistLinks(allowed); invalidate();
      }
      return;
    }
    const ptc = event.type === 'tool/ptc-dispatch' || event.type === 'tool/ptc-dispatch-start';
    if (event.type === 'tool/call' || ptc) {
      const callId = ptc ? data.subCallId : data.callId;
      if (typeof callId === 'string' && WRITERS.has(data.name) && isAbsolute(cwd || '')) {
        const args = argsOf(data.arguments);
        const raw = args.file_path || args.path || args.filePath;
        if (typeof raw === 'string' && raw.length > 0) {
          const path = resolve(cwd, raw);
          if (roots.some((root) => (inside(root.path, path) || inside(root.alias, path))) && !relative(cwd, path).split(sep).some((part) => EXCLUDED.has(part))) {
            calls.set(`${session.id}:${callId}`, { path, seq: event.seq });
            if (calls.size > 2000) calls.delete(calls.keys().next().value);
          }
        }
      }
    }
    if (event.type !== 'tool/result' && event.type !== 'tool/ptc-dispatch') return;
    const message = ptc ? data : data.message;
    if (!object(message) || !Array.isArray(message.content)) return;
    const callId = ptc ? data.subCallId : message.source?.callId;
    const key = `${session.id}:${callId}`;
    const call = calls.get(key);
    calls.delete(key);
    if (!call || failed(message)) return;
    // Resolve symlinks after the write. A tool naming a path inside a root
    // must not prove a relationship to an escaped symlink target.
    let path;
    try { path = await realpath(call.path); } catch { return; }
    if (!roots.some((root) => (inside(root.path, path) || inside(root.alias, path)))) return;
    const latest = await getSettings();
    if (disposed || latest.tracking_enabled !== true || generation !== eventGeneration
      || !roots.some((root) => rootEnabled(root, latest) && inside(root.path, path))) return;
    await persistLinks([{ session_id: session.id, path, relation: 'modified', state: 'confirmed', source: 'tool', evidence_id: `${session.id}:${call.seq}:tool:${callId}`, time: stamp }]);
    invalidate();
  }
  let off = () => {};
  if (typeof ctx?.on === 'function') {
    try {
      off = ctx.on('session/event', (session, event) => {
        if (['user/message','assistant/message','working-directory/change','turn/end'].includes(event?.type)) {
          invalidate(); schedule(); return;
        }
        if (!['deliverables/presented', 'tool/call', 'tool/result', 'tool/ptc-dispatch-start', 'tool/ptc-dispatch'].includes(event?.type)) return;
        if (pendingEvents >= 1000) {
          info.gap = { since: new Date().toISOString(), reason: '事件队列达到上限，需补查' };
          info.coverage = 'partial'; schedule(); return;
        }
        let cwd = session?.header?.cwd;
        try { cwd = ctx.get?.('workingDirectory')?.get(session) || cwd; } catch { /* original cwd remains a fallback */ }
        const captured = generation;
        pendingEvents += 1;
        void serialize(async () => {
          try { await processEvent(session, event, cwd, captured); }
          finally { pendingEvents -= 1; }
        });
      });
      info.event_feed = true;
    } catch (error) { reportError(error); }
  }
  const poll = setInterval(() => { void refresh(); }, pollMs);
  poll.unref?.();
  void refresh();
  return {
    refresh,
    status: () => ({ ...info, gap: info.gap ? { ...info.gap } : null }),
    dispose() {
      if (disposed) return;
      disposed = true; generation += 1; calls.clear(); seen.clear();
      clearInterval(poll); if (timer) clearTimeout(timer);
      stopWatchers(); off?.(); info.event_feed = false; info.coverage = 'stopped';
    },
  };
}
