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


var STYLES = "\n.dsh-disk-root {\n  --line: var(--dsw-alias-border-l1, rgba(127,127,127,.16));\n  --line-2: var(--dsw-alias-border-l2, rgba(127,127,127,.28));\n  --surface: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 94%, var(--dsw-alias-label-primary, #111111) 5%);\n  --surface-2: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 88%, var(--dsw-alias-label-primary, #111111) 8%);\n  --text: var(--dsw-alias-label-primary, inherit);\n  --text-2: var(--dsw-alias-label-secondary, inherit);\n  --muted: color-mix(in srgb, var(--text-2) 62%, transparent);\n  --accent: var(--dsw-alias-brand-primary, #4176e6);\n  --accent-ink: var(--dsw-alias-bg-base, #fff);\n  --accent-weak: color-mix(in srgb, var(--accent) 12%, transparent);\n  --safe: var(--dsw-alias-state-success-primary, #22c55e);\n  --warn: var(--dsw-alias-state-warn-primary, #f59e0b);\n  --danger: var(--dsw-alias-state-error-primary, #ef4444);\n  --safe-weak: color-mix(in srgb, var(--safe) 13%, transparent);\n  --warn-weak: color-mix(in srgb, var(--warn) 15%, transparent);\n  --danger-weak: color-mix(in srgb, var(--danger) 12%, transparent);\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 4px 2px 24px;\n  color: var(--text);\n  font-size: 13px;\n  line-height: 1.5;\n  min-width: 0;\n}\n.dsh-disk-root button { font-family: inherit; }\n.dsh-disk-root button:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 60%, transparent); outline-offset: 2px; }\n\n.dsh-disk-top { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }\n.dsh-disk-top-copy { min-width: 0; display: flex; flex-direction: column; gap: 7px; }\n.dsh-disk-title-row { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }\n.dsh-disk-title { font-size: 18px; font-weight: 680; letter-spacing: -.015em; }\n.dsh-disk-meta { font-size: 11.5px; color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-tabs { display: flex; gap: 2px; }\n.dsh-disk-tab {\n  border: none; background: transparent; color: var(--text-2);\n  font-size: 11.5px; padding: 4px 9px; border-radius: 6px; cursor: pointer;\n}\n.dsh-disk-tab:hover { background: var(--surface-2); }\n.dsh-disk-tab.on { background: var(--accent-weak); color: var(--accent); font-weight: 650; }\n.dsh-disk-top-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }\n.dsh-disk-capacity { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }\n.dsh-disk-capacity-fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 45%, var(--warn))); }\n\n.dsh-disk-soft, .dsh-disk-ghost, .dsh-disk-primary {\n  display: inline-flex; align-items: center; justify-content: center;\n  border: 1px solid transparent; border-radius: 7px; padding: 6px 12px;\n  font-size: 11.5px; font-weight: 600; white-space: nowrap; cursor: pointer;\n}\n.dsh-disk-soft { background: var(--surface-2); color: var(--text-2); border-color: var(--line); }\n.dsh-disk-soft:hover:not(:disabled) { color: var(--text); }\n.dsh-disk-ghost { background: transparent; color: var(--text-2); border-color: var(--line); }\n.dsh-disk-ghost:hover:not(:disabled) { background: var(--surface-2); color: var(--text); }\n.dsh-disk-primary { background: var(--accent); color: var(--accent-ink); }\n.dsh-disk-primary:hover:not(:disabled) { filter: brightness(1.06); }\n.dsh-disk-soft:disabled, .dsh-disk-ghost:disabled, .dsh-disk-primary:disabled { opacity: .4; cursor: default; }\n.dsh-disk-root .small { padding: 3px 8px; font-size: 10.5px; border-radius: 6px; }\n.dsh-disk-root .on { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent); }\n.dsh-disk-link {\n  border: none; background: transparent; color: var(--accent);\n  padding: 0; font-size: 10px; cursor: pointer; text-decoration: none;\n}\n.dsh-disk-link:hover { text-decoration: underline; text-underline-offset: 2px; }\n.dsh-disk-iconbtn {\n  border: none; background: transparent; color: var(--muted);\n  width: 20px; height: 20px; border-radius: 5px; cursor: pointer; font-size: 12px; line-height: 1;\n}\n.dsh-disk-iconbtn:hover { background: var(--surface-2); color: var(--text); }\n.dsh-disk-iconbtn:disabled { opacity: .25; cursor: default; }\n\n.dsh-disk-hero {\n  display: flex; align-items: center; gap: 16px; flex-wrap: wrap;\n  padding: 12px 14px; border-radius: 12px;\n  border: 1px solid color-mix(in srgb, var(--safe) 24%, var(--line));\n  background: linear-gradient(100deg, color-mix(in srgb, var(--safe) 8%, var(--surface)), var(--surface) 55%);\n}\n.dsh-disk-hero-copy { min-width: 220px; flex: 1 1 320px; display: flex; flex-direction: column; gap: 1px; }\n.dsh-disk-kicker { font-size: 10px; color: var(--text-2); font-weight: 600; letter-spacing: .02em; }\n.dsh-disk-hero-num { font-size: 29px; font-weight: 760; letter-spacing: -.03em; font-variant-numeric: tabular-nums; line-height: 1.15; }\n.dsh-disk-hero-sub { font-size: 10.5px; color: var(--text-2); }\n.dsh-disk-hero-note { font-size: 9.5px; color: var(--muted); }\n.dsh-disk-hero-actions { display: flex; gap: 7px; margin-left: auto; flex-wrap: wrap; }\n\n.dsh-disk-space { display: flex; flex-direction: column; gap: 10px; }\n.dsh-disk-layout { display: grid; grid-template-columns: minmax(0, 1.72fr) minmax(300px, 1fr); gap: 12px; align-items: start; min-width: 0; }\n.dsh-disk-left { min-width: 0; display: flex; flex-direction: column; gap: 10px; }\n.dsh-disk-card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px 11px; min-width: 0; }\n.dsh-disk-card-head { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }\n.dsh-disk-card-title { font-size: 13.5px; font-weight: 650; }\n.dsh-disk-card-sub { font-size: 10.5px; color: var(--muted); margin-top: 1px; }\n.dsh-disk-map-tools { margin-left: auto; display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; min-width: 0; }\n.dsh-disk-map-tools .dsh-disk-status { margin-left: 2px; font-size: 9.5px; color: var(--muted); white-space: nowrap; }\n.dsh-disk-map-wrap { position: relative; margin-top: 7px; }\n.dsh-disk-map { display: block; width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: var(--surface-2); overflow: hidden; }\n.dsh-disk-cell { cursor: pointer; }\n.dsh-disk-cell rect { stroke: color-mix(in srgb, #fff 16%, transparent); stroke-width: 1; transition: opacity .12s ease; }\n.dsh-disk-cell:hover rect { opacity: .86; stroke: color-mix(in srgb, #fff 55%, transparent); stroke-width: 2; }\n.dsh-disk-cell-name { fill: rgba(255,255,255,.96); font-size: 13px; font-weight: 650; pointer-events: none; }\n.dsh-disk-cell-size { fill: rgba(255,255,255,.74); font-size: 10.5px; pointer-events: none; font-variant-numeric: tabular-nums; }\n.dsh-disk-cell-dot { fill: var(--safe); stroke: rgba(0,0,0,.25); stroke-width: 1; }\n.dsh-disk-cell.hot rect { stroke: var(--accent); stroke-width: 2.5; }\n.dsh-disk-tr.hot { background: color-mix(in srgb, var(--accent) 10%, transparent); box-shadow: inset 3px 0 0 var(--accent); }\n.dsh-disk-map-skeleton { width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: linear-gradient(100deg, var(--surface-2) 30%, var(--surface) 50%, var(--surface-2) 70%); background-size: 240% 100%; animation: dsh-disk-shimmer 1.2s ease-in-out infinite; }\n@keyframes dsh-disk-shimmer { from { background-position: 140% 0; } to { background-position: -40% 0; } }\n.dsh-disk-map-empty { position: absolute; inset: 0; display: grid; place-items: center; }\n.dsh-disk-restricted { aspect-ratio: 1000 / 440; min-height: 180px; border: 1px dashed var(--line-2); border-radius: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; padding: 20px; background: var(--surface-2); }\n.dsh-disk-restricted-title { font-size: 12px; font-weight: 650; }\n.dsh-disk-restricted-sub { font-size: 10px; color: var(--text-2); max-width: 420px; line-height: 1.6; }\n.dsh-disk-legend { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; font-size: 8.5px; color: var(--muted); }\n.dsh-disk-legend-item { display: inline-flex; align-items: center; gap: 4px; }\n.dsh-disk-swatch.multi { background: linear-gradient(135deg, #4F6F8F 0 25%, #3F7A76 25% 50%, #6B7A43 50% 75%, #966147 75% 100%); }\n.dsh-disk-swatch { width: 7px; height: 7px; border-radius: 2px; display: inline-block; }\n.dsh-disk-swatch.dot { background: var(--safe); border-radius: 50%; }\n\n.dsh-disk-tabbar { display: flex; gap: 2px; }\n.dsh-disk-subtab { border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 3px 7px; border-radius: 5px; cursor: pointer; }\n.dsh-disk-subtab:hover { background: var(--surface-2); }\n.dsh-disk-subtab.on { background: var(--accent-weak); color: var(--accent); font-weight: 650; }\n.dsh-disk-toolbar { margin-left: auto; display: flex; align-items: center; gap: 6px; min-width: 0; }\n.dsh-disk-crumbs { display: flex; align-items: center; gap: 1px; flex-wrap: wrap; min-width: 0; }\n.dsh-disk-crumb { border: none; background: transparent; color: var(--text-2); cursor: pointer; padding: 2px 4px; border-radius: 4px; font-size: 10px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-crumb:hover { background: var(--surface-2); }\n.dsh-disk-crumb.current { color: var(--text); font-weight: 600; }\n.dsh-disk-sep { color: var(--muted); font-size: 9px; }\n.dsh-disk-table { margin-top: 6px; max-height: 360px; overflow: auto; }\n.dsh-disk-tr { display: grid; grid-template-columns: 18px minmax(0, 1fr) 56px 72px 58px 90px; gap: 6px; align-items: center; padding: 6px 2px; border-bottom: 1px solid var(--line); font-size: 11px; min-width: 0; }\n.dsh-disk-tr.head { border-bottom-color: var(--line-2); color: var(--muted); font-size: 9px; padding-top: 2px; }\n.dsh-disk-tr:last-child { border-bottom: none; }\n.dsh-disk-tr .right { text-align: right; }\n.dsh-disk-name { border: none; background: transparent; color: var(--text); padding: 0; text-align: left; font-size: 11.5px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-name:hover { color: var(--accent); }\n.dsh-disk-name.dir { font-weight: 600; }\n.dsh-disk-type { color: var(--muted); font-size: 9.5px; }\n.dsh-disk-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 10.5px; }\n.dsh-disk-row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 3px; }\n.dsh-disk-table-note { margin-top: 5px; font-size: 9.5px; color: var(--muted); }\n.dsh-disk-empty { color: var(--muted); font-size: 10.5px; padding: 12px 0; }\n.dsh-disk-empty.rail { padding: 8px 0; }\n\n.dsh-disk-rail { display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.dsh-disk-rail-card { display: flex; flex-direction: column; gap: 7px; }\n.dsh-disk-rail-head { display: flex; align-items: flex-start; gap: 8px; }\n.dsh-disk-rail-head .dsh-disk-ghost { margin-left: auto; }\n.dsh-disk-chips { display: flex; gap: 4px; flex-wrap: wrap; }\n.dsh-disk-scope { display: flex; gap: 2px; padding: 2px; margin: 1px 0 0; background: var(--surface-2); border: 1px solid var(--line); border-radius: 6px; }\n.dsh-disk-scope-btn { flex: 1 1 0; min-width: 0; border: none; background: transparent; color: var(--text-2); font-size: 9.5px; padding: 3px 4px; border-radius: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }\n.dsh-disk-scope-btn.on { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.08); }\n.dsh-disk-cleanmark { border: none; background: var(--safe-weak); color: var(--safe); font-size: 8px; font-weight: 600; padding: 2px 4px; border-radius: 4px; white-space: nowrap; cursor: pointer; }\n.dsh-disk-cleanmark:hover { background: color-mix(in srgb, var(--safe) 24%, transparent); }\n.dsh-disk-tr:hover { background: var(--surface-2); }\n.dsh-disk-tr.on { background: var(--accent-weak); }\n.dsh-disk-tr.on:hover { background: var(--accent-weak); }\n.dsh-disk-cell-count { font-size: 10px; font-weight: 600; fill: rgba(255,255,255,.86); pointer-events: none; }\n.dsh-disk-chip { border: 1px solid var(--line); background: transparent; color: var(--text-2); border-radius: 999px; padding: 3px 8px; font-size: 9.5px; cursor: pointer; white-space: nowrap; }\n.dsh-disk-chip:hover { background: var(--surface-2); }\n.dsh-disk-chip.on { background: var(--accent-weak); border-color: color-mix(in srgb, var(--accent) 35%, var(--line)); color: var(--accent); font-weight: 600; }\n.dsh-disk-chip.danger { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 30%, var(--line)); }\n.dsh-disk-search { width: 100%; border: 1px solid var(--line); background: var(--surface-2); color: var(--text); border-radius: 6px; padding: 5px 8px; font-size: 11px; outline: none; }\n.dsh-disk-search::placeholder { color: var(--muted); }\n.dsh-disk-search:focus { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }\n.dsh-disk-notice { font-size: 10.5px; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--line); border-radius: 7px; padding: 6px 8px; line-height: 1.45; }\n.dsh-disk-rail-list { display: flex; flex-direction: column; gap: 4px; overflow: auto; max-height: min(46vh, 430px); padding-right: 2px; mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); }\n.dsh-disk-group { display: flex; flex-direction: column; gap: 1px; }\n.dsh-disk-group-head { display: flex; align-items: baseline; gap: 6px; padding: 5px 2px 1px; font-size: 9.5px; color: var(--text-2); }\n.dsh-disk-group-head span { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; }\n.dsh-disk-sug { display: grid; grid-template-columns: 14px 7px minmax(0, 1fr) auto auto 18px; gap: 2px 6px; align-items: center; padding: 5px 4px; border-radius: 6px; cursor: pointer; min-width: 0; }\n.dsh-disk-sug:hover { background: var(--surface-2); }\n.dsh-disk-sug.on { background: var(--accent-weak); }\n.dsh-disk-check { width: 13px; height: 13px; border: 1px solid var(--line-2); border-radius: 4px; font-size: 9px; line-height: 11px; text-align: center; color: var(--accent-ink); padding: 0; background: transparent; cursor: pointer; flex: 0 0 auto; }\n.dsh-disk-check.on { background: var(--accent); border-color: var(--accent); }\n.dsh-disk-dot { width: 7px; height: 7px; border-radius: 50%; }\n.dsh-disk-sug-main { min-width: 0; }\n.dsh-disk-sug-name { font-size: 11.5px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-sug-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-sug-size { font-size: 10.5px; color: var(--text-2); font-variant-numeric: tabular-nums; text-align: right; }\n.dsh-disk-tag { display: inline-flex; align-items: center; justify-content: center; font-size: 8.5px; line-height: 1; padding: 3px 4px; border-radius: 4px; background: var(--surface-2); color: var(--text-2); white-space: nowrap; }\n.dsh-disk-tag.safe, .dsh-disk-tag.success { color: var(--safe); background: var(--safe-weak); }\n.dsh-disk-tag.probably, .dsh-disk-tag.caution { color: var(--warn); background: var(--warn-weak); }\n.dsh-disk-tag.risky, .dsh-disk-tag.irreversible, .dsh-disk-tag.danger { color: var(--danger); background: var(--danger-weak); }\n.dsh-disk-tag.accent { color: var(--accent); background: var(--accent-weak); }\n.dsh-disk-tag.muted { color: var(--text-2); background: var(--surface-2); }\n.dsh-disk-rail-foot { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); padding-top: 7px; margin-top: 1px; }\n.dsh-disk-selected { border: 1px solid var(--line); border-radius: 8px; background: var(--surface-2); padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; }\n.dsh-disk-selected-head { display: flex; align-items: center; gap: 7px; font-size: 9px; color: var(--text-2); }\n.dsh-disk-selected-head b { font-size: 10.5px; color: var(--text); font-weight: 650; }\n.dsh-disk-selected-head > div { display: flex; align-items: baseline; gap: 6px; }\n.dsh-disk-selected-head .dsh-disk-link { margin-left: auto; }\n.dsh-disk-selected-kinds { display: flex; flex-wrap: wrap; gap: 3px; }\n.dsh-disk-selected-kind { font-size: 8px; color: var(--text-3); border: 1px solid var(--line); border-radius: 999px; padding: 1px 5px; white-space: nowrap; }\n.dsh-disk-selected-list { display: flex; flex-direction: column; gap: 1px; max-height: 148px; overflow: auto; }\n.dsh-disk-selected-row { display: grid; grid-template-columns: minmax(0, 1fr) 48px 30px 12px; gap: 5px; align-items: center; padding: 4px 0; border-bottom: 1px solid var(--line); font-size: 9px; }\n.dsh-disk-selected-row:last-child { border-bottom: 0; }\n.dsh-disk-selected-main { min-width: 0; }\n.dsh-disk-selected-name { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9.5px; }\n.dsh-disk-selected-sub { display: flex; gap: 4px; align-items: baseline; min-width: 0; margin-top: 1px; }\n.dsh-disk-selected-type { color: var(--accent); font-size: 7.5px; white-space: nowrap; }\n.dsh-disk-selected-path { color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 7.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-selected-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 8.5px; }\n.dsh-disk-tag.manual { color: var(--warn); background: var(--warn-weak); }\n.dsh-disk-selection-kinds { color: var(--muted); font-size: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.dsh-disk-selection-note { color: var(--muted); font-size: 8px; white-space: nowrap; }\n.dsh-disk-selection { display: flex; flex-direction: column; gap: 0; font-size: 9.5px; color: var(--text-2); }\n.dsh-disk-selection b { font-size: 11px; color: var(--text); font-variant-numeric: tabular-nums; }\n.dsh-disk-rail-foot .dsh-disk-primary { margin-left: auto; }\n.dsh-disk-plan { border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--line)); background: var(--accent-weak); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 3px; }\n.dsh-disk-plan.manual { border-color: color-mix(in srgb, var(--warn) 38%, var(--line)); background: var(--warn-weak); }\n.dsh-disk-plan-title { font-size: 11px; font-weight: 650; }\n.dsh-disk-plan-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8.5px; color: var(--text-2); word-break: break-all; }\n.dsh-disk-plan-sub { font-size: 9.5px; color: var(--text-2); }\n.dsh-disk-plan-actions { display: flex; gap: 6px; margin-top: 3px; }\n.dsh-disk-plan-actions .dsh-disk-primary { flex: 1; }\n.dsh-disk-result { font-size: 9.5px; color: var(--safe); background: var(--safe-weak); border: 1px solid color-mix(in srgb, var(--safe) 25%, var(--line)); border-radius: 7px; padding: 6px 8px; }\n.dsh-disk-audit { border: 1px solid var(--line); border-radius: 10px; padding: 8px 9px; background: var(--surface); display: flex; flex-direction: column; gap: 3px; }\n.dsh-disk-audit-head { font-size: 10px; font-weight: 650; color: var(--text-2); }\n.dsh-disk-audit-empty { font-size: 9px; color: var(--muted); }\n.dsh-disk-audit-row { display: flex; justify-content: space-between; gap: 8px; font-size: 9px; color: var(--muted); }\n.dsh-disk-audit-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-error { font-size: 10.5px; color: var(--danger); background: var(--danger-weak); border: 1px solid color-mix(in srgb, var(--danger) 30%, var(--line)); border-radius: 8px; padding: 7px 9px; }\n.dsh-disk-foot { font-size: 9.5px; color: var(--muted); }\n.dsh-disk-tip { position: fixed; z-index: 9999; max-width: 330px; padding: 8px 10px; border-radius: 9px; background: color-mix(in srgb, var(--text) 92%, transparent); color: var(--dsw-alias-bg-base, #fff); box-shadow: 0 8px 28px rgba(0,0,0,.25); pointer-events: none; display: flex; flex-direction: column; gap: 2px; }\n.dsh-disk-tip-name { font-size: 11px; font-weight: 650; }\n.dsh-disk-tip-meta { font-size: 9.5px; opacity: .72; font-variant-numeric: tabular-nums; }\n.dsh-disk-tip-rule { font-size: 9px; color: var(--safe); }\n.dsh-disk-tip-path { font-size: 8.5px; opacity: .55; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }\n.dsh-disk-tip-hint { font-size: 8.5px; opacity: .45; margin-top: 1px; }\n\n.dsh-disk-dsh { display: flex; flex-direction: column; gap: 8px; min-width: 0; }\n.dsh-disk-dsh-head { display: flex; align-items: center; gap: 8px; min-height: 24px; }\n.dsh-disk-dsh-tabs { display: flex; gap: 2px; }\n.dsh-disk-dsh-head-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }\n.dsh-disk-summary-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }\n.dsh-disk-sum-card { background: var(--surface); border: 1px solid var(--line); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 0; min-width: 0; }\n.dsh-disk-sum-label { font-size: 9.5px; color: var(--muted); }\n.dsh-disk-sum-num { font-size: 21px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.2; }\n.dsh-disk-sum-card.warn .dsh-disk-sum-num { color: var(--warn); }\n.dsh-disk-sum-sub { font-size: 9px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-total-line { font-size: 9.5px; color: var(--text-2); }\n.dsh-disk-total-line b { color: var(--text); font-variant-numeric: tabular-nums; }\n.dsh-disk-info-bar { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 7px 9px; border-radius: 7px; background: var(--surface-2); border: 1px solid var(--line); font-size: 10px; color: var(--text-2); }\n.dsh-disk-info-bar b { color: var(--text); font-weight: 650; }\n.dsh-disk-info-bar .dsh-disk-tag { margin-left: auto; }\n\n.dsh-disk-ws-layout { display: grid; grid-template-columns: 310px minmax(0, 1fr); gap: 10px; align-items: start; min-width: 0; }\n.dsh-disk-ws-list { display: flex; flex-direction: column; gap: 1px; padding: 7px; }\n.dsh-disk-section-head { display: flex; align-items: baseline; gap: 6px; padding: 1px 3px 5px; font-size: 10px; color: var(--muted); }\n.dsh-disk-section-head b { color: var(--text-2); font-size: 10.5px; }\n.dsh-disk-section-head span { margin-left: auto; }\n.dsh-disk-ws-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; gap: 6px; align-items: start; width: 100%; text-align: left; border: none; background: transparent; color: var(--text); padding: 6px; border-radius: 7px; cursor: pointer; }\n.dsh-disk-ws-row:hover { background: var(--surface-2); }\n.dsh-disk-ws-row.on { background: var(--accent-weak); }\n.dsh-disk-ws-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 8px; margin-top: 1px; }\n.dsh-disk-ws-main { min-width: 0; }\n.dsh-disk-ws-name { font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-ws-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-ws-meta { display: flex; gap: 6px; flex-wrap: wrap; font-size: 8.5px; color: var(--muted); margin-top: 1px; }\n.dsh-disk-ws-size { font-size: 10px; color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }\n.dsh-disk-detail { display: flex; flex-direction: column; gap: 7px; }\n.dsh-disk-detail-head { display: flex; align-items: flex-start; gap: 8px; }\n.dsh-disk-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; }\n.dsh-disk-detail-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px; }\n.dsh-disk-detail-actions { margin-left: auto; display: flex; gap: 5px; }\n.dsh-disk-detail-stats { display: flex; gap: 10px; flex-wrap: wrap; font-size: 9.5px; color: var(--muted); }\n.dsh-disk-detail-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-detail-subhead { font-size: 10px; font-weight: 650; color: var(--text-2); margin-top: 2px; }\n.dsh-disk-session-list { display: flex; flex-direction: column; gap: 1px; max-height: 320px; overflow: auto; }\n.dsh-disk-session-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px; align-items: center; padding: 5px 0; border-bottom: 1px solid var(--line); }\n.dsh-disk-session-row:last-child { border-bottom: none; }\n.dsh-disk-session-main { min-width: 0; }\n.dsh-disk-session-title { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-session-sub { display: flex; gap: 5px; flex-wrap: wrap; font-size: 8.5px; color: var(--muted); margin-top: 1px; }\n.dsh-disk-session-actions { display: flex; gap: 3px; }\n.dsh-disk-detail-note { font-size: 9px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; }\n.dsh-disk-art-mini { display: flex; justify-content: space-between; gap: 8px; border: none; background: transparent; color: var(--text-2); font-size: 9.5px; padding: 3px 0; cursor: pointer; text-align: left; }\n.dsh-disk-art-mini:hover { color: var(--accent); }\n\n.dsh-disk-art-layout { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 10px; align-items: start; min-width: 0; }\n.dsh-disk-art-list { padding: 9px 10px; max-height: 660px; overflow: auto; }\n.dsh-disk-art-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }\n.dsh-disk-art-toolbar .dsh-disk-search { flex: 1 1 160px; min-width: 120px; }\n.dsh-disk-art-head, .dsh-disk-art-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) 52px 72px 40px 88px; gap: 5px; align-items: center; }\n.dsh-disk-art-head { font-size: 8.5px; color: var(--muted); padding: 3px 0; border-bottom: 1px solid var(--line); }\n.dsh-disk-art-head .right { text-align: right; }\n.dsh-disk-art-row { border: none; background: transparent; color: var(--text); text-align: left; padding: 6px 0; border-bottom: 1px solid var(--line); cursor: pointer; font-size: 9.5px; min-width: 0; }\n.dsh-disk-art-row:hover { background: var(--surface-2); }\n.dsh-disk-art-row.on { background: var(--accent-weak); }\n.dsh-disk-art-row:last-child { border-bottom: none; }\n.dsh-disk-art-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 7px; }\n.dsh-disk-art-main { min-width: 0; }\n.dsh-disk-art-name { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-sub { font-size: 8.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-art-ws { color: var(--text-2); font-size: 8.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-date { color: var(--muted); font-size: 8.5px; }\n.dsh-disk-art-tags { display: flex; gap: 2px; justify-content: flex-end; flex-wrap: wrap; }\n.dsh-disk-art-foot { font-size: 9px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; margin-top: 2px; }\n.dsh-disk-art-detail { display: flex; flex-direction: column; gap: 6px; position: sticky; top: 8px; }\n.dsh-disk-art-detail-kicker { font-size: 9px; color: var(--muted); letter-spacing: .03em; }\n.dsh-disk-art-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.dsh-disk-art-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9px; color: var(--muted); background: var(--surface-2); border: 1px solid var(--line); border-radius: 5px; padding: 5px 6px; overflow-wrap: anywhere; line-height: 1.45; }\n.dsh-disk-art-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 8px; font-size: 9.5px; color: var(--muted); }\n.dsh-disk-art-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }\n.dsh-disk-art-actions { display: flex; flex-direction: column; gap: 4px; }\n.dsh-disk-art-actions .dsh-disk-primary, .dsh-disk-art-actions .dsh-disk-soft, .dsh-disk-art-actions .dsh-disk-ghost { width: 100%; }\n.dsh-disk-art-warn { font-size: 9px; color: var(--text-2); background: var(--warn-weak); border: 1px solid color-mix(in srgb, var(--warn) 24%, var(--line)); border-radius: 6px; padding: 5px 6px; line-height: 1.45; }\n.dsh-disk-delivery { display: flex; justify-content: space-between; gap: 7px; border: none; background: transparent; color: var(--text-2); font-size: 9px; padding: 2px 0; cursor: pointer; text-align: left; }\n.dsh-disk-delivery:hover { color: var(--accent); }\n.dsh-disk-art-flag-actions { display: flex; gap: 5px; }\n.dsh-disk-art-flag-actions .dsh-disk-ghost { flex: 1; }\n.dsh-disk-art-note { font-size: 8.5px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; line-height: 1.45; }\n.dsh-disk-skeleton { border: 1px dashed var(--line-2); border-radius: 10px; padding: 22px; text-align: center; color: var(--muted); font-size: 10.5px; background: var(--surface-2); }\n.dsh-disk-private .dsh-disk-pii { filter: blur(4.5px); user-select: none; }\n.dsh-disk-private .dsh-disk-pii:hover { filter: none; }\n\n@media (max-width: 980px) {\n  .dsh-disk-layout, .dsh-disk-ws-layout, .dsh-disk-art-layout { grid-template-columns: minmax(0, 1fr); }\n  .dsh-disk-rail-list { max-height: none; }\n  .dsh-disk-summary-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n@media (prefers-reduced-motion: reduce) {\n  .dsh-disk-cell rect, .dsh-disk-map-skeleton { transition: none; animation: none; }\n}\n";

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
  '#4F6F8F', '#3F7A76', '#6B7A43', '#966147',
  '#6B5B8C', '#4A7D8F', '#7E5A68', '#567A55',
];

function directoryColor(index) {
  return DIRECTORY_COLORS[Math.abs(index) % DIRECTORY_COLORS.length];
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
  var uiWorkspace = props && props.uiWorkspace ? props.uiWorkspace : null;

  React.useEffect(function () {
    var alive = true;
    jget('/disk-ops/status?t=' + Date.now())
      .then(function (data) { if (alive) setStatus(data); })
      .catch(function () {});
    return function () { alive = false; };
  }, []);

  var disk = status && status.disk ? status.disk : null;
  var usedPercent = disk && disk.total > 0 ? (disk.used / disk.total) * 100 : 0;

  return h('div', { className: 'dsh-disk-root' + (privacy ? ' dsh-disk-private' : '') },
    h('div', { className: 'dsh-disk-top' },
      h('div', { className: 'dsh-disk-top-copy' },
        h('div', { className: 'dsh-disk-title-row' },
          h('div', { className: 'dsh-disk-title' }, '磁盘空间'),
          disk !== null ? h('span', { className: 'dsh-disk-meta' },
            formatBytes(disk.used) + ' 已用 · ' + formatBytes(disk.free) + ' 可用 · 共 ' + formatBytes(disk.total)) : null,
        ),
        h('div', { className: 'dsh-disk-tabs' },
          h('button', {
            type: 'button',
            className: 'dsh-disk-tab' + (tab === 'space' ? ' on' : ''),
            onClick: function () { setTab('space'); },
          }, '空间'),
          h('button', {
            type: 'button',
            className: 'dsh-disk-tab' + (tab === 'dsh' ? ' on' : ''),
            onClick: function () { setTab('dsh'); },
          }, 'DSH 数据'),
        ),
      ),
      h('div', { className: 'dsh-disk-top-actions' },
        tab === 'dsh'
          ? h('button', {
              type: 'button',
              className: 'dsh-disk-soft',
              onClick: function () { setPrivacy(!privacy); },
            }, privacy ? '隐私模式：开' : '隐私模式：关')
          : null,
      ),
    ),
    h('div', { className: 'dsh-disk-capacity', title: '已用 ' + pct(disk ? disk.used : 0, disk ? disk.total : 0) },
      h('div', { className: 'dsh-disk-capacity-fill', style: { width: Math.min(100, usedPercent) + '%' } }),
    ),
    tab === 'space'
      ? h(SpaceView, { uiWorkspace: uiWorkspace })
      : h(DshView, { uiWorkspace: uiWorkspace, privacy: privacy }),
  );
}

// ── 空间 ───────────────────────────────────────────────────────────────────

function SpaceView() {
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
  var planState = React.useState(null);
  var plan = planState[0];
  var setPlan = planState[1];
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
  }, []);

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
    jget('/disk-ops/audit?limit=4&t=' + Date.now())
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
      if (event.altKey && (event.key === 'ArrowUp' || event.key === 'Up')) {
        event.preventDefault();
        back();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return function () { window.removeEventListener('keydown', onKeyDown); };
  }, [stack]);

  function refreshAll() {
    setRefreshing(true);
    setPlan(null);
    setResult(null);
    setNotice('');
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

  function onCellClick(entry) {
    if (clickTimer.current !== null) clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(function () { clickTimer.current = null; enter(entry); }, 220);
  }
  function onCellDouble(entry) {
    if (clickTimer.current !== null) { clearTimeout(clickTimer.current); clickTimer.current = null; }
    reveal(entry.path);
  }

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

  function selectedItems() { return Object.keys(selected).map(function (key) { return selected[key]; }); }

  function selectSafe() {
    var next = {};
    scopeList.forEach(function (item) {
      if (item.safety !== 'safe' || item.action !== 'trash' || item.deletable === false || item.size === null) return;
      next[item.path] = { path: item.path, size: item.size, manual: false };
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

  function confirmPlan() {
    if (plan === null) return;
    setBusy('clean');
    jpost('/disk-ops/clean', {
      plan_id: plan.plan_id,
      token: plan.token,
      ids: plan.items.map(function (item) { return item.id; }),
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
  if (report !== null && report.scan_status !== 'restricted') {
    var rects = layoutTreemap(sized.map(function (entry) { return { key: entry.path, value: entry.size }; }),
      { x: 0, y: 0, w: 1000, h: 440 });
    var byPath = {};
    entries.forEach(function (entry) { byPath[entry.path] = entry; });
    treemap = h('svg', {
      className: 'dsh-disk-map',
      viewBox: '0 0 1000 440',
      preserveAspectRatio: 'none',
      role: 'img',
      'aria-label': '磁盘占用树图',
    }, rects.map(function (rect, index) {
      var entry = byPath[rect.key] || { name: rect.key, is_dir: true, size: rect.value, path: rect.key };
      var share = total > 0 ? (entry.size / total) * 100 : 0;
      var rule = ruleByPath[entry.path];
      var color = rule && rule.category && rule.category !== '项目' ? categoryColor(rule.category) : directoryColor(index);
      var underReclaim = reclaimUnder(entry.path);
      var ownsReclaim = underReclaim.count > 0;
      return h('g', {
        key: rect.key,
        className: 'dsh-disk-cell' + (entry.path === highlight || entry.path === located || entry.path === ownerCellPath(highlight) || entry.path === ownerCellPath(located) ? ' hot' : ''),
        onClick: function () { onCellClick(entry); },
        onDoubleClick: function () { onCellDouble(entry); },
        onMouseEnter: function () { setHighlight(entry.path); },
        onMouseMove: function (event) { setTip({ x: event.clientX, y: event.clientY, entry: entry, share: share, rule: rule, reclaim: underReclaim }); },
        onMouseLeave: function () { setTip(null); },
      },
        h('rect', {
          x: rect.x, y: rect.y, width: rect.w, height: rect.h,
          rx: Math.min(7, rect.w / 6, rect.h / 6),
          fill: color,
        }),
        rect.w > 70 && rect.h > 34
          ? h('text', { x: rect.x + 9, y: rect.y + 19, className: 'dsh-disk-cell-name' }, shortName(entry.name, Math.floor(rect.w / 9)))
          : null,
        rect.w > 70 && rect.h > 52
          ? h('text', { x: rect.x + 9, y: rect.y + 36, className: 'dsh-disk-cell-size' }, formatBytes(entry.size))
          : null,
        ownsReclaim && rect.w > 56 && rect.h > 30
          ? h('circle', { cx: rect.x + rect.w - 12, cy: rect.y + 12, r: 3.5, className: 'dsh-disk-cell-dot' })
          : null,
        ownsReclaim && rect.w > 118 && rect.h > 58
          ? h('text', { x: rect.x + 9, y: rect.y + rect.h - 10, className: 'dsh-disk-cell-count' }, underReclaim.count + ' 项可清理')
          : null,
      );
    }));
  }

  var status = pending
    ? '扫描中…'
    : (report === null ? '' : (report.scan_status === 'restricted'
        ? '受 macOS 隐私保护，未展开'
        : (report.scan_status === 'complete' ? '已完整扫描' : '部分结果（权限或预算限制）')) +
      (report.cached === true ? ' · 缓存' : '') +
      (report.generated_at ? ' · ' + new Date(report.generated_at).toLocaleTimeString() : '') +
      (total > 0 ? ' · 本层 ' + formatBytes(total) : ''));

  var hero = h('div', { className: 'dsh-disk-hero' },
    h('div', { className: 'dsh-disk-hero-copy' },
      h('div', { className: 'dsh-disk-kicker' }, '可安全释放 · ' + scopeLabel),
      h('div', { className: 'dsh-disk-hero-num' }, suggestions === null ? '—' : formatBytes(scopeStats.safeSum)),
      h('div', { className: 'dsh-disk-hero-sub' },
        suggestions === null ? '正在匹配清理规则…'
          : scopeStats.safeCount > 0
            ? scopeStats.safeCount + ' 项安全缓存、日志与包管理器；' +
              (scopeStats.cautionCount > 0 ? '另有 ' + scopeStats.cautionCount + ' 项谨慎；' : '') +
              '移入废纸篓，可放回。'
            : (scopeStats.cautionCount > 0
                ? '当前范围只有 ' + scopeStats.cautionCount + ' 项谨慎项；可在右侧逐项勾选。'
                : '当前范围没有命中清理规则的可回收项；可以先看看大文件或手动选择。')),
      h('div', { className: 'dsh-disk-hero-note' },
        (sugScope === 'all' ? '全部建议' : current === null ? '家目录范围' : '当前：' + truncatePath(current, 44)) +
        ' · 不会动 Projects、Documents 与个人文件。'),
    ),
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
  ].concat(['应用缓存', '日志', '开发工具'].map(function (category) {
    return h('span', { className: 'dsh-disk-legend-item', key: category },
      h('i', { className: 'dsh-disk-swatch', style: { background: categoryColor(category) } }), category);
  }));

  var mapName = current === null ? '家目录' : (current.split('/').filter(Boolean).pop() || '家目录');
  var mapCard = h('div', { className: 'dsh-disk-card dsh-disk-map-card' },
    h('div', { className: 'dsh-disk-card-head' },
      h('div', null,
        h('div', { className: 'dsh-disk-card-title', title: current || undefined }, '空间地图 · ' + mapName),
        h('div', { className: 'dsh-disk-card-sub' }, '面积 = 占用 · 颜色 = 类别 / 目录 · 绿点 = 可清理'),
      ),
      h('div', { className: 'dsh-disk-map-tools' },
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
          : treemap,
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
        h('div', { className: 'dsh-disk-plan-title' }, (plan.manual ? '手动删除 ' : '将清理 ') + plan.items.length + ' 项 · ' + formatBytes(plan.total)),
        plan.manual && plan.items[0] ? h('div', { className: 'dsh-disk-plan-path' }, '首个：' + truncatePath(plan.items[0].path, 52) + (plan.items.length > 1 ? ' 等 ' + plan.items.length + ' 项' : '')) : null,
        h('div', { className: 'dsh-disk-plan-sub' },
          plan.manual
            ? (plan.items.length > 1
                ? '包含规则外的手动项；确认后会递归移入废纸篓，可在 Finder 中放回。'
                : '这是规则外的单点删除；移入废纸篓后可在 Finder 中放回。')
            : '移入废纸篓，可在 Finder 中放回；计划 10 分钟内有效。'),
        h('div', { className: 'dsh-disk-plan-actions' },
          h('button', { type: 'button', className: 'dsh-disk-primary', disabled: busy !== '', onClick: confirmPlan },
            busy === 'clean' ? '删除中…' : '确认移入废纸篓'),
          h('button', { type: 'button', className: 'dsh-disk-ghost', onClick: function () { setPlan(null); } }, '取消'),
        ),
      )
    : null;

  var resultCard = result !== null
    ? h('div', { className: 'dsh-disk-result' },
        '已移入废纸篓 ' + (result.trashed ? result.trashed.length : 0) + ' 项 · ' + formatBytes(result.total || 0) +
        (result.skipped && result.skipped.length > 0 ? '，跳过 ' + result.skipped.length + ' 项' : ''),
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
        }, busy === 'plan' ? '生成计划…' : (anyManual ? '生成删除计划' : '生成计划')),
      )
    : null;

  var auditCard = h('div', { className: 'dsh-disk-audit' },
    h('div', { className: 'dsh-disk-audit-head' }, '最近清理'),
    audit.length === 0
      ? h('div', { className: 'dsh-disk-audit-empty' }, '还没有清理记录')
      : audit.slice().reverse().map(function (entry, index) {
          return h('div', { className: 'dsh-disk-audit-row', key: index },
            h('span', { className: 'dsh-disk-audit-path', title: entry.path }, truncatePath(entry.path, 38)),
            h('span', {}, (entry.action === 'trash' ? '已移入废纸篓' : entry.action) + ' · ' + shortDate(entry.ts)),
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

  var tipNode = tip !== null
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
        h('div', { className: 'dsh-disk-tip-hint' }, tip.entry.restricted ? '受 macOS 隐私保护，不可展开' : (tip.entry.is_dir ? '单击下钻 · 双击在 Finder 中显示' : '双击在 Finder 中显示')),
      )
    : null;

  return h('div', { className: 'dsh-disk-space' },
    hero,
    h('div', { className: 'dsh-disk-layout' },
      h('div', { className: 'dsh-disk-left' }, mapCard, tableCard),
      rail,
    ),
    error !== '' ? h('div', { className: 'dsh-disk-error' }, '读取失败：' + error) : null,
    h('div', { className: 'dsh-disk-foot' }, '体积按实际占用块计；父子目录不重复累加；缓存优先、后台刷新。'),
    tipNode,
  );
}

// ── DSH 数据 ───────────────────────────────────────────────────────────────

function DshView(props) {
  var dataState = React.useState(null);
  var data = dataState[0];
  var setData = dataState[1];
  var loadingState = React.useState(true);
  var loading = loadingState[0];
  var setLoading = loadingState[1];
  var errorState = React.useState('');
  var error = errorState[0];
  var setError = errorState[1];
  var noticeState = React.useState('');
  var notice = noticeState[0];
  var setNotice = noticeState[1];
  var busyState = React.useState('');
  var busy = busyState[0];
  var setBusy = busyState[1];
  var subState = React.useState('workspace');
  var sub = subState[0];
  var setSub = subState[1];
  var wsIdState = React.useState('');
  var wsId = wsIdState[0];
  var setWsId = wsIdState[1];
  var artPathState = React.useState('');
  var artPath = artPathState[0];
  var setArtPath = artPathState[1];
  var queryState = React.useState('');
  var query = queryState[0];
  var setQuery = queryState[1];
  var typeState = React.useState('all');
  var typeFilter = typeState[0];
  var setTypeFilter = typeState[1];
  var sensitiveState = React.useState(false);
  var onlySensitive = sensitiveState[0];
  var setOnlySensitive = sensitiveState[1];
  var missingState = React.useState(false);
  var onlyMissing = missingState[0];
  var setOnlyMissing = missingState[1];
  var dupState = React.useState(false);
  var onlyDup = dupState[0];
  var setOnlyDup = dupState[1];

  function loadDsh(refresh) {
    setLoading(true);
    setError('');
    jget('/disk-ops/dsh' + (refresh ? '?refresh=1&t=' : '?t=') + Date.now())
      .then(function (result) {
        if (!result || result.ok === false) {
          setData(result);
          setError((result && result.message) || 'DSH 数据服务不可用');
          setLoading(false);
          return;
        }
        setData(result);
        setLoading(false);
        if (!refresh && result.stale === true) loadDsh(true);
      })
      .catch(function (problem) {
        setError(String(problem.message || problem));
        setLoading(false);
      });
  }

  React.useEffect(function () { loadDsh(false); }, []);

  var workspaces = data && Array.isArray(data.workspaces) ? data.workspaces : [];
  var artifacts = data && Array.isArray(data.artifacts) ? data.artifacts : [];
  var summary = data && data.summary ? data.summary : {};
  var sessions = data && Array.isArray(data.sessions) ? data.sessions : [];

  React.useEffect(function () {
    if (workspaces.length > 0 && !workspaces.some(function (item) { return item.id === wsId; })) setWsId(workspaces[0].id);
  }, [data]);

  var workspace = workspaces.filter(function (item) { return item.id === wsId; })[0] || workspaces[0] || null;
  var filteredArtifacts = artifacts.filter(function (artifact) {
    if (typeFilter !== 'all' && artifact.type !== typeFilter) return false;
    if (onlySensitive && artifact.sensitive !== true) return false;
    if (onlyMissing && artifact.exists === true) return false;
    if (onlyDup && artifact.session_count < 2) return false;
    if (query.trim() === '') return true;
    var haystack = (artifact.name + ' ' + artifact.path + ' ' + (artifact.workspace_title || '')).toLowerCase();
    return haystack.indexOf(query.trim().toLowerCase()) !== -1;
  });
  React.useEffect(function () {
    if (filteredArtifacts.length > 0 && !filteredArtifacts.some(function (item) { return item.path === artPath; })) {
      setArtPath(filteredArtifacts[0].path);
    }
  }, [data, query, typeFilter, onlySensitive, onlyMissing, onlyDup]);
  var artifact = filteredArtifacts.filter(function (item) { return item.path === artPath; })[0] || filteredArtifacts[0] || null;

  function act(action, id) {
    var key = action + ':' + id;
    setBusy(key);
    setNotice('');
    jpost('/disk-ops/dsh/session', { action: action, session_id: id })
      .then(function (result) {
        if (result && result.ok) { setNotice(''); loadDsh(true); }
        else setNotice((result && result.message) || '会话操作失败');
      })
      .catch(function (problem) { setNotice(problem.message || String(problem)); })
      .finally(function () { setBusy(''); });
  }

  function openSession(id) {
    var service = props && props.uiWorkspace ? props.uiWorkspace : null;
    if (service && typeof service.openSession === 'function') service.openSession(id);
    else setNotice('无法打开原会话：DSH 会话导航服务不可用。');
  }

  function reveal(path) {
    jpost('/disk-ops/reveal', { path: path })
      .catch(function (problem) { setNotice('定位失败：' + problem.message); });
  }

  function flag(path, value) {
    setBusy('flag:' + path);
    jpost('/disk-ops/dsh/flag', { path: path, flag: value })
      .then(function (result) {
        if (result && result.ok) loadDsh(true);
        else setNotice((result && result.message) || '标记失败');
      })
      .catch(function (problem) { setNotice(problem.message || String(problem)); })
      .finally(function () { setBusy(''); });
  }

  var summaryCards = [
    { label: '历史会话', num: summary.sessions ? String(summary.sessions.count) : '—', sub: formatBytes(summary.sessions ? summary.sessions.bytes : null) + ' · ' + workspaces.length + ' 个工作区' },
    { label: '唯一产物', num: summary.artifacts ? String(summary.artifacts.count) : '—', sub: (summary.artifacts ? summary.artifacts.deliveries : 0) + ' 次显式交付' },
    { label: '附件', num: formatBytes(summary.attachments ? summary.attachments.bytes : null), sub: '无 list/delete API' },
    { label: '缓存（可清理）', num: formatBytes(summary.cache ? summary.cache.bytes : null), sub: '退出 DSH 后清理', warning: true },
  ];

  var strip = h('div', { className: 'dsh-disk-summary-strip' }, summaryCards.map(function (card) {
    return h('div', { className: 'dsh-disk-sum-card' + (card.warning ? ' warn' : ''), key: card.label },
      h('div', { className: 'dsh-disk-sum-label' }, card.label),
      h('div', { className: 'dsh-disk-sum-num' }, card.num),
      h('div', { className: 'dsh-disk-sum-sub' }, card.sub),
    );
  }));

  var totalLine = h('div', { className: 'dsh-disk-total-line' },
    'DSH 总占用 ', h('b', {}, formatBytes(summary.total_bytes)), ' · 会话 ', formatBytes(summary.sessions ? summary.sessions.bytes : null),
    ' · 附件 ', formatBytes(summary.attachments ? summary.attachments.bytes : null),
    ' · 缓存 ', formatBytes(summary.cache ? summary.cache.bytes : null),
    ' · 插件依赖 ', formatBytes(summary.plugins ? summary.plugins.bytes : null), '（在用，不清理）',
  );

  var infoBar = h('div', { className: 'dsh-disk-info-bar' },
    h('b', {}, '会话没有删除 API。'), '归档只从列表收起，', h('b', {}, '不释放磁盘'), '；' + formatBytes(summary.sessions ? summary.sessions.bytes : null) + ' 日志仍在。',
    h('span', { className: 'dsh-disk-tag muted' }, '只组织 · 不删除'),
  );

  var workspaceRows = workspaces.map(function (item) {
    var selected = workspace && item.id === workspace.id;
    return h('button', {
      key: item.id, type: 'button',
      className: 'dsh-disk-ws-row' + (selected ? ' on' : ''),
      onClick: function () { setWsId(item.id); },
    },
      h('span', { className: 'dsh-disk-ws-ico' }, '▸'),
      h('div', { className: 'dsh-disk-ws-main' },
        h('div', { className: 'dsh-disk-ws-name dsh-disk-pii' }, item.title || baseName(item.path)),
        h('div', { className: 'dsh-disk-ws-path dsh-disk-pii' }, truncatePath(item.path, 44)),
        h('div', { className: 'dsh-disk-ws-meta' },
          h('span', {}, item.session_count + ' 会话'),
          h('span', {}, item.artifact_count + ' 产物'),
          h('span', {}, shortDate(item.last_session_at)),
        ),
      ),
      h('span', { className: 'dsh-disk-ws-size' }, item.bytes === null ? '—' : formatBytes(item.bytes)),
      item.status === 'missing-dir' ? h('span', { className: 'dsh-disk-tag danger' }, '目录缺失') : null,
    );
  });

  var sessionRows = workspace && Array.isArray(workspace.sessions) ? workspace.sessions : [];
  var sessionList = sessionRows.length === 0
    ? h('div', { className: 'dsh-disk-empty' }, '这个工作区没有关联会话。')
    : h('div', { className: 'dsh-disk-session-list' }, sessionRows.map(function (session) {
        var isBusy = busy === 'archive:' + session.id || busy === 'unarchive:' + session.id || busy === 'pin:' + session.id || busy === 'unpin:' + session.id;
        var archiveLabel = session.archived ? '取消归档' : '归档';
        var pinLabel = session.pinned ? '取消固定' : '固定';
        return h('div', { className: 'dsh-disk-session-row', key: session.id },
          h('div', { className: 'dsh-disk-session-main' },
            h('div', { className: 'dsh-disk-session-title dsh-disk-pii' }, session.title || '未命名会话'),
            h('div', { className: 'dsh-disk-session-sub' },
              h('span', {}, shortDateTime(session.created_at)),
              h('span', {}, formatBytes(session.size_bytes)),
              h('span', {}, (session.event_count || 0) + ' 事件'),
              session.live ? h('span', { className: 'dsh-disk-tag caution' }, '运行中') : null,
              session.archived ? h('span', { className: 'dsh-disk-tag muted' }, '已归档') : null,
              session.pinned ? h('span', { className: 'dsh-disk-tag accent' }, '已固定') : null,
            ),
          ),
          h('div', { className: 'dsh-disk-session-actions' },
            h('button', { type: 'button', className: 'dsh-disk-soft small', onClick: function () { openSession(session.id); } }, '打开'),
            h('button', {
              type: 'button', className: 'dsh-disk-ghost small', disabled: isBusy || (session.live && !session.archived),
              onClick: function () { act(session.archived ? 'unarchive' : 'archive', session.id); },
            }, isBusy ? '…' : archiveLabel),
            h('button', {
              type: 'button', className: 'dsh-disk-ghost small', disabled: isBusy || (session.archived && !session.pinned),
              onClick: function () { act(session.pinned ? 'unpin' : 'pin', session.id); },
            }, isBusy ? '…' : pinLabel),
          ),
        );
      }));

  var wsArtifacts = workspace && Array.isArray(workspace.artifacts) ? workspace.artifacts.slice(0, 4) : [];
  var workspaceDetail = workspace === null
    ? h('div', { className: 'dsh-disk-card dsh-disk-empty' }, '选择左侧工作区查看详情。')
    : h('div', { className: 'dsh-disk-card dsh-disk-detail' },
        h('div', { className: 'dsh-disk-detail-head' },
          h('div', null,
            h('div', { className: 'dsh-disk-detail-title dsh-disk-pii' }, workspace.title || baseName(workspace.path)),
            h('div', { className: 'dsh-disk-detail-path dsh-disk-pii' }, workspace.path),
          ),
          h('div', { className: 'dsh-disk-detail-actions' },
            h('button', { type: 'button', className: 'dsh-disk-soft small', disabled: !workspace.path, onClick: function () { reveal(workspace.path); } }, '在 Finder 显示'),
            h('button', { type: 'button', className: 'dsh-disk-ghost small', onClick: function () { setSub('artifacts'); } }, '产物库'),
          ),
        ),
        h('div', { className: 'dsh-disk-detail-stats' },
          h('span', {}, h('b', {}, workspace.bytes === null ? '—' : formatBytes(workspace.bytes)), ' 磁盘'),
          h('span', {}, h('b', {}, String(workspace.session_count)), ' 会话'),
          h('span', {}, h('b', {}, formatBytes(workspace.session_bytes)), ' 会话日志'),
          h('span', {}, h('b', {}, String(workspace.artifact_count)), ' 产物'),
          h('span', {}, h('b', {}, formatBytes(workspace.artifact_bytes)), ' 产物文件'),
          h('span', {}, h('b', {}, shortDate(workspace.last_session_at)), ' 最近会话'),
        ),
        h('div', { className: 'dsh-disk-detail-subhead' }, '会话'),
        sessionList,
        wsArtifacts.length > 0 ? h('div', { className: 'dsh-disk-detail-subhead' }, '最近产物') : null,
        wsArtifacts.map(function (item) {
          return h('button', {
            key: item.path, type: 'button', className: 'dsh-disk-art-mini',
            onClick: function () { setSub('artifacts'); setArtPath(item.path); },
          },
            h('span', { className: 'dsh-disk-pii' }, item.name),
            h('span', {}, item.type + ' · ' + formatBytes(item.bytes)),
          );
        }),
        h('div', { className: 'dsh-disk-detail-note' }, '归档只从列表收起，不释放磁盘；产物是 workspace 文件引用，P0 只读。'),
      );

  var workspaceView = h('div', { className: 'dsh-disk-ws-layout' },
    h('div', { className: 'dsh-disk-ws-list dsh-disk-card' },
      h('div', { className: 'dsh-disk-section-head' }, h('b', {}, '工作区'), h('span', {}, workspaces.length + ' · 按磁盘大小')),
      workspaceRows.length === 0 ? h('div', { className: 'dsh-disk-empty' }, '没有工作区。') : workspaceRows,
    ),
    workspaceDetail,
  );

  var typeCounts = {};
  artifacts.forEach(function (item) { typeCounts[item.type] = (typeCounts[item.type] || 0) + 1; });
  var typeChips = ['all', '文档', '表格', '演示', 'HTML', '图片', '压缩包'].map(function (value) {
    var label = value === 'all' ? '全部' : value;
    var count = value === 'all' ? artifacts.length : (typeCounts[value] || 0);
    return h('button', {
      key: value, type: 'button',
      className: 'dsh-disk-chip' + (typeFilter === value ? ' on' : ''),
      onClick: function () { setTypeFilter(value); },
    }, label + ' ' + count);
  });

  var artifactRows = filteredArtifacts.map(function (item) {
    var selected = artifact && item.path === artifact.path;
    return h('button', {
      key: item.path, type: 'button',
      className: 'dsh-disk-art-row' + (selected ? ' on' : ''),
      onClick: function () { setArtPath(item.path); },
    },
      h('span', { className: 'dsh-disk-art-ico' }, (item.type || '?').slice(0, 1)),
      h('div', { className: 'dsh-disk-art-main' },
        h('div', { className: 'dsh-disk-art-name dsh-disk-pii' }, item.name),
        h('div', { className: 'dsh-disk-art-sub' },
          h('span', { className: 'dsh-disk-pii' }, item.workspace_title || '未归属'),
          h('span', {}, ' · '),
          h('span', { className: 'dsh-disk-pii' }, item.deliveries[0] ? item.deliveries[0].session_title : '会话'),
          h('span', {}, ' · '),
          h('span', {}, shortDate(item.delivered_at)),
        ),
      ),
      h('span', { className: 'dsh-disk-art-size' }, formatBytes(item.bytes)),
      h('span', { className: 'dsh-disk-art-ws dsh-disk-pii' }, item.workspace_title || '—'),
      h('span', { className: 'dsh-disk-art-date' }, shortDate(item.delivered_at)),
      h('span', { className: 'dsh-disk-art-tags' },
        item.sensitive ? h('span', { className: 'dsh-disk-tag danger' }, '敏感') : null,
        item.exists === false ? h('span', { className: 'dsh-disk-tag caution' }, '缺失') : null,
        item.session_count > 1 ? h('span', { className: 'dsh-disk-tag accent' }, '重复 ' + item.session_count) : null,
        item.flag === 'keep' ? h('span', { className: 'dsh-disk-tag success' }, '保留') : null,
        item.flag === 'ignore' ? h('span', { className: 'dsh-disk-tag muted' }, '忽略') : null,
      ),
    );
  });

  var artifactDetail = artifact === null
    ? h('div', { className: 'dsh-disk-card dsh-disk-empty' }, '没有匹配的产物。')
    : h('div', { className: 'dsh-disk-card dsh-disk-art-detail' },
        h('div', { className: 'dsh-disk-art-detail-kicker' }, '产物详情'),
        h('div', { className: 'dsh-disk-art-detail-title dsh-disk-pii' }, artifact.name),
        h('div', { className: 'dsh-disk-art-tags' },
          h('span', { className: 'dsh-disk-tag muted' }, artifact.type),
          artifact.sensitive ? h('span', { className: 'dsh-disk-tag danger' }, '敏感') : null,
          artifact.exists === false ? h('span', { className: 'dsh-disk-tag caution' }, '缺失') : h('span', { className: 'dsh-disk-tag success' }, '存在'),
          artifact.session_count > 1 ? h('span', { className: 'dsh-disk-tag accent' }, '重复 ' + artifact.session_count) : null,
        ),
        h('div', { className: 'dsh-disk-art-path dsh-disk-pii' }, artifact.path),
        h('div', { className: 'dsh-disk-art-stats' },
          h('span', {}, '大小 ', h('b', {}, formatBytes(artifact.bytes))),
          h('span', {}, '交付 ', h('b', {}, artifact.deliveries.length + ' 次')),
          h('span', {}, '工作区 ', h('b', {}, artifact.workspace_title || '—')),
          h('span', {}, '最近 ', h('b', {}, shortDate(artifact.delivered_at))),
        ),
        h('div', { className: 'dsh-disk-art-actions' },
          h('button', { type: 'button', className: 'dsh-disk-primary small', onClick: function () { if (artifact.deliveries[0]) openSession(artifact.deliveries[0].session_id); } }, '打开原会话'),
          h('button', { type: 'button', className: 'dsh-disk-soft small', onClick: function () { reveal(artifact.path); } }, '在 Finder 显示'),
          h('button', { type: 'button', className: 'dsh-disk-ghost small', onClick: function () { if (navigator.clipboard) navigator.clipboard.writeText(artifact.path).then(function () { setNotice('已复制路径'); }).catch(function () {}); } }, '复制路径'),
        ),
        h('div', { className: 'dsh-disk-art-warn' }, '产物是 workspace 文件的引用，不是副本。删除会让会话卡片里的链接失效；P0 只读。'),
        h('div', { className: 'dsh-disk-detail-subhead' }, '出现在 ' + artifact.deliveries.length + ' 次交付'),
        artifact.deliveries.slice(0, 5).map(function (delivery) {
          return h('button', {
            key: delivery.session_id + ':' + delivery.presented_at, type: 'button', className: 'dsh-disk-delivery',
            onClick: function () { openSession(delivery.session_id); },
          },
            h('span', { className: 'dsh-disk-pii' }, delivery.session_title),
            h('span', {}, shortDate(delivery.presented_at)),
          );
        }),
        h('div', { className: 'dsh-disk-art-flag-actions' },
          h('button', {
            type: 'button', className: 'dsh-disk-ghost small' + (artifact.flag === 'keep' ? ' on' : ''),
            onClick: function () { flag(artifact.path, artifact.flag === 'keep' ? 'clear' : 'keep'); },
          }, artifact.flag === 'keep' ? '取消保留' : '标记保留'),
          h('button', {
            type: 'button', className: 'dsh-disk-ghost small' + (artifact.flag === 'ignore' ? ' on' : ''),
            onClick: function () { flag(artifact.path, artifact.flag === 'ignore' ? 'clear' : 'ignore'); },
          }, artifact.flag === 'ignore' ? '取消忽略' : '忽略'),
        ),
        h('div', { className: 'dsh-disk-art-note' }, '删除按钮 P1 才会出现，并且必须显示“会断开会话卡片链接”。P0 不提供任何产物删除。'),
      );

  var artifactsView = h('div', { className: 'dsh-disk-art-layout' },
    h('div', { className: 'dsh-disk-card dsh-disk-art-list' },
      h('div', { className: 'dsh-disk-art-toolbar' },
        h('input', {
          className: 'dsh-disk-search', type: 'search', placeholder: '搜索文件名或路径（不搜消息正文）',
          value: query, onChange: function (event) { setQuery(event.target.value); },
        }),
        h('div', { className: 'dsh-disk-chips' }, typeChips,
          h('button', { type: 'button', className: 'dsh-disk-chip danger' + (onlySensitive ? ' on' : ''), onClick: function () { setOnlySensitive(!onlySensitive); } }, '只看敏感'),
          h('button', { type: 'button', className: 'dsh-disk-chip' + (onlyMissing ? ' on' : ''), onClick: function () { setOnlyMissing(!onlyMissing); } }, '缺失'),
          h('button', { type: 'button', className: 'dsh-disk-chip' + (onlyDup ? ' on' : ''), onClick: function () { setOnlyDup(!onlyDup); } }, '重复'),
        ),
      ),
      h('div', { className: 'dsh-disk-art-head' },
        h('span', {}), h('span', {}, '名称'), h('span', { className: 'right' }, '大小'), h('span', {}, '工作区'), h('span', {}, '日期'), h('span', { className: 'right' }, '标签'),
      ),
      artifactRows.length === 0 ? h('div', { className: 'dsh-disk-empty' }, '没有匹配的产物。') : artifactRows,
      h('div', { className: 'dsh-disk-art-foot' }, '显示 ' + filteredArtifacts.length + ' / ' + artifacts.length + ' 个 · 按最近交付排序'),
    ),
    artifactDetail,
  );

  var headerActions = h('div', { className: 'dsh-disk-dsh-head' },
    h('div', { className: 'dsh-disk-dsh-tabs' },
      h('button', { type: 'button', className: 'dsh-disk-subtab' + (sub === 'workspace' ? ' on' : ''), onClick: function () { setSub('workspace'); } }, '工作区'),
      h('button', { type: 'button', className: 'dsh-disk-subtab' + (sub === 'artifacts' ? ' on' : ''), onClick: function () { setSub('artifacts'); } }, '产物库'),
    ),
    h('div', { className: 'dsh-disk-dsh-head-actions' },
      loading ? h('span', { className: 'dsh-disk-status' }, '索引中…') : h('span', { className: 'dsh-disk-status' }, data && data.cached ? '缓存命中' : '已索引'),
      h('button', { type: 'button', className: 'dsh-disk-ghost small', onClick: function () { loadDsh(true); }, disabled: loading }, '刷新索引'),
    ),
  );

  if (loading && data === null) {
    return h('div', { className: 'dsh-disk-dsh' },
      headerActions,
      h('div', { className: 'dsh-disk-skeleton' }, '正在索引 DSH 会话与产物…'),
    );
  }

  if (error !== '' && (data === null || data.ok === false)) {
    return h('div', { className: 'dsh-disk-dsh' },
      headerActions,
      h('div', { className: 'dsh-disk-error' }, error,
        h('button', { type: 'button', className: 'dsh-disk-link', onClick: function () { loadDsh(true); } }, '重试'),
      ),
    );
  }

  return h('div', { className: 'dsh-disk-dsh' },
    headerActions,
    notice !== '' ? h('div', { className: 'dsh-disk-notice' }, notice) : null,
    data && data.error && data.ok !== false ? h('div', { className: 'dsh-disk-notice' }, data.error) : null,
    strip,
    totalLine,
    infoBar,
    sub === 'workspace' ? workspaceView : artifactsView,
  );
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

