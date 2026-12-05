import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../src/client/panel.js', import.meta.url),'utf8');
function harness(responses = {}) {
  const state = []; let cursor = 0; const requests = [];
  const h = (type,props,...children) => ({type,props:{...(props || {}),children}});
  const React = {createElement:h,cloneElement:(node,patch)=>({type:node.type,props:{...node.props,...patch}}),
    useState(initial) { const index=cursor++; if (!(index in state)) state[index]=initial; return [state[index],value=>{state[index]=typeof value==='function'?value(state[index]):value;}]; },
    useRef(initial) { const index=cursor++; if (!(index in state)) state[index]={current:initial}; return state[index]; },useEffect() {}};
  const context = vm.createContext({React,h,formatBytes:value=>String(value || 0)+' B',layoutTreemap:()=>[],setTimeout,clearTimeout,setInterval,clearInterval,
    fetch:async(url,options={})=>{requests.push({url,body:options.body&&JSON.parse(options.body)}); const match=Object.keys(responses).find(key=>url.startsWith(key)); const data=match?responses[match]:{ok:true};return {ok:true,status:200,json:async()=>data};}});
  vm.runInContext(source,context);
  return {state,requests,context,render(name,props={}) {cursor=0;return context[name](props);}};
}
function nodes(node,predicate) { if(Array.isArray(node))return node.flatMap(item=>nodes(item,predicate));if(!node||!node.props)return [];return (predicate(node)?[node]:[]).concat(nodes(node.props.children,predicate)); }
function content(node) {if(Array.isArray(node))return node.map(content).join('');if(node&&node.props)return content(node.props.children);return node==null?'':String(node);}
function button(tree,label) {const match=nodes(tree,node=>node.type==='button'&&content(node)===label)[0];assert.ok(match,'Missing button '+label);return match;}
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test('safe selection adds to existing basket and excludes a directory containing a delivered artifact',()=>{
  const app=harness();app.render('SpaceView',{active:false});
  app.state[0]={ok:true,artifacts:[{path:'/home/cache/protected/report.md'}]};
  app.state[6]={suggestions:[{path:'/home/cache/clear',size:10,safety:'safe',action:'trash',deletable:true},{path:'/home/cache/protected',size:20,safety:'safe',action:'trash',deletable:true}]};
  app.state[9]={'/home/Documents/manual':{path:'/home/Documents/manual',size:2,manual:true}};
  button(app.render('SpaceView',{active:false}),'全选安全项').props.onClick();
  assert.deepEqual(Object.keys(app.state[9]).sort(),['/home/Documents/manual','/home/cache/clear']);
});

test('review exclusion submits only checked ids and refresh preserves execution result',async()=>{
  const execution={trashed:[{path:'/home/b',size:5}],skipped:[{path:'/home/c',reason:'changed'}],total:5};
  const app=harness({'/disk-ops/clean':{ok:true,result:execution},'/disk-ops/report':{entries:[],total:0},'/disk-ops/suggestions':{suggestions:[]}});let refreshes=0;
  app.render('SpaceView',{active:false});
  app.state[11]={plan_id:'plan',token:'token',association_status:'complete',items:[{id:1,path:'/home/a',size:3},{id:2,path:'/home/b',size:5}],total:8};
  app.state[10]={1:true};
  const tree=app.render('SpaceView',{active:false,onClean:()=>{refreshes++;}});
  button(tree,'确认移入废纸篓').props.onClick();await settle();await settle();
  assert.deepEqual(app.requests.find(item=>item.url==='/disk-ops/clean').body.ids,[2]);
  assert.equal(app.state[12],execution);assert.equal(refreshes,1);
  assert.match(content(app.render('SpaceView',{active:false})),/已移入废纸篓/);
  assert.match(content(app.render('SpaceView',{active:false})),/changed/);
});

test('selection de-duplicates descendants while preserving sibling paths',()=>{
 const app=harness(); const list=app.context.uniqueSelection([{path:'/work/a/file',size:2,is_dir:false},{path:'/work/a',size:10,is_dir:true},{path:'/work/ab',size:3,is_dir:true}]);
 assert.deepEqual(Array.from(list,item=>item.path).sort(),['/work/a','/work/ab']);
});

test('small map items aggregate without losing bytes and keep exact lists reachable',()=>{
 const app=harness();const input=[{path:'/work/large',size:10000},{path:'/work/a',size:10},{path:'/work/b',size:20}];
 const result=app.context.aggregateMapEntries(input);
 assert.equal(result.length,2);assert.equal(result[1].is_aggregate,true);
 assert.equal(result.reduce((sum,item)=>sum+item.size,0),10030);
 assert.equal(input.length,3);assert.match(result[1].name,/2/);
});

test('session archive filter, title search and pinned ordering operate together',()=>{
 const app=harness();app.render('DshView',{});
 app.state[0]={ok:true,workspaces:[],artifacts:[],assets:{},sessions:[{id:'a',title:'old',archived:false,created_at:'2026-01-01',pinned:true},{id:'b',title:'new',archived:false,created_at:'2026-12-01'},{id:'c',title:'archived report',archived:true,created_at:'2026-12-02'}]};
 let tree=app.render('DshView',{});let rows=nodes(tree,node=>(node.props.className||'').startsWith('dsh-disk-managed-session'));
 assert.equal(rows.length,2);assert.match(content(rows[0]),/old/);
 button(tree,'已归档').props.onClick();tree=app.render('DshView',{});
 rows=nodes(tree,node=>(node.props.className||'').startsWith('dsh-disk-managed-session'));assert.equal(rows.length,1);assert.match(content(rows[0]),/archived report/);
 nodes(tree,node=>node.type==='input'&&node.props.type==='search')[0].props.onChange({target:{value:'unmatched'}});
 assert.match(content(app.render('DshView',{})),/当前筛选没有会话/);
});

test('library hides ignored artifacts and restores them via explicit filter',()=>{
 const app=harness();app.render('DshView',{});
 app.state[0]={ok:true,sessions:[],workspaces:[],assets:{},artifacts:[{path:'/work/hidden.md',name:'hidden.md',flag:'ignore',deliveries:[],session_count:1}]};
 let tree=app.render('DshView',{});button(tree,'跨会话产物库').props.onClick();tree=app.render('DshView',{});
 assert.doesNotMatch(content(tree),/hidden\.md/);button(tree,'显示已忽略').props.onClick();
 assert.match(content(app.render('DshView',{})),/hidden\.md/);
});

test('privacy removes path tooltips and replaces sensitive display text',()=>{
 const app=harness();const tree={type:'div',props:{children:[{type:'button',props:{className:'dsh-disk-name',title:'/private/report',children:'private report'}},{type:'span',props:{title:'/private/other',children:'12 MB'}}]}};
 const masked=app.context.privateTree(tree);assert.doesNotMatch(JSON.stringify(masked),/private/);assert.match(content(masked),/已隐藏/);
});

test('manual association failure keeps entered path for correction',async()=>{
 const app=harness({'/disk-ops/assets/link':{ok:false,message:'outside allowed roots'}});app.render('DshView',{});
 app.state[0]={ok:true,workspaces:[],artifacts:[],assets:{},sessions:[{id:'a',title:'session'}]};app.state[14]='/invalid/report.md';
 button(app.render('DshView',{}),'关联').props.onClick();await settle();await settle();
 assert.equal(app.state[14],'/invalid/report.md');assert.match(content(app.render('DshView',{})),/outside allowed roots/);
});

test('excluded associations remain recoverable and send a pending restore',async()=>{
 const app=harness({'/disk-ops/dsh':{ok:true,sessions:[],workspaces:[],artifacts:[],assets:{}}});app.render('DshView',{});
 app.state[0]={ok:true,sessions:[{id:'a',title:'session'}],workspaces:[],artifacts:[],assets:{links:[{id:'l',session_id:'a',path:'/work/report.md',relation:'candidate',state:'rejected'}]}};
 let tree=app.render('DshView',{});button(tree,'已排除').props.onClick();tree=app.render('DshView',{});
 button(tree,'恢复为待确认').props.onClick();await settle();
 assert.deepEqual(app.requests.find(request=>request.url==='/disk-ops/assets/link').body,{id:'l',state:'pending'});
});

test('privacy settings do not put extra directory paths into textarea values',()=>{
 const app=harness();app.render('DshView',{});app.state[18]=true;app.state[20]='/secret/private-project';
 const tree=app.render('DshView',{privacy:true});const area=nodes(tree,node=>node.type==='textarea')[0];
 assert.ok(area.props.readOnly);assert.doesNotMatch(area.props.value,/secret/);assert.match(area.props.value,/已隐藏/);
});

test('tracking coverage, observation gaps and last backfill are visible',()=>{
 const app=harness();app.render('DshView',{});app.state[0]={ok:true,sessions:[],workspaces:[],artifacts:[],assets:{},tracking:{coverage:'partial',selected_workspaces:2,watched_workspaces:1,last_scan_at:'2026-12-05',gap:{since:'2026-12-01',reason:'interrupted'},error:'watch failed'}};
 const text=content(app.render('DshView',{}));assert.match(text,/部分覆盖/);assert.match(text,/1 \/ 2 工作区/);assert.match(text,/interrupted/);assert.match(text,/watch failed/);
});

test('mounted idle sessions can archive and repeated deliveries count distinct paths',()=>{
 const app=harness();app.render('DshView',{});
 app.state[0]={ok:true,workspaces:[],artifacts:[],sessions:[{id:'a',title:'idle',live:true,running:false}],assets:{links:[{id:'l1',session_id:'a',path:'/work/a.md',relation:'delivery',state:'confirmed'},{id:'l2',session_id:'a',path:'/work/a.md',relation:'delivery',state:'confirmed'}]}};
 const tree=app.render('DshView',{});assert.equal(button(tree,'归档').props.disabled,false);
 assert.match(content(tree),/1 产物/);assert.doesNotMatch(content(tree),/2 产物/);
});
