export const STYLES = `
.dsh-disk-root {
  --line: var(--dsw-alias-border-l1, rgba(127,127,127,.16));
  --line-2: var(--dsw-alias-border-l2, rgba(127,127,127,.28));
  --surface: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 94%, var(--dsw-alias-label-primary, #111111) 5%);
  --surface-2: color-mix(in srgb, var(--dsw-alias-bg-base, #ffffff) 88%, var(--dsw-alias-label-primary, #111111) 8%);
  --text: var(--dsw-alias-label-primary, inherit);
  --text-2: var(--dsw-alias-label-secondary, inherit);
  --muted: color-mix(in srgb, var(--text-2) 62%, transparent);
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
.dsh-disk-root .small { padding: 3px 8px; font-size: 10.5px; border-radius: 6px; }
.dsh-disk-root .on { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent); }
.dsh-disk-link {
  border: none; background: transparent; color: var(--accent);
  padding: 0; font-size: 10px; cursor: pointer; text-decoration: none;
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
  border: 1px solid color-mix(in srgb, var(--safe) 24%, var(--line));
  background: linear-gradient(100deg, color-mix(in srgb, var(--safe) 8%, var(--surface)), var(--surface) 55%);
}
.dsh-disk-hero-copy { min-width: 220px; flex: 1 1 320px; display: flex; flex-direction: column; gap: 1px; }
.dsh-disk-kicker { font-size: 10px; color: var(--text-2); font-weight: 600; letter-spacing: .02em; }
.dsh-disk-hero-num { font-size: 29px; font-weight: 760; letter-spacing: -.03em; font-variant-numeric: tabular-nums; line-height: 1.15; }
.dsh-disk-hero-sub { font-size: 10.5px; color: var(--text-2); }
.dsh-disk-hero-note { font-size: 9.5px; color: var(--muted); }
.dsh-disk-hero-actions { display: flex; gap: 7px; margin-left: auto; flex-wrap: wrap; }

.dsh-disk-space { display: flex; flex-direction: column; gap: 10px; }
.dsh-disk-layout { display: grid; grid-template-columns: minmax(0, 1.72fr) minmax(300px, 1fr); gap: 12px; align-items: start; min-width: 0; }
.dsh-disk-left { min-width: 0; display: flex; flex-direction: column; gap: 10px; }
.dsh-disk-card { background: var(--surface); border: 1px solid var(--line); border-radius: 12px; padding: 10px 11px; min-width: 0; }
.dsh-disk-card-head { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.dsh-disk-card-title { font-size: 13.5px; font-weight: 650; }
.dsh-disk-card-sub { font-size: 10.5px; color: var(--muted); margin-top: 1px; }
.dsh-disk-map-tools { margin-left: auto; display: flex; align-items: center; justify-content: flex-end; gap: 6px; flex-wrap: wrap; min-width: 0; }
.dsh-disk-map-tools .dsh-disk-status { margin-left: 2px; font-size: 9.5px; color: var(--muted); white-space: nowrap; }
.dsh-disk-map-wrap { position: relative; margin-top: 7px; }
.dsh-disk-map { display: block; width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: var(--surface-2); overflow: hidden; }
.dsh-disk-cell { cursor: pointer; }
.dsh-disk-cell rect { stroke: color-mix(in srgb, #fff 16%, transparent); stroke-width: 1; transition: opacity .12s ease; }
.dsh-disk-cell:hover rect { opacity: .86; stroke: color-mix(in srgb, #fff 55%, transparent); stroke-width: 2; }
.dsh-disk-cell-name { fill: rgba(255,255,255,.96); font-size: 13px; font-weight: 650; pointer-events: none; }
.dsh-disk-cell-size { fill: rgba(255,255,255,.74); font-size: 10.5px; pointer-events: none; font-variant-numeric: tabular-nums; }
.dsh-disk-cell-dot { fill: var(--safe); stroke: rgba(0,0,0,.25); stroke-width: 1; }
.dsh-disk-cell.hot rect { stroke: var(--accent); stroke-width: 2.5; }
.dsh-disk-tr.hot { background: color-mix(in srgb, var(--accent) 10%, transparent); box-shadow: inset 3px 0 0 var(--accent); }
.dsh-disk-map-skeleton { width: 100%; aspect-ratio: 1000 / 440; border-radius: 10px; background: linear-gradient(100deg, var(--surface-2) 30%, var(--surface) 50%, var(--surface-2) 70%); background-size: 240% 100%; animation: dsh-disk-shimmer 1.2s ease-in-out infinite; }
@keyframes dsh-disk-shimmer { from { background-position: 140% 0; } to { background-position: -40% 0; } }
.dsh-disk-map-empty { position: absolute; inset: 0; display: grid; place-items: center; }
.dsh-disk-restricted { aspect-ratio: 1000 / 440; min-height: 180px; border: 1px dashed var(--line-2); border-radius: 10px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; text-align: center; padding: 20px; background: var(--surface-2); }
.dsh-disk-restricted-title { font-size: 12px; font-weight: 650; }
.dsh-disk-restricted-sub { font-size: 10px; color: var(--text-2); max-width: 420px; line-height: 1.6; }
.dsh-disk-legend { display: flex; gap: 10px; flex-wrap: wrap; margin-top: 6px; font-size: 8.5px; color: var(--muted); }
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
.dsh-disk-crumb { border: none; background: transparent; color: var(--text-2); cursor: pointer; padding: 2px 4px; border-radius: 4px; font-size: 10px; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-crumb:hover { background: var(--surface-2); }
.dsh-disk-crumb.current { color: var(--text); font-weight: 600; }
.dsh-disk-sep { color: var(--muted); font-size: 9px; }
.dsh-disk-table { margin-top: 6px; max-height: 360px; overflow: auto; }
.dsh-disk-tr { display: grid; grid-template-columns: 18px minmax(0, 1fr) 56px 72px 58px 90px; gap: 6px; align-items: center; padding: 6px 2px; border-bottom: 1px solid var(--line); font-size: 11px; min-width: 0; }
.dsh-disk-tr.head { border-bottom-color: var(--line-2); color: var(--muted); font-size: 9px; padding-top: 2px; }
.dsh-disk-tr:last-child { border-bottom: none; }
.dsh-disk-tr .right { text-align: right; }
.dsh-disk-name { border: none; background: transparent; color: var(--text); padding: 0; text-align: left; font-size: 11.5px; cursor: pointer; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-name:hover { color: var(--accent); }
.dsh-disk-name.dir { font-weight: 600; }
.dsh-disk-type { color: var(--muted); font-size: 9.5px; }
.dsh-disk-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 10.5px; }
.dsh-disk-row-actions { display: flex; align-items: center; justify-content: flex-end; gap: 3px; }
.dsh-disk-table-note { margin-top: 5px; font-size: 9.5px; color: var(--muted); }
.dsh-disk-empty { color: var(--muted); font-size: 10.5px; padding: 12px 0; }
.dsh-disk-empty.rail { padding: 8px 0; }

.dsh-disk-rail { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dsh-disk-rail-card { display: flex; flex-direction: column; gap: 7px; }
.dsh-disk-rail-head { display: flex; align-items: flex-start; gap: 8px; }
.dsh-disk-rail-head .dsh-disk-ghost { margin-left: auto; }
.dsh-disk-chips { display: flex; gap: 4px; flex-wrap: wrap; }
.dsh-disk-scope { display: flex; gap: 2px; padding: 2px; margin: 1px 0 0; background: var(--surface-2); border: 1px solid var(--line); border-radius: 6px; }
.dsh-disk-scope-btn { flex: 1 1 0; min-width: 0; border: none; background: transparent; color: var(--text-2); font-size: 9.5px; padding: 3px 4px; border-radius: 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; }
.dsh-disk-scope-btn.on { background: var(--surface); color: var(--text); font-weight: 600; box-shadow: 0 1px 2px rgba(0,0,0,.08); }
.dsh-disk-cleanmark { border: none; background: var(--safe-weak); color: var(--safe); font-size: 8px; font-weight: 600; padding: 2px 4px; border-radius: 4px; white-space: nowrap; cursor: pointer; }
.dsh-disk-cleanmark:hover { background: color-mix(in srgb, var(--safe) 24%, transparent); }
.dsh-disk-tr:hover { background: var(--surface-2); }
.dsh-disk-tr.on { background: var(--accent-weak); }
.dsh-disk-tr.on:hover { background: var(--accent-weak); }
.dsh-disk-cell-count { font-size: 10px; font-weight: 600; fill: rgba(255,255,255,.86); pointer-events: none; }
.dsh-disk-chip { border: 1px solid var(--line); background: transparent; color: var(--text-2); border-radius: 999px; padding: 3px 8px; font-size: 9.5px; cursor: pointer; white-space: nowrap; }
.dsh-disk-chip:hover { background: var(--surface-2); }
.dsh-disk-chip.on { background: var(--accent-weak); border-color: color-mix(in srgb, var(--accent) 35%, var(--line)); color: var(--accent); font-weight: 600; }
.dsh-disk-chip.danger { color: var(--danger); border-color: color-mix(in srgb, var(--danger) 30%, var(--line)); }
.dsh-disk-search { width: 100%; border: 1px solid var(--line); background: var(--surface-2); color: var(--text); border-radius: 6px; padding: 5px 8px; font-size: 11px; outline: none; }
.dsh-disk-search::placeholder { color: var(--muted); }
.dsh-disk-search:focus { border-color: color-mix(in srgb, var(--accent) 55%, var(--line)); }
.dsh-disk-notice { font-size: 10.5px; color: var(--text-2); background: var(--surface-2); border: 1px solid var(--line); border-radius: 7px; padding: 6px 8px; line-height: 1.45; }
.dsh-disk-rail-list { display: flex; flex-direction: column; gap: 4px; overflow: auto; max-height: min(46vh, 430px); padding-right: 2px; mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 10px), transparent 100%); }
.dsh-disk-group { display: flex; flex-direction: column; gap: 1px; }
.dsh-disk-group-head { display: flex; align-items: baseline; gap: 6px; padding: 5px 2px 1px; font-size: 9.5px; color: var(--text-2); }
.dsh-disk-group-head span { margin-left: auto; color: var(--muted); font-variant-numeric: tabular-nums; }
.dsh-disk-sug { display: grid; grid-template-columns: 14px 7px minmax(0, 1fr) auto auto 18px; gap: 2px 6px; align-items: center; padding: 5px 4px; border-radius: 6px; cursor: pointer; min-width: 0; }
.dsh-disk-sug:hover { background: var(--surface-2); }
.dsh-disk-sug.on { background: var(--accent-weak); }
.dsh-disk-check { width: 13px; height: 13px; border: 1px solid var(--line-2); border-radius: 4px; font-size: 9px; line-height: 11px; text-align: center; color: var(--accent-ink); padding: 0; background: transparent; cursor: pointer; flex: 0 0 auto; }
.dsh-disk-check.on { background: var(--accent); border-color: var(--accent); }
.dsh-disk-dot { width: 7px; height: 7px; border-radius: 50%; }
.dsh-disk-sug-main { min-width: 0; }
.dsh-disk-sug-name { font-size: 11.5px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-sug-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-sug-size { font-size: 10.5px; color: var(--text-2); font-variant-numeric: tabular-nums; text-align: right; }
.dsh-disk-tag { display: inline-flex; align-items: center; justify-content: center; font-size: 8.5px; line-height: 1; padding: 3px 4px; border-radius: 4px; background: var(--surface-2); color: var(--text-2); white-space: nowrap; }
.dsh-disk-tag.safe, .dsh-disk-tag.success { color: var(--safe); background: var(--safe-weak); }
.dsh-disk-tag.probably, .dsh-disk-tag.caution { color: var(--warn); background: var(--warn-weak); }
.dsh-disk-tag.risky, .dsh-disk-tag.irreversible, .dsh-disk-tag.danger { color: var(--danger); background: var(--danger-weak); }
.dsh-disk-tag.accent { color: var(--accent); background: var(--accent-weak); }
.dsh-disk-tag.muted { color: var(--text-2); background: var(--surface-2); }
.dsh-disk-rail-foot { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--line); padding-top: 7px; margin-top: 1px; }
.dsh-disk-selected { border: 1px solid var(--line); border-radius: 8px; background: var(--surface-2); padding: 7px 8px; display: flex; flex-direction: column; gap: 5px; }
.dsh-disk-selected-head { display: flex; align-items: center; gap: 7px; font-size: 9px; color: var(--text-2); }
.dsh-disk-selected-head b { font-size: 10.5px; color: var(--text); font-weight: 650; }
.dsh-disk-selected-head > div { display: flex; align-items: baseline; gap: 6px; }
.dsh-disk-selected-head .dsh-disk-link { margin-left: auto; }
.dsh-disk-selected-kinds { display: flex; flex-wrap: wrap; gap: 3px; }
.dsh-disk-selected-kind { font-size: 8px; color: var(--text-3); border: 1px solid var(--line); border-radius: 999px; padding: 1px 5px; white-space: nowrap; }
.dsh-disk-selected-list { display: flex; flex-direction: column; gap: 1px; max-height: 148px; overflow: auto; }
.dsh-disk-selected-row { display: grid; grid-template-columns: minmax(0, 1fr) 48px 30px 12px; gap: 5px; align-items: center; padding: 4px 0; border-bottom: 1px solid var(--line); font-size: 9px; }
.dsh-disk-selected-row:last-child { border-bottom: 0; }
.dsh-disk-selected-main { min-width: 0; }
.dsh-disk-selected-name { color: var(--text); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9.5px; }
.dsh-disk-selected-sub { display: flex; gap: 4px; align-items: baseline; min-width: 0; margin-top: 1px; }
.dsh-disk-selected-type { color: var(--accent); font-size: 7.5px; white-space: nowrap; }
.dsh-disk-selected-path { color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 7.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-selected-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; font-size: 8.5px; }
.dsh-disk-tag.manual { color: var(--warn); background: var(--warn-weak); }
.dsh-disk-selection-kinds { color: var(--muted); font-size: 8px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dsh-disk-selection-note { color: var(--muted); font-size: 8px; white-space: nowrap; }
.dsh-disk-selection { display: flex; flex-direction: column; gap: 0; font-size: 9.5px; color: var(--text-2); }
.dsh-disk-selection b { font-size: 11px; color: var(--text); font-variant-numeric: tabular-nums; }
.dsh-disk-rail-foot .dsh-disk-primary { margin-left: auto; }
.dsh-disk-plan { border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--line)); background: var(--accent-weak); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 3px; }
.dsh-disk-plan.manual { border-color: color-mix(in srgb, var(--warn) 38%, var(--line)); background: var(--warn-weak); }
.dsh-disk-plan-title { font-size: 11px; font-weight: 650; }
.dsh-disk-plan-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8.5px; color: var(--text-2); word-break: break-all; }
.dsh-disk-plan-sub { font-size: 9.5px; color: var(--text-2); }
.dsh-disk-plan-actions { display: flex; gap: 6px; margin-top: 3px; }
.dsh-disk-plan-actions .dsh-disk-primary { flex: 1; }
.dsh-disk-result { font-size: 9.5px; color: var(--safe); background: var(--safe-weak); border: 1px solid color-mix(in srgb, var(--safe) 25%, var(--line)); border-radius: 7px; padding: 6px 8px; }
.dsh-disk-audit { border: 1px solid var(--line); border-radius: 10px; padding: 8px 9px; background: var(--surface); display: flex; flex-direction: column; gap: 3px; }
.dsh-disk-audit-head { font-size: 10px; font-weight: 650; color: var(--text-2); }
.dsh-disk-audit-empty { font-size: 9px; color: var(--muted); }
.dsh-disk-audit-row { display: flex; justify-content: space-between; gap: 8px; font-size: 9px; color: var(--muted); }
.dsh-disk-audit-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-error { font-size: 10.5px; color: var(--danger); background: var(--danger-weak); border: 1px solid color-mix(in srgb, var(--danger) 30%, var(--line)); border-radius: 8px; padding: 7px 9px; }
.dsh-disk-foot { font-size: 9.5px; color: var(--muted); }
.dsh-disk-tip { position: fixed; z-index: 9999; max-width: 330px; padding: 8px 10px; border-radius: 9px; background: color-mix(in srgb, var(--text) 92%, transparent); color: var(--dsw-alias-bg-base, #fff); box-shadow: 0 8px 28px rgba(0,0,0,.25); pointer-events: none; display: flex; flex-direction: column; gap: 2px; }
.dsh-disk-tip-name { font-size: 11px; font-weight: 650; }
.dsh-disk-tip-meta { font-size: 9.5px; opacity: .72; font-variant-numeric: tabular-nums; }
.dsh-disk-tip-rule { font-size: 9px; color: var(--safe); }
.dsh-disk-tip-path { font-size: 8.5px; opacity: .55; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
.dsh-disk-tip-hint { font-size: 8.5px; opacity: .45; margin-top: 1px; }

.dsh-disk-dsh { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.dsh-disk-dsh-head { display: flex; align-items: center; gap: 8px; min-height: 24px; }
.dsh-disk-dsh-tabs { display: flex; gap: 2px; }
.dsh-disk-dsh-head-actions { margin-left: auto; display: flex; align-items: center; gap: 7px; }
.dsh-disk-summary-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }
.dsh-disk-sum-card { background: var(--surface); border: 1px solid var(--line); border-radius: 9px; padding: 8px 9px; display: flex; flex-direction: column; gap: 0; min-width: 0; }
.dsh-disk-sum-label { font-size: 9.5px; color: var(--muted); }
.dsh-disk-sum-num { font-size: 21px; font-weight: 750; letter-spacing: -.02em; font-variant-numeric: tabular-nums; line-height: 1.2; }
.dsh-disk-sum-card.warn .dsh-disk-sum-num { color: var(--warn); }
.dsh-disk-sum-sub { font-size: 9px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-total-line { font-size: 9.5px; color: var(--text-2); }
.dsh-disk-total-line b { color: var(--text); font-variant-numeric: tabular-nums; }
.dsh-disk-info-bar { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; padding: 7px 9px; border-radius: 7px; background: var(--surface-2); border: 1px solid var(--line); font-size: 10px; color: var(--text-2); }
.dsh-disk-info-bar b { color: var(--text); font-weight: 650; }
.dsh-disk-info-bar .dsh-disk-tag { margin-left: auto; }

.dsh-disk-ws-layout { display: grid; grid-template-columns: 310px minmax(0, 1fr); gap: 10px; align-items: start; min-width: 0; }
.dsh-disk-ws-list { display: flex; flex-direction: column; gap: 1px; padding: 7px; }
.dsh-disk-section-head { display: flex; align-items: baseline; gap: 6px; padding: 1px 3px 5px; font-size: 10px; color: var(--muted); }
.dsh-disk-section-head b { color: var(--text-2); font-size: 10.5px; }
.dsh-disk-section-head span { margin-left: auto; }
.dsh-disk-ws-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto; gap: 6px; align-items: start; width: 100%; text-align: left; border: none; background: transparent; color: var(--text); padding: 6px; border-radius: 7px; cursor: pointer; }
.dsh-disk-ws-row:hover { background: var(--surface-2); }
.dsh-disk-ws-row.on { background: var(--accent-weak); }
.dsh-disk-ws-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 8px; margin-top: 1px; }
.dsh-disk-ws-main { min-width: 0; }
.dsh-disk-ws-name { font-size: 11.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-ws-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 8.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-ws-meta { display: flex; gap: 6px; flex-wrap: wrap; font-size: 8.5px; color: var(--muted); margin-top: 1px; }
.dsh-disk-ws-size { font-size: 10px; color: var(--text-2); font-variant-numeric: tabular-nums; white-space: nowrap; }
.dsh-disk-detail { display: flex; flex-direction: column; gap: 7px; }
.dsh-disk-detail-head { display: flex; align-items: flex-start; gap: 8px; }
.dsh-disk-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; }
.dsh-disk-detail-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin-top: 1px; }
.dsh-disk-detail-actions { margin-left: auto; display: flex; gap: 5px; }
.dsh-disk-detail-stats { display: flex; gap: 10px; flex-wrap: wrap; font-size: 9.5px; color: var(--muted); }
.dsh-disk-detail-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }
.dsh-disk-detail-subhead { font-size: 10px; font-weight: 650; color: var(--text-2); margin-top: 2px; }
.dsh-disk-session-list { display: flex; flex-direction: column; gap: 1px; max-height: 320px; overflow: auto; }
.dsh-disk-session-row { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 7px; align-items: center; padding: 5px 0; border-bottom: 1px solid var(--line); }
.dsh-disk-session-row:last-child { border-bottom: none; }
.dsh-disk-session-main { min-width: 0; }
.dsh-disk-session-title { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-session-sub { display: flex; gap: 5px; flex-wrap: wrap; font-size: 8.5px; color: var(--muted); margin-top: 1px; }
.dsh-disk-session-actions { display: flex; gap: 3px; }
.dsh-disk-detail-note { font-size: 9px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; }
.dsh-disk-art-mini { display: flex; justify-content: space-between; gap: 8px; border: none; background: transparent; color: var(--text-2); font-size: 9.5px; padding: 3px 0; cursor: pointer; text-align: left; }
.dsh-disk-art-mini:hover { color: var(--accent); }

.dsh-disk-art-layout { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 10px; align-items: start; min-width: 0; }
.dsh-disk-art-list { padding: 9px 10px; max-height: 660px; overflow: auto; }
.dsh-disk-art-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-bottom: 6px; }
.dsh-disk-art-toolbar .dsh-disk-search { flex: 1 1 160px; min-width: 120px; }
.dsh-disk-art-head, .dsh-disk-art-row { display: grid; grid-template-columns: 16px minmax(0, 1fr) 52px 72px 40px 88px; gap: 5px; align-items: center; }
.dsh-disk-art-head { font-size: 8.5px; color: var(--muted); padding: 3px 0; border-bottom: 1px solid var(--line); }
.dsh-disk-art-head .right { text-align: right; }
.dsh-disk-art-row { border: none; background: transparent; color: var(--text); text-align: left; padding: 6px 0; border-bottom: 1px solid var(--line); cursor: pointer; font-size: 9.5px; min-width: 0; }
.dsh-disk-art-row:hover { background: var(--surface-2); }
.dsh-disk-art-row.on { background: var(--accent-weak); }
.dsh-disk-art-row:last-child { border-bottom: none; }
.dsh-disk-art-ico { width: 16px; height: 16px; border-radius: 4px; display: grid; place-items: center; background: var(--surface-2); color: var(--muted); font-size: 7px; }
.dsh-disk-art-main { min-width: 0; }
.dsh-disk-art-name { font-size: 11px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-sub { font-size: 8.5px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-size { text-align: right; color: var(--text-2); font-variant-numeric: tabular-nums; }
.dsh-disk-art-ws { color: var(--text-2); font-size: 8.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-date { color: var(--muted); font-size: 8.5px; }
.dsh-disk-art-tags { display: flex; gap: 2px; justify-content: flex-end; flex-wrap: wrap; }
.dsh-disk-art-foot { font-size: 9px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; margin-top: 2px; }
.dsh-disk-art-detail { display: flex; flex-direction: column; gap: 6px; position: sticky; top: 8px; }
.dsh-disk-art-detail-kicker { font-size: 9px; color: var(--muted); letter-spacing: .03em; }
.dsh-disk-art-detail-title { font-size: 14px; font-weight: 700; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsh-disk-art-path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 9px; color: var(--muted); background: var(--surface-2); border: 1px solid var(--line); border-radius: 5px; padding: 5px 6px; overflow-wrap: anywhere; line-height: 1.45; }
.dsh-disk-art-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 8px; font-size: 9.5px; color: var(--muted); }
.dsh-disk-art-stats b { color: var(--text-2); font-variant-numeric: tabular-nums; }
.dsh-disk-art-actions { display: flex; flex-direction: column; gap: 4px; }
.dsh-disk-art-actions .dsh-disk-primary, .dsh-disk-art-actions .dsh-disk-soft, .dsh-disk-art-actions .dsh-disk-ghost { width: 100%; }
.dsh-disk-art-warn { font-size: 9px; color: var(--text-2); background: var(--warn-weak); border: 1px solid color-mix(in srgb, var(--warn) 24%, var(--line)); border-radius: 6px; padding: 5px 6px; line-height: 1.45; }
.dsh-disk-delivery { display: flex; justify-content: space-between; gap: 7px; border: none; background: transparent; color: var(--text-2); font-size: 9px; padding: 2px 0; cursor: pointer; text-align: left; }
.dsh-disk-delivery:hover { color: var(--accent); }
.dsh-disk-art-flag-actions { display: flex; gap: 5px; }
.dsh-disk-art-flag-actions .dsh-disk-ghost { flex: 1; }
.dsh-disk-art-note { font-size: 8.5px; color: var(--muted); border-top: 1px solid var(--line); padding-top: 5px; line-height: 1.45; }
.dsh-disk-skeleton { border: 1px dashed var(--line-2); border-radius: 10px; padding: 22px; text-align: center; color: var(--muted); font-size: 10.5px; background: var(--surface-2); }
.dsh-disk-private .dsh-disk-pii { filter: blur(4.5px); user-select: none; }
.dsh-disk-private .dsh-disk-pii:hover { filter: none; }

@media (max-width: 980px) {
  .dsh-disk-layout, .dsh-disk-ws-layout, .dsh-disk-art-layout { grid-template-columns: minmax(0, 1fr); }
  .dsh-disk-rail-list { max-height: none; }
  .dsh-disk-summary-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (prefers-reduced-motion: reduce) {
  .dsh-disk-cell rect, .dsh-disk-map-skeleton { transition: none; animation: none; }
}
`;
