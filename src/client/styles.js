export const STYLES = `
.dsh-disk-root {
  --line: var(--dsw-alias-border-l1, rgba(127,127,127,.16));
  --line-2: var(--dsw-alias-border-l2, rgba(127,127,127,.28));
  --surface: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 94%, var(--dsw-alias-label-primary, #111111) 5%);
  --surface-2: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 88%, var(--dsw-alias-label-primary, #111111) 8%);
  --text: var(--dsw-alias-label-primary, inherit);
  --text-2: var(--dsw-alias-label-secondary, inherit);
  --muted: var(--text-2);
  --accent: var(--dsw-alias-brand-primary, #4176e6);
  --accent-ink: var(--dsw-alias-bg-base, #fff);
  --accent-weak: color-mix(in srgb, var(--accent) 12%, transparent);
  --safe: var(--dsw-alias-state-success-primary, #22c55e);
  --warn: var(--dsw-alias-state-warn-primary, #f59e0b);
  --danger: var(--dsw-alias-state-error-primary, #ef4444);
  --safe-weak: color-mix(in srgb, var(--safe) 13%, transparent);
  --warn-weak: color-mix(in srgb, var(--warn) 15%, transparent);
  --danger-weak: color-mix(in srgb, var(--danger) 12%, transparent);
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 4px 2px 24px;
  color: var(--text);
  font-size: 13px;
  line-height: 1.5;
  min-width: 0;
}
.dsh-disk-root button { font-family: inherit; }
.dsh-disk-root button:focus-visible { outline: 2px solid color-mix(in srgb, var(--accent) 60%, transparent); outline-offset: 2px; }

.dsh-disk-top { display: flex; align-items: flex-start; gap: 12px; min-width: 0; }
.dsh-disk-top-copy { min-width: 0; display: flex; flex-direction: column; gap: 7px; }
.dsh-disk-title-row { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.dsh-disk-title { font-size: 18px; font-weight: 680; letter-spacing: -.015em; }
.dsh-disk-meta { font-size: 11.5px; color: var(--text-2); font-variant-numeric: tabular-nums; }
.dsh-disk-tabs { display: flex; gap: 2px; }
.dsh-disk-tab {
  border: none; background: transparent; color: var(--text-2);
  font-size: 11.5px; padding: 4px 9px; border-radius: 6px; cursor: pointer;
}
.dsh-disk-tab:hover { background: var(--surface-2); }
.dsh-disk-tab.on { background: var(--accent-weak); color: var(--accent); font-weight: 650; }
.dsh-disk-top-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }
.dsh-disk-capacity { height: 6px; border-radius: 999px; background: var(--surface-2); overflow: hidden; }
.dsh-disk-capacity-fill { height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent), color-mix(in srgb, var(--accent) 45%, var(--warn))); }

.dsh-disk-soft, .dsh-disk-ghost, .dsh-disk-primary {
  display: inline-flex; align-items: center; justify-content: center;
  border: 1px solid transparent; border-radius: 7px; padding: 6px 12px;
  font-size: 11.5px; font-weight: 600; white-space: nowrap; cursor: pointer;
}
.dsh-disk-soft { background: var(--surface-2); color: var(--text-2); border-color: var(--line); }
.dsh-disk-soft:hover:not(:disabled) { color: var(--text); }
.dsh-disk-ghost { background: transparent; color: var(--text-2); border-color: var(--line); }
.dsh-disk-ghost:hover:not(:disabled) { background: var(--surface-2); color: var(--text); }
.dsh-disk-primary { background: var(--accent); color: var(--accent-ink); }
.dsh-disk-primary:hover:not(:disabled) { filter: brightness(1.06); }
.dsh-disk-soft:disabled, .dsh-disk-ghost:disabled, .dsh-disk-primary:disabled { opacity: .4; cursor: default; }
.dsh-disk-root .small { padding: 3px 8px; font-size: 11px; border-radius: 6px; }
.dsh-disk-root .on { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent); }
.dsh-disk-link {
  border: none; background: transparent; color: var(--accent);
  padding: 0; font-size: 11px; cursor: pointer; text-decoration: none;
}
.dsh-disk-link:hover { text-decoration: underline; text-underline-offset: 2px; }
.dsh-disk-iconbtn {
  border: none; background: transparent; color: var(--muted);
  width: 20px; height: 20px; border-radius: 5px; cursor: pointer; font-size: 12px; line-height: 1;
}
.dsh-disk-iconbtn:hover { background: var(--surface-2); color: var(--text); }
.dsh-disk-iconbtn:disabled { opacity: .25; cursor: default; }

.dsh-disk-hero {
  display: flex; align-items: center; gap: 16px; flex-wrap: wrap;
  padding: 12px 14px; border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--surface);
}
.dsh-disk-hero-copy { min-width: 220px; flex: 1 1 320px; display: flex; flex-direction: column; gap: 1px; }
.dsh-disk-kicker { font-size: 11px; color: var(--text-2); font-weight: 600; letter-spacing: .02em; }
.dsh-disk-hero-num { font-size: 29px; font-weight: 760; letter-spacing: -.03em; font-variant-numeric: tabular-nums; line-height: 1.15; }
.dsh-disk-hero-sub { font-size: 11px; color: var(--text-2); }
.dsh-disk-hero-note { font-size: 11px; color: var(--muted); }
.dsh-disk-hero-actions { display: flex; gap: 7px; margin-left: auto; flex-wrap: wrap; }

.dsh-disk-space { display: flex; flex-direction: column; gap: 10px; }
.dsh-disk-layout { display: grid; grid-template-columns: minmax(0, 1.72fr) minmax(300px, 1fr); gap: 12px; align-items: start; min-width: 0; }
.dsh-disk-left { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.dsh-disk-card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px 11px; min-width: 0; }
.dsh-disk-card-head { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.dsh-disk-card-title { font-size: 13.5px; font-weight: 650; }
.dsh-disk-card-sub { font-size: 11px; color: var(--muted); margin-top: 1px; }
.dsh-disk-map-tools { margin-left: auto; display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; min-width: 0; }
.dsh-disk-map-tools .dsh-disk-status { margin-left: 2px; font-size: 11px; color: var(--muted); white-space: nowrap; }
.dsh-disk-map-wrap { position: relative; margin-top: 7px; }
.dsh-disk-map { display: block; width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: var(--surface-2); overflow: hidden; }
.dsh-disk-cell { cursor: pointer; }
.dsh-disk-cell rect { stroke: color-mix(in srgb, #fff 16%, transparent); stroke-width: 1; transition: opacity .12s ease; }
.dsh-disk-cell:hover rect { opacity: .86; stroke: color-mix(in srgb, #fff 55%, transparent); stroke-width: 2; }
.dsh-disk-cell-name { fill: rgba(255,255,255,.96); font-size: 13px; font-weight: 650; pointer-events: none; }
.dsh-disk-cell-size { fill: rgba(255,255,255,.74); font-size: 11px; pointer-events: none; font-variant-numeric: tabular-nums; }
.dsh-disk-cell-dot { fill: var(--safe); stroke: rgba(0,0,0,.25); stroke-width: 1; }
.dsh-disk-cell.hot rect { stroke: var(--accent); stroke-width: 2.5; }
.dsh-disk-tr.hot { background: color-mix(in srgb, var(--accent) 10%, transparent); box-shadow: inset 3px 0 0 var(--accent); }
.dsh-disk-map-skeleton { width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: linear-gradient(100deg, var(--surface-2) 30%, var(--surface) 50%, var(--surface-2) 70%); background-size: 240% 100%; animation: dsh-disk-shimmer 1.2s ease-in-out infinite; }
@keyframes dsh-disk-shimmer { from { background-position: 140% 0; } to { background-position: -40% 0; } }
.dsh-disk-map-empty { position: absolute; inset: 0; display: grid; place-items: center; }
.dsh-disk-restricted { aspect-ratio: 1000 / 300; min-height: 180px; border: 1px dashed var(--line-2); border-radius: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; padding: 20px; background: var(--surface-2); }
.dsh-disk-restricted-title { font-size: 12px; font-weight: 650; }
.dsh-disk-restricted-sub { font-size: 11px; color: var(--text-2); max-width: 420px; line-height: 1.6; }
.dsh-disk-legend { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; font-size: 11px; color: var(--muted); }
.dsh-disk-legend-item { display: inline-flex; align-items: center; gap: 4px; }
.dsh-disk-swatch.multi { background: linear-gradient(135deg, #4F6F8F 0 25%, #3F7A76 25% 50%, #6B7A43 50% 75%, #966147 75% 100%); }
.dsh-disk-swatch { width: 7px; height: 7px; border-radius: 2px; display: inline-block; }
.dsh-disk-swatch.dot { background: var(--safe); border-radius: 50%; }

.dsh-disk-tabbar { display: flex; gap: 2px; }
.dsh-disk-subtab { border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 3px 7px; border-radius: 5px; cursor: pointer; }
.dsh-disk-subtab:hover { background: var(--surface-2); }
.dsh-disk-subtab.on { background: var(--accent-weak); color: var(--accent); font-weight: 650; }
.dsh-disk-toolbar { margin-left: auto; display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-disk-crumbs { display: flex; align-items: center; gap: 1px; flex-wrap: wrap; min-width: 0; }
.dsh-disk-crumb { border: none; background: transparent; color: var(--text-2); cursor: pointer; padding: 2px 4px; border-radius: 4px; font-size: 11px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-crumb:hover { background: var(--surface-2); }
.dsh-disk-crumb.current { color: var(--text); font-weight: 600; }
.dsh-disk-sep { color: var(--muted); font-size: 11px; }
.dsh-disk-table { margin-top: 6px; max-height: 360px; overflow: auto; }
.dsh-disk-tr { display: grid; grid-template-columns: 18px minmax(0, 1fr) 56px 72px 58px 90px; gap: 6px; align-items: center; padding: 6px 2px; border-bottom: 1px solid var(--line); font-size: 11px; min-width: 0; }
.dsh-disk-tr.head { border-bottom-color: var(--line-2); color: var(--muted); font-size: 11px; padding-top: 2px; }
.dsh-disk-tr:last-child { border-bottom: none; }
.dsh-disk-tr .right { text-align: right; }
.dsh-disk-name { border: none; background: transparent; color: var(--text); padding: 0; text-align: left; font-size: 11.5px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-name:hover { color: var(--accent); }
.dsh-disk-name.dir { font-weight: 600; }
.dsh-disk-type { color: var(--muted); font-size: 11px; }
.dsh-disk-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 11px; }
.dsh-disk-row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 3px; }
.dsh-disk-table-note { margin-top: 5px; font-size: 11px; color: var(--muted); }
.dsh-disk-empty { color: var(--muted); font-size: 11px; padding: 12px 0; }
.dsh-disk-empty.rail { padding: 8px 0; }

.dsh-disk-rail { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dsh-disk-rail-card { display: flex; flex-direction: column; gap: 7px; }
.dsh-disk-rail-head { display: flex; align-items: flex-start; gap: 8px; }
.dsh-disk-rail-head .dsh-disk-ghost { margin-left: auto; }
.dsh-disk-chips { display: flex; gap: 4px; flex-wrap: wrap; }
.dsh-disk-scope { display: flex; gap: 2px; padding: 2px; margin: 1px 0 0; background: var(--surface-2); border: 1px solid var(--line); border-radius: 6px; }
.dsh-disk-scope-btn { flex: 1 1 0; min-width: 0; border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 3px 4px; border-radius: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
.dsh-disk-scope-btn.on { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.dsh-disk-cleanmark { border: none; background: var(--safe-weak); color: var(--safe); font-size: 11px; font-weight: 600; padding: 2px 4px; border-radius: 4px; white-space: nowrap; cursor: pointer; }
.dsh-disk-cleanmark:hover { background: color-mix(in srgb, var(--safe) 24%, transparent); }
.dsh-disk-tr:hover { background: var(--surface-2); }
.dsh-disk-tr.on { background: var(--accent-weak); }
.dsh-disk-tr.on:hover { background: var(--accent-weak); }
.dsh-disk-cell-count { font-size: 11px; font-weight: 600; fill: rgba(255,255,255,.86); pointer-events: none; }
.dsh-disk-chip { border: 1px solid var(--line); background: transparent; color: var(--text-2); border-radius: 999px; padding: 3px 8px; font-size: 11px; cursor: pointer; white-space: nowrap; }
.dsh-disk-chip:hover { background: var(--surface-2); }
.dsh-disk-chip.on { background: var(--accent-weak); border-color: color-mix(in srgb, var(--accent) 35%, var(--line)); color: var(--accent); font-weight: 600; }
.dsh-disk-chip.danger { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 30%, var(--line)); }
.dsh-disk-search { width: 100%; border: 1px solid var(--line); background: var(--surface-2); color: var(--text); border-radius: 6px; padding: 5px 8px; font-size: 11px; outline: none; }
.dsh-disk-search::placeholder { color: var(--muted); }
.dsh-disk-search:focus { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }
.dsh-disk-notice { font-size: 11px; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--line); border-radius: 7px; padding: 6px 8px; line-height: 1.45; }
.dsh-disk-rail-list { display: flex; flex-direction: column; gap: 4px; overflow: auto; max-height: min(46vh, 430px); padding-right: 2px; mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); }
.dsh-disk-group { display: flex; flex-direction: column; gap: 1px; }
.dsh-disk-group-head { display: flex; align-items: baseline; gap: 6px; padding: 5px 2px 1px; font-size: 11px; color: var(--text-2); }
.dsh-disk-group-head span { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; }
.dsh-disk-sug { display: grid; grid-template-columns: 14px 7px minmax(0, 1fr) auto auto 18px; gap: 2px 6px; align-items: center; padding: 5px 4px; border-radius: 6px; cursor: pointer; min-width: 0; }
.dsh-disk-sug:hover { background: var(--surface-2); }
.dsh-disk-sug.on { background: var(--accent-weak); }
.dsh-disk-check { width: 13px; height: 13px; border: 1px solid var(--line-2); border-radius: 4px; font-size: 11px; line-height: 11px; text-align: center; color: var(--accent-ink); padding: 0; background: transparent; cursor: pointer; flex: 0 0 auto; }
.dsh-disk-check.on { background: var(--accent); border-color: var(--accent); }
.dsh-disk-dot { width: 7px; height: 7px; border-radius: 50%; }
.dsh-disk-sug-main { min-width: 0; }
.dsh-disk-sug-name { font-size: 11.5px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-sug-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-sug-size { font-size: 11px; color: var(--text-2); font-variant-numeric: tabular-nums; text-align: right; }
.dsh-disk-tag { display: inline-flex; align-items: center; justify-content: center; font-size: 11px; line-height: 1; padding: 3px 4px; border-radius: 4px; background: var(--surface-2); color: var(--text-2); white-space: nowrap; }
.dsh-disk-tag.safe, .dsh-disk-tag.success { color: var(--safe); background: var(--safe-weak); }
.dsh-disk-tag.probably, .dsh-disk-tag.caution { color: var(--warn); background: var(--warn-weak); }
.dsh-disk-tag.risky, .dsh-disk-tag.irreversible, .dsh-disk-tag.danger { color: var(--danger); background: var(--danger-weak); }
.dsh-disk-tag.accent { color: var(--accent); background: var(--accent-weak); }
.dsh-disk-tag.muted { color: var(--text-2); background: var(--surface-2); }
.dsh-disk-rail-foot { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); padding-top: 7px; margin-top: 1px; }
.dsh-disk-selected { border: 1px solid var(--line); border-radius: 8px; background: var(--surface-2); padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; }
.dsh-disk-selected-head { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--text-2); }
.dsh-disk-selected-head b { font-size: 11px; color: var(--text); font-weight: 650; }
.dsh-disk-selected-head > div { display: flex; align-items: baseline; gap: 6px; }
.dsh-disk-selected-head .dsh-disk-link { margin-left: auto; }
.dsh-disk-selected-kinds { display: flex; flex-wrap: wrap; gap: 3px; }
.dsh-disk-selected-kind { font-size: 11px; color: var(--text-2); border: 1px solid var(--line); border-radius: 999px; padding: 1px 5px; white-space: nowrap; }
.dsh-disk-selected-list { display: flex; flex-direction: column; gap: 1px; max-height: 148px; overflow: auto; }
.dsh-disk-selected-row { display: grid; grid-template-columns: minmax(0, 1fr) 48px 30px 12px; gap: 5px; align-items: center; padding: 4px 0; border-bottom: 1px solid var(--line); font-size: 11px; }
.dsh-disk-selected-row:last-child { border-bottom: 0; }
.dsh-disk-selected-main { min-width: 0; }
.dsh-disk-selected-name { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
.dsh-disk-selected-sub { display: flex; gap: 4px; align-items: baseline; min-width: 0; margin-top: 1px; }
.dsh-disk-selected-type { color: var(--accent); font-size: 11px; white-space: nowrap; }
.dsh-disk-selected-path { color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-selected-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 11px; }
.dsh-disk-tag.manual { color: var(--warn); background: var(--warn-weak); }
.dsh-disk-selection-kinds { color: var(--muted); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-disk-selection-note { color: var(--muted); font-size: 11px; white-space: nowrap; }
.dsh-disk-selection { display: flex; flex-direction: column; gap: 0; font-size: 11px; color: var(--text-2); }
.dsh-disk-selection b { font-size: 11px; color: var(--text); font-variant-numeric: tabular-nums; }
.dsh-disk-rail-foot .dsh-disk-primary { margin-left: auto; }
.dsh-disk-plan { border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--line)); background: var(--accent-weak); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 3px; }
.dsh-disk-plan.manual { border-color: color-mix(in srgb, var(--warn) 38%, var(--line)); background: var(--warn-weak); }
.dsh-disk-plan-title { font-size: 11px; font-weight: 650; }
.dsh-disk-plan-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--text-2); word-break: break-all; }
.dsh-disk-plan-sub { font-size: 11px; color: var(--text-2); }
.dsh-disk-plan-actions { display: flex; gap: 6px; margin-top: 3px; }
.dsh-disk-plan-actions .dsh-disk-primary { flex: 1; }
.dsh-disk-result { font-size: 11px; color: var(--safe); background: var(--safe-weak); border: 1px solid color-mix(in srgb, var(--safe) 25%, var(--line)); border-radius: 7px; padding: 6px 8px; }
.dsh-disk-audit { border: 1px solid var(--line); border-radius: 10px; padding: 8px 9px; background: var(--surface); display: flex; flex-direction: column; gap: 3px; }
.dsh-disk-audit-head { font-size: 11px; font-weight: 650; color: var(--text-2); }
.dsh-disk-audit-empty { font-size: 11px; color: var(--muted); }
.dsh-disk-audit-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--muted); }
.dsh-disk-audit-action { margin-left: auto; white-space: nowrap; }
.dsh-disk-audit-row .dsh-disk-link { flex: 0 0 auto; }
.dsh-disk-audit-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-error { font-size: 11px; color: var(--danger); background: var(--danger-weak); border: 1px solid color-mix(in srgb, var(--danger) 30%, var(--line)); border-radius: 8px; padding: 7px 9px; }
.dsh-disk-foot { font-size: 11px; color: var(--muted); }
.dsh-disk-tip { position: fixed; z-index: 9999; max-width: 330px; padding: 8px 10px; border-radius: 9px; background: color-mix(in srgb, var(--text) 92%, transparent); color: var(--dsw-alias-bg-base, #fff); box-shadow: 0 8px 28px rgba(0,0,0,.25); pointer-events: none; display: flex; flex-direction: column; gap: 2px; }
.dsh-disk-tip-name { font-size: 11px; font-weight: 650; }
.dsh-disk-tip-meta { font-size: 11px; opacity: .72; font-variant-numeric: tabular-nums; }
.dsh-disk-tip-rule { font-size: 11px; color: var(--safe); }
.dsh-disk-tip-path { font-size: 11px; opacity: .55; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
.dsh-disk-tip-hint { font-size: 11px; opacity: .45; margin-top: 1px; }

.dsh-disk-dsh { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dsh-disk-dsh-head { display: flex; align-items: center; gap: 8px; min-height: 24px; }
.dsh-disk-dsh-tabs { display: flex; gap: 2px; }
.dsh-disk-dsh-head-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }
.dsh-disk-summary-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }
.dsh-disk-sum-card { background: var(--surface); border: 1px solid var(--line); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
.dsh-disk-sum-label { font-size: 11px; color: var(--muted); }
.dsh-disk-sum-num { font-size: 21px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.2; }
.dsh-disk-sum-card.warn .dsh-disk-sum-num { color: var(--warn); }
.dsh-disk-sum-sub { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-total-line { font-size: 11px; color: var(--text-2); }
.dsh-disk-total-line b { color: var(--text); font-variant-numeric: tabular-nums; }
.dsh-disk-info-bar { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 7px 9px; border-radius: 7px; background: var(--surface-2); border: 1px solid var(--line); font-size: 11px; color: var(--text-2); }
.dsh-disk-info-bar b { color: var(--text); font-weight: 650; }
.dsh-disk-info-bar .dsh-disk-tag { margin-left: auto; }

.dsh-disk-ws-layout { display: grid; grid-template-columns: 310px minmax(0, 1fr); gap: 10px; align-items: start; min-width: 0; }
.dsh-disk-ws-list { display: flex; flex-direction: column; gap: 1px; padding: 7px; }
.dsh-disk-section-head { display: flex; align-items: baseline; gap: 6px; padding: 1px 3px 5px; font-size: 11px; color: var(--muted); }
.dsh-disk-section-head b { color: var(--text-2); font-size: 11px; }
.dsh-disk-section-head span { margin-left: auto; }
.dsh-disk-ws-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; gap: 6px; align-items: start; width: 100%; text-align: left; border: none; background: transparent; color: var(--text); padding: 6px; border-radius: 7px; cursor: pointer; }
.dsh-disk-ws-row:hover { background: var(--surface-2); }
.dsh-disk-ws-row.on { background: var(--accent-weak); }
.dsh-disk-ws-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 11px; margin-top: 1px; }
.dsh-disk-ws-main { min-width: 0; }
.dsh-disk-ws-name { font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-ws-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-ws-meta { display: flex; gap: 6px; flex-wrap: wrap; font-size: 11px; color: var(--muted); margin-top: 1px; }
.dsh-disk-ws-size { font-size: 11px; color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-disk-detail { display: flex; flex-direction: column; gap: 7px; }
.dsh-disk-detail-head { display: flex; align-items: flex-start; gap: 8px; }
.dsh-disk-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; }
.dsh-disk-detail-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px; }
.dsh-disk-detail-actions { margin-left: auto; display: flex; gap: 5px; }
.dsh-disk-detail-stats { display: flex; gap: 10px; flex-wrap: wrap; font-size: 11px; color: var(--muted); }
.dsh-disk-detail-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }
.dsh-disk-detail-subhead { font-size: 11px; font-weight: 650; color: var(--text-2); margin-top: 2px; }
.dsh-disk-session-list { display: flex; flex-direction: column; gap: 1px; max-height: 320px; overflow: auto; }
.dsh-disk-session-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px; align-items: center; padding: 5px 0; border-bottom: 1px solid var(--line); }
.dsh-disk-session-row:last-child { border-bottom: none; }
.dsh-disk-session-main { min-width: 0; }
.dsh-disk-session-title { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-session-sub { display: flex; gap: 5px; flex-wrap: wrap; font-size: 11px; color: var(--muted); margin-top: 1px; }
.dsh-disk-session-actions { display: flex; gap: 3px; }
.dsh-disk-detail-note { font-size: 11px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; }
.dsh-disk-art-mini { display: flex; justify-content: space-between; gap: 8px; border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 3px 0; cursor: pointer; text-align: left; }
.dsh-disk-art-mini:hover { color: var(--accent); }

.dsh-disk-art-layout { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 10px; align-items: start; min-width: 0; }
.dsh-disk-art-list { padding: 9px 10px; max-height: 660px; overflow: auto; }
.dsh-disk-art-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
.dsh-disk-art-toolbar .dsh-disk-search { flex: 1 1 160px; min-width: 120px; }
.dsh-disk-art-head, .dsh-disk-art-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) 52px 72px 40px 88px; gap: 5px; align-items: center; }
.dsh-disk-art-head { font-size: 11px; color: var(--muted); padding: 3px 0; border-bottom: 1px solid var(--line); }
.dsh-disk-art-head .right { text-align: right; }
.dsh-disk-art-row { border: none; background: transparent; color: var(--text); text-align: left; padding: 6px 0; border-bottom: 1px solid var(--line); cursor: pointer; font-size: 11px; min-width: 0; }
.dsh-disk-art-row:hover { background: var(--surface-2); }
.dsh-disk-art-row.on { background: var(--accent-weak); }
.dsh-disk-art-row:last-child { border-bottom: none; }
.dsh-disk-art-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 11px; }
.dsh-disk-art-main { min-width: 0; }
.dsh-disk-art-name { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-sub { font-size: 11px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; }
.dsh-disk-art-ws { color: var(--text-2); font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-date { color: var(--muted); font-size: 11px; }
.dsh-disk-art-tags { display: flex; gap: 2px; justify-content: flex-end; flex-wrap: wrap; }
.dsh-disk-art-foot { font-size: 11px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; margin-top: 2px; }
.dsh-disk-art-detail { display: flex; flex-direction: column; gap: 6px; position: sticky; top: 8px; }
.dsh-disk-art-detail-kicker { font-size: 11px; color: var(--muted); letter-spacing: .03em; }
.dsh-disk-art-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: var(--muted); background: var(--surface-2); border: 1px solid var(--line); border-radius: 5px; padding: 5px 6px; overflow-wrap: anywhere; line-height: 1.45; }
.dsh-disk-art-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 8px; font-size: 11px; color: var(--muted); }
.dsh-disk-art-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }
.dsh-disk-art-actions { display: flex; flex-direction: column; gap: 4px; }
.dsh-disk-art-actions .dsh-disk-primary, .dsh-disk-art-actions .dsh-disk-soft, .dsh-disk-art-actions .dsh-disk-ghost { width: 100%; }
.dsh-disk-art-warn { font-size: 11px; color: var(--text-2); background: var(--warn-weak); border: 1px solid color-mix(in srgb, var(--warn) 24%, var(--line)); border-radius: 6px; padding: 5px 6px; line-height: 1.45; }
.dsh-disk-delivery { display: flex; justify-content: space-between; gap: 7px; border: none; background: transparent; color: var(--text-2); font-size: 11px; padding: 2px 0; cursor: pointer; text-align: left; }
.dsh-disk-delivery:hover { color: var(--accent); }
.dsh-disk-art-flag-actions { display: flex; gap: 5px; }
.dsh-disk-art-flag-actions .dsh-disk-ghost { flex: 1; }
.dsh-disk-art-note { font-size: 11px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; line-height: 1.45; }
.dsh-disk-skeleton { border: 1px dashed var(--line-2); border-radius: 10px; padding: 22px; text-align: center; color: var(--muted); font-size: 11px; background: var(--surface-2); }
.dsh-disk-private .dsh-disk-pii { filter: blur(4.5px); user-select: none; }


@container disk-panel (max-width: 980px) {
  .dsh-disk-layout, .dsh-disk-ws-layout, .dsh-disk-art-layout { grid-template-columns: minmax(0, 1fr); }
  .dsh-disk-rail-list { max-height: none; }
  .dsh-disk-summary-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-disk-cell rect, .dsh-disk-map-skeleton { transition: none; animation: none; }
}

/* Shared theme roles, readable density and pane-based responsive layouts. */
.dsh-disk-root { container: disk-panel / inline-size; font-size: 13px; gap: 16px; --version: #a78bfa; }
.dsh-disk-root [hidden] { display: none !important; }
.dsh-disk-root button { min-height: 30px; }
.dsh-disk-root button:disabled { cursor: not-allowed; }
.dsh-disk-root .dsh-disk-check { width: 24px; height: 28px; line-height: 25px; }
.dsh-disk-root .dsh-disk-iconbtn { width: 30px; height: 30px; }
.dsh-disk-root input { font: inherit; }
.dsh-disk-root input[type=checkbox] { width: 17px; height: 17px; accent-color: var(--accent); flex: 0 0 auto; }
.dsh-disk-title { font-size: 20px; }
.dsh-disk-tab { font-size: 13px; padding: 6px 12px; }
.dsh-disk-card { padding: 14px; }
.dsh-disk-layout { grid-template-columns: minmax(0, 1.6fr) minmax(330px, 1fr); gap: 16px; }
.dsh-disk-card-title { font-size: 15px; }
.dsh-disk-name,.dsh-disk-sug-name { font-size: 13px; }
.dsh-disk-tr { grid-template-columns: 26px minmax(100px, 1fr) 64px 76px 68px 96px; padding: 8px 2px; }
.dsh-disk-sug { grid-template-columns: 24px 7px minmax(0, 1fr) auto auto 30px; padding: 8px 4px; }
.dsh-disk-rail-foot { position: sticky; bottom: 0; background: var(--surface); z-index: 2; padding: 12px 0 4px; }
.dsh-disk-plan-items { max-height: 420px; overflow: auto; display: flex; flex-direction: column; gap: 8px; }
.dsh-disk-plan-item { border-bottom: 1px solid var(--line); padding: 8px 0; }
.dsh-disk-plan-item label { display: flex; align-items: center; gap: 8px; }
.dsh-disk-ranked { max-height: 380px; overflow: auto; }
.dsh-disk-ranked-row { width: 100%; display: flex; justify-content: space-between; gap: 12px; padding: 10px; background: transparent; border: 0; border-bottom: 1px solid var(--line); color: var(--text); cursor: pointer; }
.dsh-disk-cell:focus-visible { outline: none; }
.dsh-disk-cell:focus-visible rect { stroke: var(--accent); stroke-width: 4px; }
.dsh-disk-management { display: grid; grid-template-columns: minmax(170px,.65fr) minmax(250px,1fr) minmax(330px,1.4fr); gap: 12px; align-items: start; }
.dsh-disk-management.library { grid-template-columns: 210px minmax(0,1fr); }
.dsh-disk-workspace-nav { display: flex; flex-direction: column; gap: 6px; }
.dsh-disk-workspace-nav .dsh-disk-ws-row { display: flex; flex-direction: column; gap: 3px; padding: 10px 8px; }
.dsh-disk-managed-sessions { min-width: 0; }
.dsh-disk-session-scroll { max-height: 65vh; overflow: auto; margin: 10px -4px; }
.dsh-disk-managed-session { display: flex; align-items: flex-start; gap: 8px; padding: 10px 5px; border-bottom: 1px solid var(--line); border-radius: 6px; }
.dsh-disk-managed-session.on { background: var(--accent-weak); box-shadow: inset 3px 0 var(--accent); }
.dsh-disk-session-pick,.dsh-disk-file-pick { display: flex; flex: 1; min-width: 0; flex-direction: column; align-items: flex-start; gap: 5px; background: transparent; border: 0; text-align: left; color: var(--text); cursor: pointer; }
.dsh-disk-session-pick strong,.dsh-disk-file-pick strong { font-size: 13px; overflow-wrap: anywhere; }
.dsh-disk-session-pick > span { color: var(--text-2); font-size: 11px; }
.dsh-disk-session-badges { display: flex; flex-wrap: wrap; gap: 4px; }
.dsh-disk-session-detail h3,.dsh-disk-library h3,.dsh-disk-settings h3 { margin: 0 0 8px; font-size: 16px; overflow-wrap: anywhere; }
.dsh-disk-session-detail > div > .dsh-disk-chips { margin: 14px 0 8px; }
.dsh-disk-inline-actions { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0; }
.dsh-disk-inline-form { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; align-items: center; }
.dsh-disk-inline-form .dsh-disk-search { flex: 1 1 140px; min-width: 0; }
.dsh-disk-linked-file { padding: 12px 0; border-bottom: 1px solid var(--line); }
.dsh-disk-linked-file .dsh-disk-meta { overflow-wrap: anywhere; }
.dsh-disk-link-evidence { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: 11px; color: var(--text-2); margin: 6px 0; }
.dsh-disk-manage-controls { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.dsh-disk-manage-controls > .dsh-disk-search { flex: 1 1 240px; }
.dsh-disk-preview { border: 1px solid var(--line-2); border-radius: 9px; padding: 12px; margin: 12px 0; background: var(--surface-2); }
.dsh-disk-preview .dsh-disk-card-head { justify-content: space-between; }
.dsh-disk-preview-text { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 400px; overflow: auto; font: 12px/1.6 ui-monospace,monospace; }
.dsh-disk-preview-image { display: block; max-width: 100%; max-height: 400px; margin: 12px auto; object-fit: contain; }
.dsh-disk-version { border-left: 3px solid var(--version); padding: 6px 9px; margin: 6px 0; font-size: 11px; }
.dsh-disk-settings { display: flex; flex-direction: column; gap: 10px; }
.dsh-disk-settings input[type=number] { width: 100px; padding: 5px; border: 1px solid var(--line-2); background: var(--surface-2); color: var(--text); border-radius: 5px; }
.dsh-disk-workspace-toggle { display: flex; align-items: center; gap: 8px; }
.dsh-disk-private .dsh-disk-pii { filter: none; }
.dsh-disk-private input[type=search],.dsh-disk-private .dsh-disk-inline-form input { -webkit-text-security: disc; }
@container disk-panel (max-width: 1120px) {
  .dsh-disk-management { grid-template-columns: minmax(240px,1fr) minmax(320px,1.5fr); }
  .dsh-disk-workspace-nav { grid-column: 1 / -1; flex-direction: row; flex-wrap: wrap; }
  .dsh-disk-workspace-nav .dsh-disk-section-head,.dsh-disk-workspace-nav p { width: 100%; }
  .dsh-disk-workspace-nav .dsh-disk-ws-row { width: auto; max-width: 220px; }
}
@container disk-panel (max-width: 800px) {
  .dsh-disk-layout,.dsh-disk-management,.dsh-disk-management.library { grid-template-columns: minmax(0,1fr); }
  .dsh-disk-session-scroll { max-height: 320px; }
  .dsh-disk-tr { grid-template-columns: 26px minmax(80px,1fr) 68px 88px; }
  .dsh-disk-tr > .dsh-disk-type,.dsh-disk-tr > .dsh-disk-cleanmark { display: none; }
  .dsh-disk-table { overflow: auto; }
  .dsh-disk-top,.dsh-disk-dsh-head { flex-wrap: wrap; }
  .dsh-disk-rail-list { max-height: 360px; }
}

/* Slate surfaces + indigo actions. Inspired by the role-based Radix/Geist
   palettes and Linear's quiet navigation hierarchy; no runtime dependencies. */
.dsh-disk-root {
  --canvas: #f5f7fb;
  --surface: #ffffff;
  --surface-2: #f0f4f9;
  --line: #e1e7f0;
  --line-2: #c8d2e1;
  --text: #182338;
  --text-2: #52627a;
  --muted: #5d6e85;
  --accent: #3655cf;
  --accent-ink: #ffffff;
  --accent-weak: #edf1ff;
  --cyan: #16869b;
  --safe: #167249;
  --warn: #9b5b08;
  --danger: #b83248;
  --version: #7450bd;
  --panel-shadow: 0 2px 8px rgba(24,35,56,.025);
  background: radial-gradient(ellipse at 0 0,rgba(83,112,240,.045),transparent 55%),var(--canvas);
  color: var(--text);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 24px;
  gap: 20px;
  font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;
  letter-spacing: -.01em;
}
.dsh-disk-root[data-appearance=dark] {
  color-scheme: dark;
  --canvas: #0c111a;
  --surface: #121b28;
  --surface-2: #192536;
  --line: #253247;
  --line-2: #3b4c65;
  --text: #e9eef8;
  --text-2: #acb9ce;
  --muted: #a1b0c7;
  --accent: #9aafff;
  --accent-weak: #202d50;
  --cyan: #5cd3e5;
  --safe: #6bd9a6;
  --warn: #edc079;
  --danger: #ff9aa9;
  --version: #c4a7ff;
  --panel-shadow: 0 2px 12px rgba(0,0,0,.08);
}
.dsh-disk-top { align-items: center; gap: 16px; }
.dsh-disk-top-copy { gap: 14px; }
.dsh-disk-title-row { align-items: center; gap: 12px; }
.dsh-disk-title { font-size: 21px; font-weight: 700; letter-spacing: -.035em; }
.dsh-disk-brandmark {
  display: inline-flex; align-items: center; justify-content: center;
  width: 36px; height: 36px; border-radius: 10px; color: #fff;
  background: linear-gradient(145deg,#607bf0,#354ec1);
  box-shadow: 0 3px 8px rgba(54,85,207,.15);
}
.dsh-disk-brandmark svg { width: 21px; height: 21px; }
.dsh-disk-meta { font-size: 12px; }
.dsh-disk-tabs { align-self: flex-start; padding: 3px; gap: 3px; border-radius: 9px; background: var(--surface-2); }
.dsh-disk-tab { font-size: 13px; padding: 5px 13px; }
.dsh-disk-tab.on { background: var(--surface); color: var(--accent); box-shadow: 0 1px 4px rgba(0,0,0,.06); }
.dsh-disk-root .on { box-shadow: none; }
.dsh-disk-capacity { height: 4px; background: var(--line); }
.dsh-disk-capacity-fill { background: linear-gradient(90deg,#4e68d9,#2792aa); }
.dsh-disk-root button { min-height: 32px; transition: background .14s ease,border-color .14s ease,color .14s ease; }
.dsh-disk-soft,.dsh-disk-ghost,.dsh-disk-primary { font-size: 12px; font-weight: 550; padding: 6px 11px; border-radius: 7px; }
.dsh-disk-soft { background: var(--surface); border-color: var(--line); color: var(--text-2); }
.dsh-disk-ghost { background: transparent; border-color: var(--line); color: var(--text-2); }
.dsh-disk-primary { background: linear-gradient(180deg,#425fe0,#334bc3); color: #fff; border: 1px solid #3b54cc; box-shadow: 0 1px 3px rgba(37,60,158,.18); }
.dsh-disk-ghost:hover:not(:disabled),.dsh-disk-soft:hover:not(:disabled) { background: var(--surface-2); border-color: var(--line-2); color: var(--text); }
.dsh-disk-root button:focus-visible,.dsh-disk-root input:focus-visible,.dsh-disk-root textarea:focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.dsh-disk-hero { display: grid; grid-template-columns: auto minmax(220px,1fr) auto auto; grid-template-rows: auto auto; align-items: center; gap: 4px 18px; padding: 11px 16px 12px; border-radius: 12px; box-shadow: var(--panel-shadow); background: linear-gradient(110deg,var(--accent-weak),var(--surface) 55%); }
.dsh-disk-kicker { grid-column: 1 / -1; grid-row: 1; font-size: 12px; font-weight: 600; color: var(--accent); letter-spacing: .025em; white-space: nowrap; }
.dsh-disk-hero-copy { grid-column: 1; grid-row: 2; min-width: 0; }
.dsh-disk-hero-num { font-size: 26px; font-weight: 700; letter-spacing: -.05em; line-height: 1.08; }
.dsh-disk-hero-body { grid-column: 2; grid-row: 2; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.dsh-disk-hero-sub,.dsh-disk-hero-note { font-size: 12px; line-height: 1.5; }
.dsh-disk-hero-sub { color: var(--text-2); }
.dsh-disk-hero-note { color: var(--muted); }
.dsh-disk-hero-metrics { grid-column: 3; grid-row: 2; display: flex; gap: 18px; padding-left: 18px; border-left: 1px solid var(--line); }
.dsh-disk-hero-metric { display: flex; flex-direction: column; gap: 4px; color: var(--text-2); font-size: 11px; min-width: 84px; }
.dsh-disk-hero-metric strong { font-size: 17px; line-height: 1.2; font-weight: 600; color: var(--text); letter-spacing: -.035em; font-variant-numeric: tabular-nums; }
.dsh-disk-hero-actions { grid-column: 4; grid-row: 2; margin-left: 0; flex-direction: column; gap: 6px; }
.dsh-disk-layout { gap: 14px; grid-template-columns: minmax(0,1.95fr) minmax(300px,360px); }
.dsh-disk-card { padding: 14px; border-radius: 12px; border-color: var(--line); box-shadow: var(--panel-shadow); background: var(--surface); }
.dsh-disk-card-title { font-size: 14px; letter-spacing: -.025em; }
.dsh-disk-card-sub { font-size: 11px; line-height: 1.55; }
.dsh-disk-map-wrap { margin-top: 10px; }
.dsh-disk-map { border-radius: 9px; aspect-ratio: 1000 / 300; height: auto; }
.dsh-disk-map-skeleton { aspect-ratio: 1000 / 300; height: auto; }
.dsh-disk-map-canvas { position: relative; width: 100%; }
.dsh-disk-map-labels { position: absolute; inset: 0; pointer-events: none; z-index: 1; }
.dsh-disk-map-label { position: absolute; display: flex; flex-direction: column; gap: 1px; padding: 6px 8px; box-sizing: border-box; overflow: hidden; color: rgba(255,255,255,.96); text-shadow: 0 1px 2px rgba(0,0,0,.28); }
.dsh-disk-map-label-name { font-size: 12px; font-weight: 600; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-disk-map-label-size { font-size: 10.5px; line-height: 1.2; opacity: .84; font-variant-numeric: tabular-nums; }
.dsh-disk-map-label-count { margin-top: auto; font-size: 10px; line-height: 1.2; opacity: .9; white-space: nowrap; }
.dsh-disk-table { max-height: min(48vh, 520px); }
.dsh-disk-cell rect { stroke: var(--surface); stroke-width: 3px; }
.dsh-disk-cell-name { font-size: 13px; font-weight: 600; }
.dsh-disk-cell-size { font-size: 10.5px; }
.dsh-disk-cell-count { font-size: 10.5px; }
.dsh-disk-legend { gap: 14px; margin-top: 10px; font-size: 11px; }
.dsh-disk-swatch.multi { background: linear-gradient(135deg,#335d91 0 25%,#246b80 25% 50%,#555e9d 50% 75%,#526a87 75%); }
.dsh-disk-chip { border-color: transparent; font-size: 12px; padding: 4px 9px; border-radius: 7px; }
.dsh-disk-chip.on,.dsh-disk-subtab.on { background: var(--accent-weak); color: var(--accent); }
.dsh-disk-subtab { font-size: 12px; padding: 5px 10px; }
.dsh-disk-search { padding: 9px 11px; border-radius: 8px; border-color: var(--line); background: var(--surface); color: var(--text); font-size: 12px; }
.dsh-disk-search::placeholder { color: var(--muted); opacity: 1; }
.dsh-disk-manage-controls { padding: 4px 0; }
.dsh-disk-notice { background: var(--surface-2); border-color: var(--line); font-size: 12px; padding: 9px 12px; }
.dsh-disk-tag { border-radius: 5px; font-size: 11px; padding: 4px 6px; }
.dsh-disk-cleanmark { font-size: 11px; }
.dsh-disk-sug { gap: 5px 7px; padding: 10px 0; }
.dsh-disk-sug-path { font-size: 11px; }
.dsh-disk-group-head { padding-top: 12px; font-size: 12px; }
.dsh-disk-sug-size,.dsh-disk-size { font-size: 12px; }
.dsh-disk-tr { padding: 7px 0; }
.dsh-disk-tr.head { font-size: 11px; }
.dsh-disk-root .dsh-disk-check { width: 20px; height: 24px; min-height: 24px; border-radius: 5px; line-height: 21px; }
.dsh-disk-rail-foot { padding-top: 14px; }
.dsh-disk-audit { padding: 12px 14px; border-color: var(--line); box-shadow: none; }
.dsh-disk-audit-head { font-size: 12px; }
.dsh-disk-management { grid-template-columns: minmax(170px,.6fr) minmax(270px,1fr) minmax(350px,1.5fr); gap: 14px; }
.dsh-disk-management.library { height: min(58vh, 620px); min-height: 0; align-items: stretch; }
.dsh-disk-library { display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.dsh-disk-library-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; margin: 6px -4px 0; padding: 0 4px; }
.dsh-disk-workspace-nav { max-height: 100%; overflow-y: auto; }
.dsh-disk-workspace-nav { background: var(--surface-2); box-shadow: none; border-color: transparent; padding: 14px 10px; }
.dsh-disk-ws-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; padding: 0 2px 6px; }
.dsh-disk-ws-head-title { font-size: 12px; font-weight: 650; color: var(--text-2); letter-spacing: .02em; }
.dsh-disk-ws-head-count { font-size: 11px; color: var(--muted); }
.dsh-disk-ws-all { display: flex; flex-direction: column; flex: 0 0 auto; align-items: flex-start; gap: 1px; width: 100%; border: 1px solid transparent; background: transparent; color: var(--text); text-align: left; padding: 8px 10px; border-radius: 7px; cursor: pointer; }
.dsh-disk-ws-all-name { font-size: 13px; font-weight: 600; }
.dsh-disk-ws-all-meta { font-size: 10.5px; color: var(--muted); }
.dsh-disk-ws-all.on,.dsh-disk-ws-row.on { background: var(--surface); color: var(--accent); box-shadow: 0 1px 3px rgba(0,0,0,.035); }
.dsh-disk-workspace-nav .dsh-disk-ws-row { display: flex; flex-direction: column; flex: 0 0 auto; align-items: stretch; gap: 2px; min-height: 52px; padding: 9px 10px; }
.dsh-disk-ws-row-top { display: flex; align-items: center; gap: 6px; min-width: 0; }
.dsh-disk-ws-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--accent); flex: 0 0 auto; opacity: .75; }
.dsh-disk-ws-name { display: block; min-height: 16px; font-size: 13px; font-weight: 600; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-ws-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 10.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-ws-stats { font-size: 10.5px; color: var(--text-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-managed-session { padding: 13px 9px; border-bottom-color: var(--line); gap: 10px; }
.dsh-disk-managed-session.on { background: var(--accent-weak); box-shadow: inset 2px 0 var(--accent); }
.dsh-disk-session-pick { gap: 7px; }
.dsh-disk-session-pick strong { font-size: 14px; font-weight: 550; line-height: 1.5; }
.dsh-disk-session-detail h3,.dsh-disk-library h3,.dsh-disk-settings h3 { font-size: 18px; font-weight: 600; letter-spacing: -.03em; margin-bottom: 10px; }
.dsh-disk-session-detail > div > .dsh-disk-inline-actions { margin: 14px 0 18px; }
.dsh-disk-linked-file { padding: 16px 0; }
.dsh-disk-file-pick strong { font-size: 14px; }
.dsh-disk-link-evidence { line-height: 1.65; }
.dsh-disk-linked-file > .dsh-disk-inline-actions .dsh-disk-ghost { border-color: transparent; padding: 3px 7px; min-height: 28px; }
.dsh-disk-linked-file summary { cursor: pointer; color: var(--text-2); font-size: 12px; }
.dsh-disk-preview { background: var(--canvas); border-color: var(--line); padding: 16px; }
.dsh-disk-preview-text { font-size: 12px; line-height: 1.8; }
.dsh-disk-detail-note { line-height: 1.7; font-size: 11px; }
.dsh-disk-result,.dsh-disk-error { font-size: 12px; padding: 11px 13px; line-height: 1.7; }
.dsh-disk-plan { padding: 14px; border-radius: 10px; }
.dsh-disk-plan-title { font-size: 14px; }
.dsh-disk-plan-path { font-size: 11px; line-height: 1.7; }
.dsh-disk-plan-sub { font-size: 12px; line-height: 1.65; }
@container disk-panel (max-width: 1120px) {
  .dsh-disk-management { grid-template-columns: minmax(230px,1fr) minmax(320px,1.5fr); }
  .dsh-disk-workspace-nav { grid-column: 1/-1; }
  .dsh-disk-workspace-all { width: auto; }
  .dsh-disk-hero-metrics { gap: 18px; }
  .dsh-disk-hero { grid-template-columns: auto minmax(0,1fr) auto; grid-template-rows: auto auto auto; }
  .dsh-disk-hero-actions { grid-column: 1 / -1; grid-row: 3; flex-direction: row; }
  .dsh-disk-hero-metrics { padding-left: 0; border-left: 0; }
}
@container disk-panel (max-width: 800px) {
  .dsh-disk-layout,.dsh-disk-management,.dsh-disk-management.library { grid-template-columns: minmax(0,1fr); }
  .dsh-disk-hero { grid-template-columns: minmax(0,1fr); grid-template-rows: auto auto auto auto auto; padding: 14px; gap: 8px; }
  .dsh-disk-management.library { height: auto; }
  .dsh-disk-library { overflow: visible; }
  .dsh-disk-library-list { max-height: 360px; }
  .dsh-disk-workspace-nav { max-height: none; }
  .dsh-disk-kicker { grid-column: 1; grid-row: 1; }
  .dsh-disk-hero-copy { grid-column: 1; grid-row: 2; min-width: 0; }
  .dsh-disk-hero-body { grid-column: 1; grid-row: 3; }
  .dsh-disk-hero-metrics { grid-column: 1; grid-row: 4; border: 0; padding: 0; flex: 1; }
  .dsh-disk-hero-actions { grid-column: 1; grid-row: 5; flex-direction: row; flex-wrap: wrap; }
  .dsh-disk-card { padding: 14px; }
  .dsh-disk-map-tools { justify-content: flex-start; }
  .dsh-disk-card-head { flex-wrap: wrap; }
}
@media (max-width: 600px) { .dsh-disk-root { padding: 14px; border-radius: 12px; } .dsh-disk-title-row { gap: 8px; } .dsh-disk-title-row > .dsh-disk-meta { flex-basis: 100%; } }
@media (prefers-reduced-motion: reduce) { .dsh-disk-root button { transition: none; } }

`;
