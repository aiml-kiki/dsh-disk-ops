#!/usr/bin/env node
/** Synthetic UI sandbox. Binds loopback; never scans or changes real files. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { STYLES } from '../src/client/styles.js';
const root = new URL('../', import.meta.url);
const inline = (source) => source.replace(/^import[^\n]*\n/gm, '').replace(/^export\s+(?=(?:async\s+)?function|const|let|class)/gm, '');
const panel = await readFile(new URL('src/client/panel.js', root), 'utf8');
const format = inline(await readFile(new URL('lib/core/format.js', root), 'utf8'));
const treemap = inline(await readFile(new URL('lib/core/treemap.js', root), 'utf8'));
const home = '/Users/example', workspace = home + '/Projects/alpha';
const now = new Date().toISOString();
const MB = 1_000_000, GB = 1_000_000_000;
const sessions = [
  { id: 's1', title: '项目报告与数据分析', workspace_id: 'w1', workspace_title: 'Alpha 项目', cwd: workspace, last_activity_at: now, pinned: true, tags: ['研究'], artifact_count: 2 },
  { id: 's2', title: '界面方案与交互复盘', workspace_id: 'w1', workspace_title: 'Alpha 项目', cwd: workspace, last_activity_at: now, artifact_count: 1 },
  { id: 's3', title: '历史发布记录', workspace_id: 'w2', workspace_title: 'Beta 项目', cwd: home + '/Projects/beta', last_activity_at: now, archived: true },
];
const artifacts = [{ path: workspace + '/report.md', name: 'report.md', bytes: 18_420, type: '文档', exists: true, workspace_id: 'w1', workspace_title: 'Alpha 项目', session_count: 2, delivered_at: now,
  deliveries: [{ session_id: 's1', session_title: sessions[0].title, presented_at: now }, { session_id: 's2', session_title: sessions[1].title, presented_at: now }] }];
for (let i = 2; i <= 28; i += 1) artifacts.push({ path: workspace + '/artifact-' + i + '.md', name: 'artifact-' + i + '.md', bytes: 1200 * i, type: '文档', exists: true, workspace_id: 'w1', workspace_title: 'Alpha 项目', session_count: 1, delivered_at: now, deliveries: [{ session_id: 's1', session_title: sessions[0].title, presented_at: now }] });
const links = [{ id: 'l1', path: artifacts[0].path, session_id: 's1', relation: 'delivery', state: 'confirmed', reason: 'DSH 明确交付记录' },
  { id: 'l2', path: workspace + '/chart.png', session_id: 's1', relation: 'candidate', state: 'pending', reason: '文件修改时间位于会话活动期间，待确认' },
  { id: 'l3', path: workspace + '/analysis.js', session_id: 's1', relation: 'modified', state: 'confirmed', reason: '会话工具成功修改' }];
const settings = { tracking_enabled: true, workspace_ids: ['w1'], extra_roots: [], history_days: 30, max_file_bytes: 50 * MB, max_total_bytes: 500 * MB };
const assets = { links, settings, versions: [], session_meta: {}, flags: {} };
const workspaces = [{ id: 'w1', title: 'Alpha 项目', path: workspace, bytes: 24 * GB, session_count: 2, artifact_count: 1 },
  { id: 'w2', title: 'Beta 项目', path: home + '/Projects/beta', bytes: 12 * GB, session_count: 1, artifact_count: 0 }];
const disk = { total: 1_000 * GB, used: 760 * GB, free: 240 * GB };
const suggestions = [
  { path: home + '/Library/Caches/sample', category: '应用缓存', size: 2.4 * GB, safety: 'safe', action: 'trash', deletable: true, note: '缓存可重建，下次启动可能变慢' },
  { path: home + '/.npm/_cacache', category: '开发缓存', size: 1.2 * GB, safety: 'safe', action: 'trash', deletable: true, note: '需要时重新下载依赖' },
  { path: workspace, category: '项目数据', size: 24 * GB, safety: 'probably', action: 'trash', deletable: true, impacts: [links[0]] },
];
const entries = [ ['Projects', 180 * GB], ['Library', 92 * GB], ['Downloads', 12 * GB], ['Documents', 7 * GB], ['.npm', 1.2 * GB] ]
  .map(([name,size]) => ({ name, path: home + '/' + name, size, is_dir: true, status: 'complete' }));
const plans = new Map();
const json = (res, value) => { res.writeHead(200, {'content-type':'application/json'}); res.end(JSON.stringify(value)); };
const server = createServer(async (req,res) => {
  try {
    const url = new URL(req.url,'http://localhost');
    if (url.pathname === '/') {
      res.writeHead(200, {'content-type':'text/html; charset=utf-8'});
      res.end(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Disk Ops · Synthetic Preview</title><style>
      :root{--dsw-alias-bg-base:#f7f8fa;--dsw-alias-label-primary:#1f2937;--dsw-alias-label-secondary:#526071;--dsw-alias-brand-primary:#2563eb;--dsw-alias-state-success-primary:#15803d;--dsw-alias-state-warn-primary:#b45309;--dsw-alias-state-error-primary:#b91c1c}
      :root[data-theme=dark]{--dsw-alias-bg-base:#111315;--dsw-alias-label-primary:#f3f4f6;--dsw-alias-label-secondary:#b4bdca;--dsw-alias-brand-primary:#60a5fa;--dsw-alias-state-success-primary:#4ade80;--dsw-alias-state-warn-primary:#fbbf24;--dsw-alias-state-error-primary:#f87171}
      *{box-sizing:border-box}body{margin:0;background:var(--dsw-alias-bg-base);font-family:system-ui,sans-serif;color:var(--dsw-alias-label-primary)}#app{max-width:1500px;margin:auto;padding:24px}.preview-banner{padding:8px 24px;font-size:12px;background:#dbeafe;color:#1e3a8a;display:flex;justify-content:space-between}${STYLES}</style>
      <script>document.documentElement.dataset.theme=new URLSearchParams(location.search).get('theme')||'light';window.__errors=[];window.addEventListener('error',e=>window.__errors.push(e.message));</script>
      <script src="https://unpkg.com/react@18.3.1/umd/react.development.js"></script><script src="https://unpkg.com/react-dom@18.3.1/umd/react-dom.development.js"></script></head><body>
      <div class="preview-banner">仅示例数据 · 不读取或删除真实文件 <a href="?theme=dark">深色主题</a></div><main id="app"></main><script>var h=React.createElement;var STYLES=${JSON.stringify(STYLES)};${format}\n${treemap}\n${panel}\nReactDOM.createRoot(document.getElementById('app')).render(h(DiskPanel,{uiWorkspace:{openSession:function(id){alert('示例会话：'+id)}}}));</script></body></html>`);
      return;
    }
    let body = {};
    if (req.method === 'POST') { let raw=''; for await (const chunk of req) raw+=chunk; body=JSON.parse(raw||'{}'); }
    const name = url.pathname.replace('/disk-ops/','');
    if (name === 'status') return json(res,{disk});
    if (name === 'report') return json(res,{path:home,total:292.2*GB,entries,disk,scan_status:'partial',generated_at:now});
    if (name === 'suggestions') return json(res,{suggestions,scan_status:'complete',generated_at:now});
    if (name === 'big') return json(res,{files:[{path:workspace+'/dataset.csv',size:1.8*GB}]});
    if (name === 'audit') return json(res,{entries:[{ts:now,action:'trash',path:suggestions[0].path,size:suggestions[0].size,method:'finder',trash_path:home+'/.Trash/sample',ok:true}]});
    if (name === 'dsh') return json(res,{ok:true,sessions,workspaces,artifacts,assets,generated_at:now,tracking:{coverage:'active',selected_workspaces:1,watched_workspaces:1,last_scan_at:now}});
    if (name === 'assets/preview') return json(res,{ok:true,preview:{kind:'text',text:'# 项目报告\n\n这是一份用于验证布局与交互的示例文档。\n\n- 所属会话：项目报告与数据分析\n- 当前状态：已交付\n- 文件内容与保存版本分别展示',bytes:18420}});
    if (name === 'assets/settings') { if(req.method==='POST') Object.assign(settings,body); return json(res,{ok:true,settings}); }
    if (name === 'assets/link') { const link=links.find(link=>link.id===body.id);if(link)link.state=body.state;return json(res,{ok:true}); }
    if (name === 'assets/session-meta') { assets.session_meta[body.session_id]=body;return json(res,{ok:true}); }
    if (name === 'dsh/flag') { assets.flags[body.path]=body.flag;const item=artifacts.find(item=>item.path===body.path);if(item)item.flag=body.flag;return json(res,{ok:true}); }
    if (name === 'dsh/session') { const item=sessions.find(item=>item.id===body.session_id);if(item){if(body.action.includes('archive'))item.archived=body.action==='archive';else item.pinned=body.action==='pin';}return json(res,{ok:true}); }
    if (name === 'assets/version') { assets.versions.push({id:'example-version',path:body.path,saved_at:now,bytes:18420});return json(res,{ok:true}); }
    if (name === 'plan') {
      const items=body.items.map((item,index)=>({...item,id:index+1,impacts:suggestions.find(s=>s.path===item.path)?.impacts||[]}));
      const plan={plan_id:'example-plan',token:'example',items,total:items.reduce((sum,item)=>sum+item.size,0),expires_at:new Date(Date.now()+600000).toISOString(),association_status:'complete',skipped:[],manual:body.manual};plans.set(plan.plan_id,plan);return json(res,{ok:true,plan});
    }
    if (name === 'clean') { const items=plans.get(body.plan_id)?.items.filter(item=>body.ids.includes(item.id))||[];return json(res,{ok:true,result:{trashed:items.map(item=>({...item,method:'finder',trash_path:home+'/.Trash/'+(item.path.split('/').pop())})),total:items.reduce((sum,item)=>sum+item.size,0),skipped:[]}}); }
    if (name === 'trash/restore') return json(res,{ok:true,path:body.path,trash_path:body.trash_path});
    return json(res,{ok:true,scanned:5,partial:false,warnings:[]});
  } catch(error) { res.writeHead(500);res.end(JSON.stringify({ok:false,message:error.message})); }
});
server.listen(Number(process.env.DISK_OPS_PREVIEW_PORT || 4318),'127.0.0.1',()=>console.log(`Synthetic preview: http://127.0.0.1:${server.address().port}`));
