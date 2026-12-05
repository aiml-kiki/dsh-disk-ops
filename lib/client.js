window.__ModuleLoader__.load({
  id: 'dsh-disk-ops',
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
    var React = require('react');
    var h = React.createElement;

// ── shared: lib/core/format.js ──────────────────────────────────────────
/**
 * Byte formatting and size parsing shared by the Host half, the CLI and tests.
 * No dependencies: the plugin must survive a bare Node runtime.
 */

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];

/**
 * Human-readable size. Uses 1024-based units and one decimal place.
 * @param {number|null|undefined} bytes
 * @returns {string}
 */
function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return '—';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${UNITS[unit]}`;
}

/**
 * Parse a human size such as "100MB", "1.5 GB", "900". Bare numbers are bytes.
 * @param {string|number} input
 * @returns {number} bytes
 */
function parseSize(input) {
  if (typeof input === 'number' && Number.isFinite(input)) return Math.max(0, Math.floor(input));
  if (typeof input !== 'string') throw new TypeError('size must be a string or number');
  const text = input.trim().toLowerCase();
  const match = /^([0-9]+(?:\.[0-9]+)?)\s*(b|kb|mb|gb|tb|pb)?$/.exec(text);
  if (match === null) throw new TypeError(`cannot parse size: ${input}`);
  const value = Number(match[1]);
  const unit = match[2] ?? 'b';
  const index = UNITS.findIndex((candidate) => candidate.toLowerCase() === unit);
  return Math.floor(value * 1024 ** Math.max(0, index));
}

/**
 * Compact "1.2 GB" without a space, for table cells.
 * @param {number|null|undefined} bytes
 * @returns {string}
 */
function formatBytesCompact(bytes) {
  return formatBytes(bytes).replace(' ', '');
}

/**
 * ISO timestamp used in JSON payloads and the audit log.
 * @returns {string}
 */
function nowIso() {
  return new Date().toISOString();
}

// ── shared: lib/core/treemap.js ─────────────────────────────────────────
/**
 * Squarified treemap layout (Bruls, Huizing, van Wijk) in plain JavaScript.
 *
 * Pure functions only: this module is unit-tested on the Host and its source
 * is inlined into the prebuilt Client bundle by scripts/build-client.mjs, so
 * Host and panel always draw the same rectangles.
 */

/**
 * @typedef {object} TreemapItem
 * @property {string} key
 * @property {number} value
 *
 * @typedef {object} TreemapRect
 * @property {string} key
 * @property {number} value
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 */

/**
 * Layout items into a rectangle. Items with value <= 0 are skipped.
 *
 * @param {TreemapItem[]} items
 * @param {{x:number,y:number,w:number,h:number}} rect
 * @returns {TreemapRect[]}
 */
function layoutTreemap(items, rect) {
  if (!Array.isArray(items) || items.length === 0) return [];
  if (!(rect.w > 0) || !(rect.h > 0)) return [];

  const usable = items
    .filter((item) => Number.isFinite(item.value) && item.value > 0)
    .map((item) => ({ key: item.key, value: item.value }))
    .sort((a, b) => b.value - a.value);

  const total = usable.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0) return [];

  const area = rect.w * rect.h;
  const nodes = usable.map((item) => ({
    key: item.key,
    value: item.value,
    area: (item.value / total) * area,
  }));

  /** @type {TreemapRect[]} */
  const output = [];
  let row = [];
  let free = { x: rect.x, y: rect.y, w: rect.w, h: rect.h };
  let index = 0;

  while (index < nodes.length) {
    const node = nodes[index];
    const side = Math.min(free.w, free.h);
    if (row.length === 0 || worstRatio([...row, node], side) <= worstRatio(row, side)) {
      row.push(node);
      index += 1;
      continue;
    }
    free = placeRow(row, free, output);
    row = [];
  }
  if (row.length > 0) placeRow(row, free, output);
  return output;
}

/**
 * Arrange one row along the shorter side of the free rectangle and return the
 * remaining rectangle.
 *
 * @param {{key:string,value:number,area:number}[]} row
 * @param {{x:number,y:number,w:number,h:number}} free
 * @param {TreemapRect[]} out
 */
function placeRow(row, free, out) {
  const sum = row.reduce((total, node) => total + node.area, 0);
  if (sum <= 0) return free;

  if (free.w >= free.h) {
    const width = sum / free.h;
    let y = free.y;
    for (const node of row) {
      const height = node.area / width;
      out.push({ key: node.key, value: node.value, x: free.x, y, w: width, h: height });
      y += height;
    }
    return { x: free.x + width, y: free.y, w: free.w - width, h: free.h };
  }

  const height = sum / free.w;
  let x = free.x;
  for (const node of row) {
    const width = node.area / height;
    out.push({ key: node.key, value: node.value, x, y: free.y, w: width, h: height });
    x += width;
  }
  return { x: free.x, y: free.y + height, w: free.w, h: free.h - height };
}

/**
 * Worst aspect ratio in a prospective row; Infinity for an empty row.
 *
 * @param {{area:number}[]} row
 * @param {number} side
 * @returns {number}
 */
function worstRatio(row, side) {
  if (row.length === 0) return Number.POSITIVE_INFINITY;
  let sum = 0;
  let max = 0;
  let min = Number.POSITIVE_INFINITY;
  for (const node of row) {
    sum += node.area;
    if (node.area > max) max = node.area;
    if (node.area < min) min = node.area;
  }
  if (sum <= 0 || side <= 0 || min <= 0) return Number.POSITIVE_INFINITY;
  const side2 = side * side;
  const sum2 = sum * sum;
  return Math.max((side2 * max) / sum2, sum2 / (side2 * min));
}


var STYLES = "\n.dsh-disk-root {\n  --line: var(--dsw-alias-border-l1, rgba(127,127,127,.16));\n  --line-2: var(--dsw-alias-border-l2, rgba(127,127,127,.28));\n  --surface: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 94%, var(--dsw-alias-label-primary, #111111) 5%);\n  --surface-2: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 88%, var(--dsw-alias-label-primary, #111111) 8%);\n  --text: var(--dsw-alias-label-primary, inherit);\n  --text-2: var(--dsw-alias-label-secondary, inherit);\n  --muted: var(--text-2);\n  --accent: var(--dsw-alias-brand-primary, #4176e6);\n  --accent-ink: var(--dsw-alias-bg-base, #fff);\n  --accent-weak: color-mix(in srgb, var(--accent) 12%, transparent);\n  --safe: var(--dsw-alias-state-success-primary, #22c55e);\n  --warn: var(--dsw-alias-state-warn-primary, #f59e0b);\n  --danger: var(--dsw-alias-state-error-primary, #ef4444);\n  --safe-weak: color-mix(in srgb, var(--safe) 13%, transparent);\n  --warn-weak: color-mix(in srgb, var(--warn) 15%, transparent);\n  --danger-weak: color-mix(in srgb, var(--danger) 12%, transparent);\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 4px 2px 24px;\n  color: var(--text);\n  font-size: 13px;\n  line-height: 1.5;\n  min-width: 0;\n}\n.dsh-disk-root button { font-family: inherit; }\n.dsh-disk-root button:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 60%, transparent); outline-offset: 2px; }\n\n.dsh-disk-top { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }\n.dsh-disk-top-copy { min-width: 0; display: flex; flex-direction: column; gap: 7px; }\n.dsh-disk-title-row { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }\n.dsh-disk-title { font-size: 18px; font-weight: 680; letter-spacing: -.015em; }\n.dsh-disk-meta { font-size: 11.5px; color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-tabs { display: flex; gap: 2px; }\n.dsh-disk-tab {\n  border: none; background: transparent; color: var(--text-2);\n  font-size: 11.5px; padding: 4px 9px; border-radius: 6px; cursor: pointer;\n}\n.dsh-disk-tab:hover { background: var(--surface-2); }\n.dsh-disk-tab.on { background: var(--accent-weak); color: var(--accent); font-weight: 650; }\n.dsh-disk-top-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }\n.dsh-disk-capacity { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }\n.dsh-disk-capacity-fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 45%, var(--warn))); }\n\n.dsh-disk-soft, .dsh-disk-ghost, .dsh-disk-primary {\n  display: inline-flex; align-items: center; justify-content: center;\n  border: 1px solid transparent; border-radius: 7px; padding: 6px 12px;\n  font-size: 11.5px; font-weight: 600; white-space: nowrap; cursor: pointer;\n}\n.dsh-disk-soft { background: var(--surface-2); color: var(--text-2); border-color: var(--line); }\n.dsh-disk-soft:hover:not(:disabled) { color: var(--text); }\n.dsh-disk-ghost { background: transparent; color: var(--text-2); border-color: var(--line); }\n.dsh-disk-ghost:hover:not(:disabled) { background: var(--surface-2); color: var(--text); }\n.dsh-disk-primary { background: var(--accent); color: var(--accent-ink); }\n.dsh-disk-primary:hover:not(:disabled) { filter: brightness(1.06); }\n.dsh-disk-soft:disabled, .dsh-disk-ghost:disabled, .dsh-disk-primary:disabled { opacity: .4; cursor: default; }\n.dsh-disk-root .small { padding: 3px 8px; font-size: 11px; border-radius: 6px; }\n.dsh-disk-root .on { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent); }\n.dsh-disk-link {\n  border: none; background: transparent; color: var(--accent);\n  padding: 0; font-size: 11px; cursor: pointer; text-decoration: none;\n}\n.dsh-disk-link:hover { text-decoration: underline; text-underline-offset: 2px; }\n.dsh-disk-iconbtn {\n  border: none; background: transparent; color: var(--muted);\n  width: 20px; height: 20px; border-radius: 5px; cursor: pointer; font-size: 12px; line-height: 1;\n}\n.dsh-disk-iconbtn:hover { background: var(--surface-2); color: var(--text); }\n.dsh-disk-iconbtn:disabled { opacity: .25; cursor: default; }\n\n.dsh-disk-hero {\n  display: flex; align-items: center; gap: 16px; flex-wrap: wrap;\n  padding: 12px 14px; border-radius: 12px;\n  border: 1px solid var(--line);\n  background: var(--surface);\n}\n.dsh-disk-hero-copy { min-width: 220px; flex: 1 1 320px; display: flex; flex-direction: column; gap: 1px; }\n.dsh-disk-kicker { font-size: 11px; color: var(--text-2); font-weight: 600; letter-spacing: .02em; }\n.dsh-disk-hero-num { font-size: 29px; font-weight: 760; letter-spacing: -.03em; font-variant-numeric: tabular-nums; line-height: 1.15; }\n.dsh-disk-hero-sub { font-size: 11px; color: var(--text-2); }\n.dsh-disk-hero-note { font-size: 11px; color: var(--muted); }\n.dsh-disk-hero-actions { display: flex; gap: 7px; margin-left: auto; flex-wrap: wrap; }\n\n.dsh-disk-space { display: flex; flex-direction: column; gap: 10px; }\n.dsh-disk-layout { display: grid; grid-template-columns: minmax(0, 1.72fr) minmax(300px, 1fr); gap: 12px; align-items: start; min-width: 0; }\n.dsh-disk-left { min-width: 0; display: flex; flex-direction: column; gap: 10px; }\n.dsh-disk-card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px 11px; min-width: 0; }\n.dsh-disk-card-head { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }\n.dsh-disk-card-title { font-size: 13.5px; font-weight: 650; }\n.dsh-disk-card-sub { font-size: 11px; color: var(--muted); margin-top: 1px; }\n.dsh-disk-map-tools { margin-left: auto; display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; min-width: 0; }\n.dsh-disk-map-tools .dsh-disk-status { margin-left: 2px; font-size: 11px; color: var(--muted); white-space: nowrap; }\n.dsh-disk-map-wrap { position: relative; margin-top: 7px; }\n.dsh-disk-map { display: block; width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: var(--surface-2); overflow: hidden; }\n.dsh-disk-cell { cursor: pointer; }\n.dsh-disk-cell rect { stroke: color-mix(in srgb, #fff 16%, transparent); stroke-width: 1; transition: opacity .12s ease; }\n.dsh-disk-cell:hover rect { opacity: .86; stroke: color-mix(in srgb, #fff 55%, transparent); stroke-width: 2; }\n.dsh-disk-cell-name { fill: rgba(255,255,255,.96); font-size: 13px; font-weight: 650; pointer-events: none; }\n.dsh-disk-cell-size { fill: rgba(255,255,255,.74); font-size: 11px; pointer-events: none; font-variant-numeric: tabular-nums; }\n.dsh-disk-cell-dot { fill: var(--safe); stroke: rgba(0,0,0,.25); stroke-width: 1; }\n.dsh-disk-cell.hot rect { stroke: var(--accent); stroke-width: 2.5; }\n.dsh-disk-tr.hot { background: color-mix(in srgb, var(--accent) 10%, transparent); box-shadow: inset 3px 0 0 var(--accent); }\n.dsh-disk-map-skeleton { width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: linear-gradient(100deg, var(--surface-2) 30%, var(--surface) 50%, var(--surface-2) 70%); background-size: 240% 100%; animation: dsh-disk-shimmer 1.2s ease-in-out infinite; }\n@keyframes dsh-disk-shimmer { from { background-position: 140% 0; } to { background-position: -40% 0; } }\n.dsh-disk-map-empty { position: absolute; inset: 0; display: grid; place-items: center; }\n.dsh-disk-restricted { aspect-ratio: 1000 / 300; min-height: 180px; border: 1px dashed var(--line-2); border-radius: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; padding: 20px; background: var(--surface-2); }\n.dsh-disk-restricted-title { font-size: 12px; font-weight: 650; }\n.dsh-disk-restricted-sub { font-size: 11px; color: var(--text-2); max-width: 420px; line-height: 1.6; }\n.dsh-disk-legend { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; font-size: 11px; color: var(--muted); }\n.dsh-disk-legend-item { display: inline-flex; align-items: center; gap: 4px; }\n.dsh-disk-swatch.multi { background: linear-gradient(135deg, #4F6F8F 0 25%, #3F7A76 25% 50%, #6B7A43 50% 75%, #966147 75% 100%); }\n.dsh-disk-swatch { width: 7px; height: 7px; border-radius: 2px; display: inline-block; }\n.dsh-disk-swatch.dot { background: var(--safe); border-radius: 50%; }\n\n.dsh-disk-tabbar { display: flex; gap: 2px; }\n.dsh-disk-subtab { border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 3px 7px; border-radius: 5px; cursor: pointer; }\n.dsh-disk-subtab:hover { background: var(--surface-2); }\n.dsh-disk-subtab.on { background: var(--accent-weak); color: var(--accent); font-weight: 650; }\n.dsh-disk-toolbar { margin-left: auto; display: flex; align-items: center; gap: 6px; min-width: 0; }\n.dsh-disk-crumbs { display: flex; align-items: center; gap: 1px; flex-wrap: wrap; min-width: 0; }\n.dsh-disk-crumb { border: none; background: transparent; color: var(--text-2); cursor: pointer; padding: 2px 4px; border-radius: 4px; font-size: 11px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-crumb:hover { background: var(--surface-2); }\n.dsh-disk-crumb.current { color: var(--text); font-weight: 600; }\n.dsh-disk-sep { color: var(--muted); font-size: 11px; }\n.dsh-disk-table { margin-top: 6px; max-height: 360px; overflow: auto; }\n.dsh-disk-tr { display: grid; grid-template-columns: 18px minmax(0, 1fr) 56px 72px 58px 90px; gap: 6px; align-items: center; padding: 6px 2px; border-bottom: 1px solid var(--line); font-size: 11px; min-width: 0; }\n.dsh-disk-tr.head { border-bottom-color: var(--line-2); color: var(--muted); font-size: 11px; padding-top: 2px; }\n.dsh-disk-tr:last-child { border-bottom: none; }\n.dsh-disk-tr .right { text-align: right; }\n.dsh-disk-name { border: none; background: transparent; color: var(--text); padding: 0; text-align: left; font-size: 11.5px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-name:hover { color: var(--accent); }\n.dsh-disk-name.dir { font-weight: 600; }\n.dsh-disk-type { color: var(--muted); font-size: 11px; }\n.dsh-disk-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 11px; }\n.dsh-disk-row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 3px; }\n.dsh-disk-table-note { margin-top: 5px; font-size: 11px; color: var(--muted); }\n.dsh-disk-empty { color: var(--muted); font-size: 11px; padding: 12px 0; }\n.dsh-disk-empty.rail { padding: 8px 0; }\n\n.dsh-disk-rail { display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.dsh-disk-rail-card { display: flex; flex-direction: column; gap: 7px; }\n.dsh-disk-rail-head { display: flex; align-items: flex-start; gap: 8px; }\n.dsh-disk-rail-head .dsh-disk-ghost { margin-left: auto; }\n.dsh-disk-chips { display: flex; gap: 4px; flex-wrap: wrap; }\n.dsh-disk-scope { display: flex; gap: 2px; padding: 2px; margin: 1px 0 0; background: var(--surface-2); border: 1px solid var(--line); border-radius: 6px; }\n.dsh-disk-scope-btn { flex: 1 1 0; min-width: 0; border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 3px 4px; border-radius: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }\n.dsh-disk-scope-btn.on { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.08); }\n.dsh-disk-cleanmark { border: none; background: var(--safe-weak); color: var(--safe); font-size: 11px; font-weight: 600; padding: 2px 4px; border-radius: 4px; white-space: nowrap; cursor: pointer; }\n.dsh-disk-cleanmark:hover { background: color-mix(in srgb, var(--safe) 24%, transparent); }\n.dsh-disk-tr:hover { background: var(--surface-2); }\n.dsh-disk-tr.on { background: var(--accent-weak); }\n.dsh-disk-tr.on:hover { background: var(--accent-weak); }\n.dsh-disk-cell-count { font-size: 11px; font-weight: 600; fill: rgba(255,255,255,.86); pointer-events: none; }\n.dsh-disk-chip { border: 1px solid var(--line); background: transparent; color: var(--text-2); border-radius: 999px; padding: 3px 8px; font-size: 11px; cursor: pointer; white-space: nowrap; }\n.dsh-disk-chip:hover { background: var(--surface-2); }\n.dsh-disk-chip.on { background: var(--accent-weak); border-color: color-mix(in srgb, var(--accent) 35%, var(--line)); color: var(--accent); font-weight: 600; }\n.dsh-disk-chip.danger { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 30%, var(--line)); }\n.dsh-disk-search { width: 100%; border: 1px solid var(--line); background: var(--surface-2); color: var(--text); border-radius: 6px; padding: 5px 8px; font-size: 11px; outline: none; }\n.dsh-disk-search::placeholder { color: var(--muted); }\n.dsh-disk-search:focus { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }\n.dsh-disk-notice { font-size: 11px; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--line); border-radius: 7px; padding: 6px 8px; line-height: 1.45; }\n.dsh-disk-rail-list { display: flex; flex-direction: column; gap: 4px; overflow: auto; max-height: min(46vh, 430px); padding-right: 2px; mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); }\n.dsh-disk-group { display: flex; flex-direction: column; gap: 1px; }\n.dsh-disk-group-head { display: flex; align-items: baseline; gap: 6px; padding: 5px 2px 1px; font-size: 11px; color: var(--text-2); }\n.dsh-disk-group-head span { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; }\n.dsh-disk-sug { display: grid; grid-template-columns: 14px 7px minmax(0, 1fr) auto auto 18px; gap: 2px 6px; align-items: center; padding: 5px 4px; border-radius: 6px; cursor: pointer; min-width: 0; }\n.dsh-disk-sug:hover { background: var(--surface-2); }\n.dsh-disk-sug.on { background: var(--accent-weak); }\n.dsh-disk-check { width: 13px; height: 13px; border: 1px solid var(--line-2); border-radius: 4px; font-size: 11px; line-height: 11px; text-align: center; color: var(--accent-ink); padding: 0; background: transparent; cursor: pointer; flex: 0 0 auto; }\n.dsh-disk-check.on { background: var(--accent); border-color: var(--accent); }\n.dsh-disk-dot { width: 7px; height: 7px; border-radius: 50%; }\n.dsh-disk-sug-main { min-width: 0; }\n.dsh-disk-sug-name { font-size: 11.5px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-sug-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-sug-size { font-size: 11px; color: var(--text-2); font-variant-numeric: tabular-nums; text-align: right; }\n.dsh-disk-tag { display: inline-flex; align-items: center; justify-content: center; font-size: 11px; line-height: 1; padding: 3px 4px; border-radius: 4px; background: var(--surface-2); color: var(--text-2); white-space: nowrap; }\n.dsh-disk-tag.safe, .dsh-disk-tag.success { color: var(--safe); background: var(--safe-weak); }\n.dsh-disk-tag.probably, .dsh-disk-tag.caution { color: var(--warn); background: var(--warn-weak); }\n.dsh-disk-tag.risky, .dsh-disk-tag.irreversible, .dsh-disk-tag.danger { color: var(--danger); background: var(--danger-weak); }\n.dsh-disk-tag.accent { color: var(--accent); background: var(--accent-weak); }\n.dsh-disk-tag.muted { color: var(--text-2); background: var(--surface-2); }\n.dsh-disk-rail-foot { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); padding-top: 7px; margin-top: 1px; }\n.dsh-disk-selected { border: 1px solid var(--line); border-radius: 8px; background: var(--surface-2); padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; }\n.dsh-disk-selected-head { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--text-2); }\n.dsh-disk-selected-head b { font-size: 11px; color: var(--text); font-weight: 650; }\n.dsh-disk-selected-head > div { display: flex; align-items: baseline; gap: 6px; }\n.dsh-disk-selected-head .dsh-disk-link { margin-left: auto; }\n.dsh-disk-selected-kinds { display: flex; flex-wrap: wrap; gap: 3px; }\n.dsh-disk-selected-kind { font-size: 11px; color: var(--text-2); border: 1px solid var(--line); border-radius: 999px; padding: 1px 5px; white-space: nowrap; }\n.dsh-disk-selected-list { display: flex; flex-direction: column; gap: 1px; max-height: 148px; overflow: auto; }\n.dsh-disk-selected-row { display: grid; grid-template-columns: minmax(0, 1fr) 48px 30px 12px; gap: 5px; align-items: center; padding: 4px 0; border-bottom: 1px solid var(--line); font-size: 11px; }\n.dsh-disk-selected-row:last-child { border-bottom: 0; }\n.dsh-disk-selected-main { min-width: 0; }\n.dsh-disk-selected-name { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }\n.dsh-disk-selected-sub { display: flex; gap: 4px; align-items: baseline; min-width: 0; margin-top: 1px; }\n.dsh-disk-selected-type { color: var(--accent); font-size: 11px; white-space: nowrap; }\n.dsh-disk-selected-path { color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-selected-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 11px; }\n.dsh-disk-tag.manual { color: var(--warn); background: var(--warn-weak); }\n.dsh-disk-selection-kinds { color: var(--muted); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.dsh-disk-selection-note { color: var(--muted); font-size: 11px; white-space: nowrap; }\n.dsh-disk-selection { display: flex; flex-direction: column; gap: 0; font-size: 11px; color: var(--text-2); }\n.dsh-disk-selection b { font-size: 11px; color: var(--text); font-variant-numeric: tabular-nums; }\n.dsh-disk-rail-foot .dsh-disk-primary { margin-left: auto; }\n.dsh-disk-plan { border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--line)); background: var(--accent-weak); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 3px; }\n.dsh-disk-plan.manual { border-color: color-mix(in srgb, var(--warn) 38%, var(--line)); background: var(--warn-weak); }\n.dsh-disk-plan-title { font-size: 11px; font-weight: 650; }\n.dsh-disk-plan-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--text-2); word-break: break-all; }\n.dsh-disk-plan-sub { font-size: 11px; color: var(--text-2); }\n.dsh-disk-plan-actions { display: flex; gap: 6px; margin-top: 3px; }\n.dsh-disk-plan-actions .dsh-disk-primary { flex: 1; }\n.dsh-disk-result { font-size: 11px; color: var(--safe); background: var(--safe-weak); border: 1px solid color-mix(in srgb, var(--safe) 25%, var(--line)); border-radius: 7px; padding: 6px 8px; }\n.dsh-disk-audit { border: 1px solid var(--line); border-radius: 10px; padding: 8px 9px; background: var(--surface); display: flex; flex-direction: column; gap: 3px; }\n.dsh-disk-audit-head { font-size: 11px; font-weight: 650; color: var(--text-2); }\n.dsh-disk-audit-empty { font-size: 11px; color: var(--muted); }\n.dsh-disk-audit-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--muted); }\n.dsh-disk-audit-action { margin-left: auto; white-space: nowrap; }\n.dsh-disk-audit-row .dsh-disk-link { flex: 0 0 auto; }\n.dsh-disk-audit-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-error { font-size: 11px; color: var(--danger); background: var(--danger-weak); border: 1px solid color-mix(in srgb, var(--danger) 30%, var(--line)); border-radius: 8px; padding: 7px 9px; }\n.dsh-disk-foot { font-size: 11px; color: var(--muted); }\n.dsh-disk-tip { position: fixed; z-index: 9999; max-width: 330px; padding: 8px 10px; border-radius: 9px; background: color-mix(in srgb, var(--text) 92%, transparent); color: var(--dsw-alias-bg-base, #fff); box-shadow: 0 8px 28px rgba(0,0,0,.25); pointer-events: none; display: flex; flex-direction: column; gap: 2px; }\n.dsh-disk-tip-name { font-size: 11px; font-weight: 650; }\n.dsh-disk-tip-meta { font-size: 11px; opacity: .72; font-variant-numeric: tabular-nums; }\n.dsh-disk-tip-rule { font-size: 11px; color: var(--safe); }\n.dsh-disk-tip-path { font-size: 11px; opacity: .55; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }\n.dsh-disk-tip-hint { font-size: 11px; opacity: .45; margin-top: 1px; }\n\n.dsh-disk-dsh { display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.dsh-disk-dsh-head { display: flex; align-items: center; gap: 8px; min-height: 24px; }\n.dsh-disk-dsh-tabs { display: flex; gap: 2px; }\n.dsh-disk-dsh-head-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }\n.dsh-disk-summary-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }\n.dsh-disk-sum-card { background: var(--surface); border: 1px solid var(--line); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 0; min-width: 0; }\n.dsh-disk-sum-label { font-size: 11px; color: var(--muted); }\n.dsh-disk-sum-num { font-size: 21px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.2; }\n.dsh-disk-sum-card.warn .dsh-disk-sum-num { color: var(--warn); }\n.dsh-disk-sum-sub { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-total-line { font-size: 11px; color: var(--text-2); }\n.dsh-disk-total-line b { color: var(--text); font-variant-numeric: tabular-nums; }\n.dsh-disk-info-bar { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 7px 9px; border-radius: 7px; background: var(--surface-2); border: 1px solid var(--line); font-size: 11px; color: var(--text-2); }\n.dsh-disk-info-bar b { color: var(--text); font-weight: 650; }\n.dsh-disk-info-bar .dsh-disk-tag { margin-left: auto; }\n\n.dsh-disk-ws-layout { display: grid; grid-template-columns: 310px minmax(0, 1fr); gap: 10px; align-items: start; min-width: 0; }\n.dsh-disk-ws-list { display: flex; flex-direction: column; gap: 1px; padding: 7px; }\n.dsh-disk-section-head { display: flex; align-items: baseline; gap: 6px; padding: 1px 3px 5px; font-size: 11px; color: var(--muted); }\n.dsh-disk-section-head b { color: var(--text-2); font-size: 11px; }\n.dsh-disk-section-head span { margin-left: auto; }\n.dsh-disk-ws-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; gap: 6px; align-items: start; width: 100%; text-align: left; border: none; background: transparent; color: var(--text); padding: 6px; border-radius: 7px; cursor: pointer; }\n.dsh-disk-ws-row:hover { background: var(--surface-2); }\n.dsh-disk-ws-row.on { background: var(--accent-weak); }\n.dsh-disk-ws-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 11px; margin-top: 1px; }\n.dsh-disk-ws-main { min-width: 0; }\n.dsh-disk-ws-name { font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-ws-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-ws-meta { display: flex; gap: 6px; flex-wrap: wrap; font-size: 11px; color: var(--muted); margin-top: 1px; }\n.dsh-disk-ws-size { font-size: 11px; color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }\n.dsh-disk-detail { display: flex; flex-direction: column; gap: 7px; }\n.dsh-disk-detail-head { display: flex; align-items: flex-start; gap: 8px; }\n.dsh-disk-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; }\n.dsh-disk-detail-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px; }\n.dsh-disk-detail-actions { margin-left: auto; display: flex; gap: 5px; }\n.dsh-disk-detail-stats { display: flex; gap: 10px; flex-wrap: wrap; font-size: 11px; color: var(--muted); }\n.dsh-disk-detail-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-detail-subhead { font-size: 11px; font-weight: 650; color: var(--text-2); margin-top: 2px; }\n.dsh-disk-session-list { display: flex; flex-direction: column; gap: 1px; max-height: 320px; overflow: auto; }\n.dsh-disk-session-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px; align-items: center; padding: 5px 0; border-bottom: 1px solid var(--line); }\n.dsh-disk-session-row:last-child { border-bottom: none; }\n.dsh-disk-session-main { min-width: 0; }\n.dsh-disk-session-title { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-session-sub { display: flex; gap: 5px; flex-wrap: wrap; font-size: 11px; color: var(--muted); margin-top: 1px; }\n.dsh-disk-session-actions { display: flex; gap: 3px; }\n.dsh-disk-detail-note { font-size: 11px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; }\n.dsh-disk-art-mini { display: flex; justify-content: space-between; gap: 8px; border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 3px 0; cursor: pointer; text-align: left; }\n.dsh-disk-art-mini:hover { color: var(--accent); }\n\n.dsh-disk-art-layout { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 10px; align-items: start; min-width: 0; }\n.dsh-disk-art-list { padding: 9px 10px; max-height: 660px; overflow: auto; }\n.dsh-disk-art-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }\n.dsh-disk-art-toolbar .dsh-disk-search { flex: 1 1 160px; min-width: 120px; }\n.dsh-disk-art-head, .dsh-disk-art-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) 52px 72px 40px 88px; gap: 5px; align-items: center; }\n.dsh-disk-art-head { font-size: 11px; color: var(--muted); padding: 3px 0; border-bottom: 1px solid var(--line); }\n.dsh-disk-art-head .right { text-align: right; }\n.dsh-disk-art-row { border: none; background: transparent; color: var(--text); text-align: left; padding: 6px 0; border-bottom: 1px solid var(--line); cursor: pointer; font-size: 11px; min-width: 0; }\n.dsh-disk-art-row:hover { background: var(--surface-2); }\n.dsh-disk-art-row.on { background: var(--accent-weak); }\n.dsh-disk-art-row:last-child { border-bottom: none; }\n.dsh-disk-art-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 11px; }\n.dsh-disk-art-main { min-width: 0; }\n.dsh-disk-art-name { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-sub { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-art-ws { color: var(--text-2); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-date { color: var(--muted); font-size: 11px; }\n.dsh-disk-art-tags { display: flex; gap: 2px; justify-content: flex-end; flex-wrap: wrap; }\n.dsh-disk-art-foot { font-size: 11px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; margin-top: 2px; }\n.dsh-disk-art-detail { display: flex; flex-direction: column; gap: 6px; position: sticky; top: 8px; }\n.dsh-disk-art-detail-kicker { font-size: 11px; color: var(--muted); letter-spacing: .03em; }\n.dsh-disk-art-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); background: var(--surface-2); border: 1px solid var(--line); border-radius: 5px; padding: 5px 6px; overflow-wrap: anywhere; line-height: 1.45; }\n.dsh-disk-art-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 8px; font-size: 11px; color: var(--muted); }\n.dsh-disk-art-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-art-actions { display: flex; flex-direction: column; gap: 4px; }\n.dsh-disk-art-actions .dsh-disk-primary, .dsh-disk-art-actions .dsh-disk-soft, .dsh-disk-art-actions .dsh-disk-ghost { width: 100%; }\n.dsh-disk-art-warn { font-size: 11px; color: var(--text-2); background: var(--warn-weak); border: 1px solid color-mix(in srgb, var(--warn) 24%, var(--line)); border-radius: 6px; padding: 5px 6px; line-height: 1.45; }\n.dsh-disk-delivery { display: flex; justify-content: space-between; gap: 7px; border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 2px 0; cursor: pointer; text-align: left; }\n.dsh-disk-delivery:hover { color: var(--accent); }\n.dsh-disk-art-flag-actions { display: flex; gap: 5px; }\n.dsh-disk-art-flag-actions .dsh-disk-ghost { flex: 1; }\n.dsh-disk-art-note { font-size: 11px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; line-height: 1.45; }\n.dsh-disk-skeleton { border: 1px dashed var(--line-2); border-radius: 10px; padding: 22px; text-align: center; color: var(--muted); font-size: 11px; background: var(--surface-2); }\n.dsh-disk-private .dsh-disk-pii { filter: blur(4.5px); user-select: none; }\n\n\n@container disk-panel (max-width: 980px) {\n  .dsh-disk-layout, .dsh-disk-ws-layout, .dsh-disk-art-layout { grid-template-columns: minmax(0, 1fr); }\n  .dsh-disk-rail-list { max-height: none; }\n  .dsh-disk-summary-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n@media (prefers-reduced-motion: reduce) {\n  .dsh-disk-cell rect, .dsh-disk-map-skeleton { transition: none; animation: none; }\n}\n\n/* Shared theme roles, readable density and pane-based responsive layouts. */\n.dsh-disk-root { container: disk-panel / inline-size; font-size: 13px; gap: 16px; --version: #a78bfa; }\n.dsh-disk-root [hidden] { display: none !important; }\n.dsh-disk-root button { min-height: 30px; }\n.dsh-disk-root button:disabled { cursor: not-allowed; }\n.dsh-disk-root .dsh-disk-check { width: 24px; height: 28px; line-height: 25px; }\n.dsh-disk-root .dsh-disk-iconbtn { width: 30px; height: 30px; }\n.dsh-disk-root input { font: inherit; }\n.dsh-disk-root input[type=checkbox] { width: 17px; height: 17px; accent-color: var(--accent); flex: 0 0 auto; }\n.dsh-disk-title { font-size: 20px; }\n.dsh-disk-tab { font-size: 13px; padding: 6px 12px; }\n.dsh-disk-card { padding: 14px; }\n.dsh-disk-layout { grid-template-columns: minmax(0, 1.6fr) minmax(330px, 1fr); gap: 16px; }\n.dsh-disk-card-title { font-size: 15px; }\n.dsh-disk-name,.dsh-disk-sug-name { font-size: 13px; }\n.dsh-disk-tr { grid-template-columns: 26px minmax(100px, 1fr) 64px 76px 68px 96px; padding: 8px 2px; }\n.dsh-disk-sug { grid-template-columns: 24px 7px minmax(0, 1fr) auto auto 30px; padding: 8px 4px; }\n.dsh-disk-rail-foot { position: sticky; bottom: 0; background: var(--surface); z-index: 2; padding: 12px 0 4px; }\n.dsh-disk-plan-items { max-height: 420px; overflow: auto; display: flex; flex-direction: column; gap: 8px; }\n.dsh-disk-plan-item { border-bottom: 1px solid var(--line); padding: 8px 0; }\n.dsh-disk-plan-item label { display: flex; align-items: center; gap: 8px; }\n.dsh-disk-ranked { max-height: 380px; overflow: auto; }\n.dsh-disk-ranked-row { width: 100%; display: flex; justify-content: space-between; gap: 12px; padding: 10px; background: transparent; border: 0; border-bottom: 1px solid var(--line); color: var(--text); cursor: pointer; }\n.dsh-disk-cell:focus-visible { outline: none; }\n.dsh-disk-cell:focus-visible rect { stroke: var(--accent); stroke-width: 4px; }\n.dsh-disk-management { display: grid; grid-template-columns: minmax(170px,.65fr) minmax(250px,1fr) minmax(330px,1.4fr); gap: 12px; align-items: start; }\n.dsh-disk-management.library { grid-template-columns: 210px minmax(0,1fr); }\n.dsh-disk-workspace-nav { display: flex; flex-direction: column; gap: 6px; }\n.dsh-disk-workspace-nav .dsh-disk-ws-row { display: flex; flex-direction: column; gap: 3px; padding: 10px 8px; }\n.dsh-disk-managed-sessions { min-width: 0; }\n.dsh-disk-session-scroll { max-height: 65vh; overflow: auto; margin: 10px -4px; }\n.dsh-disk-managed-session { display: flex; align-items: flex-start; gap: 8px; padding: 10px 5px; border-bottom: 1px solid var(--line); border-radius: 6px; }\n.dsh-disk-managed-session.on { background: var(--accent-weak); box-shadow: inset 3px 0 var(--accent); }\n.dsh-disk-session-pick,.dsh-disk-file-pick { display: flex; flex: 1; min-width: 0; flex-direction: column; align-items: flex-start; gap: 5px; background: transparent; border: 0; text-align: left; color: var(--text); cursor: pointer; }\n.dsh-disk-session-pick strong,.dsh-disk-file-pick strong { font-size: 13px; overflow-wrap: anywhere; }\n.dsh-disk-session-pick > span { color: var(--text-2); font-size: 11px; }\n.dsh-disk-session-badges { display: flex; flex-wrap: wrap; gap: 4px; }\n.dsh-disk-session-detail h3,.dsh-disk-library h3,.dsh-disk-settings h3 { margin: 0 0 8px; font-size: 16px; overflow-wrap: anywhere; }\n.dsh-disk-session-detail > div > .dsh-disk-chips { margin: 14px 0 8px; }\n.dsh-disk-inline-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }\n.dsh-disk-inline-form { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; align-items: center; }\n.dsh-disk-inline-form .dsh-disk-search { flex: 1 1 140px; min-width: 0; }\n.dsh-disk-linked-file { padding: 12px 0; border-bottom: 1px solid var(--line); }\n.dsh-disk-linked-file .dsh-disk-meta { overflow-wrap: anywhere; }\n.dsh-disk-link-evidence { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: 11px; color: var(--text-2); margin: 6px 0; }\n.dsh-disk-manage-controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }\n.dsh-disk-manage-controls > .dsh-disk-search { flex: 1 1 240px; }\n.dsh-disk-preview { border: 1px solid var(--line-2); border-radius: 9px; padding: 12px; margin: 12px 0; background: var(--surface-2); }\n.dsh-disk-preview .dsh-disk-card-head { justify-content: space-between; }\n.dsh-disk-preview-text { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 400px; overflow: auto; font: 12px/1.6 ui-monospace,monospace; }\n.dsh-disk-preview-image { display: block; max-width: 100%; max-height: 400px; margin: 12px auto; object-fit: contain; }\n.dsh-disk-version { border-left: 3px solid var(--version); padding: 6px 9px; margin: 6px 0; font-size: 11px; }\n.dsh-disk-settings { display: flex; flex-direction: column; gap: 10px; }\n.dsh-disk-settings input[type=number] { width: 100px; padding: 5px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); border-radius: 5px; }\n.dsh-disk-workspace-toggle { display: flex; align-items: center; gap: 8px; }\n.dsh-disk-private .dsh-disk-pii { filter: none; }\n.dsh-disk-private input[type=search],.dsh-disk-private .dsh-disk-inline-form input { -webkit-text-security: disc; }\n@container disk-panel (max-width: 1120px) {\n  .dsh-disk-management { grid-template-columns: minmax(240px,1fr) minmax(320px,1.5fr); }\n  .dsh-disk-workspace-nav { grid-column: 1 / -1; flex-direction: row; flex-wrap: wrap; }\n  .dsh-disk-workspace-nav .dsh-disk-section-head,.dsh-disk-workspace-nav p { width: 100%; }\n  .dsh-disk-workspace-nav .dsh-disk-ws-row { width: auto; max-width: 220px; }\n}\n@container disk-panel (max-width: 800px) {\n  .dsh-disk-layout,.dsh-disk-management,.dsh-disk-management.library { grid-template-columns: minmax(0,1fr); }\n  .dsh-disk-session-scroll { max-height: 320px; }\n  .dsh-disk-tr { grid-template-columns: 26px minmax(80px,1fr) 68px 88px; }\n  .dsh-disk-tr > .dsh-disk-type,.dsh-disk-tr > .dsh-disk-cleanmark { display: none; }\n  .dsh-disk-table { overflow: auto; }\n  .dsh-disk-top,.dsh-disk-dsh-head { flex-wrap: wrap; }\n  .dsh-disk-rail-list { max-height: 360px; }\n}\n\n/* Slate surfaces + indigo actions. Inspired by the role-based Radix/Geist\n   palettes and Linear's quiet navigation hierarchy; no runtime dependencies. */\n.dsh-disk-root {\n  --canvas: #f5f7fb;\n  --surface: #ffffff;\n  --surface-2: #f0f4f9;\n  --line: #e1e7f0;\n  --line-2: #c8d2e1;\n  --text: #182338;\n  --text-2: #52627a;\n  --muted: #5d6e85;\n  --accent: #3655cf;\n  --accent-ink: #ffffff;\n  --accent-weak: #edf1ff;\n  --cyan: #16869b;\n  --safe: #167249;\n  --warn: #9b5b08;\n  --danger: #b83248;\n  --version: #7450bd;\n  --panel-shadow: 0 2px 8px rgba(24,35,56,.025);\n  background: radial-gradient(ellipse at 0 0,rgba(83,112,240,.045),transparent 55%),var(--canvas);\n  color: var(--text);\n  border: 1px solid var(--line);\n  border-radius: 18px;\n  padding: 24px;\n  gap: 20px;\n  font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;\n  letter-spacing: -.01em;\n}\n.dsh-disk-root[data-appearance=dark] {\n  color-scheme: dark;\n  --canvas: #0c111a;\n  --surface: #121b28;\n  --surface-2: #192536;\n  --line: #253247;\n  --line-2: #3b4c65;\n  --text: #e9eef8;\n  --text-2: #acb9ce;\n  --muted: #a1b0c7;\n  --accent: #9aafff;\n  --accent-weak: #202d50;\n  --cyan: #5cd3e5;\n  --safe: #6bd9a6;\n  --warn: #edc079;\n  --danger: #ff9aa9;\n  --version: #c4a7ff;\n  --panel-shadow: 0 2px 12px rgba(0,0,0,.08);\n}\n.dsh-disk-top { align-items: center; gap: 16px; }\n.dsh-disk-top-copy { gap: 14px; }\n.dsh-disk-title-row { align-items: center; gap: 12px; }\n.dsh-disk-title { font-size: 21px; font-weight: 700; letter-spacing: -.035em; }\n.dsh-disk-brandmark {\n  display: inline-flex; align-items: center; justify-content: center;\n  width: 36px; height: 36px; border-radius: 10px; color: #fff;\n  background: linear-gradient(145deg,#607bf0,#354ec1);\n  box-shadow: 0 3px 8px rgba(54,85,207,.15);\n}\n.dsh-disk-brandmark svg { width: 21px; height: 21px; }\n.dsh-disk-meta { font-size: 12px; }\n.dsh-disk-tabs { align-self: flex-start; padding: 3px; gap: 3px; border-radius: 9px; background: var(--surface-2); }\n.dsh-disk-tab { font-size: 13px; padding: 5px 13px; }\n.dsh-disk-tab.on { background: var(--surface); color: var(--accent); box-shadow: 0 1px 4px rgba(0,0,0,.06); }\n.dsh-disk-root .on { box-shadow: none; }\n.dsh-disk-capacity { height: 4px; background: var(--line); }\n.dsh-disk-capacity-fill { background: linear-gradient(90deg,#4e68d9,#2792aa); }\n.dsh-disk-root button { min-height: 32px; transition: background .14s ease,border-color .14s ease,color .14s ease; }\n.dsh-disk-soft,.dsh-disk-ghost,.dsh-disk-primary { font-size: 12px; font-weight: 550; padding: 6px 11px; border-radius: 7px; }\n.dsh-disk-soft { background: var(--surface); border-color: var(--line); color: var(--text-2); }\n.dsh-disk-ghost { background: transparent; border-color: var(--line); color: var(--text-2); }\n.dsh-disk-primary { background: linear-gradient(180deg,#425fe0,#334bc3); color: #fff; border: 1px solid #3b54cc; box-shadow: 0 1px 3px rgba(37,60,158,.18); }\n.dsh-disk-ghost:hover:not(:disabled),.dsh-disk-soft:hover:not(:disabled) { background: var(--surface-2); border-color: var(--line-2); color: var(--text); }\n.dsh-disk-root button:focus-visible,.dsh-disk-root input:focus-visible,.dsh-disk-root textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }\n.dsh-disk-hero { display: grid; grid-template-columns: auto minmax(220px,1fr) auto auto; grid-template-rows: auto auto; align-items: center; gap: 4px 18px; padding: 11px 16px 12px; border-radius: 12px; box-shadow: var(--panel-shadow); background: linear-gradient(110deg,var(--accent-weak),var(--surface) 55%); }\n.dsh-disk-kicker { grid-column: 1 / -1; grid-row: 1; font-size: 12px; font-weight: 600; color: var(--accent); letter-spacing: .025em; white-space: nowrap; }\n.dsh-disk-hero-copy { grid-column: 1; grid-row: 2; min-width: 0; }\n.dsh-disk-hero-num { font-size: 26px; font-weight: 700; letter-spacing: -.05em; line-height: 1.08; }\n.dsh-disk-hero-body { grid-column: 2; grid-row: 2; display: flex; flex-direction: column; gap: 2px; min-width: 0; }\n.dsh-disk-hero-sub,.dsh-disk-hero-note { font-size: 12px; line-height: 1.5; }\n.dsh-disk-hero-sub { color: var(--text-2); }\n.dsh-disk-hero-note { color: var(--muted); }\n.dsh-disk-hero-metrics { grid-column: 3; grid-row: 2; display: flex; gap: 18px; padding-left: 18px; border-left: 1px solid var(--line); }\n.dsh-disk-hero-metric { display: flex; flex-direction: column; gap: 4px; color: var(--text-2); font-size: 11px; min-width: 84px; }\n.dsh-disk-hero-metric strong { font-size: 17px; line-height: 1.2; font-weight: 600; color: var(--text); letter-spacing: -.035em; font-variant-numeric: tabular-nums; }\n.dsh-disk-hero-actions { grid-column: 4; grid-row: 2; margin-left: 0; flex-direction: column; gap: 6px; }\n.dsh-disk-layout { gap: 14px; grid-template-columns: minmax(0,1.95fr) minmax(300px,360px); }\n.dsh-disk-card { padding: 14px; border-radius: 12px; border-color: var(--line); box-shadow: var(--panel-shadow); background: var(--surface); }\n.dsh-disk-card-title { font-size: 14px; letter-spacing: -.025em; }\n.dsh-disk-card-sub { font-size: 11px; line-height: 1.55; }\n.dsh-disk-map-wrap { margin-top: 10px; }\n.dsh-disk-map { border-radius: 9px; aspect-ratio: 1000 / 300; height: auto; }\n.dsh-disk-map-skeleton { aspect-ratio: 1000 / 300; height: auto; }\n.dsh-disk-map-canvas { position: relative; width: 100%; }\n.dsh-disk-map-labels { position: absolute; inset: 0; pointer-events: none; z-index: 1; }\n.dsh-disk-map-label { position: absolute; display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; box-sizing: border-box; overflow: hidden; color: rgba(255,255,255,.96); text-shadow: 0 1px 2px rgba(0,0,0,.28); }\n.dsh-disk-map-label-name { font-size: 12px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.dsh-disk-map-label-size { font-size: 10.5px; line-height: 1.2; opacity: .84; font-variant-numeric: tabular-nums; }\n.dsh-disk-map-label-count { margin-top: auto; font-size: 10px; line-height: 1.2; opacity: .9; white-space: nowrap; }\n.dsh-disk-table { max-height: min(48vh, 520px); }\n.dsh-disk-cell rect { stroke: var(--surface); stroke-width: 3px; }\n.dsh-disk-cell-name { font-size: 13px; font-weight: 600; }\n.dsh-disk-cell-size { font-size: 10.5px; }\n.dsh-disk-cell-count { font-size: 10.5px; }\n.dsh-disk-legend { gap: 14px; margin-top: 10px; font-size: 11px; }\n.dsh-disk-swatch.multi { background: linear-gradient(135deg,#335d91 0 25%,#246b80 25% 50%,#555e9d 50% 75%,#526a87 75%); }\n.dsh-disk-chip { border-color: transparent; font-size: 12px; padding: 4px 9px; border-radius: 7px; }\n.dsh-disk-chip.on,.dsh-disk-subtab.on { background: var(--accent-weak); color: var(--accent); }\n.dsh-disk-subtab { font-size: 12px; padding: 5px 10px; }\n.dsh-disk-search { padding: 9px 11px; border-radius: 8px; border-color: var(--line); background: var(--surface); color: var(--text); font-size: 12px; }\n.dsh-disk-search::placeholder { color: var(--muted); opacity: 1; }\n.dsh-disk-manage-controls { padding: 4px 0; }\n.dsh-disk-notice { background: var(--surface-2); border-color: var(--line); font-size: 12px; padding: 9px 12px; }\n.dsh-disk-tag { border-radius: 5px; font-size: 11px; padding: 4px 6px; }\n.dsh-disk-cleanmark { font-size: 11px; }\n.dsh-disk-sug { gap: 5px 7px; padding: 10px 0; }\n.dsh-disk-sug-path { font-size: 11px; }\n.dsh-disk-group-head { padding-top: 12px; font-size: 12px; }\n.dsh-disk-sug-size,.dsh-disk-size { font-size: 12px; }\n.dsh-disk-tr { padding: 7px 0; }\n.dsh-disk-tr.head { font-size: 11px; }\n.dsh-disk-root .dsh-disk-check { width: 20px; height: 24px; min-height: 24px; border-radius: 5px; line-height: 21px; }\n.dsh-disk-rail-foot { padding-top: 14px; }\n.dsh-disk-audit { padding: 12px 14px; border-color: var(--line); box-shadow: none; }\n.dsh-disk-audit-head { font-size: 12px; }\n.dsh-disk-management { grid-template-columns: minmax(170px,.6fr) minmax(270px,1fr) minmax(350px,1.5fr); gap: 14px; }\n.dsh-disk-management.library { height: min(58vh, 620px); min-height: 0; align-items: stretch; }\n.dsh-disk-library { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }\n.dsh-disk-library-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; margin: 6px -4px 0; padding: 0 4px; }\n.dsh-disk-workspace-nav { max-height: 100%; overflow-y: auto; }\n.dsh-disk-workspace-nav { background: var(--surface-2); box-shadow: none; border-color: transparent; padding: 14px 10px; }\n.dsh-disk-ws-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 0 2px 6px; }\n.dsh-disk-ws-head-title { font-size: 12px; font-weight: 650; color: var(--text-2); letter-spacing: .02em; }\n.dsh-disk-ws-head-count { font-size: 11px; color: var(--muted); }\n.dsh-disk-ws-all { display: flex; flex-direction: column; flex: 0 0 auto; align-items: flex-start; gap: 1px; width: 100%; border: 1px solid transparent; background: transparent; color: var(--text); text-align: left; padding: 8px 10px; border-radius: 7px; cursor: pointer; }\n.dsh-disk-ws-all-name { font-size: 13px; font-weight: 600; }\n.dsh-disk-ws-all-meta { font-size: 10.5px; color: var(--muted); }\n.dsh-disk-ws-all.on,.dsh-disk-ws-row.on { background: var(--surface); color: var(--accent); box-shadow: 0 1px 3px rgba(0,0,0,.035); }\n.dsh-disk-workspace-nav .dsh-disk-ws-row { display: flex; flex-direction: column; flex: 0 0 auto; align-items: stretch; gap: 2px; min-height: 52px; padding: 9px 10px; }\n.dsh-disk-ws-row-top { display: flex; align-items: center; gap: 6px; min-width: 0; }\n.dsh-disk-ws-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); flex: 0 0 auto; opacity: .75; }\n.dsh-disk-ws-name { display: block; min-height: 16px; font-size: 13px; font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-ws-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-ws-stats { font-size: 10.5px; color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-managed-session { padding: 13px 9px; border-bottom-color: var(--line); gap: 10px; }\n.dsh-disk-managed-session.on { background: var(--accent-weak); box-shadow: inset 2px 0 var(--accent); }\n.dsh-disk-session-pick { gap: 7px; }\n.dsh-disk-session-pick strong { font-size: 14px; font-weight: 550; line-height: 1.5; }\n.dsh-disk-session-detail h3,.dsh-disk-library h3,.dsh-disk-settings h3 { font-size: 18px; font-weight: 600; letter-spacing: -.03em; margin-bottom: 10px; }\n.dsh-disk-session-detail > div > .dsh-disk-inline-actions { margin: 14px 0 18px; }\n.dsh-disk-linked-file { padding: 16px 0; }\n.dsh-disk-file-pick strong { font-size: 14px; }\n.dsh-disk-link-evidence { line-height: 1.65; }\n.dsh-disk-linked-file > .dsh-disk-inline-actions .dsh-disk-ghost { border-color: transparent; padding: 3px 7px; min-height: 28px; }\n.dsh-disk-linked-file summary { cursor: pointer; color: var(--text-2); font-size: 12px; }\n.dsh-disk-preview { background: var(--canvas); border-color: var(--line); padding: 16px; }\n.dsh-disk-preview-text { font-size: 12px; line-height: 1.8; }\n.dsh-disk-detail-note { line-height: 1.7; font-size: 11px; }\n.dsh-disk-result,.dsh-disk-error { font-size: 12px; padding: 11px 13px; line-height: 1.7; }\n.dsh-disk-plan { padding: 14px; border-radius: 10px; }\n.dsh-disk-plan-title { font-size: 14px; }\n.dsh-disk-plan-path { font-size: 11px; line-height: 1.7; }\n.dsh-disk-plan-sub { font-size: 12px; line-height: 1.65; }\n@container disk-panel (max-width: 1120px) {\n  .dsh-disk-management { grid-template-columns: minmax(230px,1fr) minmax(320px,1.5fr); }\n  .dsh-disk-workspace-nav { grid-column: 1/-1; }\n  .dsh-disk-workspace-all { width: auto; }\n  .dsh-disk-hero-metrics { gap: 18px; }\n  .dsh-disk-hero { grid-template-columns: auto minmax(0,1fr) auto; grid-template-rows: auto auto auto; }\n  .dsh-disk-hero-actions { grid-column: 1 / -1; grid-row: 3; flex-direction: row; }\n  .dsh-disk-hero-metrics { padding-left: 0; border-left: 0; }\n}\n@container disk-panel (max-width: 800px) {\n  .dsh-disk-layout,.dsh-disk-management,.dsh-disk-management.library { grid-template-columns: minmax(0,1fr); }\n  .dsh-disk-hero { grid-template-columns: minmax(0,1fr); grid-template-rows: auto auto auto auto auto; padding: 14px; gap: 8px; }\n  .dsh-disk-management.library { height: auto; }\n  .dsh-disk-library { overflow: visible; }\n  .dsh-disk-library-list { max-height: 360px; }\n  .dsh-disk-workspace-nav { max-height: none; }\n  .dsh-disk-kicker { grid-column: 1; grid-row: 1; }\n  .dsh-disk-hero-copy { grid-column: 1; grid-row: 2; min-width: 0; }\n  .dsh-disk-hero-body { grid-column: 1; grid-row: 3; }\n  .dsh-disk-hero-metrics { grid-column: 1; grid-row: 4; border: 0; padding: 0; flex: 1; }\n  .dsh-disk-hero-actions { grid-column: 1; grid-row: 5; flex-direction: row; flex-wrap: wrap; }\n  .dsh-disk-card { padding: 14px; }\n  .dsh-disk-map-tools { justify-content: flex-start; }\n  .dsh-disk-card-head { flex-wrap: wrap; }\n}\n@media (max-width: 600px) { .dsh-disk-root { padding: 14px; border-radius: 12px; } .dsh-disk-title-row { gap: 8px; } .dsh-disk-title-row > .dsh-disk-meta { flex-basis: 100%; } }\n@media (prefers-reduced-motion: reduce) { .dsh-disk-root button { transition: none; } }\n\n";

/**
 * Client half of dsh-disk-ops.
 *
 * Two top-level surfaces:
 *   空间      — capacity, treemap, cleanup basket and reviewed plans.
 *   DSH 数据  — workspace health, session archive/pin, read-only artifact
 *               library and a cache summary. No session/artifact deletion.
 *
 * Plain React.createElement only: the bundle is hand-assembled by
 * scripts/build-client.mjs and reuses formatBytes / layoutTreemap.
 */

var inject = ['slots'];

var CATEGORY_COLORS = {
  '项目': '#5B7C99',
  '包管理器': '#5B7C99',
  '应用缓存': '#A8763E',
  '日志': '#5E8C6A',
  '开发工具': '#7D6F9E',
  '其他': '#7A8794',
};

var SAFETY_COLOR = {
  safe: 'var(--dsw-alias-state-success-primary, #22c55e)',
  probably: 'var(--dsw-alias-state-warn-primary, #f59e0b)',
  risky: 'var(--dsw-alias-state-error-primary, #ef4444)',
  irreversible: 'var(--dsw-alias-state-error-primary, #ef4444)',
};

var SAFETY_LABEL = { safe: '安全', probably: '谨慎', risky: '只报告', irreversible: '不可逆' };

function ensureStyles() {
  var id = 'dsh-disk-ops-style';
  if (typeof document === 'undefined') return function () {};
  if (document.getElementById(id) !== null) return function () {};
  var element = document.createElement('style');
  element.id = id;
  element.textContent = STYLES;
  document.head.appendChild(element);
  return function () { element.remove(); };
}

function shortName(name, max) {
  if (typeof name !== 'string') return '';
  if (name.length <= max) return name;
  return name.slice(0, Math.max(1, max - 1)) + '…';
}

function fitLabel(name, maxPx, fontPx) {
  if (typeof name !== 'string') return '';
  var used = 0;
  var out = '';
  for (var ch of name) {
    var wide = /[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch);
    var width = wide ? fontPx : fontPx * 0.56;
    if (used + width > maxPx) return out ? out + '…' : name.slice(0, 1);
    used += width;
    out += ch;
  }
  return out;
}

function baseName(path) {
  var parts = String(path || '').split('/').filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : String(path || '');
}

function fileKind(path) {
  var name = String(path || '').toLowerCase();
  var dot = name.lastIndexOf('.');
  var ext = dot >= 0 ? name.slice(dot + 1) : '';
  if (['pdf'].includes(ext)) return 'PDF';
  if (['doc', 'docx'].includes(ext)) return 'Word';
  if (['xls', 'xlsx', 'csv'].includes(ext)) return '表格';
  if (['ppt', 'pptx', 'key'].includes(ext)) return '演示';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'heic'].includes(ext)) return '图片';
  if (['zip', 'tgz', 'gz', 'tar', 'rar', '7z'].includes(ext)) return '压缩包';
  if (['mp4', 'mov', 'mkv', 'mp3', 'wav', 'm4a'].includes(ext)) return '媒体';
  if (['pt', 'pth', 'ckpt', 'safetensors', 'bin', 'onnx'].includes(ext)) return '模型/数据';
  if (['js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'go', 'rs', 'java', 'c', 'cc', 'cpp', 'h', 'sh', 'html', 'css', 'scss', 'json', 'yml', 'yaml'].includes(ext)) return '代码/配置';
  if (['md', 'txt', 'rtf', 'log'].includes(ext)) return '文档';
  if (ext === 'dmg' || ext === 'pkg') return '安装包';
  return '文件';
}

function contentKind(item) {
  if (item && item.category) return item.category;
  var path = String((item && item.path) || '').toLowerCase();
  if (!item || item.is_dir === false) return fileKind(path);
  if (path.endsWith('/library/caches') || path.indexOf('/library/caches/') !== -1) return '应用缓存';
  if (path.endsWith('/library/logs') || path.indexOf('/library/logs/') !== -1 || path.indexOf('/logs/') !== -1) return '日志';
  if (path.indexOf('/node_modules') !== -1 || path.indexOf('/.next') !== -1 || path.indexOf('/dist') !== -1 ||
      path.indexOf('/build') !== -1 || path.indexOf('/target/') !== -1 || path.indexOf('/deriveddata') !== -1 ||
      path.indexOf('/.npm') !== -1 || path.indexOf('/.pnpm') !== -1 || path.indexOf('/.gradle') !== -1 ||
      path.indexOf('/.m2') !== -1 || path.indexOf('/.cargo') !== -1 || path.indexOf('/.cache') !== -1) return '开发缓存';
  if (path.endsWith('/library') || path.indexOf('/library/') !== -1) return '系统数据';
  if (path.indexOf('/documents/') !== -1 || path.endsWith('/documents') || path.indexOf('/desktop/') !== -1 ||
      path.indexOf('/downloads/') !== -1 || path.indexOf('/pictures/') !== -1 || path.indexOf('/movies/') !== -1 ||
      path.indexOf('/music/') !== -1) return '用户文件';
  return '项目数据';
}

function selectionTypeLabel(item) {
  return contentKind(item) + ' · ' + (item && item.is_dir === false ? '文件' : '文件夹');
}

function truncatePath(path, max) {
  if (typeof path !== 'string') return '';
  if (path.length <= max) return path;
  var head = Math.max(8, Math.floor(max / 2));
  var tail = Math.max(8, max - head - 1);
  return path.slice(0, head) + '…' + path.slice(-tail);
}

function shortDate(value) {
  if (!value) return '—';
  var date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return (date.getMonth() + 1).toString().padStart(2, '0') + '-' + date.getDate().toString().padStart(2, '0');
}

function shortDateTime(value) {
  if (!value) return '—';
  var date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return shortDate(value) + ' ' + date.getHours().toString().padStart(2, '0') + ':' + date.getMinutes().toString().padStart(2, '0');
}

function pct(part, whole) {
  if (!whole || whole <= 0) return '';
  return Math.max(0.1, (part / whole) * 100).toFixed(1) + '%';
}

function categoryColor(category) {
  return CATEGORY_COLORS[category] || CATEGORY_COLORS['其他'];
}

var DIRECTORY_COLORS = [
  '#335D91', '#246B80', '#555E9D', '#3E6798',
  '#346E77', '#6B5890', '#526A87', '#2F7275',
];

function directoryColor(path) {
  var hash = 0; String(path).split('').forEach(function (char) { hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0; });
  return DIRECTORY_COLORS[Math.abs(hash) % DIRECTORY_COLORS.length];
}
function uniqueSelection(items) {
  var sorted = items.slice().sort(function (a,b) { return a.path.length-b.path.length; });
  return sorted.filter(function (item,index) { return !sorted.slice(0,index).some(function (parent) { return parent.is_dir !== false && item.path.indexOf(parent.path + '/') === 0; }); });
}
function privateTree(node) {
  if (Array.isArray(node)) return node.map(privateTree);
  if (!node || !node.props || !React.cloneElement) return node;
  var changes = {};
  ['title','aria-label'].forEach(function (key) { if (node.props[key]) changes[key] = key === 'title' ? undefined : '已隐藏的项目'; });
  if (node.type === 'input' && (node.props.type === 'search' || node.props.type === 'text')) { changes.value = ''; changes.readOnly = true; changes.placeholder = '隐私模式已隐藏输入'; }
  var className = node.props.className || '';
  var sensitive = /dsh-disk-(notice|error|pii|name|sug-name|sug-path|selected-name|selected-path|plan-path|audit-path|crumb|cell-name|tip-name|tip-path|map-tools|hero-note)/.test(className);
  changes.children = sensitive ? '已隐藏' : privateTree(node.props.children);
  return React.cloneElement(node, changes);
}

function jget(url) {
  return fetch(url, { headers: { accept: 'application/json' } }).then(function (response) {
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return response.json();
  });
}

function jpost(url, body) {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }).then(function (response) {
    return response.json().then(function (data) {
      if (!response.ok) {
        var error = new Error((data && data.message) || ('HTTP ' + response.status));
        error.payload = data;
        throw error;
      }
      return data;
    });
  });
}

function toggleInSet(list, value) {
  var next = {};
  Object.keys(list || {}).forEach(function (key) { next[key] = true; });
  if (next[value]) delete next[value];
  else next[value] = true;
  return next;
}

function groupBy(list, key) {
  var groups = [];
  var index = {};
  (list || []).forEach(function (item) {
    var name = item[key] || '其他';
    if (index[name] === undefined) {
      index[name] = groups.length;
      groups.push({ name: name, items: [] });
    }
    groups[index[name]].items.push(item);
  });
  return groups;
}

function aggregateMapEntries(entries) {
  var total = entries.reduce(function(sum,item){return sum + item.size;},0);
  var ordered = entries.slice().sort(function(a,b){return b.size-a.size;});
  var small = ordered.filter(function(item,index){return index >= 24 || item.size < total * .005;});
  if (small.length < 2) return ordered;
  var smallPaths = {}; small.forEach(function(item){smallPaths[item.path]=true;});
  return ordered.filter(function(item){return !smallPaths[item.path];}).concat([{
    path:'__small_items__',name:'其他 '+small.length+' 项',size:small.reduce(function(sum,item){return sum+item.size;},0),
    is_aggregate:true,is_dir:false,
  }]);
}

function linkedPathCount(links, relation, state) {
  return new Set(links.filter(function(link){return (!relation || link.relation===relation) && link.state===state;}).map(function(link){return link.path;})).size;
}

// ── shared shell ───────────────────────────────────────────────────────────

function DiskPanel(props) {
  var tabState = React.useState('space');
  var tab = tabState[0];
  var setTab = tabState[1];
  var privacyState = React.useState(false);
  var privacy = privacyState[0];
  var setPrivacy = privacyState[1];
  var statusState = React.useState(null);
  var status = statusState[0];
  var setStatus = statusState[1];
  var appearanceState = React.useState('light'), appearance = appearanceState[0], setAppearance = appearanceState[1];
  var rootRef = React.useRef(null);
  var uiWorkspace = props && props.uiWorkspace ? props.uiWorkspace : null;
  function refreshCapacity() { jget('/disk-ops/status?t=' + Date.now()).then(setStatus).catch(function () {}); }

  React.useEffect(function () {
    var alive = true;
    jget('/disk-ops/status?t=' + Date.now())
      .then(function (data) { if (alive) setStatus(data); })
      .catch(function () {});
    return function () { alive = false; };
  }, []);

  React.useEffect(function () {
    var root = rootRef.current;
    if (!root || typeof getComputedStyle !== 'function') return undefined;
    function updateAppearance() {
      var probe = document.createElement('span');
      probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;color:var(--dsw-alias-label-primary,inherit)';
      root.appendChild(probe);
      var channels = getComputedStyle(probe).color.match(/[\d.]+/g) || [];
      probe.remove();
      var brightness = Number(channels[0])*.2126+Number(channels[1])*.7152+Number(channels[2])*.0722;
      setAppearance(brightness > 150 ? 'dark' : 'light');
    }
    updateAppearance();
    var observer = new MutationObserver(updateAppearance);
    for(var parent=root.parentElement;parent;parent=parent.parentElement) observer.observe(parent,{attributes:true,attributeFilter:['class','style','data-theme','data-color-mode']});
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change',updateAppearance);
    return function(){observer.disconnect();media.removeEventListener('change',updateAppearance);};
  }, []);

  var disk = status && status.disk ? status.disk : null;
  var usedPercent = disk && disk.total > 0 ? (disk.used / disk.total) * 100 : 0;

  return h('div', { ref: rootRef, 'data-appearance':appearance, className: 'dsh-disk-root' + (privacy ? ' dsh-disk-private' : '') },
    h('div', { className: 'dsh-disk-top' },
      h('div', { className: 'dsh-disk-top-copy' },
        h('div', { className: 'dsh-disk-title-row' },
          h('span',{className:'dsh-disk-brandmark','aria-hidden':true},h(DiskIcon)),
          h('div', { className: 'dsh-disk-title' }, '磁盘空间'),
          disk !== null ? h('span', { className: 'dsh-disk-meta' },
            formatBytes(disk.used) + ' 已用 · ' + formatBytes(disk.free) + ' 可用 · 共 ' + formatBytes(disk.total)) : null,
        ),
        h('div', { className: 'dsh-disk-tabs' },
          h('button', {
            type: 'button',
            className: 'dsh-disk-tab' + (tab === 'space' ? ' on' : ''),
            onClick: function () { setTab('space'); },
          }, '空间清理'),
          h('button', {
            type: 'button',
            className: 'dsh-disk-tab' + (tab === 'dsh' ? ' on' : ''),
            onClick: function () { setTab('dsh'); },
          }, 'DSH 会话与产物'),
        ),
      ),
      h('div', { className: 'dsh-disk-top-actions' },
        h('button', {
              type: 'button',
              className: 'dsh-disk-soft',
              onClick: function () { setPrivacy(!privacy); },
            }, privacy ? '隐私模式：开' : '隐私模式：关'),
      ),
    ),
    h('div', { className: 'dsh-disk-capacity', title: '已用 ' + pct(disk ? disk.used : 0, disk ? disk.total : 0) },
      h('div', { className: 'dsh-disk-capacity-fill', style: { width: Math.min(100, usedPercent) + '%' } }),
    ),
    h('div', { hidden: tab !== 'space' }, h(SpaceView, { uiWorkspace: uiWorkspace, privacy: privacy, active: tab === 'space', onClean: refreshCapacity })),
    h('div', { hidden: tab !== 'dsh' }, h(DshView, { uiWorkspace: uiWorkspace, privacy: privacy, active: tab === 'dsh' })),
  );
}

// ── 空间 ───────────────────────────────────────────────────────────────────

function SpaceView(props) {
  var assetState = React.useState(null); var assetData = assetState[0]; var setAssetData = assetState[1];
  var mapModeState = React.useState('map'); var mapMode = mapModeState[0]; var setMapMode = mapModeState[1];
  React.useEffect(function () { if (props.active !== false) jget('/disk-ops/dsh').then(setAssetData).catch(function () { setAssetData(null); }); }, [props.active]);
  function protectedArtifact(path) {
    if (!assetData || !assetData.ok) return true;
    return (assetData.artifacts || []).some(function (item) { return item.path === path || item.path.indexOf(path + '/') === 0; });
  }
  var stackState = React.useState([]);
  var stack = stackState[0];
  var setStack = stackState[1];
  var current = stack.length === 0 ? null : stack[stack.length - 1].path;

  var reportState = React.useState(null);
  var report = reportState[0];
  var setReport = reportState[1];
  var refreshingState = React.useState(false);
  var refreshing = refreshingState[0];
  var setRefreshing = refreshingState[1];
  var errorState = React.useState('');
  var error = errorState[0];
  var setError = errorState[1];

  var suggestionsState = React.useState(null);
  var suggestions = suggestionsState[0];
  var setSuggestions = suggestionsState[1];
  var bigState = React.useState(null);
  var big = bigState[0];
  var setBig = bigState[1];
  var auditState = React.useState([]);
  var audit = auditState[0];
  var setAudit = auditState[1];

  var selectedState = React.useState({});
  var selected = selectedState[0];
  var setSelected = selectedState[1];
  var omittedState = React.useState({}); var omitted = omittedState[0]; var setOmitted = omittedState[1];
  var planState = React.useState(null);
  var plan = planState[0];
  var setPlan = planState[1];
  React.useEffect(function () { setOmitted({}); }, [plan && plan.plan_id]);
  var resultState = React.useState(null);
  var result = resultState[0];
  var setResult = resultState[1];
  var noticeState = React.useState('');
  var notice = noticeState[0];
  var setNotice = noticeState[1];
  var busyState = React.useState('');
  var busy = busyState[0];
  var setBusy = busyState[1];
  var pendingState = React.useState(true);
  var pending = pendingState[0];
  var setPending = pendingState[1];
  var safetyState = React.useState('all');
  var safetyFilter = safetyState[0];
  var setSafetyFilter = safetyState[1];
  var sugScopeState = React.useState('here');
  var sugScope = sugScopeState[0];
  var setSugScope = sugScopeState[1];
  var queryState = React.useState('');
  var query = queryState[0];
  var setQuery = queryState[1];
  var bigScopeState = React.useState('home');
  var bigScope = bigScopeState[0];
  var setBigScope = bigScopeState[1];
  var tableTabState = React.useState('contents');
  var tableTab = tableTabState[0];
  var setTableTab = tableTabState[1];
  var homePathState = React.useState('');
  var homePath = homePathState[0];
  var setHomePath = homePathState[1];
  var tipState = React.useState(null);
  var tip = tipState[0];
  var setTip = tipState[1];
  var highlightState = React.useState('');
  var highlight = highlightState[0];
  var setHighlight = highlightState[1];
  var locatedState = React.useState('');
  var located = locatedState[0];
  var setLocated = locatedState[1];
  var clickTimer = React.useRef(null);
  var railRef = React.useRef(null);
  var searchRef = React.useRef(null);
  var queryRef = React.useRef('');
  queryRef.current = query;

  React.useEffect(function () {
    function onKey(event) {
      if (props.active === false) return;
      if (event.key === 'Escape') {
        if (queryRef.current !== '') { setQuery(''); event.preventDefault(); return; }
        setStack(function (prev) { return prev.length === 0 ? prev : prev.slice(0, prev.length - 1); });
        return;
      }
      if (event.key === '/' && searchRef.current !== null) {
        var tag = event.target && event.target.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') { event.preventDefault(); searchRef.current.focus(); }
      }
    }
    window.addEventListener('keydown', onKey);
    return function () { window.removeEventListener('keydown', onKey); };
  }, [props.active]);

  React.useEffect(function () {
    var alive = true;
    setPending(true);
    setError('');
    setTip(null);
    var base = current === null ? '' : 'path=' + encodeURIComponent(current) + '&';
    jget('/disk-ops/report?' + base + 't=' + Date.now())
      .then(function (data) {
        if (!alive) return;
        setReport(data);
        setPending(false);
        if (data.stale === true) {
          setRefreshing(true);
          jget('/disk-ops/report?' + base + 'refresh=1&t=' + Date.now())
            .then(function (fresh) { if (alive) setReport(fresh); })
            .catch(function () {})
            .finally(function () { if (alive) setRefreshing(false); });
        }
      })
      .catch(function (problem) { if (!alive) return; setError(String(problem.message || problem)); setPending(false); });
    return function () { alive = false; };
  }, [current]);

  React.useEffect(function () {
    setSugScope('here');
    setBigScope(current === null ? 'home' : 'here');
    setQuery('');
    setHighlight('');
  }, [current]);

  React.useEffect(function () {
    if (report !== null && current === null && typeof report.path === 'string') setHomePath(report.path);
  }, [report, current]);

  React.useEffect(function () {
    var alive = true;
    var params = '?t=' + Date.now();
    if (bigScope === 'here' && current !== null) params += '&path=' + encodeURIComponent(current);
    jget('/disk-ops/big' + params)
      .then(function (data) { if (alive) setBig(data); })
      .catch(function () {});
    return function () { alive = false; };
  }, [current, bigScope]);

  React.useEffect(function () {
    var alive = true;
    jget('/disk-ops/suggestions?t=' + Date.now())
      .then(function (data) {
        if (!alive) return;
        setSuggestions(data);
        if (data.stale === true) {
          jget('/disk-ops/suggestions?refresh=1&t=' + Date.now())
            .then(function (fresh) { if (alive) setSuggestions(fresh); })
            .catch(function () {});
        }
      })
      .catch(function () {});
    return function () { alive = false; };
  }, []);

  function loadAudit() {
    jget('/disk-ops/audit?limit=6&t=' + Date.now())
      .then(function (data) { setAudit(data && Array.isArray(data.entries) ? data.entries : []); })
      .catch(function () {});
  }
  React.useEffect(function () { loadAudit(); }, []);

  React.useEffect(function () {
    if (highlight === '') return undefined;
    var timer = setTimeout(function () { setHighlight(''); }, 4000);
    return function () { clearTimeout(timer); };
  }, [highlight]);

  React.useEffect(function () {
    if (located === '') return undefined;
    var timer = setTimeout(function () { setLocated(''); }, 6000);
    return function () { clearTimeout(timer); };
  }, [located]);

  React.useEffect(function () {
    function onKeyDown(event) {
      if (props.active === false) return;
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'Up')) {
        event.preventDefault();
        back();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return function () { window.removeEventListener('keydown', onKeyDown); };
  }, [stack, props.active]);

  function refreshAll() {
    setRefreshing(true);
    setPlan(null);
    setNotice('');
    if (props.onClean) props.onClean();
    var base = current === null ? '' : 'path=' + encodeURIComponent(current) + '&';
    jget('/disk-ops/report?' + base + 'refresh=1&t=' + Date.now())
      .then(function (data) { setReport(data); })
      .catch(function (problem) { setError(String(problem.message || problem)); })
      .finally(function () { setRefreshing(false); });
    jget('/disk-ops/suggestions?refresh=1&t=' + Date.now())
      .then(function (data) { setSuggestions(data); })
      .catch(function () {});
    var params = '?t=' + Date.now() + (bigScope === 'here' && current !== null ? '&path=' + encodeURIComponent(current) : '');
    jget('/disk-ops/big' + params).then(function (data) { setBig(data); }).catch(function () {});
    loadAudit();
  }

  function enter(entry) {
    if (!entry || entry.is_dir !== true) return;
    if (entry.restricted === true) { setNotice('受 macOS 隐私保护，不能展开（体积仍可查看）'); return; }
    setStack(stack.concat([{ name: entry.name, path: entry.path }]));
  }

  function openForCleanup(entry) {
    if (!entry || entry.is_dir !== true) return;
    setSugScope('here');
    enter(entry);
    if (railRef.current) setTimeout(function () { railRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 220);
  }

  function back() { if (stack.length > 0) setStack(stack.slice(0, stack.length - 1)); }
  function goTo(index) { setStack(index < 0 ? [] : stack.slice(0, index + 1)); }
  function reveal(path) { jpost('/disk-ops/reveal', { path: path }).catch(function (problem) { setNotice('定位失败：' + problem.message); }); }

  function locate(path) {
    if (!homePath || path.indexOf(homePath + '/') !== 0) { setNotice('只能定位家目录内的项目'); return; }
    var parts = path.slice(homePath.length + 1).split('/');
    var acc = homePath;
    var next = [];
    for (var index = 0; index < parts.length - 1; index += 1) {
      acc = acc + '/' + parts[index];
      next.push({ name: parts[index], path: acc });
    }
    setStack(next);
    setHighlight(path);
    setLocated(path);
    setNotice('已定位：' + truncatePath(path, 72));
    setTimeout(function () {
      var nodes = document.querySelectorAll('[data-dsh-path]');
      for (var index = 0; index < nodes.length; index += 1) {
        if (nodes[index].getAttribute('data-dsh-path') === path) {
          if (typeof nodes[index].scrollIntoView === 'function') nodes[index].scrollIntoView({ block: 'center', behavior: 'smooth' });
          break;
        }
      }
    }, 120);
  }

  function onCellClick(entry) { if (entry.is_dir) enter(entry); else reveal(entry.path); }

  function selectionOf(item) {
    return {
      path: item.path,
      size: typeof item.size === 'number' ? item.size : 0,
      manual: item.kind === 'entry'
        ? item.manual !== false
        : !(item.action === 'trash' && item.deletable !== false && item.size !== null),
      name: item.name || baseName(item.path),
      is_dir: item.is_dir !== false,
      category: item.category || '',
      safety: item.safety || '',
      source: item.kind === 'entry' ? 'manual' : 'suggestion',
    };
  }

  function removeSelected(path) {
    var next = {};
    Object.keys(selected).forEach(function (key) { next[key] = selected[key]; });
    delete next[path];
    setSelected(next);
    setPlan(null);
    setResult(null);
  }

  function toggle(item) {
    var next = {};
    Object.keys(selected).forEach(function (key) { next[key] = selected[key]; });
    if (next[item.path]) delete next[item.path];
    else next[item.path] = selectionOf(item);
    setSelected(next);
    setPlan(null);
    setResult(null);
  }

  function toggleAllTable() {
    var next = {};
    Object.keys(selected).forEach(function (key) { next[key] = selected[key]; });
    var allSelected = tableSelectable.length > 0 && tableSelectable.every(function (item) { return next[item.path] !== undefined; });
    tableSelectable.forEach(function (item) {
      if (allSelected) delete next[item.path];
      else next[item.path] = selectionOf(item);
    });
    setSelected(next);
    setPlan(null);
    setResult(null);
  }

  function selectedItems() { return uniqueSelection(Object.keys(selected).map(function (key) { return selected[key]; })); }

  function selectSafe() {
    if (!assetData || !assetData.ok) { setNotice('会话关联检查尚未完成，暂不自动全选；仍可手动选择并检查计划。'); return; }
    var next = Object.assign({}, selected);
    scopeList.forEach(function (item) {
      if (item.safety !== 'safe' || item.action !== 'trash' || item.deletable === false || item.size === null || protectedArtifact(item.path)) return;
      next[item.path] = selectionOf(item);
    });
    setSelected(next);
    setPlan(null);
    setResult(null);
  }

  function clearSelection() { setSelected({}); setPlan(null); setResult(null); }

  function startPlan() {
    var items = selectedItems();
    if (items.length === 0) return;
    setBusy('plan');
    setNotice('');
    setResult(null);
    var manual = items.some(function (item) { return item.manual === true; });
    jpost('/disk-ops/plan', { items: items, manual: manual })
      .then(function (data) {
        if (data && data.ok) setPlan(data.plan);
        else setNotice('生成计划失败：' + ((data && data.error) || '未知错误'));
      })
      .catch(function (problem) { setNotice('生成计划失败：' + problem.message); })
      .finally(function () { setBusy(''); });
  }

  function manualPlan(entry) {
    if (!entry || typeof entry.path !== 'string' || entry.restricted === true) return;
    setBusy('plan');
    setNotice('');
    setResult(null);
    jpost('/disk-ops/plan', {
      manual: true,
      items: [{ path: entry.path, size: typeof entry.size === 'number' ? entry.size : undefined }],
    })
      .then(function (data) {
        var next = data && data.plan;
        if (data && data.ok && next && next.items.length > 0) setPlan(next);
        else {
          var reason = next && next.skipped && next.skipped[0] ? next.skipped[0].reason : '路径受保护或不可读';
          setNotice('无法删除：' + ((data && (data.error || data.reason)) || reason));
        }
      })
      .catch(function (problem) { setNotice('无法删除：' + problem.message); })
      .finally(function () { setBusy(''); });
  }

  function restoreTrash(entry) {
    if (!entry || !entry.trash_path) { setNotice('这条记录没有可恢复的废纸篓路径。'); return Promise.resolve(false); }
    setBusy('restore');
    setNotice('');
    return jpost('/disk-ops/trash/restore', { path: entry.path, trash_path: entry.trash_path })
      .then(function (data) {
        if (data && data.ok) {
          setResult(null);
          refreshAll();
          loadAudit();
          setNotice('已恢复：' + truncatePath(entry.path, 72));
          return true;
        }
        setNotice('恢复失败：' + ((data && (data.message || data.error)) || '未知错误'));
        return false;
      })
      .catch(function (problem) { setNotice('恢复失败：' + problem.message); return false; })
      .finally(function () { setBusy(''); });
  }

  function restoreResult() {
    var items = (result && Array.isArray(result.trashed) ? result.trashed : []).filter(function (item) { return item.trash_path; });
    if (items.length === 0) { setNotice('本次删除没有可恢复的废纸篓路径。'); return; }
    setBusy('restore-all');
    setNotice('');
    var restored = 0;
    var failed = [];
    items.reduce(function (promise, item) {
      return promise.then(function () {
        return jpost('/disk-ops/trash/restore', { path: item.path, trash_path: item.trash_path })
          .then(function (data) {
            if (data && data.ok) restored += 1;
            else failed.push((data && (data.message || data.error)) || item.path);
          })
          .catch(function (problem) { failed.push(problem.message); });
      });
    }, Promise.resolve()).then(function () {
      setResult(null);
      refreshAll();
      loadAudit();
      setNotice(restored > 0
        ? '已恢复 ' + restored + ' 项' + (failed.length ? '；' + failed.length + ' 项失败：' + failed.join('；') : '')
        : '恢复失败：' + failed.join('；'));
    }).finally(function () { setBusy(''); });
  }

  function confirmPlan() {
    if (plan === null) return;
    setBusy('clean');
    jpost('/disk-ops/clean', {
      plan_id: plan.plan_id,
      token: plan.token,
      ids: plan.items.filter(function (item) { return !omitted[item.id]; }).map(function (item) { return item.id; }),
    })
      .then(function (data) {
        if (data && data.ok) {
          var execution = data.result || { trashed: [], total: 0, skipped: [] };
          setResult(execution);
          setSelected({});
          setPlan(null);
          setReport(null);
          refreshAll();
          loadAudit();
        } else {
          setNotice('清理失败：' + ((data && (data.error || data.reason)) || '未知错误'));
        }
      })
      .catch(function (problem) { setNotice('清理失败：' + problem.message); })
      .finally(function () { setBusy(''); });
  }

  var disk = report && report.disk ? report.disk : null;
  var entries = report && Array.isArray(report.entries) ? report.entries : [];
  var sized = entries.filter(function (entry) { return typeof entry.size === 'number' && entry.size > 0; });
  var total = report && typeof report.total === 'number' ? report.total : 0;

  var suggestionList = suggestions && Array.isArray(suggestions.suggestions) ? suggestions.suggestions : [];

  function underPath(target, base) {
    return base === null || target === base || target.indexOf(base + '/') === 0;
  }
  function statsOf(list) {
    var stats = { count: 0, sum: 0, safeCount: 0, safeSum: 0, cautionCount: 0, cautionSum: 0 };
    list.forEach(function (item) {
      if (item.action !== 'trash' || item.deletable === false || item.size === null) return;
      stats.count += 1;
      stats.sum += item.size;
      if (item.safety === 'safe') { stats.safeCount += 1; stats.safeSum += item.size; }
      else { stats.cautionCount += 1; stats.cautionSum += item.size; }
    });
    return stats;
  }
  var hereList = current === null ? suggestionList : suggestionList.filter(function (item) { return underPath(item.path, current); });
  var allStats = statsOf(suggestionList);
  var hereStats = statsOf(hereList);
  var scopeList = sugScope === 'here' ? hereList : suggestionList;
  var scopeStats = sugScope === 'here' ? hereStats : allStats;
  var scopeLabel = sugScope === 'here' ? (current === null ? '家目录' : '当前目录') : '全部建议';

  var ruleByPath = {};
  suggestionList.forEach(function (item) { if (item.size !== null) ruleByPath[item.path] = item; });

  var levelItems = entries
    .filter(function (entry) { return typeof entry.size === 'number' && entry.size > 0 && entry.restricted !== true; })
    .map(function (entry) {
      var rule = ruleByPath[entry.path];
      return {
        kind: 'entry',
        path: entry.path,
        name: entry.name,
        size: entry.size,
        is_dir: entry.is_dir,
        safety: rule ? rule.safety : '',
        category: rule ? rule.category : '',
        manual: !(rule !== undefined && rule.action === 'trash' && rule.deletable !== false),
        restricted: entry.restricted === true,
      };
    });

  var queryLower = query.trim().toLowerCase();
  var visible = scopeList.filter(function (item) {
    if (item.action !== 'trash' || item.deletable === false || item.size === null) return false;
    if (safetyFilter !== 'all' && item.safety !== safetyFilter) return false;
    if (queryLower === '') return true;
    return ((item.category || '') + ' ' + item.path + ' ' + (item.name || '')).toLowerCase().indexOf(queryLower) !== -1;
  });
  var groups = groupBy(visible, 'category');
  var selectedList = selectedItems();
  var selectedTotal = selectedList.reduce(function (sum, item) { return sum + (item.size || 0); }, 0);
  var selectedOutside = sugScope === 'here' ? selectedList.filter(function (item) { return !underPath(item.path, current); }).length : 0;
  var selectedKindsMap = {};
  selectedList.forEach(function (item) {
    var kind = contentKind(item);
    if (!selectedKindsMap[kind]) selectedKindsMap[kind] = { label: kind, count: 0, bytes: 0 };
    selectedKindsMap[kind].count += 1;
    selectedKindsMap[kind].bytes += item.size || 0;
  });
  var selectedKinds = Object.keys(selectedKindsMap).map(function (key) { return selectedKindsMap[key]; })
    .sort(function (a, b) { return b.bytes - a.bytes; });
  var selectedKindSummary = selectedKinds.slice(0, 3).map(function (kind) { return kind.label + ' ' + kind.count; }).join(' · ');
  var anyManual = selectedList.some(function (item) { return item.manual === true; });

  function ownerCellPath(itemPath) {
    var base = current === null ? homePath : current;
    if (!base || itemPath.indexOf(base + '/') !== 0) return '';
    return base + '/' + itemPath.slice(base.length + 1).split('/')[0];
  }
  function reclaimUnder(target) {
    var count = 0;
    var bytes = 0;
    suggestionList.forEach(function (item) {
      if (item.action !== 'trash' || item.deletable === false || item.size === null) return;
      if (item.path !== target && item.path.indexOf(target + '/') !== 0) return;
      count += 1;
      bytes += item.size;
    });
    return { count: count, bytes: bytes };
  }

  var crumbs = [h('button', {
    key: 'home',
    className: 'dsh-disk-crumb' + (stack.length === 0 ? ' current' : ''),
    onClick: function () { goTo(-1); }, type: 'button',
  }, '家目录')];
  stack.forEach(function (item, index) {
    crumbs.push(h('span', { key: 'sep' + index, className: 'dsh-disk-sep' }, '/'));
    crumbs.push(h('button', {
      key: 'crumb' + index,
      className: 'dsh-disk-crumb' + (index === stack.length - 1 ? ' current' : ''),
      onClick: function () { goTo(index); }, type: 'button',
    }, item.name));
  });

  var treemap = null;
  var mapLabels = [];
  if (report !== null && report.scan_status !== 'restricted') {
    var mapEntries = aggregateMapEntries(sized);
    var rects = layoutTreemap(mapEntries.map(function (entry) { return { key: entry.path, value: entry.size }; }),
      { x: 0, y: 0, w: 1000, h: 300 });
    var byPath = {};
    mapEntries.forEach(function (entry) { byPath[entry.path] = entry; });
    treemap = h('svg', {
      className: 'dsh-disk-map',
      viewBox: '0 0 1000 300',
      preserveAspectRatio: 'none',
      role: 'group',
      'aria-label': '磁盘占用树图',
    }, rects.map(function (rect, index) {
      var entry = byPath[rect.key] || { name: rect.key, is_dir: true, size: rect.value, path: rect.key };
      var share = total > 0 ? (entry.size / total) * 100 : 0;
      var rule = ruleByPath[entry.path];
      var color = directoryColor(entry.path);
      var underReclaim = reclaimUnder(entry.path);
      var ownsReclaim = underReclaim.count > 0;
      return h('g', {
        key: rect.key,
        className: 'dsh-disk-cell' + (entry.path === highlight || entry.path === located || entry.path === ownerCellPath(highlight) || entry.path === ownerCellPath(located) ? ' hot' : ''),
        onClick: function () { if(entry.is_aggregate){setMapMode('list');setTip(null);}else onCellClick(entry); },
        tabIndex: 0, role: 'button', 'aria-label': entry.name + ' ' + formatBytes(entry.size),
        onKeyDown: function (event) { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if(entry.is_aggregate)setMapMode('list');else onCellClick(entry); } },
        onMouseEnter: function () { setHighlight(entry.path); },
        onMouseMove: function (event) { setTip({ x: event.clientX, y: event.clientY, entry: entry, share: share, rule: rule, reclaim: underReclaim }); },
        onMouseLeave: function () { setTip(null); },
      },
        h('rect', {
          x: rect.x, y: rect.y, width: rect.w, height: rect.h,
          rx: Math.min(7, rect.w / 6, rect.h / 6),
          fill: color,
        }),
        ownsReclaim && rect.w > 56 && rect.h > 30
          ? h('circle', { cx: rect.x + rect.w - 12, cy: rect.y + 12, r: 3.5, className: 'dsh-disk-cell-dot' })
          : null,
      );
    }));
    rects.forEach(function (rect, index) {
      if (rect.w <= 70 || rect.h <= 34) return;
      var entry = byPath[rect.key] || { name: rect.key, is_dir: true, size: rect.value, path: rect.key };
      var underReclaim = reclaimUnder(entry.path);
      mapLabels.push(h('div', {
        key: 'm' + index,
        className: 'dsh-disk-map-label',
        title: entry.path,
        style: {
          left: (rect.x / 10) + '%',
          top: (rect.y / 3) + '%',
          width: 'calc(' + (rect.w / 10) + '% - 10px)',
          height: 'calc(' + (rect.h / 3) + '% - 10px)',
        },
      },
        h('span', { className: 'dsh-disk-map-label-name' }, entry.name),
        rect.h > 52 ? h('span', { className: 'dsh-disk-map-label-size' }, formatBytes(entry.size)) : null,
        underReclaim.count > 0 && rect.w > 118 && rect.h > 58
          ? h('span', { className: 'dsh-disk-map-label-count' }, underReclaim.count + ' 项可清理')
          : null,
      ));
    });
  }

  var status = pending
    ? '扫描中…'
    : (report === null ? '' : (report.scan_status === 'restricted'
        ? '受 macOS 隐私保护，未展开'
        : (report.scan_status === 'complete' ? '已完整扫描' : '部分结果（权限或预算限制）')) +
      (report.cached === true ? ' · 缓存' : '') +
      (report.generated_at ? ' · ' + new Date(report.generated_at).toLocaleTimeString() : '') +
      (total > 0 ? ' · 本层 ' + formatBytes(total) : ''));

  var heroSub = suggestions === null ? '正在匹配清理规则…'
    : scopeStats.safeCount > 0
      ? scopeStats.safeCount + ' 项安全缓存、日志与包管理器；' +
        (scopeStats.cautionCount > 0 ? '另有 ' + scopeStats.cautionCount + ' 项谨慎；' : '') +
        '移入废纸篓，可放回。'
      : (scopeStats.cautionCount > 0
          ? '当前范围只有 ' + scopeStats.cautionCount + ' 项谨慎项；可在右侧逐项勾选。'
          : '当前范围没有命中清理规则的可回收项；可以先看看大文件或手动选择。');
  var heroScope = (sugScope === 'all' ? '全部建议' : current === null ? '家目录范围' : '当前：' + truncatePath(current, 44)) +
    ' · 移入废纸篓后，清空废纸篓才可能释放空间。';
  var hero = h('div', { className: 'dsh-disk-hero' },
    h('div', { className: 'dsh-disk-kicker' }, '建议检查 · ' + scopeLabel),
    h('div', { className: 'dsh-disk-hero-copy' },
      h('div', { className: 'dsh-disk-hero-num' }, suggestions === null ? '—' : formatBytes(scopeStats.safeSum))),
    h('div', { className: 'dsh-disk-hero-body' },
      h('div', { className: 'dsh-disk-hero-sub' }, heroSub),
      h('div', { className: 'dsh-disk-hero-note' }, heroScope)),
    h('div',{className:'dsh-disk-hero-metrics'},
      h('div',{className:'dsh-disk-hero-metric'},h('span',{},'磁盘可用'),h('strong',{},disk ? formatBytes(disk.free) : '—')),
      h('div',{className:'dsh-disk-hero-metric'},h('span',{},'已选待处理'),h('strong',{},formatBytes(selectedTotal)),h('span',{},selectedList.length+' 项'))),
    h('div', { className: 'dsh-disk-hero-actions' },
      h('button', {
        type: 'button', className: 'dsh-disk-soft',
        disabled: scopeStats.safeCount === 0,
        onClick: selectSafe,
      }, '全选安全项'),
      h('button', {
        type: 'button', className: 'dsh-disk-primary',
        onClick: function () { if (railRef.current) railRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
      }, '查看清理清单'),
    ),
  );

  var mapLegend = [
    h('span', { className: 'dsh-disk-legend-item', key: 'directory' },
      h('i', { className: 'dsh-disk-swatch multi' }), '目录 / 项目'),
  ];

  var mapName = current === null ? '家目录' : (current.split('/').filter(Boolean).pop() || '家目录');
  var mapCard = h('div', { className: 'dsh-disk-card dsh-disk-map-card' },
    h('div', { className: 'dsh-disk-card-head' },
      h('div', null,
        h('div', { className: 'dsh-disk-card-title dsh-disk-pii', title: current || undefined }, '空间地图 · ' + mapName),
        h('div', { className: 'dsh-disk-card-sub' }, '面积 = 当前层占用 · 颜色区分目录 · 绿点 = 含清理建议'),
      ),
      h('div', { className: 'dsh-disk-map-tools' },
        h('button', { type: 'button', className: 'dsh-disk-ghost small', onClick: function () { setMapMode(mapMode === 'map' ? 'list' : 'map'); } }, mapMode === 'map' ? '按大小列表' : '空间地图'),
        current !== null ? h('button', { type:'button', className:'dsh-disk-ghost small', onClick:function () { reveal(current); } }, '在 Finder 显示') : null,
        stack.length > 0 ? h('button', {
          type: 'button', className: 'dsh-disk-soft small', title: '返回上一级（Alt+↑）',
          onClick: back,
        }, '← 上一级') : null,
        current !== null ? h('button', {
          type: 'button', className: 'dsh-disk-ghost small', title: '回到顶层家目录',
          onClick: function () { goTo(-1); },
        }, '家目录') : null,
        h('div', { className: 'dsh-disk-status' }, status),
      ),
    ),
    h('div', { className: 'dsh-disk-map-wrap' + (pending ? ' pending' : '') },
      report === null
        ? h('div', { className: 'dsh-disk-map-skeleton' })
        : report.scan_status === 'restricted'
          ? h('div', { className: 'dsh-disk-restricted' },
              h('div', { className: 'dsh-disk-restricted-title' }, '受 macOS 隐私保护'),
              h('div', { className: 'dsh-disk-restricted-sub' }, '这是其他 App 的数据目录，系统不授予读取权限；体积已计入上一层，但无法展开明细。'),
            )
          : mapMode === 'map'
            ? h('div', { className: 'dsh-disk-map-canvas' }, treemap, h('div', { className: 'dsh-disk-map-labels' }, mapLabels))
            : h('div', { className:'dsh-disk-ranked' }, sized.map(function (entry) { return h('button', { key:entry.path,type:'button',className:'dsh-disk-ranked-row',onClick:function () { onCellClick(entry); } },h('span', {className:'dsh-disk-name'}, entry.name),h('span',{},formatBytes(entry.size))); })),
      report !== null && report.scan_status !== 'restricted' && sized.length === 0
        ? h('div', { className: 'dsh-disk-empty dsh-disk-map-empty' }, '这一层没有可测量的大小（权限或空目录）')
        : null,
    ),
    h('div', { className: 'dsh-disk-legend' }, mapLegend,
      h('span', { className: 'dsh-disk-legend-item' }, h('i', { className: 'dsh-disk-swatch dot' }), '可清理')),
  );

  var bigItems = big && Array.isArray(big.files)
    ? big.files.slice(0, 10).map(function (file) {
        return {
          kind: 'entry', path: file.path, name: baseName(file.path), size: file.size,
          is_dir: false, manual: true, restricted: false,
        };
      })
    : [];
  var tableSelectable = tableTab === 'contents' ? levelItems : bigItems;
  var allTableSelected = tableSelectable.length > 0 && tableSelectable.every(function (item) { return selected[item.path] !== undefined; });
  var someTableSelected = tableSelectable.some(function (item) { return selected[item.path] !== undefined; });

  var tableRows = [];
  if (tableTab === 'contents') {
    levelItems.forEach(function (item) {
      var tag = item.safety === '' ? '' : (SAFETY_LABEL[item.safety] || item.safety);
      var under = item.is_dir ? reclaimUnder(item.path) : { count: 0, bytes: 0 };
      var checked = selected[item.path] !== undefined;
      var mark = under.count > 0
        ? h('button', {
            type: 'button', className: 'dsh-disk-cleanmark',
            title: '进入此目录，右侧清单显示 ' + under.count + ' 项',
            onClick: function (event) { event.stopPropagation(); openForCleanup(item); },
          }, under.count + ' 项')
        : (tag ? h('span', { className: 'dsh-disk-tag ' + item.safety }, tag) : h('span', {}));
      tableRows.push(h('div', {
        className: 'dsh-disk-tr' + (checked ? ' on' : '') + (highlight === item.path || located === item.path ? ' hot' : ''), key: 'c:' + item.path,
        'data-dsh-path': item.path,
        onMouseEnter: function () { setHighlight(item.path); },
        onMouseLeave: function () { setHighlight(''); },
      },
        h('button', {
          type: 'button', className: 'dsh-disk-check' + (checked ? ' on' : ''),
          'aria-label': (checked ? '取消选择 ' : '选择 ') + item.name,
          title: checked ? '取消选择' : '加入清理篮',
          onClick: function (event) { event.stopPropagation(); toggle(item); },
        }, checked ? '✓' : ''),
        h('button', {
          type: 'button',
          className: 'dsh-disk-name' + (item.is_dir ? ' dir' : ''),
          onClick: function () { if (item.is_dir) enter({ name: item.name, path: item.path, is_dir: true }); },
          title: item.path,
        }, (item.is_dir ? '▸ ' : '· ') + item.name),
        h('span', { className: 'dsh-disk-type' }, item.is_dir ? '文件夹' : '文件'),
        h('span', { className: 'dsh-disk-size' }, formatBytes(item.size)),
        mark,
        h('div', { className: 'dsh-disk-row-actions' },
          h('button', { type: 'button', className: 'dsh-disk-link', onClick: function () { locate(item.path); } }, '定位'),
          h('button', { type: 'button', className: 'dsh-disk-iconbtn', title: '手动删除（会生成计划）', onClick: function () { manualPlan(item); } }, '…'),
        ),
      ));
    });
  } else {
    bigItems.forEach(function (item) {
      var checked = selected[item.path] !== undefined;
      tableRows.push(h('div', { className: 'dsh-disk-tr' + (checked ? ' on' : '') + (highlight === item.path || located === item.path ? ' hot' : ''), key: 'b:' + item.path, 'data-dsh-path': item.path },
        h('button', {
          type: 'button', className: 'dsh-disk-check' + (checked ? ' on' : ''),
          'aria-label': (checked ? '取消选择 ' : '选择 ') + item.path,
          title: checked ? '取消选择' : '加入清理篮',
          onClick: function (event) { event.stopPropagation(); toggle(item); },
        }, checked ? '✓' : ''),
        h('button', {
          type: 'button', className: 'dsh-disk-name', onClick: function () { reveal(item.path); }, title: item.path,
        }, truncatePath((current !== null && item.path.indexOf(current + '/') === 0) ? item.path.slice(current.length + 1) : item.path, 66)),
        h('span', { className: 'dsh-disk-type' }, '文件'),
        h('span', { className: 'dsh-disk-size' }, formatBytes(item.size)),
        h('span', {}),
        h('div', { className: 'dsh-disk-row-actions' },
          h('button', { type: 'button', className: 'dsh-disk-link', onClick: function () { locate(item.path); } }, '定位'),
          h('button', { type: 'button', className: 'dsh-disk-link', onClick: function () { reveal(item.path); } }, '显示'),
          h('button', { type: 'button', className: 'dsh-disk-iconbtn', title: '手动删除（会生成计划）', onClick: function () { manualPlan(item); } }, '…'),
        ),
      ));
    });
  }

  var tableCard = h('div', { className: 'dsh-disk-card dsh-disk-table-card' },
    h('div', { className: 'dsh-disk-card-head' },
      h('div', { className: 'dsh-disk-tabbar' },
        h('button', {
          type: 'button', className: 'dsh-disk-subtab' + (tableTab === 'contents' ? ' on' : ''),
          onClick: function () { setTableTab('contents'); },
        }, '目录内容 ' + levelItems.length),
        h('button', {
          type: 'button', className: 'dsh-disk-subtab' + (tableTab === 'big' ? ' on' : ''),
          onClick: function () { setTableTab('big'); },
        }, '大文件 Top 10'),
      ),
      tableTab === 'contents'
        ? h('div', { className: 'dsh-disk-toolbar' },
            h('button', { type: 'button', className: 'dsh-disk-iconbtn', onClick: back, disabled: stack.length === 0, title: '返回上一层' }, '←'),
            h('div', { className: 'dsh-disk-crumbs' }, crumbs),
          )
        : h('div', { className: 'dsh-disk-toolbar' },
            h('button', {
              type: 'button', className: 'dsh-disk-subtab' + (bigScope === 'here' && current !== null ? ' on' : ''),
              onClick: function () { setBigScope('here'); }, disabled: current === null,
            }, '当前层'),
            h('button', {
              type: 'button', className: 'dsh-disk-subtab' + (bigScope === 'home' ? ' on' : ''),
              onClick: function () { setBigScope('home'); },
            }, '全盘'),
          ),
    ),
    tableRows.length === 0
      ? h('div', { className: 'dsh-disk-empty' },
          tableTab === 'contents'
            ? (levelItems.length === 0 ? '这一层没有可显示的项目' : '没有匹配项')
            : (big === null ? 'Spotlight 查询中…' : (bigScope === 'here' ? '当前层没有 >100 MB 的文件' : '没有找到大文件')))
      : h('div', { className: 'dsh-disk-table' },
          h('div', { className: 'dsh-disk-tr head' },
            h('button', {
              type: 'button', className: 'dsh-disk-check' + (allTableSelected ? ' on' : ''),
              title: allTableSelected ? '取消全选当前列表' : '全选当前列表',
              'aria-label': allTableSelected ? '取消全选当前列表' : '全选当前列表',
              onClick: toggleAllTable,
            }, allTableSelected ? '✓' : (someTableSelected ? '−' : '')),
            h('span', {}, '名称'), h('span', {}, '类型'), h('span', { className: 'right' }, '大小'), h('span', {}, '标记'), h('span', { className: 'right' }, '操作'),
          ),
          tableRows,
        ),
    h('div', { className: 'dsh-disk-table-note' }, '探索区不直接删除；用行尾「…」生成手动计划，统一走计划 → 确认。'),
  );

  var railHeader = h('div', { className: 'dsh-disk-rail-head' },
    h('div', null,
      h('div', { className: 'dsh-disk-card-title' }, '清理清单'),
      h('div', { className: 'dsh-disk-card-sub' },
        scopeLabel + ' · 安全 ' + scopeStats.safeCount + ' · 谨慎 ' + scopeStats.cautionCount + ' · ' + formatBytes(scopeStats.sum)),
    ),
    h('button', { type: 'button', className: 'dsh-disk-ghost small', disabled: scopeStats.safeCount === 0, onClick: selectSafe }, '全选安全项'),
  );

  var railScopes = current === null ? null : h('div', { className: 'dsh-disk-scope' },
    h('button', {
      type: 'button', className: 'dsh-disk-scope-btn' + (sugScope === 'here' ? ' on' : ''),
      onClick: function () { setSugScope('here'); },
      title: current === null ? '家目录' : current,
    }, (current === null ? '家目录' : '当前目录') + ' ' + hereStats.count),
    h('button', {
      type: 'button', className: 'dsh-disk-scope-btn' + (sugScope === 'all' ? ' on' : ''),
      onClick: function () { setSugScope('all'); },
    }, '全部建议 ' + allStats.count),
  );

  var railChips = h('div', { className: 'dsh-disk-chips' },
    ['all', 'safe', 'probably'].map(function (value) {
      var label = value === 'all' ? '全部' : (value === 'safe' ? '安全' : '谨慎');
      var count = value === 'all' ? scopeStats.count : (value === 'safe' ? scopeStats.safeCount : scopeStats.cautionCount);
      return h('button', {
        key: value, type: 'button',
        className: 'dsh-disk-chip' + (safetyFilter === value ? ' on' : ''),
        onClick: function () { setSafetyFilter(value); },
      }, label + ' ' + count);
    }),
  );

  var railList = groups.length === 0
    ? h('div', { className: 'dsh-disk-empty rail' },
        suggestions === null ? '正在匹配规则…'
          : (sugScope === 'here' && scopeStats.count === 0
              ? '当前目录没有可清理项。'
              : '没有匹配的清理项。'),
        suggestions !== null && sugScope === 'here' && scopeStats.count === 0
          ? h('button', { type: 'button', className: 'dsh-disk-link', onClick: function () { setSugScope('all'); } }, '查看全部建议')
          : null,
        suggestions !== null && suggestionList.length === 0
          ? h('button', { type: 'button', className: 'dsh-disk-link', onClick: function () { setTableTab('big'); } }, '看大文件')
          : null,
      )
    : h('div', { className: 'dsh-disk-rail-list' }, groups.map(function (group) {
        return h('div', { className: 'dsh-disk-group', key: group.name },
          h('div', { className: 'dsh-disk-group-head' },
            h('b', {}, group.name),
            h('span', {}, formatBytes(group.items.reduce(function (sum, item) { return sum + (item.size || 0); }, 0))),
          ),
          group.items.map(function (item) {
            var checked = selected[item.path] !== undefined;
            var label = item.category === '应用缓存' ? baseName(item.path) : item.category;
            return h('div', {
              key: item.path,
              className: 'dsh-disk-sug' + (checked ? ' on' : ''),
              onClick: function () { toggle(item); },
              onMouseEnter: function () { setHighlight(item.path); },
              onMouseLeave: function () { setHighlight(''); },
              title: item.path + (item.note ? ' · ' + item.note : ''),
            },
              h('span', { className: 'dsh-disk-check' + (checked ? ' on' : ''), 'aria-hidden': 'true' }, checked ? '✓' : ''),
              h('span', { className: 'dsh-disk-dot', style: { background: categoryColor(item.category) } }),
              h('div', { className: 'dsh-disk-sug-main' },
                h('div', { className: 'dsh-disk-sug-name' }, label),
                h('div', { className: 'dsh-disk-sug-path' }, truncatePath(item.path, 48)),
              ),
              h('span', { className: 'dsh-disk-tag ' + item.safety }, SAFETY_LABEL[item.safety] || item.safety),
              h('span', { className: 'dsh-disk-sug-size' }, formatBytes(item.size)),
              h('button', {
                type: 'button', className: 'dsh-disk-iconbtn',
                title: '在树图中定位', onClick: function (event) { event.stopPropagation(); locate(item.path); },
              }, '↗'),
            );
          }),
        );
      }));

  var planCard = plan !== null
    ? h('div', { className: 'dsh-disk-plan' + (plan.manual ? ' manual' : '') },
        h('div', { className: 'dsh-disk-plan-title' }, '检查清理计划 · ' + plan.items.filter(function(item){return !omitted[item.id];}).length + ' 项 · ' + formatBytes(plan.items.filter(function(item){return !omitted[item.id];}).reduce(function(sum,item){return sum+(item.size||0);},0))),
        h('div', { className: 'dsh-disk-plan-items' }, plan.items.map(function (item) { return h('div', {key:item.path,className:'dsh-disk-plan-item'},h('label',{},h('input',{type:'checkbox',checked:!omitted[item.id],'aria-label':'处理 '+item.path,onChange:function(){setOmitted(toggleInSet(omitted,item.id));}}),'移入废纸篓'),h('div',{className:'dsh-disk-plan-path'}, item.path),h('span',{},formatBytes(item.size)), item.category ? h('span',{},item.category) : null, item.impacts && item.impacts.length ? h('div',{className:'dsh-disk-art-warn'},'涉及 '+item.impacts.length+' 条会话关联；处理后链接可能失效。',item.impacts.map(function(impact,index){return h('div',{key:index,className:'dsh-disk-plan-path'},impact.path+' · '+impact.session_id+' · '+impact.relation);})) : plan.association_status !== 'complete' ? h('div',{className:'dsh-disk-art-warn'},'关联检查未完成；请确认此路径是否含重要交付物。') : null); })),
        plan.skipped && plan.skipped.length ? h('div',{className:'dsh-disk-notice'},plan.skipped.map(function(item){return h('div',{key:item.path},h('span',{className:'dsh-disk-plan-path'},item.path),'：'+item.reason);})) : null,
        h('div', { className: 'dsh-disk-plan-sub' },
          plan.manual
            ? (plan.items.length > 1
                ? '包含规则外的手动项；确认后会递归移入废纸篓，可在 Finder 中放回。'
                : '这是规则外的单点删除；移入废纸篓后可在 Finder 中放回。')
            : '移入废纸篓，可在 Finder 中放回；计划 10 分钟内有效。'),
        h('div', { className: 'dsh-disk-plan-actions' },
          h('button', { type: 'button', className: 'dsh-disk-primary', disabled: busy !== '' || !plan.items.some(function(item){return !omitted[item.id];}), onClick: confirmPlan },
            busy === 'clean' ? '删除中…' : '确认移入废纸篓'),
          h('button', { type: 'button', className: 'dsh-disk-ghost', onClick: function () { setPlan(null); } }, '取消'),
        ),
      )
    : null;

  var resultRestorable = result && Array.isArray(result.trashed)
    ? result.trashed.filter(function (item) { return item.trash_path; })
    : [];
  var resultCard = result !== null
    ? h('div', { className: 'dsh-disk-result' },
        '已移入废纸篓 ' + (result.trashed ? result.trashed.length : 0) + ' 项 · ' + formatBytes(result.total || 0) +
        (result.skipped && result.skipped.length > 0 ? '，跳过 ' + result.skipped.length + ' 项' : ''),
        h('div',{},'移入废纸篓不等于空间已释放。请在 Finder 废纸篓中检查；是否支持“放回原处”取决于实际移入方式。'),
        resultRestorable.length > 0
          ? h('div', { className: 'dsh-disk-inline-actions' },
              h('button', {
                type: 'button', className: 'dsh-disk-soft',
                disabled: busy !== '',
                onClick: restoreResult,
              }, busy === 'restore-all' ? '撤销中…' : '撤销本次删除 (' + resultRestorable.length + ')'),
              h('span', { className: 'dsh-disk-meta' }, '按记录的废纸篓路径恢复；原路径已存在时不会覆盖。'),
            )
          : h('div', { className: 'dsh-disk-meta' }, '本次删除没有记录到可恢复的废纸篓路径；仍可在 Finder 废纸篓中手动放回。'),
        (result.skipped || []).map(function(item) { return h('div',{key:item.path},h('span',{className:'dsh-disk-plan-path'},item.path),'：'+item.reason); }),
        result.skipped && result.skipped.length ? h('button',{type:'button',className:'dsh-disk-ghost',onClick:function(){var next={};Object.keys(selected).forEach(function(key){next[key]=selected[key];});result.skipped.forEach(function(item){next[item.path]={path:item.path,name:baseName(item.path),manual:true,size:0};});setSelected(next);setPlan(null);setNotice('已加入跳过项，请重新检查计划；文件会重新校验。');}},'重新检查跳过项') : null,
      )
    : null;

  var railFoot = plan === null
    ? h('div', { className: 'dsh-disk-rail-foot' },
        h('div', { className: 'dsh-disk-selection' },
          h('b', {}, selectedList.length + ' 项'),
          h('span', {}, formatBytes(selectedTotal)),
          selectedKindSummary ? h('span', { className: 'dsh-disk-selection-kinds' }, selectedKindSummary) : null,
          selectedOutside > 0 ? h('span', { className: 'dsh-disk-selection-note' }, '含 ' + selectedOutside + ' 项在其他目录') : null,
          h('button', { type: 'button', className: 'dsh-disk-link', onClick: clearSelection }, '清空'),
        ),
        h('button', {
          type: 'button', className: 'dsh-disk-primary',
          disabled: selectedList.length === 0 || busy !== '',
          onClick: startPlan,
        }, busy === 'plan' ? '生成计划…' : (anyManual ? '检查手动清理计划' : '检查清理计划')),
      )
    : null;

  var restoredTrashPaths = {};
  audit.forEach(function (entry) {
    if (entry.action === 'restore' && entry.ok === true && entry.trash_path) restoredTrashPaths[entry.trash_path] = true;
  });
  var auditCard = h('div', { className: 'dsh-disk-audit' },
    h('div', { className: 'dsh-disk-audit-head' }, '最近清理'),
    audit.length === 0
      ? h('div', { className: 'dsh-disk-audit-empty' }, '还没有清理记录')
      : audit.slice().reverse().map(function (entry, index) {
          var label = entry.action === 'trash' ? '已移入废纸篓'
            : entry.action === 'restore' ? '已恢复'
              : entry.action === 'trash-empty' ? '已清空废纸篓'
                : (entry.action || '记录');
          return h('div', { className: 'dsh-disk-audit-row', key: index },
            h('span', { className: 'dsh-disk-audit-path', title: entry.path }, truncatePath(entry.path, 34)),
            h('span', { className: 'dsh-disk-audit-action' }, label + ' · ' + shortDate(entry.ts)),
            entry.action === 'trash' && entry.ok === true && entry.trash_path && !restoredTrashPaths[entry.trash_path]
              ? h('button', {
                  type: 'button', className: 'dsh-disk-link', disabled: busy !== '',
                  title: '从废纸篓恢复到原路径',
                  onClick: function () { restoreTrash(entry); },
                }, '撤销')
              : null,
          );
        }),
  );

  var selectedCard = selectedList.length === 0
    ? null
    : h('div', { className: 'dsh-disk-selected' },
        h('div', { className: 'dsh-disk-selected-head' },
          h('div', null, h('b', {}, '已选 ' + selectedList.length + ' 项'), h('span', {}, formatBytes(selectedTotal))),
          h('button', { type: 'button', className: 'dsh-disk-link', onClick: clearSelection }, '清空'),
        ),
        h('div', { className: 'dsh-disk-selected-kinds' },
          selectedKinds.map(function (kind) {
            return h('span', { className: 'dsh-disk-selected-kind', key: kind.label },
              kind.label + ' ' + kind.count + ' · ' + formatBytes(kind.bytes));
          }),
        ),
        h('div', { className: 'dsh-disk-selected-list' },
          selectedList.map(function (item) {
            return h('div', { className: 'dsh-disk-selected-row', key: item.path },
              h('div', { className: 'dsh-disk-selected-main' },
                h('div', { className: 'dsh-disk-selected-name' }, item.name || baseName(item.path)),
                h('div', { className: 'dsh-disk-selected-sub' },
                  h('span', { className: 'dsh-disk-selected-type' }, selectionTypeLabel(item)),
                  h('span', { className: 'dsh-disk-selected-path' }, truncatePath(item.path, 40)),
                ),
              ),
              h('span', { className: 'dsh-disk-selected-size' }, formatBytes(item.size)),
              h('span', { className: 'dsh-disk-tag ' + (item.manual ? 'manual' : (item.safety || '')) },
                item.manual ? '手动' : (SAFETY_LABEL[item.safety] || '规则')),
              h('button', {
                type: 'button', className: 'dsh-disk-iconbtn', title: '移出清理篮',
                onClick: function () { removeSelected(item.path); },
              }, '×'),
            );
          }),
        ),
      );

  var rail = h('div', { className: 'dsh-disk-rail', ref: railRef },
    h('div', { className: 'dsh-disk-card dsh-disk-rail-card' },
      railHeader,
      selectedCard,
      railScopes,
      railChips,
      suggestionList.length > 4
        ? h('input', {
            ref: searchRef, className: 'dsh-disk-search', type: 'search', placeholder: '搜索名称或路径',
            value: query, onChange: function (event) { setQuery(event.target.value); },
          })
        : null,
      notice !== '' ? h('div', { className: 'dsh-disk-notice' }, notice) : null,
      resultCard,
      railList,
      planCard,
      railFoot,
    ),
    auditCard,
  );

  var tipNode = tip !== null && !props.privacy
    ? h('div', {
        className: 'dsh-disk-tip',
        style: {
          left: Math.min(tip.x + 16, (typeof window !== 'undefined' ? window.innerWidth : 1200) - 330),
          top: Math.min(tip.y + 18, (typeof window !== 'undefined' ? window.innerHeight : 900) - 150),
        },
      },
        h('div', { className: 'dsh-disk-tip-name' }, tip.entry.name),
        h('div', { className: 'dsh-disk-tip-meta' }, formatBytes(tip.entry.size) + ' · 占当前层 ' + pct(tip.entry.size, total)),
        tip.rule ? h('div', { className: 'dsh-disk-tip-rule' }, '可清理 · ' + (SAFETY_LABEL[tip.rule.safety] || tip.rule.safety) + ' · ' + formatBytes(tip.rule.size)) : null,
        tip.reclaim && tip.reclaim.count > 0 ? h('div', { className: 'dsh-disk-tip-rule' }, '此目录下可清理 ' + tip.reclaim.count + ' 项 · ' + formatBytes(tip.reclaim.bytes)) : null,
        h('div', { className: 'dsh-disk-tip-path' }, tip.entry.path),
        h('div', { className: 'dsh-disk-tip-hint' }, tip.entry.is_aggregate ? '点击按大小列表查看全部项目' : tip.entry.restricted ? '受 macOS 隐私保护，不可展开' : (tip.entry.is_dir ? '单击下钻 · 使用 Finder 按钮定位' : '单击在 Finder 中显示')),
      )
    : null;

  var spaceNode = h('div', { className: 'dsh-disk-space' },
    hero,
    h('div', { className: 'dsh-disk-layout' },
      h('div', { className: 'dsh-disk-left' }, mapCard, tableCard),
      rail,
    ),
    error !== '' ? h('div', { className: 'dsh-disk-error' }, '读取失败：' + error) : null,
    h('div', { className: 'dsh-disk-foot' }, '体积按实际占用块计；父子目录不重复累加；缓存优先、后台刷新。'),
    tipNode,
  );
  return props.privacy ? privateTree(spaceNode) : spaceNode;
}

// ── DSH 数据 ───────────────────────────────────────────────────────────────

function DshView(props) {
  var ds = React.useState(null), data = ds[0], setData = ds[1];
  var ls = React.useState(false), loading = ls[0], setLoading = ls[1];
  var ns = React.useState(''), notice = ns[0], setNotice = ns[1];
  var bs = React.useState(''), busy = bs[0], setBusy = bs[1];
  var ws = React.useState(''), wsId = ws[0], setWsId = ws[1];
  var ss = React.useState(''), sessionId = ss[0], setSessionId = ss[1];
  var qs = React.useState(''), query = qs[0], setQuery = qs[1];
  var fs = React.useState('active'), filter = fs[0], setFilter = fs[1];
  var ts = React.useState('delivery'), detailTab = ts[0], setDetailTab = ts[1];
  var vs = React.useState('sessions'), view = vs[0], setView = vs[1];
  var ps = React.useState(''), previewPath = ps[0], setPreviewPath = ps[1];
  var pv = React.useState(null), preview = pv[0], setPreview = pv[1];
  var is = React.useState(false), showIgnored = is[0], setShowIgnored = is[1];
  var cs = React.useState({}), checked = cs[0], setChecked = cs[1];
  var mt = React.useState(''), manualPath = mt[0], setManualPath = mt[1];
  var tg = React.useState(''), tagInput = tg[0], setTagInput = tg[1];
  var ty = React.useState('all'), type = ty[0], setType = ty[1];
  var fl = React.useState(false), favorites = fl[0], setFavorites = fl[1];
  var st = React.useState(false), showSettings = st[0], setShowSettings = st[1];
  var budgets = React.useState({file:'50',total:'500'}), budget = budgets[0], setBudget = budgets[1];
  var er = React.useState(''), extraRootsText = er[0], setExtraRootsText = er[1];
  var hd = React.useState('30'), historyDays = hd[0], setHistoryDays = hd[1];
  var requestRef = React.useRef(0);
  function p(value) { return props.privacy ? '已隐藏' : value; }
  function load(refresh) {
    var request = ++requestRef.current; setLoading(true);
    return jget('/disk-ops/dsh' + (refresh ? '?refresh=1&t=' : '?t=') + Date.now()).then(function (value) {
      if (request !== requestRef.current) return;
      if (!value || value.ok === false) throw new Error(value && value.message || 'DSH 会话服务不可用');
      setData(value); setNotice('');
      if (value.stale === true && !refresh) return load(true);
    }).catch(function (error) { if (request === requestRef.current) setNotice(error.message); }).finally(function () { if (request === requestRef.current) setLoading(false); });
  }
  React.useEffect(function () { if (props.active) load(false); }, [props.active]);
  React.useEffect(function () {
    if (!props.active) return undefined;
    var timer = setInterval(function () { load(false); }, 15000);
    return function () { clearInterval(timer); };
  }, [props.active]);
  var assets = data && data.assets || {};
  var settings = assets.settings || {};
  React.useEffect(function () { setBudget({file:String((settings.max_file_bytes||50000000)/1000000),total:String((settings.max_total_bytes||500000000)/1000000)}); setHistoryDays(String(settings.history_days||30)); setExtraRootsText((settings.extra_roots||[]).join('\n')); }, [settings.max_file_bytes,settings.max_total_bytes,settings.history_days,JSON.stringify(settings.extra_roots||[])]);
  var sessions = data && data.sessions || [];
  var workspaces = data && data.workspaces || [];
  var artifacts = data && data.artifacts || [];
  var links = assets.links || [];
  var versions = assets.versions || [];
  var metadata = assets.session_meta || {};
  function meta(session) { return metadata[session.id] || session; }
  function action(path, body, key) {
    setBusy(key || path); setNotice('');
    return jpost(path,body).then(function (value) {
      if (value && value.ok === false) throw new Error(value.message || value.error || '操作失败');
      return load(true).then(function () {
        if (value && typeof value.scanned === 'number') setNotice('已检查 '+value.scanned+' 项'+(value.partial?'；仅完成部分补查':'；补查完成')+(value.warnings&&value.warnings.length?'：'+value.warnings.join('；'):''));
        return true;
      });
    }).catch(function (error) { setNotice(error.message || String(error)); return false; }).finally(function () { setBusy(''); });
  }
  function openSession(id) { if (props.uiWorkspace && typeof props.uiWorkspace.openSession === 'function') props.uiWorkspace.openSession(id); else setNotice('宿主未提供会话导航，请从 DSH 历史会话打开。'); }
  function sessionAction(session, name) { return action('/disk-ops/dsh/session',{action:name,session_id:session.id},session.id); }
  function reveal(path) { jpost('/disk-ops/reveal',{path:path}).catch(function (error) { setNotice(error.message); }); }
  function flag(path,value) { return action('/disk-ops/dsh/flag',{path:path,flag:value},path); }
  function sessionMeta(id,patch) { return action('/disk-ops/assets/session-meta',Object.assign({session_id:id},patch),id); }
  function displayLinks(id,includeRejected) { return links.filter(function (link) { return link.session_id === id && (includeRejected || link.state !== 'rejected'); }); }
  var sortedSessions = sessions.filter(function (session) {
    if (wsId && session.workspace_id !== wsId) return false;
    if (filter === 'active' && session.archived || filter === 'archived' && !session.archived) return false;
    if (favorites && !meta(session).favorite) return false;
    var haystack = [session.title,session.workspace_title,(meta(session).tags || []).join(' ')].join(' ').toLowerCase();
    return !query.trim() || haystack.indexOf(query.trim().toLowerCase()) !== -1;
  }).sort(function (a,b) { return Number(!!b.pinned)-Number(!!a.pinned) || String(b.last_activity_at || b.created_at || '').localeCompare(String(a.last_activity_at || a.created_at || '')); });
  var session = sortedSessions.filter(function (item) { return item.id === sessionId; })[0] || sortedSessions[0] || null;
  React.useEffect(function () { ++previewSequence.current; setPreviewPath(''); setPreview(null); }, [session && session.id,view,wsId,query,filter]);
  var related = session ? displayLinks(session.id,true) : [];
  var paths = {};
  related.forEach(function (link) {
    if (detailTab === 'rejected' ? link.state !== 'rejected' : detailTab === 'pending' ? link.state !== 'pending' : link.state !== 'confirmed') return;
    if (detailTab === 'delivery' && link.relation !== 'delivery' || detailTab === 'files' && link.relation === 'delivery') return;
    if (!paths[link.path]) paths[link.path] = {path:link.path,links:[]};
    paths[link.path].links.push(link);
  });
  var artByPath = {}; artifacts.forEach(function (item) { artByPath[item.path] = item; });
  var library = artifacts.filter(function (item) {
    return (!wsId || item.workspace_id === wsId) && (showIgnored || item.flag !== 'ignore') &&
      (type === 'all' || type === 'missing' && item.exists === false || type === 'keep' && item.flag === 'keep' || type === 'shared' && item.session_count > 1 || item.type === type) &&
      (!query.trim() || [item.name,item.path,item.workspace_title].join(' ').toLowerCase().indexOf(query.trim().toLowerCase()) !== -1);
  });
  var selectedPaths = view === 'library' ? library.map(function (item) { return {path:item.path,links:links.filter(function (link) { return link.path === item.path && link.state === 'confirmed'; })}; }) : Object.keys(paths).map(function(key) { return paths[key]; }).filter(function (item) { return showIgnored || ((assets.flags||{})[item.path] || (artByPath[item.path]||{}).flag) !== 'ignore'; });
  var previewSequence = React.useRef(0);
  function showPreview(path) {
    var request = ++previewSequence.current; setPreviewPath(path); setPreview({loading:true});
    jget('/disk-ops/assets/preview?path=' + encodeURIComponent(path)).then(function (value) { if (request === previewSequence.current) setPreview(value.preview || value); }).catch(function (error) { if (request === previewSequence.current) setPreview({error:error.message}); });
  }
  function button(label,fn,primary,disabled) { return h('button',{type:'button',className:primary?'dsh-disk-primary':'dsh-disk-ghost',disabled:!!disabled,onClick:fn},label); }
  function chips(values,value,setter) { return h('div',{className:'dsh-disk-chips'},values.map(function (item) { return h('button',{key:item[0],type:'button',className:'dsh-disk-chip'+(value===item[0]?' on':''),onClick:function(){setter(item[0]);}},item[1]); })); }
  function batchArchive() {
    var batch = sessions.filter(function (item) { return checked[item.id] && !item.archived && item.running !== true; });
    setBusy('batch'); var results = [];
    batch.reduce(function (promise,item) { return promise.then(function () { return jpost('/disk-ops/dsh/session',{session_id:item.id,action:'archive'}).then(function(value) { if (value.ok === false) throw new Error(value.message || '归档失败'); results.push(p(item.title) + '：已归档'); }).catch(function(error){results.push(p(item.title)+'：'+error.message);}); }); },Promise.resolve()).then(function(){return load(true);}).then(function(){ setChecked({}); setNotice(results.join('；') + '。运行中会话已跳过；归档不会释放磁盘。'); }).finally(function(){setBusy('');});
  }
  function applyTags(clear) {
    var ids = Object.keys(checked).filter(function(id){return checked[id];}); if (!ids.length && session) ids=[session.id];
    var tags = clear === true ? [] : tagInput.split(/[,，]/).map(function(value){return value.trim();}).filter(Boolean);
    setBusy('tags'); Promise.all(ids.map(function(id){return jpost('/disk-ops/assets/session-meta',{session_id:id,tags:tags});})).then(function(){setTagInput('');return load(true);}).catch(function(error){setNotice(error.message);}).finally(function(){setBusy('');});
  }
  function batchCandidates(state) {
    if (!session) return; var candidates=displayLinks(session.id).filter(function(link){return link.state==='pending';});setBusy('candidates');var failed=[];
    candidates.reduce(function(promise,link){return promise.then(function(){return jpost('/disk-ops/assets/link',{id:link.id,state:state}).catch(function(error){failed.push(error.message);});});},Promise.resolve()).then(function(){return load(true);}).then(function(){if(failed.length)setNotice(failed.length+' 项未完成：'+failed.join('；'));}).finally(function(){setBusy('');});
  }
  var head = h('div',{className:'dsh-disk-dsh-head'},
    chips([['sessions','会话管理'],['library','跨会话产物库']],view,function(value){setView(value);setPreviewPath('');}),
    h('div',{className:'dsh-disk-dsh-head-actions'}, h('span',{className:'dsh-disk-status'},loading?'正在更新…':data?'已更新 · '+shortDateTime(data.generated_at):'尚未索引'),button('刷新',function(){load(true);},false,loading),button('关联与版本设置',function(){setShowSettings(!showSettings);}))
  );
  var controls = h('div',{className:'dsh-disk-manage-controls'},
    h('input',{type:props.privacy?'password':'search',className:'dsh-disk-search',value:query,placeholder:view==='sessions'?'搜索会话标题、工作区或标签':'搜索文件名、路径或工作区','aria-label':'搜索会话或产物',onChange:function(event){setQuery(event.target.value);}}),
    view==='sessions'?chips([['active','活跃'],['archived','已归档'],['all','全部']],filter,setFilter):chips([['all','全部'],['keep','保留'],['missing','缺失'],['shared','多会话引用'],['图片','图片'],['文档','文档'],['PDF','PDF']],type,setType),
    view==='sessions'?button(favorites?'只看收藏：开':'只看收藏',function(){setFavorites(!favorites);}):button(showIgnored?'显示已忽略：开':'显示已忽略',function(){setShowIgnored(!showIgnored);}));
  var workspaceSessions = workspaces.reduce(function (sum, workspace) { return sum + (workspace.session_count || 0); }, 0);
  var workspaceArtifacts = workspaces.reduce(function (sum, workspace) { return sum + (workspace.artifact_count || 0); }, 0);
  var workspaceList = h('nav',{className:'dsh-disk-card dsh-disk-workspace-nav','aria-label':'工作区筛选'},
    h('div',{className:'dsh-disk-ws-head'},
      h('b',{className:'dsh-disk-ws-head-title'},'工作区筛选'),
      h('span',{className:'dsh-disk-ws-head-count'},workspaces.length + ' 个')),
    h('button',{type:'button',className:'dsh-disk-ws-all'+(!wsId?' on':''),onClick:function(){setWsId('');setChecked({});}},
      h('span',{className:'dsh-disk-ws-all-name'},'全部工作区'),
      h('span',{className:'dsh-disk-ws-all-meta'},workspaceSessions+' 会话 · '+workspaceArtifacts+' 产物')),
    workspaces.map(function (workspace) {
      var title = workspace.title || baseName(workspace.path) || workspace.id || '未命名工作区';
      var recent = workspace.last_session_at ? ' · 最近 ' + shortDateTime(workspace.last_session_at) : '';
      return h('button',{key:workspace.id,type:'button',className:'dsh-disk-ws-row'+(workspace.id===wsId?' on':''),title:workspace.path || title,'aria-pressed':workspace.id===wsId,onClick:function(){setWsId(workspace.id);setChecked({});setPreviewPath('');}},
        h('span',{className:'dsh-disk-ws-row-top'},
          h('i',{className:'dsh-disk-ws-dot','aria-hidden':'true'}),
          h('span',{className:'dsh-disk-ws-name',style:{display:'block',color:'var(--text)'}},p(title))),
        h('span',{className:'dsh-disk-ws-path'},p(truncatePath(workspace.path || '', 38) || '路径不可用')),
        h('span',{className:'dsh-disk-ws-stats'},workspace.session_count+' 会话 · '+workspace.artifact_count+' 产物'+recent),
        workspace.status==='missing-dir'?h('span',{className:'dsh-disk-tag caution'},'目录缺失'):null);
    }),
    h('p',{className:'dsh-disk-detail-note'},'归档只收起会话，不释放磁盘。'));
  var list = h('section',{className:'dsh-disk-card dsh-disk-managed-sessions'},
    h('div',{className:'dsh-disk-card-head'},h('b',{},'会话 · '+sortedSessions.length),button('批量归档',batchArchive,false,busy!==''||!Object.keys(checked).some(function(id){return checked[id];}))),
    h('div',{className:'dsh-disk-session-scroll'},sortedSessions.map(function(item) {
      var relations = displayLinks(item.id); var tags=meta(item).tags||[];
      return h('div',{key:item.id,className:'dsh-disk-managed-session'+(session&&item.id===session.id?' on':'')},
        h('input',{type:'checkbox',checked:!!checked[item.id],'aria-label':'选择 '+p(item.title),onChange:function(){setChecked(toggleInSet(checked,item.id));}}),
        h('button',{type:'button',className:'dsh-disk-session-pick',onClick:function(){setSessionId(item.id);setPreviewPath('');}},
          h('strong',{},p(item.title || '未命名会话')),h('span',{},shortDateTime(item.last_activity_at||item.created_at)+' · '+linkedPathCount(relations,'delivery','confirmed')+' 产物 · '+linkedPathCount(relations,null,'pending')+' 待确认'),
          h('span',{className:'dsh-disk-session-badges'}, item.pinned?h('span',{className:'dsh-disk-tag accent'},'固定'):null,item.running===true?h('span',{className:'dsh-disk-tag caution'},'运行中'):null,item.archived?h('span',{className:'dsh-disk-tag muted'},'归档'):null,meta(item).favorite?h('span',{className:'dsh-disk-tag accent'},'收藏'):null,tags.map(function(tag){return h('span',{key:tag,className:'dsh-disk-tag'},p(tag));}))),
      );
    }),sortedSessions.length?null:h('div',{className:'dsh-disk-empty'},'当前筛选没有会话。')),
    h('div',{className:'dsh-disk-inline-form'},h('input',{type:props.privacy?'password':'text',className:'dsh-disk-search',value:tagInput,placeholder:'标签，以逗号分隔','aria-label':'会话标签',onChange:function(event){setTagInput(event.target.value);}}),button('设置标签',applyTags,false,busy!==''||!tagInput.trim()),button('清除标签',function(){applyTags(true);},false,busy!==''||!session&&!Object.keys(checked).length)));
  var previewNode = previewPath ? h('section',{className:'dsh-disk-preview'},
    h('div',{className:'dsh-disk-card-head'},h('strong',{},p(baseName(previewPath))+(preview&&preview.saved_version?' · 保存版本':'')),button('关闭预览',function(){++previewSequence.current;setPreviewPath('');setPreview(null);})),
    props.privacy?h('div',{className:'dsh-disk-notice'},'隐私模式已隐藏预览内容。'):preview&&preview.loading?h('div',{},'正在读取…'):preview&&preview.error?h('div',{className:'dsh-disk-error'},preview.error):preview&&preview.kind==='image'?h('img',{src:preview.data_url,alt:'产物预览',className:'dsh-disk-preview-image'}):h('pre',{className:'dsh-disk-preview-text'},preview&&(preview.text||preview.message)||'此格式请在系统应用中查看。'),
    preview&&preview.truncated?h('div',{className:'dsh-disk-notice'},'仅显示内容片段。'):null,
    button('在 Finder 显示',function(){reveal(previewPath);}),
    button('保存当前内容版本',function(){action('/disk-ops/assets/version',{path:previewPath,session_id:view==='sessions'&&session?session.id:((links.filter(function(link){return link.path===previewPath&&link.state==='confirmed';})[0]||{}).session_id)},previewPath);},false,busy!==''),
    h('div',{className:'dsh-disk-detail-note'},'普通项目为当前文件引用。现在保存的是当前内容，不能代表过去的交付版本。'),
    versions.filter(function(version){return (version.path||version.original_path)===previewPath;}).map(function(version){return h('div',{key:version.id,className:'dsh-disk-version'},'已保存 · '+shortDateTime(version.saved_at)+' · '+formatBytes(version.bytes||version.size),button('查看保存版本',function(){var request=++previewSequence.current;setPreview({loading:true});jget('/disk-ops/assets/preview?version_id='+encodeURIComponent(version.id)).then(function(value){if(request===previewSequence.current)setPreview(Object.assign({},value.preview||value,{saved_version:true}));}).catch(function(error){if(request===previewSequence.current)setPreview({error:error.message});});}));})
  ) : null;
  function pathRow(item) {
    var artifact=artByPath[item.path]; var currentFlag=(assets.flags||{})[item.path] || artifact && artifact.flag;
    return h('div',{key:item.path,className:'dsh-disk-linked-file'},
      h('button',{type:'button',className:'dsh-disk-file-pick',onClick:function(){showPreview(item.path);}},h('strong',{},p(baseName(item.path))),h('span',{className:'dsh-disk-meta'},p(truncatePath(item.path,70))),artifact?h('span',{},formatBytes(artifact.bytes)+' · '+(artifact.exists===false?'缺失或不可读取':'当前文件')):null),
      item.links.map(function(link){return h('div',{key:link.id,className:'dsh-disk-link-evidence'},h('span',{className:'dsh-disk-tag '+(link.state==='pending'?'caution':'accent')},link.state==='rejected'?'已排除':link.state==='pending'?'待确认':link.relation==='delivery'?'交付过':link.relation==='modified'?'修改过':'已关联'),h('span',{},p(link.reason||link.source||'关联记录')),link.state==='pending'?h('div',{className:'dsh-disk-inline-actions'},button('确认关联',function(){action('/disk-ops/assets/link',{id:link.id,state:'confirmed'},link.id);},false,busy!==''),button('排除',function(){action('/disk-ops/assets/link',{id:link.id,state:'rejected'},link.id);},false,busy!=='')):link.state==='rejected'?button('恢复为待确认',function(){action('/disk-ops/assets/link',{id:link.id,state:'pending'},link.id);},false,busy!==''):null);}),
      h('div',{className:'dsh-disk-inline-actions'},button(currentFlag==='keep'?'取消保留':'标记保留',function(){flag(item.path,currentFlag==='keep'?'clear':'keep');}),button(currentFlag==='ignore'?'取消忽略':'忽略',function(){flag(item.path,currentFlag==='ignore'?'clear':'ignore');}),artifact&&artifact.session_count>1?h('span',{className:'dsh-disk-tag accent'},'多会话引用 '+artifact.session_count):null),
      artifact?h('details',{},h('summary',{},'交付来源 · '+artifact.deliveries.length+' 次'),artifact.deliveries.map(function(delivery,index){return h('button',{key:index,type:'button',className:'dsh-disk-delivery',onClick:function(){openSession(delivery.session_id);}},p(delivery.session_title)+' · '+shortDateTime(delivery.presented_at));})):null);
  }
  var detail = h('section',{className:'dsh-disk-card dsh-disk-session-detail'},
    session?h('div',{},h('h3',{},p(session.title)),h('div',{className:'dsh-disk-meta'},'最近活动 '+shortDateTime(session.last_activity_at||session.created_at)),
      h('div',{className:'dsh-disk-inline-actions'},button('打开会话',function(){openSession(session.id);},true),button(session.archived?'取消归档':'归档',function(){sessionAction(session,session.archived?'unarchive':'archive');},false,busy!==''||session.running===true&&!session.archived),button(session.pinned?'取消固定':'固定',function(){sessionAction(session,session.pinned?'unpin':'pin');},false,busy!==''||session.archived&&!session.pinned),button(meta(session).favorite?'取消收藏':'收藏',function(){sessionMeta(session.id,{favorite:!meta(session).favorite});},false,busy!=='')),
      session.parent_session?button('打开来源会话',function(){openSession(session.parent_session);}):null,
      chips([['delivery','交付产物'],['files','关联文件'],['pending','待确认'],['rejected','已排除']],detailTab,function(value){setDetailTab(value);setPreviewPath('');}),
      button(showIgnored?'显示已忽略：开':'显示已忽略',function(){setShowIgnored(!showIgnored);}),
      h('div',{className:'dsh-disk-inline-form'},h('input',{type:props.privacy?'password':'text',className:'dsh-disk-search',value:manualPath,placeholder:'手动关联：输入文件绝对路径','aria-label':'手动关联文件路径',onChange:function(event){setManualPath(event.target.value);}}),button('关联',function(){action('/disk-ops/assets/link',{session_id:session.id,path:manualPath},'manual').then(function(success){if(success)setManualPath('');});},false,busy!==''||!manualPath.trim())),
      detailTab==='pending'?h('div',{className:'dsh-disk-inline-actions'},button('确认本会话候选',function(){batchCandidates('confirmed');},false,busy!==''||!selectedPaths.length),button('排除本会话候选',function(){batchCandidates('rejected');},false,busy!==''||!selectedPaths.length)):null,
      selectedPaths.map(pathRow),selectedPaths.length?null:h('div',{className:'dsh-disk-empty'},detailTab==='pending'?'没有待确认关联。可在设置中启用工作区发现。':'当前分组没有文件。'),previewNode
    ):h('div',{className:'dsh-disk-empty'},'选择一个会话查看其产物与关联文件。'));
  var tracking = data && data.tracking || {};
  var coverageLabels = {active:'已启用',partial:'部分覆盖',paused:'已暂停',stopped:'已停止',unavailable:'宿主未提供'};
  var trackingNode = h('div',{className:'dsh-disk-notice',role:'status'},'自动关联：'+(coverageLabels[tracking.coverage||tracking.state]||'尚未建立观察')+' · '+(tracking.watched_workspaces||0)+' / '+(tracking.selected_workspaces||0)+' 工作区 · 最近补查 '+shortDateTime(tracking.last_scan_at),tracking.gap?h('div',{},'记录缺口自 '+shortDateTime(tracking.gap.since)+'：'+p(tracking.gap.reason)):null,tracking.error?h('div',{className:'dsh-disk-error'},p(tracking.error)):null,tracking.gap||tracking.error?button('重新补查',function(){action('/disk-ops/assets/discover',{workspace_ids:settings.workspace_ids||[]},'discover');},false,busy!==''||!(settings.workspace_ids||[]).length):null);
  var settingsNode = showSettings?h('section',{className:'dsh-disk-card dsh-disk-settings'},
    h('h3',{},'关联与版本设置'),h('div',{className:'dsh-disk-notice'},'明确交付自动关联；时间匹配仅为候选。普通关联不复制文件。'),
    button(settings.tracking_enabled?'暂停后台发现':'启用后台发现',function(){action('/disk-ops/assets/settings',{tracking_enabled:!settings.tracking_enabled});},false,busy!==''),
    workspaces.filter(function(item){return item.path;}).map(function(item){return h('label',{key:item.id,className:'dsh-disk-workspace-toggle'},h('input',{type:'checkbox',checked:(settings.workspace_ids||[]).indexOf(item.id)!==-1,onChange:function(){var ids=(settings.workspace_ids||[]).slice();var index=ids.indexOf(item.id);if(index===-1)ids.push(item.id);else ids.splice(index,1);action('/disk-ops/assets/settings',{workspace_ids:ids});}}),p(item.title));}),
    h('label',{},'候选补查天数 ',h('input',{type:'number',min:1,max:365,value:historyDays,onChange:function(event){setHistoryDays(event.target.value);}})),
    button('保存补查范围',function(){action('/disk-ops/assets/settings',{history_days:Number(historyDays),extra_roots:extraRootsText.split('\n').map(function(path){return path.trim();}).filter(Boolean)});},false,busy!==''||Number(historyDays)<1||Number(historyDays)>365),
    h('label',{},'额外允许的目录（每行一个绝对路径）',h('textarea',{className:'dsh-disk-search',value:props.privacy?'隐私模式已隐藏额外目录':extraRootsText,readOnly:props.privacy,onChange:function(event){setExtraRootsText(event.target.value);},rows:2})),
    button('补查选定工作区',function(){action('/disk-ops/assets/discover',{workspace_ids:settings.workspace_ids||[]},'discover');},false,busy!==''||!(settings.workspace_ids||[]).length),
    h('div',{className:'dsh-disk-detail-note'},'插件停用或 DSH 退出后停止发现；下次启动可补查，无法重建未记录的完整修改历史。'),
    h('div',{className:'dsh-disk-inline-form'},h('label',{},'单文件 MB ',h('input',{type:'number',min:1,value:budget.file,onChange:function(event){setBudget(Object.assign({},budget,{file:event.target.value}));}})),h('label',{},'合计 MB ',h('input',{type:'number',min:1,value:budget.total,onChange:function(event){setBudget(Object.assign({},budget,{total:event.target.value}));}})),button('保存版本预算',function(){action('/disk-ops/assets/settings',{max_file_bytes:Number(budget.file)*1000000,max_total_bytes:Number(budget.total)*1000000});},false,busy!=='')),
    h('div',{className:'dsh-disk-meta'},'当前预算：单文件 '+formatBytes(settings.max_file_bytes||50000000)+' / 合计 '+formatBytes(settings.max_total_bytes||500000000)+'。超额拒绝保存，不自动删除旧版本。')):null;
  return h('div',{className:'dsh-disk-dsh'},head,notice?h('div',{className:'dsh-disk-notice',role:'status'},props.privacy?'操作状态已更新；隐私模式隐藏详细信息。':notice):null,trackingNode,settingsNode,controls,
    !data&&loading?h('div',{className:'dsh-disk-skeleton'},'正在索引会话与产物…'):h('div',{className:'dsh-disk-management '+(view==='library'?'library':'')},workspaceList,view==='sessions'?list:null,view==='sessions'?detail:h('section',{className:'dsh-disk-card dsh-disk-library'},h('h3',{},'产物库 · '+selectedPaths.length),h('div',{className:'dsh-disk-detail-note'},'当前文件引用，不是历史快照。工作区筛选在左侧。'),previewNode,h('div',{className:'dsh-disk-library-list'},selectedPaths.map(pathRow),selectedPaths.length?null:h('div',{className:'dsh-disk-empty'},'没有匹配的产物。')))));
}

function DiskIcon() {
  return h('svg', { viewBox: '0 0 24 24', width: 16, height: 16, 'aria-hidden': 'true' },
    h('path', {
      d: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3v12c0 1.7-3.6 3-8 3s-8-1.3-8-3V6zm2 0c0 .5 2.4 1.5 6 1.5S18 6.5 18 6 15.6 4.5 12 4.5 6 5.5 6 6zm0 4v4c0 .5 2.4 1.5 6 1.5s6-1 6-1.5v-4c-1.4.7-3.6 1-6 1s-4.6-.3-6-1z',
      fill: 'currentColor',
    }),
  );
}

function apply(ctx) {
  var disposeStyles = ensureStyles();
  if (typeof ctx.effect === 'function') ctx.effect(function () { return disposeStyles; }, 'disk-ops: styles');

  var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined;
  function Panel() { return h(DiskPanel, { uiWorkspace: uiWorkspace }); }

  ctx.slots.inject('settings.section', function () {
    return ctx.slots.register({
      name: 'settings.section',
      id: 'disk-ops',
      order: 90,
      label: function () { return '磁盘空间'; },
      inject: function () { return {}; },
    }, Panel);
  });

  try {
    ctx.slots.inject('sidebar.panellist', function () {
      return ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'disk-ops',
        order: 40,
        label: function () { return '磁盘空间'; },
      }, DiskIcon);
    });
  } catch (error) {
    if (typeof console !== 'undefined') console.warn('disk-ops: panellist unavailable', error);
  }
  try {
    ctx.slots.inject('main', function () {
      return ctx.slots.register({ name: 'main', key: 'disk-ops' }, Panel);
    });
  } catch (error) {
    if (typeof console !== 'undefined') console.warn('disk-ops: main slot unavailable', error);
  }
}

    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});

